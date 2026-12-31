"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Modul - Learning Module List */

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import { PageLoader } from "@/components/page-loader"
import Link from "next/link"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { BookOpen, Video, Search, PlayCircle, Lock, CheckCircle2, Map, ChevronUp } from "lucide-react"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { GuestLimitBanner, GuestLoginPrompt } from "@/components/guest-login-prompt"
import { useGuest } from "@/contexts/guest-context"

import { fetchModulOverview, type ModulOverview, type ModulModuleSummary } from "@/lib/modul"

type FilterKey = "active" | "all" | "completed" | "not_started"

export default function ModulPage() {
  const developerMode = useDeveloperMode()
  const { isGuest } = useGuest()
  const [guestPromptOpen, setGuestPromptOpen] = React.useState(false)
  const [search, setSearch] = React.useState("")
  const [filter, setFilter] = React.useState<FilterKey>("active")
  const [selectedHsk, setSelectedHsk] = React.useState("all")
  const [showMobileRoadmap, setShowMobileRoadmap] = React.useState(false)

  const { data: rawOverview, isLoading: loading, error: queryError } = useQuery({
    queryKey: ["modul-overview"],
    queryFn: () => fetchModulOverview(),
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
  })
  const error = queryError ? (queryError instanceof Error ? queryError.message : String(queryError)) : null

  const overview = React.useMemo<ModulOverview | null>(() => {
    if (!rawOverview) return null
    if (!developerMode.enabled) return rawOverview
    const modules = rawOverview.modules.map((module) =>
      module.status === "locked" ? { ...module, status: "active" as const } : module,
    )
    return { ...rawOverview, modules, nextStep: modules.find((module) => module.status !== "completed") ?? null }
  }, [rawOverview, developerMode.enabled])

  if (loading) return <PageLoader />

  if (error) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center gap-2 p-8 text-center">
        <p className="text-sm text-red-400">Gagal memuat modul: {error}</p>
      </div>
    )
  }

  if (!overview || overview.modules.length === 0) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <BookOpen className="h-10 w-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Belum ada modul yang tersedia.</p>
      </div>
    )
  }

  const { levels, modules, nextStep } = overview

  const activeLevelCode = nextStep?.level.code ?? levels[0]?.code ?? ""
  const activeLevelIndex = modules.filter((m) => m.level.code === activeLevelCode && m.status === "completed").length

  const searchLower = search.trim().toLowerCase()
  const bySearch = (m: ModulModuleSummary) =>
    searchLower.length === 0 ||
    m.title.toLowerCase().includes(searchLower) ||
    (m.description ?? "").toLowerCase().includes(searchLower)

  const byFilter = (m: ModulModuleSummary) => {
    if (filter === "active") return m.status === "active"
    if (filter === "completed") return m.status === "completed"
    if (filter === "not_started") return m.status === "locked"
    return true
  }

  const hskModules = selectedHsk === "all"
    ? modules
    : modules.filter((m) => m.level.code === selectedHsk)
  const filteredModules = hskModules.filter((m) => bySearch(m) && byFilter(m))

  const countActive = hskModules.filter((m) => m.status === "active").length
  const countCompleted = hskModules.filter((m) => m.status === "completed").length
  const countNotStarted = hskModules.filter((m) => m.status === "locked").length

  // Kelompokkan modul yang lolos filter per level, urut sesuai urutan level.
  const groupedByLevel = levels
    .map((lvl) => ({
      level: lvl,
      modules: filteredModules.filter((m) => m.level.code === lvl.code),
    }))
    .filter((g) => g.modules.length > 0)

  return (
    <div className="flex flex-col p-6 gap-8 text-foreground">
      {isGuest && !developerMode.enabled && (
        <GuestLimitBanner message="Mode tamu: 3 modul pertama HSK 1 terbuka. Masuk gratis untuk membuka semua modul." />
      )}

      {/* Banner Langkah Berikutnya */}
      {nextStep ? (
        <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 flex flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <span className="text-muted-foreground text-sm font-medium hidden sm:inline shrink-0">Langkah berikutnya:</span>
            <span className="font-bold truncate">{nextStep.title}</span>
          </div>
          <Link href={`/dashboard/modul/${nextStep.slug}`} className="shrink-0">
            <Button variant="outline" className="bg-background rounded-full group h-9 sm:h-10 px-4 sm:px-6">
              <span className="hidden sm:inline">Ke sesi</span>
              <span className="sm:hidden">Mulai</span>
            </Button>
          </Link>
        </div>
      ) : (
        <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-primary" />
          <span className="font-medium">Semua modul yang tersedia sudah kamu selesaikan. Mantap!</span>
        </div>
      )}

      {/* Tabs Modul / Video */}
      <div className="flex items-center gap-2">
        <Button variant="default" className="rounded-full">
          <BookOpen className="w-4 h-4 mr-2" /> Modul
        </Button>
        <Button variant="ghost" className="rounded-full bg-muted/50 text-muted-foreground hover:bg-muted" disabled>
          <Video className="w-4 h-4 mr-2" /> Video
        </Button>
      </div>

      {/* Main Layout Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">

        {/* Roadmap ringkas di mobile, detail dibuka ke bawah */}
        <div className="relative md:hidden">
          <button
            type="button"
            aria-expanded={showMobileRoadmap}
            onClick={() => setShowMobileRoadmap((open) => !open)}
            className="flex w-full items-center justify-between rounded-xl border border-border bg-card px-4 py-3 text-left shadow-sm"
          >
            <span className="flex min-w-0 items-center gap-3">
              <Map className="h-5 w-5 shrink-0 text-primary" />
              <span className="min-w-0">
                <span className="block text-xs font-semibold tracking-wide text-muted-foreground">ROADMAP</span>
                <span className="block truncate text-sm font-semibold">
                  {activeLevelCode
                    ? `${levels.find((level) => level.code === activeLevelCode)?.label.split(" - ")[0]} · modul ${activeLevelIndex + 1}`
                    : "Belum ada progres"}
                </span>
              </span>
            </span>
            <ChevronUp className={`h-4 w-4 shrink-0 rotate-180 text-muted-foreground transition-transform ${showMobileRoadmap ? "rotate-0" : ""}`} />
          </button>

          {showMobileRoadmap && (
            <div className="absolute left-0 top-full z-40 mt-2 max-h-[60dvh] w-full overflow-y-auto rounded-xl border border-border bg-card p-4 shadow-xl">
              <div className="mb-5">
                <p className="text-xs font-bold tracking-widest text-muted-foreground">ROADMAP</p>
                <p className="mt-2 text-sm font-bold">
                  {activeLevelCode
                    ? `Kamu di ${levels.find((level) => level.code === activeLevelCode)?.label.split(" - ")[0]} · modul ${activeLevelIndex + 1} dari ${levels.find((level) => level.code === activeLevelCode)?.totalModules ?? 0}`
                    : "Belum ada progres"}
                </p>
              </div>
              <div className="relative ml-4 space-y-6 border-l-2 border-muted pb-2">
                {levels.map((level) => {
                  const isActiveLevel = level.code === activeLevelCode
                  return (
                    <div key={level.id} className="relative pl-6">
                      <div className={`absolute -left-[17px] top-0 flex h-8 w-8 items-center justify-center rounded-full border-4 text-[10px] font-bold ${isActiveLevel ? "border-background bg-primary text-primary-foreground shadow-[0_0_0_2px_hsl(var(--primary))]" : "border-background bg-muted text-muted-foreground"}`}>
                        {level.code.replace("hsk", "").toUpperCase()}
                      </div>
                      <div>
                        <p className={`text-sm font-bold ${isActiveLevel ? "text-foreground" : "text-muted-foreground"}`}>{level.label}</p>
                        {level.description && <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{level.description}</p>}
                        <p className="mt-2 text-xs text-muted-foreground">{level.completedModules}/{level.totalModules} modul · Bahasa Mandarin</p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Roadmap */}
        <div className="hidden md:col-span-4 lg:col-span-3 border rounded-xl p-4 md:sticky md:top-4 bg-card md:block">
          <div className="text-xs font-bold tracking-widest text-muted-foreground mb-4">ROADMAP</div>
          <div className="mb-6">
            <h3 className="font-bold text-sm">
              {activeLevelCode
                ? `Kamu di ${levels.find((l) => l.code === activeLevelCode)?.label.split(" - ")[0]} · modul ${activeLevelIndex + 1} dari ${levels.find((l) => l.code === activeLevelCode)?.totalModules ?? 0
                }`
                : "Belum ada progres"}
            </h3>
          </div>

          <div className="relative border-l-2 border-muted ml-4 space-y-8 pb-8">
            {levels.map((lvl) => {
              const isActiveLevel = lvl.code === activeLevelCode
              return (
                <div key={lvl.id} className="relative pl-6">
                  <div
                    className={`absolute -left-[17px] top-0 h-8 w-8 rounded-full border-4 flex items-center justify-center text-[10px] font-bold ${isActiveLevel
                      ? "bg-primary text-primary-foreground border-background shadow-[0_0_0_2px_hsl(var(--primary))]"
                      : "bg-muted text-muted-foreground border-background"
                      }`}
                  >
                    {lvl.code.replace("hsk", "").toUpperCase()}
                  </div>

                  <div>
                    <h4 className={`font-bold text-sm ${isActiveLevel ? "text-foreground" : "text-muted-foreground"}`}>
                      {lvl.label}
                    </h4>
                    {lvl.description && (
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{lvl.description}</p>
                    )}
                    <p className="text-xs text-muted-foreground mt-2">
                      {lvl.completedModules}/{lvl.totalModules} modul · Bahasa Mandarin
                    </p>
                  </div>
                </div>
              )
            })}

            <div className="absolute bottom-0 left-[-2px] bg-gradient-to-t from-card to-transparent h-12 w-8"></div>
          </div>
        </div>

        {/* Konten Utama Kanan */}
        <div className="md:col-span-8 lg:col-span-9 flex flex-col gap-6">

          {/* Search & Filter */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari modul berdasarkan nama atau deskripsi..."
              className="pl-10 rounded-full bg-background border-muted"
            />
          </div>

          {/* Filter status dan level: dropdown berdampingan pada mobile */}
          <div className="grid grid-cols-2 gap-2 md:hidden">
            <Select value={filter} onValueChange={(value) => setFilter(value as FilterKey)}>
              <SelectTrigger aria-label="Filter status modul" className="min-w-0 w-full rounded-full bg-background px-3 text-xs sm:text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem data-bottom-accent="off" value="active">Langkah berikutnya / aktif · {countActive}</SelectItem>
                <SelectItem data-bottom-accent="off" value="all">Semua modul · {hskModules.length}</SelectItem>
                <SelectItem data-bottom-accent="off" value="completed">Selesai · {countCompleted}</SelectItem>
                <SelectItem data-bottom-accent="off" value="not_started">Belum mulai · {countNotStarted}</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={selectedHsk}
              onValueChange={(value) => { setSelectedHsk(value); setFilter("all") }}
            >
              <SelectTrigger aria-label="Filter level HSK" className="min-w-0 w-full rounded-full bg-background px-3 text-xs sm:text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem data-bottom-accent="off" value="all">Semua HSK</SelectItem>
                {levels.map((level) => (
                  <SelectItem data-bottom-accent="off" key={level.id} value={level.code}>
                    {level.code.replace("hsk", "HSK ").toUpperCase()}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="hidden flex-wrap gap-2 md:flex" aria-label="Filter level HSK">
            <button
              type="button"
              aria-pressed={selectedHsk === "all"}
              onClick={() => { setSelectedHsk("all"); setFilter("all") }}
              className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${selectedHsk === "all" ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"}`}
            >Semua HSK</button>
            {levels.map((level) => (
              <button
                key={level.id}
                type="button"
                aria-pressed={selectedHsk === level.code}
                onClick={() => { setSelectedHsk(level.code); setFilter("all") }}
                className={`rounded-full border px-4 py-1.5 text-sm transition-colors ${selectedHsk === level.code ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background hover:bg-muted"}`}
              >{level.code.replace("hsk", "HSK ").toUpperCase()}</button>
            ))}
          </div>

          <div className="hidden flex-wrap gap-2 md:flex">
            <Badge
              variant={filter === "active" ? "default" : "outline"}
              onClick={() => setFilter("active")}
              className="rounded-full px-4 py-1.5 cursor-pointer font-normal"
            >
              Langkah berikutnya / aktif · {countActive}
            </Badge>
            <Badge
              variant={filter === "all" ? "default" : "outline"}
              onClick={() => setFilter("all")}
              className="rounded-full px-4 py-1.5 cursor-pointer hover:bg-muted font-normal"
            >
              Semua modul · {hskModules.length}
            </Badge>
            <Badge
              variant={filter === "completed" ? "default" : "outline"}
              onClick={() => setFilter("completed")}
              className="rounded-full px-4 py-1.5 cursor-pointer hover:bg-muted font-normal"
            >
              Selesai · {countCompleted}
            </Badge>
            <Badge
              variant={filter === "not_started" ? "default" : "outline"}
              onClick={() => setFilter("not_started")}
              className="rounded-full px-4 py-1.5 cursor-pointer hover:bg-muted font-normal"
            >
              Belum mulai · {countNotStarted}
            </Badge>
          </div>

          {groupedByLevel.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-12">
              Tidak ada modul yang cocok dengan pencarian/filter ini.
            </p>
          )}

          {groupedByLevel.map(({ level, modules: levelModules }) => (
            <div key={level.id} className="flex flex-col gap-4">
              {/* Section Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-4 gap-4 mt-2">
                <div className="flex items-center gap-3">
                  <span className="bg-foreground text-background text-xs font-bold px-2 py-1 rounded">
                    {level.code.replace("hsk", "HSK ").toUpperCase()}
                  </span>
                  <h2 className="text-xl font-bold">{level.label.split(" - ")[1] ?? level.label}</h2>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  {level.code === activeLevelCode && (
                    <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/20">
                      Levelmu
                    </Badge>
                  )}
                  <span className="text-muted-foreground text-xs">
                    {level.completedModules}/{level.totalModules} modul · Bahasa Mandarin dasar
                  </span>
                </div>
              </div>

              {/* Grid Modul */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {levelModules.map((mod) => (
                  <ModuleCard
                    key={mod.id}
                    module={mod}
                    isGuest={isGuest}
                    onGuestLockClick={() => setGuestPromptOpen(true)}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {guestPromptOpen && (
        <GuestLoginPrompt
          mode="locked"
          description="Tanpa akun, kamu bisa mencoba 3 modul pertama HSK 1. Masuk gratis untuk membuka seluruh modul dan menyimpan progresmu."
          onBack={() => setGuestPromptOpen(false)}
        />
      )}
    </div>
  )
}

function ModuleCard({
  module: mod,
  isGuest,
  onGuestLockClick,
}: {
  module: ModulModuleSummary
  isGuest: boolean
  onGuestLockClick: () => void
}) {
  const developerMode = useDeveloperMode()
  const statusIcon =
    mod.status === "completed" ? (
      <CheckCircle2 className="w-6 h-6 text-primary" />
    ) : mod.status === "active" ? (
      <PlayCircle className="w-6 h-6 text-primary fill-primary/10" />
    ) : (
      <Lock className="w-6 h-6 text-muted-foreground" />
    )

  const cardBody = (
    <CardContent className="p-5 flex flex-col h-full">
      <div className="flex justify-between items-start mb-4">
        <Badge variant="secondary" className="bg-primary/10 text-primary rounded-full tabular-nums hover:bg-primary/10 hover:text-primary">
          {mod.level.code.replace("hsk", "").toUpperCase()}/{mod.orderIndex}
        </Badge>
        {mod.status === "active" && mod.progressPercent > 0 ? (
          <Badge variant="secondary" className="rounded-full bg-primary/10 text-primary hover:bg-primary/10">
            {Math.round(mod.progressPercent)}%
          </Badge>
        ) : statusIcon}
      </div>

      <h3 className="font-bold text-lg mb-2 group-hover:text-primary transition-colors">{mod.title}</h3>

      <div className="flex flex-wrap gap-2 mb-4">
        <Badge variant="secondary" className="bg-primary/10 text-primary hover:bg-primary/20">
          {mod.level.label.split(" - ")[0]}
        </Badge>
        {mod.tags.map((t) => (
          <Badge key={t} variant="secondary" className="bg-muted text-muted-foreground hover:bg-muted/80">
            {t}
          </Badge>
        ))}
      </div>

      <p className="text-sm text-muted-foreground leading-relaxed">{mod.description}</p>
    </CardContent>
  )

  if (mod.status === "locked" && !developerMode.enabled) {
    if (isGuest) {
      return (
        <Card
          role="button"
          tabIndex={0}
          onClick={onGuestLockClick}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault()
              onGuestLockClick()
            }
          }}
          className="relative overflow-hidden opacity-60 cursor-pointer hover:opacity-80 hover:border-primary/40 transition-all shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {cardBody}
        </Card>
      )
    }
    return (
      <Card className="relative overflow-hidden opacity-60 cursor-not-allowed shadow-sm">
        {cardBody}
      </Card>
    )
  }

  return (
    <Card className="relative overflow-hidden group hover:border-primary/50 transition-colors shadow-sm">
      <Link href={`/dashboard/modul/${mod.slug}`} className="block h-full">
        {cardBody}
      </Link>
    </Card>
  )
}
