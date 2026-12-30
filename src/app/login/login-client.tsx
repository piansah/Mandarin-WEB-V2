"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   login-client.tsx -- Always-light centered editorial login page matching the landing page */

import { useState } from "react"
import Link from "next/link"
import { ArrowRight, Lock } from "lucide-react"
import { LoginForm } from "@/components/login-form"
import { buttonVariants } from "@/components/ui/button"
import { speakMandarin } from "@/lib/tts"
import { cn } from "@/lib/utils"

const GREETING_CHARS = ["你", "好", "吗"] as const

export function LoginClient() {
  const [activePronunciation, setActivePronunciation] = useState<string>("好")

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background text-foreground">
      {/* Top bar matching landing page */}
      <header className="relative z-20 border-b border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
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

          <Link
            href="/dashboard"
            className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            Mulai tanpa akun
          </Link>
        </div>
      </header>

      {/* Quiet calligraphic watermarks */}
      <span
        aria-hidden="true"
        lang="zh-CN"
        className="pointer-events-none absolute top-20 -left-4 z-0 select-none font-hanzi text-[7rem] leading-none text-foreground/[0.055] sm:left-2 sm:text-[9.5rem] lg:top-1/2 lg:left-6 lg:-translate-y-1/2 lg:text-[12rem] lg:text-foreground/[0.045] xl:left-14 xl:text-[15rem]"
      >
        学
      </span>
      <span
        aria-hidden="true"
        lang="zh-CN"
        className="pointer-events-none absolute -right-4 bottom-6 z-0 select-none font-hanzi text-[7rem] leading-none text-foreground/[0.055] sm:right-2 sm:text-[9.5rem] lg:top-1/2 lg:right-6 lg:bottom-auto lg:-translate-y-1/2 lg:text-[12rem] lg:text-foreground/[0.045] xl:right-14 xl:text-[15rem]"
      >
        道
      </span>

      {/* Centered login column */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="flex w-full max-w-sm flex-col gap-6">
          {/* Brand & heading */}
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary shadow-sm">
              <span lang="zh-CN" className="font-hanzi text-3xl leading-none text-white">
                木
              </span>
            </div>
            <div className="space-y-1.5">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Masuk ke Journey
              </h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                Simpan progres, streak harian, dan ikut berdiskusi di Forum.
              </p>
            </div>
          </div>

          {/* Interactive greeting audio tiles */}
          <div className="flex items-center justify-center gap-2.5">
            {GREETING_CHARS.map((c) => {
              const active = activePronunciation === c
              return (
                <button
                  type="button"
                  key={c}
                  data-bottom-accent="off"
                  onClick={() => {
                    setActivePronunciation(c)
                    void speakMandarin(c)
                  }}
                  aria-label={`Dengarkan pelafalan ${c}`}
                  title={`Dengarkan ${c}`}
                  aria-pressed={active}
                  className={cn(
                    "flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border font-hanzi text-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    active
                      ? "border-primary/40 bg-primary/10 text-primary"
                      : "border-border/70 bg-card text-muted-foreground hover:border-primary/35 hover:text-foreground",
                  )}
                >
                  {c}
                </button>
              )
            })}
          </div>

          {/* Login card */}
          <div className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-card p-6 shadow-xs">
            <LoginForm />

            <div className="flex items-center gap-3">
              <span className="h-px flex-1 bg-border/70" />
              <span className="text-xs text-muted-foreground">atau</span>
              <span className="h-px flex-1 bg-border/70" />
            </div>

            <Link
              href="/dashboard"
              className={buttonVariants({
                variant: "outline",
                className: "h-11 w-full gap-2 rounded-lg text-sm font-medium",
              })}
            >
              Lanjutkan tanpa akun
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>

            <p className="flex items-center justify-center gap-1.5 pt-1 text-xs text-muted-foreground">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Data akunmu aman &amp; privat</span>
            </p>
          </div>

          {/* Legal */}
          <p className="text-center text-xs leading-relaxed text-muted-foreground">
            Dengan masuk, kamu menyetujui{" "}
            <Link href="/terms" className="font-medium text-foreground underline underline-offset-2">
              Ketentuan Layanan
            </Link>{" "}
            dan{" "}
            <Link href="/privacy" className="font-medium text-foreground underline underline-offset-2">
              Kebijakan Privasi
            </Link>{" "}
            kami.
          </p>
        </div>
      </main>
    </div>
  )
}
