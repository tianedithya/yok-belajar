import { google } from 'googleapis';
import { Readable } from 'stream';

const auth = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET);
auth.setCredentials({ refresh_token: process.env.GOOGLE_REFRESH_TOKEN });
const drive = google.drive({ version: 'v3', auth });
const cache = new Map();
const q = s => s.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
let chain = Promise.resolve();                       // serialisasi pembuatan folder agar tidak duplikat
const serial = f => (chain = chain.then(f, f));

export const folder = (name, parent = 'root') => serial(async () => {
  const k = parent + '/' + name;
  if (cache.has(k)) return cache.get(k);
  const r = await drive.files.list({ q: `name='${q(name)}' and '${parent}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`, fields: 'files(id)', pageSize: 1 });
  let id = r.data.files[0]?.id;
  if (!id) id = (await drive.files.create({ requestBody: { name, mimeType: 'application/vnd.google-apps.folder', parents: [parent] }, fields: 'id' })).data.id;
  cache.set(k, id);
  return id;
});

export async function path(parts) {
  let id = 'root';
  for (const p of parts) id = await folder(String(p).replace(/[\/\\]/g, '-'), id);
  return id;
}

async function find(name, parent) {
  const r = await drive.files.list({ q: `name='${q(name)}' and '${parent}' in parents and trashed=false`, fields: 'files(id)', pageSize: 1 });
  return r.data.files[0]?.id;
}

export async function putFile(parent, name, buf, mimeType) {
  const id = await find(name, parent);
  const media = { mimeType, body: Readable.from(buf) };
  if (id) { await drive.files.update({ fileId: id, media }); return id; }
  return (await drive.files.create({ requestBody: { name, parents: [parent] }, media, fields: 'id' })).data.id;
}

export async function getJSON(parent, name) {
  const id = await find(name, parent);
  if (!id) return null;
  const r = await drive.files.get({ fileId: id, alt: 'media' }, { responseType: 'arraybuffer' });
  return JSON.parse(Buffer.from(r.data).toString('utf8'));
}

async function lookup(name, parent) {
  const r = await drive.files.list({ q: `name='${q(name)}' and '${parent}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`, fields: 'files(id)', pageSize: 1 });
  return r.data.files[0]?.id;
}
// Pindahkan folder ke Sampah Drive (bisa dipulihkan), tanpa membuat folder baru.
export async function trash(parts) {
  let id = 'root';
  for (const p of parts) { id = await lookup(String(p).replace(/[\/\\]/g, '-'), id); if (!id) return false; }
  await drive.files.update({ fileId: id, requestBody: { trashed: true } });
  cache.clear();
  return true;
}
