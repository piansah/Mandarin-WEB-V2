# Rencana Pengembangan: Forum Diskusi Komunitas

Dokumen ini memisahkan dan merinci rencana fitur **Forum Diskusi** yang sebelumnya tercantum pada [notification-forum-devnews-plan.md](./notification-forum-devnews-plan.md) bagian Ringkasan Fitur dan Fase 5.

> **Status Dokumen:** Rencana masa depan (*future plan*). Belum ada implementasi tabel, rute, atau UI yang dijalankan sampai disetujui untuk eksekusi.

---

## 1. Tujuan & Gambaran Fitur

Menyediakan ruang diskusi terstruktur bagi pelajar Mandarin (`/dashboard/forum`) untuk bertanya seputar materi HSK, berbagi catatan belajar, membahas kosakata/kalimat, serta berinteraksi langsung dengan pelajar lain dan developer — terhubung otomatis ke **Tab 2 — Forum** pada menu notifikasi di header ([dashboard-header.tsx](../../src/components/dashboard-header.tsx)).

---

## 2. Keterkaitan dengan Modul Lain

| Modul / File Terkait | Peran / Integrasi |
| --- | --- |
| [notification-forum-devnews-plan.md](./notification-forum-devnews-plan.md) | Menyediakan tabel `user_notifications` (tab `"forum"`), badge unread di ikon `Bell`, dan dropdown Tab `Forum`. |
| Profil & Role User (`user_profile`) | Identitas penulis (`display_name`, avatar kustom/karakter, tier/gelar) serta pengecekan `role = 'admin'` untuk moderasi. |
| Komponen Pinyin / Hanzi (`TonePinyin`, dll.) | Dipakai ulang saat thread/balasan menyertakan contoh kalimat atau karakter Mandarin. |
| Navigasi & Pencarian ([dashboard-header.tsx](../../src/components/dashboard-header.tsx)) | Menambahkan akses menu Forum dan hasil pencarian thread saat fitur siap dibuka ke publik. |

---

## 3. Skema Data & Keamanan (Supabase Postgres + RLS)

### Tabel Utama
1. **`forum_threads`**
   - Kolom inti: `id`, `author_id` (FK ke `auth.users`), `title`, `body`, `category` (`"hsk"` | `"kosakata"` | `"tips"` | `"umum"`), `hsk_level` (opsional, untuk filter materi HSK 1–6), `is_pinned`, `is_locked`, `solved_reply_id` (opsional), `reply_count`, `last_activity_at`, `created_at`, `updated_at`.
2. **`forum_replies`**
   - Kolom inti: `id`, `thread_id` (FK ke `forum_threads`), `author_id`, `parent_reply_id` (opsional, untuk membalas komentar spesifik), `body`, `created_at`, `updated_at`.
3. **`forum_reports`** *(untuk moderasi dasar)*
   - Kolom inti: `id`, `reporter_id`, `target_type` (`"thread"` | `"reply"`), `target_id`, `reason`, `status` (`"open"` | `"resolved"`), `created_at`.

### Kebijakan Row Level Security (RLS)
- **Baca**: seluruh user terautentikasi dapat membaca thread dan balasan publik.
- **Tulis / Edit / Hapus**: user hanya dapat membuat dan mengubah/menghapus thread atau balasan miliknya sendiri (`author_id = auth.uid()`), dan tidak dapat membalas jika `is_locked = true`.
- **Moderasi Admin**: akun dengan `user_profile.role = 'admin'` diizinkan melakukan *pin*, *lock*, dan hapus konten bermasalah.

---

## 4. Urutan Rencana Implementasi

### Fase 1 — Fondasi Database, RLS, & Helper Data
1. Buat migrasi Supabase untuk `forum_threads`, `forum_replies`, `forum_reports`, indeks (`category`, `last_activity_at`, `thread_id`), serta trigger/helper pembaruan `reply_count` dan `last_activity_at`.
2. Buat data layer terpusat (`src/lib/forum.ts`) dengan tipe TypeScript, validasi input (panjang judul/isi, sanitasi teks), dan paginasi daftar thread.

### Fase 2 — Halaman Daftar Topik & Buat Topik (`/dashboard/forum`)
1. UI daftar diskusi: filter kategori (`Tanya HSK`, `Kosakata & Tata Bahasa`, `Tips Belajar`, `Diskusi Umum`), filter level HSK opsional, pencarian judul/isi, dan pengurutan (*Aktif Terbaru*, *Baru Dibuat*, *Belum Terjawab*).
2. Modal/halaman buat topik baru dengan validasi batas karakter dan *rate limit* anti-spam.

### Fase 3 — Halaman Detail Topik & Balasan (`/dashboard/forum/[threadId]`)
1. Tampilan detail thread, lencana kategori/status (`Terjawab`, `Disematkan`, `Terkunci`), dan jumlah balasan.
2. Daftar komentar, dukungan balas komentar tertentu, tombol tandai *"Jawaban Terbaik"* oleh pembuat thread/admin, serta tombol lapor konten.

### Fase 4 — Integrasi Notifikasi Forum & Navigasi
1. Hubungkan event balasan baru dan mention `@username` ke tabel `user_notifications` (`tab = "forum"`, `category = "forum"`) sesuai spesifikasi di [notification-forum-devnews-plan.md](./notification-forum-devnews-plan.md).
2. Klik notifikasi Tab `Forum` mengarahkan langsung ke `/dashboard/forum/[threadId]` terkait dan menandai notifikasi sebagai dibaca.
3. Aktifkan tautan Forum di navigasi & pencarian dashboard setelah pengujian dan alat moderasi admin siap.

---

## 5. Risiko & Pertimbangan Operasional
- **Anti-spam & Keamanan Input**: perlu pembatasan frekuensi posting per user, pembatasan ukuran payload, dan rendering teks aman tanpa HTML mentah (hindari XSS).
- **Kesiapan Moderasi**: sebaiknya panel review laporan (`forum_reports`) dan kontrol `is_locked` admin selesai sebelum forum dibuka untuk semua user.
- **Ketergantungan Jadwal**: integrasi notifikasi real-time bergantung pada selesainya Fase 1–2 di [notification-forum-devnews-plan.md](./notification-forum-devnews-plan.md).
