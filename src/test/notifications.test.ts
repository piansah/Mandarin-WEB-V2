import { describe, expect, it } from "vitest"
import type { AnnouncementItem } from "@/lib/announcements"
import type { UnlockedAchievement } from "@/lib/achievement-unlock"
import {
  buildAchievementNotificationPayloads,
  buildAnnouncementNotifications,
  formatNotificationTime,
  mergeNotificationsFeed,
  type DbNotificationRow,
} from "@/lib/notifications"

const SAMPLE_ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: "release-2",
    version: "v2.4",
    tag: "fitur",
    date: "2026-12-30",
    dateLabel: "30 Des 2026",
    shortDate: "30 Des",
    title: "Forum Komunitas Baru",
    summary: "Diskusi dan bagikan hasil latihan langsung di forum.",
    highlights: [],
  },
  {
    id: "release-1",
    tag: "info",
    date: "2026-11-26",
    dateLabel: "26 Nov 2026",
    shortDate: "26 Nov",
    title: "Pembaruan Beranda",
    summary: "Tampilan beranda lebih ringkas.",
    highlights: [],
  },
]

describe("notifications helpers", () => {
  it("maps announcements with version, forum link, and seen state", () => {
    const items = buildAnnouncementNotifications(
      SAMPLE_ANNOUNCEMENTS,
      new Set(["release-1"]),
    )

    expect(items).toHaveLength(2)
    expect(items[0]).toMatchObject({
      id: "announcement:release-2",
      source: "announcement",
      announcementId: "release-2",
      tab: "updates",
      type: "announcement",
      title: "Forum Komunitas Baru (v2.4)",
      href: "/dashboard/forum?announcement=release-2",
      isRead: false,
      createdAt: "2026-12-30T00:00:00.000Z",
    })
    expect(items[1]).toMatchObject({
      id: "announcement:release-1",
      title: "Pembaruan Beranda",
      isRead: true,
    })
  })

  it("builds deduplicated achievement notification payloads", () => {
    const unlocked: UnlockedAchievement[] = [
      {
        kind: "badge",
        key: "streak_7",
        name: "Streak 7 Hari",
        description: "Belajar 7 hari berturut-turut",
        image: "/badges/streak-7.png",
      },
      {
        kind: "title",
        name: "Peziarah Kuil",
        level: 5,
        totalScore: 1500,
      },
    ]

    const payloads = buildAchievementNotificationPayloads("user-1", unlocked)
    expect(payloads).toEqual([
      {
        user_id: "user-1",
        category: "achievement",
        type: "badge",
        title: "Badge baru terbuka: Streak 7 Hari",
        body: "Belajar 7 hari berturut-turut",
        href: "/dashboard/profile",
        actor_id: null,
        dedupe_key: "badge:streak_7",
      },
      {
        user_id: "user-1",
        category: "achievement",
        type: "title",
        title: "Gelar baru terbuka: Peziarah Kuil",
        body: "Level 5 · 1.500 XP",
        href: "/dashboard/profile",
        actor_id: null,
        dedupe_key: "title:Peziarah Kuil",
      },
    ])
  })

  it("merges DB rows and announcements into sorted tabs with unread counts", () => {
    const rows: DbNotificationRow[] = [
      {
        id: "n-achievement",
        user_id: "user-1",
        category: "achievement",
        type: "badge",
        title: "Badge baru terbuka: Streak 7 Hari",
        body: "Belajar 7 hari berturut-turut",
        href: "/dashboard/profile",
        actor_id: null,
        dedupe_key: "badge:streak_7",
        is_read: false,
        created_at: "2026-12-30T10:00:00.000Z",
      },
      {
        id: "n-forum-like",
        user_id: "user-1",
        category: "forum",
        type: "forum_like",
        title: "Budi menyukai postinganmu",
        body: "Tips menghafal nada",
        href: "/dashboard/forum/thread-1",
        actor_id: "user-2",
        dedupe_key: "forum_like:thread-1:user-2",
        is_read: true,
        created_at: "2026-12-29T08:00:00.000Z",
      },
      {
        id: "n-forum-reply",
        user_id: "user-1",
        category: "forum",
        type: "forum_reply",
        title: "Ani membalas postinganmu",
        body: "Setuju banget!",
        href: "/dashboard/forum/thread-1",
        actor_id: "user-3",
        dedupe_key: "forum_reply:reply-1",
        is_read: false,
        created_at: "2026-12-30T11:00:00.000Z",
      },
    ]

    const feed = mergeNotificationsFeed(
      rows,
      SAMPLE_ANNOUNCEMENTS,
      new Set(["release-1"]),
    )

    expect(feed.updates.map((i) => i.id)).toEqual([
      "n-achievement",
      "announcement:release-2",
      "announcement:release-1",
    ])
    expect(feed.forum.map((i) => i.id)).toEqual(["n-forum-reply", "n-forum-like"])
    expect(feed.unreadUpdates).toBe(2)
    expect(feed.unreadForum).toBe(1)
    expect(feed.totalUnread).toBe(3)
  })

  it("formats relative Indonesian notification timestamps", () => {
    const now = new Date("2026-12-30T12:00:00.000Z")
    expect(formatNotificationTime("2026-12-30T11:59:30.000Z", now)).toBe("Baru saja")
    expect(formatNotificationTime("2026-12-30T11:45:00.000Z", now)).toBe("15 mnt lalu")
    expect(formatNotificationTime("2026-12-30T09:00:00.000Z", now)).toBe("3 jam lalu")
    expect(formatNotificationTime("2026-12-28T12:00:00.000Z", now)).toBe("2 hari lalu")
    expect(formatNotificationTime("2026-12-10T12:00:00.000Z", now)).toMatch(/10/)
    expect(formatNotificationTime("not-a-date", now)).toBe("")
  })
})
