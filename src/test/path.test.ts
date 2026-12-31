import { describe, expect, it } from "vitest"
import { pickNextStepAction, resolveUnlockedHskLevels } from "@/lib/path"

describe("learning path helpers", () => {
  it("always unlocks HSK 1 by default and cascades higher tiers", () => {
    expect([...resolveUnlockedHskLevels(null)]).toEqual([1])
    expect([...resolveUnlockedHskLevels(["invalid"])]).toEqual([1])
    expect([...resolveUnlockedHskLevels(["aksara"])]).toEqual([1, 2])
    expect([...resolveUnlockedHskLevels(["menengah"])]).toEqual([1, 2, 3])
    expect([...resolveUnlockedHskLevels(["lanjut"])]).toEqual([1, 2, 3, 4])
    expect([...resolveUnlockedHskLevels(["master"])]).toEqual([1, 2, 3, 4, 5, 6])
  })

  it("picks next actionable item in curriculum priority order", () => {
    expect(
      pickNextStepAction({
        nextModule: { slug: "m-1", title: "Sapaan Dasar" },
        nextDeck: { id: 1, title: "Deck 1" },
      }),
    ).toEqual({
      kind: "modul",
      label: "Modul",
      title: "Sapaan Dasar",
      href: "/dashboard/modul/m-1",
    })

    expect(
      pickNextStepAction({
        nextDeck: { id: 2, title: "Deck 2" },
        nextSentenceSet: { key: "s-1", title: "Kalimat 1" },
      }),
    ).toEqual({
      kind: "kosakata",
      label: "Kosakata",
      title: "Deck 2",
      href: "/dashboard/flashcard/2",
    })

    expect(
      pickNextStepAction({
        nextListening: { id: "l-1", title: "Dialog 1" },
        nextStory: { slug: "cerita-1", title: "Pagi di Beijing" },
      }),
    ).toEqual({
      kind: "mendengarkan",
      label: "Mendengarkan",
      title: "Dialog 1",
      href: "/dashboard/latihan-mendengar/l-1",
    })

    expect(pickNextStepAction({})).toBeNull()
  })
})
