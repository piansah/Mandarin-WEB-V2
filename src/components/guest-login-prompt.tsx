"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { Flame, LogIn, ShieldCheck, Sparkles, TrendingUp, X } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface GuestLoginPromptProps {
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

export function GuestLoginPrompt({ onBack, backHref, className }: GuestLoginPromptProps) {
  const router = useRouter()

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
                  <Sparkles className="h-3 w-3" />
                  Latihan Selesai
                </Badge>
              </div>
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                Simpan progres belajarmu
              </h2>
              <p className="text-sm text-muted-foreground">
                Kamu sedang dalam mode tamu. Masuk untuk menyimpan nilai latihan ini ke akunmu.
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
              {BENEFITS.map(({ icon: Icon, title, description }) => (
                <div key={title} className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium leading-none text-foreground">{title}</p>
                    <p className="text-xs text-muted-foreground">{description}</p>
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
              Masuk untuk Simpan Progres
            </Button>
            {backHref ? (
              <Link
                href={backHref}
                className={cn(
                  buttonVariants({ variant: "ghost" }),
                  "h-10 w-full rounded-xl text-muted-foreground hover:text-foreground"
                )}
              >
                Kembali tanpa menyimpan
              </Link>
            ) : (
              <Button
                variant="ghost"
                className="h-10 w-full rounded-xl text-muted-foreground hover:text-foreground"
                onClick={handleBack}
              >
                Kembali tanpa menyimpan
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
