/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   achievement-unlock.ts -- Detects newly unlocked titles & badges and persists per-user baseline */

import { BADGES, type BadgeKey } from "@/lib/user-profile"

export const ACHIEVEMENT_CELEBRATION_EVENT = "mandarin:achievement-celebration"
const BASELINE_KEY_PREFIX = "journey_seen_achievements_v1:"

export type AchievementSnapshot = {
  title: string
  level: number
  badges: BadgeKey[]
}

export type UnlockedAchievement =
  | { kind: "title"; name: string; level: number; totalScore: number }
  | { kind: "badge"; key: BadgeKey; name: string; description: string; image: string }

/**
 * Compares previous seen baseline with current profile progression.
 * Returns [] when prev is null so existing users are not spammed on first load.
 */
export function diffUnlockedAchievements(
  prev: AchievementSnapshot | null,
  current: {
    title: string
    level: number
    totalScore: number
    badges: BadgeKey[]
  },
): UnlockedAchievement[] {
  if (!prev) return []

  const unlocked: UnlockedAchievement[] = []

  if (current.title && current.title !== prev.title && current.level >= prev.level) {
    unlocked.push({
      kind: "title",
      name: current.title,
      level: current.level,
      totalScore: current.totalScore,
    })
  }

  const seenBadges = new Set<string>(prev.badges)
  for (const key of current.badges) {
    if (seenBadges.has(key)) continue
    const meta = BADGES[key]
    if (!meta) continue
    unlocked.push({
      kind: "badge",
      key,
      name: meta.name,
      description: meta.description,
      image: meta.image,
    })
  }

  return unlocked
}

export function readAchievementBaseline(userId: string): AchievementSnapshot | null {
  if (typeof window === "undefined" || !userId) return null
  try {
    const raw = window.localStorage.getItem(`${BASELINE_KEY_PREFIX}${userId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<AchievementSnapshot>
    if (
      typeof parsed?.title !== "string" ||
      typeof parsed?.level !== "number" ||
      !Array.isArray(parsed?.badges)
    ) {
      return null
    }
    return {
      title: parsed.title,
      level: parsed.level,
      badges: parsed.badges.filter((k): k is BadgeKey => typeof k === "string" && k in BADGES),
    }
  } catch {
    return null
  }
}

export function writeAchievementBaseline(
  userId: string,
  snapshot: AchievementSnapshot,
): void {
  if (typeof window === "undefined" || !userId) return
  try {
    window.localStorage.setItem(
      `${BASELINE_KEY_PREFIX}${userId}`,
      JSON.stringify(snapshot),
    )
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function dispatchAchievementCelebration(items: UnlockedAchievement[]): void {
  if (typeof window === "undefined" || items.length === 0) return
  window.dispatchEvent(
    new CustomEvent<UnlockedAchievement[]>(ACHIEVEMENT_CELEBRATION_EVENT, {
      detail: items,
    }),
  )
}
