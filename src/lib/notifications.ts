/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   notifications.ts -- Combined DB notifications + code-driven ANNOUNCEMENTS feed and helpers */

import { ANNOUNCEMENTS, type AnnouncementItem } from "@/lib/announcements"
import type { UnlockedAchievement } from "@/lib/achievement-unlock"
import { createClient, getClientUserId } from "@/lib/supabase/browser"

export const NOTIFICATIONS_CHANGED_EVENT = "mandarin:notifications-changed"
const SEEN_ANNOUNCEMENTS_KEY_PREFIX = "journey_seen_announcements_v1:"
const FETCH_LIMIT = 40

export type NotificationTab = "updates" | "forum"

export type NotificationType =
  | "badge"
  | "title"
  | "announcement"
  | "forum_reply"
  | "forum_mention"
  | "forum_like"
  | "forum_solved"
  | "forum_feedback_status"

export type DbNotificationRow = {
  id: string
  user_id: string
  category: string
  type: string
  title: string
  body: string | null
  href: string
  actor_id: string | null
  dedupe_key: string | null
  is_read: boolean
  created_at: string
}

export type NotificationItem = {
  id: string
  source: "db" | "announcement"
  announcementId?: string
  tab: NotificationTab
  type: NotificationType
  title: string
  body: string | null
  href: string
  isRead: boolean
  createdAt: string
}

export type NotificationsFeed = {
  updates: NotificationItem[]
  forum: NotificationItem[]
  unreadUpdates: number
  unreadForum: number
  totalUnread: number
}

const EMPTY_FEED: NotificationsFeed = {
  updates: [],
  forum: [],
  unreadUpdates: 0,
  unreadForum: 0,
  totalUnread: 0,
}

const VALID_DB_TYPES = new Set<NotificationType>([
  "badge",
  "title",
  "forum_reply",
  "forum_mention",
  "forum_like",
  "forum_solved",
  "forum_feedback_status",
])

function normalizeDbType(raw: string, category: string): NotificationType {
  if (VALID_DB_TYPES.has(raw as NotificationType)) return raw as NotificationType
  return category === "forum" ? "forum_reply" : "badge"
}

export function buildAnnouncementNotifications(
  announcements: ReadonlyArray<AnnouncementItem>,
  seenIds: ReadonlySet<string>,
): NotificationItem[] {
  return announcements.map((a) => ({
    id: `announcement:${a.id}`,
    source: "announcement",
    announcementId: a.id,
    tab: "updates",
    type: "announcement",
    title: a.version ? `${a.title} (${a.version})` : a.title,
    body: a.summary,
    href: `/dashboard/forum?announcement=${encodeURIComponent(a.id)}`,
    isRead: seenIds.has(a.id),
    createdAt: `${a.date}T00:00:00.000Z`,
  }))
}

export function buildAchievementNotificationPayloads(
  userId: string,
  items: ReadonlyArray<UnlockedAchievement>,
) {
  return items.map((item) => {
    const isBadge = item.kind === "badge"
    const title = isBadge
      ? `Badge baru terbuka: ${item.name}`.slice(0, 180)
      : `Gelar baru terbuka: ${item.name}`.slice(0, 180)
    const body = isBadge
      ? item.description.slice(0, 300)
      : `Level ${item.level} · ${item.totalScore.toLocaleString("id-ID")} XP`.slice(0, 300)
    return {
      user_id: userId,
      category: "achievement" as const,
      type: item.kind,
      title,
      body,
      href: "/dashboard/profile",
      actor_id: null,
      dedupe_key: isBadge ? `badge:${item.key}` : `title:${item.name}`,
    }
  })
}

export function mergeNotificationsFeed(
  dbRows: ReadonlyArray<DbNotificationRow>,
  announcements: ReadonlyArray<AnnouncementItem>,
  seenAnnouncementIds: ReadonlySet<string>,
): NotificationsFeed {
  const updates: NotificationItem[] = []
  const forum: NotificationItem[] = []

  for (const row of dbRows) {
    const tab: NotificationTab = row.category === "forum" ? "forum" : "updates"
    const item: NotificationItem = {
      id: row.id,
      source: "db",
      tab,
      type: normalizeDbType(row.type, row.category),
      title: row.title,
      body: row.body,
      href: row.href.startsWith("/") ? row.href : "/dashboard",
      isRead: Boolean(row.is_read),
      createdAt: row.created_at,
    }
    if (tab === "forum") {
      forum.push(item)
    } else {
      updates.push(item)
    }
  }

  updates.push(...buildAnnouncementNotifications(announcements, seenAnnouncementIds))

  const byNewest = (a: NotificationItem, b: NotificationItem) => {
    const ta = Date.parse(a.createdAt)
    const tb = Date.parse(b.createdAt)
    if (Number.isNaN(ta) && Number.isNaN(tb)) return 0
    if (Number.isNaN(ta)) return 1
    if (Number.isNaN(tb)) return -1
    return tb - ta
  }

  updates.sort(byNewest)
  forum.sort(byNewest)

  const unreadUpdates = updates.reduce((sum, item) => sum + (item.isRead ? 0 : 1), 0)
  const unreadForum = forum.reduce((sum, item) => sum + (item.isRead ? 0 : 1), 0)

  return {
    updates,
    forum,
    unreadUpdates,
    unreadForum,
    totalUnread: unreadUpdates + unreadForum,
  }
}

export function formatNotificationTime(iso: string, now: Date = new Date()): string {
  const parsed = Date.parse(iso)
  if (Number.isNaN(parsed)) return ""
  const diffSec = Math.floor((now.getTime() - parsed) / 1000)
  if (diffSec < 60) return "Baru saja"
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} mnt lalu`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} jam lalu`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 7) return `${diffDay} hari lalu`
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
  }).format(new Date(parsed))
}

export function readSeenAnnouncementIds(userId: string): Set<string> {
  if (typeof window === "undefined" || !userId) return new Set()
  const key = `${SEEN_ANNOUNCEMENTS_KEY_PREFIX}${userId}`
  try {
    const raw = window.localStorage.getItem(key)
    if (raw === null) {
      // Seed older releases as seen on first visit so only the newest release starts unread.
      const seeded = ANNOUNCEMENTS.slice(1).map((a) => a.id)
      window.localStorage.setItem(key, JSON.stringify(seeded))
      return new Set(seeded)
    }
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return new Set()
    return new Set(parsed.filter((v): v is string => typeof v === "string"))
  } catch {
    return new Set()
  }
}

export function markAnnouncementsSeen(
  userId: string,
  ids: ReadonlyArray<string>,
): void {
  if (typeof window === "undefined" || !userId || ids.length === 0) return
  const key = `${SEEN_ANNOUNCEMENTS_KEY_PREFIX}${userId}`
  try {
    const current = readSeenAnnouncementIds(userId)
    for (const id of ids) {
      if (id) current.add(id)
    }
    window.localStorage.setItem(key, JSON.stringify(Array.from(current)))
  } catch {
    // Ignore storage quota or private-mode failures
  }
}

export function dispatchNotificationsChanged(): void {
  if (typeof window === "undefined") return
  window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT))
}

export async function fetchNotificationsFeed(): Promise<NotificationsFeed> {
  const supabase = createClient()
  const userId = await getClientUserId(supabase)
  if (!userId) return EMPTY_FEED

  const { data, error } = await supabase
    .from("user_notifications")
    .select("id, user_id, category, type, title, body, href, actor_id, dedupe_key, is_read, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(FETCH_LIMIT)

  if (error) {
    // Fall back to code-driven announcements if the table query fails transiently.
    return mergeNotificationsFeed([], ANNOUNCEMENTS, readSeenAnnouncementIds(userId))
  }

  return mergeNotificationsFeed(
    (data ?? []) as DbNotificationRow[],
    ANNOUNCEMENTS,
    readSeenAnnouncementIds(userId),
  )
}

export async function recordAchievementNotifications(
  userId: string,
  items: ReadonlyArray<UnlockedAchievement>,
): Promise<void> {
  if (!userId || items.length === 0) return
  const payloads = buildAchievementNotificationPayloads(userId, items)
  const supabase = createClient()
  const { error } = await supabase
    .from("user_notifications")
    .upsert(payloads, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true })

  if (!error) {
    dispatchNotificationsChanged()
  }
}

export async function markNotificationAsRead(item: NotificationItem): Promise<void> {
  if (item.isRead) return
  const supabase = createClient()
  const userId = await getClientUserId(supabase)
  if (!userId) return

  if (item.source === "announcement" && item.announcementId) {
    markAnnouncementsSeen(userId, [item.announcementId])
    dispatchNotificationsChanged()
    return
  }

  const { error } = await supabase
    .from("user_notifications")
    .update({ is_read: true })
    .eq("id", item.id)
    .eq("user_id", userId)

  if (!error) {
    dispatchNotificationsChanged()
  }
}

export async function markAllNotificationsAsRead(tab?: NotificationTab): Promise<void> {
  const supabase = createClient()
  const userId = await getClientUserId(supabase)
  if (!userId) return

  if (!tab || tab === "updates") {
    markAnnouncementsSeen(
      userId,
      ANNOUNCEMENTS.map((a) => a.id),
    )
  }

  let query = supabase
    .from("user_notifications")
    .update({ is_read: true })
    .eq("user_id", userId)
    .eq("is_read", false)

  if (tab === "updates") {
    query = query.eq("category", "achievement")
  } else if (tab === "forum") {
    query = query.eq("category", "forum")
  }

  await query
  dispatchNotificationsChanged()
}
