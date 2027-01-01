"use client"

import * as React from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"

export function ThreadDialogs({
  editingThread,
  editThreadBody,
  editThreadBusy,
  editThreadError,
  editThreadRef,
  onEditThreadChange,
  onCloseEditThread,
  onSubmitEditThread,
  confirmDeleteThread,
  deletingThread,
  onSetConfirmDeleteThread,
  onDeleteThread,
  reportTarget,
  reportReason,
  reportBusy,
  reportError,
  onReportReasonChange,
  onCloseReport,
  onSubmitReport,
}: {
  editingThread: boolean
  editThreadBody: string
  editThreadBusy: boolean
  editThreadError: string | null
  editThreadRef: React.RefObject<HTMLTextAreaElement | null>
  onEditThreadChange: (value: string) => void
  onCloseEditThread: () => void
  onSubmitEditThread: (e: React.FormEvent) => void
  confirmDeleteThread: boolean
  deletingThread: boolean
  onSetConfirmDeleteThread: (open: boolean) => void
  onDeleteThread: () => void
  reportTarget: { type: "thread" | "reply"; id: string } | null
  reportReason: string
  reportBusy: boolean
  reportError: string | null
  onReportReasonChange: (value: string) => void
  onCloseReport: () => void
  onSubmitReport: (e: React.FormEvent) => void
}) {
  return (
    <>
      <Dialog
        open={editingThread}
        onOpenChange={(open) => {
          if (!open && !editThreadBusy) onCloseEditThread()
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-lg p-5 sm:max-w-lg sm:p-6">
          <DialogHeader>
            <DialogTitle>Edit post</DialogTitle>
            <DialogDescription>
              Perbarui tulisanmu lalu simpan perubahan.
            </DialogDescription>
          </DialogHeader>
          <form noValidate onSubmit={onSubmitEditThread} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-end">
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  {editThreadBody.length}/5000
                </span>
              </div>
              <Textarea
                ref={editThreadRef}
                value={editThreadBody}
                onChange={(e) => onEditThreadChange(e.target.value.slice(0, 5000))}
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
              <Button type="button" variant="outline" disabled={editThreadBusy} onClick={onCloseEditThread}>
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

      <Dialog open={confirmDeleteThread} onOpenChange={onSetConfirmDeleteThread}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm p-5 sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Hapus post ini?</DialogTitle>
            <DialogDescription>
              Post beserta semua balasannya akan dihapus permanen.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" disabled={deletingThread} onClick={() => onSetConfirmDeleteThread(false)}>
              Batal
            </Button>
            <Button type="button" variant="destructive" disabled={deletingThread} onClick={onDeleteThread}>
              {deletingThread ? "Menghapus..." : "Hapus"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(reportTarget)}
        onOpenChange={(open) => {
          if (!open && !reportBusy) onCloseReport()
        }}
      >
        <DialogContent className="w-[calc(100%-2rem)] max-w-md p-5 sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Laporkan konten</DialogTitle>
            <DialogDescription>
              Jelaskan secara singkat kenapa konten ini perlu ditinjau moderator.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={onSubmitReport} noValidate className="flex flex-col gap-3">
            <Textarea
              value={reportReason}
              onChange={(e) => onReportReasonChange(e.target.value.slice(0, 500))}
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
              <Button type="button" variant="outline" disabled={reportBusy} onClick={onCloseReport}>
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
}
