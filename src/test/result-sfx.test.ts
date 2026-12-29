import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

type MockOscillator = {
  type: OscillatorType
  frequency: { setValueAtTime: ReturnType<typeof vi.fn> }
  detune: { setValueAtTime: ReturnType<typeof vi.fn> }
  connect: ReturnType<typeof vi.fn>
  start: ReturnType<typeof vi.fn>
  stop: ReturnType<typeof vi.fn>
}

function installMockAudioContext() {
  const oscillators: MockOscillator[] = []
  class MockAudioContext {
    state = "running"
    currentTime = 0
    destination = {}
    resume = vi.fn().mockResolvedValue(undefined)
    createOscillator = vi.fn(() => {
      const osc: MockOscillator = {
        type: "sine",
        frequency: { setValueAtTime: vi.fn() },
        detune: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      }
      oscillators.push(osc)
      return osc
    })
    createGain = vi.fn(() => ({
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    }))
  }

  vi.stubGlobal("AudioContext", MockAudioContext)
  return oscillators
}

describe("result SFX helpers", () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("does not throw when AudioContext is unavailable", async () => {
    vi.stubGlobal("AudioContext", undefined)
    vi.stubGlobal("webkitAudioContext", undefined)
    const sfx = await import("@/lib/answer-sfx")

    expect(() => sfx.playResultEnterSfx()).not.toThrow()
    expect(() => sfx.playCounterTickSfx(0.5, "positive")).not.toThrow()
    expect(() => sfx.playCategoryLandSfx("neutral")).not.toThrow()
    expect(() => sfx.playPercentTickSfx(50)).not.toThrow()
    expect(() => sfx.playResultCompleteSfx(100)).not.toThrow()
  })

  it("schedules expected note counts for playResultCompleteSfx accuracy tiers", async () => {
    const oscillators = installMockAudioContext()
    const sfx = await import("@/lib/answer-sfx")

    const cases: Array<[number, number]> = [
      [100, 11],
      [85, 8],
      [60, 5],
      [30, 3],
    ]

    for (const [accuracy, expectedNotes] of cases) {
      const before = oscillators.length
      sfx.playResultCompleteSfx(accuracy)
      expect(oscillators.length - before).toBe(expectedNotes)
    }
  })

  it("clamps out-of-range percentages to valid positive frequencies", async () => {
    const oscillators = installMockAudioContext()
    const sfx = await import("@/lib/answer-sfx")

    sfx.playPercentTickSfx(-10)
    sfx.playPercentTickSfx(150)

    expect(oscillators).toHaveLength(2)
    expect(oscillators[0].frequency.setValueAtTime).toHaveBeenCalledWith(440, 0)
    expect(oscillators[1].frequency.setValueAtTime).toHaveBeenCalledWith(880, 0)
  })
})
