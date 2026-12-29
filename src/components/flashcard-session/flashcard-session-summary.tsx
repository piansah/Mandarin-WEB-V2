"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { CheckCircle2, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  playCategoryLandSfx,
  playCounterTickSfx,
  playPercentTickSfx,
  playResultCompleteSfx,
  playResultEnterSfx,
  type ResultSfxTone,
} from "@/lib/answer-sfx"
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
const TICK_MIN_INTERVAL_MS = 48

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
  reviewBatch
}: Props) {
  const router = useRouter()
  const { isGuest } = useGuest()
  const [pendingAction, setPendingAction] = React.useState<"finish" | "continue" | null>(null)
  const [reducedMotion, setReducedMotion] = React.useState(false)
  const [animatedCounts, setAnimatedCounts] = React.useState<[number, number, number, number]>([0, 0, 0, 0])
  const [activeCatIdx, setActiveCatIdx] = React.useState<number | null>(null)
  const [landedCats, setLandedCats] = React.useState<[boolean, boolean, boolean, boolean]>([false, false, false, false])
  const [displayAccuracy, setDisplayAccuracy] = React.useState(0)
  const [ringDone, setRingDone] = React.useState(false)

  const totalRated = mudah + ingat + sulit + lupa
  const finalAccuracy = totalRated > 0 ? Math.round(((mudah + ingat) / totalRated) * 100) : 0
  const ringColor = finalAccuracy >= 80 ? "#34d399" : finalAccuracy >= 50 ? "#f59e0b" : "#f87171"
  const circumference = 2 * Math.PI * 52
  const ringOffset = circumference - (displayAccuracy / 100) * circumference
  const wrapperClassName = overlay
    ? "flashcard-result fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm sm:p-6 overflow-y-auto"
    : NON_OVERLAY_WRAPPER
  const isGuestPrompt = isGuest && !isEmpty && !studyOnly && !reviewBatch

  React.useEffect(() => {
    if (typeof window === "undefined") return
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  }, [])

  React.useEffect(() => {
    if (isGuestPrompt || isEmpty || studyOnly) return

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    if (prefersReduced || totalRated === 0) {
      setAnimatedCounts([mudah, ingat, sulit, lupa])
      setActiveCatIdx(null)
      setLandedCats([false, false, false, false])
      setDisplayAccuracy(finalAccuracy)
      setRingDone(true)
      return
    }

    let cancelled = false
    let activeRaf = 0
    let activeTimer: ReturnType<typeof setTimeout> | null = null

    const wait = (ms: number) =>
      new Promise<void>((resolve) => {
        if (cancelled) {
          resolve()
          return
        }
        activeTimer = setTimeout(() => {
          activeTimer = null
          resolve()
        }, ms)
      })

    const animateValue = (
      target: number,
      durationMs: number,
      onStep: (value: number, elapsedSinceTick: number) => boolean,
    ) =>
      new Promise<void>((resolve) => {
        if (cancelled || target <= 0 || durationMs <= 0) {
          resolve()
          return
        }
        const start = performance.now()
        let lastValue = -1
        let lastTickAt = 0

        const frame = (now: number) => {
          if (cancelled) {
            resolve()
            return
          }
          const t = Math.min(1, (now - start) / durationMs)
          const eased = 1 - Math.pow(1 - t, 3)
          const value = Math.round(eased * target)
          if (value !== lastValue) {
            lastValue = value
            if (onStep(value, now - lastTickAt)) lastTickAt = now
          }
          if (t < 1) {
            activeRaf = requestAnimationFrame(frame)
          } else {
            activeRaf = 0
            resolve()
          }
        }
        activeRaf = requestAnimationFrame(frame)
      })

    const runSequence = async () => {
      setAnimatedCounts([0, 0, 0, 0])
      setActiveCatIdx(null)
      setLandedCats([false, false, false, false])
      setDisplayAccuracy(0)
      setRingDone(false)

      playResultEnterSfx()
      await wait(220)
      if (cancelled) return

      const categories: Array<{ target: number; tone: ResultSfxTone }> = [
        { target: mudah, tone: "positive" },
        { target: ingat, tone: "neutral" },
        { target: sulit, tone: "warn" },
        { target: lupa, tone: "negative" },
      ]

      for (let i = 0; i < categories.length; i += 1) {
        const { target, tone } = categories[i]
        if (target <= 0) continue
        if (cancelled) return

        setActiveCatIdx(i)
        const durationMs = Math.min(360, Math.max(150, target * 28))
        await animateValue(target, durationMs, (val, elapsedSinceTick) => {
          setAnimatedCounts((prev) => {
            if (prev[i] === val) return prev
            const next = [...prev] as [number, number, number, number]
            next[i] = val
            return next
          })
          if (val > 0 && elapsedSinceTick >= TICK_MIN_INTERVAL_MS) {
            playCounterTickSfx(val / target, tone)
            return true
          }
          return false
        })
        if (cancelled) return

        setAnimatedCounts((prev) => {
          const next = [...prev] as [number, number, number, number]
          next[i] = target
          return next
        })
        setLandedCats((prev) => {
          const next = [...prev] as [boolean, boolean, boolean, boolean]
          next[i] = true
          return next
        })
        playCategoryLandSfx(tone)
        await wait(85)
      }
      if (cancelled) return

      setActiveCatIdx(null)
      await wait(70)
      if (cancelled) return

      if (finalAccuracy > 0) {
        await animateValue(finalAccuracy, 540, (val, elapsedSinceTick) => {
          setDisplayAccuracy(val)
          if (val > 0 && elapsedSinceTick >= TICK_MIN_INTERVAL_MS) {
            playPercentTickSfx(val)
            return true
          }
          return false
        })
      }
      if (cancelled) return

      setDisplayAccuracy(finalAccuracy)
      setRingDone(true)
      playResultCompleteSfx(finalAccuracy)
    }

    void runSequence()

    return () => {
      cancelled = true
      if (activeRaf) cancelAnimationFrame(activeRaf)
      if (activeTimer) clearTimeout(activeTimer)
    }
  }, [isGuestPrompt, isEmpty, studyOnly, mudah, ingat, sulit, lupa, totalRated, finalAccuracy])

  // Guest mode: show login prompt instead of result
  if (isGuestPrompt) {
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

  const ratings = [
    { label: "Mudah", target: mudah, toneClass: "text-emerald-500", dotClass: "bg-emerald-500" },
    { label: "Ingat", target: ingat, toneClass: "text-blue-500", dotClass: "bg-blue-500" },
    { label: "Sulit", target: sulit, toneClass: "text-amber-500", dotClass: "bg-amber-500" },
    { label: "Lupa", target: lupa, toneClass: "text-red-500", dotClass: "bg-red-500" },
  ]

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
      const ok = await onAwaitSave()
      setPendingAction(null)
      if (ok) router.replace("/dashboard")
    }

    const handleContinueAction = async () => {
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
      <Button className="h-11 w-full rounded-xl text-sm font-semibold" onClick={onRetrySave}>
        Coba simpan lagi
      </Button>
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
    <motion.div className={wrapperClassName} {...backdropMotionProps}>
      <motion.div className={CARD_CLASS} {...cardMotionProps}>
        <div className={CARD_INNER_CLASS}>
          <div className="flashcard-result-title flex flex-col items-center">
            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
              {title}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:text-sm text-muted-foreground">
              <span>{ratedLabel}</span>
              {typeof xpEarned === "number" && (
                <>
                  <span aria-hidden="true" className="text-border">·</span>
                  <motion.span
                    className="inline-flex items-center gap-1 font-medium text-amber-500 dark:text-amber-400 tabular-nums"
                    initial={false}
                    animate={{
                      opacity: ringDone ? 1 : 0.35,
                      scale: ringDone ? 1 : 0.92,
                    }}
                    transition={{ duration: reducedMotion ? 0 : 0.25 }}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    +{xpEarned} XP
                  </motion.span>
                </>
              )}
            </div>
            {batchStatusNote}
          </div>

          <div className="flashcard-result-ring relative flex items-center justify-center">
            <svg width="144" height="144" viewBox="0 0 120 120" className="-rotate-90">
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke="currentColor"
                strokeWidth="8"
                className="text-muted/40"
              />
              <circle
                cx="60"
                cy="60"
                r="52"
                fill="none"
                stroke={ringColor}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <div className="absolute flex flex-col items-center">
              <span className="text-4xl font-bold tracking-tight text-foreground tabular-nums">
                {displayAccuracy}%
              </span>
              <span className="mt-0.5 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                Akurasi
              </span>
            </div>
          </div>

          <div className="flashcard-result-stats w-full grid grid-cols-4 divide-x divide-border/50 rounded-xl border border-border/50 bg-muted/25 overflow-hidden">
            {ratings.map(({ label, target, toneClass, dotClass }, idx) => {
              const value = animatedCounts[idx]
              const isActive = activeCatIdx === idx
              const isLanded = landedCats[idx]
              const isDimmed = target === 0 || (!isActive && value === 0)
              return (
                <div
                  key={label}
                  className={`flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 transition-colors duration-150${isActive ? " bg-muted/50" : ""}${isDimmed ? " opacity-45" : ""}`}
                >
                  <motion.span
                    className={`text-lg font-semibold leading-none tabular-nums ${value > 0 ? toneClass : "text-muted-foreground"}`}
                    animate={isLanded && !reducedMotion ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                    transition={{ duration: 0.24 }}
                  >
                    {value}
                  </motion.span>
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />
                    {label}
                  </span>
                </div>
              )
            })}
          </div>

          <p className="max-w-[32ch] text-xs leading-relaxed text-muted-foreground">
            {getStudyTip(finalAccuracy, lupa)}
          </p>

          <div className="flashcard-result-actions w-full">
            {actions}
          </div>
        </div>
      </motion.div>
    </motion.div>
  )
}
