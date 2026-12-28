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

function playNotes(notes: Array<{ freq: number; delay: number; duration: number; type: OscillatorType; peak: number }>) {
  const ctx = getAudioContext()
  if (!ctx) return
  try {
    const now = ctx.currentTime
    for (const n of notes) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = n.type
      osc.frequency.setValueAtTime(n.freq, now + n.delay)
      gain.gain.setValueAtTime(0.001, now + n.delay)
      gain.gain.exponentialRampToValueAtTime(n.peak, now + n.delay + 0.015)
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
