import test from 'node:test';
import assert from 'node:assert/strict';
import { merge, normQuiz, parseJSON, chunkRanges, typePlan, cleanBabs, mergeBabs } from '../lib.js';
import { levelInfo, quizSystem } from '../quizai.js';

test('parseJSON membuang pagar kode', () => {
  assert.deepEqual(parseJSON('Ini:\n```json\n{"a":[1,2]}\n```'), { a: [1, 2] });
  assert.throws(() => parseJSON('tidak ada'));
});
test('chunkRanges', () => assert.deepEqual(chunkRanges(100, 40), [[0, 40], [40, 80], [80, 100]]));
test('levelInfo: jumlah opsi dan struktur menjodohkan per jenjang', () => {
  assert.equal(levelInfo({ j: 0, k: 2 }).nopt, 3);
  assert.equal(levelInfo({ j: 0, k: 5 }).nopt, 4);
  assert.equal(levelInfo({ j: 1, k: 2 }).extra, 2);
  assert.equal(levelInfo({ j: 2, k: 3 }).nopt, 5);
  assert.match(levelInfo({ j: 3, k: 1, m: 'TKJ' }).style, /TKJ/);
});
test('typePlan: hanya satu soal menjodohkan pada format campuran', () => {
  const p = typePlan('campuran', 12, { j: 1, k: 1 });
  assert.equal(p.filter(t => t === 'match').length, 1);
  assert.equal(p.length, 12);
  assert.equal(typePlan('match', 10, { j: 1, k: 1 }).length, 2);
});
test('prompt memuat aturan pengecoh dan profil jenjang', () => {
  const s = quizSystem({ j: 2, k: 2, m: 'IPA/MIPA' });
  assert.match(s, /Pengecoh WAJIB/);
  assert.match(s, /5 opsi/);
  assert.match(s, /SMA/);
});
test('merge: sesi, tombstone, batas 5 profil, bahan terhapus', () => {
  const a = { profiles: [{ id: 1, n: 'A' }, { id: 2, n: 'B' }], hist: { 1: [{ id: 10 }], 2: [{ id: 20 }] }, mats: [{ id: 'm1' }, { id: 'm2' }] };
  const m = merge(a, { profiles: [{ id: 1, n: 'A2' }], hist: { 1: [{ id: 11 }] }, mats: [{ id: 'm2' }], dead: [2, 'm1'] });
  assert.deepEqual(m.profiles, [{ id: 1, n: 'A2' }]);
  assert.deepEqual(m.hist[1].map(s => s.id), [10, 11]);
  assert.deepEqual(m.mats.map(x => x.id), ['m2']);
  assert.equal(merge({}, { profiles: Array.from({ length: 8 }, (_, i) => ({ id: i + 1 })) }).profiles.length, 5);
});
test('normQuiz: mc sesuai jumlah opsi jenjang, buang opsi daftar pustaka dan "semua benar"', () => {
  const raw = [{ type: 'mc', q: 'Apa fungsi lambung?', opts: ['Mencerna makanan secara kimiawi', 'Menyerap air', 'Quality Press, 1997', 'Semua jawaban benar', 'Menyimpan empedu'], ans: 'Mencerna makanan secara kimiawi', why: 'ok' }];
  const sd = normQuiz(raw, ['mc'], 'T', { j: 0, k: 2 });
  assert.equal(sd[0].opts.length, 3);
  assert.ok(sd[0].opts.includes('Mencerna makanan secara kimiawi'));
  assert.ok(!sd[0].opts.some(o => /Press|Semua/.test(o)));
  assert.equal(normQuiz(raw, ['mc'], 'T', { j: 2, k: 1 })[0].opts.length, 3);   // hanya 2 pengecoh valid tersisa
});
test('normQuiz: match hanya satu, ada pengecoh tambahan, isian punya alt', () => {
  const m = { type: 'match', q: 'Jodohkan', pairs: [['Lambung', 'Mencerna'], ['Usus halus', 'Menyerap'], ['Usus besar', 'Menyerap air']], extra: ['Menghasilkan empedu', 'Mencerna'] };
  const r = normQuiz([m, m, { type: 'isian', q: 'Organ ...... menyerap sari makanan', ans: 'usus halus', alt: ['usus'] }], ['match', 'match', 'isian'], 'T', { j: 1, k: 1 });
  assert.equal(r.filter(x => x.type === 'match').length, 1);
  assert.equal(r[0].extra.length, 1);
  assert.equal(r[0].defs.length, 4);
  assert.deepEqual(r[1].alt, ['usus']);
});
test('cleanBabs dan mergeBabs', () => {
  const c = cleanBabs([{ t: 'BAB 1', items: [['a', 'b', '9'], ['x']] }, { t: 'kosong', items: [] }]);
  assert.deepEqual(c, [{ t: 'BAB 1', items: [['a', 'b', 9]] }]);
  assert.equal(mergeBabs([c, c])[0].items.length, 2);
});
