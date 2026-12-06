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

### Hapus bahan & batalkan latihan
- **Hapus bahan:** tab *Materi* → tombol **🗑 Hapus** di tiap file. Bahan hilang dari semua perangkat saat sinkronisasi, dan folder aslinya di Drive dipindah ke **Sampah** (bisa dipulihkan dari drive.google.com). Riwayat nilai anak tidak ikut terhapus.
- **Batalkan latihan:** tombol **✖ Batalkan** muncul selama fase materi dan fase soal. Sesi dibuang dan tidak dicatat di riwayat atau dashboard.

### Membaca bahan ajar (PDF, DOCX, foto)
- **Bahan ajar** dipilih per file (bukan per BAB). Rentang halaman mengikuti nomor halaman di PDF (halaman 1 = halaman pertama file).
- Teks PDF dibaca per halaman; header/footer berulang dan daftar isi dibuang otomatis. Judul Bab dan sub-topik (A., B., C.) dipakai sebagai label topik untuk dashboard.
- **Teks di dalam gambar:** saat sesi dimulai dengan rentang halaman, aplikasi membaca gambar pada halaman itu dengan OCR (maksimal 40 halaman per sesi; hasilnya disimpan sehingga tidak diulang). File PDF asli disimpan di perangkat (IndexedDB) untuk keperluan ini.
- PDF hasil scan (tanpa teks) langsung dibaca dengan OCR saat diunggah (maksimal 20 halaman pertama).

### Kualitas soal: tiga mode
| Mode | Cara mengaktifkan | Kualitas |
|---|---|---|
| **AI lewat server** | Backend tersambung (`API_URL`) | Terbaik. Dua tahap: penulis soal lalu editor yang memeriksa kunci, pengecoh, dan bahasa. |
| **AI memakai kunci sendiri** | Tombol **⚙ AI** di aplikasi, tempel API key Anthropic | Sama seperti server, tanpa perlu deploy. Kunci hanya disimpan di browser itu. |
| **Generator lokal** | Otomatis bila AI belum aktif | Sederhana. Hanya cadangan; tidak menjamin pengecoh logis. |

Aturan AI (lihat `backend/quizai.js`):
- **Profil jenjang:** usia, gaya bahasa, level Bloom, dan jumlah opsi mengikuti jenjang (SD 1-3: 3 opsi; SD 4-6 dan SMP: 4 opsi; SMA/SMK: 5 opsi). SMK memakai konteks jurusan.
- **Pengecoh:** berasal dari miskonsepsi atau konsep berdekatan di bahan yang sama, sekategori dengan kunci, tanpa "semua benar", tanpa kutipan acak.
- **Menjodohkan:** hanya satu soal per set, satu jenis hubungan, ada pengecoh tambahan di kolom B pada SD kelas 4 ke atas.
- **Pembahasan:** setiap soal memuat penjelasan kunci dan miskonsepsi pengecoh, ditampilkan di halaman hasil.
- **Sumber soal:** teks halaman terpilih (dibaca ulang dari PDF di perangkat), bukan potongan kalimat.

### Kategori bahan ajar
Saat meng-upload, pilih **jenjang · kelas · jurusan** pada kotak kategori di tab Materi. Daftar bahan dikelompokkan per kategori dan kategori tiap file bisa diubah kapan saja. Saat memulai sesi latihan, pilih **Jenjang dan kelas** lebih dulu (otomatis mengikuti kelas anak), lalu pilih **Bahan ajar**. File `render.yaml` ada di akar repository, sesuai syarat Render Blueprint.

### Mode Lite (gratis penuh): AI Groq + kode akses
Untuk keluarga tanpa biaya. `render.yaml` di akar repo sudah disetel untuk mode ini; mode penuh ada di `render-full.yaml` (ganti nama menjadi `render.yaml` bila ingin akun email + Google Drive + Claude).
- **Gratis:** Render (paket free), Groq (tanpa kartu), GitHub Pages. Tidak butuh Google Cloud, Resend, atau Anthropic.
- **Login:** pembuat aplikasi membuat kode akses (variabel `ACCESS_CODES`, pisahkan dengan koma; tiap keluarga boleh punya kode sendiri). Pengguna mengisi email + kode akses.
- **Data:** disimpan di perangkat pengguna (profil, riwayat, bahan ajar, PDF asli). Tidak ada sinkronisasi antarperangkat dan tidak ada cadangan otomatis; jangan hapus data situs di browser.
- **AI:** Groq (model berformat OpenAI) dengan daftar model cadangan (`AI_MODELS`) dan percobaan ulang otomatis saat kena batas per menit. Soal tetap disusun lalu diperiksa dua tahap.
- **Batas pemakaian:** `AI_DAILY_LIMIT` panggilan per kode akses per hari (bawaan 60) agar kuota gratis tidak habis.
- **Pembacaan file:** dilakukan di perangkat (teks PDF, OCR gambar), bukan oleh server.

### Memastikan versi terbaru dan server tersambung
Layar login menampilkan baris **Versi ... · server tersambung** (atau *mode demo*). Alamat server diisi lewat variabel GitHub `API_URL` atau langsung di `www/config.js`.

### Jumlah soal & rangkuman materi
- **Jumlah soal selalu sesuai permintaan.** AI menyusun soal bertahap (6 soal per bagian di Mode Lite) sambil menghindari soal yang sudah ada; bila AI kurang atau gagal di tengah jalan, sisanya dilengkapi generator lokal sehingga totalnya tetap sama. Soal menjodohkan hanya satu per set.
- **Rangkuman materi disaring.** Kalimat berikut dibuang: perintah kegiatan ("Buatlah…", "Tambahkan…"), pertanyaan/tugas, kalimat yang bergantung pada kalimat sebelumnya ("Selain itu…", "…tersebut"), kalimat tanpa subjek atau menggantung, judul yang menempel pada kalimat, dan kalimat berkata ganti "kamu/kalian". Rangkuman dikelompokkan per topik. Hanya sedikit butir yang tersisa pada halaman yang banyak berisi kegiatan; soal AI tidak terbatas pada rangkuman ini karena membaca teks halamannya langsung.

### Unduh Word (.docx)
Dibuat langsung di browser (tanpa server, bisa offline), dan terbuka di Microsoft Word, LibreOffice, maupun Google Docs.
- **Materi:** tombol *Unduh materi (Word)* di layar Atur sesi dan di layar rangkuman. Isinya rangkuman sesuai bahan dan rentang halaman, dikelompokkan per topik.
- **Soal:** tombol *Unduh soal (Word)* saat latihan berlangsung, dan *Soal (Word)* di halaman hasil. Berisi kolom nama/kelas/tanggal, soal bernomor, pilihan A-E, titik-titik isian, baris esai, dan tabel menjodohkan.
- **Soal + kunci:** tombol *Soal + kunci (Word)* di halaman hasil. Halaman kedua memuat kunci, pembahasan, nilai, dan jawaban anak lengkap dengan tanda benar/salah (bahan evaluasi).
- **Riwayat:** di tab Dashboard ada daftar 8 latihan terakhir dengan tombol unduh Soal dan Soal + Kunci, jadi hasil latihan lama tetap bisa dicetak.
- Aplikasi Android (APK) belum diuji untuk unduhan; bila gagal, buka lewat Chrome atau pasang dari tombol Install.

### Rilis APK Android di GitHub
Build APK dijalankan otomatis (GitHub Actions) setiap kali ada **tag versi** (`v1.0.0`, `v1.0.1`, ...) atau lewat tombol *Run workflow*. Hasilnya dilampirkan ke halaman **Releases**.
- **Tanpa pengaturan tambahan:** APK dibuat dengan kunci otomatis (debug). Bisa dipasang, tetapi pembaruan berikutnya harus **uninstall dulu** (data belajar di HP ikut hilang) karena kuncinya berbeda tiap build.
- **Disarankan sebelum dibagikan:** buat kunci sendiri sekali, simpan di GitHub Secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`). Workflow lalu menandatangani APK dengan kunci itu, dan pembaruan bisa dipasang di atas versi lama tanpa kehilangan data. Simpan file kunci dan kata sandinya baik-baik.
- `versionName` mengikuti nama tag, `versionCode` mengikuti nomor run.
- Unduhan Word di aplikasi Android memakai menu **Bagikan** (Simpan ke Drive/Files/WhatsApp) lewat plugin Capacitor Filesystem + Share.
