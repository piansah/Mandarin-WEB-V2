type RelatedWord = {
  hanzi: string
  badge?: string | null
  hsk_level?: number | null
  source?: string
}

export function getVocabularyOrder(word: Pick<RelatedWord, "badge" | "hsk_level" | "source">) {
  const level = Number(word.hsk_level)
  if (level >= 1 && level <= 6) return level
  if (word.hsk_level === 0) return 8
  const badge = word.badge
  const value = badge?.trim().toLowerCase() ?? ""
  const hskLevel = value.match(/hsk\s*([1-6])/)
  if (hskLevel) return Number(hskLevel[1])
  if (value === "native" || (word.source === "compound" && !value)) return 7
  if (value === "common") return 8
  return 9
}

export function sortRelatedWords<T extends RelatedWord>(words: T[], currentHanzi: string) {
  return words
    .filter(word => word.hanzi !== currentHanzi)
    .sort((a, b) => getVocabularyOrder(a) - getVocabularyOrder(b))
}
