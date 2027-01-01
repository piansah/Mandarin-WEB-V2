"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   landing-sections.tsx -- Editorial light-mode curriculum stats, 6 learning spaces, Hanzi lab bento, badges & forum, FAQ */

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { AnimatePresence, motion } from "framer-motion"
import {
  ArrowRight,
  Award,
  Bell,
  BookMarked,
  BookText,
  ChevronDown,
  Compass,
  FolderOpen,
  Gamepad2,
  Headphones,
  Languages,
  Layers,
  MessageSquare,
  Network,
  PenLine,
  Printer,
  Type,
  Video,
  Zap,
} from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { cn } from "@/lib/utils"

const EASE = [0.22, 1, 0.36, 1] as const

const CURRICULUM_STATS = [
  { value: "5.400", label: "Kosakata HSK 1–6", detail: "270 deck SRS SM-2" },
  { value: "4.999", label: "Native & Common", detail: "Kosakata sehari-hari" },
  { value: "12.850", label: "Contoh Kalimat", detail: "Konteks nyata & audio" },
  { value: "9.684", label: "Karakter Hanzi", detail: "Terpetakan + 214 radikal" },
] as const

type LearningSpace = {
  id: string
  title: string
  meta: string
  description: string
  modes: ReadonlyArray<string>
  image: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  avatars?: ReadonlyArray<{ src: string; alt: string }>
}

const LEARNING_SPACES: ReadonlyArray<LearningSpace> = [
  {
    id: "modul",
    title: "Modul",
    meta: "53 modul · 400 soal kuis",
    description:
      "Materi terstruktur per bagian dari dasar hingga lanjutan, dilengkapi contoh kalimat bernada, penanda bookmark, dan kuis evaluasi di setiap modul.",
    modes: ["Materi Bertahap", "Kuis Modul", "Bookmark"],
    image: "/ruang_belajarmu/light/modul.webp",
    href: "/dashboard/modul",
    icon: FolderOpen,
  },
  {
    id: "kosakata",
    title: "Kosakata",
    meta: "5.400 HSK · 4.999 Native & Common",
    description:
      "Hafalkan ribuan kata dengan penjadwalan SM-2 (Lupa, Sulit, Ingat, Mudah) dan 4 mode latihan lengkap di setiap deck.",
    modes: ["Flashcard SRS", "Quiz Deck", "Latihan Nada", "Tulis Hanzi"],
    image: "/ruang_belajarmu/light/flashcard.webp",
    href: "/dashboard/flashcard",
    icon: Languages,
  },
  {
    id: "kalimat",
    title: "Kalimat",
    meta: "5.400 kalimat · 90 deck kumulatif",
    description:
      "Rangkai kosakata menjadi kalimat utuh secara kumulatif. Latih membaca, menyusun makna, dan pengucapan langsung dengan mikrofon.",
    modes: ["Kartu Kalimat", "Quiz Kalimat", "Latihan Berbicara"],
    image: "/ruang_belajarmu/light/kalimat.webp",
    href: "/dashboard/estafet",
    icon: BookText,
  },
  {
    id: "mendengarkan",
    title: "Mendengarkan",
    meta: "5 set dialog · 50 soal",
    description:
      "Latih pendengaran lewat percakapan multi-karakter dengan suara Mandarin neural, kecepatan fleksibel, serta tombol tampil/sembunyikan pinyin.",
    modes: ["Dialog Karakter", "Kecepatan Audio", "Toggle Pinyin & Arti"],
    image: "/ruang_belajarmu/light/mendengarkan.webp",
    href: "/dashboard/latihan-mendengar",
    icon: Headphones,
    avatars: [
      { src: "/char/Li%20Ming.jpeg", alt: "Li Ming" },
      { src: "/char/Zhang%20Mei.jpeg", alt: "Zhang Mei" },
      { src: "/char/Chen%20Tian.jpeg", alt: "Chen Tian" },
    ],
  },
  {
    id: "membaca",
    title: "Membaca",
    meta: "36 cerita terbit · 857 kalimat",
    description:
      "Katalog cerita interaktif dengan pemetaan kosakata HSK otomatis. Ketuk kata apa saja untuk melihat pinyin, arti Indonesia, dan audio TTS.",
    modes: ["Tap Kata + Audio", "Kosakata Otomatis", "Ulasan Pembaca"],
    image: "/ruang_belajarmu/light/membaca.webp",
    href: "/dashboard/cerita",
    icon: BookMarked,
  },
  {
    id: "video",
    title: "Nonton Video",
    meta: "14 video · 750 segmen",
    description:
      "Tonton konten Mandarin nyata dengan transkrip baris demi baris yang tersinkronisasi lengkap bersama pinyin bernada dan terjemahan Indonesia.",
    modes: ["Transkrip Sinkron", "Pinyin Bernada", "Terjemahan"],
    image: "/ruang_belajarmu/light/video.webp",
    href: "/dashboard/video",
    icon: Video,
  },
]

const TONE_PILLS = [
  { pinyin: "mā", desc: "Datar · Nada 1", tone: "border-rose-500/25 bg-rose-500/8 text-rose-700" },
  { pinyin: "má", desc: "Naik · Nada 2", tone: "border-amber-500/25 bg-amber-500/10 text-amber-800" },
  { pinyin: "mǎ", desc: "Turun-naik · Nada 3", tone: "border-emerald-500/25 bg-emerald-500/10 text-emerald-700" },
  { pinyin: "mà", desc: "Turun · Nada 4", tone: "border-sky-500/25 bg-sky-500/8 text-sky-700" },
] as const

const SHOWCASE_BADGES = [
  { name: "Streak 7 Hari", src: "/badge/streak/7_hari.png?v=20261231-3" },
  { name: "1.000 Kosakata", src: "/badge/kata/vocabulary_1000.png?v=20261231-3" },
  { name: "Modul Pemula", src: "/badge/modul/modul_pemula.png?v=20261231-3" },
  { name: "10 Quiz Sempurna", src: "/badge/quiz%20deck%20sempurna/10_quiz_sempurna.png?v=20261231-3" },
  { name: "Cendekia Hanzi", src: "/badge/tier/cendekia_hanzi.png?v=20261231-3" },
] as const

const TITLE_LADDER = [
  { level: "Lv 1", name: "Murid Luar" },
  { level: "Lv 10", name: "Peziarah Kuil" },
  { level: "Lv 21", name: "Cendekia Giok" },
] as const

const FAQS = [
  {
    q: "Apakah aplikasi ini benar-benar 100% gratis?",
    a: "Ya. Seluruh 5.400 kosakata HSK 1–6, 4.999 kosakata native & common, 12.850 contoh kalimat, 53 modul, 36 cerita interaktif, dan video dapat diakses gratis tanpa langganan maupun iklan.",
  },
  {
    q: "Bisakah langsung belajar tanpa membuat akun?",
    a: "Bisa. Klik tombol Mulai tanpa akun untuk langsung menjelajahi ruang belajar dalam mode tamu. Login Google hanya diperlukan jika kamu ingin menyimpan progres, streak, lencana, atau berdiskusi di Forum.",
  },
  {
    q: "Apakah cocok untuk pemula yang belum bisa baca Hanzi?",
    a: "Cocok sekali. Tersedia pinyin bernada 4 warna, panduan urutan goresan interaktif, 214 radikal Kangxi, audio pengucapan Mandarin neural, serta modul yang disusun berurutan dari HSK 1.",
  },
  {
    q: "Apakah bisa dipasang seperti aplikasi di HP?",
    a: "Ya. Journey mendukung PWA (Progressive Web App), sehingga kamu bisa menambahkannya ke layar utama HP Android maupun iOS agar terasa ringan seperti aplikasi native.",
  },
] as const

function CurriculumStatsStrip() {
  return (
    <section
      aria-label="Skala kurikulum Journey"
      className="border-b border-border/60 bg-card"
    >
      <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-2.5 px-4 py-6 sm:px-6 md:grid-cols-4 md:gap-0 md:divide-x md:divide-border/60 md:py-10">
        {CURRICULUM_STATS.map((stat, idx) => (
          <div
            key={stat.label}
            className={cn(
              "flex flex-col gap-0.5 rounded-xl border border-border/60 bg-background p-3 md:gap-1 md:rounded-none md:border-0 md:bg-transparent md:p-0",
              idx > 0 && "md:pl-7",
              idx < CURRICULUM_STATS.length - 1 && "md:pr-4",
            )}
          >
            <span className="text-2xl font-semibold tracking-tight text-foreground tabular-nums sm:text-4xl">
              {stat.value}
            </span>
            <span className="text-xs font-medium text-foreground sm:text-sm">{stat.label}</span>
            <span className="text-[11px] text-muted-foreground sm:text-xs">{stat.detail}</span>
          </div>
        ))}
      </div>
    </section>
  )
}

function LearningSpacesSection() {
  const [activeId, setActiveId] = React.useState<string>(LEARNING_SPACES[0].id)
  const activeSpace =
    LEARNING_SPACES.find((s) => s.id === activeId) ?? LEARNING_SPACES[0]

  return (
    <section
      id="ruang-belajar"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-10 sm:px-6 sm:py-16 lg:py-24"
    >
      <div className="max-w-2xl space-y-1.5 sm:space-y-2">
        <p className="text-xs font-medium text-primary">Ruang belajarmu</p>
        <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
          Enam jalur belajar yang saling terhubung
        </h2>
        <p className="text-xs leading-relaxed text-muted-foreground sm:text-base">
          Bukan sekadar menghafal kartu lepas. Setiap kosakata terhubung ke modul, kalimat, percakapan, cerita, dan video nyata.
        </p>
      </div>

      {/* Desktop interactive split showcase */}
      <div className="mt-10 hidden lg:grid lg:grid-cols-12 lg:items-stretch lg:gap-6">
        <div
          role="tablist"
          aria-label="Pilih ruang belajar"
          className="flex flex-col justify-between gap-2 lg:col-span-8"
        >
          {LEARNING_SPACES.map((space) => {
            const Icon = space.icon
            const active = space.id === activeSpace.id
            return (
              <button
                key={space.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-bottom-accent="off"
                onClick={() => setActiveId(space.id)}
                className={cn(
                  "relative flex w-full flex-1 cursor-pointer items-center gap-3.5 rounded-xl border px-4 py-3.5 text-left transition-colors",
                  active
                    ? "border-primary/35 bg-primary/[0.04]"
                    : "border-transparent hover:border-border/70 hover:bg-card",
                )}
              >
                {active && (
                  <motion.span
                    layoutId="active-space-bar"
                    transition={{ duration: 0.25, ease: EASE }}
                    className="absolute top-3 bottom-3 left-0 w-0.5 rounded-full bg-primary"
                  />
                )}
                <span
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border transition-colors",
                    active
                      ? "border-primary/25 bg-primary/10 text-primary"
                      : "border-border/60 bg-card text-muted-foreground",
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground">
                    {space.title}
                  </p>
                  <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                    {space.modes.join(" · ")}
                  </p>
                  <p className="mt-1 text-[11px] font-medium tabular-nums text-primary">
                    {space.meta}
                  </p>
                </div>
              </button>
            )
          })}
        </div>

        <div className="flex lg:col-span-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSpace.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.26, ease: EASE }}
              className="flex h-full w-full flex-col overflow-hidden rounded-2xl border border-border/70 bg-card"
            >
              <div className="relative aspect-square w-full shrink-0 overflow-hidden border-b border-border/60 bg-muted/30">
                <Image
                  src={activeSpace.image}
                  alt={activeSpace.title}
                  fill
                  sizes="(min-width: 1024px) 34vw, 100vw"
                  className="object-cover"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between gap-3 p-4">
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-semibold tracking-tight text-foreground">
                        {activeSpace.title}
                      </h3>
                      <p className="mt-0.5 text-xs font-medium tabular-nums text-primary">
                        {activeSpace.meta}
                      </p>
                    </div>
                    {activeSpace.avatars && (
                      <div className="flex shrink-0 items-center -space-x-2">
                        {activeSpace.avatars.map((avatar) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={avatar.src}
                            src={avatar.src}
                            alt={avatar.alt}
                            className="h-7 w-7 rounded-full border-2 border-card object-cover"
                          />
                        ))}
                      </div>
                    )}
                  </div>

                  <p className="text-xs leading-relaxed text-muted-foreground">
                    {activeSpace.description}
                  </p>
                </div>

                <div className="flex flex-col gap-3 pt-1">
                  <div className="flex flex-wrap gap-1.5">
                    {activeSpace.modes.map((mode) => (
                      <span
                        key={mode}
                        className="rounded-md border border-border/70 bg-muted/40 px-2 py-0.5 text-[11px] font-medium text-foreground"
                      >
                        {mode}
                      </span>
                    ))}
                  </div>
                  <Link
                    href={activeSpace.href}
                    className={buttonVariants({
                      size: "sm",
                      className: "w-full gap-1.5 rounded-lg text-xs",
                    })}
                  >
                    Coba ruang ini
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Mobile / tablet compact 2-column card grid */}
      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:mt-8 sm:gap-4 lg:hidden">
        {LEARNING_SPACES.map((space) => (
          <Link
            key={space.id}
            href={space.href}
            className="group overflow-hidden rounded-xl border border-border/70 bg-card transition-colors hover:border-primary/40 sm:rounded-2xl"
          >
            <div className="relative aspect-square w-full overflow-hidden border-b border-border/60 bg-muted/30">
              <Image
                src={space.image}
                alt={space.title}
                fill
                sizes="50vw"
                className="object-cover"
              />
            </div>
            <div className="flex flex-col gap-0.5 p-2.5 sm:gap-1.5 sm:p-4">
              <div className="flex items-center justify-between gap-1.5">
                <h3 className="truncate text-sm font-semibold text-foreground sm:text-base">
                  {space.title}
                </h3>
                <ArrowRight
                  className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary sm:h-4 sm:w-4"
                  aria-hidden="true"
                />
              </div>
              <p className="line-clamp-1 text-[11px] font-medium tabular-nums text-primary sm:text-xs">
                {space.meta}
              </p>
              <p className="hidden line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:block">
                {space.description}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}

function ToolsBentoSection() {
  return (
    <section
      id="alat-hanzi"
      className="border-y border-border/60 bg-card/50"
    >
      <div className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-10 sm:px-6 sm:py-16 lg:py-24">
        <div className="max-w-2xl space-y-1.5 sm:space-y-2">
          <p className="text-xs font-medium text-primary">Lab Hanzi &amp; alat bantu</p>
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Alat khusus Mandarin yang jarang ada di tempat lain
          </h2>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:mt-10 sm:gap-4 md:grid-cols-6">
          {/* Span 4: Peta Hanzi & Radikal */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-card p-4 sm:gap-6 sm:p-6 md:col-span-4">
            <div className="space-y-1 sm:space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <Network className="h-4 w-4" aria-hidden="true" />
                Peta Hanzi &amp; 214 Radikal Kangxi
              </div>
              <h3 className="text-base font-semibold text-foreground sm:text-lg">
                Pahami struktur 9.684 karakter, bukan sekadar menghafal bentuk
              </h3>
              <p className="max-w-xl text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Lihat bagaimana satu radikal dasar berkembang menjadi puluhan karakter baru lengkap dengan daftar komponen dan jumlah goresan.
              </p>
            </div>

            {/* Clean component-tree micro-demo */}
            <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border/60 bg-background p-3 sm:gap-5 sm:p-4">
              <div className="flex h-11 w-11 shrink-0 flex-col items-center justify-center rounded-xl border border-primary/40 bg-primary/10 sm:h-14 sm:w-14">
                <span lang="zh-CN" className="font-hanzi text-xl leading-none text-primary sm:text-2xl">
                  木
                </span>
                <span className="mt-0.5 text-[9px] font-medium text-primary sm:text-[10px]">pohon</span>
              </div>

              <div className="hidden h-px w-8 bg-border sm:block" aria-hidden="true" />

              <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[
                  { ch: "林", py: "lín", id: "hutan kecil" },
                  { ch: "森", py: "sēn", id: "hutan lebat" },
                  { ch: "本", py: "běn", id: "akar / dasar" },
                  { ch: "休", py: "xiū", id: "istirahat" },
                ].map((node) => (
                  <div
                    key={node.ch}
                    className="flex flex-col items-center rounded-lg border border-border/70 bg-card px-2.5 py-2 text-center"
                  >
                    <span lang="zh-CN" className="font-hanzi text-xl leading-none text-foreground">
                      {node.ch}
                    </span>
                    <span className="mt-1 text-[10px] font-medium text-primary">
                      {node.py}
                    </span>
                    <span className="text-[10px] text-muted-foreground">{node.id}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Span 2: 4 Nada & Teks ke Pinyin */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-card p-4 sm:gap-5 sm:p-6 md:col-span-2">
            <div className="space-y-1 sm:space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <Type className="h-4 w-4" aria-hidden="true" />
                Teks ke Pinyin &amp; Nada
              </div>
              <h3 className="text-base font-semibold text-foreground sm:text-lg">
                Pinyin 4 warna otomatis
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Ubah paragraf Mandarin menjadi pinyin bernada supaya 4 nada langsung terbaca jelas.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {TONE_PILLS.map((item) => (
                <div
                  key={item.pinyin}
                  className={cn("rounded-lg border px-2.5 py-2 text-center", item.tone)}
                >
                  <p className="text-base font-semibold leading-tight">{item.pinyin}</p>
                  <p className="mt-0.5 text-[10px] opacity-85">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Span 2: Printable PDF worksheet */}
          <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-card p-4 sm:gap-5 sm:p-6 md:col-span-2">
            <div className="space-y-1 sm:space-y-1.5">
              <div className="flex items-center gap-2 text-xs font-medium text-primary">
                <Printer className="h-4 w-4" aria-hidden="true" />
                Lembar Tulis PDF
              </div>
              <h3 className="text-base font-semibold text-foreground sm:text-lg">
                Cetak latihan menulis
              </h3>
              <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Susun kata pilihanmu lalu ekspor kotak grid latihan menulis Hanzi siap cetak.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 rounded-xl border border-border/60 bg-background p-3">
              {["永", "好", "中"].map((ch) => (
                <div
                  key={ch}
                  className="relative flex aspect-square items-center justify-center rounded-md border border-border/80 bg-card"
                >
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 60 60"
                    className="pointer-events-none absolute inset-0 h-full w-full text-border"
                  >
                    <line x1="30" y1="0" x2="30" y2="60" stroke="currentColor" strokeDasharray="3 3" />
                    <line x1="0" y1="30" x2="60" y2="30" stroke="currentColor" strokeDasharray="3 3" />
                  </svg>
                  <span lang="zh-CN" className="relative z-10 font-hanzi text-2xl text-foreground/40">
                    {ch}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Span 4: 4 additional utilities */}
          <div className="grid grid-cols-2 gap-2.5 rounded-2xl border border-border/70 bg-card p-4 sm:gap-3 sm:p-6 md:col-span-4">
            {[
              {
                icon: Compass,
                title: "Placement Test",
                desc: "Tes penempatan awal untuk menentukan level HSK yang paling pas.",
              },
              {
                icon: Layers,
                title: "Deck Pribadi & Favorit",
                desc: "Buat deck kosakata kustommu sendiri dan simpan kata penting.",
              },
              {
                icon: Zap,
                title: "Review Cepat SRS",
                desc: "Ulang seluruh kartu yang jatuh tempo hari ini dalam satu sesi ringkas.",
              },
              {
                icon: Gamepad2,
                title: "3 Mini Games Hanzi",
                desc: "Ular Tebak Hanzi, Cocokkan Hanzi, dan Flashcard Speedrun untuk selingan.",
              },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="flex flex-col items-start gap-2 rounded-xl border border-border/60 bg-background p-3 sm:flex-row sm:gap-3 sm:p-4"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:h-8 sm:w-8">
                  <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                </span>
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-foreground sm:text-sm">{title}</p>
                  <p className="text-[11px] leading-relaxed text-muted-foreground sm:text-xs">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function ProgressionCommunitySection() {
  return (
    <section
      id="komunitas"
      className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-10 sm:px-6 sm:py-16 lg:py-24"
    >
      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-2">
        {/* Badges & Titles */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-card p-4 sm:gap-6 sm:p-8">
          <div className="space-y-1.5 sm:space-y-2">
            <p className="text-xs font-medium text-primary">Progresi &amp; lencana</p>
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-3xl">
              32 lencana &amp; 25 gelar untuk menjaga konsistensi
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Setiap streak harian, penguasaan kosakata, dan penyelesaian modul membuka lencana baru lengkap dengan popup perayaan dan suara kemenangan.
            </p>
          </div>

          <div className="grid grid-cols-4 gap-2.5 sm:grid-cols-5 sm:gap-3">
            {SHOWCASE_BADGES.map((badge, idx) => (
              <div
                key={badge.name}
                className={cn(
                  "group flex flex-col items-center gap-1.5 text-center",
                  idx === 4 && "hidden sm:flex",
                )}
              >
                <div className="relative h-14 w-14 sm:h-16 sm:w-16">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={badge.src}
                    alt={badge.name}
                    className="h-full w-full object-contain drop-shadow-sm transition-transform duration-200 group-hover:-translate-y-0.5"
                  />
                  <span
                    aria-hidden="true"
                    className="badge-coin-shine opacity-0 transition-opacity duration-200 group-hover:opacity-100"
                    style={{
                      maskImage: `url("${badge.src}")`,
                      WebkitMaskImage: `url("${badge.src}")`,
                    }}
                  />
                </div>
                <span className="text-[10px] leading-tight font-medium text-muted-foreground">
                  {badge.name}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-nowrap items-center justify-center gap-1 overflow-x-auto border-t border-border/60 pt-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:gap-2 sm:pt-4">
            {TITLE_LADDER.map((item, idx) => (
              <React.Fragment key={item.name}>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-medium whitespace-nowrap text-amber-800 sm:gap-1.5 sm:px-2.5 sm:py-1 sm:text-[11px]">
                  <Award className="h-2.5 w-2.5 shrink-0 sm:h-3 sm:w-3" aria-hidden="true" />
                  {item.name}
                  <span className="hidden tabular-nums text-amber-700/70 sm:inline">{item.level}</span>
                </span>
                {idx < TITLE_LADDER.length - 1 && (
                  <span className="shrink-0 text-[10px] text-muted-foreground sm:text-xs" aria-hidden="true">
                    →
                  </span>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Forum & Notifications */}
        <div className="flex flex-col justify-between gap-4 rounded-2xl border border-border/70 bg-card p-4 sm:gap-6 sm:p-8">
          <div className="space-y-1.5 sm:space-y-2">
            <p className="text-xs font-medium text-primary">Komunitas &amp; notifikasi</p>
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Belajar bareng di Forum &amp; bagikan pencapaian
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Diskusikan materi HSK, bagikan kartu hasil latihan atau cerita yang tamat dibaca, dan terima notifikasi instan untuk setiap balasan dan suka.
            </p>
          </div>

          {/* Realistic miniature Forum share card */}
          <div className="rounded-xl border border-border/70 bg-background p-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary">
                AL
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground">Aldi</p>
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                  Peziarah Kuil
                </span>
              </div>
              <span className="ml-auto text-[10px] text-muted-foreground">Baru saja</span>
            </div>

            <div className="mt-3 rounded-xl border border-sky-500/20 bg-sky-50 p-3.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="text-[11px] font-medium text-muted-foreground">
                      Quiz Deck
                    </span>
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      HSK 1
                    </span>
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-foreground">
                    Sapaan &amp; Kata Ganti
                  </p>
                  <p className="text-[11px] tabular-nums text-muted-foreground">
                    20 soal dijawab
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-semibold leading-none text-emerald-600 tabular-nums">
                    95%
                  </p>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">Akurasi</p>
                </div>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/60 pt-3 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Balasan gaya Threads
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Bell className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                Notifikasi 2 tab
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}

function FaqAndFooterSection() {
  const [openIdx, setOpenIdx] = React.useState<number | null>(0)

  return (
    <div className="border-t border-border/60 bg-card/40">
      <div className="mx-auto w-full max-w-6xl space-y-10 px-4 py-10 sm:space-y-16 sm:px-6 sm:py-24">
        {/* FAQ */}
        <section id="faq" className="grid scroll-mt-20 grid-cols-1 gap-5 sm:gap-8 lg:grid-cols-12">
          <div className="space-y-1.5 sm:space-y-2 lg:col-span-4">
            <p className="text-xs font-medium text-primary">Pertanyaan umum</p>
            <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Hal yang sering ditanyakan
            </h2>
            <p className="text-xs text-muted-foreground sm:text-sm">
              Masih ragu? Langsung coba tanpa perlu mendaftar dulu.
            </p>
          </div>

          <div className="divide-y divide-border/70 rounded-2xl border border-border/70 bg-card lg:col-span-8">
            {FAQS.map((faq, idx) => {
              const isOpen = openIdx === idx
              return (
                <div key={faq.q}>
                  <button
                    type="button"
                    data-bottom-accent="off"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIdx(isOpen ? null : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 sm:gap-4 sm:px-5 sm:py-4"
                  >
                    <span className="text-xs font-medium text-foreground sm:text-sm">{faq.q}</span>
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200",
                        isOpen && "rotate-180 text-primary",
                      )}
                      aria-hidden="true"
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.22, ease: EASE }}
                        className="overflow-hidden"
                      >
                        <p className="px-4 pb-3.5 text-xs leading-relaxed text-muted-foreground sm:px-5 sm:pb-4 sm:text-sm">
                          {faq.a}
                        </p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )
            })}
          </div>
        </section>

        {/* Closing CTA banner */}
        <section className="overflow-hidden rounded-2xl border border-border/70 bg-card">
          <div className="grid grid-cols-1 items-center lg:grid-cols-12">
            <div className="flex flex-col items-start gap-3 p-5 sm:gap-4 sm:p-10 lg:col-span-7">
              <p className="text-xs font-medium text-primary">100% gratis selamanya</p>
              <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-3xl">
                Mulai satu sesi singkat hari ini
              </h2>
              <p className="max-w-lg text-xs leading-relaxed text-muted-foreground sm:text-sm">
                Buka 5.400 kosakata HSK, 4.999 kosakata native &amp; common, dan 12.850 contoh kalimat sekarang juga tanpa membuat akun.
              </p>
              <div className="grid w-full grid-cols-2 gap-2.5 pt-1 sm:flex sm:w-auto sm:flex-wrap sm:items-center sm:gap-3">
                <Link
                  href="/dashboard"
                  className={buttonVariants({
                    size: "lg",
                    className: "h-10 gap-1.5 rounded-lg px-3 text-xs font-medium whitespace-nowrap sm:h-11 sm:gap-2 sm:px-6 sm:text-sm",
                  })}
                >
                  Mulai tanpa akun
                  <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" aria-hidden="true" />
                </Link>
                <Link
                  href="/login"
                  data-bottom-accent-tone="surface"
                  className={buttonVariants({
                    variant: "outline",
                    size: "lg",
                    className: "h-10 rounded-lg px-3 text-xs whitespace-nowrap sm:h-11 sm:px-6 sm:text-sm",
                  })}
                >
                  Masuk
                </Link>
              </div>
            </div>

            <div className="relative hidden h-full min-h-[240px] border-l border-border/60 lg:col-span-5 lg:block">
              <Image
                src="/banner_dashboard/banner-dashboard_light.webp"
                alt="Ilustrasi ruang belajar Journey Mandarin"
                fill
                sizes="(min-width: 1024px) 38vw, 0vw"
                className="object-cover"
              />
            </div>
          </div>
        </section>

        {/* Minimal footer */}
        <footer className="flex flex-col gap-4 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:pt-8">
          <div className="flex flex-col items-center justify-between gap-3 sm:flex-row sm:gap-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-6 w-6 items-center justify-center rounded-md bg-primary">
                <span lang="zh-CN" className="font-hanzi text-sm leading-none text-white">
                  木
                </span>
              </div>
              <span className="font-medium text-foreground">Journey Learning</span>
              <span aria-hidden="true">·</span>
              <span>© 2026</span>
            </div>

            <div className="flex flex-wrap items-center gap-5">
              <Link href="/dashboard" className="transition-colors hover:text-foreground">
                Dashboard
              </Link>
              <Link href="/login" className="transition-colors hover:text-foreground">
                Masuk
              </Link>
              <Link href="/privacy" className="transition-colors hover:text-foreground">
                Privasi
              </Link>
              <Link href="/terms" className="transition-colors hover:text-foreground">
                Ketentuan
              </Link>
            </div>
          </div>

          <p className="text-center text-[11px] text-muted-foreground/80 sm:text-left">
            Journey adalah platform belajar mandiri dan tidak berafiliasi dengan penyelenggara resmi ujian HSK.
          </p>
        </footer>
      </div>
    </div>
  )
}

export function LandingSections() {
  return (
    <>
      <CurriculumStatsStrip />
      <LearningSpacesSection />
      <ToolsBentoSection />
      <ProgressionCommunitySection />
      <FaqAndFooterSection />
    </>
  )
}
