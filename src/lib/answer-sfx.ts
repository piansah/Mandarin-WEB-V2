let sharedAudioCtx: AudioContext | null = null

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) return null
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
      sharedAudioCtx = new AudioCtx()
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume().catch(() => {})
    }
    return sharedAudioCtx
  } catch {
    return null
  }
}

function playNotes(notes: Array<{ freq: number; delay: number; duration: number; type: OscillatorType; peak: number; detune?: number; attack?: number }>) {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    for (const n of notes) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = n.type
      osc.frequency.setValueAtTime(n.freq, now + n.delay)
      if (n.detune && osc.detune) {
        osc.detune.setValueAtTime(n.detune, now + n.delay)
      }
      gain.gain.setValueAtTime(0.001, now + n.delay)
      gain.gain.exponentialRampToValueAtTime(n.peak, now + n.delay + (n.attack ?? 0.015))
      gain.gain.exponentialRampToValueAtTime(0.001, now + n.delay + n.duration)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + n.delay)
      osc.stop(now + n.delay + n.duration + 0.02)
    }
  } catch {
    // Ignore autoplay or AudioContext errors.
  }
}

export function playCorrectSfx() {
  if (typeof window === "undefined") return
  try {
    const sfx = new Audio("/sfx/dragon-studio-correct.mp3")
    sfx.volume = 0.7
    void sfx.play().catch(() => {
      playNotes([
        { freq: 659.25, delay: 0, duration: 0.16, type: "triangle", peak: 0.09 }, // E5
        { freq: 987.77, delay: 0.07, duration: 0.24, type: "triangle", peak: 0.09 }, // B5
      ])
    })
  } catch {
    playNotes([
      { freq: 659.25, delay: 0, duration: 0.16, type: "triangle", peak: 0.09 }, // E5
      { freq: 987.77, delay: 0.07, duration: 0.24, type: "triangle", peak: 0.09 }, // B5
    ])
  }
}

export function playWrongSfx() {
  playNotes([
    { freq: 240, delay: 0, duration: 0.16, type: "sine", peak: 0.09 },
    { freq: 185, delay: 0.08, duration: 0.24, type: "sine", peak: 0.09 },
  ])
}

export type ResultSfxTone = "positive" | "neutral" | "warn" | "negative"

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function playResultEnterSfx() {
  playNotes([
    { freq: 392.0, delay: 0, duration: 0.1, type: "triangle", peak: 0.05 }, // G4
    { freq: 523.25, delay: 0.06, duration: 0.14, type: "triangle", peak: 0.06 }, // C5
  ])
}

export function playCounterTickSfx(progress: number, tone: ResultSfxTone = "positive") {
  const p = clamp(progress, 0, 1)
  const freq =
    tone === "positive"
      ? 540 + p * 180
      : tone === "neutral"
        ? 480 + p * 140
        : tone === "warn"
          ? 400 + p * 100
          : 310 - p * 40
  playNotes([{ freq, delay: 0, duration: 0.032, type: "triangle", peak: 0.045 }])
}

export function playCategoryLandSfx(tone: ResultSfxTone) {
  const config: Record<ResultSfxTone, { freq: number; type: OscillatorType; peak: number }> = {
    positive: { freq: 783.99, type: "triangle", peak: 0.075 },
    neutral: { freq: 659.25, type: "triangle", peak: 0.07 },
    warn: { freq: 523.25, type: "sine", peak: 0.065 },
    negative: { freq: 329.63, type: "sine", peak: 0.06 },
  }
  const { freq, type, peak } = config[tone]
  playNotes([{ freq, delay: 0, duration: 0.12, type, peak }])
}

export function playPercentTickSfx(percent: number) {
  const p = clamp(percent, 0, 100)
  const freq = 440 + p * 4.4
  playNotes([{ freq, delay: 0, duration: 0.035, type: "sine", peak: 0.045 }])
}

export function playResultCompleteSfx(accuracy: number) {
  if (accuracy === 100) {
    playNotes([
      // Ascending fanfare pickup
      { freq: 392.0, delay: 0.0, duration: 0.14, type: "triangle", peak: 0.11 }, // G4
      { freq: 523.25, delay: 0.07, duration: 0.14, type: "triangle", peak: 0.12 }, // C5
      { freq: 659.25, delay: 0.14, duration: 0.14, type: "triangle", peak: 0.12 }, // E5
      { freq: 783.99, delay: 0.21, duration: 0.16, type: "triangle", peak: 0.13 }, // G5
      // Full resonant landing chord
      { freq: 261.63, delay: 0.3, duration: 0.85, type: "sine", peak: 0.14, attack: 0.02 }, // C4 bass
      { freq: 523.25, delay: 0.3, duration: 0.78, type: "triangle", peak: 0.1, attack: 0.02 }, // C5
      { freq: 659.25, delay: 0.3, duration: 0.78, type: "triangle", peak: 0.09, detune: 5, attack: 0.02 }, // E5
      { freq: 783.99, delay: 0.3, duration: 0.78, type: "triangle", peak: 0.09, detune: -5, attack: 0.02 }, // G5
      { freq: 1046.5, delay: 0.3, duration: 0.72, type: "sine", peak: 0.12, attack: 0.015 }, // C6 bell
      // High celebratory sparkle glints
      { freq: 1318.51, delay: 0.42, duration: 0.48, type: "sine", peak: 0.07, attack: 0.012 }, // E6
      { freq: 1567.98, delay: 0.5, duration: 0.58, type: "sine", peak: 0.065, attack: 0.012 }, // G6
    ])
    return
  }
  if (accuracy >= 80) {
    playNotes([
      // Pickup
      { freq: 523.25, delay: 0.0, duration: 0.14, type: "triangle", peak: 0.11 }, // C5
      { freq: 659.25, delay: 0.075, duration: 0.14, type: "triangle", peak: 0.11 }, // E5
      { freq: 783.99, delay: 0.15, duration: 0.16, type: "triangle", peak: 0.12 }, // G5
      // Warm landing chord
      { freq: 261.63, delay: 0.24, duration: 0.7, type: "sine", peak: 0.13, attack: 0.02 }, // C4 bass
      { freq: 523.25, delay: 0.24, duration: 0.64, type: "triangle", peak: 0.09, attack: 0.02 }, // C5
      { freq: 659.25, delay: 0.24, duration: 0.64, type: "triangle", peak: 0.085, detune: 4, attack: 0.02 }, // E5
      { freq: 783.99, delay: 0.24, duration: 0.64, type: "triangle", peak: 0.085, detune: -4, attack: 0.02 }, // G5
      { freq: 1046.5, delay: 0.24, duration: 0.6, type: "sine", peak: 0.1, attack: 0.015 }, // C6 bell
    ])
    return
  }
  if (accuracy >= 50) {
    playNotes([
      { freq: 523.25, delay: 0.0, duration: 0.14, type: "triangle", peak: 0.095 }, // C5
      { freq: 587.33, delay: 0.08, duration: 0.14, type: "triangle", peak: 0.095 }, // D5
      { freq: 261.63, delay: 0.17, duration: 0.43, type: "sine", peak: 0.1 }, // C4
      { freq: 659.25, delay: 0.17, duration: 0.43, type: "triangle", peak: 0.085 }, // E5
      { freq: 783.99, delay: 0.17, duration: 0.45, type: "triangle", peak: 0.095 }, // G5
    ])
    return
  }
  playNotes([
    { freq: 293.66, delay: 0.0, duration: 0.18, type: "sine", peak: 0.08 }, // D4
    { freq: 440.0, delay: 0.1, duration: 0.34, type: "sine", peak: 0.08 }, // A4
    { freq: 587.33, delay: 0.1, duration: 0.36, type: "sine", peak: 0.055 }, // D5
  ])
}
