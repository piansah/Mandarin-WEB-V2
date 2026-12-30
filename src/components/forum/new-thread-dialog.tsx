"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   new-thread-dialog.tsx -- Composer modal for writing a forum post or sharing a session result */

import * as React from "react"
import { Loader2 } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SessionSnapshotCard } from "@/components/forum/session-snapshot-card"
import {
  createForumThread,
  FORUM_CATEGORIES,
  type ForumCategory,
  type ForumSessionSnapshot,
} from "@/lib/forum"

const MANUAL_CATEGORIES = FORUM_CATEGORIES.filter((c) => c.value !== "hasil")

export function NewThreadDialog({
  open,
  onOpenChange,
  initialCategory = "diskusi",
  initialSnapshot = null,
  onCreated,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  initialCategory?: ForumCategory
  initialSnapshot?: ForumSessionSnapshot | null
  onCreated: (threadId: string) => void
}) {
  const isShareMode = Boolean(initialSnapshot)
  const isTitleShare = Boolean(isShareMode && initialSnapshot?.achievement_kind === "title")
  const isBadgeShare = Boolean(isShareMode && initialSnapshot?.achievement_kind === "badge")
  const isStoryShare = Boolean(isShareMode && initialSnapshot?.story_slug)
  const [category, setCategory] = React.useState<ForumCategory>(
    initialSnapshot
      ? "hasil"
      : initialCategory === "hasil"
        ? "diskusi"
        : initialCategory,
  )
  const [hskLevel, setHskLevel] = React.useState<string>("none")
  const [body, setBody] = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const textareaRef = React.useRef<HTMLTextAreaElement>(null)

  React.useEffect(() => {
    if (!open) return
    setError(null)
    if (initialSnapshot) {
      setCategory("hasil")
      setHskLevel(initialSnapshot.hsk_level ? String(initialSnapshot.hsk_level) : "none")
    } else {
      setCategory(initialCategory === "hasil" ? "diskusi" : initialCategory)
    }
  }, [open, initialCategory, initialSnapshot])

  const effectiveCategory: ForumCategory = isShareMode ? "hasil" : category
  const activeCategoryMeta =
    FORUM_CATEGORIES.find((c) => c.value === effectiveCategory) ?? FORUM_CATEGORIES[0]
  const showHskSelector =
    !isShareMode && (category === "diskusi" || category === "tips")

  const handleResetAndClose = (nextOpen: boolean) => {
    if (!nextOpen && !submitting) {
      setBody("")
      setHskLevel("none")
      setError(null)
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    if (body.trim().length < 5) {
      setError(
        isShareMode
          ? "Tulis catatan singkat terlebih dahulu (minimal 5 karakter)."
          : "Isi tulisan minimal 5 karakter.",
      )
      textareaRef.current?.focus()
      return
    }
    setError(null)
    setSubmitting(true)
    try {
      const parsedHsk = isShareMode
        ? (initialSnapshot?.hsk_level ?? null)
        : showHskSelector && hskLevel !== "none"
          ? Number(hskLevel)
          : null
      const threadId = await createForumThread({
        category: effectiveCategory,
        body,
        hskLevel: parsedHsk,
        sessionSnapshot: isShareMode ? initialSnapshot : null,
      })
      setBody("")
      setHskLevel("none")
      onOpenChange(false)
      onCreated(threadId)
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isShareMode
            ? "Gagal membagikan hasil latihan. Coba lagi."
            : "Gagal mengirim post. Coba lagi.",
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleResetAndClose}>
      <DialogContent className="max-h-[90vh] overflow-y-auto p-5 sm:max-w-xl sm:p-6">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            {isTitleShare
              ? "Bagikan gelar baru"
              : isBadgeShare
                ? "Bagikan badge baru"
                : isStoryShare
                  ? "Bagikan cerita selesai"
                  : isShareMode
                    ? "Bagikan hasil latihan"
                    : "Tulis di Forum"}
          </DialogTitle>
          <DialogDescription>
            {isShareMode
              ? "Tambahkan catatan singkat atau ceritakan pengalamanmu dari sesi ini."
              : "Pilih kategori yang sesuai agar mudah ditemukan teman belajar lain."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          {/* Locked session result preview (share mode only) */}
          {isShareMode && initialSnapshot && (
            <SessionSnapshotCard snapshot={initialSnapshot} />
          )}

          {/* Category pills (manual mode only) */}
          {!isShareMode && (
            <div className="flex flex-col gap-2">
              <Label className="text-xs font-medium text-muted-foreground">Kategori</Label>
              <div className="flex flex-wrap gap-2">
                {MANUAL_CATEGORIES.map((item) => {
                  const active = category === item.value
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => setCategory(item.value)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border/60 bg-background text-muted-foreground hover:border-border hover:text-foreground"
                      }`}
                    >
                      {item.label}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Optional HSK level */}
          {showHskSelector && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="forum-hsk" className="text-xs font-medium text-muted-foreground">
                Level HSK (opsional)
              </Label>
              <Select value={hskLevel} onValueChange={setHskLevel}>
                <SelectTrigger id="forum-hsk" className="h-9 w-full rounded-lg sm:w-52">
                  <SelectValue placeholder="Umum / Semua level" />
                </SelectTrigger>
                <SelectContent className="z-[60]">
                  <SelectItem value="none">Umum / Semua level</SelectItem>
                  {[1, 2, 3, 4, 5, 6].map((lvl) => (
                    <SelectItem key={lvl} value={String(lvl)}>
                      HSK {lvl}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Body */}
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="forum-body" className="text-xs font-medium text-muted-foreground">
                {isShareMode ? "Catatan" : "Tulis sesuatu"}
              </Label>
              <span className="text-[11px] tabular-nums text-muted-foreground">
                {body.length}/5000
              </span>
            </div>
            <Textarea
              ref={textareaRef}
              id="forum-body"
              value={body}
              onChange={(e) => {
                setBody(e.target.value.slice(0, 5000))
                if (error) setError(null)
              }}
              placeholder={
                isTitleShare
                  ? "Ceritakan perjalanan belajarmu sampai meraih gelar ini..."
                  : isBadgeShare
                    ? "Ceritakan pencapaianmu meraih badge ini..."
                    : isStoryShare
                      ? "Tulis kesanmu setelah membaca cerita ini atau kosakata baru yang kamu temukan..."
                      : activeCategoryMeta.placeholderBody
              }
              rows={5}
              maxLength={5000}
              aria-invalid={Boolean(error)}
              className="resize-y"
            />
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive"
              >
                {error}
              </p>
            )}
          </div>

          <DialogFooter className="gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={submitting}
              onClick={() => handleResetAndClose(false)}
            >
              Batal
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? (
                <>
                  <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  {isShareMode ? "Membagikan..." : "Mengirim..."}
                </>
              ) : isShareMode ? (
                "Bagikan ke Forum"
              ) : (
                "Kirim"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
