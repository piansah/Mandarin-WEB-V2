/**
 * ONBOARDING — port dari 6 slide intro `_obOnboarding*` di project lama
 * (`src/JS/app/onboarding.js`), tanpa animasi swipe — cukup tombol
 * lanjut/kembali seperti alur placement yang sudah ada.
 *
 * Ditempel sebagai langkah pertama di `/dashboard/placement` (lihat
 * `page.tsx`) supaya satu flag `has_seen_onboarding` tetap jadi penanda
 * tunggal "setup awal selesai" — sama seperti keputusan yang sudah dipakai
 * middleware untuk placement.
 *
 * Slide fitur di bawah ini sengaja dipetakan 1:1 ke menu utama di sidebar
 * (`app-sidebar.tsx`) — Kosakata, Flashcard, Modul Belajar, Quiz,
 * Estafet, Membaca — supaya user baru langsung kenal nama fitur
 * yang bakal mereka temui, bukan istilah generik yang beda dari UI asli.
 */

export type OnboardingSlide = {
  emoji: string
  pill: string
  title: string
  desc: string
}

export const ONBOARDING_SLIDES: OnboardingSlide[] = [
  {
    emoji: "👋",
    pill: "Selamat datang",
    title: "Selamat datang di Journey Learning",
    desc: "Belajar bahasa Mandarin selangkah demi selangkah, dengan jalur belajar yang tersusun rapi dari dasar sampai mahir.",
  },
  {
    emoji: "📘",
    pill: "Materi terstruktur",
    title: "Modul",
    desc: "Ikuti materi belajar terstruktur, dari pengenalan dasar sampai topik yang lebih kompleks, tahap demi tahap.",
  },
  {
    emoji: "🗂️",
    pill: "Latihan ingatan",
    title: "Kosakata",
    desc: "Hafalkan kosakata per deck dengan flashcard SRS, quiz, latihan nada, dan panduan tulis Hanzi.",
  },
  {
    emoji: "🔗",
    pill: "Latihan kalimat",
    title: "Kalimat",
    desc: "Baca kumpulan kalimat yang disusun dari kosakata deck kumulatif lengkap dengan pinyin dan artinya.",
  },
  {
    emoji: "🎧",
    pill: "Latihan telinga",
    title: "Mendengarkan",
    desc: "Pahami dialog percakapan dengan suara penutur Mandarin, atur kecepatan, lalu jawab pertanyaannya.",
  },
  {
    emoji: "📖",
    pill: "Latihan membaca",
    title: "Membaca",
    desc: "Baca cerita Mandarin interaktif, ketuk kata untuk lihat arti & dengar audio, serta pahami konteks kalimat.",
  },
  {
    emoji: "🎬",
    pill: "Video & transkrip",
    title: "Nonton Video",
    desc: "Tonton video Mandarin sambil mengikuti transkrip yang tersinkronisasi dengan pinyin dan terjemahan.",
  },
]
