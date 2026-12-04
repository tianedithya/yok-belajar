// Jalankan SEKALI di komputer creator: GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... node scripts/get-refresh-token.js
import { google } from 'googleapis';
import http from 'http';
const R = 'http://localhost:53682';
const c = new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID, process.env.GOOGLE_CLIENT_SECRET, R);
console.log('Buka URL ini di browser, login dengan akun Google creator:\n\n' + c.generateAuthUrl({ access_type: 'offline', prompt: 'consent', scope: ['https://www.googleapis.com/auth/drive.file'] }) + '\n');
http.createServer(async (q, r) => {
  const code = new URL(q.url, R).searchParams.get('code');
  if (!code) return r.end('Menunggu...');
  const { tokens } = await c.getToken(code);
  r.end('Selesai. Kembali ke terminal.');
  console.log('GOOGLE_REFRESH_TOKEN=' + tokens.refresh_token);
  process.exit(0);
}).listen(53682);
