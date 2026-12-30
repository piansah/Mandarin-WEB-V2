# Rencana Pengembangan: Quiz Membaca

> **Status Dokumen:** Aktif (dipisahkan 30 Des 2026 dari rencana *Membaca Cerita*). Fitur inti Membaca — katalog `/dashboard/cerita`, detail `StoryDetailSheet`, mode baca `/dashboard/cerita/[slug]/baca`, `+36 XP` tamat baca, dan kartu share Forum — sudah selesai. Dokumen ini khusus merencanakan fitur **kuis pemahaman cerita** (`story_questions` / `cerita_quiz`) yang belum diterapkan.

---

## 1. Fondasi yang Sudah Tersedia

- **Katalog & Pembaca Cerita:** `/dashboard/cerita` (termasuk dukungan `?story=<slug>`), `StoryDetailSheet`, dan pembaca kalimat interaktif `/dashboard/cerita/[slug]/baca` sudah hidup.
- **XP Selesai Membaca:** Menamatkan bacaan memberikan **`+36 XP`** sekali per cerita (`user_scores` dengan `type = "cerita"`, tanpa target harian/kunci urutan) beserta tombol **Bagikan ke Forum** (kartu buku berwarna `accent_color`).
- **Tabel `public.story_questions`:** Sudah dibuat di Supabase lengkap dengan RLS (`SELECT` publik untuk cerita `is_published = true`; tulis khusus admin), saat ini masih berisi **0 soal** dari 36 cerita terbit.
- **Scoring & Share Backend:** Perhitungan XP `cerita_quiz` (`+6–20 XP` pada `src/lib/user-scores.ts` dan Edge Function `get-user-stats`), format `user_scores.meta` (`{ correct, wrong, skip, total }`), serta komponen `SessionResultCard` dengan `shareMeta` sudah siap disambungkan.

---

## 2. Cakupan & Keputusan Produk

- **Sifat kuis:** Opsional sebagai pendamping bacaan — **tidak** menggantikan alur `+36 XP` selesai membaca, tanpa target harian, dan tanpa kunci urutan antar cerita.
- **Visibilitas kondisional:** Tombol kuis di `StoryDetailSheet` dan overlay selesai membaca hanya tampil jika cerita memiliki soal (`question_count > 0`), supaya tidak ada tombol kosong pada cerita yang belum diisi soalnya.
- **Format soal:** 3–5 soal pilihan ganda pemahaman per cerita dengan:
  - Pertanyaan Hanzi (`question_zh`) + terjemahan Indonesia opsional (`question_id`).
  - Toggle mandiri untuk menampilkan/menyembunyikan pinyin & arti.
  - Pembahasan singkat (`explanation_id`) setelah menjawab.
  - Umpan balik audio (answer SFX) sesuai proyek.
- **Berbagi hasil:** Halaman hasil kuis memakai `SessionResultCard` dengan `shareMeta` (`session_type: "Quiz Membaca"`, judul cerita, dan `hsk_level`) agar masuk ke tab **Pencapaian** di Forum.

---

## 3. Skema `public.story_questions` (Sudah Ada)

```sql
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
```

Contoh format `choices`:

```json
[
  { "key": "A", "hanzi": "他去学校了。", "translation_id": "Dia pergi ke sekolah." },
  { "key": "B", "hanzi": "他在家睡觉。", "translation_id": "Dia tidur di rumah." }
]
```

> RLS aktif: `SELECT` publik untuk cerita `is_published = true`; `INSERT/UPDATE/DELETE` khusus admin.

---

## 4. Rencana Implementasi Bertahap

1. **Pengisian Konten Soal (Bertahap)**
   - Mulai dari cerita HSK 1 (3–5 soal per cerita).
   - Siapkan script seed tervalidasi atau form admin sederhana untuk mengelola `story_questions` (validasi `correct_key` wajib ada di `choices`).
2. **Endpoint & Helper Data**
   - Sertakan `question_count` pada API daftar/detail cerita (`GET /api/stories` & `GET /api/stories/[slug]`).
   - Buat endpoint ambil soal kuis (mis. `GET /api/stories/[slug]/quiz` atau gabungkan di detail bila ringan).
   - Sambungkan penyimpanan & pembacaan skor ke `user_scores` (`type = "cerita_quiz"`) lengkap dengan `meta: { correct, wrong, skip, total }` agar tersinkronisasi lintas perangkat.
3. **UI Quiz Membaca**
   - Buat halaman sesi kuis `/dashboard/cerita/[slug]/quiz`.
   - Tambahkan tombol **Kerjakan Quiz** di `StoryDetailSheet` (bersama indikator skor terbaik jika pernah dikerjakan) dan di overlay selesai membaca (hanya muncul bila `question_count > 0`).
   - Gunakan `SessionResultCard` dengan `shareMeta` (`session_type: "Quiz Membaca"`) dan answer SFX.
4. **Verifikasi**
   - Pastikan cerita dengan `0` soal tidak menampilkan tombol kuis.
   - Uji cerita dengan soal: alur jawab, pembahasan, simpan `user_scores` + `meta`, reload lintas sesi/perangkat, guest mode (`GuestLoginPrompt`), dan share ke Forum tab **Pencapaian**.
