export type LevelBreakdown = {
  mudah: number
  ingat: number
  sulit: number
  lupa: number
  notStarted: number
  totalCards: number
  due: number
  dueWords: string[]
}

export type SrsStats = {
  total: number
  mature: number
  due: number
  dueWords: string[]
  hafalToday: number
  lupaToday: number
  pctToday: number
  totalToday: number
  mudah: number
  ingat: number
  sulit: number
  lupa: number
  notStarted: number
  totalCards: number
  hskLevels: number[]
  byLevel: Record<number, LevelBreakdown>
}

export type ActiveDeckHero = {
  id: number
  title: string
  hsk_level: number
  currentStep: number
  totalSteps: number
  stepName: string
  remainingMinutes: number
  percent: number
  watermarkList: string[]
  actionUrl: string
  isCompletedToday: boolean
}

export type CurrentListeningSet = { id: string; title: string; isResuming: boolean }

export type NextContentSnapshot = {
  nextDeck: { id: number; title: string; hsk_level: number } | null
  activeDeckHero: ActiveDeckHero | null
  nextModule: { slug: string; title: string } | null
  nextEstafet: { key: string; title: string } | null
  nextListeningSet: CurrentListeningSet | null
  deckQuotaMet: boolean
  runningDeckHsk: number | null
}

export type ListeningDashboardSet = {
  id: string
  title: string
  hsk_level: number | null
  sort_order: number
  question_count: number
  is_unlocked: boolean
}

export type GreetingPeriod = "morning" | "day" | "afternoon" | "night"

export function getGreetingPeriod(hour: number): { period: GreetingPeriod; label: string } {
  if (hour >= 18 || hour < 4) return { period: "night", label: "Selamat Malam" }
  if (hour >= 15) return { period: "afternoon", label: "Selamat Sore" }
  if (hour >= 11) return { period: "day", label: "Selamat Siang" }
  return { period: "morning", label: "Selamat Pagi" }
}

export function getLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
}

export function getSavedListeningProgress(setId: string): { started: boolean; finished: boolean } {
  if (typeof window === "undefined") return { started: false, finished: false }
  try {
    const raw = window.localStorage.getItem(`listening_practice:${setId}`)
    if (!raw) return { started: false, finished: false }
    const value = JSON.parse(raw) as { version?: unknown; finished?: unknown }
    if (value.version !== 1) return { started: false, finished: false }
    return { started: true, finished: value.finished === true }
  } catch {
    return { started: false, finished: false }
  }
}

export function sortReadyListeningSets(sets: ListeningDashboardSet[]): ListeningDashboardSet[] {
  return [...sets]
    .filter((set) => set.is_unlocked && set.question_count >= 10)
    .sort((left, right) => (left.hsk_level ?? Number.MAX_SAFE_INTEGER) - (right.hsk_level ?? Number.MAX_SAFE_INTEGER)
      || left.sort_order - right.sort_order
      || left.title.localeCompare(right.title)
      || left.id.localeCompare(right.id))
}

export function computeMasterySummary(data: { mudah: number; ingat: number; sulit: number; lupa: number; totalCards: number }) {
  const mastered = data.mudah + data.ingat
  const reviewed = data.mudah + data.ingat + data.sulit + data.lupa
  const pctDikuasai = data.totalCards > 0 ? Math.round((mastered / data.totalCards) * 100) : 0
  return { mastered, reviewed, pctDikuasai }
}
