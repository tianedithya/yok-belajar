import test from 'node:test';
import assert from 'node:assert/strict';
import { claude, provider, canReadDocs } from '../ai.js';
import { fitPassage } from '../quizai.js';

const resp = (status, body, headers = {}) => ({ ok: status < 400, status, headers: { get: k => headers[k.toLowerCase()] }, json: async () => body });
const setup = fn => {
  Object.assign(process.env, { AI_PROVIDER: 'groq', GROQ_API_KEY: 'gsk_x', AI_MODELS: 'm1,m2,m3', AI_RETRY_UNIT: '1' });
  const calls = [];
  globalThis.fetch = async (url, opts) => { const b = JSON.parse(opts.body); calls.push({ url, b, auth: opts.headers.Authorization }); return fn(b, calls.length); };
  return calls;
};

test('provider gratis terdeteksi dan tidak bisa membaca dokumen', () => {
  Object.assign(process.env, { AI_PROVIDER: 'groq', GROQ_API_KEY: 'k' });
  assert.equal(provider(), 'groq');
  assert.equal(canReadDocs(), false);
});
test('groq: mode JSON, objek pembungkus "hasil" dibuka, kunci dikirim di header', async () => {
  const calls = setup(() => resp(200, { choices: [{ finish_reason: 'stop', message: { content: '{"hasil":[{"q":"a"}]}' } }] }));
  const out = await claude('sistem', 'user', 8000);
  assert.deepEqual(JSON.parse(out), [{ q: 'a' }]);
  assert.equal(calls[0].b.response_format.type, 'json_object');
  assert.equal(calls[0].b.model, 'm1');
  assert.equal(calls[0].auth, 'Bearer gsk_x');
  assert.match(calls[0].b.messages[0].content, /"hasil"/);
  assert.ok(calls[0].b.max_tokens <= 3500);
});
test('groq: batas harian -> pindah ke model berikutnya', async () => {
  const calls = setup(b => b.model === 'm1' ? resp(429, { error: { message: 'Rate limit reached for model on requests per day (RPD): Limit 1000' } }) : resp(200, { choices: [{ finish_reason: 'stop', message: { content: '{"hasil":[1]}' } }] }));
  assert.equal(await claude('s', 'u'), '[1]');
  assert.deepEqual(calls.map(c => c.b.model), ['m1', 'm2']);
});
test('groq: batas per menit -> menunggu lalu mengulang model yang sama', async () => {
  const calls = setup((b, n) => n === 1 ? resp(429, { error: { message: 'Rate limit reached ... tokens per minute (TPM)' } }, { 'retry-after': '1' }) : resp(200, { choices: [{ finish_reason: 'stop', message: { content: '{"hasil":"ok"}' } }] }));
  assert.equal(await claude('s', 'u'), '"ok"');
  assert.deepEqual(calls.map(c => c.b.model), ['m1', 'm1']);
});
test('groq: model tidak mendukung response_format -> diulang tanpa mode JSON; model hilang -> model lain', async () => {
  const calls = setup((b, n) => n === 1 ? resp(400, { error: { message: 'response_format json_object is not supported' } }) : n === 2 ? resp(404, { error: { message: 'model not found' } }) : resp(200, { choices: [{ finish_reason: 'stop', message: { content: '[]' } }] }));
  await claude('s', 'u');
  assert.equal(calls[0].b.response_format.type, 'json_object');
  assert.equal(calls[1].b.response_format, undefined);
  assert.equal(calls[2].b.model, 'm2');
});
test('groq: jawaban terpotong memberi pesan jelas; blok dokumen ditolak', async () => {
  setup(() => resp(200, { choices: [{ finish_reason: 'length', message: { content: '{"hasil":[' } }] }));
  await assert.rejects(() => claude('s', 'u'), /terpotong/);
  await assert.rejects(() => claude('s', [{ type: 'document' }]), /dokumen/);
});
test('fitPassage membagi rata ke tiap halaman', () => {
  const t = Array.from({ length: 10 }, (_, i) => `[hal ${i + 1}]\n` + 'x'.repeat(2000)).join('\n');
  const r = fitPassage(t, 5000);
  assert.ok(r.length <= 5000);
  assert.ok(r.includes('[hal 10]'));
  assert.equal(fitPassage('pendek', 5000), 'pendek');
});
