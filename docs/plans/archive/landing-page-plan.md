# Landing Page (Home) Plan

> **Status Dokumen:** Selesai & Diarsipkan (31 Des 2026). Landing page `/` selalu tampil dalam **light mode** (`forcedTheme="light"` di `ThemeProvider`) dengan CTA utama **Mulai tanpa akun** menuju `/dashboard` (Mode Tamu).

## Prinsip & Nilai Jual Utama
- **100% gratis selamanya** tanpa langganan dan tanpa iklan.
- **Mulai tanpa akun** (Mode Tamu instan di `/dashboard`), login Google hanya saat menyimpan progres lintas perangkat atau berpartisipasi di Forum.
- **Angka kurikulum nyata (live Supabase):**
  - **5.400** kosakata HSK 1–6 (270 deck SRS SM-2)
  - **4.999** kosakata Native & Common
  - **12.850** contoh kalimat
  - **9.684** karakter Hanzi + **214** radikal Kangxi
  - **53** modul terstruktur (400 soal kuis), **36** cerita interaktif (857 kalimat), **14** video (750 segmen), **5** set mendengarkan (50 soal), **32** badge & **25** gelar.
- Tidak menampilkan fitur yang belum siap (*Simulasi Ujian HSK*, *Quiz Membaca*) maupun angka/testimoni fiktif.

## Struktur Halaman (`/`)
1. **Navbar Sticky Tenang (`HeroSection`):** logo `木 JOURNEY.`, tautan anchor (`Ruang belajar`, `Alat Hanzi`, `Komunitas`, `FAQ`), tautan teks `Masuk`, dan tombol `Mulai tanpa akun`.
2. **Hero Editorial Terpusat (`HeroSection`):** headline Mandarin Level 1–6 berbahasa Indonesia dengan watermark Hanzi tipis (`学` / `道`), ringkasan skala materi (`5.400`, `4.999`, `12.850`), serta CTA `Mulai tanpa akun` (`/dashboard`) & `Sudah punya akun` (`/login`) tanpa widget preview agar pengunjung langsung masuk ke pengalaman penuh aplikasi.
3. **Pita Angka Kurikulum (`CurriculumStatsStrip`):** 4 metrik utama `tabular-nums` (`5.400`, `4.999`, `12.850`, `9.684`).
4. **6 Ruang Belajar (`LearningSpacesSection`):** switcher interaktif di desktop + grid kartu di mobile menggunakan ilustrasi asli `public/dashboard/*.jpeg` (`Modul`, `Kosakata`, `Kalimat`, `Mendengarkan`, `Membaca`, `Nonton Video`).
5. **Lab Hanzi & Alat Bantu (`ToolsBentoSection`):** bento grid asimetris untuk *Peta Hanzi & 214 Radikal Kangxi*, *4 Nada & Teks ke Pinyin*, *Cetak Lembar Tulis PDF*, serta *Placement Test, Deck Pribadi, Review Cepat, dan 3 Mini Games*.
6. **Progresi, Lencana & Forum (`ProgressionCommunitySection`):** etalase 5 lencana 3D asli dengan kilau `.badge-coin-shine`, tangga gelar (*Murid Luar* → *Mahaguru Kuil Giok*), serta pratinjau kartu pencapaian Forum & notifikasi 2 tab.
7. **FAQ, Banner Penutup & Footer (`FaqAndFooterSection`):** akordeon 4 FAQ, banner penutup dengan `public/banner-dashboard_light.jpeg`, dan footer (`/dashboard`, `/login`, `/privacy`, `/terms`).

## File Terkait
- `src/app/(landing)/page.tsx`
- `src/app/(landing)/loading.tsx`
- `src/components/landing/hero-section.tsx`
- `src/components/landing/landing-sections.tsx`
- `src/components/theme-provider.tsx` (memaksa light mode khusus `/`, `/login`, `/terms`, `/privacy`)
- `src/proxy.ts` (mengizinkan akses tamu ke `/` dan `/dashboard`)
