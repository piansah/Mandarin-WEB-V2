/**
 * Pastikan parameter `next` hanya mengarah ke path internal situs ini.
 * Mencegah open redirect (contoh: //evil.com, /\evil.com, https://evil.com, @evil.com).
 */
export function getSafeNextPath(rawNext: string | null, origin: string): string {
  const fallback = "/"
  if (!rawNext) return fallback
  if (!rawNext.startsWith("/") || rawNext.startsWith("//") || rawNext.includes("\\")) {
    return fallback
  }
  try {
    const parsed = new URL(rawNext, origin)
    if (parsed.origin !== origin) return fallback
    return `${parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return fallback
  }
}
