/**
 * DASHBOARD (poin 4) — pengganti `mockStats`/`recentActivity` hardcoded di
 * `dashboard/page.tsx`. Sumber data dipetakan dari `dashboard.js` project
 * lama (1565 baris) tapi disederhanakan ke apa yang benar-benar dipakai UI
 * dashboard baru:
 *
 * - streak / best streak / konsistensi / dot mingguan  → tabel `daily_streaks`
 *   (logika sama seperti `loadStreak()` / `_calcBestStreak()` /
 *   `_calcKonsistensi()` di project lama, dipindah ke TS)
 * - total skor (XP)                                    → RPC `get_user_stats`
 *   (dipakai sama persis seperti `_renderLevel()` project lama, field `xp`)
 * - kosakata dihafal & flashcard due                    → tabel
 *   `user_card_progress` (logika sama seperti `updateSrsDashboard()`,
 *   TANPA validasi ulang ke `flashcard_cards` yang di project lama cuma
 *   jaga-jaga kartu kehapus — disederhanakan)
 * - quiz diselesaikan                                   → hitung baris
 *   `user_scores` dengan type = "quiz"
 * - aktivitas terbaru                                   → 4 baris terakhir
 *   `user_scores` (urut `updated_at`), label pakai peta type→nama Indonesia
 *   + `key` mentah (BUKAN join ke tabel judul asli)
 *
 * Tier konten (badge "menengah" dkk) TIDAK dihitung di sini — dipakai
 * langsung dari `@/lib/tier-unlock` (poin 1), sesuai keputusan: dashboard
 * pakai tier konten HSK dulu, level XP + gelar menyusul di poin 5.
 */

import { createClient } from "@/lib/supabase/browser"
import { localDateString, shiftDateString } from "@/lib/local-date"
import { TIER_ORDER, TIER_LABEL, TIER_HSK, normalizeUnlockedTiers, type Tier } from "@/lib/tier-unlock"

export type WeekDot = { day: string; active: boolean; isToday: boolean }

export type RecentActivityItem = {
  key: string
  typeLabel: string
  score: number
  xp: number | null
  timeAgo: string
}

export type DashboardStats = {
  displayName: string
  streak: number
  bestStreak: number
  consistency: number
  weekDots: WeekDot[]
  tier: Tier
  tierLabel: string
  tierHsk: string
  recentActivity: RecentActivityItem[]
}

const TYPE_LABEL: Record<string, string> = {
  quiz: "Quiz",
  modul_quiz: "Kuis Modul",
  kal: "Kalimat",
  cerita: "Membaca",
  cerita_quiz: "Quiz Membaca",
  hanzi: "Hanzi",
  fc_session: "Flashcard",
  speaking_session: "Speaking",
  nada_session: "Nada",
  tulis_session: "Tulis Hanzi",
  listening_session: "Mendengarkan",
  modul: "Modul",
  lesson: "Lesson",
  minigame_snake: "Snake",
  minigame_match: "Match",
  minigame_speedrun: "Speedrun",
}

// XP Constants (must match Edge Function)
const XP_CORE = 36;
const XP_PRACTICE = 24;
const XP_COMPLETION = 10;

export function xpFromQuizScore(score: number): number {
  if (score >= 80) return XP_CORE;
  if (score >= 60) return XP_CORE / 2;
  return XP_CORE / 4;
}

export function xpFromKalScore(score: number): number {
  if (score >= 48) return XP_CORE;
  if (score >= 36) return XP_CORE / 2;
  return XP_CORE / 4;
}

export function calcXPForItem(type: string, score: number): number {
  switch (type) {
    case "quiz":
    case "modul_quiz":
    case "grammar": // Keep XP for legacy grammar scores without showing the removed feature.
      return xpFromQuizScore(score);
    case "kal":
      return xpFromKalScore(score);
    case "hanzi":
      return score >= 100 ? XP_CORE : 0;
    case "cerita":
      return score >= 95 ? XP_CORE : 0;
    case "fc_session":
      return Math.min(score, XP_CORE);
    case "nada_session":
    case "speaking_session":
    case "listening_session":
    case "tulis_session":
      return Math.min(score, XP_PRACTICE);
    case "lesson":
    case "modul":
      return XP_COMPLETION;
    case "cerita_quiz":
      return score >= 80 ? 20 : score >= 60 ? 12 : 6;
    default:
      return 0;
  }
}

export function todayStr(): string {
  return localDateString()
}

export function calcCurrentStreak(dates: Set<string>): number {
  const today = todayStr()
  const yesterday = shiftDateString(today, -1)
  const startFrom = dates.has(today) ? today : dates.has(yesterday) ? yesterday : null
  if (!startFrom) return 0

  let streak = 0
  let cur = startFrom
  while (dates.has(cur)) {
    streak++
    cur = shiftDateString(cur, -1)
  }
  return streak
}

export function calcBestStreak(dates: Set<string>): number {
  if (!dates.size) return 0
  const sorted = [...dates].sort()
  let best = 1
  let cur = 1
  for (let i = 1; i < sorted.length; i++) {
    if (shiftDateString(sorted[i - 1], 1) === sorted[i]) {
      cur++
      if (cur > best) best = cur
    } else {
      cur = 1
    }
  }
  return best
}

export function calcConsistency(dates: Set<string>): number {
  if (!dates.size) return 0
  const sorted = [...dates].sort()
  const first = new Date(`${sorted[0]}T00:00:00Z`)
  const today = new Date(`${todayStr()}T00:00:00Z`)
  const totalDays = Math.round((today.getTime() - first.getTime()) / 86_400_000) + 1
  return Math.round((dates.size / totalDays) * 100)
}

export function buildWeekDots(dates: Set<string>): WeekDot[] {
  const DAY_LABEL = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"]
  const today = new Date()
  const todayStr_ = todayStr()
  const dayOfWeek = today.getDay() // 0 = Min
  const monday = new Date(today)
  monday.setDate(today.getDate() - ((dayOfWeek + 6) % 7))

  return DAY_LABEL.map((label, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    const dStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    return { day: label, active: dates.has(dStr), isToday: dStr === todayStr_ }
  })
}

export function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diffMs / 60_000)
  if (mins < 1) return "baru saja"
  if (mins < 60) return `${mins} menit lalu`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} jam lalu`
  const days = Math.floor(hours / 24)
  if (days === 1) return "kemarin"
  return `${days} hari lalu`
}

const CACHE_DURATION = 5 * 60 * 1000 // 5 minutes

export async function fetchDashboardStats(options: {
  forceRefresh?: boolean
  onRefresh?: (stats: DashboardStats) => void
} = {}): Promise<DashboardStats | null> {
  const supa = createClient()
  // Dashboard only needs the signed-in user's id for RLS-filtered reads.
  // getSession reads the already-persisted client session; getUser adds an
  // auth-server round trip before any dashboard query can start.
  const {
    data: { session },
  } = await supa.auth.getSession()
  const user = session?.user
  if (!user) return null

  // The cache is private to the authenticated account on this device.
  const cacheKey = `dashboard_stats_cache:${user.id}`
  const cached = localStorage.getItem(cacheKey)
  // Also handle cached snapshots that were saved with raw preview titles
  // before background title resolution finished.
  const hasRawPreview = (items: RecentActivityItem[] | undefined) =>
    (items ?? []).some(
      (item) =>
        /^Deck #\d+$/.test(item.key) ||
        item.key === "Latihan mendengarkan" ||
        item.key === "Modul pembelajaran" ||
        /^[a-z0-9]+(?:-[a-z0-9]+){2,}$/.test(item.key),
    )

  if (cached) {
    try {
      const { data, timestamp } = JSON.parse(cached)
      const isFresh = Date.now() - timestamp < CACHE_DURATION
      if (isFresh && !options.forceRefresh && !hasRawPreview(data?.recentActivity)) {
        return data
      }
      if (!options.forceRefresh && data) {
        void fetchDashboardStats({ forceRefresh: true })
          .then((fresh) => { if (fresh) options.onRefresh?.(fresh) })
          .catch(() => undefined)
        return data
      }
    } catch {
      // Invalid cache, ignore
    }
  }

  const since = (() => {
    return shiftDateString(todayStr(), -400)
  })()

  const [profileRes, streakRes, recentRes] =
    await Promise.all([
      supa.from("user_profile").select("display_name, unlocked_tiers").eq("user_id", user.id).maybeSingle(),
      supa.from("daily_streaks").select("date").eq("user_id", user.id).gte("date", since),
      supa
        .from("user_scores")
        .select("type, key, score, updated_at, meta")
        .eq("user_id", user.id)
        .neq("type", "grammar")
        .order("updated_at", { ascending: false })
        .limit(4),
    ])

  const dates = new Set((streakRes.data ?? []).map((r) => r.date as string))

  const unlockedTiers = normalizeUnlockedTiers(profileRes.data?.unlocked_tiers)
  const currentTier = [...TIER_ORDER].reverse().find((t) => unlockedTiers.includes(t)) ?? TIER_ORDER[0]
  const recentActivityPreview: RecentActivityItem[] = (recentRes.data ?? []).map((r) => {
    let title = r.key
    if (r.type === "listening_session") title = "Latihan mendengarkan"
    else if ((r.type === "modul" || r.type === "lesson" || r.type === "modul_quiz") && r.key.startsWith("module:")) {
      title = "Modul pembelajaran"
    } else if (["fc_session", "nada_session", "speaking_session", "tulis_session", "quiz"].includes(r.type) && /^\d+$/.test(r.key)) {
      title = `Deck #${r.key}`
    } else if (r.type === "kal" && r.key.toLowerCase().startsWith("k")) {
      title = `Kalimat — Level ${r.key.slice(1)}`
    } else if ((r.type === "cerita" || r.type === "cerita_quiz") && r.key.includes("-")) {
      title = r.key.replace(/-/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase())
    }

    return {
      key: title,
      typeLabel: TYPE_LABEL[r.type] ?? r.type,
      score: r.score,
      xp: r.type.startsWith("minigame_") ? null : calcXPForItem(r.type, r.score),
      timeAgo: timeAgo(r.updated_at ?? new Date().toISOString()),
    }
  })

  const recentActivityPromise: Promise<RecentActivityItem[]> = (async () => {
    const items = recentRes.data ?? []
    if (items.length === 0) return []

    // Kelompokkan key berdasarkan tipe untuk batch query
    const deckIds: number[] = []       // fc_session, nada_session, speaking_session, tulis_session, quiz
    const hanziKeys: string[] = []     // hanzi, kal (kalimat sekarang menggunakan hanzi_sets)
    const grammarKeys: string[] = []   // grammar
    const ceritaKeys: string[] = []    // cerita, cerita_quiz
    const moduleIds: string[] = []     // modul_quiz, lesson (key: "module:{id}")
    const listeningIds: string[] = []  // listening_session (key: "set:{id}")

    const FLASHCARD_TYPES = new Set(["fc_session", "nada_session", "speaking_session", "tulis_session", "quiz"])

    for (const r of items) {
      if (FLASHCARD_TYPES.has(r.type) && /^\d+$/.test(r.key)) deckIds.push(Number(r.key))
      else if (r.type === "hanzi" || r.type === "kal") hanziKeys.push(r.key)
      else if (r.type === "grammar") grammarKeys.push(r.key)
      else if (r.type === "cerita" || r.type === "cerita_quiz") ceritaKeys.push(r.key)
      else if (r.type === "listening_session") {
        listeningIds.push(r.key.startsWith("set:") ? r.key.slice(4) : r.key)
      } else if ((r.type === "modul" || r.type === "lesson" || r.type === "modul_quiz") && r.key.startsWith("module:")) {
        moduleIds.push(r.key.slice("module:".length))
      }
    }

    // Resolusi judul aktivitas dilakukan di latar belakang setelah statistik
    // utama siap, supaya query judul tidak menahan seluruh dashboard.
    const [deckRows, hanziRows, grammarRows, ceritaRows, moduleRows, listeningRows] = await Promise.all([
      deckIds.length > 0
        ? supa.from("flashcard_sets").select("id, title").in("id", deckIds)
        : Promise.resolve({ data: [] }),
      hanziKeys.length > 0
        ? supa.from("hanzi_sets").select("key, title").in("key", hanziKeys)
        : Promise.resolve({ data: [] }),
      grammarKeys.length > 0
        ? supa.from("grammar_patterns").select("key, title").in("key", grammarKeys)
        : Promise.resolve({ data: [] }),
      ceritaKeys.length > 0
        ? (supa as unknown as {
            from: (t: string) => {
              select: (c: string) => {
                in: (k: string, v: string[]) => Promise<{ data: { slug: string; title_id: string }[] | null }>
              }
            }
          })
            .from("stories")
            .select("slug, title_id")
            .in("slug", ceritaKeys)
            .then(({ data }) => ({
              data: (data ?? []).map((row) => ({ key: row.slug, title: row.title_id })),
            }))
        : Promise.resolve({ data: [] }),
      moduleIds.length > 0
        ? supa.from("modul_modules").select("id, title").in("id", moduleIds)
        : Promise.resolve({ data: [] }),
      listeningIds.length > 0
        ? (supa as unknown as { from: (t: string) => { select: (c: string) => { in: (k: string, v: string[]) => Promise<{ data: { id: string; title: string }[] | null }> } } })
            .from("listening_sets").select("id, title").in("id", listeningIds)
        : Promise.resolve({ data: [] as { id: string; title: string }[] }),
    ])

    const deckMap: Record<number, string> = {}
      ; (deckRows.data ?? []).forEach((d: { id: number; title: string }) => { deckMap[d.id] = d.title })

    const moduleMap: Record<string, string> = {}
      ; (moduleRows.data ?? []).forEach((m: { id: string; title: string }) => { moduleMap[m.id] = m.title })

    const listeningMap: Record<string, string> = {}
      ; (listeningRows.data ?? []).forEach((l: { id: string; title: string }) => { listeningMap[l.id] = l.title })

    const keyTitleMap: Record<string, string> = {}
    const mapRows = (rows: { data: { key: string; title: string }[] | null } | { data: [] }) => {
      ; (rows.data ?? []).forEach((r: { key: string; title: string }) => { keyTitleMap[r.key] = r.title })
    }
    mapRows(hanziRows as { data: { key: string; title: string }[] })
    mapRows(grammarRows as { data: { key: string; title: string }[] })
    mapRows(ceritaRows as { data: { key: string; title: string }[] })

    return items.map((r) => {
      let resolvedTitle: string
      if (r.type.startsWith("minigame_") && r.meta) {
        const meta = r.meta as { hsk_level?: number; stage?: number; stage_title?: string }
        const gameNames: Record<string, string> = {
          minigame_snake: "Ular Tebak Hanzi",
          minigame_match: "Cocokan Hanzi",
          minigame_speedrun: "Speedrun",
        }
        const gameName = gameNames[r.type] || r.type.replace("minigame_", "")
        const hskLevel = meta.hsk_level !== undefined ? `HSK ${meta.hsk_level}` : ""
        const stageNum = meta.stage !== undefined ? `Stage ${meta.stage + 1}` : ""
        resolvedTitle = [gameName, hskLevel, stageNum].filter(Boolean).join(" ")
      } else if (FLASHCARD_TYPES.has(r.type) && /^\d+$/.test(r.key)) {
        resolvedTitle = deckMap[Number(r.key)] ?? `Deck #${r.key}`
      } else if ((r.type === "modul" || r.type === "lesson" || r.type === "modul_quiz") && r.key.startsWith("module:")) {
        const modId = r.key.slice("module:".length)
        resolvedTitle = moduleMap[modId] ?? "Modul Pembelajaran"
      } else if (r.type === "listening_session") {
        const listenId = r.key.startsWith("set:") ? r.key.slice(4) : r.key
        resolvedTitle = listeningMap[listenId] ?? "Latihan mendengarkan"
      } else if (keyTitleMap[r.key]) {
        resolvedTitle = keyTitleMap[r.key]
      } else if (r.type === "kal" && r.key.toLowerCase().startsWith("k")) {
        resolvedTitle = `Kalimat — Level ${r.key.slice(1)}`
      } else if ((r.type === "cerita" || r.type === "cerita_quiz") && r.key.includes("-")) {
        resolvedTitle = r.key.replace(/-/g, " ").replace(/\b\w/g, (ch) => ch.toUpperCase())
      } else {
        resolvedTitle = r.key
      }
      const xp = calcXPForItem(r.type, r.score)
      const isMinigame = r.type.startsWith("minigame_")
      return {
        key: resolvedTitle,
        typeLabel: TYPE_LABEL[r.type] ?? r.type,
        score: r.score,
        xp: isMinigame ? null : xp,
        timeAgo: timeAgo(r.updated_at ?? new Date().toISOString()),
      }
    })
  })()

  const resolvedActivity = await recentActivityPromise.catch(() => recentActivityPreview)

  const result: DashboardStats = {
    displayName: profileRes.data?.display_name ?? user.email?.split("@")[0] ?? "Pelajar",
    streak: calcCurrentStreak(dates),
    bestStreak: calcBestStreak(dates),
    consistency: calcConsistency(dates),
    weekDots: buildWeekDots(dates),
    tier: currentTier,
    tierLabel: TIER_LABEL[currentTier],
    tierHsk: `HSK ${TIER_HSK[currentTier].join("–")}`,
    recentActivity: resolvedActivity,
  }

  // Cache the result
  try {
    localStorage.setItem(cacheKey, JSON.stringify({ data: result, timestamp: Date.now() }))
  } catch {
    // Ignore cache errors (e.g., quota exceeded)
  }

  return result
}
