import { describe, expect, it } from "vitest"
import {
  DEFAULT_PREVIEW_WORDS,
  getReviewCardFontClass,
  resolveReviewPreviewWords,
} from "@/components/dashboard-review-card"

describe("dashboard-review-card helpers", () => {
  it("trims, strips empty entries, and deduplicates words while preserving order", () => {
    expect(resolveReviewPreviewWords([" 你好 ", "", "谢谢", "你好", "  ", "再见"])).toEqual([
      "你好",
      "谢谢",
      "再见",
    ])
  })

  it("falls back to default preview words when input is empty or whitespace", () => {
    expect(resolveReviewPreviewWords([])).toEqual(DEFAULT_PREVIEW_WORDS)
    expect(resolveReviewPreviewWords(["", "   "])).toEqual(DEFAULT_PREVIEW_WORDS)
  })

  it("picks appropriate font size classes based on character length", () => {
    expect(getReviewCardFontClass("学")).toBe("text-3xl sm:text-4xl")
    expect(getReviewCardFontClass("你好")).toBe("text-3xl sm:text-4xl")
    expect(getReviewCardFontClass("对不起")).toBe("text-2xl sm:text-3xl")
    expect(getReviewCardFontClass("没关系啊")).toBe("text-xl sm:text-2xl")
  })
})
