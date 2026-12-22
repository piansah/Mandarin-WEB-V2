# Rencana Fitur Latihan Mendengar

**Status:** halaman pengguna, API sesi, pemeriksaan jawaban, skor, dan aturan kunci level sudah dibuat. UI authoring/import konten admin belum dibuat.  
**Cakupan:** dua tabel konten; percakapan dengan TTS per suara; enam identitas karakter tetap berdasarkan voice code; pilihan jawaban; level paket; filter HSK; dan pembukaan paket berdasarkan quiz deck milestone. Schema aktif memakai kolom `level`, bukan `topic`.

## Tujuan

Pengguna mendengarkan percakapan Mandarin, lalu mendengar pertanyaan pemahaman dari narator yang berada di luar percakapan. Pertanyaan ditampilkan terpisah tepat di atas opsi jawaban. Pengguna memilih satu dari empat jawaban. Jawaban dapat berupa kosakata, frasa, atau kalimat singkat, dalam Hanzi, arti Bahasa Indonesia, atau keduanya. Teks percakapan, pinyin, dan terjemahan dapat ditampilkan sebagai bantuan belajar.

## Alur latihan

1. Pengguna memilih paket dan memulai sesi tetap berisi **10 soal**. Paket harus mempunyai minimal 10 soal valid; pengguna tidak memilih jumlah soal. Status draf/terbit sudah dihapus. Paket yang terkunci tetap tampil dengan ikon gembok.
2. Satu soal menampilkan tombol putar berbentuk lingkaran dan tiga pilihan kecepatan tetap: Normal 1×, Pelan 0,75×, dan Lambat 0,5×. Pertanyaan serta empat pilihan langsung tampil dalam Hanzi; tombol bantuan menampilkan pinyin terlebih dahulu, lalu arti.
3. Audio membacakan semua baris percakapan secara berurutan, lalu pertanyaan dengan suara narator. Tiap dialog memakai suara berdasarkan `voice_code` karakter; narator memakai voice code `E` kecuali ditentukan lain.
4. Pengguna memilih jawaban. Tombol **Periksa Jawaban** aktif setelah memilih.
5. Setelah diperiksa, tampilkan benar/salah dan penjelasan jika tersedia. Pengguna lanjut ke soal berikutnya.
6. Header menampilkan nomor soal dan jumlah benar. Akhir sesi menampilkan skor.

### Bentuk UI dialog

- Pada layar lebar, satu panel berisi audio dan jawaban, panel lain berisi percakapan. Di mobile panel ditumpuk.
- Jawaban berada di bawah audio.
- Transkrip ditampilkan sebagai percakapan chat, bukan daftar baris tabel. Transkrip diburamkan saat sesi dimulai dan dapat dibuka pengguna.
- Bubble kiri/kanan menampilkan foto profil lingkaran 48 px dengan border warna primary. Posisi bubble mengikuti identitas/urutan pembicara.
- Nama tetap dipetakan oleh voice code dan tampil satu baris sebagai **Hanzi – pinyin**. Pinyin memakai komponen tone global dan mengikuti tombol tampilan pinyin/arti.
- Saat transkrip dibuka, setiap bubble menampilkan hanzi, pinyin, dan arti.
- Percakapan berisi giliran karakter saja. Pertanyaan tidak menjadi bubble dan tidak dimasukkan ke transcript.
- Pertanyaan pemahaman tampil terpisah di panel jawaban, tepat di atas opsi. Arahan di atas pertanyaan berbunyi “Dengarkan percakapan, lalu jawab pertanyaan.” Hanzi tampil sejak awal; satu tombol ikon menampilkan pinyin bertone terlebih dahulu, lalu arti, untuk pertanyaan serta semua pilihan. Ketukan berikutnya mengulang tampilan dari Hanzi saja. Tidak ada label “Pertanyaan narator” yang terlihat.
- Audio pertanyaan disintesis sebagai klip terpisah dengan suara narator, kemudian disambung setelah semua klip percakapan. Identitas narator ikut mendapat highlight selama klip pertanyaan diputar.
- Tombol pinyin/arti pada percakapan tetap memakai siklus empat tap: awal keduanya tampil; tap 1 menyembunyikan pinyin; tap 2 menyembunyikan arti juga; tap 3 menampilkan arti; tap 4 menampilkan pinyin kembali. Tombol bantuan pertanyaan dan opsi bekerja terpisah dalam tiga tahap: Hanzi, Hanzi+pinyin, lalu Hanzi+pinyin+arti.
- Pertanyaan diajukan oleh narator yang tidak menjadi tokoh dalam percakapan. Pertanyaan menilai pemahaman isi dialog, misalnya jumlah anggota keluarga atau apakah seseorang memiliki adik. Jawabannya harus bisa ditemukan atau disimpulkan dari percakapan.
- Teks instruksi UI hanya memberi arahan; pertanyaan soal berasal dari field `prompt`.
- Jarak antar bubble memberi pemisah antargiliran. Di layar sempit bubble memakai lebar yang cukup untuk membaca hanzi tanpa membuat layout melebar.
- Bubble hanya membungkus isi percakapan. Area transkrip tidak diberi card tambahan di dalam card utama soal.
- Pinyin di empat pilihan jawaban juga memakai komponen tone global.

## TTS percakapan

Dialog dan prompt memakai endpoint `/api/tts`. Setiap giliran karakter dikirim terpisah memakai voice ID pembicaranya; prompt dikirim sebagai klip terakhir dengan voice ID narator. Semua klip didecode dan disambung di browser sebelum diputar, dengan jeda lebih jelas sebelum pertanyaan. Dengan ini pergantian suara tetap terdengar dan tidak ada jeda jaringan di antara baris. Teks Hanzi tidak digabung menjadi satu permintaan TTS karena satu permintaan hanya menggunakan satu suara. Kecepatan diterapkan pada audio hasil gabungan.

Semua enam voice ID Edge TTS yang sudah diizinkan project dipakai. Setiap suara punya voice code sendiri:

| Voice code | Karakter | Gender | Voice ID | Foto di `public/char` |
| --- | --- | --- | --- | --- |
| A | 李明 (Lǐ Míng) | Pria | `zh-CN-YunxiNeural` | `Li Ming.jpeg` |
| B | 王月 (Wáng Yuè) | Wanita | `zh-CN-XiaoxiaoNeural` | `Wang Yue.jpeg` |
| C | 陈天 (Chén Tiān) | Pria | `zh-CN-YunyangNeural` | `Chen Tian.jpeg` |
| D | 张美 (Zhāng Měi) | Wanita | `zh-CN-XiaoyiNeural` | `Zhang Mei.jpeg` |
| E | 大明 (Dà Míng) | Pria | `zh-CN-YunjianNeural` | `Daming.jpeg` |
| F | 小雨 (Xiǎo Yǔ) | Wanita | `zh-CN-XiaoxuanNeural` | `Xiaou.jpeg` |

Nama, pinyin, foto, dan voice ID dipetakan tetap berdasarkan `voice_code`, bukan berdasarkan HSK atau level paket. Setiap pembicara di JSON tetap menyimpan `id` dan `voice_code`; API menormalkan nama tampil dari kode suara. Kombinasi suara tidak dibatasi ke pasangan tertentu, jadi konteks dapat memakai pria-pria, wanita-wanita, atau campuran. Pinyin nama dan percakapan memakai komponen `TonePinyin` global.

Pemutaran sesi menyintesis audio lewat `/api/tts` dan menyimpan buffer gabungan sementara di memori browser per soal. Teks listening hanya dicache ke bucket bila ditemukan sebagai `question_json.dialogue[].hanzi` atau `question_json.prompt.hanzi` pada `listening_questions`; mekanisme ini tidak memakai kolom publish.

## Tabel konten — dua saja

### 1. `listening_sets` — paket latihan

| Kolom | Tipe usulan | Kegunaan |
| --- | --- | --- |
| `id` | `uuid` PK | ID paket |
| `title` | `text` not null | Nama paket |
| `description` | `text` nullable | Deskripsi singkat |
| `level` | `text` nullable | Label tingkat paket, ditampilkan sebagai pill di daftar |
| `hsk_level` | `integer` nullable, rentang 1–9 | Tingkat HSK utama paket jika ditentukan |
| `sort_order` | `integer` default 0 | Urutan paket |
| `created_at`, `updated_at` | `timestamptz` | Waktu pembuatan/perubahan |

Kolom publish/draft telah dihapus dari kedua tabel. Jumlah soal tetap dihitung oleh API untuk validasi kesiapan paket (minimal 10 soal), tetapi tidak ditampilkan di kartu. Kolom `level` menggantikan `topic`; migration `20261221150000_rename_listening_topic_to_level.sql` melakukan rename jika database belum memiliki kolom `level`.

### 2. `listening_questions` — satu row per soal

| Kolom | Tipe usulan | Kegunaan |
| --- | --- | --- |
| `id` | `uuid` PK | ID soal |
| `set_id` | `uuid` FK → `listening_sets.id` | Paket pemilik soal; cascade delete |
| `question_index` | `integer` | Urutan soal; unik per paket |
| `question_json` | `jsonb` not null | Karakter, percakapan per baris, dan pertanyaan narator terpisah |
| `answers_json` | `jsonb` not null | Empat opsi, kunci benar, dan penjelasan |
| `created_at`, `updated_at` | `timestamptz` | Waktu pembuatan/perubahan |

Dengan rancangan ini, dialog, transkrip, pilihan, dan kunci tidak membutuhkan tabel terpisah. Urutan dialog disimpan sesuai urutan elemen array JSON.

### Bentuk `question_json`

```json
{
  "speakers": [
    { "id": "p1", "label": "李明", "voice_code": "A" },
    { "id": "p2", "label": "小雨", "voice_code": "F" }
  ],
  "prompt": {
    "hanzi": "李明有几个弟弟？",
    "pinyin": "Lǐ Míng yǒu jǐ ge dìdi?",
    "translation_id": "Li Ming punya berapa adik laki-laki?",
    "voice_code": "E"
  },
  "dialogue": [
    {
      "speaker_id": "p1",
      "hanzi": "我有一个弟弟。",
      "pinyin": "Wǒ yǒu yí ge dìdi.",
      "translation_id": "Aku punya seorang adik laki-laki.",
      "pause_after_ms": 350
    },
    {
      "speaker_id": "p2",
      "hanzi": "我也有一个弟弟。",
      "pinyin": "Wǒ yě yǒu yí ge dìdi.",
      "translation_id": "Aku juga punya seorang adik laki-laki.",
      "pause_after_ms": 350
    },
    {
      "speaker_id": "p1",
      "hanzi": "我弟弟今年两岁。",
      "pinyin": "Wǒ dìdi jīnnián liǎng suì.",
      "translation_id": "Adik laki-lakiku tahun ini berumur dua tahun.",
      "pause_after_ms": 350
    }
  ]
}
```

`speakers[].id` harus unik dalam soal. `voice_code` hanya menerima `A`, `B`, `C`, `D`, `E`, atau `F`; kode ini menentukan suara TTS dan karakter tetap. API mengganti nama mentah dari JSON dengan nama dan pinyin karakter sesuai voice code, lalu melampirkan path foto. Setiap `dialogue[].speaker_id` harus merujuk ke salah satu ID tersebut.

`prompt` adalah pertanyaan pemahaman dari narator dan tidak punya `speaker_id`, tidak dirender sebagai bubble, dan tidak menambah tokoh percakapan. `voice_code` opsional; jika tidak ada, gunakan `E` (`zh-CN-YunjianNeural`). `dialogue` hanya memuat dialog karakter. API tetap dapat membaca data lama yang menandai satu baris sebagai `is_question_line: true`; baris lama itu dikeluarkan dari transcript dan dipindahkan menjadi prompt saat respons dibentuk.

### Bentuk `answers_json`

```json
{
  "choices": [
    {
      "key": "A",
      "hanzi": "李明有一个弟弟。",
      "pinyin": "Lǐ Míng yǒu yí ge dìdi.",
      "translation_id": "Li Ming punya satu adik laki-laki."
    },
    {
      "key": "B",
      "hanzi": "李明有一个妹妹。",
      "pinyin": "Lǐ Míng yǒu yí ge mèimei.",
      "translation_id": "Li Ming punya satu adik perempuan."
    },
    {
      "key": "C",
      "hanzi": "李明有两个弟弟。",
      "pinyin": "Lǐ Míng yǒu liǎng ge dìdi.",
      "translation_id": "Li Ming punya dua adik laki-laki."
    },
    {
      "key": "D",
      "hanzi": "李明没有弟弟。",
      "pinyin": "Lǐ Míng méiyǒu dìdi.",
      "translation_id": "Li Ming tidak punya adik laki-laki."
    }
  ],
  "correct_key": "A",
  "explanation_id": "Li Ming mengatakan bahwa ia punya satu adik laki-laki."
}
```

Setiap pilihan dapat mengandung `hanzi`, `pinyin`, dan `translation_id`; jawaban boleh satu kata atau kalimat singkat. Hanzi selalu menjadi tampilan awal; ikon bantuan pertama menampilkan pinyin bertone, kemudian arti. Field `display_mode` dari format lama diabaikan oleh UI. API sesi memeriksa empat key unik (`A`–`D`) dan `correct_key`; UI validator authoring admin belum dibuat.

## Batas keamanan untuk kunci jawaban

Karena `correct_key` ada di JSON jawaban, payload mentah tidak dikirim ke browser sebelum pemeriksaan. API GET `/api/listening/sets/[id]` hanya mengirim `question_json`, pilihan, dan mode tampilan. API POST pada route yang sama membaca `correct_key`, memvalidasi pilihan, lalu mengembalikan hasil dan penjelasan. Akses daftar/soal memakai client server admin; endpoint tetap memeriksa sesi login pengguna.

## Buka level dari quiz deck

Setiap paket mendengar punya milestone global yang berurutan setelah pengurutan berdasarkan `hsk_level`, `sort_order`, judul, lalu ID. Paket ke-`n` memerlukan quiz flashcard deck ke-`n × 5` selesai:

| Urutan paket mendengar | Milestone quiz deck |
| ---: | ---: |
| 1 | 5 |
| 2 | 10 |
| 3 | 15 |
| 4 | 20 |
| … | … |
| 10 | 50 |

Nomor deck diambil dari deck default yang diurutkan berdasarkan ID, sama seperti daftar deck. Quiz dianggap selesai jika ada row milik pengguna di `user_scores` dengan `type = 'quiz'` dan `key` sama dengan ID deck milestone; tidak ada ambang nilai minimum. Tiap paket diperiksa sendiri; kode tidak mensyaratkan milestone paket sebelumnya. Level HSK tidak mereset hitungan milestone. Jadi, jika paket mendengar HSK 2 berada di urutan 4–10, paketnya terbuka pada quiz deck 20, 25, 30, 35, 40, 45, dan 50, meskipun Deck 50 sudah HSK 3.

Daftar tetap menampilkan paket terkunci dengan tombol dan ikon gembok. Tidak ada teks petunjuk milestone di kartu. GET sesi dan POST pemeriksaan jawaban juga memvalidasi akses, sehingga URL sesi langsung tidak melewati kunci.

## Authoring admin

1. UI pengelolaan konten admin belum dibuat. Status draf/terbit sudah tidak ada pada schema.
2. Admin mengisi JSON dialog, termasuk label unik tiap pembicara, `voice_code` A–F, hanzi, pinyin, arti, dan baris pertanyaan yang diucapkan di akhir. Tidak ada prompt pertanyaan kedua.
3. Admin mengisi JSON jawaban: empat opsi yang bisa berupa kosakata, frasa, atau kalimat singkat; mode tampil Hanzi, arti, atau keduanya; kunci benar; serta penjelasan opsional.
4. Preview menguji pemutaran dialog dengan semua voice code A–F, tiga pilihan kecepatan, pilihan tampilan jawaban, transkrip, dan layout mobile.
5. Validasi memastikan struktur JSON benar. Paket dapat dimainkan setelah memiliki 10 soal valid dan milestone quiz deck pengguna terpenuhi.

## Skor dan penyimpanan progres

Skor akhir masuk ke mekanisme skor yang sudah ada, bukan ke tabel attempt baru:

1. Setelah 10 soal selesai, hitung `score = correct_count / 10 * 100` sebagai persentase integer.
2. Simpan melalui `saveUserScore("listening_session", `set:${setId}`, score, meta)` ke tabel `user_scores` yang sudah ada. Metadata menyimpan jumlah benar dan jumlah soal. `key` per paket membuat skor terbaik pengguna untuk paket itu tetap tersimpan.
3. Tipe `listening_session` dan `modul_quiz` sudah ditambahkan ke `ScoreType` di `src/lib/user-scores.ts`. Migration `supabase/migrations/20261221092742_add_modul_quiz_and_listening_score_types.sql` memperbarui constraint `user_scores_type_check` dan memindahkan hasil kuis modul lama bertanda `meta.module_quiz=true` dari `quiz` ke `modul_quiz`. Status penerapan migration di Supabase tidak diperiksa dari workspace ini.
4. `listening_session` sudah ditambahkan ke kelompok practice di `calcXPFromRows` pada `supabase/functions/get-user-stats/index.ts`. Skor mengikuti aturan practice saat ini: `Math.min(score || 0, XP_PRACTICE)` dengan batas **24 XP** per paket.
5. Skor kuis modul memakai tipe `modul_quiz` dan tetap mendapat tier XP kuis inti. Tipe `quiz` serta metrik akurasi di `get-user-stats` tetap khusus kuis harian deck.

Edge Function tersebut akan menghitung XP dan rank memakai skor listening serta kuis modul. `sesiCount` dan `scoreTypes` sudah mengambil semua tipe dari `user_scores`, jadi tipe baru ikut tercatat otomatis. `akurasi` tetap menjadi metrik quiz deck harian. `saveUserScore` juga memanggil pencatatan sesi belajar untuk streak.

Tidak ada tabel progres tambahan; tabel baru untuk fitur tetap hanya `listening_sets` dan `listening_questions`. Riwayat jawaban per percobaan dan resume sesi lintas perangkat berada di luar MVP.

## Keputusan review

Keputusan yang sudah disetujui: sesi berisi tetap 10 soal; audio dan jawaban berada di panel yang sama; transkrip berada di panel terpisah dan diburamkan sampai dibuka; pinyin dan arti diatur oleh siklus empat tap; keenam nama/foto/voice ID tetap dipetakan berdasarkan kode suara `A`–`F` dan tidak berubah per level; paket terkunci tetap tampil tanpa teks penjelasan milestone; milestone memakai setiap kelipatan lima deck global; serta skor memakai `user_scores` dan Edge Function `get-user-stats`.
