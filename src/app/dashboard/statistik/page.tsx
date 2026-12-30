"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   page.tsx -- Statistik - Learning Analytics and Charts */

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { PageLoader } from "@/components/page-loader"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Flame,
  Target,
  Clock,
  Brain,
  CheckCircle2,
  Lock,
} from "lucide-react"
import { fetchStatsData } from "@/lib/stats-library"

const BAR_MAX_PX = 128

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ElementType
  label: string
  value: string
  sub?: string
}) {
  return (
    <Card className="border-border/60 bg-card shadow-none">
      <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">{label}</span>
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon className="h-4 w-4" strokeWidth={1.75} />
          </div>
        </div>
        <div className="flex flex-col gap-0.5">
          <span className="text-2xl font-semibold tracking-tight tabular-nums sm:text-[26px]">
            {value}
          </span>
          {sub && (
            <span className="truncate text-xs text-muted-foreground">{sub}</span>
          )}
        </div>
      </CardContent>
    </Card>
  )
}

export default function StatistikPage() {
  const { data = null, isLoading: loading } = useQuery({
    queryKey: ["user-stats-page"],
    queryFn: fetchStatsData,
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
  })

  if (loading) {
    return <PageLoader />
  }

  if (!data) {
    return (
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-5 text-foreground sm:px-6 sm:py-6 lg:px-10 xl:px-14">
        <div className="flex h-64 items-center justify-center">
          <p className="text-sm text-muted-foreground">Gagal memuat data statistik</p>
        </div>
      </div>
    )
  }

  const maxMinutes = Math.max(...data.weeklyActivity.map((d) => d.minutes), 1)
  const peakMinutes = Math.max(...data.weeklyActivity.map((d) => d.minutes), 0)
  const totalWeeklyMinutes = data.weeklyActivity.reduce((sum, d) => sum + d.minutes, 0)
  const avgDailyMinutes = Math.round(totalWeeklyMinutes / 7)
  const totalWeeklyWords = data.weeklyActivity.reduce((sum, d) => sum + d.words, 0)
  const todayIdx = (new Date().getDay() + 6) % 7

  const avgAccuracy =
    data.accuracyData.length > 0
      ? Math.round(
          data.accuracyData.reduce((sum, item) => sum + item.value, 0) /
            data.accuracyData.length,
        )
      : 0

  const totalHours = Math.floor(data.totalStudyMinutes / 60)
  const totalMins = data.totalStudyMinutes % 60
  const monthlyHours = Math.floor(data.monthlyStudyMinutes / 60)
  const monthlyMins = data.monthlyStudyMinutes % 60

  const completedAchievements = data.achievements.filter((a) => a.done).length
  const totalCardsCount = data.totalCards ?? 0

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6 px-4 py-5 text-foreground sm:px-6 sm:py-6 lg:px-10 xl:px-14">
      {/* Header */}
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Statistik</h1>
        <p className="text-sm text-muted-foreground">
          Pantau perkembangan belajar Mandarinmu
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard
          icon={Flame}
          label="Streak saat ini"
          value={`${data.streak} hari`}
          sub={`Rekor ${data.bestStreak} hari`}
        />
        <StatCard
          icon={Brain}
          label="Kata dipelajari"
          value={data.totalWordsLearned.toLocaleString("id-ID")}
          sub={`dari ${totalCardsCount.toLocaleString("id-ID")} kosakata`}
        />
        <StatCard
          icon={Target}
          label="Rata-rata akurasi"
          value={`${avgAccuracy}%`}
          sub={
            data.accuracyData.length > 0
              ? `Dari ${data.accuracyData.length} fitur aktif`
              : "Dari semua sesi"
          }
        />
        <StatCard
          icon={Clock}
          label="Total belajar"
          value={`${totalHours}j ${totalMins}m`}
          sub={`Bulan ini ${monthlyHours}j ${monthlyMins}m`}
        />
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 gap-5 sm:gap-6 lg:grid-cols-3">
        {/* Aktivitas Mingguan (Bar Chart) */}
        <Card className="border-border/60 bg-card shadow-none lg:col-span-2">
          <CardHeader className="flex flex-row items-start justify-between gap-4 pb-3">
            <div>
              <CardTitle className="text-base font-semibold">
                Aktivitas 7 hari terakhir
              </CardTitle>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Menit aktif saat aplikasi terlihat dan digunakan
              </p>
            </div>
            <div className="shrink-0 text-right">
              <p className="text-lg font-semibold leading-tight tabular-nums">
                {totalWeeklyMinutes} mnt
              </p>
              <p className="text-[11px] text-muted-foreground">Total minggu ini</p>
            </div>
          </CardHeader>
          <CardContent>
            <div className="relative mt-2 pt-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-6 bottom-7 flex flex-col justify-between"
              >
                <div className="border-t border-dashed border-border/50" />
                <div className="border-t border-dashed border-border/50" />
                <div className="border-t border-dashed border-border/50" />
              </div>

              <div className="relative flex items-end justify-between gap-2 pt-4 sm:gap-3">
                {data.weeklyActivity.map((d, idx) => {
                  const isToday = idx === todayIdx
                  const isPeak = peakMinutes > 0 && d.minutes === peakMinutes
                  const hasActivity = d.minutes > 0
                  const barHeightPx = hasActivity
                    ? Math.max(Math.round((d.minutes / maxMinutes) * BAR_MAX_PX), 8)
                    : 4

                  return (
                    <div
                      key={d.day}
                      className="flex flex-1 flex-col items-center gap-2"
                    >
                      <div
                        className="flex w-full flex-col items-center justify-end gap-1.5"
                        style={{ height: BAR_MAX_PX + 22 }}
                      >
                        <span
                          className={`text-[11px] leading-none tabular-nums ${
                            !hasActivity
                              ? "text-muted-foreground/45"
                              : isToday || isPeak
                                ? "font-medium text-foreground"
                                : "text-muted-foreground"
                          }`}
                        >
                          {d.minutes}m
                        </span>
                        <div
                          className={`w-full max-w-[38px] transition-colors duration-150 sm:max-w-[46px] ${
                            !hasActivity
                              ? "rounded-full bg-muted"
                              : isToday || isPeak
                                ? "rounded-t-lg bg-primary"
                                : "rounded-t-lg bg-primary/35 hover:bg-primary/60"
                          }`}
                          style={{ height: `${barHeightPx}px` }}
                        />
                      </div>
                      <div className="flex flex-col items-center gap-1">
                        <span
                          className={
                            isToday
                              ? "text-xs font-semibold text-foreground"
                              : "text-xs font-medium text-muted-foreground"
                          }
                        >
                          {d.day}
                        </span>
                        <span
                          className={`h-1 w-1 rounded-full ${
                            isToday ? "bg-primary" : "bg-transparent"
                          }`}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-border/60 pt-3.5 text-xs text-muted-foreground">
              <span>
                Rata-rata harian{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {avgDailyMinutes} mnt
                </strong>
              </span>
              <span>
                Kata baru{" "}
                <strong className="font-semibold text-foreground tabular-nums">
                  {totalWeeklyWords.toLocaleString("id-ID")}
                </strong>
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Akurasi per Fitur */}
        <Card className="border-border/60 bg-card shadow-none">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">Akurasi per fitur</CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Rata-rata skor dari setiap sesi latihan
            </p>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 pt-1">
            {data.accuracyData.length > 0 ? (
              data.accuracyData.map((item) => (
                <div key={item.label} className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">{item.label}</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {item.value}%
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-colors duration-150"
                      style={{ width: `${item.value}%` }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Belum ada data akurasi
              </p>
            )}
          </CardContent>
        </Card>

        {/* Progress per Level HSK */}
        <Card className="border-border/60 bg-card shadow-none lg:col-span-2">
          <CardHeader className="flex flex-row items-baseline justify-between gap-2 pb-2">
            <CardTitle className="text-base font-semibold">
              Progress kosakata per level
            </CardTitle>
            <span className="text-xs tabular-nums text-muted-foreground">
              {data.totalWordsLearned.toLocaleString("id-ID")} /{" "}
              {totalCardsCount.toLocaleString("id-ID")} kata
            </span>
          </CardHeader>
          <CardContent className="flex flex-col gap-3.5 pt-1">
            {data.hskProgress.map((lvl) => {
              const pct = lvl.total > 0 ? Math.round((lvl.learned / lvl.total) * 100) : 0
              return (
                <div key={lvl.level} className="flex items-center gap-3">
                  <span
                    className={`w-12 shrink-0 text-xs font-semibold ${
                      lvl.learned > 0 ? "text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {lvl.level}
                  </span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-colors duration-150"
                      style={{ width: `${pct}%`, minWidth: pct > 0 ? 6 : 0 }}
                    />
                  </div>
                  <span className="w-24 shrink-0 text-right text-xs tabular-nums text-muted-foreground">
                    {lvl.learned} / {lvl.total}
                  </span>
                  <span
                    className={`w-10 shrink-0 text-right text-xs font-semibold tabular-nums ${
                      pct > 0 ? "text-foreground" : "text-muted-foreground/60"
                    }`}
                  >
                    {pct}%
                  </span>
                </div>
              )
            })}
          </CardContent>
        </Card>

        {/* Pencapaian */}
        <Card className="border-border/60 bg-card shadow-none">
          <CardHeader className="flex flex-row items-baseline justify-between gap-2 pb-2">
            <CardTitle className="text-base font-semibold">Pencapaian</CardTitle>
            <span className="text-xs tabular-nums text-muted-foreground">
              {completedAchievements}/{data.achievements.length}
            </span>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 pt-1">
            {data.achievements.map((a) => (
              <div
                key={a.label}
                className={`flex items-center gap-3 ${!a.done ? "opacity-55" : ""}`}
              >
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    a.done
                      ? "bg-primary/10 text-primary"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {a.done ? (
                    <CheckCircle2 className="h-4 w-4" strokeWidth={1.75} />
                  ) : (
                    <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium leading-snug">{a.label}</p>
                  <p className="truncate text-xs text-muted-foreground">{a.desc}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Kosakata Perlu Perhatian */}
        <Card className="border-border/60 bg-card shadow-none lg:col-span-3">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold">
              Kosakata perlu perhatian
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Kata yang masih sering keliru saat sesi flashcard atau kuis
            </p>
          </CardHeader>
          <CardContent className="pt-1">
            {data.difficultWords.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.difficultWords.map((item, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/20 px-4 py-3 transition-colors hover:bg-muted/40"
                  >
                    <div className="min-w-0 flex-1">
                      <span
                        lang="zh-Hans"
                        className="block text-xl font-normal leading-snug text-foreground"
                      >
                        {item.word}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {item.pinyin} · {item.meaning}
                      </span>
                    </div>
                    <div className="flex shrink-0 flex-col items-end">
                      <span className="text-sm font-semibold tabular-nums text-destructive">
                        {item.accuracy}%
                      </span>
                      <span className="text-[11px] text-muted-foreground">Akurasi</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-4 text-center text-sm text-muted-foreground">
                Belum ada kata yang perlu perhatian khusus
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Footer note */}
      <p className="text-center text-xs text-muted-foreground/60">
        Data statistik diperbarui otomatis setiap kamu menyelesaikan sesi belajar
      </p>
    </div>
  )
}
