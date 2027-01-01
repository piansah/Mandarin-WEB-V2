"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   page.tsx -- Dashboard - Scores, Stats, Progress, Activity List */

import * as React from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { PageLoader } from "@/components/page-loader"
import {
  BarChart3,
  BookText,
  FolderOpen,
  Headphones,
  Languages,
  Layers,
  Sun,
  Moon,
  Sunrise,
  Sunset,
  ChevronDown,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { DashboardReviewCard } from "@/components/dashboard-review-card"
import {
  DashboardAnnouncementsCard,
  DashboardDailySession,
  DashboardHeroBanner,
  DashboardLearningSpaces,
  DashboardRecentActivity,
  DashboardStreakCard,
  DashboardToolsSection,
} from "@/components/dashboard/dashboard-sections"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

import { fetchDashboardStats } from "@/lib/dashboard-stats"
import { fetchModulOverview } from "@/lib/modul"
import {
  type ActiveDeckHero,
  type CurrentListeningSet,
  type LevelBreakdown,
  type ListeningDashboardSet,
  type NextContentSnapshot,
  type SrsStats,
  computeMasterySummary,
  getGreetingPeriod,
  getLocalDateKey,
  getSavedListeningProgress,
  sortReadyListeningSets,
} from "@/lib/dashboard-helpers"
import { useSupabase } from "@/hooks/use-supabase"
import { useRouter } from "next/navigation"
import { getHanziReadProgressBySet, PROGRESS_CHANGED_EVENT } from "@/lib/user-scores"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { useGuest } from "@/contexts/guest-context"
import {
  getSrsStatsDirtyVersion,
  readSrsStatsCache,
  SRS_STATS_CHANGED_EVENT,
  writeSrsStatsCache,
} from "@/lib/srs-stats-cache"

const GREETING_ICONS = {
  morning: Sunrise,
  day: Sun,
  afternoon: Sunset,
  night: Moon,
} as const

export default function DashboardPage() {
  const supa = useSupabase()
  const developerMode = useDeveloperMode()
  const { isGuest } = useGuest()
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
  const [deckQuotaMet, setDeckQuotaMet] = React.useState(() => initialNextContent?.deckQuotaMet ?? false)
  const [runningDeckHsk, setRunningDeckHsk] = React.useState<number | null>(() => {
    if (typeof window !== "undefined") {
      const saved = localStorage.getItem("mandarin_running_hsk")
      if (saved) return Number(saved)
    }
    return null
  })
  const [hskFilterLevel, setHskFilterLevel] = React.useState<number | null>(null)
  const [showVocabStats, setShowVocabStats] = React.useState(false)

  const loadSrsStats = React.useCallback(async (forceRefresh = false) => {
    if (isGuest) return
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

      const today = getLocalDateKey()

      // Fetch default flashcard sets once via shared TanStack Query cache
      const [sets, progressResult] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: ["default-flashcard-sets"],
          queryFn: async () => {
            const { data, error } = await supa
              .from("flashcard_sets")
              .select("id, title, hsk_level, flashcard_cards(count)")
              .eq("is_default", true)
              .order("hsk_level", { ascending: true })
              .order("id", { ascending: true })
            if (error) throw error
            return data ?? []
          },
          staleTime: 10 * 60_000,
          gcTime: 30 * 60_000,
        }),
        supa
          .from("user_card_progress")
          .select("card_id, srs_level, next_review, last_reviewed, last_quality")
          .eq("user_id", user.id),
      ])
      if (progressResult.error) throw progressResult.error
      const progress = progressResult.data

      const setLevelMap = new Map<number, number>()
      const totalByLevel = new Map<number, number>()
      let grandTotalCards = 0
      sets?.forEach((s: { id: number; hsk_level: number; flashcard_cards?: Array<{ count?: number }> }) => {
        setLevelMap.set(s.id, s.hsk_level)
        const lvl = s.hsk_level || 1
        const cnt = s.flashcard_cards?.[0]?.count ?? 0
        totalByLevel.set(lvl, (totalByLevel.get(lvl) || 0) + cnt)
        grandTotalCards += cnt
      })

      const progressByCard = new Map<string, (typeof progress)[number]>()
      progress.forEach((row) => {
        if (!row.card_id) return
        const prev = progressByCard.get(row.card_id)
        const prevKey = `${prev?.last_reviewed || ""}|${prev?.next_review || ""}`
        const rowKey = `${row.last_reviewed || ""}|${row.next_review || ""}`
        if (!prev || rowKey >= prevKey) progressByCard.set(row.card_id, row)
      })

      const reviewed = [...progressByCard.values()]
      const total = reviewed.length

      const cardLevelMap = new Map<string, number>()
      const cardHanziMap = new Map<string, string>()
      const reviewedCardIds = reviewed.map((r) => r.card_id).filter(Boolean)
      if (reviewedCardIds.length > 0) {
        const cardIdBatches = Array.from({ length: Math.ceil(reviewedCardIds.length / 250) }, (_, index) =>
          reviewedCardIds.slice(index * 250, (index + 1) * 250),
        )
        const studiedCardBatches = await Promise.all(cardIdBatches.map((cardIds) =>
          supa.from("flashcard_cards").select("id, set_id, hanzi").in("id", cardIds),
        ))

        studiedCardBatches.forEach(({ data: studiedCards, error }) => {
          if (error) throw error
          studiedCards?.forEach((c) => {
            const lvl = setLevelMap.get(c.set_id)
            if (lvl !== undefined) cardLevelMap.set(c.id, lvl)
            if (c.hanzi) cardHanziMap.set(c.id, String(c.hanzi).trim())
          })
        })
      }

      const collectDueWords = (rows: typeof reviewed) =>
        Array.from(
          new Set(
            rows
              .filter((r) => r.next_review && r.next_review <= today)
              .map((r) => cardHanziMap.get(r.card_id) ?? "")
              .filter(Boolean),
          ),
        ).slice(0, 20)

      const todayCards = reviewed.filter((r) => r.last_reviewed === today)
      const hafalToday = todayCards.filter((r) => r.last_quality === 4 || r.last_quality === 5).length
      const lupaToday = todayCards.filter((r) => r.last_quality === 0 || r.srs_level === 0).length
      const totalToday = todayCards.length
      const totalHafal = reviewed.filter((r) => r.last_quality === 4 || r.last_quality === 5).length
      const dueCount = reviewed.filter((r) => r.next_review && r.next_review <= today).length
      const pct = totalToday > 0 ? Math.round((hafalToday / totalToday) * 100) : 0

      const mudah = reviewed.filter((r) => r.last_quality === 5).length
      const ingat = reviewed.filter((r) => r.last_quality === 4).length
      const sulit = reviewed.filter((r) => r.last_quality === 3).length
      const lupa = reviewed.filter((r) => r.last_quality !== null && r.last_quality <= 2).length
      const totalCards = grandTotalCards || total
      const notStarted = Math.max(0, totalCards - total)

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
          dueWords: collectDueWords(lvlCards),
        }
      }

      const freshStats: SrsStats = {
        total, mature: totalHafal, due: dueCount, dueWords: collectDueWords(reviewed),
        hafalToday, lupaToday, pctToday: pct, totalToday,
        mudah, ingat, sulit, lupa, notStarted, totalCards,
        hskLevels, byLevel,
      }
      if (loadId !== srsStatsLoadIdRef.current) return
      writeSrsStatsCache(user.id, freshStats, dirtyVersion)
      setSrsStats(freshStats)
    } catch {
      // Silent error handling
    }
  }, [supa, isGuest, queryClient])

  const loadNextContent = React.useCallback(async () => {
    if (isGuest) return
    nextContentFetchedRef.current = true
    try {
      const { data: { session } } = await supa.auth.getSession()
      const user = session?.user
      if (!user) return

      // Define promises for parallel execution
      const estafetDataPromise = Promise.all([
        supa
          .from("hanzi_sets")
          .select("key, title, unlock_after, hanzi_items(count)")
          .order("hsk_level", { ascending: true })
          .order("sort_order", { ascending: true }),
        getHanziReadProgressBySet(),
      ])
      const listeningSetsPromise = queryClient.fetchQuery({
        queryKey: ["listening-sets", developerMode.enabled],
        queryFn: async () => {
          const response = await fetch("/api/listening/sets")
          if (!response.ok) throw new Error("Failed to load listening sets")
          const result = await response.json() as { data?: ListeningDashboardSet[] }
          return Array.isArray(result.data) ? result.data : []
        },
        staleTime: 5 * 60_000,
        gcTime: 15 * 60_000,
      }).catch(() => [] as ListeningDashboardSet[])
      const modulOverviewPromise = queryClient.fetchQuery({
        queryKey: ["modul-overview"],
        queryFn: () => fetchModulOverview(),
        staleTime: 5 * 60_000,
        gcTime: 15 * 60_000,
      }).catch(() => null)

      // Fetch ALL independent data in parallel - this is the key optimization
      const [decks, allUserScoresResult, estafetData, listeningSets, modulOverview] = await Promise.all([
        queryClient.fetchQuery({
          queryKey: ["default-flashcard-sets"],
          queryFn: async () => {
            const { data, error } = await supa
              .from("flashcard_sets")
              .select("id, title, hsk_level, flashcard_cards(count)")
              .eq("is_default", true)
              .order("hsk_level", { ascending: true })
              .order("id", { ascending: true })
            if (error) throw error
            return data ?? []
          },
          staleTime: 10 * 60_000,
          gcTime: 30 * 60_000,
        }),
        supa
          .from("user_scores")
          .select("type, key, score, updated_at")
          .eq("user_id", user.id)
          .in("type", ["quiz", "kal", "listening_session", "fc_session"]),
        estafetDataPromise,
        listeningSetsPromise,
        modulOverviewPromise,
      ])
      
      const allUserScores = allUserScoresResult.data ?? []
      const allQuizScores = allUserScores.filter((row) => row.type === "quiz")
      const kalScores = allUserScores.filter((row) => row.type === "kal")
      const listeningScores = allUserScores.filter((row) => row.type === "listening_session")
      const fcSessionKeys = new Set(
        allUserScores.filter((row) => row.type === "fc_session").map((row) => row.key),
      )

      const readyListeningSets = sortReadyListeningSets(listeningSets)
      const completedListeningSetIds = new Set(
        listeningScores.map((score) => score.key.startsWith("set:") ? score.key.slice(4) : ""),
      )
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

      setNextModule(modulOverview?.nextStep ? { slug: modulOverview.nextStep.slug, title: modulOverview.nextStep.title } : null)

      let hasCompletedDeckToday = false
      let todayCompletedDeckId: number | null = null
      const quizScoreByDeck = new Map<number, number>()

      const now = new Date()
      const localStartOfTodayISO = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0).toISOString()

      const quizToday = allQuizScores
        .filter((score) => (score.score ?? 0) >= 80 && score.updated_at && score.updated_at >= localStartOfTodayISO)
        .sort((a, b) => (b.updated_at ?? "").localeCompare(a.updated_at ?? ""))[0]
      if (quizToday) {
        hasCompletedDeckToday = true
        todayCompletedDeckId = Number(quizToday.key)
      }

      if (decks && decks.length > 0) {
        allQuizScores.forEach((qs) => {
          const deckId = Number(qs.key)
          const prev = quizScoreByDeck.get(deckId) ?? 0
          if ((qs.score ?? 0) > prev) quizScoreByDeck.set(deckId, qs.score ?? 0)
        })

        const firstIncompleteDeck = decks.find((deck) => (quizScoreByDeck.get(deck.id) ?? 0) < 80) ?? null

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

        const runningHsk = firstIncompleteDeck
          ? firstIncompleteDeck.hsk_level
          : (decks[decks.length - 1]?.hsk_level ?? 1)
        setRunningDeckHsk(runningHsk)
        if (typeof window !== "undefined") {
          localStorage.setItem("mandarin_running_hsk", String(runningHsk))
        }

        let isWorkingOnNewerDeck = false
        if (hasCompletedDeckToday && firstIncompleteDeck && firstIncompleteDeck.id !== todayCompletedDeckId) {
          const quotaCheckCards = await loadDeckCards(firstIncompleteDeck.id)
          const quotaCheckProgress = await loadProgressForCards(quotaCheckCards.map((card) => card.id))
          const hasCardProgress = quotaCheckCards.some((card) => (quotaCheckProgress.get(card.id) ?? 0) >= 1)
          if (hasCardProgress || quizScoreByDeck.has(firstIncompleteDeck.id)) {
            isWorkingOnNewerDeck = true
          }
        }

        if (hasCompletedDeckToday && !isWorkingOnNewerDeck) {
          setDeckQuotaMet(true)
          setNextDeck(decks.find((deck) => deck.id === todayCompletedDeckId) ?? null)
        } else if (firstIncompleteDeck) {
          setDeckQuotaMet(false)
          setNextDeck(firstIncompleteDeck)
        } else {
          setDeckQuotaMet(true)
          setNextDeck(null)
        }
        setNextContentLoading(false)

        const targetHeroDeck = (hasCompletedDeckToday && !isWorkingOnNewerDeck && todayCompletedDeckId
          ? decks.find(d => d.id === todayCompletedDeckId)
          : null) || firstIncompleteDeck || decks[0]

        if (targetHeroDeck) {
          const fcDone = fcSessionKeys.has(String(targetHeroDeck.id))
          const quizDone = (quizScoreByDeck.get(targetHeroDeck.id) ?? 0) >= 80
          const isDeckFinished = (hasCompletedDeckToday && targetHeroDeck.id === todayCompletedDeckId) || (fcDone && quizDone)

          setActiveDeckHero({
            id: targetHeroDeck.id,
            title: targetHeroDeck.title,
            hsk_level: targetHeroDeck.hsk_level,
            currentStep: !fcDone ? 1 : 2,
            totalSteps: 2,
            stepName: !fcDone ? "Flashcard" : !quizDone ? "Quiz Kosakata" : "Selesai",
            remainingMinutes: 0,
            percent: isDeckFinished ? 100 : fcDone ? 50 : 0,
            watermarkList: [],
            actionUrl: `/dashboard/flashcard/${targetHeroDeck.id}`,
            isCompletedToday: isDeckFinished,
          })
        }
      }
      if (!decks?.length) setNextContentLoading(false)

      // Process estafet data
      setNextEstafet(null)
      const [estafetSetsResult, readProgress] = estafetData
      const estafetSets = estafetSetsResult.data
      if (estafetSets && estafetSets.length > 0) {
        const itemCounts: Record<string, number> = {}
        const estafetQuizScoreBySet = new Map<string, number>()
        estafetSets.forEach(set => {
          itemCounts[set.key] = set.hanzi_items?.[0]?.count ?? 0
        })
        kalScores.forEach(row => {
          if (typeof row.score === "number") estafetQuizScoreBySet.set(row.key, row.score)
        })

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

        let targetEstafet: typeof estafetSets[0] | null = null
        let latestUnfinishedSet: typeof estafetSets[0] | null = null
        let latestUnlockedSet: typeof estafetSets[0] | null = null

        for (let i = 0; i < estafetSets.length; i++) {
          const set = estafetSets[i]
          const isUnlockedByQuiz = developerMode.enabled || set.unlock_after === 0
            || (quizScoreByDeck.get(set.unlock_after) ?? 0) >= 80
          if (!isUnlockedByQuiz) continue
          latestUnlockedSet = set

          const readComplete = itemCounts[set.key] > 0 && readCounts[set.key] >= itemCounts[set.key]
          const quizPassed = (estafetQuizScoreBySet.get(set.key) ?? 0) >= 70
          if (!readComplete || !quizPassed) latestUnfinishedSet = set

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
    queryFn: () => fetchDashboardStats({
      onRefresh: (fresh) => queryClient.setQueryData(["dashboard-stats"], fresh),
    }),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    enabled: !isGuest,
  })

  React.useEffect(() => {
    if (!statsLoading) setLoading(false)
  }, [statsLoading])

  React.useEffect(() => {
    if (isGuest || statsLoading) return
    void loadSrsStats()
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
      if (cached.runningDeckHsk !== null) setRunningDeckHsk(cached.runningDeckHsk)
      setNextContentError(false)
      setNextContentLoading(false)
    }

    if (!isFresh) {
      nextContentFetchedRef.current = false
      void loadNextContent()
    }
  }, [isGuest, statsLoading, loadSrsStats, loadNextContent, queryClient, nextContentQueryKey])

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
    const refreshNextContent = () => { void loadNextContent() }
    window.addEventListener(PROGRESS_CHANGED_EVENT, refreshNextContent)
    return () => window.removeEventListener(PROGRESS_CHANGED_EVENT, refreshNextContent)
  }, [loadNextContent])

  React.useEffect(() => {
    let active = true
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
      if (active && event.key?.startsWith("mandarin:srs-stats-dirty:v1:")) scheduleRefresh()
    }

    window.addEventListener(SRS_STATS_CHANGED_EVENT, refreshFromApp)
    window.addEventListener("storage", refreshFromAnotherTab)

    return () => {
      active = false
      if (refreshTimer) clearTimeout(refreshTimer)
      window.removeEventListener(SRS_STATS_CHANGED_EVENT, refreshFromApp)
      window.removeEventListener("storage", refreshFromAnotherTab)
    }
  }, [loadSrsStats])

  const { period, label: greetingText } = getGreetingPeriod(new Date().getHours())
  const GreetingIcon = GREETING_ICONS[period]

  if (loading) return <PageLoader />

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

  const dailySessionItems = [
    nextModule && {
      key: "modul",
      label: "Modul",
      title: nextModule.title,
      status: "Lanjutkan materi",
      href: `/dashboard/modul/${nextModule.slug}`,
      icon: FolderOpen,
      iconClass: "bg-primary/10 text-primary",
      done: false,
    },
    activeDeckHero && {
      key: "kosakata",
      label: "Kosakata",
      title: activeDeckHero.title,
      status: activeDeckHero.isCompletedToday
        ? "Target harian selesai"
        : `${activeDeckHero.stepName} · HSK ${activeDeckHero.hsk_level}`,
      href: activeDeckHero.actionUrl,
      icon: Languages,
      iconClass: "bg-primary/10 text-primary",
      done: Boolean(activeDeckHero.isCompletedToday),
    },
    nextEstafet && {
      key: "kalimat",
      label: "Latihan Kalimat",
      title: nextEstafet.title,
      status: "Lanjutkan deck kumulatif",
      href: `/dashboard/flashcard/cumulative/${nextEstafet.key}`,
      icon: BookText,
      iconClass: "bg-primary/10 text-primary",
      done: false,
    },
    nextListeningSet && {
      key: "mendengarkan",
      label: "Mendengarkan",
      title: nextListeningSet.title,
      status: nextListeningSet.isResuming ? "Lanjutkan sesi berjalan" : "Sesi latihan berikutnya",
      href: `/dashboard/latihan-mendengar/${nextListeningSet.id}`,
      icon: Headphones,
      iconClass: "bg-primary/10 text-primary",
      done: false,
    },
  ].filter((item): item is NonNullable<typeof item> => Boolean(item))

  const vocabActiveData = activeSrsData ?? srsStats ?? {
    mudah: 0, ingat: 0, sulit: 0, lupa: 0, notStarted: 0, totalCards: 0, due: 0, dueWords: [],
  }
  const { mudah, ingat, sulit, lupa, totalCards } = vocabActiveData
  const { mastered, reviewed, pctDikuasai } = computeMasterySummary(vocabActiveData)
  const vocabLegendItems = [
    { label: "Mudah", value: mudah, dot: "bg-emerald-500", pill: "bg-emerald-500/10 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300" },
    { label: "Ingat", value: ingat, dot: "bg-blue-500", pill: "bg-blue-500/10 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300" },
    { label: "Sulit", value: sulit, dot: "bg-amber-400", pill: "bg-amber-500/10 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300" },
    { label: "Lupa", value: lupa, dot: "bg-rose-500", pill: "bg-rose-500/10 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300" },
  ]
  const activeSegments = totalCards > 0 ? vocabLegendItems.filter((item) => item.value > 0) : []

  return (
    <div className="mx-auto w-full max-w-[1440px] overflow-x-hidden px-3 py-5 sm:px-5 sm:py-6 lg:px-10 xl:px-14 flex flex-col gap-5 sm:gap-6">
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
        <div className="contents relative lg:flex lg:min-w-0 lg:flex-col lg:gap-6">
          <DashboardHeroBanner displayName={stats?.displayName} onStart={() => router.push("/dashboard/path")} />
          {!isGuest && <DashboardDailySession items={dailySessionItems} />}
          <DashboardLearningSpaces onNavigate={navigateFromDashboard} />
          <DashboardToolsSection />
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
          <section className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
            <DashboardStreakCard stats={stats} />

            {/* Review Kosakata (SRS) */}
            <div className="order-3 min-w-0 space-y-2.5 lg:order-none">
              <div className="flex items-center justify-between gap-4 px-1">
                <div>
                  <h2 className="text-base font-semibold tracking-tight text-foreground">Kosakata HSK</h2>
                  <p className="text-xs text-muted-foreground">Status penguasaan kosakatamu</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {activeSrsDue > 0 && (
                    <button
                      type="button"
                      data-bottom-accent="off"
                      onClick={() => setShowVocabStats(prev => !prev)}
                      aria-pressed={showVocabStats}
                      aria-label={showVocabStats ? "Tampilkan kartu review" : "Lihat statistik kosakata"}
                      title={showVocabStats ? "Kembali ke kartu review" : "Lihat statistik kosakata"}
                      className="inline-flex size-7 cursor-pointer items-center justify-center rounded-full border border-border/60 bg-muted/40 text-muted-foreground transition-colors hover:bg-muted/70 hover:text-foreground"
                    >
                      {showVocabStats ? <Layers className="size-3.5" /> : <BarChart3 className="size-3.5" />}
                    </button>
                  )}
                  {(srsStats?.hskLevels && srsStats.hskLevels.length > 0) ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger data-bottom-accent="off" className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-border/60 bg-muted/40 hover:bg-muted/70 text-xs font-semibold text-foreground transition-all cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0">
                        <span>HSK {activeSrsLevel}</span>
                        <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="min-w-32 rounded-xl border border-border/50 bg-popover/95 backdrop-blur-md p-1 shadow-md">
                        {srsStats.hskLevels.map((lvl) => (
                          <DropdownMenuItem
                            key={lvl}
                            onClick={() => {
                              setHskFilterLevel(lvl)
                              setShowVocabStats(false)
                            }}
                            className={`rounded-lg text-xs cursor-pointer py-1.5 px-2.5 font-medium ${activeSrsLevel === lvl ? "bg-accent font-bold" : ""}`}
                          >
                            HSK {lvl}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-border/60 bg-muted/40 text-xs font-semibold text-foreground shrink-0">
                      HSK {activeSrsLevel}
                    </span>
                  )}
                </div>
              </div>
              {vocabActiveData.due > 0 && !showVocabStats ? (
                <DashboardReviewCard
                  dueCount={vocabActiveData.due}
                  words={vocabActiveData.dueWords ?? []}
                  onStartReview={() => router.push(`/dashboard/review?hsk=${activeSrsLevel}`)}
                />
              ) : (
                <Card className="border-border/50 bg-card/60 backdrop-blur-md shadow-sm gap-0">
                  <CardContent className="p-4 sm:p-5">
                    <div className="space-y-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-3xl font-bold tracking-tight tabular-nums text-foreground">
                            {pctDikuasai}%
                          </span>
                          <span className="text-xs font-medium text-muted-foreground">dikuasai</span>
                        </div>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {totalCards > 0 ? `${mastered} / ${totalCards} kata` : "Belum ada data"}
                        </span>
                      </div>

                      <div
                        role="img"
                        aria-label={`Penguasaan kosakata HSK ${activeSrsLevel}: ${pctDikuasai}% dikuasai (${mudah} mudah, ${ingat} ingat, ${sulit} sulit, ${lupa} lupa)`}
                        className="flex h-2.5 w-full gap-[2px] overflow-hidden rounded-full bg-muted/70"
                      >
                        {activeSegments.map(seg => (
                          <div
                            key={seg.label}
                            className={`h-full min-w-[3px] first:rounded-l-full last:rounded-r-full transition-all duration-300 ${seg.dot}`}
                            style={{ width: `${(seg.value / totalCards) * 100}%` }}
                          />
                        ))}
                      </div>

                      <div className="grid grid-cols-2 gap-2 pt-0.5">
                        {vocabLegendItems.map(item => (
                          <div key={item.label} className={`flex min-w-0 items-center gap-2 rounded-full px-3 py-1.5 ${item.pill}`}>
                            <span className={`size-2 shrink-0 rounded-full ${item.dot}`} aria-hidden="true" />
                            <span className="truncate text-xs font-medium">{item.label}</span>
                            <span className="ml-auto shrink-0 text-xs font-bold tabular-nums">
                              {item.value}
                            </span>
                          </div>
                        ))}
                      </div>

                      {vocabActiveData.due === 0 && reviewed === 0 && lupa === 0 && (
                        <Button className="dashboard-cta w-full rounded-full" onClick={() => router.push("/dashboard/flashcard")}>
                          Mulai belajar kosakata
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>
          </section>

          <div className="order-5 grid min-w-0 grid-cols-1 gap-6 lg:order-none">
            <DashboardRecentActivity stats={stats} />
            <DashboardAnnouncementsCard />
          </div>
        </div>
      </div>
    </div>
  )
}
