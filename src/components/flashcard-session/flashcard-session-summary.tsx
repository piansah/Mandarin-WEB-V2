"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { SessionResultCard } from "@/components/session-result-card"
import { extractHskLevel } from "@/lib/forum"
import { getStudyTip } from "./utils"
import { useGuest } from "@/contexts/guest-context"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"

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
  overlay?: boolean
  deckTitle?: string
  deckLevel?: string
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

const CARD_CLASS =
  "relative my-auto w-full max-w-[420px] overflow-hidden rounded-2xl border border-border/60 bg-card/95 shadow-2xl"
const CARD_INNER_CLASS = "flex flex-col items-center gap-6 p-6 text-center sm:p-7"
const NON_OVERLAY_WRAPPER =
  "flashcard-result relative flex flex-col flex-1 items-center justify-center p-4 sm:p-6 bg-background overflow-y-auto overflow-x-hidden min-h-0"
const CARD_SPRING = { type: "spring" as const, stiffness: 360, damping: 28, mass: 0.8 }

export function FlashcardSessionSummary({
  isEmpty,
  emptyEmoji = "📭",
  emptyTitle = "Belum Ada Kartu",
  mudah,
  ingat,
  sulit,
  lupa,
  xpEarned,
  resultRingValue: _resultRingValue,
  onRetry,
  studyOnly = false,
  studiedCount = 0,
  overlay = false,
  deckTitle,
  deckLevel,
  reviewBatch,
}: Props) {
  const router = useRouter()
  const { isGuest } = useGuest()
  const [pendingAction, setPendingAction] = React.useState<"finish" | "continue" | null>(null)
  const [reducedMotion, setReducedMotion] = React.useState(false)

  React.useEffect(() => {
    if (typeof window === "undefined") return
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  }, [])

  const totalRated = mudah + ingat + sulit + lupa
  const finalAccuracy = totalRated > 0 ? Math.round(((mudah + ingat) / totalRated) * 100) : 0
  const ringColor = finalAccuracy >= 80 ? "#34d399" : finalAccuracy >= 50 ? "#f59e0b" : "#f87171"
  const wrapperClassName = overlay
    ? "flashcard-result fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm sm:p-6 overflow-y-auto"
    : NON_OVERLAY_WRAPPER

  // Guest mode: show login prompt instead of result
  if (isGuest && !isEmpty && !studyOnly && !reviewBatch) {
    return <GuestLoginPrompt onBack={() => router.back()} />
  }

  const cardMotionProps = reducedMotion
    ? { initial: false as const, animate: { opacity: 1, scale: 1, y: 0 } }
    : {
        initial: { opacity: 0, scale: 0.95, y: 14 },
        animate: { opacity: 1, scale: 1, y: 0 },
        transition: CARD_SPRING,
      }

  const backdropMotionProps = reducedMotion
    ? { initial: false as const, animate: { opacity: 1 } }
    : {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        transition: { duration: 0.22 },
      }

  if (isEmpty) {
    return (
      <motion.div className={NON_OVERLAY_WRAPPER} {...backdropMotionProps}>
        <motion.div className={CARD_CLASS} {...cardMotionProps}>
          <div className={CARD_INNER_CLASS}>
            <div className="flashcard-result-emoji flex h-12 w-12 items-center justify-center rounded-xl bg-muted/40 text-2xl">
              {emptyEmoji}
            </div>
            <h2 className="flashcard-result-title text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
              {emptyTitle}
            </h2>
            <Button variant="outline" className="h-11 w-full rounded-xl" onClick={() => router.back()}>
              Kembali
            </Button>
          </div>
        </motion.div>
      </motion.div>
    )
  }

  if (studyOnly) {
    return (
      <motion.div className={wrapperClassName} {...backdropMotionProps}>
        <motion.div className={CARD_CLASS} {...cardMotionProps}>
          <div className={CARD_INNER_CLASS}>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-500">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
                Latihan selesai
              </h2>
              <p className="mt-1.5 text-xs sm:text-sm text-muted-foreground">
                {studiedCount} kosakata dipelajari · tanpa penilaian
              </p>
            </div>
            <div className="grid w-full grid-cols-2 gap-2.5">
              <Button variant="outline" className="h-11 rounded-xl" onClick={() => router.back()}>
                Kembali
              </Button>
              <Button className="h-11 rounded-xl" onClick={onRetry}>
                Ulangi
              </Button>
            </div>
          </div>
        </motion.div>
      </motion.div>
    )
  }

  const title = reviewBatch
    ? `Sesi ${reviewBatch.sessionNumber} dari ${reviewBatch.totalSessions} selesai`
    : "Sesi Selesai"
  const ratedLabel = reviewBatch ? `${totalRated} kosakata dinilai` : `${totalRated} kata dinilai`

  let actions: React.ReactNode
  let batchStatusNote: React.ReactNode = null

  if (reviewBatch) {
    const { remainingCount, onContinue, onRetrySave, onAwaitSave, saveStatus } = reviewBatch
    const isError = saveStatus === "error"
    const hasMore = remainingCount > 0

    const handleFinishAction = async () => {
      if (pendingAction) return
      if (saveStatus === "saved" || !onAwaitSave) {
        router.replace("/dashboard")
        return
      }
      setPendingAction("finish")
      try {
        const ok = await onAwaitSave()
        if (ok) router.replace("/dashboard")
      } finally {
        setPendingAction(null)
      }
    }

    const handleContinueAction = async () => {
      if (pendingAction) return
      if (saveStatus === "saved" || !onAwaitSave) {
        onContinue()
        return
      }
      setPendingAction("continue")
      try {
        const ok = await onAwaitSave()
        if (ok) onContinue()
      } finally {
        setPendingAction(null)
      }
    }

    batchStatusNote = (
      <p className={isError ? "mt-1 text-xs text-destructive" : "mt-1 text-xs text-muted-foreground"}>
        {isError
          ? "Penilaian belum tersimpan. Coba simpan ulang."
          : hasMore
            ? `${remainingCount} kosakata masih menunggu review.`
            : "Sesi review selesai."}
      </p>
    )

    actions = isError ? (
      <div className="grid w-full gap-2.5 sm:grid-cols-2">
        <Button
          variant="outline"
          className="h-11 rounded-xl text-sm font-semibold"
          onClick={() => router.replace("/dashboard")}
        >
          Kembali ke Beranda
        </Button>
        <Button className="h-11 rounded-xl text-sm font-semibold" onClick={onRetrySave}>
          Coba simpan lagi
        </Button>
      </div>
    ) : hasMore ? (
      <div className="grid w-full gap-2.5 sm:grid-cols-2">
        <Button
          variant="outline"
          className="h-11 rounded-xl text-sm font-semibold"
          disabled={pendingAction !== null}
          onClick={() => void handleFinishAction()}
        >
          {pendingAction === "finish" ? "Menyimpan…" : "Selesai dulu"}
        </Button>
        <Button
          className="h-11 rounded-xl text-sm font-semibold"
          disabled={pendingAction !== null}
          onClick={() => void handleContinueAction()}
        >
          {pendingAction === "continue" ? "Menyimpan…" : "Lanjutkan sesi berikutnya"}
        </Button>
      </div>
    ) : (
      <Button
        className="h-11 w-full rounded-xl text-sm font-semibold"
        disabled={pendingAction !== null}
        onClick={() => void handleFinishAction()}
      >
        {pendingAction === "finish" ? "Menyimpan…" : "Selesai"}
      </Button>
    )
  } else {
    actions = (
      <div className="grid w-full grid-cols-2 gap-2.5">
        <Button variant="outline" className="h-11 rounded-xl" onClick={() => router.back()}>
          Kembali
        </Button>
        <Button className="h-11 rounded-xl" onClick={onRetry}>
          Ulangi
        </Button>
      </div>
    )
  }

  return (
    <SessionResultCard
      mode={overlay ? "overlay" : "page"}
      wrapperClassName="flashcard-result"
      title={title}
      subtitle={ratedLabel}
      xpEarned={xpEarned}
      statusNote={batchStatusNote}
      accuracy={finalAccuracy}
      accuracyColor={ringColor}
      shareMeta={{
        sessionType: reviewBatch ? "Review Flashcard" : "Flashcard",
        title: reviewBatch
          ? `Sesi ${reviewBatch.sessionNumber} dari ${reviewBatch.totalSessions}`
          : deckTitle || "Flashcard",
        subtitle: ratedLabel,
        hskLevel: extractHskLevel(deckLevel),
      }}
      stats={[
        { label: "Mudah", value: mudah, tone: "positive" },
        { label: "Ingat", value: ingat, tone: "neutral" },
        { label: "Sulit", value: sulit, tone: "warn" },
        { label: "Lupa", value: lupa, tone: "negative" },
      ]}
      tip={getStudyTip(finalAccuracy, lupa)}
      actions={actions}
    />
  )
}
