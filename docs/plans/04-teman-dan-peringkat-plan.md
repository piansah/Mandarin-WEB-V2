# Rencana Pengembangan: Tambah Teman & Papan Peringkat

> **Status Dokumen:** Aktif (dibuat 31 Des 2026). Dibangun di atas fondasi **Forum Komunitas**, **Notifikasi 2 Tab** (`public.user_notifications`), `get_forum_authors()`, dan rumus XP `get_user_stats()` yang sudah berjalan.

---

## 1. Tujuan & Cakupan (Scope)

Menghidupkan interaksi sosial antar pelajar Mandarin yang sebelumnya berhenti di diskusi Forum: pelajar bisa **saling menambahkan teman**, melihat **peringkat XP mingguan & sepanjang waktu**, dan memantau posisi belajarnya secara sehat.

### In-Scope (v1)
- **Pertemanan Dua Arah (`user_friendships`):**
  - Kirim permintaan teman, terima, tolak, batalkan permintaan keluar, dan hapus teman.
  - Cari pelajar berdasarkan `display_name`.
  - Tombol tambah/status teman langsung dari **Forum** (klik avatar/nama penulis) maupun dari **Papan Peringkat**.
  - Notifikasi lonceng saat ada permintaan teman masuk (`friend_request`) dan saat permintaan diterima (`friend_accepted`).
- **Papan Peringkat (`/dashboard/peringkat`):**
  - **Tab `Peringkat`:** filter ruang lingkup **`Global`** vs **`Teman`**, periode default **`Minggu Ini`** (reset tiap Senin 00:00 WIB agar user baru punya peluang nyata masuk podium) dan **`Sepanjang Waktu`** sebagai *Hall of Fame*, podium Top 3, daftar Top 50, serta blok tetap **`Posisimu & Rival Terdekat`** (2 peringkat tepat di atas user + posisi user + selisih XP konkret seperti *"Butuh +24 XP untuk naik ke #3.411"*).
  - **Tab `Teman`:** daftar teman aktif (dengan link ke profil publik & aksi hapus), daftar **Permintaan Masuk**, **Permintaan Terkirim**, dan kolom **Cari Pelajar**.
  - **Profil Publik Pelajar (`PublicLearnerDialog`):** dialog bersama menampilkan avatar, nama, gelar, tier, total XP, peringkat global, dan koleksi lencana 3D (tanpa membocorkan email atau data privat).
- **Privasi & Mode Tamu:**
  - Toggle `show_on_leaderboard` di `/dashboard/settings` agar pengguna bisa menyembunyikan dirinya dari peringkat `Global` (tetap bisa memakai Forum & melihat peringkat `Teman`).
  - **Mode Tamu:** dapat melihat pratinjau peringkat/halaman, namun pencarian pelajar, tambah teman, dan filter `Teman` diarahkan login lewat `GuestLoginPrompt` (`mode="locked"`).

### Out-of-Scope (v1) & Opsi Tahap v2 (Skala 10k+ User)
- Chat / pesan langsung (DM) 1-on-1.
- Grup belajar / *clan*.
- Sistem blokir atau laporan lanjutan di luar moderasi Forum yang sudah ada.
- **Kandidat v2 (saat aktif harian ramai):** **Liga/Grup Mingguan isi 30 orang** (setiap Senin user aktif masuk ke 1 cohort 30 orang agar tiap grup punya podium Top 3 sendiri yang realistis dikejar) dan filter **Se-Tier** (mis. sesama *Murid Baru*).

---

## 2. Fondasi yang Sudah Tersedia

- **`public.user_profile`:** menyimpan `display_name`, `custom_avatar_url`, `badges`, `unlocked_tiers`, `role`, `daily_goal_minutes`.
- **`public.user_scores` & `public.user_card_progress`:** sumber tunggal perhitungan XP dan aktivitas belajar.
- **`public.user_notifications`:** sudah mendukung 2 tab (`updates` & `forum`), `dedupe_key` unik per user, RLS ketat, dan trigger `SECURITY DEFINER`.
- **RPC Eksisting:**
  - `get_user_stats()` — rumus XP kanonik aplikasi (`quiz`, `modul_quiz`, `grammar`, `kal`, `hanzi`, `cerita`, `fc_session`, `nada_session`, `speaking_session`, `listening_session`, `tulis_session`, `lesson`, `modul`, `cerita_quiz` + jumlah kartu `user_card_progress`).
  - `get_forum_authors(uuid[])` — referensi pola `SECURITY DEFINER` aman untuk mengembalikan profil publik penulis Forum tanpa membuka `user_profile` / email ke publik.

---

## 3. Skema Database, RLS, Trigger & RPC

### 3.1 Tabel `public.user_friendships`

```sql
create table if not exists public.user_friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  addressee_id uuid not null references auth.users(id) on delete cascade,
  status text not null check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (requester_id <> addressee_id)
);

-- Anti-duplikat simetris: pasangan (A, B) dan (B, A) dianggap sama.
create unique index if not exists uq_user_friendships_pair
  on public.user_friendships (
    least(requester_id, addressee_id),
    greatest(requester_id, addressee_id)
  );

create index if not exists idx_user_friendships_addressee_status
  on public.user_friendships (addressee_id, status);

create index if not exists idx_user_friendships_requester_status
  on public.user_friendships (requester_id, status);
```

**Kebijakan RLS (`user_friendships`):**
- `SELECT`: hanya `auth.uid() in (requester_id, addressee_id)`.
- `INSERT`: hanya `auth.uid() = requester_id` dan `status = 'pending'`.
- `UPDATE`: hanya `auth.uid() = addressee_id` dan `status = 'accepted'` (penerima menyetujui permintaan; pengirim tidak boleh menyetujui permintaannya sendiri).
- `DELETE`: `auth.uid() in (requester_id, addressee_id)` (untuk tolak, batalkan permintaan, atau hapus teman).

### 3.2 Kolom Privasi & Tabel Ringkasan XP (`public.user_xp_summary`)

```sql
alter table public.user_profile
  add column if not exists show_on_leaderboard boolean not null default true;

-- Ringkasan XP siap query agar peringkat tetap <10 ms pada 10k–100k user.
create table if not exists public.user_xp_summary (
  user_id uuid primary key references auth.users(id) on delete cascade,
  total_xp integer not null default 0,
  weekly_xp integer not null default 0,
  week_key text not null, -- format ISO minggu WIB, mis. '2026-W53' (reset Senin 00:00 WIB)
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_xp_summary_week
  on public.user_xp_summary (week_key, weekly_xp desc, user_id);

create index if not exists idx_user_xp_summary_total
  on public.user_xp_summary (total_xp desc, user_id);
```

- **RLS `user_xp_summary`:** aktif tanpa policy publik (`SELECT` lintas user hanya melalui RPC `SECURITY DEFINER`; opsional user boleh `SELECT` baris miliknya sendiri `auth.uid() = user_id`).
- **Sinkronisasi Otomatis:** fungsi `refresh_user_xp_summary(p_user_id uuid)` dipanggil oleh trigger `AFTER INSERT/UPDATE/DELETE` pada `public.user_scores` dan `public.user_card_progress` (serta backfill 1× saat migration). Saat `week_key` berganti (Senin 00:00 WIB), `weekly_xp` otomatis dihitung ulang untuk minggu berjalan.

### 3.3 Trigger Notifikasi (`trg_friendship_notify`)

Fungsi `SECURITY DEFINER` (`SET search_path = ''`) pada `public.user_friendships`:
- **`AFTER INSERT`** (status `'pending'`): kirim ke `addressee_id`, `category = 'forum'`, `type = 'friend_request'`, `href = '/dashboard/peringkat?tab=teman'`, `dedupe_key = 'friend_req:' || requester_id || ':' || addressee_id`.
- **`AFTER UPDATE`** (`old.status = 'pending'` → `new.status = 'accepted'`): kirim ke `requester_id`, `category = 'forum'`, `type = 'friend_accepted'`, `href = '/dashboard/peringkat?tab=teman'`, `dedupe_key = 'friend_acc:' || requester_id || ':' || addressee_id`.
- Pastikan `requester_id` dan `addressee_id` mengambil nama pengirim/penerima terbaru dari `public.user_profile.display_name` (fallback `'Pelajar'`).

### 3.4 Empat RPC `SECURITY DEFINER` (`SET search_path = ''`)

Semua akses lintas user dilakukan lewat RPC sehingga klien **tidak** pernah membaca tabel `user_scores` atau `user_profile` user lain secara langsung:

1. **`get_leaderboard(p_scope text, p_period text default 'week', p_limit int default 50)`**
   - `p_scope`: `'global'` | `'friends'` (khusus `'friends'` membutuhkan `auth.uid()` dan mencakup user itu sendiri + teman `'accepted'`).
   - `p_period`: `'week'` (default, `week_key` minggu berjalan Asia/Jakarta — reset Senin 00:00 WIB) | `'all'` (sepanjang waktu).
   - Membaca dari `public.user_xp_summary` (bukan `SUM(...)` mentah dari `user_scores`).
   - Pada `'global'`, hanya menyertakan user dengan `show_on_leaderboard = true`.
   - Mengembalikan: `rank`, `user_id`, `display_name`, `avatar_url`, `is_admin`, `unlocked_tiers`, `total_xp`, `period_xp`, `is_me`, `friendship_status`.
2. **`get_my_leaderboard_context(p_scope text, p_period text default 'week')`**
   - Mengembalikan posisi user sendiri + **2 rival tepat di atasnya** (beserta `xp_to_next_rank` = selisih XP ke peringkat di atasnya) untuk blok **`Posisimu & Rival Terdekat`** agar user di peringkat tinggi (mis. `#3.412`) tetap punya target dekat yang realistis.
3. **`search_learners(p_query text, p_limit int default 20)`**
   - Khusus `authenticated`, minimal 2 karakter, mencari `display_name ilike '%' || pattern || '%'` (kecuali diri sendiri), mengembalikan profil publik ringkas + `friendship_status` (`'none' | 'pending_sent' | 'pending_received' | 'accepted'`).
4. **`get_public_learner_profile(p_target_user_id uuid)`**
   - Mengembalikan: `user_id`, `display_name`, `avatar_url`, `is_admin`, `unlocked_tiers`, `badges`, `total_xp`, `global_rank` (null bila `show_on_leaderboard = false`), dan `friendship_status`.

> **Catatan Konsistensi:** Fungsi `refresh_user_xp_summary(p_user_id)` memakai **satu rumus XP** yang persis sama dengan `get_user_stats()` (bila kelak ada perubahan bobot XP, perbarui di satu tempat/helper SQL agar `total_xp` selalu identik).

---

## 4. Arsitektur UI/UX & Titik Integrasi

- **Halaman Baru:** `/dashboard/peringkat` (`src/app/dashboard/peringkat/page.tsx`)
  - Header bersih dengan 2 tab utama: **`Peringkat`** dan **`Teman`** (sinkron dengan query param `?tab=teman`).
  - Tab **`Peringkat`**:
    - Filter kompak: segmented control `Global` / `Teman` + **`Minggu Ini` (default)** / `Sepanjang Waktu`.
    - **Podium Top 3** (desktop sejajar 2–1–3, mobile rapi tanpa overflow) menampilkan avatar, nama, gelar di bawah nama, dan XP `tabular-nums` — tanpa glow/animasi berlebihan.
    - Daftar peringkat `#4–#50` dalam baris seragam; tiap baris bisa diklik untuk membuka `PublicLearnerDialog`.
    - Blok tetap **`Posisimu & Rival Terdekat`** di bawah (untuk user login di luar Top 50) yang menampilkan 2 peringkat di atas + user + label selisih XP konkret.
  - Tab **`Teman`**:
    - Kotak **Cari Pelajar** (debounced, min 2 huruf) dengan tombol `Tambah` / `Menunggu` / `Terima` / `Teman`.
    - Bagian **Permintaan Masuk** (tombol `Terima` & `Tolak`).
    - Bagian **Teman Saya** (avatar, nama, gelar, XP, klik untuk detail, aksi `Hapus teman` dengan konfirmasi).
    - Bagian **Permintaan Terkirim** (aksi `Batalkan`).
- **Komponen Bersama:** `src/components/social/public-learner-dialog.tsx`
  - Dipakai ulang baik dari **Papan Peringkat** maupun dari **Forum** (saat mengklik nama/avatar penulis thread atau balasan).
  - Menampilkan avatar, nama, gelar, tier, total XP, peringkat global, tombol status pertemanan, dan lencana yang bisa di-tap.
- **Notifikasi:**
  - Perluas `NotificationType` di `src/lib/notifications.ts` & ikon/label di `src/components/notification-bell.tsx` untuk `friend_request` dan `friend_accepted` (masuk ke tab `Forum`).
- **Navigasi & Pengaturan:**
  - `src/components/app-sidebar.tsx`: tambah item **`Peringkat`** (`Trophy`, `/dashboard/peringkat`) di grup `Menu utama`.
  - `/dashboard/settings`: tambah toggle **"Tampilkan saya di Peringkat Global"** (`show_on_leaderboard`).

---

## 5. Rencana Implementasi Bertahap

1. **Fase 1 — Database & Security**
   - Buat migration `supabase/migrations/<timestamp>_create_friends_and_leaderboard.sql` (`user_friendships`, kolom `show_on_leaderboard`, tabel `user_xp_summary` + trigger `refresh_user_xp_summary` + backfill awal, RLS, index simetris, trigger `trg_friendship_notify`, dan 4 RPC `SECURITY DEFINER`).
   - Terapkan ke Supabase, jalankan `get_advisors` (`security`), pastikan 0 warning baru.
   - Regenerasi/perbarui `src/lib/database.types.ts`.
2. **Fase 2 — Data Layer & Notifikasi**
   - Buat `src/lib/social.ts` (typed wrapper RPC + mutasi pertemanan + error handling).
   - Update `src/lib/notifications.ts` & `src/components/notification-bell.tsx` untuk `friend_request` dan `friend_accepted`.
   - Tambah unit test `src/test/social.test.ts` (helper status pertemanan, format peringkat, label notifikasi, guard query min 2 karakter).
3. **Fase 3 — UI Papan Peringkat, Tab Teman & Dialog Profil**
   - Buat `src/components/social/public-learner-dialog.tsx`.
   - Buat `src/app/dashboard/peringkat/page.tsx` lengkap dengan podium, filter `Global/Teman` & `Minggu Ini` (default)/`Sepanjang Waktu`, blok `Posisimu & Rival Terdekat`, tab `Teman`, empty state, dan guard Mode Tamu.
   - Tambahkan tautan **`Peringkat`** di `src/components/app-sidebar.tsx` (dan pertimbangkan badge permintaan masuk bila diinginkan).
4. **Fase 4 — Integrasi Forum, Settings & Rilis**
   - Sambungkan klik avatar/nama penulis di Forum (`src/app/dashboard/forum/page.tsx` & `src/components/forum/thread-detail-panel.tsx`) ke `PublicLearnerDialog`.
   - Tambah toggle privasi `show_on_leaderboard` di `/dashboard/settings`.
   - Tambah pengumuman rilis di `src/lib/announcements.ts`.

---

## 6. Checklist Verifikasi

- [ ] Pasangan pertemanan `(A, B)` dan `(B, A)` ditolak oleh unique index simetris; permintaan ke diri sendiri ditolak `CHECK`.
- [ ] User pengirim tidak bisa meng-`UPDATE` status `'pending'` → `'accepted'` (RLS).
- [ ] Notifikasi `friend_request` & `friend_accepted` masuk ke tab Forum pada ikon lonceng tanpa duplikat (`dedupe_key`).
- [ ] Rumus XP di `user_xp_summary` / `get_leaderboard` / `get_public_learner_profile` cocok persis dengan `get_user_stats()`.
- [ ] Trigger `refresh_user_xp_summary` memperbarui `total_xp` & `weekly_xp` (reset otomatis saat `week_key` berganti Senin 00:00 WIB) dan query `get_leaderboard` memakai index `idx_user_xp_summary_*`.
- [ ] Blok `Posisimu & Rival Terdekat` menampilkan 2 peringkat di atas user + selisih XP akurat saat user berada di luar Top 50.
- [ ] User dengan `show_on_leaderboard = false` tidak muncul di `Global`, namun tetap bisa memakai `Teman`.
- [ ] Mode Tamu melihat pratinjau tanpa error RLS dan diarahkan ke `GuestLoginPrompt` saat melakukan aksi sosial.
- [ ] `npx vitest run` & `npx tsc --noEmit` lulus bersih tanpa error baru.
