"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Dashboard - Scores, Stats, Progress, Activity List */

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import Link from "next/link"
import Image from "next/image"
import { PageLoader } from "@/components/page-loader"
import {
  RotateCcw,
  BookA,
  CheckCircle2,
  Search,
  Flame,
  ClipboardList,
  PenLine,
  SquareStack,
  Shapes,
  Zap,
  Sun,
  Moon,
  Sunrise,
  Sunset,
  ChevronDown,
  ChevronRight,
  ArrowRight,
  ArrowUpRight,
  Megaphone,
  Network,
  Type,
  Map as MapIcon,
  type LucideIcon,
} from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { SnapCarousel } from "@/components/ui/snap-carousel"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { fetchDashboardStats, type DashboardStats } from "@/lib/dashboard-stats"
import { fetchModulOverview } from "@/lib/modul"
import { useSupabase } from "@/hooks/use-supabase"
import { useRouter } from "next/navigation"
import { getHanziReadProgressBySet, PROGRESS_CHANGED_EVENT } from "@/lib/user-scores"
import { fetchLearningPath, type PathStep } from "@/lib/path"
import { getListeningUnlockStatuses } from "@/lib/listening-unlocks"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { useGuest } from "@/contexts/guest-context"
import {
  getSrsStatsDirtyVersion,
  readSrsStatsCache,
  SRS_STATS_CHANGED_EVENT,
  writeSrsStatsCache,
} from "@/lib/srs-stats-cache"

type LevelBreakdown = {
  mudah: number
  ingat: number
  sulit: number
  lupa: number
  notStarted: number
  totalCards: number
  due: number
}

type SrsStats = {
  total: number
  mature: number
  due: number
  hafalToday: number
  lupaToday: number
  pctToday: number
  totalToday: number
  // breakdown by quality (all levels)
  mudah: number
  ingat: number
  sulit: number
  lupa: number
  notStarted: number
  totalCards: number
  // per-HSK breakdown
  hskLevels: number[]
  byLevel: Record<number, LevelBreakdown>
}

type ActiveDeckHero = {
  id: number
  title: string
  hsk_level: number
  currentStep: number
  totalSteps: number
  stepName: string
  remainingMinutes: number
  percent: number
  watermarkList: string[]
  actionUrl: string
  isCompletedToday: boolean
}

type CurrentListeningSet = { id: string; title: string; isResuming: boolean }
type NextContentSnapshot = {
  nextDeck: { id: number; title: string; hsk_level: number } | null
  activeDeckHero: ActiveDeckHero | null
  nextModule: { slug: string; title: string } | null
  nextEstafet: { key: string; title: string } | null
  nextListeningSet: CurrentListeningSet | null
  deckQuotaMet: boolean
  runningDeckHsk: number | null
}
type ListeningDashboardSet = {
  id: string
  title: string
  hsk_level: number | null
  sort_order: number
  question_count: number
  is_unlocked: boolean
}

function getSavedListeningProgress(setId: string): { started: boolean; finished: boolean } {
  if (typeof window === "undefined") return { started: false, finished: false }
  try {
    const raw = window.localStorage.getItem(`listening_practice:${setId}`)
    if (!raw) return { started: false, finished: false }
    const value = JSON.parse(raw) as { version?: unknown; finished?: unknown }
    if (value.version !== 1) return { started: false, finished: false }
    return { started: true, finished: value.finished === true }
  } catch {
    return { started: false, finished: false }
  }
}

function DashboardImageCard({
  href,
  image,
  category,
  title,
  description,
  icon: Icon,
  tone,
  compact = false,
  unavailableText,
}: {
  href?: string
  image: string
  category: "Modul" | "Flashcard" | "Review" | "Estafet"
  title: string
  description: string
  icon: LucideIcon
  tone: "primary" | "amber" | "blue" | "violet"
  compact?: boolean
  unavailableText?: string
}) {
  const toneClass = {
    primary: "bg-primary/15 text-primary",
    amber: "bg-amber-500/15 text-amber-500",
    blue: "bg-blue-500/15 text-blue-500",
    violet: "bg-violet-500/15 text-violet-500",
  }[tone]

  const imageProps = {
    src: image,
    alt: "",
    width: 800,
    height: 500,
    sizes: "(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 30vw",
    loading: image === "/image-c.jpg" ? "eager" as const : "lazy" as const,
  }
  const mobileActionText = href ? "Buka →" : unavailableText ?? "Belum tersedia"
  const desktopActionText = href ? "Buka" : unavailableText ?? "Belum tersedia"
  const unavailableClass = href ? "" : "cursor-not-allowed opacity-65"

  const content = compact ? (
    <div data-bottom-accent="off" aria-disabled={!href || undefined} className={`group relative h-[124px] min-w-0 overflow-hidden rounded-2xl border border-border/60 bg-card transition-colors lg:h-full ${unavailableClass} ${href ? "hover:border-primary/40" : ""}`}>
      <span className="absolute left-2.5 top-2.5 z-20 rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[10px] font-semibold leading-none text-white shadow-sm backdrop-blur-sm">
        {category}
      </span>
      <div className="absolute inset-0 lg:hidden">
        <Image {...imageProps} className="absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 group-hover:scale-[1.03]" />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950/80 via-slate-950/50 to-slate-950/15" />
      </div>
      <div className="relative z-10 flex h-full flex-col justify-between p-3 lg:hidden">
        <div className="min-w-0 pt-5">
          <h3 className="line-clamp-2 text-sm font-semibold leading-tight text-white">{title}</h3>
        </div>
        <span data-bottom-accent="off" className={`inline-flex w-fit text-xs font-semibold ${href ? "text-primary" : "text-muted-foreground"}`}>
          {mobileActionText}
        </span>
      </div>
      <div className="hidden h-full flex-col overflow-hidden lg:flex">
        <div className="relative overflow-hidden">
          <Image
            {...imageProps}
            className="aspect-[1.7/1] w-full shrink-0 object-cover transition-transform duration-500 group-hover:scale-[1.03]"
          />
        </div>
        <div className="flex min-h-0 flex-1 flex-col p-3 lg:min-h-36 lg:p-3">
          <div className="flex min-w-0 items-start gap-2">
            <h3 className="line-clamp-2 min-h-[2.45rem] min-w-0 text-sm font-bold leading-snug text-foreground">{title}</h3>
          </div>
          <p className="mt-1.5 mb-3 line-clamp-2 min-h-[1.9rem] text-[11px] leading-snug text-muted-foreground">{description}</p>
          <span data-bottom-accent={href ? "on" : "off"} className={`mt-auto flex w-full items-center justify-center whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-semibold ${href ? "bg-primary text-primary-foreground transition-colors group-hover:bg-primary/90" : "bg-muted text-muted-foreground"}`}>
            {desktopActionText}
          </span>
        </div>
      </div>
    </div>
  ) : (
    <div data-bottom-accent="off" aria-disabled={!href || undefined} className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border/60 bg-card transition-all ${unavailableClass} ${href ? "hover:border-primary/40 hover:shadow-md" : ""}`}>
      <span className="absolute left-2.5 top-2.5 z-20 rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[10px] font-semibold leading-none text-white shadow-sm backdrop-blur-sm">
        {category}
      </span>
      <div className="relative overflow-hidden">
        <Image {...imageProps} className="aspect-[1.55/1] w-full shrink-0 object-cover transition-transform duration-500 group-hover:scale-[1.03]" />
      </div>
      <div className="flex min-h-44 flex-1 flex-col p-4">
        <div className="flex min-w-0 items-start gap-2.5">
          <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${toneClass}`}>
            <Icon className="h-4 w-4" />
          </div>
          <h3 className="line-clamp-2 min-h-[2.75rem] min-w-0 text-sm font-bold leading-snug text-foreground sm:text-base">{title}</h3>
        </div>
        <p className="mt-2 line-clamp-2 min-h-10 text-xs leading-relaxed text-muted-foreground">{description}</p>
        <span data-bottom-accent={href ? "on" : "off"} className={`mt-auto flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold ${href ? "bg-primary text-primary-foreground transition-colors group-hover:bg-primary/90" : "bg-muted text-muted-foreground"}`}>
          {desktopActionText}
        </span>
      </div>
    </div>
  )

  return href ? <Link href={href} className="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-xl">{content}</Link> : content
}

export default function DashboardPage() {
  const supa = useSupabase()
  const developerMode = useDeveloperMode()
  const { isGuest, promptLogin } = useGuest()
  const queryClient = useQueryClient()
  const nextContentQueryKey = React.useMemo(
    () => ["dashboard-next-content", developerMode.enabled] as const,
    [developerMode.enabled],
  )
  const initialNextContent = queryClient.getQueryData<NextContentSnapshot>(nextContentQueryKey)
  const nextContentFetchedRef = React.useRef(false)
  const router = useRouter()
  const navigateFromDashboard = (path: string) => {
    router.push(path)
  }

  const [loading, setLoading] = React.useState(() => !queryClient.getQueryData(["dashboard-stats"]))
  const [srsStats, setSrsStats] = React.useState<SrsStats | null>(null)
  const srsStatsLoadIdRef = React.useRef(0)
  const [nextDeck, setNextDeck] = React.useState<{ id: number; title: string; hsk_level: number } | null>(() => initialNextContent?.nextDeck ?? null)
  const [activeDeckHero, setActiveDeckHero] = React.useState<ActiveDeckHero | null>(() => initialNextContent?.activeDeckHero ?? null)
  const [nextContentLoading, setNextContentLoading] = React.useState(() => !initialNextContent)
  const [nextContentError, setNextContentError] = React.useState(false)
  const [nextModule, setNextModule] = React.useState<{ slug: string; title: string } | null>(() => initialNextContent?.nextModule ?? null)
  const [nextEstafet, setNextEstafet] = React.useState<{ key: string; title: string } | null>(() => initialNextContent?.nextEstafet ?? null)
  const [nextListeningSet, setNextListeningSet] = React.useState<CurrentListeningSet | null>(() => initialNextContent?.nextListeningSet ?? null)
  const desktopSessionsRef = React.useRef<HTMLDivElement | null>(null)
  const dragStateRef = React.useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    lastX: 0,
    velocity: 0,
    moved: false,
    rafId: 0,
  })
  const [lastOpenedEstafet, setLastOpenedEstafet] = React.useState<{ key: string; title: string } | null>(null)
  const [deckQuotaMet, setDeckQuotaMet] = React.useState(() => initialNextContent?.deckQuotaMet ?? false)
  const [runningDeckHsk, setRunningDeckHsk] = React.useState<number | null>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("mandarin_running_hsk")
      if (saved) return Number(saved)
    }
    return null
  })
  const [hskFilterLevel, setHskFilterLevel] = React.useState<number | null>(null)

  React.useEffect(() => {
    const key = window.localStorage.getItem("last_opened_hanzi_set")
    if (!key) return
    void supa.from("hanzi_sets").select("key, title").eq("key", key).maybeSingle().then(({ data }) => {
      if (data) setLastOpenedEstafet(data)
    })
  }, [supa])

  const loadSrsStats = React.useCallback(async (forceRefresh = false) => {
    if (isGuest) return // Skip for guest users
    const loadId = ++srsStatsLoadIdRef.current
    try {
      const { data: { session } } = await supa.auth.getSession()
      const user = session?.user
      if (!user) return

      const cached = readSrsStatsCache<SrsStats>(user.id)
      const dirtyVersion = getSrsStatsDirtyVersion(user.id)
      if (cached) setSrsStats(cached.value)
      const cacheIsFresh = cached
        && cached.dirtyVersion === dirtyVersion
        && Date.now() - cached.updatedAt < 3 * 60 * 1000
      if (cacheIsFresh && !forceRefresh) return

      const now = new Date()
      const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`

      // Fetch sets (for hsk_level and card counts)
      const [setsResult, progressResult] = await Promise.all([
        supa
          .from("flashcard_sets")
          .select("id, hsk_level, flashcard_cards(count)")
          .eq("is_default", true),
        supa
          .from("user_card_progress")
          .select("card_id, srs_level, next_review, last_reviewed, last_quality")
          .eq("user_id", user.id),
      ])
      if (setsResult.error) throw setsResult.error
      if (progressResult.error) throw progressResult.error
      const sets = setsResult.data
      const progress = progressResult.data

      // Total cards per level & setLevelMap
      const setLevelMap = new Map<number, number>()
      const totalByLevel = new Map<number, number>()
      let grandTotalCards = 0
      if (sets) {
        sets.forEach((s: any) => {
          setLevelMap.set(s.id, s.hsk_level)
          const lvl = s.hsk_level || 1
          const cnt = s.flashcard_cards?.[0]?.count ?? 0
          totalByLevel.set(lvl, (totalByLevel.get(lvl) || 0) + cnt)
          grandTotalCards += cnt
        })
      }

      const progressByCard = new Map()
      progress.forEach((row) => {
        if (!row.card_id) return
        const prev = progressByCard.get(row.card_id)
        const prevKey = `${prev?.last_reviewed || ""}|${prev?.next_review || ""}`
        const rowKey = `${row.last_reviewed || ""}|${row.next_review || ""}`
        if (!prev || rowKey >= prevKey) progressByCard.set(row.card_id, row)
      })

      const reviewed = [...progressByCard.values()]
      const total = reviewed.length

      // Map only reviewed cards to their level
      const cardLevelMap = new Map<string, number>()
      const reviewedCardIds = reviewed.map((r) => r.card_id).filter(Boolean)
      if (reviewedCardIds.length > 0) {
        // Keep REST query URLs bounded when an account has reviewed many cards.
        const cardIdBatches = Array.from({ length: Math.ceil(reviewedCardIds.length / 250) }, (_, index) =>
          reviewedCardIds.slice(index * 250, (index + 1) * 250),
        )
        const studiedCardBatches = await Promise.all(cardIdBatches.map((cardIds) =>
          supa.from("flashcard_cards").select("id, set_id").in("id", cardIds),
        ))

        studiedCardBatches.forEach(({ data: studiedCards, error }) => {
          if (error) throw error
          studiedCards?.forEach((c) => {
            const lvl = setLevelMap.get(c.set_id)
            if (lvl !== undefined) cardLevelMap.set(c.id, lvl)
          })
        })
      }

      const todayCards = reviewed.filter((r) => r.last_reviewed === today)
      const hafalToday = todayCards.filter((r) => r.last_quality === 4 || r.last_quality === 5).length
      const lupaToday = todayCards.filter((r) => r.last_quality === 0 || r.srs_level === 0).length
      const totalToday = todayCards.length
      const totalHafal = reviewed.filter((r) => r.last_quality === 4 || r.last_quality === 5).length
      const dueCount = reviewed.filter((r) => r.next_review && r.next_review <= today).length
      const pct = totalToday > 0 ? Math.round((hafalToday / totalToday) * 100) : 0

      // Global quality breakdown
      const mudah = reviewed.filter((r) => r.last_quality === 5).length
      const ingat = reviewed.filter((r) => r.last_quality === 4).length
      const sulit = reviewed.filter((r) => r.last_quality === 3).length
      const lupa = reviewed.filter((r) => r.last_quality !== null && r.last_quality <= 2).length
      const totalCards = grandTotalCards || total
      const notStarted = Math.max(0, totalCards - total)

      // Per-level breakdown
      const hskLevels = Array.from(new Set(sets?.map(s => s.hsk_level) ?? [])).sort((a, b) => a - b)
      const byLevel: Record<number, LevelBreakdown> = {}
      for (const lvl of hskLevels) {
        const lvlCards = reviewed.filter(r => cardLevelMap.get(r.card_id) === lvl)
        const lvlTotal = totalByLevel.get(lvl) ?? 0
        const lvlDue = lvlCards.filter(r => r.next_review && r.next_review <= today).length
        byLevel[lvl] = {
          mudah: lvlCards.filter(r => r.last_quality === 5).length,
          ingat: lvlCards.filter(r => r.last_quality === 4).length,
          sulit: lvlCards.filter(r => r.last_quality === 3).length,
          lupa: lvlCards.filter(r => r.last_quality !== null && r.last_quality <= 2).length,
          totalCards: lvlTotal,
          notStarted: Math.max(0, lvlTotal - lvlCards.length),
          due: lvlDue,
        }
      }

      const freshStats: SrsStats = {
        total, mature: totalHafal, due: dueCount,
        hafalToday, lupaToday, pctToday: pct, totalToday,
        mudah, ingat, sulit, lupa, notStarted, totalCards,
        hskLevels, byLevel,
      }
      if (loadId !== srsStatsLoadIdRef.current) return
      writeSrsStatsCache(user.id, freshStats, dirtyVersion)
      setSrsStats(freshStats)
    } catch (e) {
      // Silent error handling
    }
  }, [supa, isGuest])

  const loadNextContent = React.useCallback(async () => {
    if (isGuest) return // Skip for guest users
    nextContentFetchedRef.current = true
    try {
      const { data: { session } } = await supa.auth.getSession()
      const user = session?.user
      if (!user) return

      // Fetch independent dashboard data together. Previously this waited on
      // several serial requests (decks -> today's quiz -> all quizzes -> cards
      // -> progress) before the practice cards could render.
      const estafetDataPromise = Promise.all([
        supa
          .from("hanzi_sets")
          .select("key, title, unlock_after, hanzi_items(count)")
          .order("hsk_level", { ascending: true })
          .order("sort_order", { ascending: true }),
        getHanziReadProgressBySet(),
        supa
          .from("user_scores")
          .select("key, score")
          .eq("user_id", user.id)
          .eq("type", "kal"),
      ])
      const currentStudyContentPromise = Promise.all([
        supa
          .from("cerita_sets")
          .select("id, key, title, hsk_level, sort_order")
          .eq("is_published", true)
          .order("hsk_level", { ascending: true })
          .order("sort_order", { ascending: true })
          .order("title", { ascending: true }),
        supa
          .from("user_scores")
          .select("key, score")
          .eq("user_id", user.id)
          .eq("type", "cerita_quiz"),
        supa
          .from("user_scores")
          .select("key, score")
          .eq("user_id", user.id)
          .eq("type", "cerita"),
        supa
          .from("user_scores")
          .select("key")
          .eq("user_id", user.id)
          .eq("type", "listening_session"),
        queryClient.fetchQuery({
          queryKey: ["listening-sets", developerMode.enabled],
          queryFn: async () => {
            const response = await fetch("/api/listening/sets", { cache: "no-store" })
            if (!response.ok) throw new Error("Failed to load listening sets")
            const result = await response.json() as { data?: ListeningDashboardSet[] }
            return Array.isArray(result.data) ? result.data : []
          },
          staleTime: 2 * 60_000,
          gcTime: 10 * 60_000,
        }).catch(() => [] as ListeningDashboardSet[]),
      ])
      queryClient.fetchQuery({
        queryKey: ["modul-overview"],
        queryFn: () => fetchModulOverview(),
        staleTime: 2 * 60_000,
        gcTime: 10 * 60_000,
      })
        .then((overview) => {
          setNextModule(overview.nextStep ? { slug: overview.nextStep.slug, title: overview.nextStep.title } : null)
        })
        .catch(() => setNextModule(null))

      const [decksResult, allQuizScoresResult] = await Promise.all([
        supa
          .from("flashcard_sets")
          .select("id, title, hsk_level")
          .eq("is_default", true)
          .order("hsk_level", { ascending: true })
          .order("id", { ascending: true }),
        supa
          .from("user_scores")
          .select("key, score, updated_at")
          .eq("user_id", user.id)
          .eq("type", "quiz"),
      ])
      const decks = decksResult.data
      const allQuizScores = allQuizScoresResult.data

      const [storySetsResult, storyQuizScoresResult, storyReadScoresResult, listeningScoresResult, listeningSets] = await currentStudyContentPromise

      const readyListeningSets = [...listeningSets]
        .filter((set) => set.is_unlocked && set.question_count >= 10)
        .sort((left, right) => (left.hsk_level ?? Number.MAX_SAFE_INTEGER) - (right.hsk_level ?? Number.MAX_SAFE_INTEGER)
          || left.sort_order - right.sort_order
          || left.title.localeCompare(right.title)
          || left.id.localeCompare(right.id))
      const completedListeningSetIds = new Set((listeningScoresResult.data ?? [])
        .map((score) => score.key.startsWith("set:") ? score.key.slice(4) : ""))
      const unfinishedListeningSets = readyListeningSets.filter((set) => !completedListeningSetIds.has(set.id))
      const resumableListeningSet = unfinishedListeningSets.find((set) => {
        const progress = getSavedListeningProgress(set.id)
        return progress.started && !progress.finished
      })
      const currentListeningSet = resumableListeningSet ?? unfinishedListeningSets[0] ?? readyListeningSets[0]
      setNextListeningSet(currentListeningSet ? {
        id: currentListeningSet.id,
        title: currentListeningSet.title,
        isResuming: currentListeningSet.id === resumableListeningSet?.id,
      } : null)

      let hasCompletedDeckToday = false
      let todayCompletedDeckId: number | null = null
      const quizScoreByDeck = new Map<number, number>()

      // Start of today in user's local timezone (pukul 00:00:00 waktu lokal)
      const now = new Date()
      const localStartOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0)
      const localStartOfTodayISO = localStartOfToday.toISOString()

      // Derive today's passed deck from the already-fetched quiz scores.
      const quizToday = (allQuizScores ?? [])
        .filter((score) => (score.score ?? 0) >= 80 && score.updated_at && score.updated_at >= localStartOfTodayISO)
        .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""))[0]
      if (quizToday) {
        hasCompletedDeckToday = true
        todayCompletedDeckId = Number(quizToday.key)
      }

      if (decks && decks.length > 0) {
        // Ambil semua skor quiz user untuk mengecek deck yang sudah tuntas (skor >= 80%)
        if (allQuizScores) {
          allQuizScores.forEach((qs) => {
            const deckId = Number(qs.key)
            const prev = quizScoreByDeck.get(deckId) ?? 0
            if ((qs.score ?? 0) > prev) {
              quizScoreByDeck.set(deckId, qs.score ?? 0)
            }
          })
        }

        let firstIncompleteDeck = null

        // Find first incomplete deck (deck dianggap selesai jika quiz >= 80%)
        for (const deck of decks) {
          const quizScore = quizScoreByDeck.get(deck.id) ?? 0
          const isPassed = quizScore >= 80

          if (!isPassed) {
            firstIncompleteDeck = deck
            break
          }

        }

        // Only fetch cards for the deck shown on the dashboard. The old code
        // downloaded every card from every HSK deck just to calculate one
        // progress percentage and watermark list.
        const loadDeckCards = async (deckId: number) => {
          const { data, error } = await supa
            .from("flashcard_cards")
            .select("id, hanzi")
            .eq("set_id", deckId)
            .order("id", { ascending: true })
          if (error) throw error
          return data ?? []
        }
        const loadProgressForCards = async (cardIds: string[]) => {
          if (cardIds.length === 0) return new Map<string, number>()
          const { data, error } = await supa
            .from("user_card_progress")
            .select("card_id, srs_level")
            .eq("user_id", user.id)
            .in("card_id", cardIds)
          if (error) throw error
          return new Map((data ?? []).map((row) => [row.card_id, row.srs_level]))
        }

        let quotaCheckCards: { id: string; hanzi: string }[] = []
        let quotaCheckProgress = new Map<string, number>()

        // Tentukan HSK level yang sedang berjalan sesuai progress deck
        const runningHsk = firstIncompleteDeck
          ? firstIncompleteDeck.hsk_level
          : (decks && decks.length > 0 ? decks[decks.length - 1].hsk_level : 1)
        setRunningDeckHsk(runningHsk)
        if (typeof window !== "undefined") {
          localStorage.setItem("mandarin_running_hsk", String(runningHsk))
        }

        // Cek apakah user melanjutkan mengerjakan deck berikutnya hari ini
        let isWorkingOnNewerDeck = false
        if (hasCompletedDeckToday && firstIncompleteDeck && firstIncompleteDeck.id !== todayCompletedDeckId) {
          quotaCheckCards = await loadDeckCards(firstIncompleteDeck.id)
          quotaCheckProgress = await loadProgressForCards(quotaCheckCards.map((card) => card.id))
          const hasCardProgress = quotaCheckCards.some((card) => (quotaCheckProgress.get(card.id) ?? 0) >= 1)
          const hasQuizAttempt = quizScoreByDeck.has(firstIncompleteDeck.id)

          if (hasCardProgress || hasQuizAttempt) {
            isWorkingOnNewerDeck = true
          }
        }

        // Terapkan aturan 1 hari 1 deck untuk "Sesi Hari Ini" (reset tiap jam 12 malam waktu lokal)
        if (hasCompletedDeckToday && !isWorkingOnNewerDeck) {
          setDeckQuotaMet(true)
          // Keep today's completed deck visible in "Sesi hari ini" so it
          // matches the deck shown in "Lanjutkan belajar".
          setNextDeck(decks.find((deck) => deck.id === todayCompletedDeckId) ?? null)
        } else if (firstIncompleteDeck) {
          setDeckQuotaMet(false)
          setNextDeck(firstIncompleteDeck)
        } else {
          setDeckQuotaMet(true)
          setNextDeck(null)
        }
        // The practice cards that depend on the deck list and quiz scores can
        // render now. Hero progress and Estafet progress continue separately.
        setNextContentLoading(false)

        // Determine target hero deck for "Lanjutkan belajar" (menyesuaikan ke deck baru jika dikerjakan)
        const targetHeroDeck = (hasCompletedDeckToday && !isWorkingOnNewerDeck && todayCompletedDeckId
          ? decks.find(d => d.id === todayCompletedDeckId)
          : null) || firstIncompleteDeck || decks[0]

        if (targetHeroDeck) {
          const [heroScoresResult, targetCards] = await Promise.all([
            supa
              .from("user_scores")
              .select("type, score")
              .eq("user_id", user.id)
              .eq("key", String(targetHeroDeck.id))
              .in("type", ["fc_session", "quiz"]),
            targetHeroDeck.id === firstIncompleteDeck?.id && quotaCheckCards.length > 0
              ? Promise.resolve({ data: quotaCheckCards, error: null })
              : loadDeckCards(targetHeroDeck.id).then((data) => ({ data, error: null })),
          ])
          if (heroScoresResult.error) throw heroScoresResult.error
          const heroScores = heroScoresResult.data
          const cards = targetCards.data ?? []
          const progressByCard = targetHeroDeck.id === firstIncompleteDeck?.id
            ? quotaCheckProgress
            : await loadProgressForCards(cards.map((card) => card.id))

          const fcDone = heroScores?.some(s => s.type === "fc_session") ?? false
          const maxQuizScore = heroScores
            ?.filter(s => s.type === "quiz")
            .reduce((max, s) => Math.max(max, s.score ?? 0), 0) ?? 0
          const quizDone = maxQuizScore >= 80

          let currentStep = 1
          let stepName = "Flashcard"
          let actionUrl = `/dashboard/flashcard/${targetHeroDeck.id}`

          if (!fcDone) {
            currentStep = 1
            stepName = "Flashcard"
            actionUrl = `/dashboard/flashcard/${targetHeroDeck.id}`
          } else if (!quizDone) {
            currentStep = 2
            stepName = "Quiz Kosakata"
            // Arahkan ke deck page (daftar kata), bukan langsung ke practice —
            // biarkan user yang memutuskan dengan klik tombol latihan yang tersedia.
            actionUrl = `/dashboard/flashcard/${targetHeroDeck.id}`
          } else {
            currentStep = 2
            stepName = "Selesai"
            actionUrl = `/dashboard/flashcard/${targetHeroDeck.id}`
          }

          const watermarkList: string[] = []

          // Sertakan semua kosakata unik dari deck, termasuk kata satu karakter.
          cards.forEach((c) => {
            const h = c.hanzi?.trim()
            if (h && !watermarkList.includes(h)) {
              watermarkList.push(h)
            }
          })

          // Fallback jika deck benar-benar kosong
          if (watermarkList.length === 0) {
            watermarkList.push("你好")
          }

          const isDeckFinished = (hasCompletedDeckToday && targetHeroDeck.id === todayCompletedDeckId) || (fcDone && quizDone)
          let percent = 0
          if (isDeckFinished) {
            percent = 100
          } else if (fcDone) {
            percent = 50
          } else {
            const cardDoneCount = cards.filter(c => {
              return (progressByCard.get(c.id) ?? 0) >= 1
            }).length
            const cardRatio = cards.length > 0 ? cardDoneCount / cards.length : 0
            percent = Math.min(45, Math.round(cardRatio * 50))
          }

          setActiveDeckHero({
            id: targetHeroDeck.id,
            title: targetHeroDeck.title,
            hsk_level: targetHeroDeck.hsk_level,
            currentStep,
            totalSteps: 2,
            stepName,
            remainingMinutes: 0,
            percent,
            watermarkList,
            actionUrl,
            isCompletedToday: isDeckFinished,
          })
        }
      }
      if (!decks?.length) setNextContentLoading(false)

      // Load next estafet (cumulative flashcard)
      setNextEstafet(null)
      const [estafetSetsResult, readProgress, estafetQuizScoresResult] = await estafetDataPromise
      const estafetSets = estafetSetsResult.data
      if (estafetSets && estafetSets.length > 0) {
        const itemCounts: Record<string, number> = {}
        const estafetQuizScoreBySet = new Map<string, number>()
        estafetSets.forEach(set => {
          itemCounts[set.key] = set.hanzi_items?.[0]?.count ?? 0
        })
        estafetQuizScoresResult.data?.forEach(row => {
          if (typeof row.score === "number") estafetQuizScoreBySet.set(row.key, row.score)
        })

        // Database is authoritative when available; localStorage is only an
        // offline fallback. Otherwise deleted/old local progress can hide the
        // Estafet item from today's session.
        const readCounts: Record<string, number> = {}
        for (const set of estafetSets) {
          const record = readProgress.bySet[set.key]
          if (readProgress.synced) {
            const completedIds = record?.readIds ?? []
            readCounts[set.key] = record?.score === 100
              ? itemCounts[set.key] ?? 0
              : completedIds.length

            if (record?.score !== 100 && completedIds.length > 0) {
              window.localStorage.setItem(`hanzi_read_progress:${set.key}`, JSON.stringify(completedIds))
            } else {
              window.localStorage.removeItem(`hanzi_read_progress:${set.key}`)
            }
          } else {
            const saved = window.localStorage.getItem(`hanzi_read_progress:${set.key}`)
            const completedIds = saved ? (JSON.parse(saved) as number[]) : []
            readCounts[set.key] = Array.isArray(completedIds) ? completedIds.length : 0
          }
        }

        // Show the first unlocked Estafet set with unread paragraphs. Keep an
        // unlocked set available for its quiz if reading is complete but its
        // quiz has not passed; hide it once both parts are complete.
        let targetEstafet: typeof estafetSets[0] | null = null
        let latestUnfinishedSet: typeof estafetSets[0] | null = null
        let latestUnlockedSet: typeof estafetSets[0] | null = null

        for (let i = 0; i < estafetSets.length; i++) {
          const set = estafetSets[i]

          // `unlock_after` stores the required flashcard deck ID, not a count.
          // Keep this consistent with the Estafet list: that deck's quiz must
          // have a passing score before the set is available.
          const isUnlockedByQuiz = developerMode.enabled || set.unlock_after === 0
            || (quizScoreByDeck.get(set.unlock_after) ?? 0) >= 80
          if (!isUnlockedByQuiz) {
            continue
          }
          latestUnlockedSet = set

          const readComplete = itemCounts[set.key] > 0 && readCounts[set.key] >= itemCounts[set.key]
          const quizPassed = (estafetQuizScoreBySet.get(set.key) ?? 0) >= 70
          if (!readComplete || !quizPassed) latestUnfinishedSet = set

          // Estafet tetap berurutan: level berikutnya baru masuk sesi setelah
          // semua kalimat di level sebelumnya selesai dibaca.
          const prevSet = i > 0 ? estafetSets[i - 1] : null
          const prevDone = developerMode.enabled || (prevSet
            ? readCounts[prevSet.key] >= itemCounts[prevSet.key] && itemCounts[prevSet.key] > 0
            : true)

          if (prevDone && readCounts[set.key] < itemCounts[set.key] && itemCounts[set.key] > 0) {
            targetEstafet = set
            break
          }
        }

        setNextEstafet(targetEstafet ?? latestUnfinishedSet ?? latestUnlockedSet)
      }
    } catch (e) {
      const errorSummary = e instanceof Error
        ? { name: e.name, message: e.message }
        : e && typeof e === "object"
          ? {
            name: "SupabaseError",
            message: "message" in e ? String(e.message) : "",
            code: "code" in e ? String(e.code) : undefined,
            details: "details" in e ? String(e.details) : undefined,
            hint: "hint" in e ? String(e.hint) : undefined,
          }
          : { message: String(e) }
      console.warn("Konten sesi dashboard gagal dimuat; halaman tetap dapat digunakan.", errorSummary)
      setNextContentError(true)
    } finally {
      setNextContentLoading(false)
    }
  }, [supa, developerMode.enabled, queryClient, isGuest])

  const { data: stats = null, isLoading: statsLoading } = useQuery({
    queryKey: ["dashboard-stats"],
    queryFn: () => fetchDashboardStats(),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    enabled: !isGuest, // Disable query for guest users
  })
  const { data: learningPath = [] } = useQuery({
    queryKey: ["dashboard-learning-path"],
    queryFn: () => fetchLearningPath(),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    enabled: !isGuest, // Disable query for guest users
  })

  React.useEffect(() => {
    if (!statsLoading) setLoading(false)
  }, [statsLoading])

  React.useEffect(() => {
    if (isGuest) return // Skip database calls for guest users
    loadSrsStats()
    const cached = queryClient.getQueryData<NextContentSnapshot>(nextContentQueryKey)
    const state = queryClient.getQueryState(nextContentQueryKey)
    const isFresh =
      cached != null &&
      state != null &&
      !state.isInvalidated &&
      Date.now() - state.dataUpdatedAt < 60_000

    if (cached) {
      setNextDeck(cached.nextDeck)
      setActiveDeckHero(cached.activeDeckHero)
      setNextModule(cached.nextModule)
      setNextEstafet(cached.nextEstafet)
      setNextListeningSet(cached.nextListeningSet)
      setDeckQuotaMet(cached.deckQuotaMet)
      if (cached.runningDeckHsk !== null) {
        setRunningDeckHsk(cached.runningDeckHsk)
      }
      setNextContentError(false)
      setNextContentLoading(false)
    }

    if (!isFresh) {
      nextContentFetchedRef.current = false
      void loadNextContent()
    }
  }, [isGuest, loadNextContent, queryClient, nextContentQueryKey])

  React.useEffect(() => {
    if (!nextContentFetchedRef.current || nextContentLoading || nextContentError) return
    queryClient.setQueryData<NextContentSnapshot>(nextContentQueryKey, {
      nextDeck,
      activeDeckHero,
      nextModule,
      nextEstafet,
      nextListeningSet,
      deckQuotaMet,
      runningDeckHsk,
    })
  }, [
    nextContentLoading,
    nextContentError,
    nextDeck,
    activeDeckHero,
    nextModule,
    nextEstafet,
    nextListeningSet,
    deckQuotaMet,
    runningDeckHsk,
    nextContentQueryKey,
    queryClient,
  ])

  React.useEffect(() => {
    const refreshNextContent = () => {
      void loadNextContent()
    }
    window.addEventListener(PROGRESS_CHANGED_EVENT, refreshNextContent)
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, refreshNextContent)
    }
  }, [loadNextContent])

  React.useEffect(() => {
    let active = true
    let channel: ReturnType<typeof supa.channel> | null = null
    let refreshTimer: ReturnType<typeof setTimeout> | null = null

    const scheduleRefresh = () => {
      if (refreshTimer) clearTimeout(refreshTimer)
      refreshTimer = setTimeout(() => {
        refreshTimer = null
        if (active) void loadSrsStats(true)
      }, 250)
    }

    const refreshFromApp = (event: Event) => {
      const userId = (event as CustomEvent<{ userId?: string }>).detail?.userId
      if (active && userId) scheduleRefresh()
    }
    const refreshFromAnotherTab = (event: StorageEvent) => {
      if (active && event.key?.startsWith("mandarin:srs-stats-dirty:v1:")) {
        scheduleRefresh()
      }
    }

    window.addEventListener(SRS_STATS_CHANGED_EVENT, refreshFromApp)
    window.addEventListener("storage", refreshFromAnotherTab)

    void supa.auth.getSession().then(({ data: { session } }) => {
      if (!active || !session?.user) return
      channel = supa
        .channel(`dashboard-srs-stats:${session.user.id}`)
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "user_card_progress",
          filter: `user_id=eq.${session.user.id}`,
        }, () => {
          if (active) scheduleRefresh()
        })
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "flashcard_cards",
        }, () => {
          if (active) scheduleRefresh()
        })
        .on("postgres_changes", {
          event: "*",
          schema: "public",
          table: "flashcard_sets",
        }, () => {
          if (active) scheduleRefresh()
        })
        .subscribe()
    }).catch((error) => console.error("Gagal menyiapkan pembaruan statistik kosakata:", error))

    return () => {
      active = false
      if (refreshTimer) clearTimeout(refreshTimer)
      window.removeEventListener(SRS_STATS_CHANGED_EVENT, refreshFromApp)
      window.removeEventListener("storage", refreshFromAnotherTab)
      if (channel) void supa.removeChannel(channel)
    }
  }, [supa, loadSrsStats])

  const hour = new Date().getHours()
  let GreetingIcon = Sun
  let greetingText = "Selamat Pagi"

  if (hour >= 18 || hour < 4) {
    GreetingIcon = Moon
    greetingText = "Selamat Malam"
  } else if (hour >= 15) {
    GreetingIcon = Sunset
    greetingText = "Selamat Sore"
  } else if (hour >= 11) {
    GreetingIcon = Sun
    greetingText = "Selamat Siang"
  } else if (hour >= 4) {
    GreetingIcon = Sunrise
    greetingText = "Selamat Pagi"
  }

  if (loading) {
    return <PageLoader />
  }

  if (!stats && !isGuest) {
    return (
      <div className="mx-auto w-full max-w-6xl px-6 py-6">
        <p className="text-sm text-muted-foreground">Data dashboard belum dapat dimuat. Periksa koneksi lalu segarkan halaman.</p>
      </div>
    )
  }

  const activeSrsLevel = hskFilterLevel ?? runningDeckHsk ?? activeDeckHero?.hsk_level ?? srsStats?.hskLevels?.[0] ?? 1
  const activeSrsData = activeSrsLevel && srsStats?.byLevel?.[activeSrsLevel]
    ? srsStats.byLevel[activeSrsLevel]
    : srsStats
  const activeSrsDue = activeSrsData?.due ?? 0
  const sessionDeck = nextDeck ?? (activeDeckHero
    ? { id: activeDeckHero.id, title: activeDeckHero.title, hsk_level: activeDeckHero.hsk_level }
    : null)

  const renderSessionCover = (src: string, alt: string, badge: string) => (
    <div className="relative h-72 w-full shrink-0 overflow-hidden border-b border-border/50 bg-muted/30 sm:h-60 md:h-64">
      <Image
        src={src}
        alt={alt}
        fill
        sizes="(max-width: 767px) 80vw, (max-width: 1023px) 45vw, 25vw"
        unoptimized
        draggable={false}
        className="object-cover object-center"
      />
      <span className="pointer-events-none absolute left-3 top-3 z-10 rounded-full border border-white/25 bg-slate-950/60 px-3 py-1 text-[10px] font-semibold leading-none tracking-wider text-white/95 shadow-sm backdrop-blur-md transition-colors duration-200 group-hover/card:border-primary/55 group-hover/card:bg-primary/20 group-focus-within/card:border-primary/55 group-focus-within/card:bg-primary/20 group-focus-visible:border-primary/55 group-focus-visible:bg-primary/20 group-data-[active=true]/slide:border-primary/55 group-data-[active=true]/slide:bg-primary/20">
        {badge}
      </span>
    </div>
  )

  const sessionCardClass =
    "h-full min-w-0 gap-0 border border-border/60 bg-card py-0 transition-colors duration-200 hover:border-primary focus-within:border-primary group-focus-visible:border-primary group-data-[active=true]/slide:border-primary"
  const sessionCardButtonClass =
    "mt-auto w-full whitespace-nowrap rounded-md border-border/70 px-2 text-xs bg-secondary text-secondary-foreground shadow-none transition-colors duration-200 hover:bg-primary/90 group-hover/card:border-primary group-hover/card:bg-primary group-hover/card:text-primary-foreground group-focus-within/card:border-primary group-focus-within/card:bg-primary group-focus-within/card:text-primary-foreground group-focus-visible:border-primary group-focus-visible:bg-primary group-focus-visible:text-primary-foreground group-data-[active=true]/slide:border-primary group-data-[active=true]/slide:bg-primary group-data-[active=true]/slide:text-primary-foreground"

  const todaySessionCards = [
    <Card key="modul" className={sessionCardClass}>
      {renderSessionCover("/dashboard/modul.jpeg", "Ilustrasi aktivitas Modul", "MODUL")}
      <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
        <h2 className="truncate text-base font-bold leading-tight sm:text-lg">{nextModule?.title ?? "Modul"}</h2>
        <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">{nextModule ? "Lanjutkan materi belajar pada modul yang tersedia" : "Materi belajar Mandarin"}</p>
        <Button data-bottom-accent="off" className={sessionCardButtonClass} onClick={() => navigateFromDashboard("/dashboard/modul")}>Buka Modul</Button>
      </CardContent>
    </Card>,
    <Card key="flashcard" className={sessionCardClass}>
      {renderSessionCover("/dashboard/flashcard.jpeg", "Ilustrasi aktivitas Flashcard", "FLASHCARD")}
      <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
        <h2 className="truncate text-base font-bold leading-tight sm:text-lg">{activeDeckHero?.title || "Flashcard"}</h2>
        <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">{activeDeckHero?.isCompletedToday ? "Target harian selesai" : "Daftar Kosakata dan latihan Flashcard"}</p>
        <Button data-bottom-accent="off" className={sessionCardButtonClass} onClick={() => navigateFromDashboard(activeDeckHero?.actionUrl || "/dashboard/flashcard")}>{activeDeckHero?.isCompletedToday ? "Ulangi Flashcard" : "Lanjutkan Flashcard"}</Button>
      </CardContent>
    </Card>,
    <Card key="kalimat" className={sessionCardClass}>
      {renderSessionCover("/dashboard/kartu_kalimat.jpeg", "Ilustrasi aktivitas Kalimat", "KALIMAT")}
      <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
        <h2 className="truncate text-base font-bold leading-tight sm:text-lg">{nextEstafet?.title ?? "Kalimat"}</h2>
        <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">Latihan kalimat dari kosakata deck kumulatif</p>
        <Button data-bottom-accent="off" className={sessionCardButtonClass} onClick={() => navigateFromDashboard(nextEstafet ? `/dashboard/flashcard/cumulative/${nextEstafet.key}` : "/dashboard/estafet")}>Buka Kalimat</Button>
      </CardContent>
    </Card>,
    <Link key="mendengarkan" draggable={false} href={nextListeningSet ? `/dashboard/latihan-mendengar/${nextListeningSet.id}` : "/dashboard/latihan-mendengar"} className="group block h-full min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className={sessionCardClass}>
        {renderSessionCover("/dashboard/mendengarkan.jpeg", "Ilustrasi aktivitas Mendengarkan", "MENDENGARKAN")}
        <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
          <h2 className="truncate text-base font-bold leading-tight sm:text-lg">{nextListeningSet?.title ?? "Mendengarkan"}</h2>
          <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">{nextListeningSet?.isResuming ? "Lanjutkan sesi yang sedang berjalan" : nextListeningSet ? "Sesi latihan berikutnya" : "Dengarkan percakapan, pahami isi, lalu jawab"}</p>
          <span data-slot="button" data-bottom-accent="off" className={buttonVariants({ className: sessionCardButtonClass })}>{nextListeningSet?.isResuming ? "Lanjutkan Mendengarkan" : "Mulai Mendengarkan"}</span>
        </CardContent>
      </Card>
    </Link>,
    <Link key="membaca" draggable={false} href="/dashboard/cerita" className="group block h-full min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className={sessionCardClass}>
        {renderSessionCover("/dashboard/membaca.jpeg", "Ilustrasi aktivitas Membaca", "MEMBACA")}
        <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
          <h2 className="truncate text-base font-bold leading-tight sm:text-lg">Membaca</h2>
          <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">Baca cerita Mandarin dan pelajari kosakatanya</p>
          <span data-slot="button" data-bottom-accent="off" className={buttonVariants({ className: sessionCardButtonClass })}>Mulai Membaca</span>
        </CardContent>
      </Card>
    </Link>,
    <Link key="video" draggable={false} href="/dashboard/video" className="group block h-full min-w-0 rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <Card className={sessionCardClass}>
        {renderSessionCover("/dashboard/nonton_video.jpeg", "Ilustrasi aktivitas Belajar lewat video", "VIDEO")}
        <CardContent className="flex min-w-0 flex-1 flex-col p-4 md:p-5">
          <h2 className="truncate text-base font-bold leading-tight sm:text-lg">Belajar lewat video</h2>
          <p className="mt-1 mb-3 line-clamp-2 text-xs leading-snug text-muted-foreground sm:text-sm">Tonton video Mandarin dan ikuti transkrip</p>
          <span data-slot="button" data-bottom-accent="off" className={buttonVariants({ className: sessionCardButtonClass })}>Lihat video</span>
        </CardContent>
      </Card>
    </Link>,
  ]

  return (
    <div className="mx-auto w-full max-w-[1600px] overflow-x-hidden px-3 py-5 sm:px-4 sm:py-6 lg:px-5 flex flex-col gap-5 sm:gap-6">
      <style dangerouslySetInnerHTML={{
        __html: `
        @keyframes flame-pop {
          0% { transform: scale(0.3) translateY(5px); opacity: 0; }
          60% { transform: scale(1.25) translateY(-2px); }
          100% { transform: scale(1) translateY(0); opacity: 1; }
        }
        .animate-flame-pop {
          animation: flame-pop 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) forwards;
          opacity: 0;
        }
        @keyframes shimmer {
          100% { transform: translateX(100%); }
        }
      `}} />
      {/* Header Greeting */}
      <div className="flex flex-col gap-2 mb-2">
        <div className="flex items-center gap-2 font-medium text-muted-foreground mb-1">
          <GreetingIcon className="h-5 w-5" />
          <span>{greetingText}</span>
        </div>
        <h1 className="text-3xl sm:text-4xl font-normal tracking-tight">
          <span className="text-foreground/90">Halo, </span>
          <span className="font-medium text-foreground capitalize">{stats?.displayName?.toLowerCase() || "Sahabat Mandarin"}</span>
        </h1>
        <p className="text-sm sm:text-base text-muted-foreground mt-1">
          Ayo lanjutkan perjalanan belajar Mandarinmu!
        </p>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="text-primary border-primary/30 bg-primary/5">
            {stats?.tierLabel || "Pemula"}
          </Badge>
          <Badge variant="outline" className="border-muted-foreground/30">
            {stats?.tierHsk || "HSK 1"}
          </Badge>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.9fr)_minmax(280px,0.8fr)] lg:gap-6">
        {/* Kolom kiri: hero dan sesi hari ini. Kolom kanan dirender sebagai stack terpisah. */}
        <div className="contents relative lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <Card className="order-0 relative isolate min-h-40 overflow-hidden border-border/50 bg-card/60 sm:min-h-60 lg:order-none lg:min-h-64">
            <div className="pointer-events-none absolute inset-0 bg-black">
              <Image src="/banner-dashboard.jpeg" alt="Ilustrasi perjalanan belajar Mandarin" fill sizes="100vw" unoptimized className="object-cover object-center opacity-65" />
              <div className="absolute inset-0 bg-black/20 dark:bg-black/35" />
            </div>
            <CardContent className="relative z-10 flex h-full min-h-40 flex-col justify-center gap-2 p-4 sm:min-h-60 sm:max-w-[52%] sm:gap-3 sm:p-7 lg:min-h-64">
              <div>
                <h2 className="text-lg font-bold leading-tight tracking-tight text-white sm:text-2xl lg:text-3xl"><span>Tingkatkan dirimu setiap hari</span> <span className="text-primary block">Terus maju!</span></h2>
                <p className="mt-2 max-w-sm text-[11px] leading-relaxed text-white/80 sm:mt-3 sm:text-sm">Belajar bahasa Mandarin setiap hari membuka peluang baru untukmu, {stats?.displayName || "Sahabat Mandarin"}.</p>
              </div>
              <Button className="dashboard-cta w-fit rounded-full whitespace-nowrap px-3 text-[10px] leading-tight sm:px-4 sm:text-sm" onClick={() => router.push("/dashboard/path")}>
                MULAI BELAJAR <ArrowRight className="size-3 sm:size-4" aria-hidden="true" />
              </Button>
            </CardContent>
          </Card>
          <section aria-labelledby="today-session-title" className="order-2 min-w-0 lg:order-none">
            <div className="mb-4 flex flex-col gap-1 sm:mb-4">
              <h2 id="today-session-title" className="text-lg font-semibold tracking-tight">Sesi hari ini</h2>
              <p className="text-xs text-muted-foreground sm:text-sm">Lanjutkan perjalanan belajarmu dari enam aktivitas utama.</p>
            </div>
            <SnapCarousel label="Sesi hari ini" peek={52} gap={12} className="-mx-3 w-auto sm:-mx-4 md:hidden">
              {todaySessionCards}
            </SnapCarousel>
            <div
              ref={desktopSessionsRef}
              onMouseDown={(e) => {
                const el = desktopSessionsRef.current
                if (!el) return
                cancelAnimationFrame(dragStateRef.current.rafId)
                dragStateRef.current = {
                  isDown: true,
                  startX: e.pageX - el.offsetLeft,
                  scrollLeft: el.scrollLeft,
                  lastX: e.pageX,
                  velocity: 0,
                  moved: false,
                  rafId: 0,
                }
              }}
              onMouseMove={(e) => {
                const el = desktopSessionsRef.current
                if (!el || !dragStateRef.current.isDown) return
                const x = e.pageX - el.offsetLeft
                const walk = x - dragStateRef.current.startX
                dragStateRef.current.velocity = e.pageX - dragStateRef.current.lastX
                dragStateRef.current.lastX = e.pageX
                if (Math.abs(walk) > 4) dragStateRef.current.moved = true
                el.scrollLeft = dragStateRef.current.scrollLeft - walk
              }}
              onMouseUp={() => {
                const el = desktopSessionsRef.current
                dragStateRef.current.isDown = false
                if (!el) return
                let vel = dragStateRef.current.velocity
                const glide = () => {
                  if (Math.abs(vel) < 0.5) return
                  el.scrollLeft -= vel
                  vel *= 0.92
                  dragStateRef.current.rafId = requestAnimationFrame(glide)
                }
                dragStateRef.current.rafId = requestAnimationFrame(glide)
              }}
              onMouseLeave={() => {
                if (dragStateRef.current.isDown) {
                  dragStateRef.current.isDown = false
                }
              }}
              onClickCapture={(e) => {
                if (dragStateRef.current.moved) {
                  e.preventDefault()
                  e.stopPropagation()
                  dragStateRef.current.moved = false
                }
              }}
              className="hidden md:flex md:items-stretch md:gap-4 md:overflow-x-auto md:select-none md:cursor-grab active:md:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:md:w-[calc((100%-6rem)/3)] [&>*]:md:shrink-0 [&>*]:md:h-auto"
            >
              {todaySessionCards}
            </div>
          </section>
          <section aria-labelledby="learning-tools-title" className="order-4 mt-6 lg:order-none">
            <div className="mb-4 flex flex-col gap-1 sm:mb-4">
              <h2 id="learning-tools-title" className="text-lg font-semibold tracking-tight">Alat belajar</h2>
              <p className="text-xs text-muted-foreground sm:text-sm">Gunakan alat tambahan untuk mendukung belajar Mandarinmu.</p>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 sm:gap-3">
              {[
                { title: "Kamus HSK", desc: "Cari kosakata, pinyin & arti", href: "/dashboard/flashcard?tab=search", icon: BookA },
                { title: "Tulis Hanzi", desc: "Latihan urutan goresan", href: "/dashboard/tulis-hanzi", icon: PenLine },
                { title: "Peta Hanzi", desc: "Koneksi antar karakter", href: "/dashboard/peta-hanzi", icon: Network },
                { title: "Radikal Kangxi", desc: "Daftar 214 radikal dasar", href: "/dashboard/radikal", icon: Shapes },
                { title: "Hanzi ke Pinyin", desc: "Konversi teks Mandarin", href: "/dashboard/teks-pinyin", icon: Type },
              ].map(({ title, desc, href, icon: Icon }) => (
                <Link
                  key={title}
                  href={href}
                  data-bottom-accent="off"
                  className="group flex items-center gap-3.5 rounded-xl border border-border/50 bg-card/60 p-3.5 transition-colors hover:border-primary/40 hover:bg-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors group-hover:bg-primary/15">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{title}</p>
                    <p className="truncate text-xs text-muted-foreground">{desc}</p>
                  </div>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground/70 transition-colors group-hover:text-primary" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </section>
        </div>
        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">

          <section className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
            {/* Streak Widget */}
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
                  <div>
                    <div className="mb-3 flex w-full items-center justify-between">
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-2xl font-bold text-foreground sm:text-3xl">{stats?.streak ?? 0}</span>
                        <span className="text-xs text-muted-foreground">hari beruntun</span>
                      </div>
                      <Flame className="h-5 w-5 text-primary drop-shadow-md" />
                    </div>
                  </div>

                  <div className="flex w-full justify-center">
                    <div className="relative z-10 grid w-full max-w-full grid-cols-7 gap-1.5 sm:gap-3">
                      {(stats?.weekDots || Array.from({ length: 7 }, (_, i) => ({ day: ['S', 'S', 'R', 'K', 'J', 'S', 'M'][i], active: false, isToday: i === 6 }))).map((dot, i) => (
                        <div
                          key={i}
                          className="flex min-w-0 flex-col items-center gap-1.5"
                        >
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
            {/* Review Kosakata (SRS) — placed under streak in the same column */}
            <div className="order-3 min-w-0 space-y-2.5 lg:order-none">
              {(() => {
                const activeLevel = activeSrsLevel

                return (
                  <>
                    <div className="flex items-center justify-between gap-4 px-1">
                      <div>
                        <h2 className="text-base font-semibold tracking-tight text-foreground">Kosakata HSK</h2>
                        <p className="text-xs text-muted-foreground">Status penguasaan kosakatamu</p>
                      </div>
                      {/* HSK Filter Pill Dropdown */}
                      {(srsStats?.hskLevels && srsStats.hskLevels.length > 0) ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger data-bottom-accent="off" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-border/60 bg-muted/40 hover:bg-muted/70 text-xs font-semibold text-foreground transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0">
                            <span>HSK {activeLevel}</span>
                            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end" className="min-w-32 rounded-xl border border-border/50 bg-popover/95 backdrop-blur-md p-1 shadow-md">
                            {srsStats.hskLevels.map((lvl) => (
                              <DropdownMenuItem
                                key={lvl}
                                onClick={() => setHskFilterLevel(lvl)}
                                className={`rounded-lg text-xs cursor-pointer py-1.5 px-2.5 font-medium ${activeLevel === lvl ? "bg-accent font-bold" : ""}`}
                              >
                                HSK {lvl}
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-border/60 bg-muted/40 text-xs font-semibold text-foreground shrink-0">
                          HSK {activeLevel}
                        </span>
                      )}
                    </div>
                    <Card className="border-border/50 bg-card/60 backdrop-blur-md shadow-sm gap-0">
                      <CardContent className="pt-4 px-3.5 sm:px-4">
                        {(() => {
                          const activeData = activeSrsData ?? srsStats ?? {
                            mudah: 0,
                            ingat: 0,
                            sulit: 0,
                            lupa: 0,
                            notStarted: 0,
                            totalCards: 0,
                            due: 0,
                          }

                          const { mudah, ingat, sulit, lupa, notStarted, totalCards, due } = activeData
                          const reviewed = mudah + ingat + sulit + lupa
                          const pctDikuasai = totalCards > 0 ? Math.round(((mudah + ingat) / totalCards) * 100) : 0
                          const countToReview = due ?? 0

                          // Donut chart data
                          const segments = [
                            { value: mudah, color: "#22c55e", label: "Mudah" },
                            { value: ingat, color: "#3b82f6", label: "Ingat" },
                            { value: sulit, color: "#eab308", label: "Sulit" },
                            { value: lupa, color: "#ef4444", label: "Lupa" },
                            { value: notStarted, color: "#374151", label: "Belum" },
                          ].filter(s => s.value > 0)

                          // If no data, show empty gray circle
                          const hasData = segments.length > 0

                          const total = totalCards || 1
                          const R = 52, cx = 64, cy = 64, strokeW = 16
                          const circumference = 2 * Math.PI * R

                          let offset = 0
                          const arcs = segments.map(seg => {
                            const fraction = seg.value / total
                            const dash = fraction * circumference
                            const arc = { ...seg, dash, gap: circumference - dash, offset }
                            offset += dash
                            return arc
                          })

                          const legendItems = [
                            { label: "Mudah", value: mudah, color: "#22c55e", border: "border-emerald-500/40", bg: "bg-emerald-500/5", text: "text-emerald-500 dark:text-emerald-400" },
                            { label: "Ingat", value: ingat, color: "#3b82f6", border: "border-blue-500/40", bg: "bg-blue-500/5", text: "text-blue-500 dark:text-blue-400" },
                            { label: "Sulit", value: sulit, color: "#eab308", border: "border-amber-500/40", bg: "bg-amber-500/5", text: "text-amber-500 dark:text-amber-400" },
                            { label: "Lupa", value: lupa, color: "#ef4444", border: "border-red-500/40", bg: "bg-red-500/5", text: "text-red-500 dark:text-red-400" },
                          ]

                          return (
                            <div className={countToReview === 0 && reviewed > 0
                              ? "flex min-h-56 flex-col justify-center gap-4"
                              : "space-y-4"}>
                              {/* Chart + Legend: mobile stacked (chart on top), desktop row */}
                              <div className="flex flex-col sm:flex-row items-center gap-2.5 sm:gap-3 xl:gap-4">
                                {/* Donut SVG - Dynamic vector scaling: both ring and text scale perfectly in sync */}
                                <div className="relative mx-auto sm:mx-0 my-1 sm:my-0 aspect-square w-24 sm:w-[clamp(92px,28%,120px)] max-w-[124px] min-w-[92px] shrink-0 flex items-center justify-center">
                                  <svg viewBox="0 0 128 128" className="w-full h-full select-none">
                                    {/* track */}
                                    <circle cx={cx} cy={cy} r={R} fill="none" stroke="currentColor"
                                      strokeWidth={strokeW} className="text-muted/30" />
                                    {hasData && arcs.map((arc, i) => (
                                      <circle key={i} cx={cx} cy={cy} r={R} fill="none"
                                        stroke={arc.color} strokeWidth={strokeW}
                                        strokeDasharray={`${arc.dash} ${arc.gap}`}
                                        strokeDashoffset={-arc.offset}
                                        strokeLinecap="butt"
                                        style={{ transform: "rotate(-90deg)", transformOrigin: "64px 64px" }}
                                      />
                                    ))}
                                    {/* Center text rendered in SVG so it scales vectorially 1:1 with the ring */}
                                    <text
                                      x="64"
                                      y="58"
                                      textAnchor="middle"
                                      dominantBaseline="central"
                                      fill="currentColor"
                                      className="text-foreground"
                                      style={{ fontSize: "24px", fontWeight: 700 }}
                                    >
                                      {hasData ? pctDikuasai : 0}%
                                    </text>
                                    <text
                                      x="64"
                                      y="75"
                                      textAnchor="middle"
                                      dominantBaseline="central"
                                      fill="currentColor"
                                      className="text-muted-foreground"
                                      style={{ fontSize: "11px", fontWeight: 400 }}
                                    >
                                      dikuasai
                                    </text>
                                  </svg>
                                </div>

                                {/* Legend */}
                                <div className="w-full flex-1 space-y-1.5 sm:space-y-2 min-w-0">
                                  {legendItems.map(item => (
                                    <div key={item.label}
                                      className={`flex items-center gap-1.5 sm:gap-2 rounded-lg px-2 sm:px-2.5 py-1.5 border ${item.border} ${item.bg}`}
                                    >
                                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: item.color }} />
                                      <span className={`text-xs sm:text-sm font-medium flex-1 min-w-0 ${item.text}`}>
                                        {item.label}
                                      </span>
                                      <span className="text-[11px] sm:text-xs text-muted-foreground whitespace-nowrap shrink-0">{item.value} kata</span>
                                      <span className="text-[11px] sm:text-xs font-semibold text-muted-foreground w-7 sm:w-8 text-right whitespace-nowrap shrink-0">
                                        {totalCards > 0 ? Math.round((item.value / totalCards) * 100) : 0}%
                                      </span>
                                    </div>
                                  ))}
                                  <p className="text-xs text-muted-foreground text-center pt-1">
                                    {hasData ? `${mudah + ingat} dari ${totalCards} kosakata dikuasai` : "Belum ada kosakata dipelajari"}
                                  </p>
                                </div>
                              </div>

                              {/* CTA */}
                              {countToReview > 0 ? (
                                <Button
                                  className="dashboard-cta w-full rounded-full"
                                  onClick={() => router.push(`/dashboard/review?hsk=${activeSrsLevel}`)}
                                >
                                  Review Kosakata · {countToReview} kata
                                </Button>
                              ) : reviewed === 0 && lupa === 0 ? (
                                <Button
                                  className="dashboard-cta w-full rounded-full"
                                  onClick={() => router.push('/dashboard/flashcard')}
                                >
                                  Mulai belajar kosakata
                                </Button>
                              ) : null}
                            </div>
                          )
                        })()}
                      </CardContent>
                    </Card>
                  </>
                )
              })()}
            </div>

          </section>

          {/* Aktivitas terbaru */}
          <div className="order-5 grid min-w-0 grid-cols-1 gap-6 lg:order-none">
            {/* Aktivitas Terbaru */}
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
                        <div
                          key={i}
                          className="flex items-center gap-3 rounded-lg px-3 py-2.5 hover:bg-muted/50 transition-colors"
                        >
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

            {/* Kabar Terbaru (dummy) */}
            <div className="min-w-0 space-y-3">
              <div className="flex items-center justify-between px-1">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-foreground">Kabar terbaru</h2>
                  <p className="text-xs text-muted-foreground">Info & pembaruan fitur</p>
                </div>
                <Link
                  href="/dashboard"
                  className="text-xs font-medium text-primary hover:underline"
                >
                  Lihat semua
                </Link>
              </div>
              <Card className="border-border/50 bg-card/60 backdrop-blur-md shadow-sm overflow-hidden">
                <CardContent className="p-0 divide-y divide-border/50">
                  {[
                    {
                      title: "Baru: Latihan Mendengar & Transkrip Interaktif",
                      date: "23 Des",
                    },
                    {
                      title: "Update besar: Beranda baru, SRS, dan mode gelap",
                      date: "26 Nov",
                    },
                  ].map((item) => (
                    <Link
                      key={item.title}
                      href="/dashboard"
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
                          Pengumuman · {item.date}
                        </p>
                      </div>
                      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  ))}
                </CardContent>
              </Card>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
