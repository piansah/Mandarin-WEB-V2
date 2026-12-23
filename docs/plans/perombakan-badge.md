# Draft Rencana Perombakan Badge

**Status:** Tahap aktif 29 badge sudah diimplementasikan. Membaca dan Mendengarkan tetap ditunda ke rencana berikutnya.

## Ringkasan

Seluruh rencana mencakup **41 badge dalam delapan kategori**. Tahap saat ini berisi 29 badge dalam enam kategori; 12 badge Membaca dan Mendengarkan ditunda ke tahap rencana berikutnya. Badge diberikan bertingkat: jika pengguna melewati suatu ambang, semua badge pada ambang yang lebih rendah dalam kategori yang sama juga dianggap didapat.

| Kategori | Jumlah | Ambang / badge | Tahap |
| --- | ---: | --- | --- |
| Streak | 3 | 7 hari, 14 hari, 1 bulan (30 hari) berturut-turut | Saat ini |
| Quiz deck | 5 | 10, 50, 100, 200, 250 quiz deck selesai | Saat ini |
| Quiz deck sempurna | 5 | 1, 5, 10, 25, 50 deck berbeda mendapat nilai 100% | Saat ini |
| Modul dan quiz | 6 | Modul Pemula, Modul Menengah, Modul Lanjut, Modul Fasih, Modul Master, Modul Maestro | Saat ini |
| Kosakata dikuasai | 5 | 100, 500, 1.000, 2.000, 5.000 kata | Saat ini |
| Tier | 5 | Murid Baru, Penjejak Awan, Cendekia Giok, Master Hanzi, Maestro Mandarin | Saat ini |
| Membaca | 6 | 5, 10, 20, 30, 40, 60 paket selesai | Rencana berikutnya |
| Mendengarkan | 6 | 5, 10, 20, 30, 40, 60 paket selesai | Rencana berikutnya |

## Kunci badge untuk artwork

Gunakan kunci stabil berikut untuk memasangkan artwork dengan definisi badge di kode:

### Streak

`streak_7`, `streak_14`, `streak_1_month`

Artwork: `public/badge/streak/7_hari.png`, `14_hari.png`, dan `1_bulan.png`.

### Quiz deck

`quiz_deck_10`, `quiz_deck_50`, `quiz_deck_100`, `quiz_deck_200`, `quiz_deck_250`

### Quiz deck sempurna

`quiz_deck_perfect_1`, `quiz_deck_perfect_5`, `quiz_deck_perfect_10`, `quiz_deck_perfect_25`, `quiz_deck_perfect_50`

Artwork quiz sempurna sudah tersedia di `public/badge/quiz deck/`: `1_quiz_sempurna.png`, `5_quiz_sempurna.png`, `10_quiz_sempurna.png`, `25_quiz_sempurna.png`, dan `50_quiz_sempurna.png`. Saat implementasi, petakan masing-masing file ke kunci dengan ambang yang sama.

### Modul dan quiz

`module_pemula`, `module_menengah`, `module_lanjut`, `module_fasih`, `module_master`, `module_maestro`

| Badge modul | Cakupan HSK |
| --- | --- |
| Modul Pemula | HSK 1 |
| Modul Menengah | HSK 2 |
| Modul Lanjut | HSK 3 |
| Modul Fasih | HSK 4 |
| Modul Master | HSK 5 |
| Modul Maestro | HSK 6 |

### Kosakata dikuasai

`vocabulary_100`, `vocabulary_500`, `vocabulary_1000`, `vocabulary_2000`, `vocabulary_5000`

### Tier

`tier_murid_baru`, `tier_penjejak_awan`, `tier_cendekia_giok`, `tier_master_hanzi`, `tier_maestro_mandarin`

### Membaca

`reading_5`, `reading_10`, `reading_20`, `reading_30`, `reading_40`, `reading_60`

### Mendengarkan

`listening_5`, `listening_10`, `listening_20`, `listening_30`, `listening_40`, `listening_60`

Format dan nama file gambar final mengikuti artwork yang nanti disiapkan. Kunci di atas tidak bergantung pada ekstensi atau format gambar.

## Aturan pencapaian

1. **Quiz deck:** hitung deck Flashcard unik yang quiz akhirnya sudah dinyatakan selesai/lulus. Quiz modul atau quiz lain tidak ikut hitungan ini.
2. **Quiz deck sempurna:** hitung deck Flashcard berbeda yang hasil quiz-nya mencapai 100%. Mengulang deck yang sama tidak menambah jumlah deck sempurna.
3. **Modul dan quiz:** badge Modul Pemula, Modul Menengah, Modul Lanjut, Modul Fasih, Modul Master, dan Modul Maestro masing-masing terbuka setelah seluruh modul beserta quiz terkait pada HSK yang dipetakan tuntas. Nama kategori badge modul ini terpisah dari nama tier pengguna.
4. **Kosakata:** gunakan jumlah kosakata yang dianggap dikuasai oleh mekanisme progres kosakata yang sudah ada.
5. **Tier:** badge terbuka ketika tier bersangkutan sudah terbuka.
6. **Membaca dan Mendengarkan:** hitung paket yang selesai, bukan jumlah soal atau jumlah sesi percobaan.
7. Semua pencapaian dihitung ulang dari progres pengguna agar badge tetap muncul setelah login di perangkat lain.

## Pemetaan nama tier

| Tier | HSK |
| --- | --- |
| Murid Baru | HSK 1–2 |
| Penjejak Awan | HSK 3 |
| Cendekia Giok | HSK 4 |
| Master Hanzi | HSK 5 |
| Maestro Mandarin | HSK 6 |

Nama tier mengikuti lima tahap progres yang diberikan: Murid Baru untuk onboarding awal; Penjejak Awan untuk gerak dan konsistensi; Cendekia Giok sebagai tahap tengah yang bernuansa terpelajar; Master Hanzi untuk penguasaan karakter dan kosakata; serta Maestro Mandarin sebagai tahap tertinggi. Pemetaan HSK di atas mempertahankan pembagian lima tier yang sudah ada. Nama dan mapping perlu diterapkan konsisten pada urutan tier, teks UI, avatar yang mensyaratkan tier, dan logika pembukaan tier. Gelar XP tetap merupakan sistem terpisah dari tier dan badge.

## Implementasi tahap aktif

1. Profil menyediakan 29 badge dengan artwork dan menampilkan badge yang sudah dimiliki pengguna.
2. Streak dihitung dari hari belajar berturut-turut terbaik; ambangnya 7, 14, dan 30 hari.
3. Quiz deck menghitung deck Flashcard default berbeda dengan skor minimal 80%; quiz sempurna menghitung deck berbeda dengan skor 100%.
4. Badge modul HSK terbuka setelah semua modul terbit pada HSK tersebut selesai dan setiap quiz terkait mencapai nilai lulus 70% sesuai aturan quiz modul saat ini.
5. Badge kosakata memakai hitungan kartu yang dikuasai menurut aturan progres yang sudah ada: kualitas 4 atau 5, dengan fallback `srs_level >= 1` untuk kartu lama tanpa `last_quality`.
6. Badge tier mengikuti daftar tier yang sudah terbuka di akun.
7. Nama tier di Profil memakai Murid Baru, Penjejak Awan, Cendekia Giok, Master Hanzi, dan Maestro Mandarin; nilai internal tier tetap dipakai untuk progres dan database.

## Tahap berikutnya

- Tambahkan 6 badge Membaca dan 6 badge Mendengarkan setelah sumber progres paket selesai ditetapkan.
- Badge `Quiz Pertama` tidak termasuk dalam katalog baru; milestone streak yang aktif adalah 7 hari, 14 hari, dan 1 bulan.

Implementasi tahap aktif memakai progres yang sudah ada dan tidak menambah tabel database.
