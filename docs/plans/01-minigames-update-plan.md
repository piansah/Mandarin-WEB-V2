# Rencana Pembaruan: Mini Games (`/dashboard/games`)

Dokumen ini merangkum temuan audit codebase **Mini Games** saat ini serta urutan rencana pembaruan sebelum fitur Mini Games ditampilkan kembali di dashboard utama.

> **Status Dokumen:** Rencana masa depan (*future plan*). Kartu **Mini Games** di dashboard utama ([src/app/dashboard/page.tsx](../../src/app/dashboard/page.tsx)) saat ini sengaja disembunyikan sementara sampai pembaruan pada rencana ini dikerjakan. Rute `/dashboard/games/*` dan entri pencarian di [src/components/dashboard-header.tsx](../../src/components/dashboard-header.tsx) masih tetap tersedia.

---

## 1. Kondisi & Temuan Audit Saat Ini

Berdasarkan pemeriksaan implementasi yang sudah ada (`src/app/dashboard/games/*`, `src/components/games/*`, `src/types/game.ts`, `src/lib/user-scores.ts`, dan `src/lib/dashboard-stats.ts`):

1. **Game Hub masih placeholder (`src/app/dashboard/games/page.tsx`)**
   - Terdapat 3 game: **Ular Tebak Hanzi** (`/dashboard/games/snake`), **Cocokkan Hanzi** (`/dashboard/games/match`), dan **Flashcard Speedrun** (`/dashboard/games/speedrun`).
   - Fungsi `loadStats()` saat ini langsung memanggil `setLoading(false)` tanpa mengambil progres atau skor user dari Supabase, sedangkan lencana status di setiap kartu masih bertuliskan *"Terbuka"* secara statis dan deskripsi menyebut *"dapatkan XP, dan buka game baru!"*.
2. **Progres stage hanya tersimpan lokal (`localStorage`)**
   - Status stage selesai (`snake_cleared_hsk*`, `match_cleared_hsk*`, `speedrun_cleared_hsk*`) hanya tersimpan di `localStorage` browser, sehingga progres kunci stage hilang jika berganti perangkat atau membersihkan data browser, meski skor per stage dikirim ke `user_scores` lewat `saveUserScore()`.
3. **XP Mini Games belum dihitung & bug nomor stage di riwayat**
   - `ScoreType` di [src/lib/user-scores.ts](../../src/lib/user-scores.ts) sudah mengenal `"minigame_snake" | "minigame_match" | "minigame_speedrun"`, namun `xpFromScore()` masih mengembalikan `0` untuk ketiganya.
   - Di [src/lib/dashboard-stats.ts](../../src/lib/dashboard-stats.ts), `xp` untuk tipe `minigame_*` sengaja dikembalikan `null`, dan format judul riwayat aktivitas menulis `Stage ${meta.stage + 1}` padahal `stage.index` yang dikirim dari halaman game sudah bernomor mulai dari `1` (*off-by-one* di tampilan riwayat).
4. **Duplikasi logika di ketiga halaman game**
   - `snake/page.tsx` (434 baris), `match/page.tsx` (451 baris), dan `speedrun/page.tsx` (445 baris) mengulang logika fetch `flashcard_sets` & `flashcard_cards`, pembentukan stage (2 deck per stage), pengelolaan `clearedStages`, BGM (`bgmController`), dan `popstate` browser tanpa React Query cache atau helper bersama.
5. **Kesenjangan Gameplay, TTS, & Mobile UX**
   - Ketiga board (`snake-board.tsx`, `match-board.tsx`, `speedrun-board.tsx`) hanya memutar SFX (`playSuccessSound`/`playErrorSound`) dan belum memutar pengucapan Mandarin (`speakMandarin` dari `src/lib/tts.ts`).
   - `SnakeBoard` (`GRID_SIZE = 15`) baru mendukung tombol panah on-screen dan keyboard, belum mendukung gestur *swipe* langsung di layar sentuh dan belum memiliki tombol pause/jeda.
   - Validasi kecukupan kata per stage belum terlihat seragam sebelum mulai bermain (`MatchBoard` butuh minimal `8` kata valid; `SpeedrunBoard` butuh minimal `4` kata valid).
   - Tampilan kartu di Game Hub masih memakai gradien CSS polos dengan ikon besar, belum selaras dengan desain kartu visual & status yang kini dipakai di dashboard.

---

## 2. Sasaran Pembaruan Mini Games

- **Menarik & terasa bernilai belajar**: setiap game tidak hanya seru, tetapi melatih pengenalan Hanzi, nada/Pinyin, audio pengucapan, serta menampilkan ringkasan kata yang masih salah setelah ronde selesai.
- **Progres & reward sinkron ke akun**: progres stage terbuka lintas perangkat dan terhubung dengan XP/skor yang wajar (anti-farming).
- **Ringkas & konsisten**: menyatukan logika fetch, state stage, dan penyimpanan skor yang terduplikasi di 3 game menjadi satu layer bersama, dengan tampilan Game Hub yang seragam dengan dashboard terbaru.

---

## 3. Urutan Rencana Implementasi

### Fase 1 — Refactor Data Layer, Sinkronisasi Progres, & Perbaikan Bug
1. **Shared Games Layer (`src/lib/games.ts` + hook/shell bersama)**:
   - Satukan fetch `flashcard_sets` & `flashcard_cards` (menggunakan React Query agar navigasi antar game/stage ringan dan ter-cache) serta pembentuk stage bersama `src/types/game.ts`.
   - Sederhanakan `snake/page.tsx`, `match/page.tsx`, dan `speedrun/page.tsx` agar berbagi UI pemilih level HSK, pemilih stage, header gameplay, dan layar hasil akhir.
2. **Sinkronisasi Stage Cleared ke Supabase**:
   - Ambil riwayat `user_scores` untuk tipe `minigame_snake`, `minigame_match`, `minigame_speedrun` saat masuk hub/game untuk merekonstruksi `clearedStages` berbasis akun (memakai `localStorage` hanya sebagai fallback lokal/transisi).
3. **Skoring, XP Terukur, & Perbaikan Riwayat**:
   - Perbaiki bug `Stage ${meta.stage + 1}` di [src/lib/dashboard-stats.ts](../../src/lib/dashboard-stats.ts) menjadi `Stage ${meta.stage}`.
   - Definisikan kebijakan XP minigame di `xpFromScore()` ([src/lib/user-scores.ts](../../src/lib/user-scores.ts)) dan `calcXPForItem()` ([src/lib/dashboard-stats.ts](../../src/lib/dashboard-stats.ts)) — misalnya bonus XP sekali per stage cleared atau batas harian agar tetap adil dibanding kuis/modul.

### Fase 2 — Peningkatan Gameplay, Audio TTS, & Kontrol Mobile
1. **Audio Pengucapan Mandarin (`speakMandarin`)**:
   - Tambahkan opsi suara pelafalan kosakata saat menjawab benar atau menampilkan kartu target (dengan kontrol mute terpisah atau selaras dengan kontrol audio game).
2. **Peningkatan Mekanik Per Game**:
   - **Ular Tebak Hanzi (`snake-board.tsx`)**: tambahkan kontrol *touch swipe* pada area papan untuk pengguna HP, tombol pause/lanjut, penyesuaian kecepatan bertahap yang terasa adil, serta jaminan posisi spawn makanan multi-karakter yang aman di grid.
   - **Cocokkan Hanzi (`match-board.tsx`)**: tambahkan kombo skor beruntun, penghitung akurasi/waktu tersisa, serta penanganan aman jika deck stage memiliki < 8 kata.
   - **Flashcard Speedrun (`speedrun-board.tsx`)**: tambahkan indikator streak/kombo cepat, variasi arah tanya (Hanzi → Pinyin/Arti dan sebaliknya), serta fallback aman bila stage memiliki < 4 kata.
3. **Review Kosakata di Layar Game Over**:
   - Tampilkan daftar kata yang salah atau terlewat selama ronde di layar `gameover` lengkap dengan Pinyin, arti, dan tombol putar audio.

### Fase 3 — Redesign Game Hub & Aktivasi Kembali di Dashboard
1. **Perbarui UI Game Hub (`src/app/dashboard/games/page.tsx`)**:
   - Ganti kartu placeholder gradien dengan layout yang serasi dengan dashboard terbaru (thumbnail visual/ilustrasi atau preview rapi, pil kategori, highlight hover/aktif, serta indikator statistik nyata: jumlah stage selesai, skor tertinggi, dan total XP game).
   - Sinkronkan status kartu/badge (*Tersedia* / progres stage) dengan data asli agar tidak lagi menampilkan klaim statis yang belum berjalan.
2. **Tampilkan Kembali di Dashboard & Navigasi**:
   - Setelah Fase 1–3 selesai dan teruji, tampilkan kembali akses **Mini Games** di [src/app/dashboard/page.tsx](../../src/app/dashboard/page.tsx) (baik sebagai bagian tersendiri maupun sejajar dengan kartu aktivitas sesuai desain dashboard saat itu).

### Fase 4 — Pengujian & Verifikasi Kualitas
1. Tambahkan unit test (Vitest) untuk helper pembentukan stage, validasi batas kata minimum per mode game, perhitungan XP/skor, dan perbaikan label riwayat stage di `dashboard-stats`.
2. Uji manual/Playwright pada desktop dan viewport mobile (termasuk kontrol *swipe* Snake, tata letak kartu Match/Speedrun, dan penyimpanan skor ke Supabase).

---

## 4. Risiko & Hal yang Perlu Diputuskan Sebelum Eksekusi
- **Keseimbangan XP Leaderboard/Tier**: jika minigame memberi XP berulang setiap main, user bisa mengumpulkan XP hanya dari bermain game cepat — perlu disepakati sejak awal apakah XP hanya diberikan saat stage baru selesai (*first clear*), batas harian, atau porsi kecil.
- **Konsumsi Audio/TTS**: memutar TTS terlalu sering di mode cepat seperti *Speedrun* dapat memicu antrean audio terputus atau membebani request jika belum tersimpan di Storage — sebaiknya dibatasi pada feedback klik/jawab selesai atau kata yang sudah ada di bucket.
- **Aset Visual Game Hub**: bila kartu Game Hub baru akan memakai cover ilustrasi bergaya sama seperti `public/dashboard/*.jpeg`, perlu disiapkan aset gambar berukurannya dioptimalkan (WebP/JPEG terkompres).
