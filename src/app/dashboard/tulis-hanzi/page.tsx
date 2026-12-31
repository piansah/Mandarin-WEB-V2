"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Tulis Hanzi - Hanzi Writing Practice */

import * as React from "react"
import { useSearchParams } from "next/navigation"
import { PenLine } from "lucide-react"
import { toast } from "sonner"
import { useUnlockedHSK } from "@/lib/tier-unlock"
import { HanziPracticeSheet, WordSelector } from "@/components/hanzi-practice-sheet"
import { useSupabase } from "@/hooks/use-supabase"
import { type VocabularyWord } from "@/lib/hanzi-map"

const MAX_WORDS = 60
const STORAGE_KEY = "hanzi-practice-words"

export default function TulisHanziPage() {
  const supa = useSupabase()
  const searchParams = useSearchParams()
  const unlockedHSK = useUnlockedHSK()
  const deckParam = searchParams.get("deck")
  const isPersonalDeck = searchParams.get("personal") === "true"
  const [selectedWords, setSelectedWords] = React.useState<VocabularyWord[]>([])
  const selectedWordsRef = React.useRef<VocabularyWord[]>([])
  const [selectedIndex, setSelectedIndex] = React.useState(0)
  const [hydrated, setHydrated] = React.useState(false)
  const loadedDeckRef = React.useRef<string | null>(null)

  // Jika dibuka dari Latihan Tulis (?deck=<id>), langsung muat kata dari deck tersebut
  React.useEffect(() => {
    if (!deckParam || loadedDeckRef.current === `${deckParam}-${isPersonalDeck}`) return
    const deckId = Number(deckParam)
    if (!Number.isFinite(deckId) || deckId <= 0) return
    loadedDeckRef.current = `${deckParam}-${isPersonalDeck}`

    async function loadDeck() {
      try {
        let rows: Array<{
          id: string
          hanzi: string
          pinyin: string | null
          arti: string | null
          word_class?: string | null
          set_id?: number
        }> = []

        if (isPersonalDeck) {
          const { data, error } = await supa
            .from("personal_cards")
            .select("id, hanzi, pinyin, arti")
            .eq("deck_id", deckId)
            .order("created_at", { ascending: true })
            .limit(MAX_WORDS)
          if (error) throw error
          rows = data ?? []
        } else {
          const { data, error } = await supa
            .from("flashcard_cards")
            .select("id, hanzi, pinyin, arti, word_class, set_id")
            .eq("set_id", deckId)
            .order("created_at", { ascending: true })
            .limit(MAX_WORDS)
          if (error) throw error
          rows = data ?? []
        }
        if (rows.length === 0) return

        const seen = new Set<string>()
        const words: VocabularyWord[] = []
        for (const row of rows) {
          if (!row.hanzi || seen.has(row.hanzi)) continue
          seen.add(row.hanzi)
          words.push({
            id: row.id,
            hanzi: row.hanzi,
            pinyin: row.pinyin ?? "",
            arti: row.arti ?? "",
            word_class: row.word_class ?? undefined,
            source: "flashcard",
            set_id: row.set_id ?? deckId,
          })
        }
        if (words.length > 0) {
          selectedWordsRef.current = words
          setSelectedWords(words)
          setSelectedIndex(0)
          toast.success(`Dimuat ${words.length} kata dari deck`)
        }
      } catch (err) {
        console.error("Gagal memuat deck untuk lembar cetak:", err)
      }
    }

    void loadDeck()
  }, [deckParam, isPersonalDeck, supa])

  // Muat dari localStorage saat mount (kecuali sedang membuka ?deck=<id>)
  React.useEffect(() => {
    if (deckParam) {
      setHydrated(true)
      return
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved) as VocabularyWord[]
        if (Array.isArray(parsed)) {
          const seen = new Set<string>()
          const uniqueWords = parsed.filter((word) => {
            if (!word || typeof word.hanzi !== "string" || seen.has(word.hanzi)) return false
            seen.add(word.hanzi)
            return true
          })
          selectedWordsRef.current = uniqueWords
          setSelectedWords(uniqueWords)
        }
      }
    } catch {
      // abaikan
    }
    setHydrated(true)
  }, [])

  // Simpan hanya setelah data awal selesai dimuat (supaya tidak menimpa dengan [])
  React.useEffect(() => {
    if (!hydrated) return
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(selectedWords))
    } catch {
      // abaikan
    }
  }, [selectedWords, hydrated])

  // Index selalu valid walau kata dihapus
  const safeIndex = Math.min(selectedIndex, Math.max(selectedWords.length - 1, 0))

  const handleAddWords = (words: VocabularyWord[]) => {
    const currentWords = selectedWordsRef.current
    const currentSet = new Set(currentWords.map((w) => w.hanzi))
    const seen = new Set<string>()
    const newWords = words.filter((w) => {
      if (currentSet.has(w.hanzi) || seen.has(w.hanzi)) return false
      seen.add(w.hanzi)
      return true
    })

    if (newWords.length === 0) {
      toast.info("Kata sudah ada di lembar")
      return
    }

    const room = MAX_WORDS - currentWords.length
    if (newWords.length > room) {
      toast.info(`Maksimal ${MAX_WORDS} kata per lembar (sisa ${room})`)
      return
    }

    const nextWords = [...currentWords, ...newWords]
    selectedWordsRef.current = nextWords
    setSelectedWords(nextWords)
    toast.success(`Ditambahkan ${newWords.length} kata`)
  }

  const handleRemoveWord = (hanzi: string) => {
    const nextWords = selectedWordsRef.current.filter((w) => w.hanzi !== hanzi)
    selectedWordsRef.current = nextWords
    setSelectedWords(nextWords)
  }

  const handleRemoveChapter = (chapterId: string | number) => {
    const nextWords = selectedWordsRef.current.filter((w) => w.set_id !== chapterId)
    selectedWordsRef.current = nextWords
    setSelectedWords(nextWords)
  }

  const handleClearAll = () => {
    selectedWordsRef.current = []
    setSelectedWords([])
    setSelectedIndex(0)
    toast.success("Semua kata dihapus")
  }

  const handleAddFromChapter = async (hskLevel: number, chapterId: string | number) => {
    try {
      const id = typeof chapterId === "string" ? parseInt(chapterId, 10) : chapterId
      const { data, error } = await supa
        .from("flashcard_cards")
        .select("id, hanzi, pinyin, arti, word_class, set_id")
        .eq("set_id", id)

      if (error) throw error

      if (!data || data.length === 0) {
        toast.info("Tidak ada kata di bab ini")
        return
      }

      const words: VocabularyWord[] = data.map((item) => ({
        id: item.id,
        hanzi: item.hanzi,
        pinyin: item.pinyin,
        arti: item.arti,
        word_class: item.word_class,
        source: "flashcard",
        hsk_level: hskLevel,
        set_id: item.set_id,
      }))

      handleAddWords(words)
    } catch (error) {
      console.error("Error fetching chapter words:", error)
      toast.error("Gagal memuat kata dari bab")
    }
  }

  if (!unlockedHSK) {
    return (
      <div className="w-full px-6 py-10">
        <div className="flex items-center justify-center py-16">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </div>
      </div>
    )
  }

  return (
    <div className="w-full px-6 py-10 space-y-6 animate-in fade-in duration-500">
      <div className="flex flex-col gap-1 mb-4 no-print">
        <div className="flex items-center gap-2">
          <PenLine className="h-6 w-6 text-primary" />
          <h1 className="text-2xl font-bold tracking-tight">Tulis Hanzi</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Buat lembar latihan menulis Hanzi kustom
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <div className="no-print">
          <WordSelector
            unlockedHSK={unlockedHSK}
            selectedWords={selectedWords}
            onAddFromChapter={handleAddFromChapter}
            onRemoveChapter={handleRemoveChapter}
            onAddWord={(word) => handleAddWords([word])}
            onRemoveWord={handleRemoveWord}
            onClearAll={handleClearAll}
            maxWords={MAX_WORDS}
          />
        </div>
        <HanziPracticeSheet
          words={selectedWords}
          selectedIndex={safeIndex}
          onSelectedIndexChange={setSelectedIndex}
        />
      </div>
    </div>
  )
}
