"use client"

import * as React from "react"
import { CheckCircle2, Flag, Loader2, MoreHorizontal, Pencil, Trash2, X } from "lucide-react"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { formatForumRelativeTime, isForumEdited, type ForumReply } from "@/lib/forum"
import { getInitials, hasInlineReplyText } from "@/lib/forum-thread-helpers"

export function ThreadReplyRow({
  reply,
  isChild,
  showConnector,
  mentionName,
  isSolved,
  isReplyAuthor,
  canMarkSolved,
  canReportReply,
  canDeleteReply,
  canReplyHere,
  deletingReplyId,
  editingReplyId,
  editReplyBody,
  editReplyBusy,
  editReplyError,
  editReplyRef,
  activeReplyId,
  inlineBody,
  inlineError,
  sendingInline,
  inlineInputRef,
  onMarkSolved,
  onReport,
  onOpenEdit,
  onDelete,
  onEditBodyChange,
  onSaveEdit,
  onCancelEdit,
  onOpenInlineReply,
  onInlineBodyChange,
  onSubmitInlineReply,
  onCancelInlineReply,
}: {
  reply: ForumReply
  isChild: boolean
  showConnector: boolean
  mentionName?: string | null
  isSolved: boolean
  isReplyAuthor: boolean
  canMarkSolved: boolean
  canReportReply: boolean
  canDeleteReply: boolean
  canReplyHere: boolean
  deletingReplyId: string | null
  editingReplyId: string | null
  editReplyBody: string
  editReplyBusy: boolean
  editReplyError: string | null
  editReplyRef: React.RefObject<HTMLTextAreaElement | null>
  activeReplyId: string | null
  inlineBody: string
  inlineError: string | null
  sendingInline: boolean
  inlineInputRef: React.RefObject<HTMLTextAreaElement | null>
  onMarkSolved: (replyId: string) => void
  onReport: (replyId: string) => void
  onOpenEdit: (reply: ForumReply) => void
  onDelete: (replyId: string) => void
  onEditBodyChange: (value: string) => void
  onSaveEdit: (replyId: string) => void
  onCancelEdit: () => void
  onOpenInlineReply: (replyId: string, authorName: string) => void
  onInlineBodyChange: (value: string) => void
  onSubmitInlineReply: (replyId: string, authorName: string) => void
  onCancelInlineReply: () => void
}) {
  const hasReplyMenu = canMarkSolved || canReportReply || canDeleteReply

  return (
    <div
      className={`flex gap-3 px-4 sm:px-5 ${isChild ? "pb-4" : "py-4"} ${
        isSolved ? "bg-primary/5" : ""
      }`}
    >
      <div className="flex w-9 shrink-0 flex-col items-center">
        <Avatar className={isChild ? "h-7 w-7" : "h-9 w-9"}>
          {reply.author.avatar_url && (
            <AvatarImage src={reply.author.avatar_url} alt={reply.author.display_name} />
          )}
          <AvatarFallback
            className={`bg-primary/10 font-semibold text-primary ${
              isChild ? "text-[10px]" : "text-xs"
            }`}
          >
            {getInitials(reply.author.display_name)}
          </AvatarFallback>
        </Avatar>
        {showConnector && (
          <div aria-hidden="true" className="mt-2 w-[2px] flex-1 rounded-full bg-border/70" />
        )}
      </div>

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
                  <DropdownMenuItem onClick={() => onMarkSolved(reply.id)}>
                    <CheckCircle2 className="mr-2 h-3.5 w-3.5" />
                    {isSolved ? "Batal jawaban terbaik" : "Jawaban terbaik"}
                  </DropdownMenuItem>
                )}
                {canReportReply && (
                  <DropdownMenuItem onClick={() => onReport(reply.id)}>
                    <Flag className="mr-2 h-3.5 w-3.5" />
                    Laporkan
                  </DropdownMenuItem>
                )}
                {(isReplyAuthor || canDeleteReply) && (canMarkSolved || canReportReply) && (
                  <DropdownMenuSeparator />
                )}
                {isReplyAuthor && (
                  <DropdownMenuItem onClick={() => onOpenEdit(reply)}>
                    <Pencil className="mr-2 h-3.5 w-3.5" />
                    Edit
                  </DropdownMenuItem>
                )}
                {canDeleteReply && (
                  <DropdownMenuItem
                    variant="destructive"
                    disabled={deletingReplyId === reply.id}
                    onClick={() => onDelete(reply.id)}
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
              onSaveEdit(reply.id)
            }}
            className="mt-1.5 flex flex-col gap-1.5"
          >
            <Textarea
              ref={editReplyRef}
              value={editReplyBody}
              onChange={(e) => onEditBodyChange(e.target.value.slice(0, 3000))}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault()
                  onSaveEdit(reply.id)
                } else if (e.key === "Escape") {
                  onCancelEdit()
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
              <Button type="submit" size="sm" disabled={editReplyBusy} className="h-7 rounded-full px-3.5 text-xs">
                {editReplyBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Simpan"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={editReplyBusy}
                onClick={onCancelEdit}
                className="h-7 rounded-full px-3 text-xs text-muted-foreground"
              >
                Batal
              </Button>
            </div>
          </form>
        ) : (
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground/95">
            {(() => {
              if (!mentionName) return reply.body
              const trimmed = reply.body.trimStart()
              const mentionPrefix = `@${mentionName}`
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
            onClick={() => onOpenInlineReply(reply.id, reply.author.display_name)}
            className="mt-2 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {activeReplyId === reply.id ? "Batal" : "Balas"}
          </button>
        )}

        {canReplyHere && activeReplyId === reply.id && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              onSubmitInlineReply(reply.id, reply.author.display_name)
            }}
            className="mt-2.5 flex flex-col gap-1.5"
          >
            <div className="flex items-end gap-2">
              <Textarea
                ref={inlineInputRef}
                value={inlineBody}
                onChange={(e) => onInlineBodyChange(e.target.value.slice(0, 3000))}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                    e.preventDefault()
                    onSubmitInlineReply(reply.id, reply.author.display_name)
                  } else if (e.key === "Escape") {
                    onCancelInlineReply()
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
                {sendingInline ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : "Kirim"}
              </Button>
              <button
                type="button"
                data-bottom-accent="off"
                aria-label="Batalkan balasan"
                onClick={onCancelInlineReply}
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
