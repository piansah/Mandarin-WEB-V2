import { describe, expect, it } from "vitest"
import { getSafeNextPath } from "@/lib/safe-redirect"
import { computeModuleStatuses, type ModulStatus } from "@/lib/modul"

describe("getSafeNextPath", () => {
  const origin = "https://journey.example.com"

  it("allows safe internal paths with query and hash", () => {
    expect(getSafeNextPath("/dashboard", origin)).toBe("/dashboard")
    expect(getSafeNextPath("/dashboard/modul?level=1#top", origin)).toBe("/dashboard/modul?level=1#top")
  })

  it("rejects open redirect attempts and falls back to root", () => {
    expect(getSafeNextPath(null, origin)).toBe("/")
    expect(getSafeNextPath("", origin)).toBe("/")
    expect(getSafeNextPath("//evil.com", origin)).toBe("/")
    expect(getSafeNextPath("/\\evil.com", origin)).toBe("/")
    expect(getSafeNextPath("https://evil.com/phish", origin)).toBe("/")
    expect(getSafeNextPath("@evil.com", origin)).toBe("/")
  })
})

describe("computeModuleStatuses", () => {
  const rawModules = [
    { id: "m1", level_id: "l1", slug: "s1", title: "Satu", description: null, order_index: 1, part_count: 1, has_quiz: true },
    { id: "m2", level_id: "l1", slug: "s2", title: "Dua", description: null, order_index: 2, part_count: 1, has_quiz: true },
    { id: "m3", level_id: "l1", slug: "s3", title: "Tiga", description: null, order_index: 3, part_count: 1, has_quiz: true },
  ]

  it("opens only the first module when there is no progress", () => {
    const statuses = computeModuleStatuses(rawModules, new Map())
    expect(statuses.get("m1")).toEqual({ status: "active", progressPercent: 0 })
    expect(statuses.get("m2")).toEqual({ status: "locked", progressPercent: 0 })
    expect(statuses.get("m3")).toEqual({ status: "locked", progressPercent: 0 })
  })

  it("unlocks the next module linearly after completion", () => {
    const progress = new Map<string, { status: ModulStatus; progress_percent: number }>([
      ["m1", { status: "completed", progress_percent: 100 }],
      ["m2", { status: "active", progress_percent: 45 }],
    ])
    const statuses = computeModuleStatuses(rawModules, progress)
    expect(statuses.get("m1")).toEqual({ status: "completed", progressPercent: 100 })
    expect(statuses.get("m2")).toEqual({ status: "active", progressPercent: 45 })
    expect(statuses.get("m3")).toEqual({ status: "locked", progressPercent: 0 })
  })

  it("marks every module completed when all are finished", () => {
    const progress = new Map<string, { status: ModulStatus; progress_percent: number }>([
      ["m1", { status: "completed", progress_percent: 100 }],
      ["m2", { status: "completed", progress_percent: 100 }],
      ["m3", { status: "completed", progress_percent: 100 }],
    ])
    const statuses = computeModuleStatuses(rawModules, progress)
    expect(statuses.get("m1")?.status).toBe("completed")
    expect(statuses.get("m2")?.status).toBe("completed")
    expect(statuses.get("m3")?.status).toBe("completed")
  })
})
