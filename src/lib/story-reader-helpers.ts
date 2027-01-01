export type PanelTab = "kosakata" | "tata_bahasa" | "tampilan"
export type FontSizeKey = "sm" | "md" | "lg"

export const SPEED_OPTIONS = [0.75, 1, 1.25] as const
export const STORY_TTS_VOICE_ID = "zh-CN-YunjianNeural"
export const STORY_BASE_RATE = 0.8

export const FONT_SIZE_CLASSES: Record<FontSizeKey, { hanzi: string; pinyin: string; arti: string }> = {
  sm: { hanzi: "text-lg sm:text-xl", pinyin: "text-[11px]", arti: "text-xs" },
  md: { hanzi: "text-xl sm:text-2xl", pinyin: "text-xs", arti: "text-sm" },
  lg: { hanzi: "text-2xl sm:text-[28px]", pinyin: "text-sm", arti: "text-base" },
}

export function clampSentenceIndex(next: number, total: number): number {
  if (total <= 0) return 0
  return Math.max(0, Math.min(total - 1, next))
}

export function computeReadingProgressPct(index: number, total: number): number {
  return total > 1 ? Math.round((clampSentenceIndex(index, total) / (total - 1)) * 100) : 0
}

export function shouldClosePanelSheet(dy: number, elapsedMs: number): boolean {
  const velocity = dy / Math.max(1, elapsedMs)
  return dy > 110 || (dy > 45 && velocity > 0.55)
}

export function extractDominantHexFromImageData(data: ArrayLike<number>): string | null {
  const buckets = new Map<string, { w: number; r: number; g: number; b: number }>()
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const a = data[i + 3]
    if (a < 180) continue
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    if (max < 35 || min > 225) continue
    const sat = max === 0 ? 0 : (max - min) / max
    const w = 0.25 + sat * 1.75
    const key = `${Math.floor(r / 24)}-${Math.floor(g / 24)}-${Math.floor(b / 24)}`
    const cur = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0 }
    cur.w += w
    cur.r += r * w
    cur.g += g * w
    cur.b += b * w
    buckets.set(key, cur)
  }

  let best: { w: number; r: number; g: number; b: number } | null = null
  for (const bucket of buckets.values()) {
    if (!best || bucket.w > best.w) best = bucket
  }
  if (!best || best.w <= 0) return null

  const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0")
  return `#${hex(best.r / best.w)}${hex(best.g / best.w)}${hex(best.b / best.w)}`
}
