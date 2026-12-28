import { createClient } from "@supabase/supabase-js"
import { NextResponse } from "next/server"

export type StoryVocabItem = {
  hanzi: string
  pinyin: string
  arti: string
  hsk_level: number | null
}

type DictEntry = StoryVocabItem

// Cache dictionary in server memory for 5 minutes to avoid scanning flashcard_cards per story click.
let dictCache: { entries: Map<string, DictEntry>; loadedAt: number } | null = null
const DICT_TTL_MS = 5 * 60 * 1000

function getAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function getDictionary(): Promise<Map<string, DictEntry>> {
  if (dictCache && Date.now() - dictCache.loadedAt < DICT_TTL_MS) {
    return dictCache.entries
  }

  const supabase = getAdminClient()
  if (!supabase) return new Map()

  const { data: sets } = await supabase.from("flashcard_sets").select("id, hsk_level")
  const levelBySet = new Map<number, number>()
  for (const s of sets ?? []) {
    if (typeof s.id === "number" && typeof s.hsk_level === "number") {
      levelBySet.set(s.id, s.hsk_level)
    }
  }

  const entries = new Map<string, DictEntry>()
  const pageSize = 1000
  for (let from = 0; from < 20000; from += pageSize) {
    const { data: cards, error } = await supabase
      .from("flashcard_cards")
      .select("hanzi, pinyin, arti, set_id")
      .range(from, from + pageSize - 1)
    if (error || !cards || cards.length === 0) break

    for (const card of cards) {
      const hanzi = (card.hanzi ?? "").trim()
      if (!hanzi) continue
      const hsk = typeof card.set_id === "number" ? (levelBySet.get(card.set_id) ?? null) : null
      const existing = entries.get(hanzi)
      // Prefer the entry with the lowest HSK level when a word appears in multiple sets.
      if (!existing || (hsk !== null && (existing.hsk_level === null || hsk < existing.hsk_level))) {
        entries.set(hanzi, {
          hanzi,
          pinyin: (card.pinyin ?? "").trim(),
          arti: (card.arti ?? "").trim(),
          hsk_level: hsk,
        })
      }
    }
    if (cards.length < pageSize) break
  }

  dictCache = { entries, loadedAt: Date.now() }
  return entries
}

function segmentStoryVocab(text: string, dict: Map<string, DictEntry>): StoryVocabItem[] {
  const seen = new Set<string>()
  const result: StoryVocabItem[] = []
  const chars = Array.from(text)
  const maxLen = 4
  let i = 0

  while (i < chars.length) {
    let matched: DictEntry | null = null
    let matchedLen = 1

    for (let len = Math.min(maxLen, chars.length - i); len >= 1; len--) {
      const candidate = chars.slice(i, i + len).join("")
      const entry = dict.get(candidate)
      if (entry) {
        matched = entry
        matchedLen = len
        break
      }
    }

    if (matched && !seen.has(matched.hanzi)) {
      seen.add(matched.hanzi)
      result.push(matched)
    }
    i += matchedLen
  }

  return result
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params
  const supabase = getAdminClient()
  if (!supabase) {
    return NextResponse.json({ error: "Supabase not configured" }, { status: 500 })
  }

  const { data: story } = await supabase
    .from("stories")
    .select("id, hsk_level")
    .eq("slug", slug)
    .maybeSingle()

  if (!story) {
    return NextResponse.json({ error: "Story not found" }, { status: 404 })
  }

  const { data: sentences } = await supabase
    .from("story_sentences")
    .select("hanzi, order_index")
    .eq("story_id", story.id)
    .order("order_index")

  if (!sentences || sentences.length === 0) {
    return NextResponse.json({
      hskLevel: story.hsk_level,
      sentenceCount: 0,
      sameLevel: [],
      aboveLevel: [],
    })
  }

  const dict = await getDictionary()
  const fullText = sentences.map((s) => s.hanzi).join(" ")
  const items = segmentStoryVocab(fullText, dict)

  const sameLevel: StoryVocabItem[] = []
  const aboveLevel: StoryVocabItem[] = []

  for (const item of items) {
    if (item.hsk_level !== null && item.hsk_level > story.hsk_level) {
      aboveLevel.push(item)
    } else {
      sameLevel.push(item)
    }
  }

  aboveLevel.sort((a, b) => (a.hsk_level ?? 99) - (b.hsk_level ?? 99))

  return NextResponse.json({
    hskLevel: story.hsk_level,
    sentenceCount: sentences.length,
    sameLevel,
    aboveLevel,
  })
}
