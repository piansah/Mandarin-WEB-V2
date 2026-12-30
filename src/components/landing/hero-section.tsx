"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   hero-section.tsx -- Always-light centered editorial hero with sticky nav */

import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { buttonVariants } from "@/components/ui/button"

export function HeroSection() {
  return (
    <>
      {/* Sticky quiet navigation */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:h-16 sm:gap-4 sm:px-6">
          <Link href="/" className="flex items-center gap-2 focus-visible:outline-none">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <span lang="zh-CN" className="font-hanzi text-xl leading-none text-white">
                木
              </span>
            </div>
            <span className="text-base font-semibold tracking-tight text-foreground">
              JOURNEY<span className="ml-0.5 text-lg text-primary">.</span>
            </span>
          </Link>

          <nav
            aria-label="Navigasi landing page"
            className="hidden items-center gap-6 text-sm text-muted-foreground md:flex"
          >
            <a href="#ruang-belajar" className="transition-colors hover:text-foreground">
              Ruang belajar
            </a>
            <a href="#alat-hanzi" className="transition-colors hover:text-foreground">
              Alat Hanzi
            </a>
            <a href="#komunitas" className="transition-colors hover:text-foreground">
              Komunitas
            </a>
            <a href="#faq" className="transition-colors hover:text-foreground">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <Link
              href="/login"
              className="text-xs font-medium text-muted-foreground transition-colors hover:text-foreground sm:text-sm"
            >
              Masuk
            </Link>
            <Link
              href="/dashboard"
              className={buttonVariants({ size: "sm", className: "rounded-lg px-3 text-xs sm:px-4 sm:text-sm" })}
            >
              Mulai tanpa akun
            </Link>
          </div>
        </div>
      </header>

      {/* Centered editorial hero */}
      <section className="relative overflow-hidden border-b border-border/60 bg-background">
        {/* Quiet calligraphic watermarks */}
        <span
          aria-hidden="true"
          lang="zh-CN"
          className="pointer-events-none absolute top-3 -left-4 z-0 select-none font-hanzi text-[6.5rem] leading-none text-foreground/[0.055] sm:top-6 sm:left-2 sm:text-[9rem] lg:top-1/2 lg:left-6 lg:-translate-y-1/2 lg:text-[12rem] lg:text-foreground/[0.045] xl:left-14 xl:text-[15rem]"
        >
          学
        </span>
        <span
          aria-hidden="true"
          lang="zh-CN"
          className="pointer-events-none absolute right-0 bottom-2 z-0 -mr-4 select-none font-hanzi text-[6.5rem] leading-none text-foreground/[0.055] sm:right-2 sm:bottom-4 sm:mr-0 sm:text-[9rem] lg:top-1/2 lg:right-6 lg:bottom-auto lg:-translate-y-1/2 lg:text-[12rem] lg:text-foreground/[0.045] xl:right-14 xl:text-[15rem]"
        >
          道
        </span>

        <div className="relative z-10 mx-auto flex max-w-3xl flex-col items-center px-4 py-10 text-center sm:px-6 sm:py-20 lg:py-28">
          <p className="inline-flex items-center gap-2 rounded-full border border-border/70 bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground sm:text-xs">
            <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
            Mandarin Level 1–6 · 100% gratis · Bahasa Indonesia
          </p>

          <h1 className="mt-4 text-[1.75rem] font-semibold leading-[1.15] tracking-tight text-foreground sm:mt-6 sm:text-5xl sm:leading-[1.1] lg:text-[3.5rem]">
            Belajar Mandarin lebih terarah, dari goresan pertama hingga fasih
          </h1>

          <p className="mt-3.5 max-w-xl text-sm leading-relaxed text-muted-foreground sm:mt-5 sm:text-lg">
            Kuasai <strong className="font-medium text-foreground tabular-nums">5.400</strong> kosakata HSK 1–6,{" "}
            <strong className="font-medium text-foreground tabular-nums">4.999</strong> kosakata native &amp; common, dan{" "}
            <strong className="font-medium text-foreground tabular-nums">12.850</strong> contoh kalimat dalam satu ruang belajar yang tenang.
          </p>

          <div className="mt-6 grid w-full max-w-sm grid-cols-2 gap-2.5 sm:mt-8 sm:flex sm:w-auto sm:max-w-none sm:items-center sm:justify-center sm:gap-3">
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
              Sudah punya akun
            </Link>
          </div>

          <p className="mt-4 text-[11px] text-muted-foreground sm:mt-6 sm:text-xs">
            Tanpa langganan · Tanpa iklan · Bisa dipasang di HP (PWA)
          </p>
        </div>
      </section>
    </>
  )
}
