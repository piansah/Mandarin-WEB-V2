export type ValueProp = {
  id: string
  title: string
  description: string
  icon: string
}

export type Stat = {
  label: string
  value: string
}

export type Step = {
  number: number
  title: string
  description: string
}

export const valueProps: ValueProp[] = [
  {
    id: "srs",
    title: "Sistem Spaced-Repetition Cerdas",
    description: "Belajar efisien dengan algoritma SM-2. Review di waktu yang tepat agar tidak lupa kosakata yang sudah dipelajari.",
    icon: "Brain",
  },
  {
    id: "activities",
    title: "6 Aktivitas Harian",
    description: "Modul, Flashcard, Kalimat, Membaca, Mendengarkan, dan Video. Variasi mencegah kebosanan belajar.",
    icon: "Grid3x3",
  },
  {
    id: "progress",
    title: "Track Progres Lengkap",
    description: "Streak harian, XP, level system, badge pencapaian, dan statistik belajar detail untuk motivasi.",
    icon: "Trophy",
  },
]

export const stats: Stat[] = [
  { label: "Kata Kosakata", value: "10,000+" },
  { label: "Modul Pembelajaran", value: "100+" },
  { label: "Video Lessons", value: "50+" },
]

export const howItWorksSteps: Step[] = [
  {
    number: 1,
    title: "Daftar dengan Google",
    description: "One-click OAuth untuk mulai belajar dalam hitungan detik.",
  },
  {
    number: 2,
    title: "Placement Test",
    description: "Tentukan level HSK awalmu agar materi sesuai kemampuan.",
  },
  {
    number: 3,
    title: "Sesi Harian",
    description: "Selesaikan 6 aktivitas belajar setiap hari untuk progres maksimal.",
  },
  {
    number: 4,
    title: "Track Progress",
    description: "Lihat perkembangan belajarmu setiap hari dengan statistik detail.",
  },
]
