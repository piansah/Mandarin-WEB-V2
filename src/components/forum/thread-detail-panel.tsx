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
  SendHorizontal,
  Pencil,
  Pin,
  Trash2,
  Unlock,
  X,
} from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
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
import { ThreadDialogs } from "@/components/forum/thread-dialogs"
import { ThreadReplyRow } from "@/components/forum/thread-reply-row"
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
import {
  FEEDBACK_OPTIONS,
  getInitials,
  groupRepliesIntoThreads,
  hasInlineReplyText,
} from "@/lib/forum-thread-helpers"

export function ThreadDetailPanel({
  threadId,
  embedded = false,
  repliesOnly = false,
  menuOnly = false,
  initialThread,
  initialCurrentUserId,
  initialIsAdmin = false,
  onDeleted,
}: {
  threadId: string
  embedded?: boolean
  repliesOnly?: boolean
  menuOnly?: boolean
  initialThread?: NonNullable<Awaited<ReturnType<typeof fetchForumThreadDetail>>>["thread"]
  initialCurrentUserId?: string | null
  initialIsAdmin?: boolean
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
    enabled: Boolean(threadId) && !initialThread,
    staleTime: 15_000,
  })

  const thread = data?.thread ?? initialThread ?? null
  const replies = data?.replies ?? []
  const currentUserId = data?.currentUserId ?? initialCurrentUserId ?? null
  const isAdmin = data?.isAdmin ?? initialIsAdmin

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
      // Wait for the mobile keyboard to resize the visual viewport before scrolling.
      window.setTimeout(() => {
        if (!el.isConnected) return
        el.scrollIntoView({ behavior: "smooth", block: "center" })
      }, 300)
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
      await createForumReply({ threadId: thread.id, body: replyBody, parentReplyId: null })
      setReplyBody("")
      await refreshDetailAndList()
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : "Gagal mengirim balasan")
    } finally {
      setSendingReply(false)
    }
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
      await createForumReply({ threadId: thread.id, body: inlineBody, parentReplyId })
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
      if (embedded || repliesOnly || menuOnly) onDeleted?.()
      else router.replace("/dashboard/forum")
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
  const feedbackMeta = thread.feedback_status ? FEEDBACK_STATUS_META[thread.feedback_status] : null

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
            <DropdownMenuItem disabled={modBusy} onClick={() => void handleModerate({ is_pinned: !thread.is_pinned })}>
              <Pin className="mr-2 h-3.5 w-3.5" />
              {thread.is_pinned ? "Lepas sematan" : "Sematkan"}
            </DropdownMenuItem>
            <DropdownMenuItem disabled={modBusy} onClick={() => void handleModerate({ is_locked: !thread.is_locked })}>
              {thread.is_locked ? (
                <><Unlock className="mr-2 h-3.5 w-3.5" />Buka kunci</>
              ) : (
                <><Lock className="mr-2 h-3.5 w-3.5" />Kunci balasan</>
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
                      <Check className={`mr-2 h-3.5 w-3.5 ${active ? "opacity-100 text-primary" : "opacity-0"}`} />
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
            <DropdownMenuItem onClick={() => { setReportError(null); setReportReason(""); setReportTarget({ type: "thread", id: thread.id }) }}>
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
              <DropdownMenuItem variant="destructive" onClick={() => setConfirmDeleteThread(true)}>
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
      <p className="text-xs text-muted-foreground sm:text-sm">Masuk untuk ikut membalas.</p>
      <Button type="button" size="sm" onClick={() => router.push("/login")} className="h-8 rounded-full px-4 text-xs">
        Masuk
      </Button>
    </div>
  ) : thread.is_locked && !isAdmin ? (
    <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
      <Lock className="h-3.5 w-3.5" />
      Balasan ditutup untuk post ini.
    </div>
  ) : (
    <form onSubmit={(e) => { e.preventDefault(); void submitReply() }} className="flex flex-col gap-2">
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
        <Button type="submit" size="icon-sm" aria-label="Kirim balasan" disabled={!replyBody.trim() || sendingReply} className="h-9 w-9 shrink-0 rounded-full">
          {sendingReply ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendHorizontal className="h-4 w-4" />}
        </Button>
      </div>
      {replyError && <p className="text-xs text-destructive">{replyError}</p>}
    </form>
  )

  const renderReplyItem = (reply: ForumReply, isChild: boolean, showConnector: boolean, mentionName?: string | null) => {
    const isReplyAuthor = Boolean(currentUserId && currentUserId === reply.author_id)
    return (
      <ThreadReplyRow
        key={reply.id}
        reply={reply}
        isChild={isChild}
        showConnector={showConnector}
        mentionName={mentionName}
        isSolved={thread.solved_reply_id === reply.id}
        isReplyAuthor={isReplyAuthor}
        canMarkSolved={canMarkSolved}
        canReportReply={Boolean(currentUserId && !isReplyAuthor)}
        canDeleteReply={isReplyAuthor || isAdmin}
        canReplyHere={(!thread.is_locked || isAdmin) && Boolean(currentUserId)}
        deletingReplyId={deletingReplyId}
        editingReplyId={editingReplyId}
        editReplyBody={editReplyBody}
        editReplyBusy={editReplyBusy}
        editReplyError={editReplyError}
        editReplyRef={editReplyRef}
        activeReplyId={activeReplyId}
        inlineBody={inlineBody}
        inlineError={inlineError}
        sendingInline={sendingInline}
        inlineInputRef={inlineInputRef}
        onMarkSolved={(id) => void handleMarkSolved(id)}
        onReport={(id) => { setReportError(null); setReportReason(""); setReportTarget({ type: "reply", id }) }}
        onOpenEdit={handleOpenEditReply}
        onDelete={(id) => void handleDeleteReply(id)}
        onEditBodyChange={(value) => { setEditReplyBody(value); if (editReplyError) setEditReplyError(null) }}
        onSaveEdit={(id) => void handleSaveEditReply(id)}
        onCancelEdit={() => { setEditingReplyId(null); setEditReplyError(null) }}
        onOpenInlineReply={openInlineReply}
        onInlineBodyChange={setInlineBody}
        onSubmitInlineReply={(id, name) => void submitInlineReply(id, name)}
        onCancelInlineReply={() => setActiveReplyId(null)}
      />
    )
  }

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
              {renderReplyItem(group.root, false, group.children.length > 0)}
              {group.children.map((child, idx) => {
                const directParent = child.parent_reply_id ? repliesById.get(child.parent_reply_id) : null
                return renderReplyItem(child, true, idx < group.children.length - 1, directParent?.author.display_name ?? null)
              })}
            </div>
          ))}
        </div>
      )}
    </section>
  )

  const dialogsNode = (
    <ThreadDialogs
      editingThread={editingThread}
      editThreadBody={editThreadBody}
      editThreadBusy={editThreadBusy}
      editThreadError={editThreadError}
      editThreadRef={editThreadRef}
      onEditThreadChange={(value) => { setEditThreadBody(value); if (editThreadError) setEditThreadError(null) }}
      onCloseEditThread={() => { setEditingThread(false); setEditThreadError(null) }}
      onSubmitEditThread={handleSaveEditThread}
      confirmDeleteThread={confirmDeleteThread}
      deletingThread={deletingThread}
      onSetConfirmDeleteThread={setConfirmDeleteThread}
      onDeleteThread={() => void handleDeleteThread()}
      reportTarget={reportTarget}
      reportReason={reportReason}
      reportBusy={reportBusy}
      reportError={reportError}
      onReportReasonChange={(value) => { setReportReason(value); if (reportError) setReportError(null) }}
      onCloseReport={() => setReportTarget(null)}
      onSubmitReport={handleSubmitReport}
    />
  )

  if (menuOnly) {
    return <>{threadMenuNode}{dialogsNode}</>
  }

  if (repliesOnly) {
    return (
      <div className="flex flex-col gap-3 border-t border-border/50 px-1.5 pt-3">
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="font-medium tabular-nums">Balasan ({replies.length})</span>
        </div>
        {actionMessage && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
            <span>{actionMessage}</span>
            <button type="button" data-bottom-accent="off" aria-label="Tutup pesan" onClick={() => setActionMessage(null)} className="text-muted-foreground hover:text-foreground">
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
      {!embedded && (
        <div className="flex items-center justify-between gap-2">
          <Link href="/dashboard/forum" className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            Forum
          </Link>
          <span className="truncate text-xs text-muted-foreground">
            {getCategoryLabel(thread.category)}
            {thread.hsk_level != null && !thread.session_snapshot ? ` · HSK ${thread.hsk_level}` : ""}
          </span>
        </div>
      )}

      {actionMessage && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-xs text-foreground">
          <span>{actionMessage}</span>
          <button type="button" data-bottom-accent="off" aria-label="Tutup pesan" onClick={() => setActionMessage(null)} className="text-muted-foreground hover:text-foreground">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
        <div className={embedded ? "lg:max-h-[calc(100vh-9.5rem)] lg:overflow-y-auto" : ""}>
          <article className="p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <Avatar className="h-9 w-9 shrink-0">
                  {thread.author.avatar_url && <AvatarImage src={thread.author.avatar_url} alt={thread.author.display_name} />}
                  <AvatarFallback className="bg-primary/10 text-xs font-semibold text-primary">
                    {getInitials(thread.author.display_name)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium text-foreground">{thread.author.display_name}</span>
                    {thread.author.is_admin && (
                      <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">Admin</span>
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
                      {thread.hsk_level != null && !thread.session_snapshot ? ` · HSK ${thread.hsk_level}` : ""}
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
                  <span className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${feedbackMeta.className}`}>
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
                <SessionSnapshotCard snapshot={thread.session_snapshot} authorName={thread.author.display_name} />
              </div>
            )}

            <div className="mt-3.5 flex items-center gap-5">
              <button
                type="button"
                data-bottom-accent="off"
                disabled={likeBusy}
                onClick={() => void handleToggleLike()}
                aria-pressed={thread.liked_by_me}
                className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors ${
                  thread.liked_by_me ? "text-primary" : "text-muted-foreground hover:text-foreground"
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

          <div className="border-t border-border/60 px-4 py-3.5 sm:px-5">{composerNode}</div>
          {repliesStreamNode}
        </div>
      </div>

      {dialogsNode}
    </div>
  )
}
