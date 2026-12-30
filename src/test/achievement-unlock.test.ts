import { describe, expect, it } from "vitest"
import { diffUnlockedAchievements } from "@/lib/achievement-unlock"
import { BADGES } from "@/lib/user-profile"

describe("diffUnlockedAchievements", () => {
  it("returns empty array on first-time null baseline (no spam)", () => {
    const res = diffUnlockedAchievements(null, {
      title: "Peniti Goresan",
      level: 3,
      totalScore: 250,
      badges: ["streak_7", "vocabulary_100"],
    })
    expect(res).toEqual([])
  })

  it("returns empty array when title and badges are unchanged", () => {
    const res = diffUnlockedAchievements(
      { title: "Peniti Goresan", level: 3, badges: ["streak_7"] },
      { title: "Peniti Goresan", level: 4, totalScore: 320, badges: ["streak_7"] },
    )
    expect(res).toEqual([])
  })

  it("detects new title on level-up and ignores lower-level title changes", () => {
    const up = diffUnlockedAchievements(
      { title: "Murid Luar", level: 2, badges: [] },
      { title: "Peniti Goresan", level: 3, totalScore: 210, badges: [] },
    )
    expect(up).toEqual([
      { kind: "title", name: "Peniti Goresan", level: 3, totalScore: 210 },
    ])

    const down = diffUnlockedAchievements(
      { title: "Peniti Goresan", level: 5, badges: [] },
      { title: "Murid Luar", level: 2, totalScore: 120, badges: [] },
    )
    expect(down).toEqual([])
  })

  it("returns title first followed by newly unlocked badges with metadata", () => {
    const res = diffUnlockedAchievements(
      { title: "Murid Luar", level: 2, badges: ["streak_7"] },
      {
        title: "Peniti Goresan",
        level: 3,
        totalScore: 240,
        badges: ["streak_7", "vocabulary_100", "quiz_deck_perfect_1"],
      },
    )

    expect(res).toHaveLength(3)
    expect(res[0]).toEqual({
      kind: "title",
      name: "Peniti Goresan",
      level: 3,
      totalScore: 240,
    })
    expect(res[1]).toEqual({
      kind: "badge",
      key: "vocabulary_100",
      name: BADGES.vocabulary_100.name,
      description: BADGES.vocabulary_100.description,
      image: BADGES.vocabulary_100.image,
    })
    expect(res[2]).toEqual({
      kind: "badge",
      key: "quiz_deck_perfect_1",
      name: BADGES.quiz_deck_perfect_1.name,
      description: BADGES.quiz_deck_perfect_1.description,
      image: BADGES.quiz_deck_perfect_1.image,
    })
  })
})
