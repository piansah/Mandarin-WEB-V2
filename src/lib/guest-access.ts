export const GUEST_ALLOWED_HSK_LEVEL = 1

export const GUEST_SESSION_LIMITS = {
  modul: 3,
  kosakata: 3,
  kalimat: 3,
  mendengarkan: 3,
  membaca: 3,
  video: 0,
} as const

export type GuestSessionKind = keyof typeof GUEST_SESSION_LIMITS

export function getGuestAllowedModulSlugs(
  modules: Array<{ slug: string; level: { code: string } }>,
): Set<string> {
  const allowed = new Set<string>()
  for (const mod of modules) {
    if (mod.level.code.toLowerCase() !== `hsk${GUEST_ALLOWED_HSK_LEVEL}`) continue
    allowed.add(mod.slug)
    if (allowed.size >= GUEST_SESSION_LIMITS.modul) break
  }
  return allowed
}

export function getGuestAllowedFlashcardSetIds(
  sets: Array<{ id: number; hsk_level: number | null }>,
): Set<number> {
  const allowed = new Set<number>()
  for (const set of sets) {
    if ((set.hsk_level ?? GUEST_ALLOWED_HSK_LEVEL) !== GUEST_ALLOWED_HSK_LEVEL) continue
    allowed.add(set.id)
    if (allowed.size >= GUEST_SESSION_LIMITS.kosakata) break
  }
  return allowed
}

export function getGuestAllowedHanziSetKeys(
  sets: Array<{ key: string; hsk_level: number }>,
): Set<string> {
  const allowed = new Set<string>()
  for (const set of sets) {
    if (set.hsk_level !== GUEST_ALLOWED_HSK_LEVEL) continue
    allowed.add(set.key)
    if (allowed.size >= GUEST_SESSION_LIMITS.kalimat) break
  }
  return allowed
}

export function getGuestAllowedListeningSetIds(
  sets: Array<{ id: string; title: string; hsk_level: number | null; sort_order: number }>,
): Set<string> {
  const ordered = [...sets].sort((left, right) => {
    const leftHsk = left.hsk_level ?? Number.MAX_SAFE_INTEGER
    const rightHsk = right.hsk_level ?? Number.MAX_SAFE_INTEGER
    return leftHsk - rightHsk
      || left.sort_order - right.sort_order
      || left.title.localeCompare(right.title)
      || left.id.localeCompare(right.id)
  })
  const allowed = new Set<string>()
  for (const set of ordered) {
    if (set.hsk_level !== GUEST_ALLOWED_HSK_LEVEL) continue
    allowed.add(set.id)
    if (allowed.size >= GUEST_SESSION_LIMITS.mendengarkan) break
  }
  return allowed
}

type StoryLike = {
  id: string
  hsk_level: number
  sort_order?: number | null
  story_sentences?: Array<{ count: number }>
}

function getGuestAllowedStories<T extends StoryLike>(stories: T[]): T[] {
  return [...stories]
    .filter((story) => {
      if (story.hsk_level !== GUEST_ALLOWED_HSK_LEVEL) return false
      if (story.story_sentences === undefined) return true
      return (story.story_sentences[0]?.count ?? 0) > 0
    })
    .sort((a, b) => (a.sort_order ?? Number.MAX_SAFE_INTEGER) - (b.sort_order ?? Number.MAX_SAFE_INTEGER))
    .slice(0, GUEST_SESSION_LIMITS.membaca)
}

export function getGuestAllowedStoryIds(stories: StoryLike[]): Set<string> {
  return new Set(getGuestAllowedStories(stories).map((story) => story.id))
}

export function getGuestAllowedStorySlugs(
  stories: Array<StoryLike & { slug: string }>,
): Set<string> {
  return new Set(getGuestAllowedStories(stories).map((story) => story.slug))
}
