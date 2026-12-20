import { createClient } from "@/lib/supabase/server"
import { getRadicalGroups, getRadicalPinyin, normalizeRadical } from "@/lib/kangxi-radicals"
import { RadicalExplorer } from "@/components/radical-explorer"

export default async function RadicalPage() {
  const supabase = await createClient()
  const groups = getRadicalGroups()
  const characterKeys = new Map<string, string>()
  const hanziCounts = new Map<string, number>()
  const wordCounts = new Map<string, number>()
  const metadata = new Map<string, { meaning: string; pinyin: string }>()
  let errorMessage: string | null = null
  let totalWords = 0

  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from("characters")
      .select("character, radical, definition, pinyin")
      .order("character").range(offset, offset + 999)
    if (error) { errorMessage = error.message; break }
    for (const row of data ?? []) {
      const key = normalizeRadical(row.radical)
      characterKeys.set(row.character, key)
      hanziCounts.set(key, (hanziCounts.get(key) ?? 0) + 1)
      const self = row.character
      const pinyin = Array.isArray(row.pinyin) ? row.pinyin.filter((v): v is string => typeof v === "string").join(", ") : ""
      metadata.set(self, { meaning: row.definition ?? "", pinyin })
    }
    if ((data?.length ?? 0) < 1000) break
  }
  if (!errorMessage) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await supabase.from("flashcard_cards").select("id, hanzi")
        .order("id").range(offset, offset + 999)
      if (error) { errorMessage = error.message; break }
      for (const row of data ?? []) {
        const keys = new Set(Array.from(row.hanzi).flatMap(char => {
          const key = characterKeys.get(char)
          return key ? [key] : []
        }))
        if (keys.size > 0) totalWords++
        for (const key of keys) wordCounts.set(key, (wordCounts.get(key) ?? 0) + 1)
      }
      if ((data?.length ?? 0) < 1000) break
    }
  }
  const enriched = groups.map(group => ({
    ...group,
    radicals: group.radicals.map(radical => ({
      ...radical,
      meaning: metadata.get(radical.character)?.meaning || metadata.get(radical.key)?.meaning || "—",
      pinyin: metadata.get(radical.character)?.pinyin || metadata.get(radical.key)?.pinyin || getRadicalPinyin(radical.key),
      hanziCount: hanziCounts.get(radical.key) ?? 0,
      wordCount: wordCounts.get(radical.key) ?? 0,
    })),
  }))
  return <RadicalExplorer groups={enriched} error={errorMessage} totalWords={totalWords} />
}

