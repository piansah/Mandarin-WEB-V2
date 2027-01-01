export type TtsSpeed = {
  rate: number
  label: string
}

export const TTS_SPEEDS: TtsSpeed[] = [
  { rate: 0.9, label: "🔊 Normal" },
  { rate: 0.6, label: "🐢 Pelan" },
  { rate: 0.4, label: "🐌 Lambat" },
]

const TAP_SPEED_RESET_MS = 30_000

let tapText: string | null = null
let tapCount = 0
let tapTimer: ReturnType<typeof setTimeout> | null = null
let badgeTimer: ReturnType<typeof setTimeout> | null = null
let badgePositionObserver: ResizeObserver | null = null
let badgePositionTarget: HTMLElement | null = null

export function getTapCount(): number {
  return tapCount
}

export function resetTapSpeedTimer() {
  if (tapTimer) clearTimeout(tapTimer)
  tapTimer = setTimeout(() => {
    tapCount = 0
    tapText = null
  }, TAP_SPEED_RESET_MS)
}

export function selectTapSpeed(text: string): TtsSpeed {
  if (text !== tapText) {
    tapCount = 0
    tapText = text
  }

  const speed = TTS_SPEEDS[tapCount % TTS_SPEEDS.length]
  resetTapSpeedTimer()
  return speed
}

export function markTapSpeedPlayed(text: string) {
  if (tapText !== text) return
  tapCount += 1
  resetTapSpeedTimer()
}

export function resetTapSpeedState() {
  tapText = null
  tapCount = 0
  if (tapTimer) clearTimeout(tapTimer)
  tapTimer = null
}

function positionSpeedBadge(badge: HTMLElement) {
  const content = document.querySelector<HTMLElement>('[data-slot="sidebar-inset"]')
  if (!content) {
    badge.style.left = "50%"
    badgePositionObserver?.disconnect()
    badgePositionObserver = null
    badgePositionTarget = null
    return
  }

  const rect = content.getBoundingClientRect()
  badge.style.left = `${rect.left + rect.width / 2}px`

  if (badgePositionTarget !== content && typeof ResizeObserver !== "undefined") {
    badgePositionObserver?.disconnect()
    badgePositionTarget = content
    badgePositionObserver = new ResizeObserver(() => {
      const updatedRect = content.getBoundingClientRect()
      badge.style.left = `${updatedRect.left + updatedRect.width / 2}px`
    })
    badgePositionObserver.observe(content)
  }
}

export function showSpeedBadge(label: string, persistent = false) {
  if (typeof document === "undefined") return

  let badge = document.getElementById("tts-speed-badge")
  if (!badge) {
    badge = document.createElement("div")
    badge.id = "tts-speed-badge"
    badge.setAttribute("role", "status")
    badge.setAttribute("aria-live", "polite")
    badge.className = "tts-speed-badge"
    document.body.appendChild(badge)
  }

  positionSpeedBadge(badge)
  badge.textContent = `${label}`
  badge.dataset.kind = label.startsWith("Kalimat baru") || label.startsWith("🔊 Normal") ? "new" : "speed"
  badge.dataset.visible = "true"
  if (badgeTimer) clearTimeout(badgeTimer)
  if (persistent) {
    badgeTimer = null
    return
  }
  badgeTimer = setTimeout(() => {
    badge?.removeAttribute("data-visible")
    badgePositionObserver?.disconnect()
    badgePositionObserver = null
    badgePositionTarget = null
  }, 1600)
}

export function hideSpeedBadge() {
  if (badgeTimer) clearTimeout(badgeTimer)
  badgeTimer = null
  if (typeof document !== "undefined") document.getElementById("tts-speed-badge")?.removeAttribute("data-visible")
  badgePositionObserver?.disconnect()
  badgePositionObserver = null
  badgePositionTarget = null
}
