/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Flashcard - Deck List */

import { createClient } from "@/lib/supabase/server"
import { Languages } from "lucide-react"
import { FlashcardDeckList, type FlashcardSet } from "@/components/flashcard-deck-list"
import { VocabularyTabs } from "@/components/vocabulary-tabs"

export default async function FlashcardPage() {
  const supa = await createClient()
  const { data: sets, error } = await supa
    .from("flashcard_sets")
    .select("id, title, description, hsk_level, badge, flashcard_cards(count)")
    .eq("is_default", true)
    .order("id", { ascending: true })

  if (error) {
    return (
      <div className="flex flex-col gap-4 px-[10%] py-4 sm:py-6">
        <h1 className="text-2xl font-bold">Daftar Kata</h1>
        <p className="text-red-400 text-sm">Gagal memuat data: {error.message}</p>
      </div>
    )
  }

  // Calculate total vocabulary count per HSK level
  const vocabCountByLevel: Record<number, number> = {}
    ; (sets ?? []).forEach(set => {
      const level = set.hsk_level ?? 1
      const count = set.flashcard_cards?.[0]?.count ?? 0
      vocabCountByLevel[level] = (vocabCountByLevel[level] || 0) + count
    })

  const deckContent = (
    <>
      {/* Header */}
      <div className="flex flex-col gap-1 mb-4">
        <div className="flex items-center gap-2">
          <Languages className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight">Daftar Kata</h1>
        </div>
        <p className="text-sm text-muted-foreground">Pilih deck untuk mulai belajar dengan flashcard, quiz, latihan nada, dan menulis.</p>
      </div>

      <FlashcardDeckList
        sets={(sets ?? []).map(set => ({ ...set, wordCount: set.flashcard_cards?.[0]?.count ?? 0 })) as FlashcardSet[]}
        vocabCountByLevel={vocabCountByLevel}
      />
    </>
  )

  return (
    <div className="flex flex-col gap-6 px-[10%] py-4 sm:py-6">
      <VocabularyTabs>
        {deckContent}
      </VocabularyTabs>
    </div>
  )
}
