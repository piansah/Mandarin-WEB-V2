import { describe, expect, it } from "vitest"
import {
  deriveThreadTitle,
  extractHskLevel,
  formatForumRelativeTime,
  sanitizeSessionSnapshot,
  validateReplyInput,
  validateThreadInput,
} from "@/lib/forum"

describe("validateThreadInput", () => {
  it("accepts valid input without title and derives title from first line", () => {
    const res = validateThreadInput({
      body: "  \n  Cara   hafal HSK 1 paling cepat?\nDetail tambahan di baris dua  ",
      category: "tips",
      hskLevel: 1,
    })
    expect(res.ok).toBe(true)
    if (res.ok) {
      expect(res.value).toEqual({
        title: "Cara hafal HSK 1 paling cepat?",
        body: "Cara   hafal HSK 1 paling cepat?\nDetail tambahan di baris dua",
        category: "tips",
        hskLevel: 1,
      })
    }
    expect(deriveThreadTitle("x".repeat(150)).length).toBe(100)
  })

  it("rejects invalid or code-only category, short body, and out-of-range HSK", () => {
    expect(validateThreadInput({ body: "Update fitur baru sudah rilis!", category: "pengumuman" }).ok).toBe(false)
    expect(validateThreadInput({ body: "Isi cukup panjang", category: "ngawur" }).ok).toBe(false)
    expect(validateThreadInput({ body: "abc", category: "diskusi" }).ok).toBe(false)
    expect(validateThreadInput({ body: "Isi cukup panjang", category: "diskusi", hskLevel: 7 }).ok).toBe(false)
  })
})

describe("validateReplyInput", () => {
  it("enforces min and max lengths", () => {
    expect(validateReplyInput("a").ok).toBe(false)
    expect(validateReplyInput("  Mantap!  ")).toEqual({ ok: true, value: "Mantap!" })
    expect(validateReplyInput("x".repeat(3001)).ok).toBe(false)
  })
})

describe("sanitizeSessionSnapshot", () => {
  it("clamps accuracy, truncates strings, limits stats to 4, and normalizes tones", () => {
    const snap = sanitizeSessionSnapshot({
      session_type: "Flashcard",
      title: "A".repeat(120),
      subtitle: "  HSK 1 Deck 2  ",
      hsk_level: 2,
      accuracy: 123.6,
      xp_earned: 40,
      stats: [
        { label: "Mudah", value: 10.4, tone: "positive" },
        { label: "Ingat", value: 4, tone: "invalid-tone" },
        { label: "Sulit", value: -2, tone: "warn" },
        { label: "Lupa", value: 1, tone: "negative" },
        { label: "Extra", value: 9, tone: "neutral" },
      ],
    })

    expect(snap).not.toBeNull()
    expect(snap?.title.length).toBe(100)
    expect(snap?.subtitle).toBe("HSK 1 Deck 2")
    expect(snap?.accuracy).toBe(100)
    expect(snap?.xp_earned).toBe(40)
    expect(snap?.stats).toHaveLength(4)
    expect(snap?.stats?.[1].tone).toBe("neutral")
    expect(snap?.stats?.[2].value).toBe(0)
  })

  it("returns null for malformed input", () => {
    expect(sanitizeSessionSnapshot(null)).toBeNull()
    expect(sanitizeSessionSnapshot({ title: "Only title" })).toBeNull()
    expect(sanitizeSessionSnapshot({ session_type: "Quiz", title: "Deck 1", accuracy: Number.NaN })).toBeNull()
  })

  it("preserves safe story fields and strips unsafe cover URLs or invalid slugs", () => {
    const valid = sanitizeSessionSnapshot({
      session_type: "Membaca Cerita",
      title: "Kancil Pintar",
      title_zh: "聪明的小鹿",
      story_slug: "kancil-pintar_1",
      cover_url: "https://example.com/cover.jpg",
      accuracy: 100,
      xp_earned: 36,
    })
    expect(valid?.title_zh).toBe("聪明的小鹿")
    expect(valid?.story_slug).toBe("kancil-pintar_1")
    expect(valid?.cover_url).toBe("https://example.com/cover.jpg")

    const unsafe = sanitizeSessionSnapshot({
      session_type: "Membaca Cerita",
      title: "Test",
      story_slug: "../hack",
      cover_url: "javascript:alert(1)",
      accuracy: 100,
    })
    expect(unsafe?.story_slug).toBeUndefined()
    expect(unsafe?.cover_url).toBeUndefined()

    const hex6 = sanitizeSessionSnapshot({
      session_type: "Membaca Cerita",
      title: "Test",
      accent_color: " #5b3b1e ",
      accuracy: 100,
    })
    const hex3 = sanitizeSessionSnapshot({
      session_type: "Membaca Cerita",
      title: "Test",
      accent_color: "#abc",
      accuracy: 100,
    })
    const badColor = sanitizeSessionSnapshot({
      session_type: "Membaca Cerita",
      title: "Test",
      accent_color: "red; background:url(javascript:alert(1))",
      accuracy: 100,
    })
    expect(hex6?.accent_color).toBe("#5b3b1e")
    expect(hex3?.accent_color).toBe("#abc")
    expect(badColor?.accent_color).toBeUndefined()
  })

  it("preserves valid achievement_kind and strips arbitrary values", () => {
    const titleSnap = sanitizeSessionSnapshot({
      session_type: "Gelar Baru",
      title: "Peniti Goresan",
      achievement_kind: "title",
      accuracy: 100,
    })
    const badgeSnap = sanitizeSessionSnapshot({
      session_type: "Badge Baru",
      title: "Streak 7 Hari",
      achievement_kind: "badge",
      cover_url: "/badge/streak/7_hari.png",
      accuracy: 100,
    })
    const invalidSnap = sanitizeSessionSnapshot({
      session_type: "Other",
      title: "Test",
      achievement_kind: "unknown",
      accuracy: 100,
    })
    const inferredTitleSnap = sanitizeSessionSnapshot({
      session_type: "Gelar Baru",
      title: "Penghimpun Aksara",
      accuracy: 100,
    })
    const inferredBadgeSnap = sanitizeSessionSnapshot({
      session_type: "Badge Baru",
      title: "Streak 7 Hari",
      accuracy: 100,
    })
    expect(titleSnap?.achievement_kind).toBe("title")
    expect(badgeSnap?.achievement_kind).toBe("badge")
    expect(invalidSnap?.achievement_kind).toBeUndefined()
    expect(inferredTitleSnap?.achievement_kind).toBe("title")
    expect(inferredBadgeSnap?.achievement_kind).toBe("badge")
  })
})

describe("extractHskLevel", () => {
  it("extracts HSK levels 1-6 and rejects invalid values", () => {
    expect(extractHskLevel("HSK 1 - Pemula")).toBe(1)
    expect(extractHskLevel("Latihan hsk6")).toBe(6)
    expect(extractHskLevel("HSK 9")).toBeNull()
    expect(extractHskLevel(null)).toBeNull()
  })
})

describe("formatForumRelativeTime", () => {
  const now = new Date("2026-12-30T12:00:00Z")

  it("formats recent timestamps in Indonesian", () => {
    expect(formatForumRelativeTime("2026-12-30T11:59:30Z", now)).toBe("baru saja")
    expect(formatForumRelativeTime("2026-12-30T11:45:00Z", now)).toBe("15 mnt lalu")
    expect(formatForumRelativeTime("2026-12-30T09:00:00Z", now)).toBe("3 jam lalu")
    expect(formatForumRelativeTime("2026-12-28T12:00:00Z", now)).toBe("2 hari lalu")
    expect(formatForumRelativeTime("2026-12-16T12:00:00Z", now)).toBe("2 mgg lalu")
  })
})
