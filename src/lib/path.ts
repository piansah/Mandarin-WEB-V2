import type { SupabaseClient } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/browser"
import { fetchModulOverview } from "./modul"

export type PathPillarKey = "modul" | "kosakata" | "kalimat" | "mendengarkan" | "membaca"

export type PathModule = {
  slug: string
  title: string
  orderIndex: number
  status: "completed" | "active" | "locked"
  hasQuiz: boolean
  progressPercent: number
}

export type PathPillar = {
  key: PathPillarKey
  label: string
  completed: number
  total: number
  unit: string
  extraLabel?: string
  href: string
}

export type PathNextAction = {
  kind: PathPillarKey
  label: string
  title: string
  href: string
}

export type PathListeningSet = {
  id: string
  title: string
  hsk_level: number | null
  sort_order: number
}

export type PathStep = {
  id: string
  code: string
  hskLevel: number
  hanziNumeral: string
  title: string
  shortLabel: string
  description: string
  tierLabel: string
  tierImage: string
  vocabCount: number
  deckCount: number
  readingCount: number
  estafetCount: number
  listeningCount: number
  status: "completed" | "active" | "locked"
  progress: number
  progressCompleted: number
  progressTotal: number
  pillars: PathPillar[]
  modules: PathModule[]
  nextAction: PathNextAction | null
}

const HANZI_NUMERALS = ["一", "二", "三", "四", "五", "六"] as const

const SHORT_LABELS = ["Pemula", "Dasar", "Menengah", "Lanjutan", "Mahir", "Fasih"] as const

const TIER_ORDER = ["pemula", "aksara", "menengah", "lanjut", "fasih", "master"] as const
type TierKey = (typeof TIER_ORDER)[number]

const TIER_HSK: Record<TierKey, number[]> = {
  pemula: [1],
  aksara: [2],
  menengah: [3],
  lanjut: [4],
  fasih: [5],
  master: [6],
}

const TIER_META_BY_HSK: Record<number, { label: string; image: string }> = {
  1: { label: "Murid Baru", image: "/badge/label_tier/murid_baru.png?v=20261231-3" },
  2: { label: "Pelajar Aksara", image: "/badge/label_tier/pelajar_aksara.png?v=20261231-3" },
  3: { label: "Perajut Kalimat", image: "/badge/label_tier/perajut_kalimat.png?v=20261231-3" },
  4: { label: "Penutur Mahir", image: "/badge/label_tier/penutur_mahir.png?v=20261231-3" },
  5: { label: "Cendekia Hanzi", image: "/badge/label_tier/cendekia_hanzi.png?v=20261231-3" },
  6: { label: "Master Mandarin", image: "/badge/label_tier/master_mandarin.png?v=20261231-3" },
}

export function resolveUnlockedHskLevels(rawTiers: unknown): Set<number> {
  const tierSet = new Set<TierKey>()
  if (Array.isArray(rawTiers)) {
    for (const item of rawTiers) {
      if (typeof item === "string" && (TIER_ORDER as readonly string[]).includes(item)) {
        tierSet.add(item as TierKey)
      }
    }
  }
  tierSet.add("pemula")

  const highestIdx = TIER_ORDER.reduce((max, tier, idx) => (tierSet.has(tier) ? idx : max), 0)
  const unlocked = new Set<number>()
  for (let i = 0; i <= highestIdx; i++) {
    for (const hsk of TIER_HSK[TIER_ORDER[i]]) unlocked.add(hsk)
  }
  return unlocked
}

export function pickNextStepAction(candidates: {
  nextModule?: { slug: string; title: string } | null
  nextDeck?: { id: number; title: string } | null
  nextSentenceSet?: { key: string; title: string } | null
  nextListening?: { id: string; title: string } | null
  nextStory?: { slug: string; title: string } | null
}): PathNextAction | null {
  if (candidates.nextModule) {
    return {
      kind: "modul",
      label: "Modul",
      title: candidates.nextModule.title,
      href: `/dashboard/modul/${candidates.nextModule.slug}`,
    }
  }
  if (candidates.nextDeck) {
    return {
      kind: "kosakata",
      label: "Kosakata",
      title: candidates.nextDeck.title,
      href: `/dashboard/flashcard/${candidates.nextDeck.id}`,
    }
  }
  if (candidates.nextSentenceSet) {
    return {
      kind: "kalimat",
      label: "Kalimat",
      title: candidates.nextSentenceSet.title,
      href: `/dashboard/flashcard/cumulative/${candidates.nextSentenceSet.key}`,
    }
  }
  if (candidates.nextListening) {
    return {
      kind: "mendengarkan",
      label: "Mendengarkan",
      title: candidates.nextListening.title,
      href: `/dashboard/latihan-mendengar/${candidates.nextListening.id}`,
    }
  }
  if (candidates.nextStory) {
    return {
      kind: "membaca",
      label: "Membaca",
      title: candidates.nextStory.title,
      href: `/dashboard/cerita/${candidates.nextStory.slug}`,
    }
  }
  return null
}

type RawStoryRow = {
  id: string
  slug: string
  title_id: string
  hsk_level: number
  sort_order: number | null
  story_sentences?: Array<{ count: number }>
}

export async function fetchLearningPath(
  client?: SupabaseClient,
  injectedListeningSets?: PathListeningSet[],
): Promise<PathStep[]> {
  const supa = client ?? createClient()
  const hskLevels = [1, 2, 3, 4, 5, 6]

  const [sessionRes, overview, storiesRes, decksRes, estafetSetsRes, listeningRes, ...cardCountsRes] =
    await Promise.all([
      supa.auth.getSession(),
      fetchModulOverview(supa),
      (supa as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: boolean) => {
              order: (c2: string, o?: { ascending?: boolean }) => Promise<{ data: RawStoryRow[] | null }>
            }
          }
        }
      })
        .from("stories")
        .select("id, slug, title_id, hsk_level, sort_order, story_sentences(count)")
        .eq("is_published", true)
        .order("sort_order", { ascending: true }),
      supa
        .from("flashcard_sets")
        .select("id, title, hsk_level")
        .eq("is_default", true)
        .order("id", { ascending: true }),
      supa
        .from("hanzi_sets")
        .select("key, title, hsk_level, sort_order")
        .order("sort_order", { ascending: true }),
      injectedListeningSets !== undefined
        ? Promise.resolve({ data: injectedListeningSets })
        : (supa as unknown as {
            from: (t: string) => {
              select: (c: string) => {
                order: (c2: string, o?: { ascending?: boolean }) => Promise<{ data: PathListeningSet[] | null }>
              }
            }
          })
            .from("listening_sets")
            .select("id, title, hsk_level, sort_order")
            .order("sort_order", { ascending: true }),
      ...hskLevels.map((level) =>
        supa
          .from("flashcard_cards")
          .select("id, flashcard_sets!inner(hsk_level)", { count: "exact", head: true })
          .eq("flashcard_sets.is_default", true)
          .eq("flashcard_sets.hsk_level", level),
      ),
    ])

  const userId = sessionRes.data.session?.user?.id
  const [scoresRes, profileRes] = userId
    ? await Promise.all([
        supa
          .from("user_scores")
          .select("type, key, score")
          .eq("user_id", userId)
          .in("type", ["quiz", "cerita", "hanzi", "listening_session"]),
        supa.from("user_profile").select("unlocked_tiers").eq("user_id", userId).maybeSingle(),
      ])
    : [
        { data: [] as Array<{ type: string; key: string; score: number }> },
        { data: null as { unlocked_tiers?: unknown } | null },
      ]

  const unlockedHsk = userId ? resolveUnlockedHskLevels(profileRes.data?.unlocked_tiers) : new Set([1])

  const completedQuizIds = new Set<string>()
  const completedStorySlugs = new Set<string>()
  const completedSentenceKeys = new Set<string>()
  const completedListeningIds = new Set<string>()

  for (const row of scoresRes.data ?? []) {
    const score = typeof row.score === "number" ? row.score : 0
    if (row.type === "quiz" && score > 0) completedQuizIds.add(String(row.key))
    if (row.type === "cerita" && score >= 95) completedStorySlugs.add(row.key)
    if (row.type === "hanzi" && score >= 100) completedSentenceKeys.add(row.key)
    if (row.type === "listening_session" && score > 0) {
      completedListeningIds.add(row.key.startsWith("set:") ? row.key.slice(4) : row.key)
    }
  }

  const readyStories = (storiesRes.data ?? []).filter(
    (story) => (story.story_sentences?.[0]?.count ?? 0) > 0,
  )
  const defaultDecks = decksRes.data ?? []
  const sentenceSets = estafetSetsRes.data ?? []
  const allListeningSets = listeningRes.data ?? []

  const pathSteps: PathStep[] = []

  for (let i = 1; i <= 6; i++) {
    const levelCode = `hsk${i}`
    const levelData = overview.levels.find((l) => l.code === levelCode)
    const levelModules = overview.modules.filter((m) => m.level.code === levelCode)
    const levelDecks = defaultDecks.filter((deck) => (deck.hsk_level ?? 1) === i)
    const levelSentences = sentenceSets.filter((set) => set.hsk_level === i)
    const levelListening = allListeningSets.filter((set) => set.hsk_level === i)
    const levelStories = readyStories.filter((story) => story.hsk_level === i)
    const vocabCount = cardCountsRes[i - 1]?.count ?? 0

    const completedModules = levelModules.filter((m) => m.status === "completed").length
    const completedDecks = levelDecks.filter((d) => completedQuizIds.has(String(d.id))).length
    const completedSentences = levelSentences.filter((s) => completedSentenceKeys.has(s.key)).length
    const completedListening = levelListening.filter((s) => completedListeningIds.has(s.id)).length
    const completedStories = levelStories.filter((s) => completedStorySlugs.has(s.slug)).length

    const progressTotal =
      levelModules.length +
      levelDecks.length +
      levelSentences.length +
      levelListening.length +
      levelStories.length
    const progressCompleted =
      completedModules + completedDecks + completedSentences + completedListening + completedStories
    const progress = progressTotal > 0 ? Math.round((progressCompleted / progressTotal) * 100) : 0

    let status: "completed" | "active" | "locked" = "locked"
    if (progressTotal > 0 && progressCompleted === progressTotal) {
      status = "completed"
    } else if (
      unlockedHsk.has(i) ||
      progressCompleted > 0 ||
      levelModules.some((m) => m.status === "active" || m.status === "completed") ||
      (i > 1 && pathSteps[i - 2]?.status === "completed")
    ) {
      status = "active"
    }

    const pillars: PathPillar[] = [
      {
        key: "modul",
        label: "Modul",
        completed: completedModules,
        total: levelModules.length,
        unit: "modul",
        href: "/dashboard/modul",
      },
      {
        key: "kosakata",
        label: "Kosakata",
        completed: completedDecks,
        total: levelDecks.length,
        unit: "deck",
        extraLabel: vocabCount > 0 ? `${vocabCount.toLocaleString("id-ID")} kata` : undefined,
        href: "/dashboard/flashcard",
      },
      {
        key: "kalimat",
        label: "Kalimat",
        completed: completedSentences,
        total: levelSentences.length,
        unit: "set",
        href: "/dashboard/estafet",
      },
      {
        key: "mendengarkan",
        label: "Mendengarkan",
        completed: completedListening,
        total: levelListening.length,
        unit: "sesi",
        href: "/dashboard/latihan-mendengar",
      },
      {
        key: "membaca",
        label: "Membaca",
        completed: completedStories,
        total: levelStories.length,
        unit: "cerita",
        href: "/dashboard/cerita",
      },
    ]

    const activeModule = levelModules.find((m) => m.status === "active")
    const nextDeck = levelDecks.find((d) => !completedQuizIds.has(String(d.id)))
    const nextSentence = levelSentences.find((s) => !completedSentenceKeys.has(s.key))
    const nextListening = levelListening.find((s) => !completedListeningIds.has(s.id))
    const nextStory = levelStories.find((s) => !completedStorySlugs.has(s.slug))

    const nextAction =
      status === "locked"
        ? null
        : pickNextStepAction({
            nextModule: activeModule ? { slug: activeModule.slug, title: activeModule.title } : null,
            nextDeck: nextDeck ? { id: nextDeck.id, title: nextDeck.title } : null,
            nextSentenceSet: nextSentence ? { key: nextSentence.key, title: nextSentence.title } : null,
            nextListening: nextListening ? { id: nextListening.id, title: nextListening.title } : null,
            nextStory: nextStory ? { slug: nextStory.slug, title: nextStory.title_id } : null,
          })

    const tierMeta = TIER_META_BY_HSK[i]

    pathSteps.push({
      id: levelCode,
      code: levelCode,
      hskLevel: i,
      hanziNumeral: HANZI_NUMERALS[i - 1],
      title: levelData?.label ?? getFallbackTitle(i),
      shortLabel: SHORT_LABELS[i - 1],
      description: levelData?.description ?? getFallbackDesc(i),
      tierLabel: tierMeta.label,
      tierImage: tierMeta.image,
      vocabCount,
      deckCount: levelDecks.length,
      readingCount: levelStories.length,
      estafetCount: levelSentences.length,
      listeningCount: levelListening.length,
      status,
      progress,
      progressCompleted,
      progressTotal,
      pillars,
      modules: levelModules.map((m) => ({
        slug: m.slug,
        title: m.title,
        orderIndex: m.orderIndex,
        status: m.status,
        hasQuiz: m.hasQuiz,
        progressPercent: m.progressPercent,
      })),
      nextAction,
    })
  }

  return pathSteps
}

function getFallbackTitle(level: number) {
  const titles = [
    "HSK 1 - Pemula",
    "HSK 2 - Dasar",
    "HSK 3 - Menengah",
    "HSK 4 - Lanjutan",
    "HSK 5 - Mahir",
    "HSK 6 - Fasih",
  ]
  return titles[level - 1]
}

function getFallbackDesc(level: number) {
  const descs = [
    "Kenalan, pesan makanan, tanya arah",
    "Belanja, transportasi, kesehatan",
    "Pekerjaan, pendidikan, perasaan",
    "Berita, budaya, diskusi",
    "Sastra, akademik, bisnis",
    "Tingkat native, semua topik",
  ]
  return descs[level - 1]
}
