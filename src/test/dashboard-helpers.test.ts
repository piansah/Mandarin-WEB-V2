import { afterEach, describe, expect, it } from "vitest"
import {
  computeMasterySummary,
  getGreetingPeriod,
  getLocalDateKey,
  getSavedListeningProgress,
  sortReadyListeningSets,
} from "@/lib/dashboard-helpers"

describe("dashboard-helpers", () => {
  afterEach(() => {
    window.localStorage.clear()
  })

  it("maps hours to Indonesian greeting periods", () => {
    expect(getGreetingPeriod(2)).toEqual({ period: "night", label: "Selamat Malam" })
    expect(getGreetingPeriod(7)).toEqual({ period: "morning", label: "Selamat Pagi" })
    expect(getGreetingPeriod(13)).toEqual({ period: "day", label: "Selamat Siang" })
    expect(getGreetingPeriod(16)).toEqual({ period: "afternoon", label: "Selamat Sore" })
    expect(getGreetingPeriod(20)).toEqual({ period: "night", label: "Selamat Malam" })
  })

  it("formats local date keys as YYYY-MM-DD", () => {
    expect(getLocalDateKey(new Date(2027, 0, 5))).toBe("2027-01-05")
    expect(getLocalDateKey(new Date(2027, 10, 19))).toBe("2027-11-19")
  })

  it("reads saved listening progress safely", () => {
    expect(getSavedListeningProgress("set-1")).toEqual({ started: false, finished: false })
    window.localStorage.setItem("listening_practice:set-1", JSON.stringify({ version: 1, finished: false }))
    expect(getSavedListeningProgress("set-1")).toEqual({ started: true, finished: false })
    window.localStorage.setItem("listening_practice:set-2", "{broken-json")
    expect(getSavedListeningProgress("set-2")).toEqual({ started: false, finished: false })
  })

  it("filters and sorts ready listening sets by HSK level then sort order", () => {
    const sets = [
      { id: "c", title: "Locked", hsk_level: 1, sort_order: 1, question_count: 10, is_unlocked: false },
      { id: "d", title: "Too short", hsk_level: 1, sort_order: 2, question_count: 9, is_unlocked: true },
      { id: "b", title: "HSK 2", hsk_level: 2, sort_order: 1, question_count: 10, is_unlocked: true },
      { id: "a", title: "HSK 1", hsk_level: 1, sort_order: 3, question_count: 12, is_unlocked: true },
    ]
    expect(sortReadyListeningSets(sets).map((s) => s.id)).toEqual(["a", "b"])
  })

  it("computes mastery percentage and totals", () => {
    expect(computeMasterySummary({ mudah: 10, ingat: 5, sulit: 3, lupa: 2, totalCards: 50 })).toEqual({
      mastered: 15,
      reviewed: 20,
      pctDikuasai: 30,
    })
    expect(computeMasterySummary({ mudah: 0, ingat: 0, sulit: 0, lupa: 0, totalCards: 0 })).toEqual({
      mastered: 0,
      reviewed: 0,
      pctDikuasai: 0,
    })
  })
})
