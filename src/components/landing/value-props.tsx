import Link from "next/link"
import {
  ArrowRight,
  BarChart3,
  BookA,
  Headphones,
  Layers,
  Network,
  PenLine,
  Shapes,
  Type,
} from "lucide-react"
import { buttonVariants } from "@/components/ui/button"

const CORE_FEATURES = [
  {
    icon: Layers,
    title: "Flashcard SRS adaptif",
    description:
      "Sistem pengulangan berjarak menjadwalkan kartu tepat sebelum Anda lupa, dengan status Mudah, Ingat, Sulit, dan Lupa.",
  },
  {
    icon: Headphones,
    title: "Mendengarkan percakapan",
    description:
      "Latih telinga lewat dialog antar karakter dengan kontrol kecepatan, transkrip Hanzi, pinyin bernada, dan arti Indonesia.",
  },
  {
    icon: BarChart3,
    title: "Progres & streak terukur",
    description:
      "Pantau konsistensi harian, riwayat aktivitas, dan penguasaan kosakata per level HSK dari satu dashboard.",
  },
]

const TOOLS = [
  { icon: BookA, title: "Kamus HSK", desc: "Cari Hanzi, pinyin, dan arti bahasa Indonesia." },
  { icon: PenLine, title: "Tulis Hanzi", desc: "Panduan urutan goresan karakter interaktif." },
  { icon: Network, title: "Peta Hanzi", desc: "Lihat hubungan antar karakter dan komponennya." },
  { icon: Shapes, title: "Radikal Kangxi", desc: "Daftar 214 radikal dasar untuk memudahkan hafalan." },
  { icon: Type, title: "Hanzi ke Pinyin", desc: "Ubah teks Mandarin menjadi pinyin bernada." },
  { icon: Headphones, title: "Latihan Nada & Bicara", desc: "Asah pelafalan dan pembedaan 4 nada Mandarin." },
]

const STEPS = [
  {
    step: "01",
    title: "Pilih level atau mulai sebagai tamu",
    description: "Langsung buka materi HSK 1–6 tanpa ribet, atau masuk untuk menyimpan semua nilai ke akun Anda.",
  },
  {
    step: "02",
    title: "Selesaikan sesi singkat tiap hari",
    description: "Kombinasikan modul, flashcard, kalimat, dan latihan mendengarkan agar belajar tidak terasa berat.",
  },
  {
    step: "03",
    title: "Ulangi tepat waktu",
    description: "Kartu yang sulit akan muncul kembali lebih cepat sehingga kosakata benar-benar menempel.",
  },
]

const FAQS = [
  {
    q: "Apakah bisa mencoba tanpa membuat akun?",
    a: "Bisa. Anda dapat masuk dalam mode tamu untuk mencoba modul, flashcard, dan latihan mendengarkan. Login diperlukan jika ingin menyimpan progres dan streak.",
  },
  {
    q: "Kurikulum apa yang digunakan?",
    a: "Materi disusun mengikuti standar HSK 3.0 lengkap dengan penjelasan dan terjemahan bahasa Indonesia.",
  },
  {
    q: "Apakah cocok untuk pemula yang belum bisa baca Hanzi?",
    a: "Ya. Tersedia pinyin bernada, panduan urutan goresan, radikal Kangxi, serta audio pengucapan di setiap sesi.",
  },
]

export function ValueProps() {
  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 sm:py-24 space-y-20 sm:space-y-24">
      {/* Core Features */}
      <section className="grid gap-8 border-b border-border/40 pb-16 sm:grid-cols-3 sm:gap-10">
        {CORE_FEATURES.map(({ icon: Icon, title, description }) => (
          <div key={title} className="space-y-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-border/60 bg-card/70 text-primary">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </div>
            <h2 className="text-base font-semibold tracking-tight text-foreground">{title}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
          </div>
        ))}
      </section>

      {/* How it works */}
      <section className="space-y-8">
        <div className="max-w-xl space-y-2">
          <p className="text-xs font-medium text-primary">Cara belajar</p>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Tiga langkah sederhana agar konsisten
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {STEPS.map(({ step, title, description }) => (
            <div key={step} className="rounded-xl border border-border/50 bg-card/60 p-5 space-y-2">
              <span className="text-xs font-semibold tabular-nums text-primary">{step}</span>
              <h3 className="text-base font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Learning Tools */}
      <section className="space-y-8">
        <div className="max-w-xl space-y-2">
          <p className="text-xs font-medium text-primary">Alat belajar lengkap</p>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Semua pendukung Mandarin dalam satu tempat
          </h2>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map(({ icon: Icon, title, desc }) => (
            <div key={title} className="flex items-start gap-3.5 rounded-xl border border-border/50 bg-card/60 p-4">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-foreground">{title}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">{desc}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="space-y-8 border-t border-border/40 pt-16">
        <div className="max-w-xl space-y-2">
          <p className="text-xs font-medium text-primary">Pertanyaan umum</p>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Hal yang sering ditanyakan
          </h2>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {FAQS.map(({ q, a }) => (
            <div key={q} className="rounded-xl border border-border/50 bg-card/60 p-5 space-y-2">
              <h3 className="text-sm font-semibold text-foreground">{q}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{a}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Minimal footer CTA */}
      <section className="flex flex-col items-center justify-between gap-4 rounded-2xl border border-border/50 bg-card/60 p-6 text-center sm:flex-row sm:p-8 sm:text-left">
        <div>
          <p className="text-lg font-semibold text-foreground">Siap memulai perjalanan HSK Anda?</p>
          <p className="mt-1 text-sm text-muted-foreground">Coba langsung sebagai tamu atau masuk untuk menyimpan progres.</p>
        </div>
        <Link
          href="/dashboard"
          className={buttonVariants({ className: "rounded-full px-6 shrink-0" })}
        >
          Buka dashboard
          <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
        </Link>
      </section>
    </div>
  )
}
