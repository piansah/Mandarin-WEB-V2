import { describe, expect, it } from "vitest"
import {
  clampSentenceIndex,
  computeReadingProgressPct,
  extractDominantHexFromImageData,
  shouldClosePanelSheet,
} from "@/lib/story-reader-helpers"

describe("story-reader-helpers", () => {
  it("clamps sentence index within valid bounds", () => {
    expect(clampSentenceIndex(-1, 5)).toBe(0)
    expect(clampSentenceIndex(2, 5)).toBe(2)
    expect(clampSentenceIndex(99, 5)).toBe(4)
    expect(clampSentenceIndex(3, 0)).toBe(0)
  })

  it("computes reading progress percentage safely", () => {
    expect(computeReadingProgressPct(0, 1)).toBe(0)
    expect(computeReadingProgressPct(0, 5)).toBe(0)
    expect(computeReadingProgressPct(2, 5)).toBe(50)
    expect(computeReadingProgressPct(10, 5)).toBe(100)
  })

  it("decides bottom-sheet close by drag distance or velocity", () => {
    expect(shouldClosePanelSheet(120, 1000)).toBe(true)
    expect(shouldClosePanelSheet(60, 80)).toBe(true)
    expect(shouldClosePanelSheet(60, 500)).toBe(false)
    expect(shouldClosePanelSheet(10, 5)).toBe(false)
  })

  it("extracts dominant saturated hex color and ignores transparent/extreme pixels", () => {
    const pixels = new Uint8ClampedArray([
      255, 255, 255, 255, // white ignored
      0, 0, 0, 255,       // black ignored
      200, 40, 40, 50,    // transparent ignored
      30, 120, 200, 255,  // dominant blue
      32, 122, 202, 255,  // dominant blue
    ])
    expect(extractDominantHexFromImageData(pixels)).toBe("#1f79c9")
    expect(extractDominantHexFromImageData(new Uint8ClampedArray([255, 255, 255, 255]))).toBeNull()
  })
})
