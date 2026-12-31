import { describe, expect, it } from "vitest"
import {
  GUEST_SESSION_LIMITS,
  getGuestAllowedFlashcardSetIds,
  getGuestAllowedHanziSetKeys,
  getGuestAllowedListeningSetIds,
  getGuestAllowedModulSlugs,
  getGuestAllowedStoryIds,
  getGuestAllowedStorySlugs,
} from "@/lib/guest-access"

describe("guest access policy", () => {
  it("defines the expected per-feature guest session limits", () => {
    expect(GUEST_SESSION_LIMITS).toEqual({
      modul: 3,
      kosakata: 3,
      kalimat: 3,
      mendengarkan: 3,
      membaca: 3,
      video: 0,
    })
  })

  it("allows only the first 3 HSK 1 modules", () => {
    const allowed = getGuestAllowedModulSlugs([
      { slug: "hsk2-1", level: { code: "hsk2" } },
      { slug: "hsk1-1", level: { code: "hsk1" } },
      { slug: "hsk1-2", level: { code: "HSK1" } },
      { slug: "hsk1-3", level: { code: "hsk1" } },
      { slug: "hsk1-4", level: { code: "hsk1" } },
    ])
    expect([...allowed]).toEqual(["hsk1-1", "hsk1-2", "hsk1-3"])
  })

  it("allows only the first 3 HSK 1 flashcard decks (treating null hsk_level as 1)", () => {
    const allowed = getGuestAllowedFlashcardSetIds([
      { id: 10, hsk_level: 2 },
      { id: 1, hsk_level: 1 },
      { id: 2, hsk_level: null },
      { id: 3, hsk_level: 1 },
      { id: 4, hsk_level: 1 },
    ])
    expect([...allowed]).toEqual([1, 2, 3])
  })

  it("allows only the first 3 HSK 1 cumulative sentence sets", () => {
    const allowed = getGuestAllowedHanziSetKeys([
      { key: "hsk2-a", hsk_level: 2 },
      { key: "hsk1-a", hsk_level: 1 },
      { key: "hsk1-b", hsk_level: 1 },
      { key: "hsk1-c", hsk_level: 1 },
      { key: "hsk1-d", hsk_level: 1 },
    ])
    expect([...allowed]).toEqual(["hsk1-a", "hsk1-b", "hsk1-c"])
  })

  it("deterministically orders listening sets and allows only the first 3 HSK 1 sets", () => {
    const allowed = getGuestAllowedListeningSetIds([
      { id: "h2-1", title: "HSK2", hsk_level: 2, sort_order: 1 },
      { id: "h1-3", title: "Tiga", hsk_level: 1, sort_order: 3 },
      { id: "h1-4", title: "Empat", hsk_level: 1, sort_order: 4 },
      { id: "h1-1b", title: "Beta", hsk_level: 1, sort_order: 1 },
      { id: "h1-1a", title: "Alpha", hsk_level: 1, sort_order: 1 },
    ])
    expect([...allowed]).toEqual(["h1-1a", "h1-1b", "h1-3"])
  })

  it("allows only the first 3 available HSK 1 stories sorted by sort_order", () => {
    const stories = [
      { id: "s-empty", slug: "empty", hsk_level: 1, sort_order: 0, story_sentences: [{ count: 0 }] },
      { id: "s-h2", slug: "h2", hsk_level: 2, sort_order: 1, story_sentences: [{ count: 12 }] },
      { id: "s-3", slug: "three", hsk_level: 1, sort_order: 3, story_sentences: [{ count: 8 }] },
      { id: "s-1", slug: "one", hsk_level: 1, sort_order: 1, story_sentences: [{ count: 10 }] },
      { id: "s-4", slug: "four", hsk_level: 1, sort_order: 4, story_sentences: [{ count: 6 }] },
      { id: "s-2", slug: "two", hsk_level: 1, sort_order: 2, story_sentences: [{ count: 9 }] },
    ]
    expect([...getGuestAllowedStoryIds(stories)]).toEqual(["s-1", "s-2", "s-3"])
    expect([...getGuestAllowedStorySlugs(stories)]).toEqual(["one", "two", "three"])
  })
})
