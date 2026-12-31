"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Flame, Lock, LogIn, ShieldCheck, Sparkles, TrendingUp, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface GuestLoginPromptProps {
  mode?: "completed" | "locked"
  badgeText?: string
  title?: string
  description?: string
  primaryLabel?: string
  secondaryLabel?: string
  onBack?: () => void
  backHref?: string
  className?: string
}

const BENEFITS = [
  {
    icon: TrendingUp,
    title: "Simpan nilai & riwayat latihan",
    description: "Semua skor kuis, cerita, dan flashcard tersimpan otomatis.",
  },
  {
    icon: Flame,
    title: "Lacak streak & XP harian",
    description: "Bangun kebiasaan belajar Mandarin yang konsisten tiap hari.",
  },
  {
    icon: ShieldCheck,
    title: "Sinkronisasi lintas perangkat",
    description: "Lanjutkan progres belajarmu kapan saja dari perangkat mana pun.",
  },
]

export function GuestLoginPrompt({
  mode = "completed",
  badgeText,
  title,
  description,
  primaryLabel,
  secondaryLabel,
  onBack,
  backHref,
  className,
}: GuestLoginPromptProps) {
  const router = useRouter()
  const isLocked = mode === "locked"

  const resolvedBadgeText = badgeText ?? (isLocked ? "Mode Tamu" : "Latihan Selesai")
  const resolvedTitle = title ?? (isLocked ? "Lanjut belajar tanpa batas" : "Simpan progres belajarmu")
  const resolvedDescription =
    description ??
    (isLocked
      ? "Tanpa akun, kamu bisa mencoba 3 sesi pertama HSK 1. Masuk gratis untuk membuka semua materi dan menyimpan progresmu."
      : "Kamu sedang dalam mode tamu. Masuk untuk menyimpan nilai latihan ini ke akunmu.")
  const resolvedPrimaryLabel = primaryLabel ?? (isLocked ? "Masuk untuk Buka Semua" : "Masuk untuk Simpan Progres")
  const resolvedSecondaryLabel = secondaryLabel ?? (isLocked ? "Kembali" : "Kembali tanpa menyimpan")
  const BadgeIcon = isLocked ? Lock : Sparkles

  const handleBack = () => {
    if (onBack) {
      onBack()
    } else {
      router.back()
    }
  }

  return (
    <div
      className={cn(
        "fixed inset-0 z-50 flex items-center justify-center bg-background/80 backdrop-blur-md p-4 animate-in fade-in-0 duration-200",
        className
      )}
    >
      <Card className="relative w-full max-w-md overflow-hidden rounded-2xl border-border/60 bg-card/95 shadow-2xl animate-in zoom-in-95 duration-200">
        <CardContent className="p-6 sm:p-7">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Badge variant="secondary" className="gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium bg-primary/10 text-primary border-primary/20">
                  <BadgeIcon className="h-3 w-3" />
                  {resolvedBadgeText}
                </Badge>
              </div>
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                {resolvedTitle}
              </h2>
              <p className="text-sm text-muted-foreground">
                {resolvedDescription}
              </p>
            </div>

            {backHref ? (
              <Link
                href={backHref}
                aria-label="Kembali"
                className="rounded-lg border-0 p-1.5 text-muted-foreground shadow-none transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </Link>
            ) : (
              <button
                type="button"
                data-bottom-accent="off"
                onClick={handleBack}
                aria-label="Kembali"
                className="rounded-lg border-0 bg-transparent p-1.5 text-muted-foreground shadow-none transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="my-5 h-px bg-border/60" />

          {/* Benefits */}
          <div className="space-y-3.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Keuntungan masuk akun
            </p>
            <div className="space-y-3">
              {BENEFITS.map(({ icon: Icon, title: benefitTitle, description: benefitDescription }) => (
                <div key={benefitTitle} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium leading-none text-foreground">{benefitTitle}</p>
                    <p className="text-xs text-muted-foreground">{benefitDescription}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="my-5 h-px bg-border/60" />

          {/* Actions */}
          <div className="flex flex-col gap-2.5">
            <Button
              className="h-11 w-full rounded-xl font-semibold"
              onClick={() => router.push("/login")}
            >
              <LogIn className="mr-2 h-4 w-4" />
              {resolvedPrimaryLabel}
            </Button>
            {backHref ? (
              <Link
                href={backHref}
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "h-10 w-full rounded-xl text-muted-foreground hover:text-foreground"
                )}
              >
                {resolvedSecondaryLabel}
              </Link>
            ) : (
              <Button
                variant="ghost"
                data-bottom-accent="off"
                className="h-10 w-full rounded-xl text-muted-foreground hover:text-foreground"
                onClick={handleBack}
              >
                {resolvedSecondaryLabel}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export function GuestLimitBanner({
  message,
  className,
}: {
  message: string
  className?: string
}) {
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/5 px-3.5 py-2.5 text-xs text-foreground",
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Lock className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
        <span className="leading-snug text-muted-foreground">{message}</span>
      </div>
      <Link
        href="/login"
        className="shrink-0 font-semibold text-primary hover:underline"
      >
        Masuk
      </Link>
    </div>
  )
}
