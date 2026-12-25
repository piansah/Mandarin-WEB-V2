export type SwipeFlashcard = {
  id: string | number
  hanzi: string
  pinyin: string
  arti: string
  catatan?: string | null
  hskLevel?: number
  srsLevel?: number
  intervalDays?: number
  easeFactor?: number
  nextReview?: string | null
  lastReviewed?: string | null
  lastQuality?: 0 | 3 | 4 | 5 | null
  exampleSentence?: string
  examplePinyin?: string
  exampleTranslation?: string
  setId?: string | number | null
  deckTitle?: string
  deckHskLevel?: number
  wordClass?: string
}

export type SessionStats = {
  mudah: number
  lupa: number
  sulit: number
  ingat: number
}

export type FlashcardPrefs = {
  autoPlayTts: boolean
  cardOrder: "sequential" | "shuffle"
  swipeEnabled: boolean
}

export type SessionHeaderStats = {
  dueToday: number
  totalCards: number
  accuracy: number
  mastered: number
  rated: number
  saved?: number
}

import { SrsState } from "@/lib/srs"

export type SwipeFlashcardSessionProps = {
  cards: SwipeFlashcard[]
  loading?: boolean
  emptyTitle?: string
  emptyEmoji?: string
  wordDetailPath?: (card: SwipeFlashcard) => string | null
  onComplete?: (stats: SessionStats, reviews: { cardId: string; quality: 0 | 3 | 4 | 5; state: SrsState }[]) => void | Promise<void>
  deckTitle?: string
  deckLevel?: string
  userId?: string | null
  disableSwipe?: boolean
  studyOnly?: boolean
  deckCardIds?: string[]
  deckId?: number
  sessionId?: string | null
  storageKey?: string
  reviewBatch?: {
    sessionNumber: number
    totalSessions: number
    remainingCount: number
    onContinue: () => void
    onRetrySave?: () => void
    onAwaitSave?: () => Promise<boolean>
    saveStatus?: "idle" | "saving" | "saved" | "error"
  }
}
