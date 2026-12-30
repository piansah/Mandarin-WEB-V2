"use client"

import Link from "next/link"
import { ArrowRight, BookOpen, Headphones, Sparkles } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"

export function HeroSection() {
  return (
    <section className="relative overflow-hidden border-b border-border/40 bg-background">
      {/* Subtle minimalist grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,hsl(var(--border)/0.3)_1px,transparent_1px),linear-gradient(to_bottom,hsl(var(--border)/0.3)_1px,transparent_1px)] bg-[size:48px_48px] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)]"
      />

      {/* Minimal top nav */}
      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-5 sm:px-6">
        <Link href="/" className="flex items-center gap-2 focus-visible:outline-none">
          <div className="flex h-8 w-8 items-center justify-center rounded-[20%] bg-primary">
            <span className="font-hanzi text-xl font-bold text-white">木</span>
          </div>
          <span className="text-base font-bold tracking-tight text-foreground">
            JOURNEY<span className="ml-0.5 text-xl text-primary">.</span>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <Link
            href="/login"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Masuk
          </Link>
          <Link
            href="/dashboard"
            className={buttonVariants({ size: "sm", className: "rounded-full px-4" })}
          >
            Mulai belajar
          </Link>
        </div>
      </header>

      {/* Hero content */}
      <div className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-4 pb-16 pt-14 text-center sm:px-6 sm:pb-24 sm:pt-20">
        <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/70 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur-sm">
          <Sparkles className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
          <span>Kurikulum HSK 3.0 · Bahasa Indonesia</span>
        </div>

        <h1 className="max-w-3xl text-4xl font-semibold tracking-tight text-foreground sm:text-5xl lg:text-6xl">
          Belajar bahasa Mandarin lebih terarah, selangkah demi selangkah
        </h1>

        <p className="mt-5 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
          Kuasai kosakata dengan flashcard SRS, latihan menyimak percakapan interaktif, dan modul terstruktur dalam satu ruang belajar yang tenang.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link href="/dashboard">
            <Button size="lg" className="h-11 rounded-full px-6 text-sm font-semibold">
              Mulai tanpa akun
              <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
          <Link
            href="/login"
            data-bottom-accent-tone="surface"
            className={buttonVariants({ variant: "outline", size: "lg", className: "h-11 rounded-full px-6 text-sm" })}
          >
            Sudah punya akun
          </Link>
        </div>

        {/* Minimalist product preview strip */}
        <div className="mt-14 grid w-full max-w-3xl grid-cols-1 gap-3 text-left sm:grid-cols-3">
          {[
            { icon: BookOpen, label: "Modul & Flashcard SRS", value: "HSK 1–6", meta: "Progres tersimpan otomatis" },
            { icon: Headphones, label: "Latihan Mendengarkan", value: "Dialog & Transkrip", meta: "Kecepatan & suara fleksibel" },
            { icon: Sparkles, label: "Tulis & Peta Hanzi", value: "Interaktif", meta: "Urutan goresan & radikal" },
          ].map(({ icon: Icon, label, value, meta }) => (
            <div
              key={label}
              className="rounded-xl border border-border/50 bg-card/60 p-4 backdrop-blur-sm"
            >
              <div className="mb-3 flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Icon className="h-4 w-4" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-foreground">{label}</p>
              <p className="mt-0.5 text-xs font-medium text-primary">{value}</p>
              <p className="mt-1 text-xs text-muted-foreground">{meta}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
