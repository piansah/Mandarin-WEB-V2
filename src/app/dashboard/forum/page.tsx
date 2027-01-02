"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   page.tsx -- Forum Komunitas (underline tabs, 2-panel desktop split view, pinned official announcement on Semua) */

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Heart,
  Loader2,
  Lock,
  Megaphone,
  MessageSquare,
  Pin,
  Plus,
  Send,
  Search,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import {
  AnnouncementDetailPanel,
  AnnouncementFeedCard,
} from "@/components/forum/announcement-panel"
import { NewThreadDialog } from "@/components/forum/new-thread-dialog"
import { SessionSnapshotCard } from "@/components/forum/session-snapshot-card"
import { ThreadDetailPanel } from "@/components/forum/thread-detail-panel"
import { ANNOUNCEMENTS, getAnnouncementById } from "@/lib/announcements"
import {
  consumeForumShareDraft,
  FEEDBACK_STATUS_META,
  fetchForumThreads,
  formatForumRelativeTime,
  getCategoryLabel,
  isForumEdited,
  toggleForumLike,
  type ForumCategory,
  type ForumSessionSnapshot,
  type ForumSort,
  type ForumThread,
} from "@/lib/forum"

type ForumTab = "semua" | ForumCategory
type PanelSelection =
  | { kind: "announcement"; id: string }
  | { kind: "thread"; id: string }
  | null

const PAGE_SIZE = 15

const TABS: ReadonlyArray<{ value: ForumTab; label: string; mobileLabel: string }> = [
  { value: "semua", label: "Semua", mobileLabel: "Semua" },
  { value: "diskusi", label: "Tanya & Diskusi", mobileLabel: "Diskusi" },
  { value: "hasil", label: "Pencapaian", mobileLabel: "Pencapaian" },
  { value: "tips", label: "Tips Belajar", mobileLabel: "Tips Belajar" },
  { value: "saran", label: "Saran & Masukan", mobileLabel: "Saran" },
]

const VALID_TAB_VALUES = new Set<string>(TABS.map((t) => t.value))

const EMPTY_COPY: Record<ForumTab, string> = {
  semua: "Belum ada diskusi di forum. Jadilah yang pertama memulai obrolan.",
  diskusi: "Belum ada pertanyaan di sini. Tanyakan materi HSK atau kosakata yang masih membingungkan.",
  hasil: "Belum ada pencapaian yang dibagikan. Selesaikan latihan, baca cerita, atau buka badge lalu klik Bagikan ke Forum.",
  tips: "Belum ada tips belajar yang dibagikan. Ceritakan cara belajarmu yang paling efektif.",
  saran: "Belum ada saran atau masukan. Sampaikan ide fitur atau koreksi materi untuk tim.",
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "P"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

export default function ForumPage() {
  const router = useRouter()
  const queryClient = useQueryClient()

  const [category, setCategory] = React.useState<ForumTab>("semua")
  const [hskFilter, setHskFilter] = React.useState<string>("all")
  const [sort, setSort] = React.useState<ForumSort>("active")
  const [searchInput, setSearchInput] = React.useState("")
  const [debouncedSearch, setDebouncedSearch] = React.useState("")
  const [extraThreads, setExtraThreads] = React.useState<ForumThread[]>([])
  const [page, setPage] = React.useState(0)
  const [hasMoreExtra, setHasMoreExtra] = React.useState<boolean | null>(null)
  const [loadingMore, setLoadingMore] = React.useState(false)
  const [selection, setSelection] = React.useState<PanelSelection>(
    ANNOUNCEMENTS[0] ? { kind: "announcement", id: ANNOUNCEMENTS[0].id } : null,
  )
  const [mobileExpandedAnnouncementId, setMobileExpandedAnnouncementId] = React.useState<
    string | null
  >(null)
  const [autoExpandOlderOnMobile, setAutoExpandOlderOnMobile] = React.useState(false)
  const [mobileExpandedThreadId, setMobileExpandedThreadId] = React.useState<string | null>(null)
  const hasManualSelectionRef = React.useRef(false)
  const [likeBusyIds, setLikeBusyIds] = React.useState<Set<string>>(() => new Set())
  const [likeOverrides, setLikeOverrides] = React.useState<
    Record<string, { liked: boolean; count: number }>
  >({})

  const [composerOpen, setComposerOpen] = React.useState(false)
  const [composerCategory, setComposerCategory] = React.useState<ForumCategory>("diskusi")
  const [composerSnapshot, setComposerSnapshot] =
    React.useState<ForumSessionSnapshot | null>(null)

  React.useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 250)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Reset pagination & manual selection whenever filters change
  React.useEffect(() => {
    setPage(0)
    setExtraThreads([])
    setHasMoreExtra(null)
    hasManualSelectionRef.current = false
  }, [category, hskFilter, sort, debouncedSearch])

  // Read URL params (?tab=..., ?announcement=..., ?share=1) without useSearchParams
  React.useEffect(() => {
    if (typeof window === "undefined") return
    const params = new URLSearchParams(window.location.search)
    const tabParam = params.get("tab")
    if (tabParam && VALID_TAB_VALUES.has(tabParam)) {
      setCategory(tabParam as ForumTab)
    }
    const announcementParam = params.get("announcement")
    if (announcementParam && getAnnouncementById(announcementParam)) {
      hasManualSelectionRef.current = true
      setSelection({ kind: "announcement", id: announcementParam })
      const latestId = ANNOUNCEMENTS[0]?.id ?? null
      if (latestId) {
        setMobileExpandedAnnouncementId(latestId)
        if (announcementParam !== latestId) {
          setAutoExpandOlderOnMobile(true)
        }
      }
    }
    if (params.get("share") === "1") {
      const draft = consumeForumShareDraft()
      window.history.replaceState({}, "", "/dashboard/forum")
      if (draft) {
        setComposerCategory("hasil")
        setComposerSnapshot(draft)
        setComposerOpen(true)
      }
    }
  }, [])

  const showHskFilter = category === "semua" || category === "diskusi" || category === "tips"
  const effectiveHsk = showHskFilter && hskFilter !== "all" ? Number(hskFilter) : null
  const isDefaultAllView = category === "semua" && !debouncedSearch && effectiveHsk === null

  const { data, isLoading, isError } = useQuery({
    queryKey: ["forum-threads", category, effectiveHsk, debouncedSearch, sort],
    queryFn: () =>
      fetchForumThreads({
        category,
        hskLevel: effectiveHsk,
        search: debouncedSearch,
        sort,
        page: 0,
        pageSize: PAGE_SIZE,
      }),
    staleTime: 30_000,
  })

  const threads = React.useMemo(() => {
    const base = data?.threads ?? []
    const merged = [...base]
    const seen = new Set(base.map((t) => t.id))
    for (const item of extraThreads) {
      if (!seen.has(item.id)) {
        seen.add(item.id)
        merged.push(item)
      }
    }
    return merged.map((t) => {
      const override = likeOverrides[t.id]
      if (!override) return t
      return { ...t, liked_by_me: override.liked, like_count: override.count }
    })
  }, [data?.threads, extraThreads, likeOverrides])

  const latestAnnouncement = ANNOUNCEMENTS[0] ?? null
  const olderAnnouncements = React.useMemo(() => ANNOUNCEMENTS.slice(1), [])

  // Sync default desktop right-panel selection
  React.useEffect(() => {
    if (isLoading) return

    if (isDefaultAllView) {
      if (hasManualSelectionRef.current) {
        setSelection((prev) => {
          if (!prev) {
            return latestAnnouncement
              ? { kind: "announcement", id: latestAnnouncement.id }
              : null
          }
          if (prev.kind === "announcement" && getAnnouncementById(prev.id)) return prev
          if (prev.kind === "thread" && threads.some((t) => t.id === prev.id)) return prev
          return latestAnnouncement
            ? { kind: "announcement", id: latestAnnouncement.id }
            : null
        })
        return
      }
      setSelection(
        latestAnnouncement
          ? { kind: "announcement", id: latestAnnouncement.id }
          : null,
      )
      return
    }

    if (threads.length === 0) {
      setSelection(null)
      return
    }
    setSelection((prev) =>
      prev?.kind === "thread" && threads.some((t) => t.id === prev.id)
        ? prev
        : { kind: "thread", id: threads[0].id },
    )
  }, [isLoading, isDefaultAllView, threads, latestAnnouncement])

  const hasMore = hasMoreExtra ?? data?.hasMore ?? false
  const currentUserId = data?.currentUserId ?? null

  const handleOpenComposer = (forcedCategory?: ForumCategory) => {
    if (!currentUserId) {
      router.push("/login")
      return
    }
    const nextCategory: ForumCategory =
      forcedCategory ??
      (category === "semua" || category === "hasil" ? "diskusi" : category)
    setComposerCategory(nextCategory)
    setComposerSnapshot(null)
    setComposerOpen(true)
  }

  const handleSelectAnnouncement = (id: string) => {
    if (typeof window !== "undefined" && window.innerWidth >= 1024) {
      hasManualSelectionRef.current = true
      setSelection({ kind: "announcement", id })
    } else {
      setMobileExpandedAnnouncementId((prev) => (prev === id ? null : id))
    }
  }

  const handleSelectThread = (e: React.MouseEvent, id: string) => {
    if (!e.metaKey && !e.ctrlKey && !e.shiftKey) {
      e.preventDefault()
      if (typeof window !== "undefined" && window.innerWidth >= 1024) {
        hasManualSelectionRef.current = true
        setSelection({ kind: "thread", id })
      } else {
        setMobileExpandedThreadId((prev) => (prev === id ? null : id))
      }
    }
  }

  const handleLoadMore = async () => {
    if (loadingMore || !hasMore) return
    const nextPage = page + 1
    setLoadingMore(true)
    try {
      const res = await fetchForumThreads({
        category,
        hskLevel: effectiveHsk,
        search: debouncedSearch,
        sort,
        page: nextPage,
        pageSize: PAGE_SIZE,
      })
      setExtraThreads((prev) => [...prev, ...res.threads])
      setPage(nextPage)
      setHasMoreExtra(res.hasMore)
    } finally {
      setLoadingMore(false)
    }
  }

  const handleToggleLike = async (thread: ForumThread) => {
    if (!currentUserId) {
      router.push("/login")
      return
    }
    if (likeBusyIds.has(thread.id)) return

    const prevLiked = thread.liked_by_me
    const prevCount = thread.like_count
    const nextLiked = !prevLiked
    const nextCount = Math.max(0, prevCount + (nextLiked ? 1 : -1))

    setLikeOverrides((prev) => ({
      ...prev,
      [thread.id]: { liked: nextLiked, count: nextCount },
    }))
    setLikeBusyIds((prev) => {
      const next = new Set(prev)
      next.add(thread.id)
      return next
    })

    try {
      await toggleForumLike(thread.id, prevLiked)
      void queryClient.invalidateQueries({ queryKey: ["forum-thread", thread.id] })
    } catch {
      setLikeOverrides((prev) => ({
        ...prev,
        [thread.id]: { liked: prevLiked, count: prevCount },
      }))
    } finally {
      setLikeBusyIds((prev) => {
        const next = new Set(prev)
        next.delete(thread.id)
        return next
      })
    }
  }

  const renderThreadCard = (thread: ForumThread) => {
    const isSelected = selection?.kind === "thread" && selection.id === thread.id
    const isMobileExpanded = mobileExpandedThreadId === thread.id
    const feedbackMeta = thread.feedback_status
      ? FEEDBACK_STATUS_META[thread.feedback_status]
      : null

    return (
      <Card
        key={thread.id}
        className={`rounded-none border-x-0 border-t-0 border-b border-border/50 bg-transparent shadow-none ring-0 transition-colors lg:rounded-2xl lg:border lg:bg-card lg:ring-1 ${
          isSelected
            ? "lg:border-primary/60 lg:bg-primary/[0.03]"
            : "lg:hover:border-primary/40"
        }`}
      >
        <CardContent className="flex flex-col gap-3 px-0 py-4 lg:p-4 xl:p-5">
          {/* Meta row */}
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Avatar className="h-9 w-9 shrink-0">
                {thread.author.avatar_url && (
                  <AvatarImage
                    src={thread.author.avatar_url}
                    alt={thread.author.display_name}
                  />
                )}
                <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                  {getInitials(thread.author.display_name)}
                </AvatarFallback>
              </Avatar>
              <div className="flex min-w-0 flex-col gap-0.5">
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-foreground">
                    {thread.author.display_name}
                  </span>
                  {thread.author.title && (
                    <span className="inline-flex shrink-0 items-center rounded-md border border-amber-600/20 bg-amber-500/10 px-1.5 py-0.5 text-[10px] leading-none font-medium text-amber-800 dark:border-amber-300/20 dark:bg-amber-500/15 dark:text-amber-300">
                      {thread.author.title}
                    </span>
                  )}
                  {thread.author.is_admin && (
                    <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                      Admin
                    </span>
                  )}
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  <span className="truncate text-xs text-muted-foreground">
                    {formatForumRelativeTime(thread.created_at)}
                    {isForumEdited(thread.created_at, thread.updated_at) ? " · diedit" : ""}{" "}
                    · {getCategoryLabel(thread.category)}
                    {thread.hsk_level != null && !thread.session_snapshot
                      ? ` · HSK ${thread.hsk_level}`
                      : ""}
                  </span>
                </div>
              </div>
            </div>

            {(thread.is_pinned ||
              thread.solved_reply_id ||
              (feedbackMeta && thread.category === "saran") ||
              thread.is_locked) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {thread.is_pinned && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                    <Pin className="h-3 w-3" aria-hidden="true" />
                    Disematkan
                  </span>
                )}
                {thread.solved_reply_id && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Terjawab
                  </span>
                )}
                {feedbackMeta && thread.category === "saran" && (
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${feedbackMeta.className}`}
                  >
                    {feedbackMeta.label}
                  </span>
                )}
                {thread.is_locked && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Terkunci
                  </span>
                )}
              </div>
            )}
            <div className="flex shrink-0 items-center">
              <ThreadDetailPanel
                threadId={thread.id}
                menuOnly
                initialThread={thread}
                initialCurrentUserId={currentUserId}
                initialIsAdmin={data?.isAdmin ?? false}
                onDeleted={() => void queryClient.invalidateQueries({ queryKey: ["forum-threads"] })}
              />
            </div>
          </div>

          {/* Content */}
          <Link
            href={`/dashboard/forum/${thread.id}`}
            onClick={(e) => handleSelectThread(e, thread.id)}
            className={`block whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground transition-colors hover:text-foreground/80 ${
              isMobileExpanded ? "lg:line-clamp-4" : "line-clamp-4"
            }`}
          >
            {thread.body}
          </Link>

          {/* Embedded exercise result */}
          {thread.session_snapshot && (
            <SessionSnapshotCard
              snapshot={thread.session_snapshot}
              authorName={thread.author.display_name}
              compact
            />
          )}

          {/* Footer actions */}
          <div className="flex items-center justify-between gap-3 pt-3 lg:border-t lg:border-border/50">
            <div className="flex items-center gap-4">
              <button
                type="button"
                data-bottom-accent="off"
                onClick={() => void handleToggleLike(thread)}
                aria-pressed={thread.liked_by_me}
                className={`inline-flex items-center gap-1.5 text-xs font-medium transition-colors ${
                  thread.liked_by_me
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Heart
                  className={`h-4 w-4 ${thread.liked_by_me ? "fill-primary" : ""}`}
                />
                <span className="tabular-nums">{thread.like_count}</span>
              </button>

              <Link
                href={`/dashboard/forum/${thread.id}`}
                onClick={(e) => handleSelectThread(e, thread.id)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <MessageSquare className="h-4 w-4" />
                <span className="tabular-nums">{thread.reply_count}</span>
              </Link>
            </div>

            <Link
              href={`/dashboard/forum/${thread.id}`}
              onClick={(e) => handleSelectThread(e, thread.id)}
              className="text-xs font-medium text-primary transition-colors hover:underline"
            >
              <span className="hidden lg:inline">Lihat balasan</span>
              <span className="inline-flex items-center gap-1 lg:hidden">
                {isMobileExpanded ? (
                  <>
                    Tutup balasan <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Lihat balasan <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </span>
            </Link>
          </div>

          {isMobileExpanded && (
            <div className="lg:hidden">
              <ThreadDetailPanel
                threadId={thread.id}
                repliesOnly
                onDeleted={() => setMobileExpandedThreadId(null)}
              />
            </div>
          )}
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-5 px-4 py-5 text-foreground sm:px-6 sm:py-6 lg:px-10 xl:px-14">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Forum</h1>
          <p className="text-sm text-muted-foreground">
            Update terbaru, diskusi materi, pencapaian, tips belajar, dan masukan untuk Journey
          </p>
        </div>
        <Button type="button" onClick={() => handleOpenComposer()} className="hidden w-fit gap-1.5 sm:inline-flex">
          <Plus className="h-4 w-4" />
          Tulis Post
        </Button>
      </div>

      {/* Underline category tabs (all 5 fit cleanly on mobile) */}
      <div
        role="tablist"
        aria-label="Kategori forum"
        className="flex items-center justify-between gap-2.5 overflow-x-auto border-b border-border/60 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:justify-start sm:gap-5"
      >
        {TABS.map((tab) => {
          const active = category === tab.value
          return (
            <button
              key={tab.value}
              type="button"
              role="tab"
              aria-selected={active}
              data-bottom-accent="off"
              onClick={() => setCategory(tab.value)}
              className={`relative -mb-px whitespace-nowrap border-b-2 px-0.5 pt-1 pb-2.5 text-[11px] font-medium transition-colors sm:text-sm ${
                active
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              }`}
            >
              <span className="sm:hidden">{tab.mobileLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          )
        })}
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Cari diskusi, tips, atau masukan..."
            className="pl-9"
          />
        </div>

        <div className={`grid gap-2 sm:flex sm:items-center ${showHskFilter ? "grid-cols-2" : "grid-cols-1"}`}>
          {showHskFilter && (
            <Select value={hskFilter} onValueChange={setHskFilter}>
              <SelectTrigger aria-label="Filter level HSK" className="h-9 w-full rounded-lg sm:w-[132px]">
                <SelectValue placeholder="Semua HSK" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua HSK</SelectItem>
                {[1, 2, 3, 4, 5, 6].map((lvl) => (
                  <SelectItem key={lvl} value={String(lvl)}>
                    HSK {lvl}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          <Select value={sort} onValueChange={(v) => setSort(v as ForumSort)}>
            <SelectTrigger aria-label="Urutkan diskusi" className="h-9 w-full rounded-lg sm:w-[160px]">
              <SelectValue placeholder="Aktif terbaru" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Aktif terbaru</SelectItem>
              <SelectItem value="newest">Terbaru</SelectItem>
              <SelectItem value="popular">Terpopuler</SelectItem>
              <SelectItem value="unanswered">Belum terjawab</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* 2-panel desktop split view / 1-column mobile */}
      <div className="grid grid-cols-1 gap-0 lg:grid-cols-[minmax(0,1.15fr)_minmax(380px,0.85fr)] lg:items-start lg:gap-6">
        {/* Left panel */}
        <div className="flex min-w-0 flex-col gap-0 lg:gap-3">
          {isLoading ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((idx) => (
                <Card key={idx} className="border-border/60 bg-card shadow-none">
                  <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
                    <div className="flex items-center gap-2.5">
                      <Skeleton className="h-9 w-9 rounded-full" />
                      <div className="flex flex-col gap-1.5">
                        <Skeleton className="h-3.5 w-28" />
                        <Skeleton className="h-3 w-36" />
                      </div>
                    </div>
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-4/5" />
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : isError ? (
            <Card className="border-border/60 bg-card shadow-none">
              <CardContent className="flex flex-col items-center justify-center gap-2 py-12 text-center">
                <p className="text-sm font-medium text-foreground">
                  Gagal memuat daftar diskusi
                </p>
                <p className="text-xs text-muted-foreground">
                  Periksa koneksi lalu coba segarkan halaman.
                </p>
              </CardContent>
            </Card>
          ) : isDefaultAllView ? (
            <>
              {/* Pinned official announcement at the very top of Semua */}
              {latestAnnouncement ? (
                <AnnouncementFeedCard
                  item={latestAnnouncement}
                  olderItems={olderAnnouncements}
                  defaultShowOlder={autoExpandOlderOnMobile}
                  selected={selection?.kind === "announcement"}
                  mobileExpanded={mobileExpandedAnnouncementId === latestAnnouncement.id}
                  onSelect={() => handleSelectAnnouncement(latestAnnouncement.id)}
                  onOpenFeedback={() => handleOpenComposer("saran")}
                />
              ) : (
                <div className="flex items-center gap-3.5 rounded-2xl border border-border/60 bg-card p-4 sm:p-5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Megaphone className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">Update Terbaru dari Journey</p>
                    <p className="text-xs text-muted-foreground">
                      Belum ada update terbaru dari Journey.
                    </p>
                  </div>
                </div>
              )}

              {/* Community posts below */}
              {threads.map((thread) => renderThreadCard(thread))}

              {threads.length === 0 && (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  {EMPTY_COPY.semua}
                </p>
              )}

              {hasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleLoadMore()}
                    disabled={loadingMore}
                    className="gap-2"
                  >
                    {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                    Muat lebih banyak
                  </Button>
                </div>
              )}
            </>
          ) : threads.length === 0 ? (
            <Card className="border-border/60 bg-card shadow-none">
              <CardContent className="flex min-h-56 flex-col items-center justify-center gap-3 p-6 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <MessageSquare className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-foreground">
                    {debouncedSearch ? "Topik tidak ditemukan" : "Belum ada post"}
                  </p>
                  <p className="max-w-md text-xs text-muted-foreground">
                    {debouncedSearch
                      ? `Tidak ada post yang cocok dengan "${debouncedSearch}".`
                      : EMPTY_COPY[category]}
                  </p>
                </div>
                {!debouncedSearch &&
                  (category === "hasil" ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => router.push("/dashboard")}
                      className="mt-1"
                    >
                      Mulai latihan
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => handleOpenComposer()}
                      className="mt-1 gap-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tulis post pertama
                    </Button>
                  ))}
              </CardContent>
            </Card>
          ) : (
            <>
              {threads.map((thread) => renderThreadCard(thread))}

              {hasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void handleLoadMore()}
                    disabled={loadingMore}
                    className="gap-2"
                  >
                    {loadingMore && <Loader2 className="h-4 w-4 animate-spin" />}
                    Muat lebih banyak
                  </Button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Right panel: sticky detail view (desktop only) */}
        <aside className="hidden min-w-0 lg:sticky lg:top-6 lg:block">
          {selection?.kind === "announcement" && ANNOUNCEMENTS.length > 0 ? (
            <AnnouncementDetailPanel
              items={ANNOUNCEMENTS}
              activeId={selection.id}
              onOpenFeedback={() => handleOpenComposer("saran")}
            />
          ) : selection?.kind === "thread" ? (
            <ThreadDetailPanel
              threadId={selection.id}
              embedded
              onDeleted={() => setSelection(null)}
            />
          ) : (
            <div className="flex min-h-56 items-center justify-center rounded-2xl border border-border/60 bg-card p-8 text-center text-xs text-muted-foreground">
              Pilih update atau post di sebelah kiri untuk melihat detailnya.
            </div>
          )}
        </aside>
      </div>

      <NewThreadDialog
        open={composerOpen}
        onOpenChange={setComposerOpen}
        initialCategory={composerCategory}
        initialSnapshot={composerSnapshot}
        onCreated={(threadId) => {
          void queryClient.invalidateQueries({ queryKey: ["forum-threads"] })
          if (typeof window !== "undefined" && window.innerWidth >= 1024) {
            hasManualSelectionRef.current = true
            setSelection({ kind: "thread", id: threadId })
          } else {
            setMobileExpandedThreadId(threadId)
          }
        }}
      />
      <Button
        type="button"
        onClick={() => handleOpenComposer()}
        aria-label="Tulis post"
        className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 h-12 w-12 rounded-full p-0 transition-transform active:scale-95 sm:hidden"
      >
        <Send className="h-5 w-5" />
      </Button>
    </div>
  )
}
