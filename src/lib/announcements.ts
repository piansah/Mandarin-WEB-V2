/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   announcements.ts -- Code-driven official release notes & announcements for Forum and Beranda */

export type AnnouncementTag = "fitur" | "perbaikan" | "info"

export type AnnouncementItem = {
  id: string
  version?: string
  tag: AnnouncementTag
  date: string
  dateLabel: string
  shortDate: string
  title: string
  summary: string
  highlights: string[]
  image?: string
  cta?: {
    label: string
    href: string
  }
}

export const ANNOUNCEMENT_TAG_META: Record<
  AnnouncementTag,
  { label: string; className: string }
> = {
  fitur: {
    label: "Pembaruan Fitur",
    className: "border-primary/30 bg-primary/10 text-primary",
  },
  perbaikan: {
    label: "Perbaikan",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  info: {
    label: "Info",
    className: "border-border/60 bg-muted text-muted-foreground",
  },
}

// Urutkan dari yang paling baru di atas.
export const ANNOUNCEMENTS: ReadonlyArray<AnnouncementItem> = [
  {
    id: "peta-belajar-interaktif-hsk",
    version: "v2.6",
    tag: "fitur",
    date: "2026-12-31",
    dateLabel: "31 Des 2026",
    shortDate: "31 Des",
    title: "Fitur Baru: Peta Belajar Interaktif HSK 1–6",
    summary:
      "Sekarang kamu bisa memantau posisi belajarmu, melihat rincian progres 5 ruang belajar di tiap level HSK, dan langsung melanjutkan sesi berikutnya dari satu halaman.",
    highlights: [
      "Kartu fokus Langkahmu sekarang dengan cincin progres, lencana tier, dan tombol lanjut langsung ke sesi aktif berikutnya",
      "Jalur interaktif HSK 1–6 untuk menelusuri seluruh tahap belajar dan mengintip materi di level selanjutnya",
      "Rincian progres 5 ruang belajar (Modul, Kosakata, Kalimat, Mendengarkan, Membaca) beserta daftar silabus modul per level",
    ],
    cta: {
      label: "Buka Peta Belajar",
      href: "/dashboard/path",
    },
  },
  {
    id: "pusat-notifikasi-forum-dan-pencapaian",
    version: "v2.5",
    tag: "fitur",
    date: "2026-12-30",
    dateLabel: "30 Des 2026",
    shortDate: "30 Des",
    title: "Pusat Notifikasi Forum & Pencapaian",
    summary:
      "Ikon lonceng di bagian atas sekarang dilengkapi pusat notifikasi 2 tab supaya kamu tidak melewatkan interaksi di Forum, badge atau gelar baru, serta update terbaru dari Journey.",
    highlights: [
      "Tab Pencapaian & Update merangkum riwayat badge atau gelar baru sekaligus pengumuman rilis terbaru",
      "Tab Forum memberi tahu saat postinganmu disukai, dibalas, ditandai sebagai Jawaban Terbaik, atau saat status saran diperbarui",
      "Badge angka belum dibaca, klik langsung ke halaman terkait, dan tombol Tandai dibaca per tab",
    ],
  },
  {
    id: "forum-komunitas-dan-statistik-baru",
    version: "v2.4",
    tag: "fitur",
    date: "2026-12-30",
    dateLabel: "30 Des 2026",
    shortDate: "30 Des",
    title: "Forum Komunitas & Statistik Belajar Baru",
    summary:
      "Sekarang kamu bisa berdiskusi langsung dengan sesama pelajar Mandarin, membagikan hasil latihan dari halaman selesai sesi, dan memantau progres mingguan dengan tampilan yang lebih rapi.",
    highlights: [
      "Tampilan Forum 2 panel di desktop dengan balasan bergaya Threads yang lebih ringan",
      "Bagikan hasil latihan langsung dari kartu hasil sesi ke tab Hasil Latihan",
      "Tab khusus Tips Belajar serta Saran & Masukan dengan status tinjauan tim",
      "Perbaikan grafik aktivitas 7 hari dan penyeragaman tampilan halaman Statistik",
    ],
  },
  {
    id: "latihan-mendengarkan-dan-cerita-interaktif",
    version: "v2.3",
    tag: "fitur",
    date: "2026-12-23",
    dateLabel: "23 Des 2026",
    shortDate: "23 Des",
    title: "Latihan Mendengarkan & Cerita Interaktif",
    summary:
      "Asah pemahaman percakapan Mandarin sehari-hari lewat sesi mendengarkan terstruktur dan bacaan interaktif lengkap dengan audio serta pengaturan pinyin.",
    highlights: [
      "Kontrol mandiri untuk menampilkan atau menyembunyikan pinyin dan arti di soal mendengarkan",
      "Progres sesi mendengarkan tersimpan ke akun dan otomatis tampil lintas perangkat",
      "Panel bacaan cerita lebih halus dengan animasi geser di perangkat mobile",
    ],
    image: "/ruang_belajarmu/light/mendengarkan.jpeg",
    cta: {
      label: "Coba Latihan Mendengarkan",
      href: "/dashboard/latihan-mendengar",
    },
  },
  {
    id: "beranda-baru-dan-kartu-review-srs",
    version: "v2.2",
    tag: "fitur",
    date: "2026-11-26",
    dateLabel: "26 Nov 2026",
    shortDate: "26 Nov",
    title: "Beranda Baru, Kartu Review SRS & Mode Terang",
    summary:
      "Beranda dirancang ulang supaya lebih fokus ke sesi belajarmu hari ini, lengkap dengan kartu kosakata siap ulang dan mode terang sebagai tampilan awal.",
    highlights: [
      "Bagian Sesi hari ini merangkum 4 jalur XP utama: Modul, Kosakata, Kalimat, dan Mendengarkan",
      "Kartu review interaktif dengan gestur geser dan pelafalan audio saat ada kata jatuh tempo",
      "Navigasi lebih ringkas dengan akses cepat ke Statistik, Forum, dan Ruang belajarmu",
    ],
    image: "/ruang_belajarmu/light/flashcard.jpeg",
    cta: {
      label: "Buka Kosakata & Flashcard",
      href: "/dashboard/flashcard",
    },
  },
]

export function getAnnouncementById(id: string): AnnouncementItem | null {
  return ANNOUNCEMENTS.find((item) => item.id === id) ?? null
}
