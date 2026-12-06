import express from 'express';
import cors from 'cors';
import multer from 'multer';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import rateLimit from 'express-rate-limit';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import mammoth from 'mammoth';
import { execFile } from 'child_process';
import { promisify } from 'util';
import fs from 'fs/promises';
import os from 'os';
import P from 'path';
import * as drive from './drive.js';
import { claude, extractSys, provider, canReadDocs, passageCap, maxQuestions } from './ai.js';
import { quizSystem, reviewSystem, gradeSystem, buildUser, fitPassage } from './quizai.js';
import { merge, parseJSON, typePlan, normQuiz, chunkRanges, mergeBabs, cleanBabs, pageMarkers } from './lib.js';

const run = promisify(execFile), SECRET = process.env.JWT_SECRET;
if (!SECRET || SECRET.length < 16) throw new Error('JWT_SECRET wajib diisi (minimal 16 karakter)');
// MODE LITE: tanpa Google Drive & email. Login memakai kode akses dari pembuat aplikasi; data tetap di perangkat pengguna.
const LITE = process.env.LITE === '1';
const CODES = (process.env.ACCESS_CODES || '').split(',').map(x => x.trim()).filter(x => x.length >= 6);
if (LITE && !CODES.length) throw new Error('LITE=1 membutuhkan ACCESS_CODES (minimal satu kode, 6 karakter atau lebih)');
if (!LITE && !canReadDocs()) throw new Error('AI gratis (groq) hanya didukung bersama LITE=1');
const sha = x => crypto.createHash('sha256').update(String(x)).digest();
const app = express();
app.set('trust proxy', 1);
app.use(cors({ origin: true }));                 // token Bearer, tanpa cookie
app.use(express.json({ limit: '12mb' }));
const up = multer({ storage: multer.memoryStorage(), limits: { fileSize: 40 * 1024 * 1024 } });
const fail = (res, e, code = 500, msg = 'Terjadi kesalahan server') => { console.error(e); res.status(code).json({ error: msg }); };
const LV = ['SD-MI', 'SMP-MTs', 'SMA-MA', 'SMK-MAK'];

/* ---------- Auth: kode OTP email tanpa database (ticket JWT berisi hash kode) ---------- */
const hash = (c, e) => crypto.createHmac('sha256', SECRET).update(c + '|' + e).digest('hex');
const lim = (n, m) => rateLimit({ windowMs: m * 60000, limit: n, standardHeaders: true, legacyHeaders: false });
async function mail(to, code) {
  if (!process.env.RESEND_API_KEY) { console.log(`[DEV] kode untuk ${to}: ${code}`); return; }
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ from: process.env.MAIL_FROM || 'YOK BELAJAR <onboarding@resend.dev>', to: [to], subject: 'Kode masuk YOK BELAJAR!', text: `Kode masuk Anda: ${code}\nBerlaku 10 menit. Abaikan email ini jika Anda tidak memintanya.` })
  });
  if (!r.ok) throw new Error('Gagal mengirim email');
}
app.get('/health', (_, res) => res.json({ ok: true, lite: LITE, ai: provider() }));
app.post('/api/auth/start', lim(5, 1), async (req, res) => {
  try {
    const e = String(req.body.email || '').trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(e)) return res.status(400).json({ error: 'Email tidak valid' });
    if (LITE) return res.json({ ticket: jwt.sign({ e, lite: 1 }, SECRET, { expiresIn: '15m' }), lite: true });   // tanpa email
    const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
    const ticket = jwt.sign({ e, h: hash(code, e) }, SECRET, { expiresIn: '10m' });
    await mail(e, code);
    res.json({ ticket, ...(process.env.DEV_ECHO === '1' ? { code } : {}) });
  } catch (e) { fail(res, e, 500, 'Gagal mengirim kode'); }
});
app.post('/api/auth/verify', lim(10, 10), (req, res) => {
  try {
    const { email, code, ticket } = req.body, e = String(email).toLowerCase(), t = jwt.verify(ticket, SECRET);
    if (t.e !== e) throw new Error('x');
    if (t.lite) {                                           // kode akses: tiap keluarga bisa diberi kode berbeda
      const idx = CODES.findIndex(c => crypto.timingSafeEqual(sha(c), sha(String(code).trim())));
      if (idx < 0) throw new Error('x');
      return res.json({ token: jwt.sign({ e, c: 'k' + idx }, SECRET, { expiresIn: '30d' }) });
    }
    if (!crypto.timingSafeEqual(Buffer.from(t.h), Buffer.from(hash(String(code), e)))) throw new Error('x');
    res.json({ token: jwt.sign({ e }, SECRET, { expiresIn: '30d' }) });
  } catch { res.status(401).json({ error: 'Kode salah atau kedaluwarsa' }); }
});
const auth = (req, res, next) => {
  try { const t = jwt.verify((req.headers.authorization || '').replace('Bearer ', ''), SECRET); req.u = t.e; req.c = t.c; next(); }
  catch { res.status(401).json({ error: 'Belum masuk' }); }
};
const usage = new Map();                          // batas pemakaian AI harian per akun (lindungi biaya)
const cap = (req, res, next) => {
  const k = (req.c || req.u) + new Date().toISOString().slice(0, 10), n = (usage.get(k) || 0) + 1;
  if (n > (+process.env.AI_DAILY_LIMIT || 60)) return res.status(429).json({ error: 'Batas pemakaian AI harian tercapai' });
  usage.set(k, n); next();
};
const chain = new Map();                          // kunci per-akun agar sinkronisasi tidak saling menimpa
const lock = (k, f) => { const p = (chain.get(k) || Promise.resolve()).then(f, f); chain.set(k, p.catch(() => {})); return p; };

/* ---------- Sinkronisasi dua arah (state.json di Google Drive creator) ---------- */
app.post('/api/sync', auth, async (req, res) => {
  if (LITE) return res.status(404).json({ error: 'Mode Lite: data disimpan di perangkat' });
  try {
    const data = await lock(req.u, async () => {
      const dir = await drive.path(['YOK BELAJAR', '_users', req.u]);
      const m = merge((await drive.getJSON(dir, 'state.json')) || {}, req.body.data || {});
      await drive.putFile(dir, 'state.json', Buffer.from(JSON.stringify(m)), 'application/json');
      return m;
    });
    res.json({ data });
  } catch (e) { fail(res, e, 500, 'Sinkronisasi gagal'); }
});

/* ---------- Upload: kompresi cerdas -> Drive, ekstraksi BAB oleh AI ---------- */
async function gsCompress(buf) {                  // Ghostscript /ebook (150 dpi): teks tetap tajam untuk OCR
  const d = await fs.mkdtemp(P.join(os.tmpdir(), 'yb-'));
  try {
    const a = P.join(d, 'in.pdf'), b = P.join(d, 'out.pdf');
    await fs.writeFile(a, buf);
    await run('gs', ['-sDEVICE=pdfwrite', '-dCompatibilityLevel=1.5', '-dPDFSETTINGS=/ebook', '-dNOPAUSE', '-dQUIET', '-dBATCH', '-sOutputFile=' + b, a], { timeout: 120000 });
    const o = await fs.readFile(b);
    return o.length < buf.length ? o : buf;
  } catch { return buf; } finally { await fs.rm(d, { recursive: true, force: true }); }
}
async function readAI(l, blocks, off) {
  const t = await claude(extractSys(l, off), [...blocks, { type: 'text', text: 'Ekstrak materi sesuai instruksi.' }], 8000);
  return cleanBabs(parseJSON(t).babs);
}
async function readPdf(l, src, pages) {           // PDF panjang dipecah per 40 halaman (maks 400 halaman)
  const ranges = chunkRanges(pages, 40).slice(0, 10), out = [];
  for (let i = 0; i < ranges.length; i += 3) {
    out.push(...await Promise.all(ranges.slice(i, i + 3).map(async ([s, e]) => {
      const d = await PDFDocument.create();
      (await d.copyPages(src, Array.from({ length: e - s }, (_, k) => s + k))).forEach(p => d.addPage(p));
      const data = Buffer.from(await d.save()).toString('base64');
      return readAI(l, [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data } }], s);
    })));
  }
  return mergeBabs(out);
}
app.post('/api/extract', auth, cap, up.single('file'), async (req, res) => {
  try {
    if (LITE || !canReadDocs()) return res.status(501).json({ error: 'Mode ini membaca file langsung di perangkat' });
    const f = req.file;
    if (!f) return res.status(400).json({ error: 'File kosong' });
    const l = { j: +req.body.j || 0, k: +req.body.k || 1, m: req.body.m || '' };
    const name = f.originalname.replace(/[^\w.\- ()]/g, '_'), ext = P.extname(name).toLowerCase();
    let stored = f.buffer, mime = f.mimetype, babs = [], pages = 1, sname = name;
    if (['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
      stored = await sharp(f.buffer).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
      mime = 'image/jpeg'; sname = name.replace(/\.\w+$/, '') + '.jpg';
      babs = await readAI(l, [{ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: stored.toString('base64') } }], 0);
    } else if (ext === '.pdf') {
      const src = await PDFDocument.load(f.buffer, { ignoreEncryption: true });
      pages = src.getPageCount();
      babs = await readPdf(l, src, pages);        // AI membaca file asli agar akurasi maksimal
      stored = await gsCompress(f.buffer);        // yang disimpan ke Drive versi terkompresi
    } else if (ext === '.docx') {
      const t = (await mammoth.extractRawText({ buffer: f.buffer })).value;
      pages = Math.max(1, Math.ceil(t.length / 3000));
      babs = await readAI(l, [{ type: 'text', text: pageMarkers(t.slice(0, 150000)) }], 0);
    } else return res.status(400).json({ error: 'Format tidak didukung (JPG, PNG, WEBP, PDF, DOCX)' });
    if (!babs.length) return res.status(422).json({ error: 'AI tidak menemukan materi yang bisa dibaca di file ini' });
    const parts = ['YOK BELAJAR', LV[l.j] || 'Umum', 'Kelas ' + l.k, ...(l.m ? [l.m] : []), req.u, sname.replace(/\.\w+$/, '')];
    const dir = await drive.path(parts);
    await drive.putFile(dir, 'original' + P.extname(sname), stored, mime);
    await drive.putFile(dir, 'index.json', Buffer.from(JSON.stringify({ name, pages, babs })), 'application/json');
    res.json({ id: crypto.randomUUID(), size: f.size, comp: Math.min(stored.length, f.size), path: parts.join('/'), babs, pages });
  } catch (e) { fail(res, e, 500, 'Gagal memproses file: ' + String(e.message).slice(0, 120)); }
});

/* ---------- Hapus bahan: folder di Drive dipindah ke Sampah ---------- */
app.post('/api/material/delete', auth, async (req, res) => {
  try {
    const parts = String(req.body.path || '').split('/');
    const ok = parts[0] === 'YOK BELAJAR' && (parts.length === 5 || parts.length === 6) &&
      !parts.some(p => !p || p === '.' || p === '..') && parts[parts.length - 2] === req.u;   // hanya folder milik akun sendiri
    if (!ok) return res.status(400).json({ error: 'Path tidak valid' });
    res.json({ ok: true, trashed: await drive.trash(parts) });
  } catch (e) { fail(res, e, 500, 'Gagal menghapus di Drive'); }
});

/* ---------- Soal & penilaian esai oleh AI ---------- */
app.post('/api/quiz', auth, cap, async (req, res) => {
  try {
    const { items = [], topic = '', fmt, n, focus, level, passage, avoid = [], part, noMatch, offset } = req.body;
    const num = Math.min(Math.max(+n || 5, 1), maxQuestions()), plan = typePlan(fmt, num, level, { noMatch: !!noMatch, offset: +offset || 0 }), cap = passageCap();
    const src = fitPassage(String(passage || ''), cap) || (focus?.length ? focus : items).slice(0, 80).map(x => `${x[0]}: ${x[1]}`).join('\n').slice(0, cap);
    let raw = parseJSON(await claude(quizSystem(level), buildUser({ topic, plan, passage: src, avoid: Array.isArray(avoid) ? avoid : [], part: part ? String(part).slice(0, 12) : undefined }), 8000));
    try { raw = parseJSON(await claude(reviewSystem(level), JSON.stringify({ bahan: fitPassage(src, Math.min(cap, 6000)), soal: raw }), 8000)); }   // tahap 2: editor memeriksa & memperbaiki
    catch (e) { console.error('tinjauan gagal, memakai hasil tahap 1:', e.message); }
    res.json({ qs: normQuiz(raw, plan, topic, level) });
  } catch (e) { fail(res, e, 500, 'AI gagal menyusun soal'); }
});
app.post('/api/grade', auth, cap, async (req, res) => {
  try {
    const items = (req.body.items || []).slice(0, 30);
    const t = await claude(gradeSystem(req.body.level), JSON.stringify(items.map(x => ({ pertanyaan: x.q, kunci: x.key, jawaban: x.ans }))), 1500);
    const sc = parseJSON(t).scores || [];
    res.json({ scores: items.map((_, i) => Math.min(1, Math.max(0, +sc[i] || 0))) });
  } catch (e) { fail(res, e, 500, 'AI gagal menilai'); }
});

app.listen(process.env.PORT || 8080, () => console.log(`YOK BELAJAR API siap (AI: ${provider()}${LITE ? ', mode Lite' : ''})`));
