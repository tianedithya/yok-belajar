const URL_ = 'https://api.anthropic.com/v1/messages';
const MODEL = () => process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

const env = () => process.env;
export const provider = () => env().AI_PROVIDER || (env().GROQ_API_KEY && !env().ANTHROPIC_API_KEY ? 'groq' : 'anthropic');
export const canReadDocs = () => provider() === 'anthropic';     // hanya Claude yang membaca PDF/gambar langsung
export const passageCap = () => provider() === 'groq' ? (+env().PASSAGE_CHARS || 9000) : 26000;
export const maxQuestions = () => canReadDocs() ? 20 : 12;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const unit = () => +env().AI_RETRY_UNIT || 1000;                  // 1000 ms per "detik" (diperkecil saat uji)
const MODELS = () => (env().AI_MODELS || 'llama-3.3-70b-versatile,openai/gpt-oss-120b,llama-3.1-8b-instant').split(',').map(x => x.trim()).filter(Boolean);

async function anthropic(system, content, max) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': env().ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL(), max_tokens: max, system, messages: [{ role: 'user', content }] })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'AI error ' + r.status);
  return j.content.filter(b => b.type === 'text').map(b => b.text).join('');
}

const unwrap = t => { try { const o = JSON.parse(t); return JSON.stringify(o?.hasil ?? o); } catch { return t; } };

// Provider gratis (format OpenAI): mode JSON, tunggu saat batas per-menit, pindah model saat batas harian/model hilang.
async function groq(system, content, max) {
  const text = typeof content === 'string' ? content : content.map(b => { if (b.type !== 'text') throw new Error('Provider gratis tidak bisa membaca dokumen/gambar langsung'); return b.text; }).join('\n');
  const sys = system + '\n\nBungkus keluaran akhir dalam satu objek JSON: {"hasil": <keluaran sesuai skema di atas>}. Tidak ada teks lain.';
  const base = (env().GROQ_BASE_URL || 'https://api.groq.com/openai/v1').replace(/\/$/, '');
  let lastErr;
  for (const model of MODELS()) {
    let useJson = true;
    for (let attempt = 0; attempt < 4; attempt++) {
      const body = { model, max_tokens: Math.min(max, +env().GROQ_MAX_TOKENS || 3500), temperature: 0.4, messages: [{ role: 'system', content: sys }, { role: 'user', content: text }] };
      if (useJson) body.response_format = { type: 'json_object' };
      const r = await fetch(base + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + env().GROQ_API_KEY }, body: JSON.stringify(body) });
      const j = await r.json().catch(() => ({}));
      if (r.ok) {
        const ch = j.choices?.[0];
        if (ch?.finish_reason === 'length') throw new Error('Jawaban AI terpotong; kurangi jumlah soal');
        return unwrap(ch?.message?.content || '');
      }
      const msg = j.error?.message || ('AI error ' + r.status);
      lastErr = new Error(msg);
      if (r.status === 400 && useJson && /response_format|json/i.test(msg)) { useJson = false; continue; }
      if (r.status === 429) {
        const ra = +(r.headers?.get?.('retry-after')) || 0;
        if (/per day|\bTPD\b|\bRPD\b/i.test(msg) || ra > 40) break;        // batas harian: coba model lain
        await sleep(Math.min(Math.max(ra, 5), 40) * unit()); continue;        // batas per menit: tunggu lalu ulangi
      }
      if (r.status >= 500) { await sleep(3 * unit()); continue; }
      if ([400, 403, 404].includes(r.status)) break;                           // model tidak tersedia: model berikutnya
      throw lastErr;
    }
  }
  throw lastErr || new Error('AI tidak tersedia');
}

export const claude = (system, content, max = 8000) => provider() === 'groq' ? groq(system, content, max) : anthropic(system, content, max);

export const LEVEL = l => `${['SD/MI', 'SMP/MTs', 'SMA/MA', 'SMK/MAK'][l?.j] ?? 'sekolah'} kelas ${l?.k ?? ''}${l?.m ? ', jurusan ' + l.m : ''}`;

export const extractSys = (l, off) => `Kamu asisten ekstraksi materi pelajaran Indonesia untuk siswa ${LEVEL(l)}. Baca dokumen (teks, scan, atau foto buku/catatan) lalu pilah per BAB/bahasan. Balas HANYA JSON valid: {"babs":[{"t":"BAB 1 - Judul","items":[["istilah","penjelasan 1-2 kalimat dengan bahasa sesuai jenjang",halaman]]}]}. Aturan: 8-40 item per BAB; hanya dari isi dokumen, jangan mengarang; halaman = nomor halaman dokumen ini ditambah ${off} (halaman pertama = ${off + 1}); jika tidak ada BAB eksplisit buat satu bahasan dari topiknya.`;

export const quizSys = l => `Kamu pembuat soal latihan sekolah Indonesia untuk ${LEVEL(l)}. Gunakan HANYA materi yang diberikan (materi_fokus untuk isi soal, materi_pengecoh boleh untuk pilihan salah). Sesuaikan tingkat kesulitan, bahasa, dan konteks dengan jenjang dan usia. Balas HANYA JSON array; elemen ke-i bertipe rencana_tipe[i]. Skema: mc/cerita {"term","q","opts":[4 pilihan],"ans":"salah satu opts persis"}; isian {"term","q":"kalimat berisi ...... sebagai bagian kosong","ans":"jawaban singkat"}; esai {"term","q","ans":"kunci jawaban ringkas"}; match {"term","q":"Pasangkan ...","pairs":[["istilah","arti"],...4 pasang]}. Untuk cerita/studi kasus buat skenario singkat yang dekat dengan keseharian siswa.`;

export const gradeSys = l => `Kamu guru yang menilai jawaban esai siswa ${LEVEL(l)}. Tiap item berisi pertanyaan, kunci, dan jawaban siswa. Beri skor 0 sampai 1 (kelipatan 0.25) berdasarkan kesesuaian makna dengan kunci; toleran pada ejaan dan gaya bahasa; jawaban kosong = 0. Balas HANYA JSON: {"scores":[...]} sepanjang jumlah item, urutan sama.`;
