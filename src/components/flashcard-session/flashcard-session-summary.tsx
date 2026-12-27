import * as React from "react"
import { useRouter } from "next/navigation"
import { Zap, Brain, Lightbulb, HelpCircle, RotateCcw, LogIn } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ResultWatermark } from "@/components/result-watermark"
import { getStudyTip } from "./utils"
import { useGuest } from "@/contexts/guest-context"

type Props = {
  isEmpty: boolean
  emptyEmoji?: string
  emptyTitle?: string
  mudah: number
  ingat: number
  sulit: number
  lupa: number
  xpEarned?: number | null
  resultRingValue: number
  onRetry: () => void
  studyOnly?: boolean
  studiedCount?: number
  reviewBatch?: {
    sessionNumber: number
    totalSessions: number
    remainingCount: number
    onContinue: () => void
    onRetrySave: () => void
    onAwaitSave?: () => Promise<boolean>
    saveStatus: "idle" | "saving" | "saved" | "error"
  }
}

export function FlashcardSessionSummary({
  isEmpty,
  emptyEmoji = "📭",
  emptyTitle = "Belum Ada Kartu",
  mudah,
  ingat,
  sulit,
  lupa,
  xpEarned,
  resultRingValue,
  onRetry,
  studyOnly = false,
  studiedCount = 0,
  reviewBatch
}: Props) {
  const router = useRouter()
  const { isGuest } = useGuest()
  const [pendingAction, setPendingAction] = React.useState<"finish" | "continue" | null>(null)
  const totalRated = mudah + ingat + sulit + lupa
  const finalAccuracy = totalRated > 0 ? Math.round(((mudah + ingat) / totalRated) * 100) : 0
  const ringColor = finalAccuracy >= 80 ? "#34d399" : finalAccuracy >= 50 ? "#f59e0b" : "#f87171"
  const circumference = 2 * Math.PI * 54
  const ringOffset = circumference - (resultRingValue / 100) * circumference

  // Guest mode: show login prompt instead of result
  if (isGuest && !isEmpty && !studyOnly && !reviewBatch) {
    return (
      <div className="flashcard-result relative flex flex-col flex-1 items-center justify-center gap-6 p-8 bg-background overflow-hidden min-h-0">
        <div className="text-6xl">🎉</div>
        <div className="relative z-10 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground">Latihan selesai!</h2>
          <p className="mt-3 text-sm text-muted-foreground">Ingin simpan progres belajarmu?</p>
        </div>
        <div className="relative z-10 flex w-full max-w-xs gap-3 result-action-pair">
          <Button variant="outline" className="flex-1 h-11" onClick={() => router.back()}>Kembali</Button>
          <Button className="h-11 flex-1" onClick={() => router.push("/login")}>
            <LogIn className="h-4 w-4 mr-2" />
            Masuk
          </Button>
        </div>
      </div>
    )
  }

  if (isEmpty) {
    return (
      <div className="flashcard-result relative flex flex-col flex-1 items-center justify-center gap-7 p-8 bg-background overflow-hidden min-h-0">
        <div className="flashcard-result-emoji text-6xl">{emptyEmoji}</div>
        <h2 className="flashcard-result-title text-3xl font-bold text-center">{emptyTitle}</h2>
        <Button variant="outline" className="rounded-2xl px-8" onClick={() => router.back()}>Kembali</Button>
      </div>
    )
  }

  if (studyOnly) {
    return (
      <div className="flashcard-result relative flex flex-col flex-1 items-center justify-center gap-7 p-8 bg-background overflow-hidden min-h-0">
        <div className="flashcard-result-emoji text-6xl">✅</div>
        <div className="relative z-10 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground">Latihan selesai!</h2>
          <p className="mt-2 text-sm text-muted-foreground">{studiedCount} kosakata dipelajari · tanpa penilaian</p>
        </div>
        <div className="relative z-10 flex w-full max-w-xs gap-3 result-action-pair">
          <Button variant="outline" className="flex-1 h-11" onClick={() => router.back()}>Kembali</Button>
          <Button className="h-11 flex-1" onClick={onRetry}>Ulangi</Button>
        </div>
      </div>
    )
  }

  if (reviewBatch) {
    const { sessionNumber, totalSessions, remainingCount, onContinue, onRetrySave, onAwaitSave, saveStatus } = reviewBatch
    const isError = saveStatus === "error"
    const hasMore = remainingCount > 0

    async function handleFinishAction() {
      if (pendingAction) return
      if (saveStatus === "saved" || !onAwaitSave) {
        router.replace("/dashboard")
        return
      }
      setPendingAction("finish")
      const ok = await onAwaitSave()
      setPendingAction(null)
      if (ok) router.replace("/dashboard")
    }

    async function handleContinueAction() {
      if (pendingAction) return
      if (saveStatus === "saved" || !onAwaitSave) {
        onContinue()
        return
      }
      setPendingAction("continue")
      const ok = await onAwaitSave()
      setPendingAction(null)
      if (ok) onContinue()
    }

    return (
      <div className="flashcard-result relative flex flex-col flex-1 items-center justify-center gap-5 sm:gap-7 p-4 sm:p-8 bg-background overflow-y-auto overflow-x-hidden min-h-0">
        <ResultWatermark className="flashcard-result-watermark" />

        <div className="flashcard-result-title flex flex-col items-center gap-1 relative z-10 text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-foreground">Sesi {sessionNumber} dari {totalSessions} selesai</h2>
          <p className="text-sm text-muted-foreground">{totalRated} kosakata dinilai</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {isError
              ? "Penilaian belum tersimpan. Coba simpan ulang."
              : hasMore
                ? `${remainingCount} kosakata masih menunggu review.`
                : "Sesi review selesai."}
          </p>
        </div>

        <div className="flashcard-result-ring relative z-10 flex items-center justify-center">
          <svg width="152" height="152" viewBox="0 0 120 120" className="-rotate-90">
            <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeWidth="10" className="text-muted/60" />
            <circle
              cx="60" cy="60" r="54" fill="none"
              stroke={ringColor}
              strokeWidth="10"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={ringOffset}
              style={{ transition: "stroke 400ms ease" }}
            />
          </svg>
          <div className="absolute flex flex-col items-center">
            <span className="text-4xl font-bold text-foreground tabular-nums">{resultRingValue}%</span>
            <span className="text-[11px] uppercase tracking-wide text-muted-foreground">Akurasi</span>
          </div>
        </div>

        <div className="flashcard-result-stats grid grid-cols-2 gap-2.5 w-full max-w-[270px] relative z-10">
          <div className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25">
            <span className="flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/15 text-emerald-500"><Brain className="h-3.5 w-3.5" /></span>
            <span className="flex flex-1 items-center justify-center gap-1.5">
              <span className="text-sm font-semibold text-emerald-500 tabular-nums">{mudah}</span>
              <span className="text-xs text-muted-foreground">Mudah</span>
            </span>
          </div>
          <div className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/25">
            <span className="flex items-center justify-center h-6 w-6 rounded-full bg-blue-500/15 text-blue-500"><Lightbulb className="h-3.5 w-3.5" /></span>
            <span className="flex flex-1 items-center justify-center gap-1.5">
              <span className="text-sm font-semibold text-blue-500 tabular-nums">{ingat}</span>
              <span className="text-xs text-muted-foreground">Ingat</span>
            </span>
          </div>
          <div className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25">
            <span className="flex items-center justify-center h-6 w-6 rounded-full bg-amber-500/15 text-amber-500"><HelpCircle className="h-3.5 w-3.5" /></span>
            <span className="flex flex-1 items-center justify-center gap-1.5">
              <span className="text-sm font-semibold text-amber-500 tabular-nums">{sulit}</span>
              <span className="text-xs text-muted-foreground">Sulit</span>
            </span>
          </div>
          <div className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-red-500/10 border border-red-500/25">
            <span className="flex items-center justify-center h-6 w-6 rounded-full bg-red-500/15 text-red-500"><RotateCcw className="h-3.5 w-3.5" /></span>
            <span className="flex flex-1 items-center justify-center gap-1.5">
              <span className="text-sm font-semibold text-red-500 tabular-nums">{lupa}</span>
              <span className="text-xs text-muted-foreground">Lupa</span>
            </span>
          </div>
        </div>

        {typeof xpEarned === "number" && (
          <div className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-4 py-1.5 text-sm font-semibold text-yellow-400">
            <Zap className="h-4 w-4" />
            <span>+{xpEarned} XP</span>
          </div>
        )}

        <div className="flashcard-result-actions relative z-10 w-full max-w-sm">
          <div className="mb-4 px-4 py-3 rounded-xl bg-muted/40 border border-border/40 text-xs text-muted-foreground text-center leading-relaxed">
            💡 {getStudyTip(finalAccuracy, lupa)}
          </div>
          <div className="flex w-full flex-col gap-3 sm:flex-row sm:justify-center">
          {isError ? (
            <Button className="h-14 w-full sm:w-auto sm:min-w-[180px] rounded-2xl text-base font-semibold" onClick={onRetrySave}>Coba simpan lagi</Button>
          ) : hasMore ? (
            <>
              <Button variant="outline" className="h-14 flex-1 rounded-2xl text-base font-semibold" disabled={pendingAction !== null} onClick={() => void handleFinishAction()}>
                {pendingAction === "finish" ? "Menyimpan…" : "Selesai dulu"}
              </Button>
              <Button className="h-14 flex-1 rounded-2xl text-base font-semibold" disabled={pendingAction !== null} onClick={() => void handleContinueAction()}>
                {pendingAction === "continue" ? "Menyimpan…" : "Lanjutkan sesi berikutnya"}
              </Button>
            </>
          ) : (
            <Button className="h-14 w-full sm:w-auto sm:min-w-[180px] rounded-full text-base font-semibold" disabled={pendingAction !== null} onClick={() => void handleFinishAction()}>
              {pendingAction === "finish" ? "Menyimpan…" : "Selesai"}
            </Button>
          )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="flashcard-result relative flex flex-col flex-1 items-center justify-center gap-7 p-8 bg-background overflow-hidden min-h-0">
      <ResultWatermark className="flashcard-result-watermark" />

      <div className="flashcard-result-title flex flex-col items-center gap-1 relative z-10">
        <h2 className="text-2xl sm:text-3xl font-bold text-foreground">Sesi Selesai!</h2>
        <p className="text-sm text-muted-foreground">{totalRated} kata dinilai</p>
      </div>

      <div className="flashcard-result-ring relative z-10 flex items-center justify-center">
        <svg width="152" height="152" viewBox="0 0 120 120" className="-rotate-90">
          <circle cx="60" cy="60" r="54" fill="none" stroke="currentColor" strokeWidth="10" className="text-muted/60" />
          <circle
            cx="60" cy="60" r="54" fill="none"
            stroke={ringColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={ringOffset}
            style={{ transition: "stroke 400ms ease" }}
          />
        </svg>
        <div className="absolute flex flex-col items-center">
          <span className="text-4xl font-bold text-foreground tabular-nums">{resultRingValue}%</span>
          <span className="text-[11px] uppercase tracking-wide text-muted-foreground">Akurasi</span>
        </div>
      </div>

      <div className="flashcard-result-stats grid grid-cols-2 gap-2.5 w-full max-w-[270px] relative z-10">
        <div className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/25">
          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-emerald-500/15 text-emerald-500"><Brain className="h-3.5 w-3.5" /></span>
          <span className="text-sm font-semibold text-emerald-500 tabular-nums">{mudah}</span>
          <span className="text-xs text-muted-foreground">Mudah</span>
        </div>
        <div className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/25">
          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-blue-500/15 text-blue-500"><Lightbulb className="h-3.5 w-3.5" /></span>
          <span className="text-sm font-semibold text-blue-500 tabular-nums">{ingat}</span>
          <span className="text-xs text-muted-foreground">Ingat</span>
        </div>
        <div className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/25">
          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-amber-500/15 text-amber-500"><HelpCircle className="h-3.5 w-3.5" /></span>
          <span className="text-sm font-semibold text-amber-500 tabular-nums">{sulit}</span>
          <span className="text-xs text-muted-foreground">Sulit</span>
        </div>
        <div className="flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-red-500/10 border border-red-500/25">
          <span className="flex items-center justify-center h-6 w-6 rounded-full bg-red-500/15 text-red-500"><RotateCcw className="h-3.5 w-3.5" /></span>
          <span className="text-sm font-semibold text-red-500 tabular-nums">{lupa}</span>
          <span className="text-xs text-muted-foreground">Lupa</span>
        </div>
      </div>

      {typeof xpEarned === "number" && (
        <div className="relative z-10 inline-flex items-center gap-1.5 rounded-full border border-yellow-400/30 bg-yellow-400/10 px-4 py-1.5 text-sm font-semibold text-yellow-400">
          <Zap className="h-4 w-4" />
          <span>+{xpEarned} XP</span>
        </div>
      )}

      <div className="flashcard-result-actions relative z-10 w-full max-w-xs">
        <div className="mb-4 px-4 py-3 rounded-xl bg-muted/40 border border-border/40 text-xs text-muted-foreground text-center leading-relaxed">
          💡 {getStudyTip(finalAccuracy, lupa)}
        </div>
        <div className="flex gap-3 result-action-pair">
          <Button variant="outline" className="flex-1 h-11" onClick={() => router.back()}>Kembali</Button>
          <Button className="h-11 flex-1" onClick={onRetry}>Ulangi</Button>
        </div>
      </div>
    </div>
  )
}
