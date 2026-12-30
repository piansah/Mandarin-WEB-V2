# Rencana Fitur Membaca / Cerita Interaktif

> **Status Dokumen:** Selesai & ditutup (diarsipkan 30 Des 2026). Kuis pemahaman (`story_questions` / `cerita_quiz`) tetap dicatat sebagai rencana opsional di Bagian 5.

Rencana pengembangan ulang fitur **Membaca (Cerita Interaktif)** terinspirasi dari referensi perpustakaan cerita HSK: katalog dengan rak **Lanjutkan membaca**, **Bisa dibaca sekarang**, dan kategori cerita; halaman detail cerita lengkap dengan hero cover, sinopsis, **Kosakata di cerita ini**, **Tata bahasa**, dan **Ulasan pembaca**.

> **Catatan Arsitektur Penting:**  
> Daftar **Kosakata di cerita ini** **tidak** menggunakan tabel database terpisah. Teks cerita (`story_sentences.hanzi`) disegmentasi menggunakan kamus utama yang sudah ada (`flashcard_cards`), lalu *pinyin*, *arti Indonesia*, dan *level HSK* di-lookup langsung dari `flashcard_cards`.

---

## 1. Tujuan & Cakupan Fitur

### A. Halaman Katalog (`/dashboard/cerita`)
- **Rak "Lanjutkan membaca"**: kartu horizontal menampilkan cover mini, judul, progres `Kalimat X dari Y`, progress bar, dan tombol putar/lanjut.
- **Rak "Bisa dibaca sekarang"**: carousel buku vertikal (cover, badge `HSK X`, label `Gratis`/`Premium` opsional, judul Indonesia, judul Hanzi, penulis, estimasi menit baca, jumlah favorit).
- **Rak per kategori** (mis. *Cerita Anak*, *Fabel*, *Sastra Klasik*).

### B. Halaman Detail Cerita (`/dashboard/cerita/[slug]`)
- **Hero Banner**: cover buku di kiri, kategori + badge `HSK X`, judul Indonesia & Hanzi, nama penulis, metadata (`X menit`, `Sekali duduk`, `X soal`), tombol utama **Mulai / Lanjutkan membaca**, serta aksi **Favorit**, **Ulasan**, dan **Bagikan**.
- **Sinopsis & Tag Tema**: paragraf pembuka tebal, ringkasan cerita, dan pill tag tema (mis. *Rasa ingin tahu*, *Milik orang lain*).
- **Kosakata di cerita ini** *(tanpa tabel terpisah)*:
  - Dikelompokkan otomatis menjadi:
    - **Kosakata HSK `N`** (sesuai level cerita)
    - **Di atas HSK `N`** (badge level HSK masing-masing kata)
  - Setiap kartu menampilkan Hanzi, pinyin bernada, arti singkat, dan tombol audio TTS.
- **Tata Bahasa** *(opsional / kolom kanan)*: daftar pola tata bahasa yang muncul dalam cerita beserta badge HSK dan accordion penjelasan singkat.
- **Ulasan Pembaca**: kartu ulasan user dengan avatar/inisial, waktu relatif, isi ulasan, tombol **Membantu** (like/vote), serta aksi **Laporkan** / **Blokir**.
- **Atribusi Penulis**: catatan penulis asli dan sumber adaptasi di bagian bawah.

### C. Mode Pembaca Interaktif (`/dashboard/cerita/[slug]/baca`)
- Membaca kalimat per kalimat (`Kalimat X dari Y`) dengan:
  - Toggle pinyin & terjemahan Indonesia.
  - Ketuk kata untuk melihat popup arti + pinyin (lookup dari `flashcard_cards`) dan tombol audio TTS.
  - Auto-save progres kalimat terakhir ke `story_progress`.
- Di akhir cerita: tombol **Selesai membaca** menyimpan progres tamat ke `story_progress` dan mencatat `+36 XP` (`user_scores` `type = "cerita"`, tanpa target harian/kunci urutan), lalu menampilkan overlay selesai lengkap dengan tombol **Bagikan ke Forum** (Kartu Cerita bersampul + tautan langsung ke cerita).
- **Kuis Pemahaman** (`story_questions` / `cerita_quiz`): **ditunda / rencana masa depan** (lihat Bagian 5).

---

## 2. Strategi Segmentasi Kosakata (Tanpa Tabel Terpisah)

Karena tidak boleh membuat tabel `story_vocab` terpisah:

1. **Ambil teks cerita** dari `story_sentences` (urut `order_index`), gabungkan seluruh `hanzi`.
2. **Normalisasi & Segmentasi (Maximum Matching / Trie atau `Intl.Segmenter("zh-CN")`)**:
   - Gunakan daftar `hanzi` dari `flashcard_cards` (di-cache di server/memory atau query batch unik token).
   - Hilangkan tanda baca Mandarin (`。，！？、“”：；（）`) dan duplikat, pertahankan urutan kemunculan pertama.
3. **Lookup ke `flashcard_cards`**:
   - Ambil field: `id`, `hanzi`, `pinyin`, `meaning_id` (atau kolom arti yang dipakai proyek), dan `hsk_level` (via relasi `set_id` → `flashcard_sets.hsk_level` jika level disimpan di set).
4. **Pengelompokan otomatis di UI**:
   - `word.hsk_level <= story.hsk_level` → masuk grup **Kosakata HSK {story.hsk_level}**.
   - `word.hsk_level > story.hsk_level` → masuk grup **Di atas HSK {story.hsk_level}**.
5. **Performa**:
   - Hitung sekali di server (`GET /api/stories/[slug]`) dengan cache HTTP/revalidate (karena teks cerita jarang berubah).

---

## 3. Skema Database & Storage (Supabase / PostgreSQL)

> Tidak ada tabel kosakata cerita terpisah. Semua referensi kata menggunakan `flashcard_cards`.

### Storage Bucket (Sampul Buku)
- Gunakan bucket publik **Supabase Storage** bernama **`story-covers`** (karena belum migrasi ke R2).
- Path file: `story-covers/<story-slug>.webp` (atau `.jpg`/`.png`, disarankan kompres ke WebP).
- Kolom `stories.cover_url` menyimpan URL publik hasil upload dari bucket tersebut (bukan file gambar/base64 di dalam tabel).
- Akses bucket: `SELECT` publik; `INSERT/UPDATE/DELETE` khusus admin.

```sql
-- 1. Metadata Cerita
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title_id text not null,
  title_zh text not null,
  author text,
  category text not null default 'Cerita Anak',
  hsk_level smallint not null check (hsk_level between 1 and 9),
  cover_url text,
  accent_color text, -- warna hero banner menyesuaikan cover (mis. #8a5223)
  estimated_minutes smallint not null default 5,
  is_premium boolean not null default false,
  synopsis_lead text,
  synopsis_body text,
  tags text[] not null default '{}',
  grammar_notes jsonb not null default '[]', -- [{ pattern, meaning_id, hsk_level, example }]
  attribution text,
  is_published boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Isi Cerita (kalimat per kalimat)
create table if not exists public.story_sentences (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  order_index integer not null,
  hanzi text not null,
  pinyin text,
  translation_id text not null,
  audio_url text, -- opsional, jika sudah di-cache di Storage/R2
  unique (story_id, order_index)
);

-- 3. Soal Kuis Pemahaman Cerita
create table if not exists public.story_questions (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  order_index integer not null,
  question_zh text not null,
  question_id text,
  choices jsonb not null, -- [{ key: "A", hanzi: "...", translation_id: "..." }]
  correct_key text not null,
  explanation_id text,
  unique (story_id, order_index)
);

-- 4. Progres Baca User
create table if not exists public.story_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  story_id uuid not null references public.stories(id) on delete cascade,
  last_sentence_index integer not null default 0,
  total_sentences integer not null default 0,
  is_completed boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, story_id)
);

-- 5. Favorit / Like Cerita
create table if not exists public.story_favorites (
  user_id uuid not null references auth.users(id) on delete cascade,
  story_id uuid not null references public.stories(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, story_id)
);

-- 6. Ulasan Pembaca
create table if not exists public.story_reviews (
  id uuid primary key default gen_random_uuid(),
  story_id uuid not null references public.stories(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  body text not null check (char_length(body) between 3 and 1000),
  helpful_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 7. Vote "Membantu" pada Ulasan
create table if not exists public.story_review_votes (
  review_id uuid not null references public.story_reviews(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (review_id, user_id)
);

-- Index pendukung
create index if not exists idx_stories_published on public.stories (is_published, hsk_level, sort_order);
create index if not exists idx_story_sentences_story on public.story_sentences (story_id, order_index);
create index if not exists idx_story_progress_user on public.story_progress (user_id, updated_at desc);
create index if not exists idx_story_reviews_story on public.story_reviews (story_id, created_at desc);
```

### Kebijakan Keamanan (RLS)
- `stories`, `story_sentences`, `story_questions`: `SELECT` publik untuk `is_published = true`; `INSERT/UPDATE/DELETE` khusus admin.
- `story_progress`, `story_favorites`, `story_review_votes`: `ALL` hanya untuk `auth.uid() = user_id`.
- `story_reviews`: `SELECT` publik untuk semua user; `INSERT/UPDATE/DELETE` hanya untuk pemilik (`auth.uid() = user_id`).

---

## 4. Rencana Implementasi Bertahap

1. **Database & API**
   - Jalankan migrasi SQL di atas pada Supabase.
   - Buat endpoint:
     - `GET /api/stories` (daftar cerita, rak lanjut baca, count favorit).
     - `GET /api/stories/[slug]` (detail cerita + hasil segmentasi & lookup `flashcard_cards` + ulasan).
     - `POST /api/stories/[slug]/progress` (simpan `last_sentence_index` & `is_completed`).
     - `POST /api/stories/[slug]/favorite` (toggle favorit).
     - `POST /api/stories/[slug]/reviews` & `POST /api/stories/reviews/[id]/helpful`.
2. **Helper Segmentasi**
   - Buat `src/lib/story-vocab.ts` untuk segmentasi kalimat cerita dan pencocokan ke `flashcard_cards`.
3. **UI Frontend**
   - Bangun katalog `/dashboard/cerita`, detail `/dashboard/cerita/[slug]`, dan mode baca `/dashboard/cerita/[slug]/baca`.
   - Hubungkan kembali menu **Membaca** di `app-sidebar.tsx` dan `mobile-bottom-nav.tsx` setelah fitur siap.
4. **Verifikasi**
   - Uji guest mode (bisa baca/preview, simpan progres & favorit diarahkan ke `GuestLoginPrompt`).
   - Uji akurasi segmentasi kata terhadap `flashcard_cards` pada 1–2 cerita HSK 1.

---

## 5. Keputusan Produk & Rencana Masa Depan: Kuis Cerita

- **Status saat ini (Des 2026):** Fitur Membaca fokus pada pengalaman membaca bebas tanpa target harian maupun kunci urutan seperti Modul, Kosakata, Kalimat, dan Mendengarkan. Menamatkan cerita melalui tombol **Selesai membaca** memberikan **`+36 XP`** sekali per cerita (`user_scores` `type = "cerita"`), dan hasilnya dapat dibagikan ke Forum sebagai kartu buku.
- **Kuis Pemahaman Cerita (ditunda / masih dipertimbangkan):**
  - Fondasi backend sudah tersedia: tabel `public.story_questions` (saat ini **0 soal** dari 36 cerita terbit) serta perhitungan XP `cerita_quiz` (`+6–20 XP` pada `src/lib/user-scores.ts` dan Edge Function `get-user-stats`).
  - Pembuatan UI kuis dan pengisian soal ditunda sampai diputuskan apakah Membaca akan tetap murni sebagai ruang baca santai atau ditambah kuis pemahaman opsional.
  - **Jika nanti dilanjutkan:** isi `story_questions` bertahap (mis. 3–5 soal per cerita HSK 1 terlebih dahulu), pasang tautan kuis opsional di overlay selesai membaca (tanpa menggantikan alur `+36 XP` selesai membaca), lalu sambungkan skor ke `saveUserScore("cerita_quiz", ...)` dan `SessionResultCard`.
