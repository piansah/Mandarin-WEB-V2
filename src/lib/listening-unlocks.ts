import type { createClient } from "@/lib/supabase/browser"

type SupabaseClient = ReturnType<typeof createClient>

export type ListeningSetOrder = {
  id: string
  title: string
  hsk_level: number | null
  sort_order: number
}

export type ListeningUnlockStatus = {
  unlock_after_deck: number
  is_unlocked: boolean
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
): Promise<{ data: Map<string, ListeningUnlockStatus> | null; error: string | null }> {
  const [decksResult, quizScoresResult] = await Promise.all([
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
  ])

  if (decksResult.error || quizScoresResult.error) {
    return { data: null, error: "Progres quiz deck belum dapat dibaca." }
  }

  const deckIds = (decksResult.data ?? []).map(deck => String(deck.id))
  const completedQuizDeckIds = new Set((quizScoresResult.data ?? []).map(score => score.key))
  const statuses = new Map<string, ListeningUnlockStatus>()

  orderListeningSets(sets).forEach((set, index) => {
    const unlockAfterDeck = (index + 1) * 5
    const milestoneDeckId = deckIds[unlockAfterDeck - 1]
    statuses.set(set.id, {
      unlock_after_deck: unlockAfterDeck,
      is_unlocked: Boolean(milestoneDeckId && completedQuizDeckIds.has(milestoneDeckId)),
    })
  })

  return { data: statuses, error: null }
}
