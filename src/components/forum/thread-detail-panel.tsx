"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   thread-detail-panel.tsx -- Shared Threads-style detail & reply panel (used in desktop split view and full page) */

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Flag,
  Heart,
  Loader2,
  Lock,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Pin,
  Trash2,
  Unlock,
  X,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { SessionSnapshotCard } from "@/components/forum/session-snapshot-card"
import {
  createForumReply,
  deleteForumReply,
  deleteForumThread,
  FEEDBACK_STATUS_META,
  fetchForumThreadDetail,
  formatForumRelativeTime,
  getCategoryLabel,
  isForumEdited,
  markThreadSolved,
  moderateForumThread,
  reportForumContent,
  toggleForumLike,
  updateForumReply,
  updateForumThread,
  type ForumFeedbackStatus,
  type ForumReply,
} from "@/lib/forum"

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return "P"
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[1][0]).toUpperCase()
}

type ReplyGroup = {
  root: ForumReply
  children: ForumReply[]
}

function groupRepliesIntoThreads(replies: ForumReply[]): ReplyGroup[] {
  const byId = new Map<string, ForumReply>()
  for (const r of replies) byId.set(r.id, r)

  const getRootId = (reply: ForumReply): string => {
    let cur: ForumReply = reply
    const visited = new Set<string>([cur.id])
    while (cur.parent_reply_id) {
      const parent = byId.get(cur.parent_reply_id)
      if (!parent || visited.has(parent.id)) break
      visited.add(parent.id)
      cur = parent
    }
    return cur.id
  }

  const groups: ReplyGroup[] = []
  const groupByRootId = new Map<string, ReplyGroup>()

  for (const reply of replies) {
    const rootId = getRootId(reply)
    if (rootId === reply.id) {
      const group: ReplyGroup = { root: reply, children: [] }
      groups.push(group)
      groupByRootId.set(reply.id, group)
    }
  }

  for (const reply of replies) {
    const rootId = getRootId(reply)
    if (rootId === reply.id) continue
    const group = groupByRootId.get(rootId)
    if (group) {
      group.children.push(reply)
    } else {
      const fallback: ReplyGroup = { root: reply, children: [] }
      groups.push(fallback)
      groupByRootId.set(reply.id, fallback)
    }
  }

  return groups
}

const FEEDBACK_OPTIONS: ReadonlyArray<{
  value: ForumFeedbackStatus | null
  label: string
}> = [
  { value: null, label: "Belum ditinjau" },
  { value: "ditinjau", label: "Ditinjau" },
  { value: "direncanakan", label: "Direncanakan" },
  { value: "selesai", label: "Selesai" },
]

export function ThreadDetailPanel({
  threadId,
  embedded = false,
  repliesOnly = false,
  onDeleted,
}: {
  threadId: string
  embedded?: boolean
  repliesOnly?: boolean
  onDeleted?: () => void
}) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const replyInputRef = React.useRef<HTMLTextAreaElement>(null)
  const inlineInputRef = React.useRef<HTMLTextAreaElement>(null)

  const [replyBody, setReplyBody] = React.useState("")
  const [replyError, setReplyError] = React.useState<string | null>(null)
  const [sendingReply, setSendingReply] = React.useState(false)

  const [activeReplyId, setActiveReplyId] = React.useState<string | null>(null)
  const [inlineBody, setInlineBody] = React.useState("")
  const [inlineError, setInlineError] = React.useState<string | null>(null)
  const [sendingInline, setSendingInline] = React.useState(false)

  const [likeBusy, setLikeBusy] = React.useState(false)
  const [modBusy, setModBusy] = React.useState(false)
  const [deletingThread, setDeletingThread] = React.useState(false)
  const [confirmDeleteThread, setConfirmDeleteThread] = React.useState(false)
  const [editingThread, setEditingThread] = React.useState(false)
  const [editThreadBody, setEditThreadBody] = React.useState("")
  const [editThreadBusy, setEditThreadBusy] = React.useState(false)
  const [editThreadError, setEditThreadError] = React.useState<string | null>(null)
  const editThreadRef = React.useRef<HTMLTextAreaElement>(null)
  const [deletingReplyId, setDeletingReplyId] = React.useState<string | null>(null)
  const [editingReplyId, setEditingReplyId] = React.useState<string | null>(null)
  const [editReplyBody, setEditReplyBody] = React.useState("")
  const [editReplyBusy, setEditReplyBusy] = React.useState(false)
  const [editReplyError, setEditReplyError] = React.useState<string | null>(null)
  const editReplyRef = React.useRef<HTMLTextAreaElement>(null)
  const [actionMessage, setActionMessage] = React.useState<string | null>(null)

  const [reportTarget, setReportTarget] = React.useState<{
    type: "thread" | "reply"
    id: string
  } | null>(null)
  const [reportReason, setReportReason] = React.useState("")
  const [reportBusy, setReportBusy] = React.useState(false)
  const [reportError, setReportError] = React.useState<string | null>(null)

  // Reset transient composer/feedback state when switching active post in split view
  React.useEffect(() => {
    setReplyBody("")
    setReplyError(null)
    setActiveReplyId(null)
    setInlineBody("")
    setInlineError(null)
    setActionMessage(null)
    setConfirmDeleteThread(false)
    setReportTarget(null)
  }, [threadId])

  const { data, isLoading, isError } = useQuery({
    queryKey: ["forum-thread", threadId],
    queryFn: () => fetchForumThreadDetail(threadId),
    enabled: Boolean(threadId),
    staleTime: 15_000,
  })

  const thread = data?.thread ?? null
  const replies = data?.replies ?? []
  const currentUserId = data?.currentUserId ?? null
  const isAdmin = data?.isAdmin ?? false

  const repliesById = React.useMemo(() => {
    const map = new Map<string, ForumReply>()
    for (const r of replies) map.set(r.id, r)
    return map
  }, [replies])

  const replyGroups = React.useMemo(() => groupRepliesIntoThreads(replies), [replies])

  const focusReplyInput = () => {
    requestAnimationFrame(() => replyInputRef.current?.focus())
  }

  const openInlineReply = (replyId: string, authorName: string) => {
    setInlineError(null)
    if (activeReplyId === replyId) {
      setActiveReplyId(null)
      return
    }
    const mention = `@${authorName} `
    setInlineBody(mention)
    setActiveReplyId(replyId)
    requestAnimationFrame(() => {
      const el = inlineInputRef.current
      if (!el) return
      el.focus()
      el.setSelectionRange(mention.length, mention.length)
    })
  }

  const refreshDetailAndList = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["forum-thread", threadId] }),
      queryClient.invalidateQueries({ queryKey: ["forum-threads"] }),
    ])
  }

  const handleToggleLike = async () => {
    if (!thread) return
    if (!currentUserId) {
      router.push("/login")
      return
    }
    if (likeBusy) return
    setLikeBusy(true)
    try {
      await toggleForumLike(thread.id, thread.liked_by_me)
      await refreshDetailAndList()
    } finally {
      setLikeBusy(false)
    }
  }

  const submitReply = async () => {
    if (!thread || sendingReply) return
    if (!currentUserId) {
      router.push("/login")
      return
    }
    if (!replyBody.trim()) return
    setReplyError(null)
    setSendingReply(true)
    try {
      await createForumReply({
        threadId: thread.id,
        body: replyBody,
        parentReplyId: null,
      })
      setReplyBody("")
      await refreshDetailAndList()
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : "Gagal mengirim balasan")
    } finally {
      setSendingReply(false)
    }
  }

  const hasInlineReplyText = (raw: string, authorName: string): boolean => {
    const trimmed = raw.trim()
    if (!trimmed) return false
    const prefix = `@${authorName}`
    const withoutPrefix = trimmed.toLowerCase().startsWith(prefix.toLowerCase())
      ? trimmed.slice(prefix.length).trim()
      : trimmed
    return withoutPrefix.length > 0
  }

  const submitInlineReply = async (parentReplyId: string, authorName: string) => {
    if (!thread || sendingInline) return
    if (!currentUserId) {
      router.push("/login")
      return
    }
    if (!hasInlineReplyText(inlineBody, authorName)) return
    setInlineError(null)
    setSendingInline(true)
    try {
      await createForumReply({
        threadId: thread.id,
        body: inlineBody,
        parentReplyId,
      })
      setInlineBody("")
      setActiveReplyId(null)
      await refreshDetailAndList()
    } catch (err) {
      setInlineError(err instanceof Error ? err.message : "Gagal mengirim balasan")
    } finally {
      setSendingInline(false)
    }
  }

  const handleMarkSolved = async (replyId: string) => {
    if (!thread) return
    const nextSolved = thread.solved_reply_id === replyId ? null : replyId
    setActionMessage(null)
    try {
      await markThreadSolved(thread.id, nextSolved)
      await refreshDetailAndList()
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Gagal memperbarui status jawaban")
    }
  }

  const handleModerate = async (patch: {
    is_pinned?: boolean
    is_locked?: boolean
    feedback_status?: ForumFeedbackStatus | null
  }) => {
    if (!thread || modBusy) return
    setModBusy(true)
    setActionMessage(null)
    try {
      await moderateForumThread(thread.id, patch)
      await refreshDetailAndList()
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Gagal memperbarui status topik")
    } finally {
      setModBusy(false)
    }
  }

  const handleDeleteThread = async () => {
    if (!thread || deletingThread) return
    setDeletingThread(true)
    try {
      await deleteForumThread(thread.id)
      await queryClient.invalidateQueries({ queryKey: ["forum-threads"] })
      setConfirmDeleteThread(false)
      if (embedded || repliesOnly) {
        onDeleted?.()
      } else {
        router.replace("/dashboard/forum")
      }
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Gagal menghapus topik")
      setDeletingThread(false)
      setConfirmDeleteThread(false)
    }
  }

  const handleOpenEditThread = () => {
    if (!thread) return
    setEditThreadBody(thread.body)
    setEditThreadError(null)
    setEditingThread(true)
  }

  const handleSaveEditThread = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!thread || editThreadBusy) return
    if (editThreadBody.trim().length < 5) {
      setEditThreadError("Isi tulisan minimal 5 karakter.")
      editThreadRef.current?.focus()
      return
    }
    setEditThreadError(null)
    setEditThreadBusy(true)
    try {
      await updateForumThread(thread.id, editThreadBody)
      await refreshDetailAndList()
      setEditingThread(false)
    } catch (err) {
      setEditThreadError(err instanceof Error ? err.message : "Gagal menyimpan perubahan")
    } finally {
      setEditThreadBusy(false)
    }
  }

  const handleOpenEditReply = (reply: ForumReply) => {
    setActiveReplyId(null)
    setEditingReplyId(reply.id)
    setEditReplyBody(reply.body)
    setEditReplyError(null)
    requestAnimationFrame(() => editReplyRef.current?.focus())
  }

  const handleSaveEditReply = async (replyId: string) => {
    if (editReplyBusy) return
    if (editReplyBody.trim().length < 2) {
      setEditReplyError("Balasan minimal 2 karakter.")
      editReplyRef.current?.focus()
      return
    }
    setEditReplyError(null)
    setEditReplyBusy(true)
    try {
      await updateForumReply(replyId, editReplyBody)
      await refreshDetailAndList()
      setEditingReplyId(null)
      setEditReplyBody("")
    } catch (err) {
      setEditReplyError(err instanceof Error ? err.message : "Gagal menyimpan balasan")
    } finally {
      setEditReplyBusy(false)
    }
  }

  const handleDeleteReply = async (replyId: string) => {
    if (deletingReplyId) return
    setDeletingReplyId(replyId)
    setActionMessage(null)
    try {
      await deleteForumReply(replyId)
      await refreshDetailAndList()
    } catch (err) {
      setActionMessage(err instanceof Error ? err.message : "Gagal menghapus balasan")
    } finally {
      setDeletingReplyId(null)
    }
  }

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reportTarget || reportBusy) return
    setReportError(null)
    setReportBusy(true)
    try {
      await reportForumContent({
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        reason: reportReason,
      })
      setReportTarget(null)
      setReportReason("")
      setActionMessage("Laporan berhasil dikirim. Terima kasih sudah membantu menjaga komunitas.")
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "Gagal mengirim laporan")
    } finally {
      setReportBusy(false)
    }
  }

  const outerClass = embedded
    ? "flex flex-col gap-3"
    : "mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-5 text-foreground sm:px-6 sm:py-6"

  if (isLoading) {
    if (repliesOnly) {
      return (
        <div className="flex flex-col gap-3 border-t border-border/50 pt-3">
          <Skeleton className="h-9 w-full rounded-xl" />
          <div className="flex items-start gap-3">
            <Skeleton className="h-8 w-8 shrink-0 rounded-full" />
            <div className="flex flex-1 flex-col gap-1.5">
              <Skeleton className="h-3.5 w-24" />
              <Skeleton className="h-3.5 w-4/5" />
            </div>
          </div>
        </div>
      )
    }
    return (
      <div className={outerClass}>
        {!embedded && <Skeleton className="h-4 w-20" />}
        <div className="rounded-2xl border border-border/60 bg-card p-5">
          <div className="flex items-center gap-3">
            <Skeleton className="h-9 w-9 rounded-full" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-20" />
            </div>
          </div>
          <Skeleton className="mt-4 h-16 w-full" />
        </div>
      </div>
    )
  }

  if (isError || !thread) {
    if (repliesOnly) {
      return (
        <div className="border-t border-border/50 pt-3 text-center text-xs text-muted-foreground">
          Gagal memuat balasan.
        </div>
      )
    }
    return (
      <div className={outerClass}>
        {!embedded && (
          <Link
            href="/dashboard/forum"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Forum
          </Link>
        )}
        <div className="flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border border-border/60 bg-card p-6 text-center">
          <p className="text-sm font-semibold text-foreground">Post tidak ditemukan</p>
          <p className="text-xs text-muted-foreground">
            Post ini mungkin sudah dihapus atau tautannya tidak valid.
          </p>
        </div>
      </div>
    )
  }

  const isThreadAuthor = Boolean(currentUserId && currentUserId === thread.author_id)
  const canDeleteThread = isThreadAuthor || isAdmin
  const canReportThread = Boolean(currentUserId && !isThreadAuthor)
  const hasThreadMenu = isAdmin || canReportThread || canDeleteThread
  const canMarkSolved = thread.category === "diskusi" && (isThreadAuthor || isAdmin)
  const feedbackMeta = thread.feedback_status
    ? FEEDBACK_STATUS_META[thread.feedback_status]
    : null

  const renderReplyRow = (
    reply: ForumReply,
    opts: {
      isChild: boolean
      showConnector: boolean
      mentionName?: string | null
    },
  ) => {
    const isSolved = thread.solved_reply_id === reply.id
    const isReplyAuthor = Boolean(currentUserId && currentUserId === reply.author_id)
    const canDeleteReply = isReplyAuthor || isAdmin
    const canReportReply = Boolean(currentUserId && !isReplyAuthor)
    const hasReplyMenu = canMarkSolved || canReportReply || canDeleteReply
    const canReplyHere = (!thread.is_locked || isAdmin) && Boolean(currentUserId)

    return (
      <div
        key={reply.id}
        className={`flex gap-3 px-4 sm:px-5 ${opts.isChild ? "pb-4" : "py-4"} ${
          isSolved ? "bg-primary/5" : ""
        }`}
      >
        {/* Left avatar + vertical Threads connector */}
        <div className="flex w-9 shrink-0 flex-col items-center">
          <Avatar className={opts.isChild ? "h-7 w-7" : "h-9 w-9"}>
            {reply.author.avatar_url && (
              <AvatarImage src={reply.author.avatar_url} alt={reply.author.display_name} />
            )}
            <AvatarFallback
              className={`bg-primary/10 font-semibold text-primary ${
                opts.isChild ? "text-[10px]" : "text-xs"
              }`}
            >
              {getInitials(reply.author.display_name)}
            </AvatarFallback>
          </Avatar>
          {opts.showConnector && (
            <div
              aria-hidden="true"
              className="mt-2 w-[2px] flex-1 rounded-full bg-border/70"
            />
          )}
        </div>

        {/* Right content column */}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-col gap-0.5">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                <span className="truncate text-sm font-medium text-foreground">
                  {reply.author.display_name}
                </span>
                {reply.author.is_admin && (
                  <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    Admin
                  </span>
                )}
                {isSolved && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Jawaban terbaik
                  </span>
                )}
              </div>
              <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                {reply.author.title && (
                  <span className="inline-flex shrink-0 items-center rounded-md border border-amber-600/20 bg-amber-500/10 px-1.5 py-0.5 text-[10px] leading-none font-medium text-amber-800 dark:border-amber-300/20 dark:bg-amber-500/15 dark:text-amber-300">
                    {reply.author.title}
                  </span>
                )}
                <span className="text-xs text-muted-foreground">
                  {formatForumRelativeTime(reply.created_at)}
                  {isForumEdited(reply.created_at, reply.updated_at) ? " · diedit" : ""}
                </span>
              </div>
            </div>

            {hasReplyMenu && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label="Menu balasan"
                  className="-mr-1 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <MoreHorizontal className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48">
                  {canMarkSolved && (
                    <DropdownMenuItem onClick={() => void handleMarkSolved(reply.id)}>
                      <CheckCircle2 className="mr-2 h-3.5 w-3.5" />
                      {isSolved ? "Batal jawaban terbaik" : "Jawaban terbaik"}
                    </DropdownMenuItem>
                  )}
                  {canReportReply && (
                    <DropdownMenuItem
                      onClick={() => {
                        setReportError(null)
                        setReportReason("")
                        setReportTarget({ type: "reply", id: reply.id })
                      }}
                    >
                      <Flag className="mr-2 h-3.5 w-3.5" />
                      Laporkan
                    </DropdownMenuItem>
                  )}
                  {(isReplyAuthor || canDeleteReply) && (canMarkSolved || canReportReply) && (
                    <DropdownMenuSeparator />
                  )}
                  {isReplyAuthor && (
                    <DropdownMenuItem onClick={() => handleOpenEditReply(reply)}>
                      <Pencil className="mr-2 h-3.5 w-3.5" />
                      Edit
                    </DropdownMenuItem>
                  )}
                  {canDeleteReply && (
                    <DropdownMenuItem
                      variant="destructive"
                      disabled={deletingReplyId === reply.id}
                      onClick={() => void handleDeleteReply(reply.id)}
                    >
                      <Trash2 className="mr-2 h-3.5 w-3.5" />
                      {deletingReplyId === reply.id ? "Menghapus..." : "Hapus"}
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>

          {editingReplyId === reply.id ? (
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault()
                void handleSaveEditReply(reply.id)
              }}
              className="mt-1.5 flex flex-col gap-1.5"
            >
              <Textarea
                ref={editReplyRef}
                value={editReplyBody}
                onChange={(e) => {
                  setEditReplyBody(e.target.value.slice(0, 3000))
                  if (editReplyError) setEditReplyError(null)
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault()
                    void handleSaveEditReply(reply.id)
                  } else if (e.key === "Escape") {
                    setEditingReplyId(null)
                    setEditReplyError(null)
                  }
                }}
                rows={2}
                maxLength={3000}
                aria-invalid={Boolean(editReplyError)}
                className="min-h-[56px] max-h-40 resize-y rounded-xl border-border/60 bg-muted/25 px-3 py-2 text-sm leading-snug"
              />
              {editReplyError && (
                <p role="alert" className="text-xs text-destructive">
                  {editReplyError}
                </p>
              )}
              <div className="flex items-center gap-2">
                <Button
                  type="submit"
                  size="sm"
                  disabled={editReplyBusy}
                  className="h-7 rounded-full px-3.5 text-xs"
                >
                  {editReplyBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Simpan"
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={editReplyBusy}
                  onClick={() => {
                    setEditingReplyId(null)
                    setEditReplyError(null)
                  }}
                  className="h-7 rounded-full px-3 text-xs text-muted-foreground"
                >
                  Batal
                </Button>
              </div>
            </form>
          ) : (
            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/95">
              {(() => {
                if (!opts.mentionName) return reply.body
                const trimmed = reply.body.trimStart()
                const mentionPrefix = `@${opts.mentionName}`
                const displayBody = trimmed.toLowerCase().startsWith(mentionPrefix.toLowerCase())
                  ? trimmed.slice(mentionPrefix.length).trimStart()
                  : reply.body
                return (
                  <>
                    <span className="mr-1 font-medium text-primary">{mentionPrefix}</span>
                    {displayBody}
                  </>
                )
              })()}
            </p>
          )}

          {canReplyHere && editingReplyId !== reply.id && (
            <button
              type="button"
              data-bottom-accent="off"
              onClick={() => openInlineReply(reply.id, reply.author.display_name)}
              className="mt-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              {activeReplyId === reply.id ? "Batal" : "Balas"}
            </button>
          )}

          {canReplyHere && activeReplyId === reply.id && (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void submitInlineReply(reply.id, reply.author.display_name)
              }}
              className="mt-2.5 flex flex-col gap-1.5"
            >
              <div className="flex items-end gap-2">
                <Textarea
                  ref={inlineInputRef}
                  value={inlineBody}
                  onChange={(e) => setInlineBody(e.target.value.slice(0, 3000))}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault()
                      void submitInlineReply(reply.id, reply.author.display_name)
                    } else if (e.key === "Escape") {
                      setActiveReplyId(null)
                    }
                  }}
                  placeholder={`Balas ${reply.author.display_name}...`}
                  rows={1}
                  maxLength={3000}
                  className="min-h-[38px] max-h-32 flex-1 resize-none rounded-xl border-border/60 bg-muted/25 px-3 py-2 text-sm leading-snug"
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!hasInlineReplyText(inlineBody, reply.author.display_name) || sendingInline}
                  className="h-8 shrink-0 rounded-full px-3.5 text-xs"
                >
                  {sendingInline ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Kirim"
                  )}
                </Button>
                <button
                  type="button"
                  data-bottom-accent="off"
                  aria-label="Batalkan balasan"
                  onClick={() => setActiveReplyId(null)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
              {inlineError && <p className="text-xs text-destructive">{inlineError}</p>}
            </form>
          )}
        </div>
      </div>
    )
  }

  const threadMenuNode = hasThreadMenu ? (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Menu post"
        className="-mr-1 inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
      >
        <MoreHorizontal className="h-4 w-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {isAdmin && (
          <>
            <DropdownMenuItem
              disabled={modBusy}
              onClick={() => void handleModerate({ is_pinned: !thread.is_pinned })}
            >
              <Pin className="mr-2 h-3.5 w-3.5" />
              {thread.is_pinned ? "Lepas sematan" : "Sematkan"}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={modBusy}
              onClick={() => void handleModerate({ is_locked: !thread.is_locked })}
            >
              {thread.is_locked ? (
                <>
                  <Unlock className="mr-2 h-3.5 w-3.5" />
                  Buka kunci
                </>
              ) : (
                <>
                  <Lock className="mr-2 h-3.5 w-3.5" />
                  Kunci balasan
                </>
              )}
            </DropdownMenuItem>
            {thread.category === "saran" && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>Status masukan</DropdownMenuLabel>
                {FEEDBACK_OPTIONS.map((opt) => {
                  const active = (thread.feedback_status ?? null) === opt.value
                  return (
                    <DropdownMenuItem
                      key={opt.value ?? "none"}
                      disabled={modBusy}
                      onClick={() => void handleModerate({ feedback_status: opt.value })}
                    >
                      <Check
                        className={`mr-2 h-3.5 w-3.5 ${
                          active ? "opacity-100 text-primary" : "opacity-0"
                        }`}
                      />
                      {opt.label}
                    </DropdownMenuItem>
                  )
                })}
              </>
            )}
          </>
        )}
        {canReportThread && (
          <>
            {isAdmin && <DropdownMenuSeparator />}
            <DropdownMenuItem
              onClick={() => {
                setReportError(null)
                setReportReason("")
                setReportTarget({ type: "thread", id: thread.id })
              }}
            >
              <Flag className="mr-2 h-3.5 w-3.5" />
              Laporkan
            </DropdownMenuItem>
          </>
        )}
        {(isThreadAuthor || canDeleteThread) && (
          <>
            {(isAdmin || canReportThread) && <DropdownMenuSeparator />}
            {isThreadAuthor && (
              <DropdownMenuItem onClick={handleOpenEditThread}>
                <Pencil className="mr-2 h-3.5 w-3.5" />
                Edit
              </DropdownMenuItem>
            )}
            {canDeleteThread && (
              <DropdownMenuItem
                variant="destructive"
                onClick={() => setConfirmDeleteThread(true)}
              >
                <Trash2 className="mr-2 h-3.5 w-3.5" />
                Hapus
              </DropdownMenuItem>
            )}
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null

  const composerNode = !currentUserId ? (
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs text-muted-foreground sm:text-sm">
        Masuk untuk ikut membalas.
      </p>
      <Button
        type="button"
        size="sm"
        onClick={() => router.push("/login")}
        className="h-8 rounded-full px-4 text-xs"
      >
        Masuk
      </Button>
    </div>
  ) : thread.is_locked && !isAdmin ? (
    <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
      <Lock className="h-3.5 w-3.5" />
      Balasan ditutup untuk post ini.
    </div>
  ) : (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        void submitReply()
      }}
      className="flex flex-col gap-2"
    >
      <div className="flex items-end gap-2.5">
        <Textarea
          ref={replyInputRef}
          value={replyBody}
          onChange={(e) => setReplyBody(e.target.value.slice(0, 3000))}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
              e.preventDefault()
              void submitReply()
            }
          }}
          placeholder={`Balas ${thread.author.display_name}...`}
          rows={1}
          maxLength={3000}
          className="min-h-[40px] max-h-36 flex-1 resize-none rounded-xl border-border/60 bg-muted/25 px-3.5 py-2 text-sm leading-snug"
        />
        <Button
          type="submit"
          size="sm"
          disabled={!replyBody.trim() || sendingReply}
          className="h-9 shrink-0 rounded-full px-4 text-xs"
        >
          {sendingReply ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Kirim"}
        </Button>
      </div>

      {replyError && <p className="text-xs text-destructive">{replyError}</p>}
    </form>
  )

  const repliesStreamNode = (
    <section aria-label="Balasan" className="border-t border-border/60">
      {replyGroups.length === 0 ? (
        <p className="px-4 py-8 text-center text-xs text-muted-foreground">
          Belum ada balasan. Jadi yang pertama membalas.
        </p>
      ) : (
        <div className="divide-y divide-border/50">
          {replyGroups.map((group) => (
            <div key={group.root.id}>
              {renderReplyRow(group.root, {
                isChild: false,
                showConnector: group.children.length > 0,
              })}
              {group.children.map((child, idx) => {
                const directParent = child.parent_reply_id
                  ? repliesById.get(child.parent_reply_id)
                  : null
                const mentionName = directParent ? directParent.author.display_name : null
                return renderReplyRow(child, {
                  isChild: true,
                  showConnector: idx < group.children.length - 1,
                  mentionName,
                })
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  )

  const dialogsNode = (
    <>
      {/* Edit thread dialog */}
      <Dialog
        open={editingThread}
        onOpenChange={(open) => {
          if (!open && !editThreadBusy) {
            setEditingThread(false)
            setEditThreadError(null)
          }
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-lg p-5 sm:max-w-lg sm:p-6">
          <DialogHeader>
            <DialogTitle>Edit post</DialogTitle>
            <DialogDescription>
              Perbarui tulisanmu lalu simpan perubahan.
            </DialogDescription>
          </DialogHeader>
          <form noValidate onSubmit={handleSaveEditThread} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-end">
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {editThreadBody.length}/5000
                </span>
              </div>
              <Textarea
                ref={editThreadRef}
                value={editThreadBody}
                onChange={(e) => {
                  setEditThreadBody(e.target.value.slice(0, 5000))
                  if (editThreadError) setEditThreadError(null)
                }}
                rows={5}
                maxLength={5000}
                aria-invalid={Boolean(editThreadError)}
                className="resize-y"
              />
              {editThreadError && (
                <p
                  role="alert"
                  className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
                >
                  {editThreadError}
                </p>
              )}
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={editThreadBusy}
                onClick={() => {
                  setEditingThread(false)
                  setEditThreadError(null)
                }}
              >
                Batal
              </Button>
              <Button type="submit" disabled={editThreadBusy}>
                {editThreadBusy ? (
                  <>
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    Menyimpan...
                  </>
                ) : (
                  "Simpan"
                )}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete thread confirmation dialog */}
      <Dialog open={confirmDeleteThread} onOpenChange={setConfirmDeleteThread}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm p-5 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Hapus post ini?</DialogTitle>
            <DialogDescription>
              Post beserta semua balasannya akan dihapus permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deletingThread}
              onClick={() => setConfirmDeleteThread(false)}
            >
              Batal
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deletingThread}
              onClick={() => void handleDeleteThread()}
            >
              {deletingThread ? "Menghapus..." : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Report dialog */}
      <Dialog
        open={Boolean(reportTarget)}
        onOpenChange={(open) => {
          if (!open && !reportBusy) setReportTarget(null)
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-md p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Laporkan konten</DialogTitle>
            <DialogDescription>
              Jelaskan secara singkat kenapa konten ini perlu ditinjau moderator.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmitReport} noValidate className="flex flex-col gap-3">
            <Textarea
              value={reportReason}
              onChange={(e) => {
                setReportReason(e.target.value.slice(0, 500))
                if (reportError) setReportError(null)
              }}
              placeholder="Contoh: spam, kata kasar, atau informasi tidak relevan..."
              rows={3}
              maxLength={500}
              aria-invalid={Boolean(reportError)}
            />
            {reportError && (
              <p role="alert" className="text-xs text-destructive">
                {reportError}
              </p>
            )}
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={reportBusy}
                onClick={() => setReportTarget(null)}
              >
                Batal
              </Button>
              <Button type="submit" disabled={reportBusy}>
                {reportBusy ? "Mengirim..." : "Kirim laporan"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )

  if (repliesOnly) {
    return (
      <div className="flex flex-col gap-3 border-t border-border/50 pt-3">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="font-medium tabular-nums">Balasan ({replies.length})</span>
          {threadMenuNode}
        </div>

        {actionMessage && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
            <span>{actionMessage}</span>
            <button
              type="button"
              data-bottom-accent="off"
              aria-label="Tutup pesan"
              onClick={() => setActionMessage(null)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div>{composerNode}</div>

        <div className="-mx-4 sm:-mx-5">{repliesStreamNode}</div>

        {dialogsNode}
      </div>
    )
  }

  return (
    <div className={outerClass}>
      {/* Compact top bar (full-page mode only) */}
      {!embedded && (
        <div className="flex items-center justify-between gap-2">
          <Link
            href="/dashboard/forum"
            className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            Forum
          </Link>
          <span className="truncate text-xs text-muted-foreground">
            {getCategoryLabel(thread.category)}
            {thread.hsk_level != null && !thread.session_snapshot
              ? ` · HSK ${thread.hsk_level}`
              : ""}
          </span>
        </div>
      )}

      {actionMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs text-foreground">
          <span>{actionMessage}</span>
          <button
            type="button"
            data-bottom-accent="off"
            aria-label="Tutup pesan"
            onClick={() => setActionMessage(null)}
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Unified Threads container */}
      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
        <div className={embedded ? "lg:max-h-[calc(100vh-9.5rem)] lg:overflow-y-auto" : ""}>
          {/* Main post */}
          <article className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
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
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-foreground">
                      {thread.author.display_name}
                    </span>
                    {thread.author.is_admin && (
                      <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        Admin
                      </span>
                    )}
                  </div>
                  <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                    {thread.author.title && (
                      <span className="inline-flex shrink-0 items-center rounded-md border border-amber-600/20 bg-amber-500/10 px-1.5 py-0.5 text-[10px] leading-none font-medium text-amber-800 dark:border-amber-300/20 dark:bg-amber-500/15 dark:text-amber-300">
                        {thread.author.title}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">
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

              <div className="flex shrink-0 items-center gap-1.5">
                {thread.is_pinned && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                    <Pin className="h-3 w-3" aria-hidden="true" />
                    Disematkan
                  </span>
                )}
                {thread.solved_reply_id && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary">
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    Terjawab
                  </span>
                )}
                {feedbackMeta && thread.category === "saran" && (
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${feedbackMeta.className}`}
                  >
                    {feedbackMeta.label}
                  </span>
                )}
                {thread.is_locked && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    <Lock className="h-3 w-3" aria-hidden="true" />
                    Terkunci
                  </span>
                )}

                {threadMenuNode}
              </div>
            </div>

            <p className="mt-3 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-foreground sm:text-base">
              {thread.body}
            </p>

            {thread.session_snapshot && (
              <div className="mt-3">
                <SessionSnapshotCard
                  snapshot={thread.session_snapshot}
                  authorName={thread.author.display_name}
                />
              </div>
            )}

            {/* Minimal Threads action row */}
            <div className="mt-3.5 flex items-center gap-5">
              <button
                type="button"
                data-bottom-accent="off"
                disabled={likeBusy}
                onClick={() => void handleToggleLike()}
                aria-pressed={thread.liked_by_me}
                className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors ${
                  thread.liked_by_me
                    ? "text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Heart className={`h-[18px] w-[18px] ${thread.liked_by_me ? "fill-primary" : ""}`} />
                <span className="tabular-nums">{thread.like_count}</span>
              </button>

              <button
                type="button"
                data-bottom-accent="off"
                onClick={() => {
                  if (!currentUserId) {
                    router.push("/login")
                    return
                  }
                  setActiveReplyId(null)
                  focusReplyInput()
                }}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                <MessageCircle className="h-[18px] w-[18px]" />
                <span className="tabular-nums">{replies.length}</span>
              </button>
            </div>
          </article>

          {/* Inline Threads reply composer */}
          <div className="border-t border-border/60 px-4 py-3.5 sm:px-5">
            {composerNode}
          </div>

          {/* Connected replies stream */}
          {repliesStreamNode}
        </div>
      </div>

      {dialogsNode}
    </div>
  )
}
