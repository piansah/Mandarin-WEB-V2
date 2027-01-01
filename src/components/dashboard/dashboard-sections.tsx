"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import {
  ArrowRight,
  ArrowUpRight,
  BookA,
  ChevronRight,
  ClipboardList,
  Flame,
  Megaphone,
  Network,
  PenLine,
  Shapes,
  Type,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { SnapCarousel } from "@/components/ui/snap-carousel"
import { ANNOUNCEMENTS } from "@/lib/announcements"
import type { DashboardStats } from "@/lib/dashboard-stats"

export type DailySessionItem = {
  key: string
  label: string
  title: string
  status: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  iconClass: string
  done: boolean
}

const LEARNING_TOOLS = [
  { title: "Kamus HSK", desc: "Cari kosakata, pinyin & arti", href: "/dashboard/flashcard?tab=search", icon: BookA },
  { title: "Tulis Hanzi", desc: "Latihan urutan goresan", href: "/dashboard/tulis-hanzi", icon: PenLine },
  { title: "Peta Hanzi", desc: "Koneksi antar karakter", href: "/dashboard/peta-hanzi", icon: Network },
  { title: "Radikal Kangxi", desc: "Daftar 214 radikal dasar", href: "/dashboard/radikal", icon: Shapes },
  { title: "Hanzi ke Pinyin", desc: "Konversi teks Mandarin", href: "/dashboard/teks-pinyin", icon: Type },
] as const

const DEFAULT_WEEK_DOTS = Array.from({ length: 7 }, (_, i) => ({
  day: ["S", "S", "R", "K", "J", "S", "M"][i],
  active: false,
  isToday: i === 6,
}))

const sessionCardClass =
  "h-full min-w-0 gap-0 border border-border/60 bg-card py-0 transition-colors duration-200 hover:border-primary focus-within:border-primary group-focus-visible:border-primary group-data-[active=true]/slide:border-primary"

const sessionCardButtonClass =
  "mt-auto w-full whitespace-nowrap rounded-md border-border/70 px-2 text-xs bg-secondary text-secondary-foreground shadow-none transition-colors duration-200 hover:bg-primary/90 hover:text-primary-foreground group-hover/card:border-primary group-hover/card:bg-primary group-hover/card:text-primary-foreground group-focus-within/card:border-primary group-focus-within/card:bg-primary group-focus-within/card:text-primary-foreground group-focus-visible:border-primary group-focus-visible:bg-primary group-focus-visible:text-primary-foreground group-data-[active=true]/slide:border-primary group-data-[active=true]/slide:bg-primary group-data-[active=true]/slide:text-primary-foreground"

function SessionCover({ name, alt }: { name: string; alt: string }) {
  return (
    <div className="relative h-72 w-full shrink-0 overflow-hidden border-b border-border/50 bg-muted/30 sm:h-60 md:h-auto md:aspect-[5/4]">
      <Image
        src={`/ruang_belajarmu/light/${name}.jpeg`}
        alt={alt}
        fill
        sizes="(max-width: 767px) 80vw, (max-width: 1023px) 45vw, 25vw"
        draggable={false}
        className="object-cover object-center dark:hidden"
      />
      <Image
        src={`/ruang_belajarmu/dark/${name}_dark.jpeg`}
        alt={alt}
        fill
        sizes="(max-width: 767px) 80vw, (max-width: 1023px) 45vw, 25vw"
        draggable={false}
        className="hidden object-cover object-center dark:block"
      />
    </div>
  )
}

export function DashboardHeroBanner({
  displayName,
  onStart,
}: {
  displayName?: string | null
  onStart: () => void
}) {
  return (
    <Card className="order-0 relative isolate min-h-40 overflow-hidden border-border/50 bg-[#dff0e6] py-0 sm:min-h-60 lg:order-none lg:min-h-64 dark:bg-[#0b1d2c]">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute inset-y-0 right-0 aspect-[2000/857] [mask-image:linear-gradient(to_right,transparent,black_35%)]">
          <Image src="/banner_dashboard/banner-dashboard_light.jpeg" alt="Ilustrasi perjalanan belajar Mandarin" fill sizes="(max-width: 1024px) 100vw, 70vw" priority className="object-cover dark:hidden" />
          <Image src="/banner_dashboard/banner-dashboard_dark.jpeg" alt="Ilustrasi perjalanan belajar Mandarin" fill sizes="(max-width: 1024px) 100vw, 70vw" priority className="hidden object-cover dark:block" />
        </div>
        <div className="absolute inset-0 bg-gradient-to-r from-[#e6f3ec]/85 via-[#e6f3ec]/40 to-transparent sm:hidden dark:from-[#07151f]/80 dark:via-[#07151f]/30 dark:to-transparent" />
      </div>
      <CardContent className="relative z-10 flex h-full min-h-40 flex-col justify-center gap-2 p-4 sm:min-h-60 sm:max-w-[52%] sm:gap-3 sm:p-7 lg:min-h-64">
        <div>
          <h2 className="text-lg font-bold leading-tight tracking-tight text-slate-900 dark:text-white sm:text-2xl lg:text-3xl">
            <span>Sedikit demi sedikit,</span>{" "}
            <span className="block text-emerald-700 dark:text-primary">semakin lancar!</span>
          </h2>
          <p className="mt-2 max-w-sm text-[11px] leading-relaxed text-slate-600 dark:text-white/80 sm:mt-3 sm:text-sm">
            Lanjutkan latihan Mandarinmu hari ini, {displayName || "Sahabat Mandarin"}.
          </p>
        </div>
        <Button className="dashboard-cta w-fit rounded-full whitespace-nowrap px-3 text-[10px] leading-tight sm:px-4 sm:text-sm" onClick={onStart}>
          MULAI BELAJAR <ArrowRight className="size-3 sm:size-4" aria-hidden="true" />
        </Button>
      </CardContent>
    </Card>
  )
}

export function DashboardDailySession({ items }: { items: DailySessionItem[] }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="daily-session-title" className="order-2 min-w-0 lg:order-none">
      <div className="mb-3 flex flex-col gap-1">
        <h2 id="daily-session-title" className="text-lg font-semibold tracking-tight">Sesi hari ini</h2>
        <p className="text-xs text-muted-foreground sm:text-sm">Lanjutkan langsung materi dan latihan aktifmu.</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
        {items.map((item) => {
          const Icon = item.icon
          return (
            <Link
              key={item.key}
              href={item.href}
              className="group flex min-w-0 flex-col justify-between gap-2.5 rounded-2xl border border-border/60 bg-card/70 p-3 transition-all duration-200 hover:border-primary/60 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring sm:flex-row sm:items-center sm:gap-3 sm:p-3.5"
            >
              <span className="flex w-full items-center justify-between sm:w-auto">
                <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl sm:size-10 ${item.iconClass}`}>
                  <Icon className="size-4 sm:size-4.5" aria-hidden="true" />
                </span>
                <ArrowRight
                  className="size-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary sm:hidden"
                  aria-hidden="true"
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[10px] font-semibold uppercase tracking-wide text-muted-foreground sm:text-[11px]">
                    {item.label}
                  </span>
                  {item.done && (
                    <span className="shrink-0 rounded-full bg-emerald-500/12 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-emerald-600 dark:text-emerald-400">
                      Selesai
                    </span>
                  )}
                </span>
                <span className="mt-0.5 block line-clamp-2 text-xs font-semibold leading-snug text-foreground sm:truncate sm:text-sm">
                  {item.title}
                </span>
                <span className="mt-0.5 block truncate text-[11px] text-muted-foreground sm:mt-0 sm:text-xs">
                  {item.status}
                </span>
              </span>
              <ArrowRight
                className="hidden size-4 shrink-0 text-muted-foreground/70 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-primary sm:block"
                aria-hidden="true"
              />
            </Link>
          )
        })}
      </div>
    </section>
  )
}

export function DashboardLearningSpaces({ onNavigate }: { onNavigate: (path: string) => void }) {
  const cards = [
    <Card key="modul" className={sessionCardClass}>
      <SessionCover name="modul" alt="Ilustrasi aktivitas Modul" />
      <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
        <h2 className="truncate text-base font-bold leading-tight sm:text-lg">Modul Belajar</h2>
        <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">Pelajari pola kalimat dan materi inti HSK secara bertahap</p>
        <Button data-bottom-accent="off" className={sessionCardButtonClass} onClick={() => onNavigate("/dashboard/modul")}>Buka Modul</Button>
      </CardContent>
    </Card>,
    <Card key="flashcard" className={sessionCardClass}>
      <SessionCover name="flashcard" alt="Ilustrasi aktivitas Flashcard" />
      <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
        <h2 className="truncate text-base font-bold leading-tight sm:text-lg">Kosakata & Flashcard</h2>
        <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">Kuasai kosakata HSK lewat kartu kilat dan latihan aktif</p>
        <Button data-bottom-accent="off" className={sessionCardButtonClass} onClick={() => onNavigate("/dashboard/flashcard")}>Buka Kosakata</Button>
      </CardContent>
    </Card>,
    <Card key="kalimat" className={sessionCardClass}>
      <SessionCover name="kalimat" alt="Ilustrasi aktivitas Kalimat" />
      <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
        <h2 className="truncate text-base font-bold leading-tight sm:text-lg">Latihan Kalimat</h2>
        <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">Rangkai dan ucapkan kalimat nyata dari deck kosakatamu</p>
        <Button data-bottom-accent="off" className={sessionCardButtonClass} onClick={() => onNavigate("/dashboard/estafet")}>Buka Kalimat</Button>
      </CardContent>
    </Card>,
    <Link key="mendengarkan" draggable={false} href="/dashboard/latihan-mendengar" className="group block h-full min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className={sessionCardClass}>
        <SessionCover name="mendengarkan" alt="Ilustrasi aktivitas Mendengarkan" />
        <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
          <h2 className="truncate text-base font-bold leading-tight sm:text-lg">Latihan Mendengarkan</h2>
          <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">Simak percakapan Mandarin alami lalu uji pemahamanmu</p>
          <span data-slot="button" data-bottom-accent="off" className={buttonVariants({ className: sessionCardButtonClass })}>Buka Mendengarkan</span>
        </CardContent>
      </Card>
    </Link>,
    <Link key="membaca" draggable={false} href="/dashboard/cerita" className="group block h-full min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className={sessionCardClass}>
        <SessionCover name="membaca" alt="Ilustrasi aktivitas Membaca" />
        <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
          <h2 className="truncate text-base font-bold leading-tight sm:text-lg">Cerita Interaktif</h2>
          <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">Baca kisah Mandarin lengkap dengan pinyin dan kosakatanya</p>
          <span data-slot="button" data-bottom-accent="off" className={buttonVariants({ className: sessionCardButtonClass })}>Mulai Membaca</span>
        </CardContent>
      </Card>
    </Link>,
    <Link key="video" draggable={false} href="/dashboard/video" className="group block h-full min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className={sessionCardClass}>
        <SessionCover name="video" alt="Ilustrasi aktivitas Belajar lewat video" />
        <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
          <h2 className="truncate text-base font-bold leading-tight sm:text-lg">Belajar Lewat Video</h2>
          <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">Tonton video Mandarin lengkap dengan transkrip interaktif</p>
          <span data-slot="button" data-bottom-accent="off" className={buttonVariants({ className: sessionCardButtonClass })}>Tonton Video</span>
        </CardContent>
      </Card>
    </Link>,
  ]

  return (
    <section aria-labelledby="learning-spaces-title" className="order-2 min-w-0 lg:order-none">
      <div className="mb-4 flex flex-col gap-1 sm:mb-4">
        <h2 id="learning-spaces-title" className="text-lg font-semibold tracking-tight">Ruang belajarmu</h2>
        <p className="text-xs text-muted-foreground sm:text-sm">Pilih ruang belajar Mandarin yang ingin kamu buka.</p>
      </div>
      <SnapCarousel label="Ruang belajarmu" peek={52} gap={12} className="-mx-3 w-auto sm:-mx-4 md:hidden">
        {cards}
      </SnapCarousel>
      <div className="hidden md:grid md:grid-cols-3 md:gap-4">
        {cards}
      </div>
    </section>
  )
}

export function DashboardToolsSection() {
  return (
    <section aria-labelledby="learning-tools-title" className="order-4 mt-2 lg:order-none lg:mt-6">
      <div className="mb-4 flex flex-col gap-1 sm:mb-4">
        <h2 id="learning-tools-title" className="text-lg font-semibold tracking-tight">Alat belajar</h2>
        <p className="text-xs text-muted-foreground sm:text-sm">Gunakan alat tambahan untuk mendukung belajar Mandarinmu.</p>
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-3">
        {LEARNING_TOOLS.map(({ title, desc, href, icon: Icon }) => (
          <Link
            key={title}
            href={href}
            data-bottom-accent="off"
            className="group flex min-w-0 flex-col gap-2 rounded-xl border border-border/50 bg-card/60 p-3 transition-colors hover:border-primary/40 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring last:col-span-2 sm:flex-row sm:items-center sm:gap-3.5 sm:p-3.5 sm:last:col-span-1"
          >
            <span className="flex w-full items-center justify-between sm:w-auto">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary/15 sm:h-10 sm:w-10">
                <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
              </span>
              <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-primary sm:hidden" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-foreground sm:text-sm">{title}</p>
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">{desc}</p>
            </div>
            <ArrowUpRight className="hidden h-4 w-4 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-primary sm:block" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  )
}

export function DashboardStreakCard({ stats }: { stats: DashboardStats | null }) {
  return (
    <div className="order-1 min-w-0 space-y-2.5 lg:order-none">
      <div className="px-1">
        <h2 className="text-base font-semibold tracking-tight text-foreground">Streak Belajar</h2>
        <p className="text-xs text-muted-foreground">Konsistensi belajar harianmu</p>
      </div>
      <Card className="w-full border-border/50 bg-card/60 backdrop-blur-md shadow-sm overflow-hidden relative group">
        <div className="absolute top-0 right-0 p-6 opacity-15 pointer-events-none group-hover:opacity-20 transition-opacity duration-500">
          <Flame className="w-24 h-24 text-primary" />
        </div>
        <CardContent className="px-4 pt-4 pb-2 sm:px-5 sm:pt-5 sm:pb-2 relative z-10 flex flex-col justify-between">
          <div className="mb-3 flex w-full items-center justify-between">
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-foreground sm:text-3xl">{stats?.streak ?? 0}</span>
              <span className="text-xs text-muted-foreground">hari beruntun</span>
            </div>
            <Flame className="h-5 w-5 text-primary drop-shadow-md" />
          </div>
          <div className="flex w-full justify-center">
            <div className="relative z-10 grid w-full max-w-full grid-cols-7 gap-1.5 sm:gap-3">
              {(stats?.weekDots || DEFAULT_WEEK_DOTS).map((dot, i) => (
                <div key={i} className="flex min-w-0 flex-col items-center gap-1.5">
                  <div
                    aria-label={`${dot.day}${dot.active ? ", aktivitas selesai" : dot.isToday ? ", hari ini" : ", belum aktif"}`}
                    className={`flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full border transition-colors ${dot.active
                      ? "border-primary bg-primary text-white shadow-sm shadow-primary/20"
                      : dot.isToday
                        ? "border-primary bg-primary/15 text-primary ring-2 ring-primary/20"
                        : "border-border/50 bg-muted/30 text-muted-foreground"
                      }`}
                  >
                    {dot.active ? (
                      <Flame
                        className="h-4 w-4 sm:h-5 sm:w-5 fill-current drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)] animate-flame-pop"
                        style={{ animationDelay: `${i * 75}ms` }}
                      />
                    ) : null}
                  </div>
                  <div className="text-[9px] font-medium uppercase tracking-wider text-muted-foreground">{dot.day}</div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-3 grid w-full grid-cols-2 gap-2">
            <div className="rounded-xl border border-border/50 bg-background/30 px-3 py-2 text-center">
              <div className="text-lg font-bold leading-tight text-foreground">{stats?.bestStreak ?? 0}</div>
              <div className="mt-1 text-[10px] text-muted-foreground">Streak terbaik</div>
            </div>
            <div className="rounded-xl border border-border/50 bg-background/30 px-3 py-2 text-center">
              <div className="text-lg font-bold leading-tight text-foreground">{stats?.consistency ?? 0}%</div>
              <div className="mt-1 text-[10px] text-muted-foreground">Konsistensi</div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

export function DashboardRecentActivity({ stats }: { stats: DashboardStats | null }) {
  return (
    <div className="min-w-0 space-y-2.5">
      <div className="px-1">
        <h2 className="text-base font-semibold tracking-tight text-foreground">Aktivitas Terbaru</h2>
        <p className="text-xs text-muted-foreground">Rekap sesi belajar terakhirmu</p>
      </div>
      <Card className="w-full min-w-0 overflow-hidden border-border/50 bg-card/60 backdrop-blur-md shadow-sm gap-0">
        <CardContent className="pt-4">
          {(stats?.recentActivity?.length ?? 0) === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 gap-3 text-muted-foreground">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-muted/50">
                <ClipboardList className="h-6 w-6" />
              </div>
              <p className="text-sm">Belum ada aktivitas. Mulai belajar sekarang!</p>
            </div>
          ) : (
            <div className="flex flex-col gap-1">
              {(stats?.recentActivity ?? []).filter((act) => act.xp !== 0).map((act, i) => (
                <div key={i} className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-muted/50 transition-colors">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold">
                    {act.xp !== null ? `+${act.xp}` : act.score}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium truncate">{act.key}</p>
                    <p className="text-xs text-muted-foreground">{act.typeLabel} · {act.timeAgo}</p>
                  </div>
                  <Badge variant="outline" className="text-xs shrink-0">
                    {act.xp !== null ? `${act.xp} XP` : `Score: ${act.score}`}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export function DashboardAnnouncementsCard() {
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex items-center justify-between px-1">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">Kabar terbaru</h2>
          <p className="text-xs text-muted-foreground">Info & pembaruan fitur</p>
        </div>
        <Link href="/dashboard/forum" className="text-xs font-medium text-primary hover:underline">
          Lihat semua
        </Link>
      </div>
      <Card className="border-border/50 bg-card/60 backdrop-blur-md shadow-sm overflow-hidden">
        <CardContent className="p-0 divide-y divide-border/50">
          {ANNOUNCEMENTS.slice(0, 5).map((item) => (
            <Link
              key={item.id}
              href={`/dashboard/forum?announcement=${item.id}`}
              className="flex items-center gap-3.5 px-4 py-3.5 transition-colors hover:bg-muted/50"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Megaphone className="h-4 w-4" aria-hidden="true" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug text-foreground line-clamp-2">
                  {item.title}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Update Terbaru · {item.shortDate}
                </p>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            </Link>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
