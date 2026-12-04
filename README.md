# YOK BELAJAR!

Satu kode (`www/`) untuk **Web (PWA)**, **Windows (.exe)** dan **Android (.apk)**. Semua dibangun otomatis oleh GitHub Actions.

## Cara pakai (tanpa install apa pun di komputer)
1. Buat repo baru di GitHub, lalu upload seluruh isi folder ini (termasuk folder `.github`).
2. **Web:** buka *Settings → Pages → Build and deployment → Source: GitHub Actions*. Setiap push ke `main`, situs aktif di `https://USERNAME.github.io/NAMA-REPO/`. Buka di Chrome/Edge lalu klik **Install** (Windows) atau **Add to Home screen** (Android).
3. **Windows & Android:** buka tab **Actions**, pilih run terakhir, lalu unduh artifact `YOK-BELAJAR-Windows` (installer + portable `.exe`) dan `YOK-BELAJAR-Android` (`.apk`).
4. **Rilis tetap:** beri tag, mis. `git tag v1.0.0 && git push --tags`. File `.exe` dan `.apk` otomatis muncul di halaman *Releases* untuk dibagikan.

## Catatan
- APK adalah build debug (bertanda tangan debug), siap dipasang; aktifkan "Install dari sumber tidak dikenal". Untuk Play Store, buat keystore rilis dan ubah `assembleDebug` menjadi `assembleRelease` + signing.
- Windows `.exe` belum ditandatangani, jadi SmartScreen dapat memunculkan peringatan: klik *More info → Run anyway*.
- Uji lokal: `npm install && npm start` (Windows) atau `npm run serve` (web).
- Data saat ini disimpan di perangkat. Integrasi nyata Google Drive, OCR, dan AI membutuhkan backend (lihat rencana arsitektur).

---

## Backend (Google Drive creator + AI + login email)

Folder `backend/` (Node.js 20). Tanpa backend, aplikasi tetap jalan dalam **mode demo** (data lokal, AI simulasi). Dengan backend:

| Fitur | Endpoint | Cara kerja |
|---|---|---|
| Login email | `/api/auth/start`, `/verify` | Kode 6 digit dikirim via Resend; token JWT 30 hari. Tanpa database. |
| Upload + kompresi | `/api/extract` | Gambar: sharp 1600px/JPEG 80%. PDF: Ghostscript `/ebook`. AI membaca file **asli**; Drive menyimpan versi terkompresi. PDF panjang dipecah per 40 halaman agar nomor halaman akurat. |
| Penyimpanan | Google Drive creator | `YOK BELAJAR/{Jenjang}/Kelas n/{Jurusan}/{email}/{file}/original.* + index.json`; data akun di `_users/{email}/state.json`. |
| Sinkronisasi | `/api/sync` | Gabung dua arah: sesi latihan digabung per id, profil maksimal 5, penghapusan profil tidak "hidup lagi". |
| Soal AI | `/api/quiz` | Sesuai jenjang, format, dan rentang halaman; divalidasi server, lalu fallback ke generator lokal bila gagal. |
| Nilai esai | `/api/grade` | Dinilai AI saat online (atau saat sinkronisasi untuk esai yang tertunda offline). |

### Setup (sekali)
1. **Google OAuth** (akun creator): Google Cloud Console → buat project → aktifkan *Google Drive API* → *OAuth consent screen* (atur ke **In production** agar token tidak kedaluwarsa 7 hari; scope `drive.file` tidak perlu verifikasi) → *Credentials → OAuth client ID → Desktop app*. Lalu di komputer Anda:
   `cd backend && npm install && GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... node scripts/get-refresh-token.js` → salin `GOOGLE_REFRESH_TOKEN`.
2. **Anthropic API key** dari console.anthropic.com. **Resend API key** dari resend.com (untuk kirim ke email siapa pun, verifikasi domain Anda dan isi `MAIL_FROM`).
3. **Deploy:** Render → *New → Blueprint* → pilih repo ini (`render.yaml` sudah siap) → isi variabel rahasia (lihat `backend/.env.example`). Salin URL layanan, mis. `https://yok-belajar-api.onrender.com`.
4. **Hubungkan klien:** GitHub repo → *Settings → Secrets and variables → Actions → Variables* → buat `API_URL` berisi URL di atas → jalankan ulang workflow. Web, `.exe`, dan `.apk` otomatis memakai backend.

Uji lokal: `cd backend && cp .env.example .env`, isi, jalankan dengan `DEV_ECHO=1 node --env-file=.env server.js`, lalu isi `www/config.js` dengan `http://localhost:8080`.

### Catatan biaya & keamanan
- Setiap akun dibatasi `AI_DAILY_LIMIT` panggilan AI per hari (default 60) untuk melindungi tagihan API.
- Render paket gratis "tidur" saat sepi (permintaan pertama lambat) dan RAM 512 MB; naikkan paket bila file PDF besar.
- Kunci API dan token Google hanya ada di server, tidak pernah di aplikasi.
