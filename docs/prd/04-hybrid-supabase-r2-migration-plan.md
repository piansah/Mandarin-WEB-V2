# Rencana Migrasi Arsitektur Hybrid: Supabase + Cloudflare R2 (Free Tier)

Dokumen ini memetakan rencana pengembangan jangka menengah untuk memisahkan peran **Supabase** dan **Cloudflare R2 Free Tier** pada proyek **Mandarin WEB V2**:
- **Supabase ("Otak Website" — tetap di Supabase)**: Postgres database, Supabase Auth (login/session), Row Level Security (RLS), RPC, dan verifikasi role (`user_profile.role`, `unlocked_tiers`).
- **Cloudflare R2 Free Tier ("Gudang File")**: penyimpanan seluruh aset file — **audio (TTS & audio latihan)**, **image (avatar, badge, ilustrasi)**, **video**, **file umum**, dan **PDF** — dengan egress gratis pada tier gratis.

> **Status Dokumen:** Rencana masa depan (*future plan*). Belum ada konfigurasi R2 atau migrasi kode produksi yang dijalankan sampai prasyarat domain & skala terpenuhi.

---

## 0. Evaluasi Kelayakan (Apakah Worth Dilakukan?)

Jawaban singkat: **sangat worth untuk jangka menengah saat skala konten media berkembang**, tetapi **belum mendesak dieksekusi sekarang** selama belum ada custom domain dan video masih di-embed dari YouTube.

### Kondisi Proyek Saat Ini
- **Video pembelajaran** (`video_lessons`) memakai YouTube embed (`youtube_url`), sehingga bandwidth video ditanggung YouTube. Tabel `modul_videos` sudah memiliki kolom `video_url` untuk video langsung di masa depan.
- **Worksheet PDF** (`src/components/hanzi-practice-sheet/hanzi-practice-sheet.tsx`) di-generate langsung di browser lewat `jsPDF` (0 byte tersimpan di server).
- **Supabase Storage saat ini** baru dipakai untuk:
  - Bucket `tts`: audio MP3 pendek (`MAX_STORED_CHARS = 300`) + file JSON word boundaries.
  - Bucket `avatars`: foto profil user (sudah dikompres di client sebelum upload).
- **Folder `public/` membengkak (~101,6 MB / 60 item)**, didominasi gambar PNG berukuran 1–5 MB per file di `public/badge/*`, foto karakter di `public/char/*`, serta `public/loading-animasi.mp4` (~3,87 MB).

### Kapan Migrasi Sebaiknya Dieksekusi

| Kondisi | Rekomendasi | Alasan |
| --- | --- | --- |
| **Sekarang (belum ada custom domain, video masih YouTube)** | **Tunda migrasi R2**, kompres aset `public/` (PNG → WebP) lebih dulu | Tanpa custom domain di Cloudflare DNS, endpoint publik bawaan `r2.dev` terkena rate limit dan tidak menikmati Cloudflare Edge Cache penuh. Sementara kompresi `public/` ke WebP langsung memangkas ukuran aset web tanpa biaya atau setup domain. |
| **Mulai host video MP4 sendiri (`modul_videos.video_url`), file PDF statis, atau ribuan TTS** | **Sangat Worth — Eksekusi Fase 1–4** | File video & PDF cepat menghabiskan batas Storage dan egress Supabase Free Tier; R2 menyediakan 10 GB storage gratis dan zero egress fee. |
| **Sudah punya 1 domain murah di Cloudflare DNS** | **Eksekusi penuh (termasuk pindahkan aset `public/` ke R2 CDN)** | Custom domain (mis. `cdn.<domain>`) mengaktifkan Cloudflare Edge Cache sehingga request audio, gambar badge, dan video yang sering diakses di-cache di edge dan tidak memboroskan kuota Class B R2. |

---

## 1. Audit Penggunaan Media & Storage di Codebase

| Kategori | Implementasi Saat Ini | Lokasi Kode | Target di Arsitektur Hybrid |
| --- | --- | --- | --- |
| **Audio TTS (MP3 + JSON)** | Bucket Supabase Storage `tts`, key `<voice>/<hash64>.mp3` & `.json` | `src/lib/tts-key.ts`, `src/app/api/tts/route.ts`, `src/lib/tts.ts` | Prefix `tts/` di bucket publik R2 + Edge Cache |
| **Avatar User** | Upload langsung via `supa.storage.from("avatars")`, URL disimpan di `user_profile.custom_avatar_url` | `src/lib/user-profile.ts`, `src/app/dashboard/profile/page.tsx`, `src/app/dashboard/layout.tsx` | Prefix `avatars/` di bucket publik R2 via Presigned PUT URL terautentikasi |
| **Sampul Buku Cerita** | Kolom `stories.cover_url` (rencana `archive/membaca-cerita-plan.md`), gambar disimpan di bucket (Supabase Storage `story-covers` sementara) | `supabase/migrations/20261228154300_create_stories_tables.sql` | Prefix `story-covers/` di bucket publik R2 + Edge Cache |
| **Gambar & Video Statis (`public/`)** | 60 item (~101,6 MB): `public/badge/*`, `public/char/*`, `banner-dashboard.jpeg`, `backround profile.jpeg`, `image-a.jpg`, `loading-animasi.mp4` | `src/lib/user-profile.ts`, `src/lib/tier-unlock.ts`, `src/lib/listening-characters.ts`, `src/app/dashboard/page.tsx` | Kompres ke WebP lalu pindahkan ke prefix `static/` di bucket publik R2 |
| **Video, PDF, & File Dinamis** | Skema `modul_videos.video_url` ada di `src/lib/database.types.ts`; `bug_reports` (`src/lib/bug-report.ts`) belum punya lampiran; `next.config.ts` baru whitelist domain Supabase | `src/lib/database.types.ts`, `src/lib/bug-report.ts`, `next.config.ts`, `public/sw.js` | Prefix `videos/`, `pdfs/`, `files/` (publik via CDN atau privat via Signed GET URL) |

---

## 2. Arsitektur Target & Keamanan Akses

Prinsip utama: **tidak ada secret R2 di client** dan **Supabase tetap menjadi satu-satunya otoritas login, database, dan hak akses**.

1. **Alur Upload (Avatar / Video / PDF / File)**:
   - Browser memastikan user terautentikasi (atau admin via `user_profile.role`) dengan memanggil Route Handler Next.js (`POST /api/storage/.../presign`).
   - Next.js memverifikasi JWT & role user ke **Supabase Auth/Postgres**, memvalidasi tipe MIME & batas ukuran, lalu membuat **Presigned PUT URL** berdurasi singkat ke Cloudflare R2.
   - Browser meng-upload file langsung ke R2 (tidak membebani memori/bandwidth server Next.js), lalu menyimpan metadata/URL-nya ke tabel Postgres Supabase.

2. **Pembagian 2 Bucket R2 (Dalam 1 Akun Free Tier)**:
   - **`mandarin-public`** (terhubung ke Custom Domain Cloudflare, mis. `https://cdn.<domain>`):
     - Isi: `tts/*`, `avatars/*`, `story-covers/*`, `static/badge/*`, `static/char/*`, `videos/public/*`, `pdfs/public/*`, `files/public/*`.
     - Mendapat Cloudflare Edge Cache (menghemat kuota Class B `GET`) serta HTTP `Range` request otomatis untuk scrubbing video/audio.
   - **`mandarin-private`** (tanpa akses publik):
     - Isi: `videos/private/*`, `pdfs/private/*`, `reports/<user_id>/*`, file khusus admin/tier tertentu.
     - Akses baca lewat Route Handler (`GET /api/storage/signed-url?key=...`) yang memverifikasi session + rule di Supabase (`role`, `unlocked_tiers`) sebelum mengeluarkan **Presigned GET URL** sementara (5–15 menit).

3. **Penghematan Kuota R2 Free Tier (10 GB / 1 juta Class A / 10 juta Class B per bulan)**:
   - Pada `src/app/api/tts/route.ts`, pengecekan `storedFiles()` saat ini memakai `storage.list()` (setara `ListObjectsV2` / Class A di S3/R2). Saat migrasi, ubah ke **`HeadObject`** (`HEAD`, masuk Class B dengan kuota 10× lebih besar) agar kuota Class A aman.

---

## 3. Strategi Penamaan Object Key & URL Database

- **Konvensi Object Key di R2**:
  - Audio TTS: `tts/<voiceId>/<hash64>.mp3` dan `tts/<voiceId>/<hash64>.json`
  - Avatar User: `avatars/<userId>/profile-<timestamp>.<ext>`
  - Sampul Buku Cerita: `story-covers/<storySlug>.<ext>`
  - Aset Statis: `static/badge/...`, `static/char/...`, `static/media/...`
  - Video: `videos/<lessonIdOrSlug>/<filename>.mp4`
  - PDF: `pdfs/<category>/<slug>.pdf`
  - File / Lampiran: `files/<scope>/<uuid>.<ext>`
- **Kompatibilitas Masa Transisi**:
  - Sediakan helper `resolvePublicMediaUrl(value)` di `src/lib/media-url.ts` yang menerima URL penuh maupun object key relatif, sehingga URL lama (`supabase.co/storage/v1/object/public/...`) dan URL baru R2 bisa berjalan berdampingan selama transisi.
  - Untuk file **privat**, simpan hanya **object key** di database (jangan simpan signed URL karena punya masa kedaluwarsa).

---

## 4. Urutan Rencana Implementasi (Bertahap)

### Fase 0 — Prasyarat Domain, R2 Bucket, CORS, & Env
1. Hubungkan 1 domain ke Cloudflare DNS (gratis) untuk dipakai sebagai Custom Domain bucket publik R2 (`https://cdn.<domain>`). *(Endpoint `*.r2.dev` hanya dipakai sementara untuk dev/testing lokal).*
2. Buat bucket `mandarin-public` dan `mandarin-private` di Cloudflare R2.
3. Konfigurasikan **CORS Policy** pada bucket agar origin aplikasi (`http://localhost:3000` dan domain produksi) diizinkan melakukan `GET`, `HEAD`, `PUT` dengan header `Content-Type` / `Range` dan `ExposeHeaders: ["ETag", "Content-Length", "Content-Range"]`.
4. Buat R2 API Token (`Object Read & Write` khusus 2 bucket tersebut) dan siapkan environment variables:
   - `R2_ACCOUNT_ID`
   - `R2_ACCESS_KEY_ID`
   - `R2_SECRET_ACCESS_KEY`
   - `R2_PUBLIC_BUCKET=mandarin-public`
   - `R2_PRIVATE_BUCKET=mandarin-private`
   - `NEXT_PUBLIC_R2_PUBLIC_URL=https://cdn.<domain>`

### Fase 1 — Fondasi SDK R2 & Config Next.js
1. Pasang `@aws-sdk/client-s3` dan `@aws-sdk/s3-request-presigner`.
2. Buat `src/lib/r2.ts` (server-only): singleton `S3Client` (`https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, `region: "auto"`) + helper `headR2Object`, `getR2Object`, `putR2Object`, `deleteR2Object`, `createPresignedUploadUrl`, dan `createPresignedReadUrl`.
3. Buat `src/lib/media-url.ts` (universal): helper `resolvePublicMediaUrl()` dan `extractR2KeyFromUrl()`.
4. Perbarui `images.remotePatterns` di `next.config.ts` untuk domain R2 publik (`NEXT_PUBLIC_R2_PUBLIC_URL` dan `*.r2.dev` saat dev).

### Fase 2 — Migrasi Audio TTS (`tts/`)
1. Update `STORAGE_BASE` di `src/lib/tts.ts` agar menunjuk `${NEXT_PUBLIC_R2_PUBLIC_URL}/tts` (algoritma hash di `src/lib/tts-key.ts` tetap dipertahankan).
2. Update `src/app/api/tts/route.ts`:
   - Ganti `storedFiles()` ke `HeadObject` paralel (`.mp3` + `.json`).
   - Ganti `saveToStorage()` untuk upload ke R2 dengan `CacheControl: "public, max-age=31536000, immutable"`.
   - `readStoredSpeech()` membaca dari R2 dengan fallback sementara ke Supabase Storage (plus lazy copy ke R2) selama masa transisi.
   - `isKnownText()` tetap memeriksa tabel konten di Postgres Supabase.
3. Buat skrip satu kali (`scripts/migrate-tts-to-r2.mjs`) untuk memindahkan seluruh audio TTS lama dari Supabase Storage ke R2.

### Fase 3 — Migrasi Upload Avatar (`avatars/`)
1. Buat `POST /api/storage/avatar/presign` (cek login via `supabase.auth.getUser()`, validasi tipe gambar & batas ukuran, buat key `avatars/${user.id}/profile-${Date.now()}.${ext}`).
2. Buat `POST /api/storage/avatar/confirm` (verifikasi `headR2Object`, update `user_profile.custom_avatar_url`, dan hapus avatar lama milik user di R2).
3. Update `uploadAvatarPhoto()` di `src/lib/user-profile.ts` agar memakai presigned PUT ke R2.
4. Migrasikan avatar lama dari bucket `avatars` Supabase ke R2 dan perbarui kolom `user_profile.custom_avatar_url`.

### Fase 4 — Infrastruktur Video, PDF, File Umum, & Aset `public/`
1. Buat `POST /api/storage/presign` (validasi admin via `verifyAdminRole()` / `user_profile.role` untuk upload video MP4, PDF, materi audio/gambar; serta jalur terbatas untuk lampiran user mis. `bug_reports`).
2. Buat `GET /api/storage/signed-url` untuk akses file di `mandarin-private` setelah verifikasi session & hak akses di Postgres Supabase.
3. Siapkan integrasi pemutar video/PDF pada modul atau `modul_videos.video_url` bila mulai menyajikan video langsung dari R2 (memanfaatkan HTTP `206 Partial Content`).
4. Kompres aset `public/badge/*` dan `public/char/*` ke format **WebP** lalu pindahkan aset besar `public/` (`badge/`, `char/`, `loading-animasi.mp4`, banner/background) ke prefix `static/` di `mandarin-public` melalui helper `resolvePublicMediaUrl()`.
5. Jika masih diperlukan caching PWA untuk aset dari domain R2, perbarui filter origin di `public/sw.js` (atau andalkan Cloudflare Edge Cache + `Cache-Control`).

### Fase 5 — Verifikasi & Pembersihan
1. Uji end-to-end: pemutaran TTS + highlight `.json` (termasuk header CORS), upload & tampilkan avatar di profil/sidebar, seek/scrubbing video MP4, unduh PDF, serta uji penolakan `401`/`403` pada bucket privat.
2. Pantau Cloudflare R2 Analytics beberapa hari untuk memastikan tidak ada lonjakan error `404` atau konsumsi Class A berlebih.
3. Hapus kode fallback baca Supabase Storage di `src/app/api/tts/route.ts`, lalu hapus bucket `tts` dan `avatars` dari Supabase Storage setelah semua data terverifikasi di R2.
