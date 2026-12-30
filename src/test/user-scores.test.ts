import { describe, expect, it } from "vitest"
import { parseQuizScoreMeta } from "@/lib/user-scores"

describe("parseQuizScoreMeta", () => {
  it("parses valid quiz stats metadata", () => {
    expect(parseQuizScoreMeta({ correct: 18, wrong: 2, skip: 0, total: 20 })).toEqual({
      correct: 18,
      wrong: 2,
      skip: 0,
      total: 20,
    })
  })

  it("rounds fractional numeric values", () => {
    expect(parseQuizScoreMeta({ correct: 17.6, wrong: 2.2, skip: 0.2, total: 20 })).toEqual({
      correct: 18,
      wrong: 2,
      skip: 0,
      total: 20,
    })
  })

  it("rejects missing, non-numeric, negative, or zero-total metadata", () => {
    expect(parseQuizScoreMeta(null)).toBeNull()
    expect(parseQuizScoreMeta([])).toBeNull()
    expect(parseQuizScoreMeta({ correct: "10", wrong: 0, skip: 0, total: 10 })).toBeNull()
    expect(parseQuizScoreMeta({ correct: 10, wrong: -1, skip: 0, total: 9 })).toBeNull()
    expect(parseQuizScoreMeta({ correct: 0, wrong: 0, skip: 0, total: 0 })).toBeNull()
  })
})
