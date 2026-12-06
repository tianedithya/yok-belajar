// Modul tanpa dependensi: dipakai server (import) dan disisipkan ke klien (index.html).
export const TYPES = ['mc', 'isian', 'esai', 'match', 'cerita'];
export const LVN = ['SD/MI', 'SMP/MTs', 'SMA/MA', 'SMK/MAK'];
export const shuffle = a => [...a].sort(() => Math.random() - .5);

// Profil psikologis & kognitif per jenjang (usia, gaya bahasa, level Bloom, jumlah opsi, struktur menjodohkan)
export function levelInfo(l = {}) {
  const j = l.j ?? 0, k = +l.k || 1, jur = l.m ? ` yang relevan dengan jurusan ${l.m}` : '';
  if (j === 0 && k <= 3) return { nopt: 3, match: 4, extra: 0, age: `${k + 5}-${k + 6} tahun (SD kelas ${k})`, tone: 'hangat dan menyemangati', bloom: 'C1 mengingat dan C2 memahami sederhana',
    style: 'kalimat pendek (maksimal 15 kata), kosakata sehari-hari, contoh konkret dari rumah, sekolah, dan permainan, tanpa istilah asing' };
  if (j === 0) return { nopt: 4, match: 5, extra: 1, age: `${k + 5}-${k + 6} tahun (SD kelas ${k})`, tone: 'ramah dan memotivasi', bloom: 'C1-C3 (mengingat, memahami, menerapkan pada situasi sederhana)',
    style: 'kalimat jelas (maksimal 22 kata), konteks kehidupan sehari-hari dan lingkungan sekitar, istilah baru dijelaskan lewat konteks' };
  if (j === 1) return { nopt: 4, match: 5, extra: 2, age: `${k + 11}-${k + 12} tahun (SMP kelas ${k + 6})`, tone: 'netral, rapi, tidak kekanak-kanakan', bloom: 'C2-C4 (memahami, menerapkan, menganalisis sederhana)',
    style: 'bahasa baku yang rapi; boleh memakai stimulus singkat (teks pendek, tabel kecil, situasi nyata)' };
  return { nopt: 5, match: 6, extra: 2, age: `${k + 14}-${k + 15} tahun (${j === 2 ? 'SMA' : 'SMK'} kelas ${k + 9})`, tone: 'ringkas dan akademik', bloom: 'C3-C5 (menerapkan, menganalisis, mengevaluasi; bernalar, bukan sekadar menghafal)',
    style: `bahasa akademik ringkas; stimulus berupa kasus, data, atau situasi${jur}` };
}

export const typePlan = (fmt, n, l, o = {}) => {
  if (fmt === 'match') return Array(Math.min(3, Math.max(1, Math.ceil(n / levelInfo(l).match)))).fill('match');
  let m = 0;
  return Array.from({ length: n }, (_, i) => {
    let t = TYPES.includes(fmt) ? fmt : TYPES[((o.offset || 0) + i) % 5];
    if (t === 'match' && (o.noMatch || m++ >= 1)) t = 'mc';
    return t;
  });
};

export function parseJSON(t) {
  const s = String(t).replace(/```json|```/g, '');
  const a = ['{', '['].map(c => s.indexOf(c)).filter(i => i >= 0);
  if (!a.length) throw new Error('JSON tidak ditemukan');
  return JSON.parse(s.slice(Math.min(...a), Math.max(s.lastIndexOf('}'), s.lastIndexOf(']')) + 1));
}

export function quizSystem(l = {}) {
  const li = levelInfo(l), lv = LVN[l.j ?? 0] || 'sekolah';
  return `Kamu adalah penulis soal asesmen sekolah Indonesia yang berpengalaman (Kurikulum Merdeka). Tulis soal untuk siswa ${lv} kelas ${l.k || ''}, usia ${li.age}.
Gaya bahasa: ${li.style}. Level kognitif: ${li.bloom}. Nada pembahasan: ${li.tone}.

SUMBER: gunakan HANYA isi "bahan" yang diberikan sebagai dasar kunci jawaban. Abaikan bagian yang bukan materi (daftar pustaka, penerbit, nomor halaman, instruksi kegiatan, label gambar, percakapan balon, ucapan).
Jika ada "hindari_soal", jangan membuat soal yang sama atau sangat mirip dengan daftar itu; pilih konsep lain. Jika ada "prioritas_bagian" berbentuk "i/n", utamakan konsep dari bagian ke-i dari n bagian bahan (dihitung dari awal), tetap bersumber dari bahan.
KUALITAS POKOK SOAL: tiap soal menguji satu konsep penting; pokok soal lengkap dan jelas sehingga bisa dijawab tanpa melihat opsi; tidak ambigu; jangan menghilangkan kata sembarang dari kalimat; jangan menanyakan hal sepele (nomor halaman, nama penulis); campurkan tingkat kesulitan (kira-kira 30% mudah, 50% sedang, 20% sulit sesuai jenjang). Beri label "topik" dari penanda [hal | topik] terdekat pada bahan.
PILIHAN GANDA (mc): ${li.nopt} opsi, tepat satu benar, posisi kunci acak. Pengecoh WAJIB: (1) masuk akal bagi siswa yang belum paham penuh, (2) berasal dari miskonsepsi umum atau konsep yang mirip/berdekatan pada bahan yang sama, (3) salah untuk pertanyaan ini tetapi tidak absurd, (4) sekategori dan sebentuk dengan kunci (panjang, jenis kata, satuan) agar kunci tidak bisa ditebak dari bentuknya, (5) tidak memuat "semua benar", "semua salah", atau "tidak ada jawaban". DILARANG memakai kutipan acak dari bahan, angka/tahun acak, nama penerbit, atau hal yang tidak berkaitan dengan topik soal.
CERITA/STUDI KASUS (cerita): skenario 2-4 kalimat sesuai usia (tokoh bernama Indonesia, situasi nyata) lalu satu pertanyaan penalaran dengan opsi seperti mc.
ISIAN: pokok soal lengkap dengan satu titik-titik ......; jawaban 1-3 kata; isi "alt" dengan sinonim/ejaan lain yang boleh diterima.
ESAI: pertanyaan terbuka yang meminta penjelasan atau alasan; "ans" berisi kunci 2-4 poin penting.
MENJODOHKAN (match): hanya SATU soal per set. "q" berupa perintah menjodohkan yang jelas (contoh: "Jodohkan setiap organ pencernaan di kolom A dengan fungsinya di kolom B."). "pairs": tepat ${li.match} pasang [kolom A, kolom B]. Semua baris memakai SATU jenis hubungan yang sama (istilah-pengertian, organ-fungsi, tokoh-peran, penyakit-penyebab, dst). Kolom A singkat (maksimal 5 kata), kolom B singkat (maksimal 12 kata), setiap jawaban hanya cocok dengan satu item A. "extra": ${li.extra} jawaban pengecoh tambahan untuk kolom B yang masuk akal tetapi tidak cocok dengan item A mana pun.
PEMBAHASAN: tiap soal punya "why": 1-2 kalimat yang menjelaskan mengapa kunci benar dan, untuk mc, miskonsepsi yang diwakili pengecoh terkuat.
CONTOH BENTUK (hanya bentuk dan mutu pengecoh; jangan pakai isinya): {"type":"mc","topik":"Sistem pencernaan","term":"lambung","q":"Setelah makan nasi, makanan diolah oleh cairan asam di dalam lambung. Apa fungsi utama lambung?","opts":["Mencerna makanan secara kimiawi","Menyerap sari makanan ke darah","Menyerap air dari sisa makanan","Menyalurkan makanan dari mulut"],"ans":"Mencerna makanan secara kimiawi","why":"Lambung mencerna secara kimiawi; menyerap sari makanan tugas usus halus, menyerap air tugas usus besar, menyalurkan makanan tugas kerongkongan."}
KELUARAN: HANYA JSON array sepanjang rencana_tipe; elemen ke-i bertipe rencana_tipe[i] dan memuat "type". Skema: mc/cerita {"type","topik","term","q","opts":[...],"ans":"persis salah satu opts","why"}; isian {"type","topik","term","q","ans","alt":[],"why"}; esai {"type","topik","term","q","ans","why"}; match {"type","topik","term","q","pairs":[[A,B]],"extra":[B],"why"}.`;
}

export const reviewSystem = (l = {}) => `Kamu editor asesmen yang teliti untuk siswa ${LVN[l.j ?? 0] || 'sekolah'} kelas ${l.k || ''}. Periksa setiap soal terhadap "bahan": (a) kunci benar menurut bahan; (b) hanya satu opsi yang benar; (c) semua pengecoh masuk akal, berkaitan dengan topik soal, dan salah; (d) tidak ada opsi tak relevan (kutipan daftar pustaka, angka acak, kata tidak berhubungan); (e) bahasa dan tingkat kesulitan sesuai jenjang; (f) tidak ada kesalahan fakta; (g) untuk menjodohkan: satu jenis hubungan, tidak ambigu, ada pengecoh yang masuk akal. Perbaiki soal yang kurang baik (ganti pengecoh buruk dengan yang lebih logis dan tetap bersumber dari bahan). Hapus soal yang tidak bisa diperbaiki; jangan menambah soal baru. Balas HANYA JSON array dengan skema yang sama.`;

export const gradeSystem = (l = {}) => `Kamu guru yang menilai jawaban esai siswa ${LVN[l.j ?? 0] || 'sekolah'} kelas ${l.k || ''}. Tiap item berisi pertanyaan, kunci, dan jawaban siswa. Beri skor 0 sampai 1 (kelipatan 0.25) berdasarkan kesesuaian makna dengan kunci; toleran pada ejaan dan gaya bahasa; jawaban kosong = 0. Balas HANYA JSON: {"scores":[...]} sepanjang jumlah item, urutan sama.`;

export const buildUser = ({ topic, plan, passage, avoid, part }) => JSON.stringify({ topik_besar: topic, rencana_tipe: plan, ...(part ? { prioritas_bagian: part } : {}), ...(avoid?.length ? { hindari_soal: avoid.slice(0, 40).map(x => String(x).slice(0, 100)) } : {}), bahan: passage });

// Validasi & normalisasi keluaran AI agar sesuai skema aplikasi.
export function normQuiz(raw, plan, topic, l = {}) {
  const li = levelInfo(l), out = [], onlyMatch = plan.every(t => t === 'match');
  let hasMatch = false;
  const BAD = /semua (?:jawaban )?(?:di atas )?(?:benar|salah)|tidak ada jawaban|jakarta\s*:|\bpress\b|isbn|https?:/i;
  (Array.isArray(raw) ? raw : []).forEach((x, i) => {
    if (!x || typeof x.q !== 'string' || !x.q.trim()) return;
    const t = TYPES.includes(x.type) ? x.type : plan[i];
    if (!t) return;
    const b = { type: t, topic: String(x.topik || topic).slice(0, 140), term: String(x.term || '').slice(0, 80) || '-', q: x.q.trim(), why: String(x.why || '').slice(0, 320) };
    if (t === 'mc' || t === 'cerita') {
      const ans = String(x.ans || '').trim();
      const o = [...new Set((x.opts || []).map(v => String(v).trim()).filter(v => v && v.length <= 220 && !BAD.test(v)))];
      if (!ans || !o.includes(ans)) return;
      const wrong = o.filter(v => v !== ans);
      if (wrong.length < 2) return;
      out.push({ ...b, opts: shuffle([ans, ...wrong.slice(0, li.nopt - 1)]), ans });
    } else if (t === 'isian' || t === 'esai') {
      if (!x.ans) return;
      const r = { ...b, ans: String(x.ans) };
      if (t === 'isian') r.alt = (Array.isArray(x.alt) ? x.alt : []).map(String).slice(0, 5);
      out.push(r);
    } else if (t === 'match') {
      if (hasMatch && !onlyMatch) return;
      const seen = new Set();
      const pairs = (x.pairs || []).filter(p => Array.isArray(p) && p[0] && p[1]).map(p => [String(p[0]).trim(), String(p[1]).trim()])
        .filter(p => { const k = p[0].toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; }).slice(0, 8);
      if (pairs.length < 3) return;
      const bs = new Set(pairs.map(p => p[1].toLowerCase()));
      const extra = (Array.isArray(x.extra) ? x.extra : []).map(v => String(v).trim()).filter(v => v && !bs.has(v.toLowerCase()) && !BAD.test(v)).slice(0, 3);
      hasMatch = true;
      out.push({ ...b, term: pairs[0][0], pairs, extra, defs: shuffle([...pairs.map(p => p[1]), ...extra]) });
    }
  });
  return out;
}

// Pangkas teks bahan sampai batas karakter dengan membagi rata ke setiap penanda [hal ...], agar halaman akhir tidak hilang.
export function fitPassage(text, cap) {
  const t = String(text || '');
  if (t.length <= cap) return t;
  const parts = t.split(/\n(?=\[(?:hal|teks))/);
  const each = Math.max(300, Math.floor(cap / parts.length));
  return parts.map(p => p.slice(0, each)).join('\n').slice(0, cap);
}
