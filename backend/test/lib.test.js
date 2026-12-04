import test from 'node:test';
import assert from 'node:assert/strict';
import { merge, normQuiz, parseJSON, chunkRanges, typePlan, cleanBabs, mergeBabs } from '../lib.js';

test('parseJSON membuang pagar kode', () => {
  assert.deepEqual(parseJSON('Ini:\n```json\n{"a":[1,2]}\n```'), { a: [1, 2] });
  assert.deepEqual(parseJSON('[1,2]'), [1, 2]);
  assert.throws(() => parseJSON('tidak ada'));
});
test('chunkRanges', () => assert.deepEqual(chunkRanges(100, 40), [[0, 40], [40, 80], [80, 100]]));
test('typePlan campuran bersiklus', () => assert.deepEqual(typePlan('campuran', 6), ['mc', 'isian', 'esai', 'match', 'cerita', 'mc']));
test('merge: gabung sesi, hormati tombstone, batas 5 profil', () => {
  const a = { profiles: [{ id: 1, n: 'A' }, { id: 2, n: 'B' }], hist: { 1: [{ id: 10 }], 2: [{ id: 20 }] }, mats: [{ id: 'm1' }] };
  const b = { profiles: [{ id: 1, n: 'A2' }], hist: { 1: [{ id: 11 }] }, mats: [{ id: 'm2' }], dead: [2] };
  const m = merge(a, b);
  assert.deepEqual(m.profiles, [{ id: 1, n: 'A2' }]);
  assert.deepEqual(m.hist[1].map(s => s.id), [10, 11]);
  assert.equal(m.hist[2], undefined);
  assert.equal(m.mats.length, 2);
  const many = { profiles: Array.from({ length: 8 }, (_, i) => ({ id: i + 1 })) };
  assert.equal(merge({}, many).profiles.length, 5);
});
test('normQuiz: mc memuat kunci, match punya defs, soal rusak dibuang', () => {
  const plan = ['mc', 'match', 'esai', 'isian'];
  const raw = [
    { q: 'Apa?', opts: ['a', 'b', 'c', 'd'], ans: 'a', term: 'X' },
    { q: 'Pasangkan', pairs: [['t1', 'd1'], ['t2', 'd2']] },
    { q: 'Jelaskan', ans: '' },
    { q: 'Isi ......', ans: 'jawab' }
  ];
  const r = normQuiz(raw, plan, 'BAB 1');
  assert.equal(r.length, 3);
  assert.ok(r[0].opts.includes('a') && r[0].opts.length === 4);
  assert.equal(r[1].defs.length, 2);
  assert.equal(r[2].type, 'isian');
});
test('cleanBabs & mergeBabs', () => {
  const c = cleanBabs([{ t: 'BAB 1', items: [['a', 'b', '9'], ['x']] }, { t: 'kosong', items: [] }]);
  assert.deepEqual(c, [{ t: 'BAB 1', items: [['a', 'b', 9]] }]);
  assert.equal(mergeBabs([c, c])[0].items.length, 2);
});
