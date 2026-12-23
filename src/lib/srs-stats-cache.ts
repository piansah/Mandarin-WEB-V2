const CACHE_PREFIX = "mandarin:srs-stats:v1"
const DIRTY_PREFIX = "mandarin:srs-stats-dirty:v1"
export const SRS_STATS_CHANGED_EVENT = "mandarin:srs-stats-changed"

export type SrsStatsCache<T> = {
  value: T
  updatedAt: number
  dirtyVersion: string
}

function cacheKey(userId: string) {
  return `${CACHE_PREFIX}:${userId}`
}

function dirtyKey(userId: string) {
  return `${DIRTY_PREFIX}:${userId}`
}

export function getSrsStatsDirtyVersion(userId: string): string {
  if (typeof window === "undefined") return ""
  try {
    return window.localStorage.getItem(dirtyKey(userId)) ?? ""
  } catch {
    return ""
  }
}

export function readSrsStatsCache<T>(userId: string): SrsStatsCache<T> | null {
  if (typeof window === "undefined") return null

  try {
    const raw = window.localStorage.getItem(cacheKey(userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<SrsStatsCache<T>>
    if (typeof parsed.updatedAt !== "number" || !("value" in parsed)) return null
    return {
      value: parsed.value as T,
      updatedAt: parsed.updatedAt,
      dirtyVersion: typeof parsed.dirtyVersion === "string" ? parsed.dirtyVersion : "",
    }
  } catch {
    return null
  }
}

export function writeSrsStatsCache<T>(userId: string, value: T, dirtyVersion: string) {
  if (typeof window === "undefined") return

  try {
    window.localStorage.setItem(cacheKey(userId), JSON.stringify({
      value,
      updatedAt: Date.now(),
      dirtyVersion,
    } satisfies SrsStatsCache<T>))
  } catch {
    // The dashboard still works when browser storage is disabled or full.
  }
}

export function notifySrsStatsChanged(userId: string) {
  if (typeof window === "undefined") return

  const dirtyVersion = `${Date.now()}-${Math.random().toString(36).slice(2)}`
  try {
    window.localStorage.setItem(dirtyKey(userId), dirtyVersion)
  } catch {
    // The same-tab event below still refreshes an open dashboard.
  }
  window.dispatchEvent(new CustomEvent(SRS_STATS_CHANGED_EVENT, { detail: { userId } }))
}
