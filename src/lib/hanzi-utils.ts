/**
 * Hanzi utilities for Chinese character processing
 * Consolidated from flashcard components to avoid duplication
 */

// Tone mapping for pinyin characters
export const TONE_MAP: Record<string, string> = {
  ā: "1", á: "2", ǎ: "3", à: "4",
  ē: "1", é: "2", ě: "3", è: "4",
  ī: "1", í: "2", ǐ: "3", ì: "4",
  ō: "1", ó: "2", ǒ: "3", ò: "4",
  ū: "1", ú: "2", ǔ: "3", ù: "4",
  ǖ: "1", ǘ: "2", ǚ: "3", ǜ: "4",
}

// Tone class mapping for CSS styling
export const TONE_CLASS: Record<string, string> = {
  "1": "text-red-400",
  "2": "text-amber-400",
  "3": "text-emerald-400",
  "4": "text-sky-400",
}

// Ideographic Description Sequence (IDS) labels
export const IDS_LABELS: Record<string, string> = {
  "⿰": "kiri · kanan",
  "⿱": "atas · bawah",
  "⿲": "kiri · tengah · kanan",
  "⿳": "atas · tengah · bawah",
  "⿴": "luar · dalam",
  "⿵": "atas terbuka · dalam",
  "⿶": "bawah terbuka · dalam",
  "⿷": "kiri terbuka · dalam",
  "⿸": "kiri atas · dalam",
  "⿹": "kanan atas · dalam",
  "⿺": "kiri bawah · dalam",
  "⿻": "bertumpang",
}

// Word class labels for grammar
export const WORD_CLASS_LABELS: Record<string, string> = {
  noun: "Nomina · 名词 (míngcí)",
  verb: "Verba · 动词 (dòngcí)",
  adj: "Adjektiva · 形容词 (xíngróngcí)",
  adv: "Adverbia · 副词 (fùcí)",
  conj: "Konjungsi · 连词 (liáncí)",
  particle: "Partikel · 助词 (zhùcí)",
  pron: "Pronomina · 代词 (dàicí)",
  num: "Numeralia · 数词 (shùcí)",
  classifier: "Klasifikator · 量词 (liàngcí)",
  meas: "Kata Ukur · 量词 (liàngcí)",
  prefix: "Prefiks · 前缀 (qiánzhuì)",
  suffix: "Sufiks · 后缀 (hòuzhuì)",
  prep: "Preposisi · 介词 (jiècí)",
  interj: "Interjeksi · 叹词 (tàncí)",
}

export function getWordClassLabels(wordClass?: string | null, includePinyin = true): string[] {
  if (!wordClass) return []
  const formatToken = (token: string) => {
    // Remove level info like (5) for lookup, but keep it for display
    const key = token.trim().toLowerCase().replace(/\(\d+\)/g, "")
    const full = WORD_CLASS_LABELS[key] ?? token.trim()
    return includePinyin ? full : full.replace(/\s*\([^)]*\)/g, "")
  }
  return wordClass
    .split(",")
    .map(part => part.trim())
    .filter(Boolean)
    .map(part =>
      part.includes("-")
        ? part.split("-").map(s => s.trim()).filter(Boolean).map(formatToken).join(" - ")
        : formatToken(part)
    )
}

export function formatWordClassLabel(wordClass?: string | null, includePinyin = true): string {
  return getWordClassLabels(wordClass, includePinyin).join(" & ")
}

/**
 * Extract level from word class token (e.g., "verb(5)" -> 5, "noun" -> null)
 */
export function extractWordClassLevel(token: string): number | null {
  const match = token.match(/\((\d+)\)/)
  return match ? parseInt(match[1], 10) : null
}

/**
 * Get word class labels with level info for display
 * Returns array of formatted labels like:
 * - "Nomina · 名词 (míngcí)" for primary class (no level)
 * - "Verba · 动词 (dòngcí) - HSK 5" for advanced class (with level)
 */
export function getWordClassLabelsWithLevel(wordClass?: string | null, includePinyin = true): string[] {
  if (!wordClass) return []
  return wordClass
    .split(",")
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => {
      // Extract level if present
      const level = extractWordClassLevel(part)
      // Remove level for lookup
      const key = part.toLowerCase().replace(/\(\d+\)/g, "").trim()
      const full = WORD_CLASS_LABELS[key] ?? part.trim()
      const label = includePinyin ? full : full.replace(/\s*\([^)]*\)/g, "")
      // Add level suffix if present
      return level ? `${label} - HSK ${level}` : label
    })
}

/**
 * Get tone number from pinyin character
 */
export function getTone(char: string): string | undefined {
  return TONE_MAP[char]
}

/**
 * Check if a character is a Hanzi (Chinese character)
 */
export function isHanzi(char: string): boolean {
  const code = char.charCodeAt(0)
  return (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf)
}

/**
 * Split pinyin into syllables
 */
export function splitPinyin(word: string): string[] {
  return word.match(/[bpmfdtnlgkhjqxzcsryw]{0,2}[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜaeiouü]+(?:ng?|r)?/gi) ?? [word]
}

/**
 * Parse decomposition entry into parts
 */
export function decompParts(entry?: { decomposition?: string; components?: string[] }): {
  ids: string
  label: string
  parts: string[]
} {
  const raw = entry?.decomposition || ""
  const ids = raw[0] || ""
  const parts = entry?.components?.length
    ? entry.components
    : raw
      ? [...raw].filter(char => char !== ids && char !== "？" && !IDS_LABELS[char])
      : []
  return { ids, label: IDS_LABELS[ids] || "", parts: [...new Set(parts)] }
}
