# Rencana Pengembangan: Sistem Notifikasi, Perayaan Badge, Forum, & Kabar Developer

Dokumen ini merangkum urutan rencana implementasi sistem **In-App Notification**, **Badge Celebration Overlay**, serta dua fitur lanjutan yang terhubung dengannya: **Forum** dan **Kabar Terbaru dari Developer**.

> **Status Dokumen:** Selesai & ditutup (diarsipkan 30 Des 2026). Tabel `public.user_notifications` (RLS, guard update, dan trigger otomatis untuk suka, balasan postingan, balasan komentar/mention, Jawaban Terbaik, serta status saran), `NotificationBell` 2 tab (dropdown `w-96` di desktop & layar penuh instan di mobile), pencatatan badge/gelar baru dari `AchievementCelebration` + SFX, Update Terbaru berbasis kode di `src/lib/announcements.ts` (rilis `v2.5`), dan modul Forum telah selesai.

---

## Ringkasan Fitur

1. **In-App Notification (Header Bell)**
   - Muncul di ikon lonceng pada header (di samping tombol mode gelap/terang).
   - Dibagi menjadi **2 Tab**:
     - **Tab 1 — Pencapaian & Kabar Dev**:
       - Pemberitahuan pencapaian belajar (streak, level/HSK selesai, target harian).
       - Riwayat mendapatkan **badge** & **gelar**.
       - Informasi sistem & **kabar terbaru dari developer** (rilis fitur, perbaikan, pengumuman).
     - **Tab 2 — Forum**:
       - Balasan komentar/diskusi.
       - Mention (`@username`) atau aktivitas pada topik yang diikuti.
2. **Perayaan Badge Baru (Center Popup + Suara Kemenangan)**
   - Saat user baru saja mendapatkan **badge** (atau gelar), selain tercatat di notifikasi, muncul **overlay/modal di tengah layar** dengan animasi badge dan **suara kemenangan** (audio SFX).

---

## Urutan Rencana Implementasi

### Fase 1 — Fondasi Data & State Notifikasi
1. **Skema Data Notifikasi** (`user_notifications` di Supabase + tipe TypeScript):
   - Kolom utama: `id`, `user_id`, `tab` (`"achievement_dev"` | `"forum"`), `category` (`"achievement"` | `"badge"` | `"title"` | `"info"` | `"dev_news"` | `"forum"`), `title`, `message`, `href` (opsional, untuk navigasi saat diklik), `is_read`, `created_at`.
2. **Helper & Hook Notifikasi** (`src/lib/notifications.ts` / `useNotifications`):
   - Fetch notifikasi user, hitung jumlah *unread* per tab & total.
   - Aksi: `markAsRead(id)`, `markAllAsRead(tab)`.
   - Real-time atau polling ringan saat navigasi/fokus window.

### Fase 2 — UI Notifikasi 2 Tab di Header
1. **Update `DashboardHeader`** (`src/components/dashboard-header.tsx`):
   - Tambahkan **badge angka unread** pada ikon `Bell`.
   - Di dalam `DropdownMenuContent`, buat **2 Tab**:
     - Tab `Pencapaian & Dev`
     - Tab `Forum`
   - Tampilkan daftar notifikasi per tab, indikator belum dibaca, tombol *"Tandai semua dibaca"*, dan klik item untuk menuju `href` terkait.

### Fase 3 — Perayaan Badge Baru (Center Popup + Suara Kemenangan)
1. **Komponen `BadgeCelebrationModal`** (`src/components/badge-celebration-modal.tsx`):
   - Muncul di tengah layar (overlay) ketika ada badge/gelar baru yang belum dirayakan.
   - Menampilkan ikon/gambar badge, nama badge/gelar, deskripsi singkat, dan tombol tutup (*"Keren!"* / *"Lanjutkan"*).
2. **Audio Kemenangan**:
   - Gunakan helper audio yang sudah ada (`src/lib/audio-fx.ts`, misalnya `playQuizCorrectSound` atau tambahkan `playBadgeCelebrationSound`).
3. **Trigger Otomatis**:
   - Saat user menyelesaikan kuis/modul/streak dan meraih badge baru, tampilkan `BadgeCelebrationModal` sekaligus simpan entri ke `user_notifications` (kategori `"badge"`).

### Fase 4 — Rencana Lanjutan 1: Kabar Terbaru dari Developer (Dev News)
1. **Tabel `dev_announcements`** di Supabase:
   - `id`, `title`, `summary`, `content`, `version` (opsional), `published_at`, `created_by`.
2. **Halaman/Panel Admin**:
   - Form untuk admin/developer mempublikasikan kabar terbaru.
   - Saat dipublikasikan, otomatis membuat notifikasi kategori `"dev_news"` (Tab 1) untuk user.
3. **Halaman Baca Kabar Terbaru** (`/dashboard/kabar-terbaru` atau modal detail):
   - Tempat user membaca riwayat update & pengumuman dari developer.

### Fase 5 — Rencana Lanjutan 2: Forum Diskusi
> Detail lengkap pengembangan modul Forum telah dipisahkan ke [forum-plan.md](./forum-plan.md).

1. **Tabel Forum** di Supabase:
   - `forum_threads` (`id`, `author_id`, `title`, `body`, `category`, `created_at`)
   - `forum_replies` (`id`, `thread_id`, `author_id`, `body`, `created_at`)
2. **Halaman Forum** (`/dashboard/forum`):
   - Daftar topik diskusi, buat topik baru, balas komentar, dan filter kategori (tanya HSK, tips belajar, diskusi umum).
3. **Integrasi Notifikasi Forum (Tab 2)**:
   - Saat ada balasan baru di thread milik user atau mention, otomatis membuat notifikasi kategori `"forum"` di Tab 2.
