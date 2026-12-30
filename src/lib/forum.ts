/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   forum.ts -- Data layer, validation, and session-share helpers for Forum Komunitas */

import { createClient, getClientUserId } from "@/lib/supabase/browser"
import { isAdmin as checkIsAdmin } from "@/lib/auth-roles"
import { normalizeUnlockedTiers } from "@/lib/tier-unlock"
import { calculateLevel, getTitleForLevel } from "@/lib/user-profile"
import type { ResultSfxTone } from "@/lib/answer-sfx"
import type { Json } from "@/lib/database.types"

export type ForumCategory = "diskusi" | "hasil" | "tips" | "saran"
export type ForumFeedbackStatus = "ditinjau" | "direncanakan" | "selesai"
export type ForumSort = "active" | "newest" | "popular" | "unanswered"

export type ForumSessionSnapshotStat = {
  label: string
  value: number
  tone: ResultSfxTone
}

export type ForumSessionSnapshot = {
  session_type: string
  title: string
  subtitle?: string | null
  hsk_level?: number | null
  accuracy: number
  xp_earned?: number | null
  stats?: ForumSessionSnapshotStat[]
  cover_url?: string | null
  title_zh?: string | null
  story_slug?: string | null
  accent_color?: string | null
  achievement_kind?: "title" | "badge" | null
}

export type ForumAuthor = {
  user_id: string
  display_name: string
  avatar_url: string | null
  is_admin: boolean
  title: string | null
}

export type ForumThread = {
  id: string
  author_id: string
  category: ForumCategory
  title: string
  body: string
  hsk_level: number | null
  session_snapshot: ForumSessionSnapshot | null
  feedback_status: ForumFeedbackStatus | null
  is_pinned: boolean
  is_locked: boolean
  solved_reply_id: string | null
  reply_count: number
  like_count: number
  last_activity_at: string
  created_at: string
  updated_at: string
  author: ForumAuthor
  liked_by_me: boolean
}

export type ForumReply = {
  id: string
  thread_id: string
  author_id: string
  parent_reply_id: string | null
  body: string
  created_at: string
  updated_at: string
  author: ForumAuthor
}

export const FORUM_CATEGORIES: ReadonlyArray<{
  value: ForumCategory
  label: string
  shortLabel: string
  placeholderBody: string
}> = [
  {
    value: "diskusi",
    label: "Tanya & Diskusi",
    shortLabel: "Tanya & Diskusi",
    placeholderBody: "Tulis pertanyaan atau materi HSK yang ingin kamu diskusikan. Sertakan contoh kalimat atau Hanzi bila perlu...",
  },
  {
    value: "hasil",
    label: "Pencapaian",
    shortLabel: "Pencapaian",
    placeholderBody: "Ceritakan bagian yang paling menantang, kosakata yang masih sering keliru, atau minta masukan dari teman lain...",
  },
  {
    value: "tips",
    label: "Tips Belajar",
    shortLabel: "Tips Belajar",
    placeholderBody: "Bagikan metode belajar, jadwal latihan, atau trik menghafal Mandarin yang terbukti membantumu...",
  },
  {
    value: "saran",
    label: "Saran & Masukan",
    shortLabel: "Saran & Masukan",
    placeholderBody: "Jelaskan usulan fitur, laporan bug, atau koreksi materi agar tim bisa meninjau dan menindaklanjuti...",
  },
]

export const FEEDBACK_STATUS_META: Record<
  ForumFeedbackStatus,
  { label: string; className: string }
> = {
  ditinjau: {
    label: "Ditinjau",
    className: "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300",
  },
  direncanakan: {
    label: "Direncanakan",
    className: "border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300",
  },
  selesai: {
    label: "Selesai",
    className: "border-primary/30 bg-primary/10 text-primary",
  },
}

const VALID_CATEGORIES = new Set<string>(FORUM_CATEGORIES.map((c) => c.value))
const VALID_TONES = new Set<ResultSfxTone>(["positive", "neutral", "warn", "negative"])
const SHARE_DRAFT_KEY = "journey_forum_share_draft"

const DEFAULT_AUTHOR: ForumAuthor = {
  user_id: "",
  display_name: "Pelajar",
  avatar_url: null,
  is_admin: false,
  title: null,
}

export function getCategoryLabel(category: ForumCategory): string {
  return FORUM_CATEGORIES.find((c) => c.value === category)?.label ?? "Tanya & Diskusi"
}

export function extractHskLevel(text?: string | null): number | null {
  if (!text) return null
  const match = text.match(/\bhsk\s*([1-6])\b/i)
  return match ? Number(match[1]) : null
}

export function deriveThreadTitle(body: string): string {
  const firstLine = body
    .split(/\r?\n/)
    .map((line) => line.replace(/\s+/g, " ").trim())
    .find((line) => line.length > 0)
  const fallback = body.replace(/\s+/g, " ").trim()
  return (firstLine ?? fallback).slice(0, 100)
}

export function validateThreadInput(input: {
  title?: string
  body: string
  category: string
  hskLevel?: number | null
}):
  | {
      ok: true
      value: {
        title: string
        body: string
        category: ForumCategory
        hskLevel: number | null
      }
    }
  | { ok: false; error: string } {
  if (!VALID_CATEGORIES.has(input.category)) {
    return { ok: false, error: "Pilih kategori topik yang valid" }
  }

  const body = input.body.trim()
  if (body.length < 5) {
    return { ok: false, error: "Isi tulisan minimal 5 karakter" }
  }
  if (body.length > 5000) {
    return { ok: false, error: "Isi tulisan maksimal 5000 karakter" }
  }

  const explicitTitle = input.title?.trim()
  const title = explicitTitle ? explicitTitle.slice(0, 140) : deriveThreadTitle(body)
  if (title.length < 3) {
    return { ok: false, error: "Isi tulisan minimal 3 karakter" }
  }

  let hskLevel: number | null = null
  if (input.hskLevel != null) {
    const parsed = Number(input.hskLevel)
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 6) {
      return { ok: false, error: "Level HSK harus antara 1 sampai 6" }
    }
    hskLevel = parsed
  }

  return {
    ok: true,
    value: {
      title,
      body,
      category: input.category as ForumCategory,
      hskLevel,
    },
  }
}

export function validateReplyInput(
  body: string,
): { ok: true; value: string } | { ok: false; error: string } {
  const trimmed = body.trim()
  if (trimmed.length < 2) {
    return { ok: false, error: "Balasan minimal 2 karakter" }
  }
  if (trimmed.length > 3000) {
    return { ok: false, error: "Balasan maksimal 3000 karakter" }
  }
  return { ok: true, value: trimmed }
}

export function sanitizeSessionSnapshot(raw: unknown): ForumSessionSnapshot | null {
  if (!raw || typeof raw !== "object") return null
  const record = raw as Record<string, unknown>

  const sessionType =
    typeof record.session_type === "string" ? record.session_type.trim().slice(0, 40) : ""
  const title = typeof record.title === "string" ? record.title.trim().slice(0, 100) : ""
  const accuracyNum = Number(record.accuracy)

  if (!sessionType || !title || !Number.isFinite(accuracyNum)) {
    return null
  }

  const accuracy = Math.max(0, Math.min(100, Math.round(accuracyNum)))

  const subtitle =
    typeof record.subtitle === "string" && record.subtitle.trim().length > 0
      ? record.subtitle.trim().slice(0, 120)
      : null

  let hskLevel: number | null = null
  if (record.hsk_level != null && Number.isFinite(Number(record.hsk_level))) {
    const parsed = Math.round(Number(record.hsk_level))
    if (parsed >= 1 && parsed <= 6) hskLevel = parsed
  }

  let xpEarned: number | null = null
  if (record.xp_earned != null && Number.isFinite(Number(record.xp_earned))) {
    xpEarned = Math.max(0, Math.min(500, Math.round(Number(record.xp_earned))))
  }

  let stats: ForumSessionSnapshotStat[] | undefined
  if (Array.isArray(record.stats)) {
    const cleaned: ForumSessionSnapshotStat[] = []
    for (const item of record.stats.slice(0, 4)) {
      if (!item || typeof item !== "object") continue
      const s = item as Record<string, unknown>
      const label = typeof s.label === "string" ? s.label.trim().slice(0, 24) : ""
      const value = Number(s.value)
      const tone = typeof s.tone === "string" && VALID_TONES.has(s.tone as ResultSfxTone)
        ? (s.tone as ResultSfxTone)
        : "neutral"
      if (label && Number.isFinite(value)) {
        cleaned.push({ label, value: Math.max(0, Math.round(value)), tone })
      }
    }
    if (cleaned.length > 0) stats = cleaned
  }

  let coverUrl: string | null = null
  if (typeof record.cover_url === "string") {
    const trimmed = record.cover_url.trim().slice(0, 500)
    if (
      trimmed.startsWith("https://") ||
      trimmed.startsWith("http://") ||
      trimmed.startsWith("/")
    ) {
      coverUrl = trimmed
    }
  }

  const titleZh =
    typeof record.title_zh === "string" && record.title_zh.trim().length > 0
      ? record.title_zh.trim().slice(0, 100)
      : null

  let storySlug: string | null = null
  if (typeof record.story_slug === "string") {
    const trimmed = record.story_slug.trim().slice(0, 120)
    if (/^[a-z0-9_-]+$/i.test(trimmed)) {
      storySlug = trimmed
    }
  }

  const HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
  let accentColor: string | null = null
  if (typeof record.accent_color === "string") {
    const trimmed = record.accent_color.trim()
    if (HEX_COLOR_RE.test(trimmed)) {
      accentColor = trimmed
    }
  }

  const achievementKind: "title" | "badge" | null =
    record.achievement_kind === "title" || record.achievement_kind === "badge"
      ? record.achievement_kind
      : sessionType === "Gelar Baru"
        ? "title"
        : sessionType === "Badge Baru"
          ? "badge"
          : null

  return {
    session_type: sessionType,
    title,
    subtitle,
    hsk_level: hskLevel,
    accuracy,
    xp_earned: xpEarned,
    ...(stats ? { stats } : {}),
    ...(coverUrl ? { cover_url: coverUrl } : {}),
    ...(titleZh ? { title_zh: titleZh } : {}),
    ...(storySlug ? { story_slug: storySlug } : {}),
    ...(accentColor ? { accent_color: accentColor } : {}),
    ...(achievementKind ? { achievement_kind: achievementKind } : {}),
  }
}

export function formatForumRelativeTime(iso: string, now: Date = new Date()): string {
  const date = new Date(iso)
  const diffMs = now.getTime() - date.getTime()
  if (!Number.isFinite(diffMs)) return ""
  const diffSec = Math.max(0, Math.floor(diffMs / 1000))
  if (diffSec < 60) return "baru saja"
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin} mnt lalu`
  const diffHour = Math.floor(diffMin / 60)
  if (diffHour < 24) return `${diffHour} jam lalu`
  const diffDay = Math.floor(diffHour / 24)
  if (diffDay < 7) return `${diffDay} hari lalu`
  const diffWeek = Math.floor(diffDay / 7)
  if (diffWeek < 5) return `${diffWeek} mgg lalu`
  return date.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === now.getFullYear() ? undefined : "numeric",
  })
}

export function saveForumShareDraft(snapshot: ForumSessionSnapshot): void {
  if (typeof window === "undefined") return
  const clean = sanitizeSessionSnapshot(snapshot)
  if (!clean) return
  try {
    window.sessionStorage.setItem(SHARE_DRAFT_KEY, JSON.stringify(clean))
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

export function consumeForumShareDraft(): ForumSessionSnapshot | null {
  if (typeof window === "undefined") return null
  try {
    const raw = window.sessionStorage.getItem(SHARE_DRAFT_KEY)
    if (!raw) return null
    window.sessionStorage.removeItem(SHARE_DRAFT_KEY)
    return sanitizeSessionSnapshot(JSON.parse(raw))
  } catch {
    return null
  }
}

async function resolveAuthors(
  supa: ReturnType<typeof createClient>,
  userIds: string[],
): Promise<Map<string, ForumAuthor>> {
  const map = new Map<string, ForumAuthor>()
  const uniqueIds = [...new Set(userIds.filter(Boolean))]
  if (uniqueIds.length === 0) return map

  // RPC caps array length at 100 per call
  for (let i = 0; i < uniqueIds.length; i += 100) {
    const chunk = uniqueIds.slice(i, i + 100)
    const { data } = await supa.rpc("get_forum_authors", { p_user_ids: chunk })
    if (Array.isArray(data)) {
      for (const row of data as Array<{
        user_id: string
        display_name: string
        avatar_url: string | null
        is_admin: boolean
        total_xp?: number | null
        unlocked_tiers?: string[] | null
      }>) {
        const isAdminAuthor = Boolean(row.is_admin)
        map.set(row.user_id, {
          user_id: row.user_id,
          display_name: row.display_name || "Pelajar",
          avatar_url: row.avatar_url ?? null,
          is_admin: isAdminAuthor,
          title: getTitleForLevel(
            calculateLevel(row.total_xp ?? 0),
            normalizeUnlockedTiers(row.unlocked_tiers),
          ),
        })
      }
    }
  }
  return map
}

const STORY_HEX_COLOR_RE = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

async function hydrateMissingStoryAccents(
  supa: ReturnType<typeof createClient>,
  snapshots: Array<ForumSessionSnapshot | null>,
): Promise<void> {
  const missingSlugs = [
    ...new Set(
      snapshots
        .filter((s): s is ForumSessionSnapshot => Boolean(s?.story_slug && !s.accent_color))
        .map((s) => s.story_slug as string),
    ),
  ]
  if (missingSlugs.length === 0) return

  try {
    const { data } = await (supa as unknown as {
      from: (t: string) => {
        select: (c: string) => {
          in: (k: string, v: string[]) => Promise<{
            data: Array<{ slug: string; accent_color: string | null }> | null
          }>
        }
      }
    })
      .from("stories")
      .select("slug, accent_color")
      .in("slug", missingSlugs)

    if (!Array.isArray(data) || data.length === 0) return
    const accentBySlug = new Map<string, string>()
    for (const row of data) {
      const color = typeof row.accent_color === "string" ? row.accent_color.trim() : ""
      if (row.slug && STORY_HEX_COLOR_RE.test(color)) {
        accentBySlug.set(row.slug, color)
      }
    }
    for (const snap of snapshots) {
      if (snap?.story_slug && !snap.accent_color) {
        const matched = accentBySlug.get(snap.story_slug)
        if (matched) snap.accent_color = matched
      }
    }
  } catch {
    // Abaikan jika lookup warna buku gagal; kartu memakai warna fallback.
  }
}

function escapeIlikePattern(raw: string): string {
  return raw.trim().replace(/[\\%_(),]/g, (ch) => (ch === "," || ch === "(" || ch === ")" ? " " : `\\${ch}`))
}

type RawThreadRow = {
  id: string
  author_id: string
  category: ForumCategory
  title: string
  body: string
  hsk_level: number | null
  session_snapshot: unknown
  feedback_status: ForumFeedbackStatus | null
  is_pinned: boolean
  is_locked: boolean
  solved_reply_id: string | null
  reply_count: number
  like_count: number
  last_activity_at: string
  created_at: string
  updated_at: string
}

type RawReplyRow = {
  id: string
  thread_id: string
  author_id: string
  parent_reply_id: string | null
  body: string
  created_at: string
  updated_at: string
}

export async function fetchForumThreads(params: {
  category?: ForumCategory | "semua"
  hskLevel?: number | null
  search?: string
  sort?: ForumSort
  page?: number
  pageSize?: number
}): Promise<{
  threads: ForumThread[]
  hasMore: boolean
  currentUserId: string | null
  isAdmin: boolean
}> {
  const supa = createClient()
  const page = params.page ?? 0
  const pageSize = params.pageSize ?? 15
  const from = page * pageSize
  const to = from + pageSize // fetch 1 extra row to detect hasMore

  let query = supa
    .from("forum_threads")
    .select(
      "id, author_id, category, title, body, hsk_level, session_snapshot, feedback_status, is_pinned, is_locked, solved_reply_id, reply_count, like_count, last_activity_at, created_at, updated_at",
    )

  if (params.category && params.category !== "semua") {
    query = query.eq("category", params.category)
  }

  if (params.hskLevel != null && params.hskLevel >= 1 && params.hskLevel <= 6) {
    query = query.eq("hsk_level", params.hskLevel)
  }

  if (params.sort === "unanswered") {
    query = query.is("solved_reply_id", null).eq("reply_count", 0)
  }

  const trimmedSearch = params.search?.trim() ?? ""
  if (trimmedSearch.length > 0) {
    const pattern = `%${escapeIlikePattern(trimmedSearch)}%`
    query = query.or(`title.ilike.${pattern},body.ilike.${pattern}`)
  }

  query = query.order("is_pinned", { ascending: false })
  if (params.sort === "newest") {
    query = query.order("created_at", { ascending: false })
  } else if (params.sort === "popular") {
    query = query.order("like_count", { ascending: false }).order("last_activity_at", { ascending: false })
  } else {
    query = query.order("last_activity_at", { ascending: false })
  }

  const [threadsRes, currentUserId] = await Promise.all([
    query.range(from, to),
    getClientUserId(supa),
  ])

  if (threadsRes.error) {
    throw new Error(threadsRes.error.message)
  }

  const rows = (threadsRes.data ?? []) as RawThreadRow[]
  const hasMore = rows.length > pageSize
  const pageRows = hasMore ? rows.slice(0, pageSize) : rows

  const [authorMap, likedSet, adminFlag] = await Promise.all([
    resolveAuthors(supa, pageRows.map((r) => r.author_id)),
    currentUserId && pageRows.length > 0
      ? supa
          .from("forum_likes")
          .select("thread_id")
          .eq("user_id", currentUserId)
          .in("thread_id", pageRows.map((r) => r.id))
          .then((res) => new Set((res.data ?? []).map((l) => String(l.thread_id))))
      : Promise.resolve(new Set<string>()),
    currentUserId ? checkIsAdmin().catch(() => false) : Promise.resolve(false),
  ])

  const threads: ForumThread[] = pageRows.map((row) => ({
    ...row,
    session_snapshot: sanitizeSessionSnapshot(row.session_snapshot),
    author: authorMap.get(row.author_id) ?? { ...DEFAULT_AUTHOR, user_id: row.author_id },
    liked_by_me: likedSet.has(row.id),
  }))

  await hydrateMissingStoryAccents(
    supa,
    threads.map((t) => t.session_snapshot),
  )

  return { threads, hasMore, currentUserId, isAdmin: adminFlag }
}

export async function fetchForumThreadDetail(threadId: string): Promise<{
  thread: ForumThread | null
  replies: ForumReply[]
  currentUserId: string | null
  isAdmin: boolean
}> {
  const supa = createClient()
  const [threadRes, repliesRes, currentUserId] = await Promise.all([
    supa
      .from("forum_threads")
      .select(
        "id, author_id, category, title, body, hsk_level, session_snapshot, feedback_status, is_pinned, is_locked, solved_reply_id, reply_count, like_count, last_activity_at, created_at, updated_at",
      )
      .eq("id", threadId)
      .maybeSingle(),
    supa
      .from("forum_replies")
      .select("id, thread_id, author_id, parent_reply_id, body, created_at, updated_at")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true }),
    getClientUserId(supa),
  ])

  if (threadRes.error) throw new Error(threadRes.error.message)
  if (!threadRes.data) {
    return { thread: null, replies: [], currentUserId, isAdmin: false }
  }
  if (repliesRes.error) throw new Error(repliesRes.error.message)

  const threadRow = threadRes.data as RawThreadRow
  const replyRows = (repliesRes.data ?? []) as RawReplyRow[]
  const authorIds = [threadRow.author_id, ...replyRows.map((r) => r.author_id)]

  const [authorMap, likeRes, adminFlag] = await Promise.all([
    resolveAuthors(supa, authorIds),
    currentUserId
      ? supa
          .from("forum_likes")
          .select("thread_id")
          .eq("user_id", currentUserId)
          .eq("thread_id", threadId)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    currentUserId ? checkIsAdmin().catch(() => false) : Promise.resolve(false),
  ])

  const thread: ForumThread = {
    ...threadRow,
    session_snapshot: sanitizeSessionSnapshot(threadRow.session_snapshot),
    author: authorMap.get(threadRow.author_id) ?? { ...DEFAULT_AUTHOR, user_id: threadRow.author_id },
    liked_by_me: Boolean(likeRes.data),
  }

  await hydrateMissingStoryAccents(supa, [thread.session_snapshot])

  const replies: ForumReply[] = replyRows.map((row) => ({
    ...row,
    author: authorMap.get(row.author_id) ?? { ...DEFAULT_AUTHOR, user_id: row.author_id },
  }))

  return { thread, replies, currentUserId, isAdmin: adminFlag }
}

export async function createForumThread(input: {
  title?: string
  body: string
  category: ForumCategory
  hskLevel?: number | null
  sessionSnapshot?: ForumSessionSnapshot | null
}): Promise<string> {
  const validated = validateThreadInput({
    title: input.title,
    body: input.body,
    category: input.category,
    hskLevel: input.hskLevel,
  })
  if (!validated.ok) throw new Error(validated.error)

  const supa = createClient()
  const userId = await getClientUserId(supa)
  if (!userId) throw new Error("Silakan masuk terlebih dahulu untuk membuat topik")

  const cleanSnapshot = input.sessionSnapshot
    ? sanitizeSessionSnapshot(input.sessionSnapshot)
    : null

  if (validated.value.category === "hasil" && !cleanSnapshot) {
    throw new Error("Hasil latihan hanya dapat dibagikan dari halaman hasil sesi")
  }

  const { data, error } = await supa
    .from("forum_threads")
    .insert({
      author_id: userId,
      category: validated.value.category,
      title: validated.value.title,
      body: validated.value.body,
      hsk_level: validated.value.hskLevel,
      session_snapshot: cleanSnapshot as unknown as Json | null,
    })
    .select("id")
    .single()

  if (error) throw new Error(error.message)
  return String(data.id)
}

export function isForumEdited(createdAt: string, updatedAt: string): boolean {
  const createdMs = new Date(createdAt).getTime()
  const updatedMs = new Date(updatedAt).getTime()
  return Number.isFinite(createdMs) && Number.isFinite(updatedMs) && updatedMs - createdMs > 5000
}

export async function updateForumThread(threadId: string, body: string): Promise<void> {
  const trimmed = body.trim()
  if (trimmed.length < 5) throw new Error("Isi tulisan minimal 5 karakter")
  if (trimmed.length > 5000) throw new Error("Isi tulisan maksimal 5000 karakter")
  const title = deriveThreadTitle(trimmed)
  if (title.length < 3) throw new Error("Isi tulisan minimal 3 karakter")

  const supa = createClient()
  const { error } = await supa
    .from("forum_threads")
    .update({ body: trimmed, title })
    .eq("id", threadId)
  if (error) throw new Error(error.message)
}

export async function deleteForumThread(threadId: string): Promise<void> {
  const supa = createClient()
  const { error } = await supa.from("forum_threads").delete().eq("id", threadId)
  if (error) throw new Error(error.message)
}

export async function toggleForumLike(
  threadId: string,
  currentlyLiked: boolean,
): Promise<boolean> {
  const supa = createClient()
  const userId = await getClientUserId(supa)
  if (!userId) throw new Error("Silakan masuk terlebih dahulu untuk menyukai topik")

  if (currentlyLiked) {
    const { error } = await supa
      .from("forum_likes")
      .delete()
      .eq("thread_id", threadId)
      .eq("user_id", userId)
    if (error) throw new Error(error.message)
    return false
  }

  const { error } = await supa
    .from("forum_likes")
    .insert({ thread_id: threadId, user_id: userId })
  // Ignore unique violation if double-clicked
  if (error && error.code !== "23505") throw new Error(error.message)
  return true
}

export async function createForumReply(input: {
  threadId: string
  body: string
  parentReplyId?: string | null
}): Promise<string> {
  const validated = validateReplyInput(input.body)
  if (!validated.ok) throw new Error(validated.error)

  const supa = createClient()
  const userId = await getClientUserId(supa)
  if (!userId) throw new Error("Silakan masuk terlebih dahulu untuk membalas")

  const { data, error } = await supa
    .from("forum_replies")
    .insert({
      thread_id: input.threadId,
      author_id: userId,
      parent_reply_id: input.parentReplyId ?? null,
      body: validated.value,
    })
    .select("id")
    .single()

  if (error) throw new Error(error.message)
  return String(data.id)
}

export async function updateForumReply(replyId: string, body: string): Promise<void> {
  const validated = validateReplyInput(body)
  if (!validated.ok) throw new Error(validated.error)

  const supa = createClient()
  const { error } = await supa
    .from("forum_replies")
    .update({ body: validated.value, updated_at: new Date().toISOString() })
    .eq("id", replyId)
  if (error) throw new Error(error.message)
}

export async function deleteForumReply(replyId: string): Promise<void> {
  const supa = createClient()
  const { error } = await supa.from("forum_replies").delete().eq("id", replyId)
  if (error) throw new Error(error.message)
}

export async function markThreadSolved(
  threadId: string,
  replyId: string | null,
): Promise<void> {
  const supa = createClient()
  const { error } = await supa
    .from("forum_threads")
    .update({ solved_reply_id: replyId })
    .eq("id", threadId)
  if (error) throw new Error(error.message)
}

export async function moderateForumThread(
  threadId: string,
  patch: {
    is_pinned?: boolean
    is_locked?: boolean
    feedback_status?: ForumFeedbackStatus | null
  },
): Promise<void> {
  const supa = createClient()
  const { error } = await supa
    .from("forum_threads")
    .update(patch)
    .eq("id", threadId)
  if (error) throw new Error(error.message)
}

export async function reportForumContent(input: {
  targetType: "thread" | "reply"
  targetId: string
  reason: string
}): Promise<void> {
  const reason = input.reason.trim()
  if (reason.length < 3) {
    throw new Error("Alasan laporan minimal 3 karakter")
  }
  if (reason.length > 500) {
    throw new Error("Alasan laporan maksimal 500 karakter")
  }

  const supa = createClient()
  const userId = await getClientUserId(supa)
  if (!userId) throw new Error("Silakan masuk terlebih dahulu untuk melaporkan konten")

  const { error } = await supa.from("forum_reports").insert({
    reporter_id: userId,
    target_type: input.targetType,
    target_id: input.targetId,
    reason,
  })

  if (error) {
    if (error.code === "23505") {
      throw new Error("Kamu sudah melaporkan konten ini sebelumnya")
    }
    throw new Error(error.message)
  }
}
