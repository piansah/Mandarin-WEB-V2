type HanziSetSection = {
  section_label?: string | null
  section_tag?: string | null
}

/** Builds the short Kalimat subtitle from the deck range stored on its items. */
export function getHanziSetDeckDescription(
  sections: readonly HanziSetSection[] | null | undefined,
): string {
  const values = (sections ?? []).flatMap(({ section_label, section_tag }) => [
    section_label,
    section_tag,
  ])
  const ranges = values.flatMap((value) => {
    if (!value) return []
    const match = value.match(/\bK?\s*(\d+)\s*[-–]\s*K?\s*(\d+)\b/i)
    if (match) return [{ start: Number(match[1]), end: Number(match[2]) }]

    const singleDeck = value.match(/\bK\s*(\d+)\b/i)
    return singleDeck
      ? [{ start: Number(singleDeck[1]), end: Number(singleDeck[1]) }]
      : []
  })

  if (ranges.length === 0) return "Kumpulan kalimat dari deck kumulatif."

  const start = Math.min(...ranges.map((range) => range.start))
  const end = Math.max(...ranges.map((range) => range.end))
  const deckRange = start === end ? String(start) : `${start}-${end}`
  return `Kumpulan kalimat dari deck ${deckRange}`
}
