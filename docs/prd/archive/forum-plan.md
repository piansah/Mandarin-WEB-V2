# Rencana Pengembangan: Forum Diskusi Komunitas

Dokumen ini merinci fitur **Forum Komunitas** di `/dashboard/forum` dan `/dashboard/forum/[threadId]`.

> **Status Dokumen:** Selesai & ditutup (diarsipkan 30 Des 2026). Fitur inti Forum (2 panel desktop, balasan Threads dengan auto-mention, Edit/Hapus post & balasan, pil Gelar penulis, 4 jenis kartu share berwarna soft + pratinjau lencana, serta Update Terbaru berbasis kode) telah selesai. Integrasi notifikasi ke lonceng header juga telah selesai & diarsipkan di [notification-forum-devnews-plan.md](./notification-forum-devnews-plan.md).

---

## 1. Tujuan & Gambaran Fitur

Menyediakan ruang komunitas terstruktur bagi pelajar Mandarin (`/dashboard/forum`) dengan 5 tab utama:
1. **Semua** — gabungan feed diskusi terbaru.
2. **Tanya & Diskusi (`diskusi`)** — tanya jawab materi HSK, kosakata, tata bahasa, dan kalimat (filter HSK 1–6 + tanda *Jawaban Terbaik*).
3. **Hasil Latihan (`hasil`)** — berbagi dan membahas skor sesi latihan secara eksklusif melalui tombol 1-klik **"Bagikan ke Forum"** di `SessionResultCard` (kartu embed `session_snapshot` otomatis terpasang dan tidak bisa dibuat manual dari modal *Buat Topik*).
4. **Tips Belajar (`tips`)** — berbagi metode hafalan, strategi HSK, dan catatan belajar.
5. **Saran & Masukan (`saran`)** — permintaan fitur, laporan bug, dan koreksi materi dengan status moderasi admin (`ditinjau`, `direncanakan`, `selesai`).

---

## 2. Keterkaitan dengan Modul Lain

| Modul / File Terkait | Peran / Integrasi |
| --- | --- |
| `SessionResultCard` ([session-result-card.tsx](../../../src/components/session-result-card.tsx)) | Tombol **"Bagikan ke Forum"** menyimpan ringkasan hasil ke `sessionStorage` dan membuka composer `/dashboard/forum?share=1`. |
| Profil & Role User (`user_profile`) | Identitas penulis ditampilkan melalui RPC aman `get_forum_authors(uuid[])` (tanpa mengekspos email/data pribadi). Moderasi memeriksa `role in ('admin', 'superadmin')`. |
| Navigasi & Pencarian ([dashboard-header.tsx](../../../src/components/dashboard-header.tsx)) | Menyediakan shortcut menu Forum di pencarian global. |
| Notifikasi Header | *(Fase 4 — mendatang)* Integrasi balasan & mention ke dropdown `Bell`. |

---

## 3. Skema Data & Keamanan (Supabase Postgres + RLS)

Migrasi: [20261230124500_create_forum_tables.sql](../../../supabase/migrations/20261230124500_create_forum_tables.sql)

### Tabel Utama
1. **`forum_threads`**: `id`, `author_id`, `category` (`diskusi` | `hasil` | `tips` | `saran`), `title`, `body`, `hsk_level` (1–6 opsional), `session_snapshot` (`jsonb`), `feedback_status` (`ditinjau` | `direncanakan` | `selesai` opsional), `is_pinned`, `is_locked`, `solved_reply_id`, `reply_count`, `like_count`, `last_activity_at`, `created_at`, `updated_at`.
2. **`forum_replies`**: `id`, `thread_id`, `author_id`, `parent_reply_id` (opsional), `body`, `created_at`, `updated_at`.
3. **`forum_likes`**: `thread_id`, `user_id`, `created_at` (PK gabungan, 1 suka per user per topik).
4. **`forum_reports`**: `id`, `reporter_id`, `target_type` (`thread` | `reply`), `target_id`, `reason`, `status` (`open` | `resolved`), `created_at`.

### Trigger & RPC
- **`forum_guard_thread_write()`** — melindungi `author_id`, counter server-managed (`reply_count`, `like_count`, `last_activity_at`), serta membatasi perubahan `is_pinned`, `is_locked`, dan `feedback_status` hanya untuk admin.
- **`forum_sync_reply_stats()`** & **`forum_sync_like_count()`** — menyinkronkan jumlah balasan, aktivitas terakhir, dan jumlah suka secara atomik.
- **`get_forum_authors(uuid[])`** — mengambil `display_name`, `custom_avatar_url`, dan status `is_admin` khusus penulis yang aktif di forum (maks 100 ID/panggilan).

### Kebijakan Row Level Security (RLS)
- **Baca**: `forum_threads` dan `forum_replies` dapat dibaca publik (`anon` & `authenticated`); `forum_likes` dibatasi pemilik; `forum_reports` dibatasi pelapor atau admin.
- **Tulis / Edit / Hapus**: user login hanya dapat mengelola miliknya sendiri (`auth.uid() = author_id`); balasan baru ditolak jika `is_locked = true` (kecuali admin).
- **Moderasi Admin**: role `admin`/`superadmin` dapat *pin*, *lock*, mengubah `feedback_status`, meninjau laporan, dan menghapus konten bermasalah.

---

## 4. Status Implementasi

### ✅ Fase 1 — Fondasi Database, RLS, & Helper Data
- Migrasi SQL + RLS + trigger + RPC `get_forum_authors` diterapkan ke Supabase.
- Data layer [src/lib/forum.ts](../../../src/lib/forum.ts) dengan validasi input, sanitasi `session_snapshot`, dan helper share draft.
- Unit test [src/test/forum.test.ts](../../../src/test/forum.test.ts).

### ✅ Fase 2 — Daftar Topik & Buat Topik (`/dashboard/forum`)
- Feed 5 tab (`Semua`, `Tanya & Diskusi`, `Hasil Latihan`, `Tips Belajar`, `Saran & Masukan`), filter HSK 1–6, pencarian debounced, sorting (*Aktif terbaru*, *Terbaru*, *Terpopuler*, *Belum terjawab*), pagination, tombol suka/dukung, dan modal ([new-thread-dialog.tsx](../../../src/components/forum/new-thread-dialog.tsx)) dengan 3 kategori manual atau mode share terkunci ke *Hasil Latihan* + [session-snapshot-card.tsx](../../../src/components/forum/session-snapshot-card.tsx).

### ✅ Fase 3 — Detail Topik, Balasan & Bagikan Hasil (`/dashboard/forum/[threadId]`)
- Halaman detail topik, balasan bersarang (quote parent), tanda *Jawaban Terbaik* (tab `diskusi`), lapor konten, hapus konten, kontrol moderasi admin (`pin`, `lock`, `feedback_status`).
- Tombol **"Bagikan ke Forum"** terpasang pada `SessionResultCard`.

### ⏳ Fase 4 — Integrasi Notifikasi Real-time (Mendatang)
1. Hubungkan event balasan baru dan mention `@username` ke tabel notifikasi.
2. Klik notifikasi mengarah langsung ke `/dashboard/forum/[threadId]` terkait dan menandai dibaca.
3. Pertimbangkan panel tinjauan `forum_reports` khusus di Dashboard Admin dan rate limit posting server-side bila trafik komunitas meningkat.
