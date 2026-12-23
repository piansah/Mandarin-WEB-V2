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

import { createClient } from "@/lib/supabase/browser"
import { localDateString, shiftDateString } from "@/lib/local-date"
import { TIER_ORDER, fetchUnlockedTiers, tierForHSK, type Tier } from "@/lib/tier-unlock"
import { fetchHskVocabularyProgress } from "@/lib/hsk-vocabulary-progress"

export const TITLES = {
  pemula: [
    { level: 1, name: "Pemula Mandarin" },
    { level: 3, name: "Penjelajah Hanzi" },
    { level: 5, name: "Pecinta Kata" },
    { level: 8, name: "Siswa Setia" },
    { level: 10, name: "Siap Lanjut" },
  ],
  menengah: [
    { level: 11, name: "Murid Menengah" },
    { level: 13, name: "Penguasa Kosakata" },
    { level: 15, name: "Ahli Kalimat" },
    { level: 18, name: "Pendekar HSK" },
    { level: 20, name: "Siap Maju" },
  ],
  lanjut: [
    { level: 21, name: "Siswa Lanjut" },
    { level: 23, name: "Penyimak Dewa" },
    { level: 25, name: "Master Pinyin" },
    { level: 28, name: "Juara Kuis" },
    { level: 30, name: "Siap Naik" },
  ],
  master: [
    { level: 31, name: "Master Mandarin" },
    { level: 33, name: "Raja Hanzi" },
    { level: 35, name: "Dewa Kuis" },
    { level: 38, name: "Legenda Streak" },
    { level: 40, name: "Siap Tingkat Akhir" },
  ],
  fasih: [
    { level: 41, name: "Siswa Fasih" },
    { level: 45, name: "Penutur Asli" },
    { level: 50, name: "Dewa Mandarin" },
    { level: 60, name: "Legenda Abadi" },
    { level: 100, name: "Mahaguru" },
  ],
} as const

export const BADGES = {
  streak_7: { name: "Streak 7 Hari", description: "Belajar 7 hari berturut-turut", image: "/badge/streak/7_hari.png" },
  streak_14: { name: "Streak 14 Hari", description: "Belajar 14 hari berturut-turut", image: "/badge/streak/14_hari.png" },
  streak_1_month: { name: "Streak 1 Bulan", description: "Belajar 30 hari berturut-turut", image: "/badge/streak/1_bulan.png" },
  quiz_deck_10: { name: "10 Quiz Deck", description: "Menyelesaikan quiz pada 10 deck berbeda", image: "/badge/quiz%20deck/quiz_deck_10.png" },
  quiz_deck_50: { name: "50 Quiz Deck", description: "Menyelesaikan quiz pada 50 deck berbeda", image: "/badge/quiz%20deck/quiz_deck_50.png" },
  quiz_deck_100: { name: "100 Quiz Deck", description: "Menyelesaikan quiz pada 100 deck berbeda", image: "/badge/quiz%20deck/quiz_deck_100.png" },
  quiz_deck_200: { name: "200 Quiz Deck", description: "Menyelesaikan quiz pada 200 deck berbeda", image: "/badge/quiz%20deck/quiz_deck_200.png" },
  quiz_deck_250: { name: "250 Quiz Deck", description: "Menyelesaikan quiz pada 250 deck berbeda", image: "/badge/quiz%20deck/quiz_deck_250.png" },
  quiz_deck_perfect_1: { name: "1 Quiz Sempurna", description: "Meraih nilai 100% pada 1 deck", image: "/badge/quiz%20deck/1_quiz_sempurna.png" },
  quiz_deck_perfect_5: { name: "5 Quiz Sempurna", description: "Meraih nilai 100% pada 5 deck berbeda", image: "/badge/quiz%20deck/5_quiz_sempurna.png" },
  quiz_deck_perfect_10: { name: "10 Quiz Sempurna", description: "Meraih nilai 100% pada 10 deck berbeda", image: "/badge/quiz%20deck/10_quiz_sempurna.png" },
  quiz_deck_perfect_25: { name: "25 Quiz Sempurna", description: "Meraih nilai 100% pada 25 deck berbeda", image: "/badge/quiz%20deck/25_quiz_sempurna.png" },
  quiz_deck_perfect_50: { name: "50 Quiz Sempurna", description: "Meraih nilai 100% pada 50 deck berbeda", image: "/badge/quiz%20deck/50_quiz_sempurna.png" },
  module_pemula: { name: "Modul Pemula", description: "Menyelesaikan seluruh modul dan quiz HSK 1", image: "/badge/modul/modul_pemula.png" },
  module_menengah: { name: "Modul Menengah", description: "Menyelesaikan seluruh modul dan quiz HSK 2", image: "/badge/modul/modul_menengah.png" },
  module_lanjut: { name: "Modul Lanjut", description: "Menyelesaikan seluruh modul dan quiz HSK 3", image: "/badge/modul/modul_lanjut.png" },
  module_fasih: { name: "Modul Fasih", description: "Menyelesaikan seluruh modul dan quiz HSK 4", image: "/badge/modul/modul_fasih.png" },
  module_master: { name: "Modul Master", description: "Menyelesaikan seluruh modul dan quiz HSK 5", image: "/badge/modul/modul_master.png" },
  module_maestro: { name: "Modul Maestro", description: "Menyelesaikan seluruh modul dan quiz HSK 6", image: "/badge/modul/modul_maestro.png" },
  vocabulary_100: { name: "100 Kosakata", description: "Menguasai 100 kosakata", image: "/badge/kata/vocabulary_100.png" },
  vocabulary_500: { name: "500 Kosakata", description: "Menguasai 500 kosakata", image: "/badge/kata/vocabulary_500.png" },
  vocabulary_1000: { name: "1.000 Kosakata", description: "Menguasai 1.000 kosakata", image: "/badge/kata/vocabulary_1000.png" },
  vocabulary_2000: { name: "2.000 Kosakata", description: "Menguasai 2.000 kosakata", image: "/badge/kata/vocabulary_2000.png" },
  vocabulary_5000: { name: "5.000 Kosakata", description: "Menguasai 5.000 kosakata", image: "/badge/kata/vocabulary_5000.png" },
  tier_murid_baru: { name: "Murid Baru", description: "Membuka tier Murid Baru", image: "/badge/tier/murid_baru.png" },
  tier_penjejak_awan: { name: "Penjejak Awan", description: "Membuka tier Penjejak Awan", image: "/badge/tier/penjejak_awan.png" },
  tier_cendekia_giok: { name: "Cendekia Giok", description: "Membuka tier Cendekia Giok", image: "/badge/tier/cendekia_giok.png" },
  tier_master_hanzi: { name: "Master Hanzi", description: "Membuka tier Master Hanzi", image: "/badge/tier/master_hanzi.png" },
  tier_maestro_mandarin: { name: "Maestro Mandarin", description: "Membuka tier Maestro Mandarin", image: "/badge/tier/maestro_mandarin.png" },
} as const

export type BadgeKey = keyof typeof BADGES
export type TitleTier = keyof typeof TITLES

export const BADGE_GROUPS: { title: string; badges: BadgeKey[] }[] = [
  { title: "Streak", badges: ["streak_7", "streak_14", "streak_1_month"] },
  { title: "Quiz Deck", badges: ["quiz_deck_10", "quiz_deck_50", "quiz_deck_100", "quiz_deck_200", "quiz_deck_250"] },
  { title: "Quiz Sempurna", badges: ["quiz_deck_perfect_1", "quiz_deck_perfect_5", "quiz_deck_perfect_10", "quiz_deck_perfect_25", "quiz_deck_perfect_50"] },
  { title: "Penyelesaian Modul", badges: ["module_pemula", "module_menengah", "module_lanjut", "module_fasih", "module_master", "module_maestro"] },
  { title: "Kosakata Dikuasai", badges: ["vocabulary_100", "vocabulary_500", "vocabulary_1000", "vocabulary_2000", "vocabulary_5000"] },
  { title: "Tier", badges: ["tier_murid_baru", "tier_penjejak_awan", "tier_cendekia_giok", "tier_master_hanzi", "tier_maestro_mandarin"] },
]

export interface UserProfile {
  userId: string
  displayName: string
  email: string | null
  avatar: string | null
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
  unlockedAvatarIds: string[]
}

export interface AvatarOption {
  id: string
  emoji: string
  name: string
  title: string
  watermark: string
  tier: Tier
  hskLevel: number
}

export const AVATAR_OPTIONS: AvatarOption[] = [
  { id: "dragon", emoji: "🐉", name: "Naga", title: "Legenda Abadi", watermark: "永", tier: "fasih", hskLevel: 6 },
  { id: "bear", emoji: "🐻", name: "Beruang", title: "Legenda Streak", watermark: "连", tier: "master", hskLevel: 5 },
  { id: "panda", emoji: "🐼", name: "Panda", title: "Master Pinyin", watermark: "音", tier: "lanjut", hskLevel: 4 },
  { id: "owl", emoji: "🦉", name: "Burung Hantu", title: "Pendekar HSK", watermark: "武", tier: "lanjut", hskLevel: 4 },
  { id: "fox", emoji: "🦊", name: "Rubah", title: "Penguasa Kosakata", watermark: "词", tier: "menengah", hskLevel: 3 },
  { id: "dog", emoji: "🐶", name: "Anjing", title: "Penjelajah Hanzi", watermark: "汉", tier: "menengah", hskLevel: 3 },
  { id: "cat", emoji: "🐱", name: "Kucing", title: "Pecinta Kata", watermark: "爱", tier: "pemula", hskLevel: 2 },
  { id: "rabbit", emoji: "🐰", name: "Kelinci", title: "Siswa Setia", watermark: "忠", tier: "pemula", hskLevel: 2 },
  { id: "hamster", emoji: "🐹", name: "Hamster", title: "Sahabat Mandarin", watermark: "友", tier: "pemula", hskLevel: 1 },
  { id: "default", emoji: "👤", name: "Pemula", title: "Pemula Mandarin", watermark: "初", tier: "pemula", hskLevel: 1 },
]

/**
 * Gelar dibuka mengikuti HSK dan progres deck yang benar-benar tersedia.
 * Untuk HSK 1–4, gelar pertama terbuka di tengah deck dan gelar kedua setelah
 * semua deck level itu terbuka. HSK 5–6 memiliki satu gelar yang terbuka saat
 * semua deck pada levelnya terbuka. HSK 2+ menunggu level sebelumnya selesai.
 */
export function getUnlockedAvatarIds(
  decks: { id: number; hsk_level: number | null }[],
  quizScores: { key: string; score: number | null }[],
  unlockedTiers: Tier[],
): string[] {
  const passedDeckIds = new Set(
    quizScores
      .filter((score) => (score.score ?? 0) >= 80)
      .map((score) => Number(score.key))
      .filter(Number.isFinite),
  )
  const unlockedIds = new Set<string>()
  let previousHskCompleted = true

  for (let hsk = 1; hsk <= 6; hsk++) {
    const levelDecks = decks
      .filter((deck) => deck.hsk_level === hsk)
      .sort((a, b) => a.id - b.id)
    const tierUnlocked = unlockedTiers.includes(tierForHSK(hsk))
    if (levelDecks.length === 0 || !tierUnlocked || !previousHskCompleted) {
      previousHskCompleted = false
      continue
    }

    let completedDecks = 0
    for (const deck of levelDecks) {
      if (!passedDeckIds.has(deck.id)) break
      completedDecks++
    }
    const openDecks = Math.min(levelDecks.length, completedDecks + 1)
    const levelAvatars = AVATAR_OPTIONS
      .filter((option) => option.hskLevel === hsk)
      .reverse()
    const milestones = levelAvatars.length === 1
      ? [levelDecks.length]
      : [Math.ceil(levelDecks.length / 2), levelDecks.length]

    levelAvatars.forEach((option, index) => {
      if (openDecks >= milestones[index]) unlockedIds.add(option.id)
    })
    previousHskCompleted = completedDecks === levelDecks.length
  }

  return [...unlockedIds]
}

function calculateLevel(xp: number): number {
  if (xp < 1000) return Math.min(10, Math.floor(xp / 100) + 1)
  if (xp < 5000) return Math.min(20, Math.floor((xp - 1000) / 400) + 11)
  if (xp < 15000) return Math.min(30, Math.floor((xp - 5000) / 1000) + 21)
  if (xp < 50000) return Math.min(40, Math.floor((xp - 15000) / 3500) + 31)
  return Math.min(100, Math.floor((xp - 50000) / 10000) + 41)
}

function getTitleForLevel(level: number, unlockedTiers: Tier[]): string {
  const highestTier = getHighestUnlockedTier(unlockedTiers)
  const tierTitles = TITLES[highestTier] || TITLES.pemula
  
  for (let i = tierTitles.length - 1; i >= 0; i--) {
    if (level >= tierTitles[i].level) {
      return tierTitles[i].name
    }
  }
  return tierTitles[0]?.name || "Pemula Mandarin"
}

function getHighestUnlockedTier(tiers: Tier[]): Tier {
  for (let i = TIER_ORDER.length - 1; i >= 0; i--) {
    if (tiers.includes(TIER_ORDER[i])) return TIER_ORDER[i]
  }
  return "pemula"
}

const QUIZ_DECK_MILESTONES = [10, 50, 100, 200, 250] as const
const PERFECT_QUIZ_MILESTONES = [1, 5, 10, 25, 50] as const
const VOCABULARY_MILESTONES = [100, 500, 1000, 2000, 5000] as const
const STREAK_MILESTONES = [7, 14, 30] as const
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
  unlockedTiers: Tier[]
}): BadgeKey[] {
  const badges: BadgeKey[] = []
  addReachedMilestones(badges, input.bestStreak, STREAK_MILESTONES,
    ["streak_7", "streak_14", "streak_1_month"])
  addReachedMilestones(badges, input.completedDeckCount, QUIZ_DECK_MILESTONES,
    ["quiz_deck_10", "quiz_deck_50", "quiz_deck_100", "quiz_deck_200", "quiz_deck_250"])
  addReachedMilestones(badges, input.perfectDeckCount, PERFECT_QUIZ_MILESTONES,
    ["quiz_deck_perfect_1", "quiz_deck_perfect_5", "quiz_deck_perfect_10", "quiz_deck_perfect_25", "quiz_deck_perfect_50"])
  badges.push(...input.completedModuleBadges)
  addReachedMilestones(badges, input.wordsMastered, VOCABULARY_MILESTONES,
    ["vocabulary_100", "vocabulary_500", "vocabulary_1000", "vocabulary_2000", "vocabulary_5000"])

  const tierBadgeByTier: Record<Tier, BadgeKey> = {
    pemula: "tier_murid_baru",
    menengah: "tier_penjejak_awan",
    lanjut: "tier_cendekia_giok",
    master: "tier_master_hanzi",
    fasih: "tier_maestro_mandarin",
  }
  input.unlockedTiers.forEach((tier) => badges.push(tierBadgeByTier[tier]))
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
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return null

  const [profileRes, statsRpcRes, streakRes, wordsMastered, hskProgress, quizCountRes, unlockedTiers, deckRes, quizScores, completedModuleBadges] =
    await Promise.all([
      supa.from("user_profile").select("display_name, selected_avatar, custom_avatar_url").eq("user_id", user.id).maybeSingle(),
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
  const unlockedAvatarIds = getUnlockedAvatarIds(
    deckRes.data ?? [],
    quizScores,
    unlockedTiers,
  )

  return {
    userId: user.id,
    displayName: profileRes.data?.display_name ?? user.email?.split("@")[0] ?? "Pelajar",
    email: user.email ?? null,
    avatar: profileRes.data?.selected_avatar ?? null,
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
      unlockedTiers,
    }),
    streak,
    bestStreak,
    wordsMastered,
    wordsLearned,
    quizCompleted,
    unlockedAvatarIds,
  }
}

export async function updateAvatar(avatarId: string): Promise<{ error: string | null }> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return { error: "Belum login" }

  const avatar = AVATAR_OPTIONS.find((opt) => opt.id === avatarId)?.emoji ?? null
  const { data, error } = await supa
    .from("user_profile")
    .update({ selected_avatar: avatar, updated_at: new Date().toISOString() })
    .eq("user_id", user.id)
    .select("user_id")
    .maybeSingle()
  if (error) return { error: error.message }
  if (data) return { error: null }

  const { error: insertError } = await supa.from("user_profile").insert({
    user_id: user.id,
    selected_avatar: avatar,
    updated_at: new Date().toISOString(),
  })
  return { error: insertError?.message ?? null }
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
