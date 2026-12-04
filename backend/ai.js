const URL_ = 'https://api.anthropic.com/v1/messages';
const MODEL = () => process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-5';

export async function claude(system, content, max = 8000) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model: MODEL(), max_tokens: max, system, messages: [{ role: 'user', content }] })
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error?.message || 'AI error ' + r.status);
  return j.content.filter(b => b.type === 'text').map(b => b.text).join('');
}

export const LEVEL = l => `${['SD/MI', 'SMP/MTs', 'SMA/MA', 'SMK/MAK'][l?.j] ?? 'sekolah'} kelas ${l?.k ?? ''}${l?.m ? ', jurusan ' + l.m : ''}`;

export const extractSys = (l, off) => `Kamu asisten ekstraksi materi pelajaran Indonesia untuk siswa ${LEVEL(l)}. Baca dokumen (teks, scan, atau foto buku/catatan) lalu pilah per BAB/bahasan. Balas HANYA JSON valid: {"babs":[{"t":"BAB 1 - Judul","items":[["istilah","penjelasan 1-2 kalimat dengan bahasa sesuai jenjang",halaman]]}]}. Aturan: 8-40 item per BAB; hanya dari isi dokumen, jangan mengarang; halaman = nomor halaman dokumen ini ditambah ${off} (halaman pertama = ${off + 1}); jika tidak ada BAB eksplisit buat satu bahasan dari topiknya.`;

export const quizSys = l => `Kamu pembuat soal latihan sekolah Indonesia untuk ${LEVEL(l)}. Gunakan HANYA materi yang diberikan (materi_fokus untuk isi soal, materi_pengecoh boleh untuk pilihan salah). Sesuaikan tingkat kesulitan, bahasa, dan konteks dengan jenjang dan usia. Balas HANYA JSON array; elemen ke-i bertipe rencana_tipe[i]. Skema: mc/cerita {"term","q","opts":[4 pilihan],"ans":"salah satu opts persis"}; isian {"term","q":"kalimat berisi ...... sebagai bagian kosong","ans":"jawaban singkat"}; esai {"term","q","ans":"kunci jawaban ringkas"}; match {"term","q":"Pasangkan ...","pairs":[["istilah","arti"],...4 pasang]}. Untuk cerita/studi kasus buat skenario singkat yang dekat dengan keseharian siswa.`;

export const gradeSys = l => `Kamu guru yang menilai jawaban esai siswa ${LEVEL(l)}. Tiap item berisi pertanyaan, kunci, dan jawaban siswa. Beri skor 0 sampai 1 (kelipatan 0.25) berdasarkan kesesuaian makna dengan kunci; toleran pada ejaan dan gaya bahasa; jawaban kosong = 0. Balas HANYA JSON: {"scores":[...]} sepanjang jumlah item, urutan sama.`;
