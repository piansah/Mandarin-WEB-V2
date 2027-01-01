/**
 * USER PROFILE — level, titles, badges, avatar customization
 * 
 * Sistem progresi user berdasarkan XP (total_score dari RPC get_user_stats):
 * - Level 1-10: Pemula (0-999 XP)
 * - Level 11-20: Menengah (1000-4999 XP)
 * - Level 21-30: Lanjut (5000-14999 XP)
 * - Level 31-40: Master (15000-49999 XP)
 * - Level 41+: Fasih (50000+ XP)
 * 
 * Gelar (titles) diberikan berdasarkan level dan tier yang terbuka.
 * Badge diberikan berdasarkan pencapaian spesifik (streak, quiz, dll).
 */

import { createClient, getClientSessionUser } from "@/lib/supabase/browser"
import { localDateString, shiftDateString } from "@/lib/local-date"
import { TIER_ORDER, fetchUnlockedTiers, type Tier } from "@/lib/tier-unlock"
import { fetchHskVocabularyProgress } from "@/lib/hsk-vocabulary-progress"

export const TITLES = {
  pemula: [
    { level: 10, name: "Murid Luar" },
    { level: 20, name: "Peniti Goresan" },
    { level: 30, name: "Pelafal Pinyin" },
  ],
  aksara: [
    { level: 40, name: "Pengenal Hanzi" },
    { level: 50, name: "Penghimpun Aksara" },
  ],
  menengah: [
    { level: 60, name: "Murid Dalam" },
    { level: 70, name: "Penulis Muda" },
    { level: 80, name: "Pembaca Lentera" },
  ],
  lanjut: [
    { level: 90, name: "Peziarah Kuil" },
    { level: 100, name: "Perajut Kalimat" },
    { level: 120, name: "Penjelajah Naskah" },
  ],
  master: [
    { level: 150, name: "Penjaga Gerbang" },
    { level: 180, name: "Pengukir Hanzi" },
    { level: 200, name: "Pendekar Kitab" },
    { level: 250, name: "Penyimak Awan" },
    { level: 300, name: "Cendekia Giok" },
  ],
  fasih: [
    { level: 350, name: "Penjaga Pustaka" },
    { level: 400, name: "Tetua Muda" },
    { level: 450, name: "Pendeta Bahasa" },
    { level: 500, name: "Master Kuil" },
    { level: 550, name: "Panglima Hanzi" },
    { level: 600, name: "Penguasa Aksara" },
    { level: 650, name: "Pertapa Giok" },
    { level: 700, name: "Tetua Agung" },
    { level: 750, name: "Penutur Langit" },
    { level: 800, name: "Jiwa Naga Giok" },
    { level: 850, name: "Maharaja Aksara" },
    { level: 900, name: "Kaisar Bahasa" },
    { level: 950, name: "Sovereign Mandarin" },
    { level: 999, name: "Mahaguru Kuil Giok" },
  ],
} as const

export const BADGES = {
  streak_7: { name: "Streak 7 Hari", description: "Belajar 7 hari berturut-turut", image: "/badge/streak/7_hari.png?v=20261231-3" },
  streak_14: { name: "Streak 14 Hari", description: "Belajar 14 hari berturut-turut", image: "/badge/streak/14_hari.png?v=20261231-3" },
  streak_30: { name: "Streak 30 Hari", description: "Belajar 30 hari berturut-turut", image: "/badge/streak/30_hari.png?v=20261231-3" },
  streak_90: { name: "Streak 90 Hari", description: "Belajar 90 hari berturut-turut", image: "/badge/streak/90_hari.png?v=20261231-3" },
  streak_180: { name: "Streak 180 Hari", description: "Belajar 180 hari berturut-turut", image: "/badge/streak/180_hari.png?v=20261231-3" },
  streak_360: { name: "Streak 360 Hari", description: "Belajar 360 hari berturut-turut", image: "/badge/streak/360_hari.png?v=20261231-3" },
  quiz_deck_5: { name: "5 Quiz Deck", description: "Menyelesaikan quiz pada 5 deck berbeda", image: "/badge/quiz%20deck%20selesai/quiz_deck_5.png?v=20261231-3" },
  quiz_deck_10: { name: "10 Quiz Deck", description: "Menyelesaikan quiz pada 10 deck berbeda", image: "/badge/quiz%20deck%20selesai/quiz_deck_10.png?v=20261231-3" },
  quiz_deck_50: { name: "50 Quiz Deck", description: "Menyelesaikan quiz pada 50 deck berbeda", image: "/badge/quiz%20deck%20selesai/quiz_deck_50.png?v=20261231-3" },
  quiz_deck_100: { name: "100 Quiz Deck", description: "Menyelesaikan quiz pada 100 deck berbeda", image: "/badge/quiz%20deck%20selesai/quiz_deck_100.png?v=20261231-3" },
  quiz_deck_200: { name: "200 Quiz Deck", description: "Menyelesaikan quiz pada 200 deck berbeda", image: "/badge/quiz%20deck%20selesai/quiz_deck_200.png?v=20261231-3" },
  quiz_deck_250: { name: "250 Quiz Deck", description: "Menyelesaikan quiz pada 250 deck berbeda", image: "/badge/quiz%20deck%20selesai/quiz_deck_250.png?v=20261231-3" },
  quiz_deck_perfect_1: { name: "1 Quiz Sempurna", description: "Meraih nilai 100% pada 1 deck", image: "/badge/quiz%20deck%20sempurna/1_quiz_sempurna.png?v=20261231-3" },
  quiz_deck_perfect_5: { name: "5 Quiz Sempurna", description: "Meraih nilai 100% pada 5 deck berbeda", image: "/badge/quiz%20deck%20sempurna/5_quiz_sempurna.png?v=20261231-3" },
  quiz_deck_perfect_10: { name: "10 Quiz Sempurna", description: "Meraih nilai 100% pada 10 deck berbeda", image: "/badge/quiz%20deck%20sempurna/10_quiz_sempurna.png?v=20261231-3" },
  quiz_deck_perfect_25: { name: "25 Quiz Sempurna", description: "Meraih nilai 100% pada 25 deck berbeda", image: "/badge/quiz%20deck%20sempurna/25_quiz_sempurna.png?v=20261231-3" },
  quiz_deck_perfect_50: { name: "50 Quiz Sempurna", description: "Meraih nilai 100% pada 50 deck berbeda", image: "/badge/quiz%20deck%20sempurna/50_quiz_sempurna.png?v=20261231-3" },
  quiz_deck_perfect_100: { name: "100 Quiz Sempurna", description: "Meraih nilai 100% pada 100 deck berbeda", image: "/badge/quiz%20deck%20sempurna/100_quiz_sempurna.png?v=20261231-3" },
  module_pemula: { name: "Modul Pemula", description: "Menyelesaikan seluruh modul dan quiz HSK 1", image: "/badge/modul/modul_pemula.png?v=20261231-3" },
  module_menengah: { name: "Modul Menengah", description: "Menyelesaikan seluruh modul dan quiz HSK 2", image: "/badge/modul/modul_menengah.png?v=20261231-3" },
  module_lanjut: { name: "Modul Lanjut", description: "Menyelesaikan seluruh modul dan quiz HSK 3", image: "/badge/modul/modul_lanjut.png?v=20261231-3" },
  module_fasih: { name: "Modul Fasih", description: "Menyelesaikan seluruh modul dan quiz HSK 4", image: "/badge/modul/modul_fasih.png?v=20261231-3" },
  module_master: { name: "Modul Master", description: "Menyelesaikan seluruh modul dan quiz HSK 5", image: "/badge/modul/modul_master.png?v=20261231-3" },
  module_maestro: { name: "Modul Maestro", description: "Menyelesaikan seluruh modul dan quiz HSK 6", image: "/badge/modul/modul_maestro.png?v=20261231-3" },
  vocabulary_50: { name: "50 Kosakata", description: "Menguasai 50 kosakata", image: "/badge/kata/vocabulary_50.png?v=20261231-3" },
  vocabulary_100: { name: "100 Kosakata", description: "Menguasai 100 kosakata", image: "/badge/kata/vocabulary_100.png?v=20261231-3" },
  vocabulary_500: { name: "500 Kosakata", description: "Menguasai 500 kosakata", image: "/badge/kata/vocabulary_500.png?v=20261231-3" },
  vocabulary_1000: { name: "1.000 Kosakata", description: "Menguasai 1.000 kosakata", image: "/badge/kata/vocabulary_1000.png?v=20261231-3" },
  vocabulary_2000: { name: "2.000 Kosakata", description: "Menguasai 2.000 kosakata", image: "/badge/kata/vocabulary_2000.png?v=20261231-3" },
  vocabulary_5000: { name: "5.000 Kosakata", description: "Menguasai 5.000 kosakata", image: "/badge/kata/vocabulary_5000.png?v=20261231-3" },
  tier_murid_baru: { name: "Murid Baru", description: "Menyelesaikan Modul & Kosakata HSK 1", image: "/badge/tier/murid_baru.png?v=20261231-3" },
  tier_pelajar_aksara: { name: "Pelajar Aksara", description: "Menyelesaikan Modul & Kosakata HSK 2", image: "/badge/tier/pelajar_aksara.png?v=20261231-3" },
  tier_perajut_kalimat: { name: "Perajut Kalimat", description: "Menyelesaikan Modul & Kosakata HSK 3", image: "/badge/tier/perajut_kalimat.png?v=20261231-3" },
  tier_penutur_mahir: { name: "Penutur Mahir", description: "Menyelesaikan Modul & Kosakata HSK 4", image: "/badge/tier/penutur_mahir.png?v=20261231-3" },
  tier_cendekia_hanzi: { name: "Cendekia Hanzi", description: "Menyelesaikan Modul & Kosakata HSK 5", image: "/badge/tier/cendekia_hanzi.png?v=20261231-3" },
  tier_master_mandarin: { name: "Master Mandarin", description: "Menyelesaikan Modul & Kosakata HSK 6", image: "/badge/tier/master_mandarin.png?v=20261231-3" },
} as const

export type BadgeKey = keyof typeof BADGES
export type TitleTier = keyof typeof TITLES

export const BADGE_GROUPS: { title: string; badges: BadgeKey[] }[] = [
  { title: "Streak", badges: ["streak_7", "streak_14", "streak_30", "streak_90", "streak_180", "streak_360"] },
  { title: "Quiz Deck", badges: ["quiz_deck_5", "quiz_deck_10", "quiz_deck_50", "quiz_deck_100", "quiz_deck_200", "quiz_deck_250"] },
  { title: "Quiz Sempurna", badges: ["quiz_deck_perfect_1", "quiz_deck_perfect_5", "quiz_deck_perfect_10", "quiz_deck_perfect_25", "quiz_deck_perfect_50", "quiz_deck_perfect_100"] },
  { title: "Penyelesaian Modul", badges: ["module_pemula", "module_menengah", "module_lanjut", "module_fasih", "module_master", "module_maestro"] },
  { title: "Kosakata Dikuasai", badges: ["vocabulary_50", "vocabulary_100", "vocabulary_500", "vocabulary_1000", "vocabulary_2000", "vocabulary_5000"] },
  { title: "Tier", badges: ["tier_murid_baru", "tier_pelajar_aksara", "tier_perajut_kalimat", "tier_penutur_mahir", "tier_cendekia_hanzi", "tier_master_mandarin"] },
]

export interface UserProfile {
  userId: string
  displayName: string
  email: string | null
  customAvatarUrl: string | null
  totalScore: number
  level: number
  title: string
  unlockedTiers: Tier[]
  badges: BadgeKey[]
  streak: number
  bestStreak: number
  wordsMastered: number
  wordsLearned: number
  quizCompleted: number
}

export function calculateLevel(xp: number): number {
  if (xp < 1000) return Math.min(10, Math.floor(xp / 100) + 1)
  if (xp < 5000) return Math.min(20, Math.floor((xp - 1000) / 400) + 11)
  if (xp < 15000) return Math.min(30, Math.floor((xp - 5000) / 1000) + 21)
  if (xp < 50000) return Math.min(40, Math.floor((xp - 15000) / 3500) + 31)
  if (xp < 150000) return Math.min(100, Math.floor((xp - 50000) / 10000) + 41)
  if (xp < 500000) return Math.min(300, Math.floor((xp - 150000) / 5000) + 101)
  if (xp < 1500000) return Math.min(500, Math.floor((xp - 500000) / 2500) + 301)
  if (xp < 5000000) return Math.min(700, Math.floor((xp - 1500000) / 1000) + 501)
  return Math.min(999, Math.floor((xp - 5000000) / 500) + 701)
}

export function getTitleForLevel(level: number, unlockedTiers: Tier[]): string {
  // Cari tier yang mencakup level user saat ini
  // Bukan tier tertinggi yang terbuka, tapi tier yang sesuai dengan level
  for (const tier of TIER_ORDER) {
    if (!unlockedTiers.includes(tier)) continue
    
    const tierTitles = TITLES[tier]
    if (!tierTitles) continue
    
    // Cari gelar dari tier ini yang sesuai level
    for (let i = tierTitles.length - 1; i >= 0; i--) {
      if (level >= tierTitles[i].level) {
        return tierTitles[i].name
      }
    }
  }
  
  // Fallback ke tier pemula jika tidak ada yang match
  const pemulaTitles = TITLES.pemula
  for (let i = pemulaTitles.length - 1; i >= 0; i--) {
    if (level >= pemulaTitles[i].level) {
      return pemulaTitles[i].name
    }
  }
  return pemulaTitles[0]?.name || "Murid Luar"
}

function getHighestUnlockedTier(tiers: Tier[]): Tier {
  for (let i = TIER_ORDER.length - 1; i >= 0; i--) {
    if (tiers.includes(TIER_ORDER[i])) return TIER_ORDER[i]
  }
  return "pemula"
}

const QUIZ_DECK_MILESTONES = [5, 10, 50, 100, 200, 250] as const
const PERFECT_QUIZ_MILESTONES = [1, 5, 10, 25, 50, 100] as const
const VOCABULARY_MILESTONES = [50, 100, 500, 1000, 2000, 5000] as const
const STREAK_MILESTONES = [7, 14, 30, 90, 180, 360] as const
const MODULE_BADGE_BY_HSK = [
  "module_pemula",
  "module_menengah",
  "module_lanjut",
  "module_fasih",
  "module_master",
  "module_maestro",
] as const satisfies readonly BadgeKey[]

function addReachedMilestones(
  badges: BadgeKey[],
  count: number,
  milestones: readonly number[],
  keys: readonly BadgeKey[],
) {
  milestones.forEach((milestone, index) => {
    const key = keys[index]
    if (count >= milestone && key) badges.push(key)
  })
}

function calculateBadges(input: {
  bestStreak: number
  completedDeckCount: number
  perfectDeckCount: number
  wordsMastered: number
  completedModuleBadges: BadgeKey[]
  completedVocabLevels: number[]
}): BadgeKey[] {
  const badges: BadgeKey[] = []
  addReachedMilestones(badges, input.bestStreak, STREAK_MILESTONES,
    ["streak_7", "streak_14", "streak_30", "streak_90", "streak_180", "streak_360"])
  addReachedMilestones(badges, input.completedDeckCount, QUIZ_DECK_MILESTONES,
    ["quiz_deck_5", "quiz_deck_10", "quiz_deck_50", "quiz_deck_100", "quiz_deck_200", "quiz_deck_250"])
  addReachedMilestones(badges, input.perfectDeckCount, PERFECT_QUIZ_MILESTONES,
    ["quiz_deck_perfect_1", "quiz_deck_perfect_5", "quiz_deck_perfect_10", "quiz_deck_perfect_25", "quiz_deck_perfect_50", "quiz_deck_perfect_100"])
  badges.push(...input.completedModuleBadges)
  addReachedMilestones(badges, input.wordsMastered, VOCABULARY_MILESTONES,
    ["vocabulary_50", "vocabulary_100", "vocabulary_500", "vocabulary_1000", "vocabulary_2000", "vocabulary_5000"])

  const hasModule = (badge: BadgeKey) => input.completedModuleBadges.includes(badge)
  const hasVocab = (level: number) => input.completedVocabLevels.includes(level)

  if (hasModule("module_pemula") && hasVocab(1)) badges.push("tier_murid_baru")
  if (hasModule("module_menengah") && hasVocab(2)) badges.push("tier_pelajar_aksara")
  if (hasModule("module_lanjut") && hasVocab(3)) badges.push("tier_perajut_kalimat")
  if (hasModule("module_fasih") && hasVocab(4)) badges.push("tier_penutur_mahir")
  if (hasModule("module_master") && hasVocab(5)) badges.push("tier_cendekia_hanzi")
  if (hasModule("module_maestro") && hasVocab(6)) badges.push("tier_master_mandarin")
  return badges
}

async function fetchMasteredVocabularyCount(
  supa: ReturnType<typeof createClient>,
  userId: string,
): Promise<number> {
  const masteredCardIds = new Set<string>()
  const pageSize = 1000

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supa
      .from("user_card_progress")
      .select("card_id, srs_level, last_quality")
      .eq("user_id", userId)
      .order("card_id", { ascending: true })
      .range(from, from + pageSize - 1)
    if (error) return 0

    for (const card of data ?? []) {
      const mastered = card.last_quality !== null && card.last_quality !== undefined
        ? card.last_quality === 4 || card.last_quality === 5
        : card.srs_level >= 1
      if (mastered) masteredCardIds.add(String(card.card_id))
    }
    if (!data || data.length < pageSize) break
  }

  return masteredCardIds.size
}

async function fetchQuizDeckScores(
  supa: ReturnType<typeof createClient>,
  userId: string,
): Promise<{ key: string; score: number }[]> {
  const rows: { key: string; score: number }[] = []
  const pageSize = 1000

  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supa
      .from("user_scores")
      .select("key, score")
      .eq("user_id", userId)
      .eq("type", "quiz")
      .order("key", { ascending: true })
      .range(from, from + pageSize - 1)
    if (error) return []

    rows.push(...(data ?? []))
    if (!data || data.length < pageSize) break
  }

  return rows
}

async function fetchCompletedModuleBadges(
  supa: ReturnType<typeof createClient>,
  userId: string,
): Promise<BadgeKey[]> {
  const [levelsRes, modulesRes, progressRes, quizScoresRes] = await Promise.all([
    supa.from("modul_levels").select("id, code"),
    supa.from("modul_modules").select("id, level_id, has_quiz").eq("is_published", true),
    supa.from("modul_user_module_progress").select("module_id, status").eq("user_id", userId),
    supa.from("user_scores").select("key, score").eq("user_id", userId).eq("type", "modul_quiz"),
  ])

  if (levelsRes.error || modulesRes.error || progressRes.error || quizScoresRes.error) return []

  const hskByLevelId = new Map<string, number>()
  for (const level of levelsRes.data ?? []) {
    const match = level.code.match(/hsk\s*[-_]?\s*(\d+)/i)
    if (match) hskByLevelId.set(level.id, Number(match[1]))
  }
  const completedModuleIds = new Set(
    (progressRes.data ?? []).filter((row) => row.status === "completed").map((row) => row.module_id),
  )
  const quizScoreByModuleId = new Map<string, number>()
  for (const row of quizScoresRes.data ?? []) {
    const match = row.key.match(/^module:(.+)$/)
    if (match) quizScoreByModuleId.set(match[1], row.score)
  }
  const badges: BadgeKey[] = []
  for (let hsk = 1; hsk <= 6; hsk++) {
    const modules = (modulesRes.data ?? []).filter((module) => hskByLevelId.get(module.level_id) === hsk)
    if (modules.length === 0) continue

    const allModulesComplete = modules.every((module) => {
      if (!completedModuleIds.has(module.id)) return false
      if (!module.has_quiz) return true

      const bestScore = quizScoreByModuleId.get(module.id)
      // fetchModuleQuiz saat ini memakai nilai lulus 70%.
      return bestScore !== undefined && bestScore >= 70
    })
    if (allModulesComplete) badges.push(MODULE_BADGE_BY_HSK[hsk - 1])
  }

  return badges
}

export async function fetchUserProfile(): Promise<UserProfile | null> {
  const supa = createClient()
  const user = await getClientSessionUser(supa)
  if (!user) return null

  const [profileRes, statsRpcRes, streakRes, wordsMastered, hskProgress, quizCountRes, unlockedTiers, deckRes, quizScores, completedModuleBadges] =
    await Promise.all([
      supa.from("user_profile").select("display_name, custom_avatar_url").eq("user_id", user.id).maybeSingle(),
      supa.rpc("get_user_stats"),
      supa.from("daily_streaks").select("date").eq("user_id", user.id).gte("date", shiftDateString(localDateString(), -400)),
      fetchMasteredVocabularyCount(supa, user.id),
      fetchHskVocabularyProgress(supa, user.id),
      supa.from("user_scores").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("type", "quiz"),
      fetchUnlockedTiers(),
      supa.from("flashcard_sets").select("id, hsk_level").eq("is_default", true).not("hsk_level", "is", null),
      fetchQuizDeckScores(supa, user.id),
      fetchCompletedModuleBadges(supa, user.id),
    ])

  // Handle different response formats from Supabase RPC
  const xpData = (statsRpcRes.data ?? statsRpcRes ?? {}) as { xp?: number; totalScore?: number }
  const totalScore = xpData.xp ?? xpData.totalScore ?? 0
  const level = calculateLevel(totalScore)
  const dates = new Set((streakRes.data ?? []).map((r) => r.date as string))
  
  const streak = (() => {
    const today = localDateString()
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
  })()

  const bestStreak = (() => {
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
  })()

  // Count only HSK cards with a saved rating, matching the four rating totals.
  const wordsLearned = hskProgress.learned
  const quizCompleted = quizCountRes.count ?? 0
  const defaultDeckIds = new Set((deckRes.data ?? []).map((deck) => deck.id))
  const completedDeckIds = new Set<number>()
  const perfectDeckIds = new Set<number>()
  for (const row of quizScores) {
    const deckId = Number(row.key)
    if (!Number.isSafeInteger(deckId) || !defaultDeckIds.has(deckId)) continue
    if (row.score >= 80) completedDeckIds.add(deckId)
    if (row.score >= 100) perfectDeckIds.add(deckId)
  }
  return {
    userId: user.id,
    displayName: profileRes.data?.display_name ?? user.email?.split("@")[0] ?? "Pelajar",
    email: user.email ?? null,
    customAvatarUrl: profileRes.data?.custom_avatar_url ?? null,
    totalScore,
    level,
    title: getTitleForLevel(level, unlockedTiers),
    unlockedTiers,
    badges: calculateBadges({
      bestStreak,
      completedDeckCount: completedDeckIds.size,
      perfectDeckCount: perfectDeckIds.size,
      wordsMastered,
      completedModuleBadges,
      completedVocabLevels: [1, 2, 3, 4, 5, 6].filter((level) => {
        const total = hskProgress.totalByLevel.get(level) ?? 0
        const learned = hskProgress.learnedByLevel.get(level) ?? 0
        return total > 0 && learned >= total
      }),
    }),
    streak,
    bestStreak,
    wordsMastered,
    wordsLearned,
    quizCompleted,
  }
}

export async function updateProfileName(name: string): Promise<{ error: string | null }> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return { error: "Belum login" }

  const { error } = await supa
    .from("user_profile")
    .upsert(
      { user_id: user.id, display_name: name, updated_at: new Date().toISOString() },
      { onConflict: "user_id" },
    )
  return { error: error?.message ?? null }
}

export async function uploadAvatarPhoto(
  file: File
): Promise<{ url: string | null; error: string | null }> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return { url: null, error: "Belum login" }

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "jpg"
  const path = `${user.id}/profile.${ext}`

  // Upload (upsert agar foto lama langsung tertimpa)
  const { error: uploadError } = await supa.storage
    .from("avatars")
    .upload(path, file, { upsert: true, contentType: file.type })

  if (uploadError) return { url: null, error: uploadError.message }

  const { data: urlData } = supa.storage.from("avatars").getPublicUrl(path)
  // Tambahkan cache-busting agar browser tidak pakai foto lama
  const cacheBustedUrl = `${urlData.publicUrl}?t=${Date.now()}`

  const { data: updatedProfile, error: updateError } = await supa
    .from("user_profile")
    .update({ custom_avatar_url: cacheBustedUrl, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .select("user_id")
    .maybeSingle()

  if (updateError) return { url: null, error: updateError.message }
  if (!updatedProfile) {
    const { error: insertError } = await supa.from("user_profile").insert({
      user_id: user.id,
      custom_avatar_url: cacheBustedUrl,
      updated_at: new Date().toISOString(),
    })
    if (insertError) return { url: null, error: insertError.message }
  }
  return { url: cacheBustedUrl, error: null }
}
