import { withRadicalCache } from "@/lib/radical-cache"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "@/lib/database.types"
import { getRadicalGroups, getRadicalPinyin, normalizeRadical } from "@/lib/kangxi-radicals"
import { RadicalExplorer } from "@/components/radical-explorer"

async function loadRadicalSummary(supabase: SupabaseClient<Database>) {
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
  if (errorMessage) throw new Error(errorMessage)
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
  return { groups: enriched, totalWords }
}

export default async function RadicalPage() {
  let summary: Awaited<ReturnType<typeof loadRadicalSummary>> | null = null
  try {
    summary = await withRadicalCache("summary", loadRadicalSummary)
  } catch {
    summary = null
  }
  if (summary) {
    return <RadicalExplorer groups={summary.groups} error={null} totalWords={summary.totalWords} />
  }
  const groups = getRadicalGroups().map(group => ({
    ...group,
    radicals: group.radicals.map(radical => ({
      ...radical, meaning: "—", pinyin: getRadicalPinyin(radical.key), hanziCount: 0, wordCount: 0,
    })),
  }))
  return <RadicalExplorer groups={groups} error="Data tidak tersedia" totalWords={0} />
}

