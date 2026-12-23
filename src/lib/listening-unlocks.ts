import type { createClient } from "@/lib/supabase/browser"

type SupabaseClient = ReturnType<typeof createClient>

export type ListeningSetOrder = {
  id: string
  title: string
  hsk_level: number | null
  sort_order: number
  session_key?: string
}

export type ListeningUnlockStatus = {
  unlock_after_deck: number
  is_unlocked: boolean
  locked_by_previous_session: boolean
  previous_session_title: string | null
}

export type LearningSessionKind = "listening" | "reading"

// These are the configured deck-gated levels for each HSK. Levels added past
// these limits stay sequentially locked by the previous session, without
// acquiring another flashcard prerequisite.
const DECK_GATED_LEVELS_PER_HSK: Readonly<Record<number, number>> = {
  1: 3,
  2: 2,
  3: 5,
  4: 9,
  5: 17,
  6: 18,
}

const DECKS_BEFORE_HSK: Readonly<Record<number, number>> = {
  1: 0,
  2: 15,
  3: 25,
  4: 50,
  5: 95,
  6: 180,
}

export function orderListeningSets(sets: ListeningSetOrder[]) {
  return [...sets].sort((left, right) => {
    const leftHsk = left.hsk_level ?? Number.MAX_SAFE_INTEGER
    const rightHsk = right.hsk_level ?? Number.MAX_SAFE_INTEGER
    return leftHsk - rightHsk
      || left.sort_order - right.sort_order
      || left.title.localeCompare(right.title)
      || left.id.localeCompare(right.id)
  })
}

export async function getListeningUnlockStatuses(
  supabase: SupabaseClient,
  userId: string,
  sets: ListeningSetOrder[],
  kind: LearningSessionKind = "listening",
  locallyCompletedSessionKeys: string[] = [],
  developerBypass = false,
): Promise<{ data: Map<string, ListeningUnlockStatus> | null; error: string | null }> {
  if (developerBypass) {
    const statuses = new Map<string, ListeningUnlockStatus>()
    const levelIndexByHsk = new Map<number, number>()
    orderListeningSets(sets).forEach((set) => {
      const levelIndex = set.hsk_level === null ? 0 : (levelIndexByHsk.get(set.hsk_level) ?? 0) + 1
      if (set.hsk_level !== null) levelIndexByHsk.set(set.hsk_level, levelIndex)
      const maxDeckGatedLevels = set.hsk_level === null ? 0 : DECK_GATED_LEVELS_PER_HSK[set.hsk_level] ?? 0
      const unlockAfterDeck = set.hsk_level !== null && levelIndex <= maxDeckGatedLevels
        ? (DECKS_BEFORE_HSK[set.hsk_level] ?? 0) + levelIndex * 5
        : 0
      statuses.set(set.id, {
        unlock_after_deck: unlockAfterDeck,
        is_unlocked: true,
        locked_by_previous_session: false,
        previous_session_title: null,
      })
    })
    return { data: statuses, error: null }
  }

  const completionScoreTypes = kind === "listening" ? ["listening_session"] : ["cerita", "cerita_quiz"]
  const [decksResult, quizScoresResult, completedSessionsResult] = await Promise.all([
    supabase
      .from("flashcard_sets")
      .select("id")
      .eq("is_default", true)
      .order("id", { ascending: true }),
    supabase
      .from("user_scores")
      .select("key")
      .eq("user_id", userId)
      .eq("type", "quiz"),
    supabase
      .from("user_scores")
      .select("key, type, score")
      .eq("user_id", userId)
      .in("type", completionScoreTypes),
  ])

  if (decksResult.error || quizScoresResult.error || completedSessionsResult.error) {
    return { data: null, error: "Progres deck atau sesi sebelumnya belum dapat dibaca." }
  }

  const deckIds = (decksResult.data ?? []).map(deck => String(deck.id))
  const completedQuizDeckIds = new Set((quizScoresResult.data ?? []).map(score => score.key))
  const completedSessionKeys = new Set([
    ...(completedSessionsResult.data ?? [])
      .filter(score => kind === "listening" || (score.type === "cerita" ? score.score >= 95 : score.score > 0))
      .map(score => score.key),
    ...locallyCompletedSessionKeys,
  ])
  const statuses = new Map<string, ListeningUnlockStatus>()
  const orderedSets = orderListeningSets(sets)
  const levelIndexByHsk = new Map<number, number>()

  orderedSets.forEach((set, index) => {
    const levelIndex = set.hsk_level === null ? 0 : (levelIndexByHsk.get(set.hsk_level) ?? 0) + 1
    if (set.hsk_level !== null) levelIndexByHsk.set(set.hsk_level, levelIndex)

    const maxDeckGatedLevels = set.hsk_level === null ? 0 : DECK_GATED_LEVELS_PER_HSK[set.hsk_level] ?? 0
    const unlockAfterDeck = set.hsk_level !== null && levelIndex > 0 && levelIndex <= maxDeckGatedLevels
      ? (DECKS_BEFORE_HSK[set.hsk_level] ?? 0) + levelIndex * 5
      : 0
    const milestoneDeckId = unlockAfterDeck > 0 ? deckIds[unlockAfterDeck - 1] : null
    const previousSet = index > 0 ? orderedSets[index - 1] : null
    const previousSessionKey = previousSet
      ? kind === "listening"
        ? `set:${previousSet.id}`
        : previousSet.session_key ?? previousSet.id
      : null
    const lockedByPreviousSession = previousSessionKey !== null && !completedSessionKeys.has(previousSessionKey)
    statuses.set(set.id, {
      unlock_after_deck: unlockAfterDeck,
      is_unlocked: (unlockAfterDeck === 0 || Boolean(milestoneDeckId && completedQuizDeckIds.has(milestoneDeckId))) && !lockedByPreviousSession,
      locked_by_previous_session: lockedByPreviousSession,
      previous_session_title: lockedByPreviousSession ? previousSet?.title ?? null : null,
    })
  })

  return { data: statuses, error: null }
}
