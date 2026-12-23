"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Cerita - Story Reading List */

import * as React from "react"
import { PageLoader } from "@/components/page-loader"
import Link from "next/link"
import { BookMarked, Lock } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { buttonVariants } from "@/components/ui/button"
import { useSupabase } from "@/hooks/use-supabase"
import { HskLevelFilter } from "@/components/hsk-level-filter"
import { getCeritaProgress } from "@/lib/cerita-progress"
import { getUserScoresByType } from "@/lib/user-scores"
import { getListeningUnlockStatuses } from "@/lib/listening-unlocks"
import { useDeveloperMode } from "@/components/developer-mode-provider"

type CeritaSet = {
  id: number
  key: string
  title: string
  title_zh: string | null
  description: string | null
  badge: string | null
  hsk_level: number
  sort_order: number | null
  total_chars: number | null
  unlock_after_deck: number
  is_unlocked: boolean
  locked_by_previous_session: boolean
  previous_session_title: string | null
}

export default function CeritaListPage() {
  const supa = useSupabase()
  const developerMode = useDeveloperMode()
  const [sets, setSets] = React.useState<CeritaSet[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [selectedLevel, setSelectedLevel] = React.useState(1)
  const [progress, setProgress] = React.useState<Record<string, number>>({})
  const [completedStoryKeys, setCompletedStoryKeys] = React.useState<Set<string>>(new Set())

  React.useEffect(() => {
    setProgress(getCeritaProgress())
    Promise.all([getUserScoresByType("cerita"), getUserScoresByType("cerita_quiz")]).then(([readingScores, quizScores]) => {
      const completed = new Set(
        Object.entries(readingScores)
          .filter(([, score]) => score >= 95)
          .map(([key]) => key),
      )
      Object.entries(quizScores)
        .filter(([, score]) => score > 0)
        .forEach(([key]) => completed.add(key))
      setCompletedStoryKeys(completed)
    })
  }, [])

  React.useEffect(() => {
    let active = true
    const loadSets = async () => {
      const [{ data: { user } }, setsResult] = await Promise.all([
        supa.auth.getUser(),
        supa
          .from("cerita_sets")
          .select("id, key, title, title_zh, description, badge, hsk_level, total_chars, sort_order")
          .eq("is_published", true)
          .order("hsk_level", { ascending: true })
          .order("sort_order", { ascending: true })
          .order("title", { ascending: true }),
      ])

      if (!active) return
      if (!user || setsResult.error) {
        setError(setsResult.error?.message ?? "Silakan masuk untuk membuka cerita.")
        setLoading(false)
        return
      }

      const rows = setsResult.data ?? []
      const localProgress = getCeritaProgress()
      const unlockResult = await getListeningUnlockStatuses(supa, user.id, rows.map(set => ({
        id: String(set.id),
        title: set.title,
        hsk_level: set.hsk_level,
        sort_order: set.sort_order ?? 0,
        session_key: set.key,
      })), "reading", rows.filter(set => (localProgress[set.key] ?? 0) >= 95).map(set => set.key), developerMode.enabled)
      if (!active) return
      if (!unlockResult.data) {
        setError(unlockResult.error ?? "Progres deck atau sesi sebelumnya belum dapat dibaca.")
        setLoading(false)
        return
      }

      setSets(rows.map(set => {
        const unlock = unlockResult.data?.get(String(set.id))
        return {
          ...set,
          unlock_after_deck: unlock?.unlock_after_deck ?? 5,
          is_unlocked: unlock?.is_unlocked ?? false,
          locked_by_previous_session: unlock?.locked_by_previous_session ?? false,
          previous_session_title: unlock?.previous_session_title ?? null,
        }
      }))
      setLoading(false)
    }

    void loadSets().catch(() => {
      if (!active) return
      setError("Daftar cerita belum dapat dimuat.")
      setLoading(false)
    })
    return () => { active = false }
  }, [supa, developerMode.enabled])

  const levels = React.useMemo(() => [...new Set(sets.map((set) => set.hsk_level))].sort((a, b) => a - b), [sets])
  const effectiveLevel = levels.includes(selectedLevel) ? selectedLevel : levels.includes(1) ? 1 : levels[0]
  const visible = React.useMemo(() => sets.filter((set) => set.hsk_level === effectiveLevel), [sets, effectiveLevel])
  const totalBacaCount = visible.length

  if (loading) return <PageLoader />

  if (error) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center gap-2 px-[10%] py-8 text-center">
        <p className="text-sm text-red-400">Gagal memuat cerita: {error}</p>
      </div>
    )
  }

  if (sets.length === 0) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center gap-4 px-[10%] py-8 text-center">
        <BookMarked className="h-10 w-10 text-muted-foreground" />
        <p className="text-sm text-muted-foreground">Belum ada cerita yang tersedia.</p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 px-[10%] py-4 sm:py-6">
      <div className="flex flex-col gap-1 mb-4">
        <div className="flex items-center gap-2">
          <BookMarked className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight">Membaca</h1>
        </div>
        <p className="text-sm text-muted-foreground">Baca cerita pendek untuk melatih pemahaman bacaan.</p>
      </div>

      <section className="flex flex-col gap-5">
        <HskLevelFilter
          levels={levels}
          selectedLevel={effectiveLevel}
          onChange={setSelectedLevel}
          label={`HSK ${effectiveLevel} - ${totalBacaCount} Baca`}
        />

        {visible.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">Belum ada cerita untuk HSK {effectiveLevel}.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {visible.map((set) => {
              const pct = progress[set.key]
              const isDone = (pct !== undefined && pct >= 95) || completedStoryKeys.has(set.key)
              const inProgress = !isDone && pct !== undefined && pct > 0 && pct < 95
              const isLocked = !set.is_unlocked && !developerMode.enabled
              const lockReason = set.locked_by_previous_session
                ? `Selesaikan cerita sebelumnya${set.previous_session_title ? ` (${set.previous_session_title})` : ""} terlebih dahulu.`
                : `Selesaikan quiz Flashcard Deck ${set.unlock_after_deck} untuk membuka cerita ini.`
              const chars = set.total_chars ? `${set.total_chars} karakter` : "—"

              const card = (
                  <Card className={`flex h-full flex-col border-border/50 bg-card/50 backdrop-blur-sm transition-all ${isLocked ? "opacity-60" : "hover:border-primary/40 hover:shadow-md hover:shadow-primary/5"}`}>
                    <CardContent className="flex flex-1 flex-col p-4">
                      <div className="flex items-center justify-between gap-3">
                        <Badge variant="outline" className="border-primary/30 bg-primary/10 text-[10px] text-primary">
                          {set.badge || `HSK ${set.hsk_level}`}
                        </Badge>
                        {isLocked ? (
                          <Badge variant="secondary" className="gap-1 bg-muted text-[10px] text-muted-foreground"><Lock className="size-3" /> Kunci</Badge>
                        ) : isDone ? (
                          <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400">
                            Selesai
                          </Badge>
                        ) : inProgress ? (
                          <Badge variant="secondary" className="bg-amber-500/10 text-[10px] text-amber-600 dark:text-amber-400">
                            {pct}%
                          </Badge>
                        ) : (
                          <Badge variant="secondary" className="bg-muted text-[10px] text-muted-foreground">
                            Belum
                          </Badge>
                        )}
                      </div>
                      <h3 className="mb-1 mt-3 text-sm font-bold leading-tight transition-colors group-hover:text-primary">{set.title}</h3>
                      {set.title_zh && <p className="mb-1 font-hanzi text-sm text-muted-foreground/80">{set.title_zh}</p>}
                      <p className="mt-2 min-h-10 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{set.description ?? ""}</p>
                      <p className="mb-4 mt-3 text-xs text-primary/80">{chars}</p>
                      <span data-slot="button" data-bottom-accent={isLocked ? "off" : "on"} className={buttonVariants({ className: `mt-auto w-full whitespace-nowrap px-1.5 text-xs ${isLocked ? "bg-muted text-muted-foreground shadow-[0_4px_0_color-mix(in_oklch,var(--muted-foreground)_35%,var(--background))]" : ""}` })}>
                        {isLocked ? "Terkunci" : "Baca"}
                      </span>
                    </CardContent>
                  </Card>
              )

              return isLocked ? (
                <div key={set.key} aria-disabled="true" title={lockReason} className="block cursor-not-allowed">{card}</div>
              ) : (
                <Link key={set.key} href={`/dashboard/cerita/${set.key}`} className="group block">{card}</Link>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}
