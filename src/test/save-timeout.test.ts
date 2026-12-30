import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { withSaveTimeout } from "@/components/flashcard-session/use-flashcard-session"

describe("withSaveTimeout", () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it("resolves when the promise finishes before the timeout", async () => {
    const result = withSaveTimeout(Promise.resolve("ok"), 1000)
    await expect(result).resolves.toBe("ok")
  })

  it("rejects cleanly when the promise hangs past the timeout", async () => {
    const never = new Promise<string>(() => {})
    const result = withSaveTimeout(never, 500)
    vi.advanceTimersByTime(500)
    await expect(result).rejects.toThrow("Penyimpanan melebihi batas waktu.")
  })
})
