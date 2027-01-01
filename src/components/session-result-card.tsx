"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { motion } from "framer-motion"
import { Share2, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import { saveForumShareDraft } from "@/lib/forum"
import {
  playCategoryLandSfx,
  playCounterTickSfx,
  playPercentTickSfx,
  playResultCompleteSfx,
  playResultEnterSfx,
  type ResultSfxTone,
} from "@/lib/answer-sfx"

export type SessionResultStat = {
  label: string
  value: number
  tone: ResultSfxTone
}

export type SessionResultShareMeta = {
  sessionType: string
  title?: string
  subtitle?: string | null
  hskLevel?: number | null
}

export type SessionResultCardProps = {
  title: string
  subtitle?: React.ReactNode
  xpEarned?: number | null
  statusNote?: React.ReactNode
  accuracy: number
  accuracyColor?: string
  accuracyLabel?: string
  stats?: SessionResultStat[]
  extraBadge?: React.ReactNode
  tip?: React.ReactNode
  actions: React.ReactNode
  mode?: "overlay" | "page" | "inline"
  wrapperClassName?: string
  silent?: boolean
  hideShare?: boolean
  shareMeta?: SessionResultShareMeta
}

const CARD_BASE_CLASS =
  "relative my-auto w-full max-w-[420px] overflow-hidden rounded-2xl border border-border/60 bg-card/95 shadow-2xl"
const CARD_INNER_CLASS = "flex flex-col items-center gap-6 p-6 text-center sm:p-7"
const CARD_SPRING = { type: "spring" as const, stiffness: 360, damping: 28, mass: 0.8 }
const TICK_MIN_INTERVAL_MS = 48

const TONE_CLASSES: Record<ResultSfxTone, { text: string; dot: string }> = {
  positive: { text: "text-emerald-500", dot: "bg-emerald-500" },
  neutral: { text: "text-blue-500", dot: "bg-blue-500" },
  warn: { text: "text-amber-500", dot: "bg-amber-500" },
  negative: { text: "text-red-500", dot: "bg-red-500" },
}

function getGridColsClass(count: number) {
  if (count <= 2) return "grid-cols-2"
  if (count === 3) return "grid-cols-3"
  return "grid-cols-4"
}

export function SessionResultCard({
  title,
  subtitle,
  xpEarned,
  statusNote,
  accuracy,
  accuracyColor,
  accuracyLabel = "Akurasi",
  stats,
  extraBadge,
  tip,
  actions,
  mode = "overlay",
  wrapperClassName,
  silent = false,
  hideShare = false,
  shareMeta,
}: SessionResultCardProps) {
  const router = useRouter()
  const clampedAccuracy = Math.max(0, Math.min(100, Math.round(accuracy)))
  const resolvedColor =
    accuracyColor ??
    (clampedAccuracy >= 80 ? "#34d399" : clampedAccuracy >= 50 ? "#f59e0b" : "#f87171")
  const circumference = 2 * Math.PI * 52

  const statsList = stats ?? []
  const statsKey = statsList.map((s) => `${s.label}:${s.value}:${s.tone}`).join("|")
  const statsRef = React.useRef(statsList)
  React.useEffect(() => {
    statsRef.current = statsList
  }, [statsList])

  const [reducedMotion, setReducedMotion] = React.useState(false)
  const [animatedCounts, setAnimatedCounts] = React.useState<number[]>(() =>
    silent ? statsList.map((s) => s.value) : statsList.map(() => 0),
  )
  const [activeCatIdx, setActiveCatIdx] = React.useState<number | null>(null)
  const [landedCats, setLandedCats] = React.useState<boolean[]>(() => statsList.map(() => false))
  const [displayAccuracy, setDisplayAccuracy] = React.useState(silent ? clampedAccuracy : 0)
  const [ringDone, setRingDone] = React.useState(silent)

  React.useEffect(() => {
    if (typeof window === "undefined") return
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches)
  }, [])

  React.useEffect(() => {
    const items = statsRef.current
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches

    if (silent || prefersReduced) {
      setAnimatedCounts(items.map((s) => s.value))
      setActiveCatIdx(null)
      setLandedCats(items.map(() => false))
      setDisplayAccuracy(clampedAccuracy)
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
      setAnimatedCounts(items.map(() => 0))
      setActiveCatIdx(null)
      setLandedCats(items.map(() => false))
      setDisplayAccuracy(0)
      setRingDone(false)

      playResultEnterSfx()
      await wait(220)
      if (cancelled) return

      for (let i = 0; i < items.length; i += 1) {
        const { value: target, tone } = items[i]
        if (target <= 0) continue
        if (cancelled) return

        setActiveCatIdx(i)
        const durationMs = Math.min(360, Math.max(150, target * 28))
        await animateValue(target, durationMs, (val, elapsedSinceTick) => {
          setAnimatedCounts((prev) => {
            if (prev[i] === val) return prev
            const next = [...prev]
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
          const next = [...prev]
          next[i] = target
          return next
        })
        setLandedCats((prev) => {
          const next = [...prev]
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

      if (clampedAccuracy > 0) {
        await animateValue(clampedAccuracy, 540, (val, elapsedSinceTick) => {
          setDisplayAccuracy(val)
          if (val > 0 && elapsedSinceTick >= TICK_MIN_INTERVAL_MS) {
            playPercentTickSfx(val)
            return true
          }
          return false
        })
      }
      if (cancelled) return

      setDisplayAccuracy(clampedAccuracy)
      setRingDone(true)
      playResultCompleteSfx(clampedAccuracy)
    }

    void runSequence()

    return () => {
      cancelled = true
      if (activeRaf) cancelAnimationFrame(activeRaf)
      if (activeTimer) clearTimeout(activeTimer)
    }
  }, [statsKey, clampedAccuracy, silent])

  const ringOffset = circumference - (displayAccuracy / 100) * circumference

  const skipMotion = reducedMotion || silent
  const cardMotionProps = skipMotion
    ? { initial: false as const, animate: { opacity: 1, scale: 1, y: 0 } }
    : {
        initial: { opacity: 0, scale: 0.95, y: 14 },
        animate: { opacity: 1, scale: 1, y: 0 },
        transition: CARD_SPRING,
      }

  const backdropMotionProps = skipMotion
    ? { initial: false as const, animate: { opacity: 1 } }
    : {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        transition: { duration: 0.22 },
      }

  const hasMetaRow = Boolean(subtitle) || typeof xpEarned === "number"

  const cardNode = (
    <motion.div
      className={
        mode === "inline"
          ? `${CARD_BASE_CLASS} mx-auto${wrapperClassName ? ` ${wrapperClassName}` : ""}`
          : CARD_BASE_CLASS
      }
      {...cardMotionProps}
    >
      <div className={CARD_INNER_CLASS}>
        <div className="flex flex-col items-center">
          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          {hasMetaRow && (
            <div className="mt-1.5 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-xs sm:text-sm text-muted-foreground">
              {subtitle && <span>{subtitle}</span>}
              {typeof xpEarned === "number" && (
                <>
                  {subtitle && (
                    <span aria-hidden="true" className="text-border">
                      ·
                    </span>
                  )}
                  <motion.span
                    className="inline-flex items-center gap-1 font-medium text-amber-500 dark:text-amber-400 tabular-nums"
                    initial={false}
                    animate={{
                      opacity: ringDone ? 1 : 0.35,
                      scale: ringDone ? 1 : 0.92,
                    }}
                    transition={{ duration: skipMotion ? 0 : 0.25 }}
                  >
                    <Zap className="h-3.5 w-3.5" />
                    +{xpEarned} XP
                  </motion.span>
                </>
              )}
            </div>
          )}
          {statusNote}
        </div>

        <div className="relative flex items-center justify-center">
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
              stroke={resolvedColor}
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
              {accuracyLabel}
            </span>
          </div>
        </div>

        {statsList.length > 0 && (
          <div
            className={`w-full grid ${getGridColsClass(statsList.length)} divide-x divide-border/50 rounded-xl border border-border/50 bg-muted/25 overflow-hidden`}
          >
            {statsList.map(({ label, value: target, tone }, idx) => {
              const displayValue = animatedCounts[idx] ?? (silent ? target : 0)
              const isActive = activeCatIdx === idx
              const isLanded = landedCats[idx]
              const isDimmed = target === 0 || (!isActive && displayValue === 0)
              const toneStyles = TONE_CLASSES[tone]
              return (
                <div
                  key={label}
                  className={`flex flex-col items-center justify-center gap-1.5 py-3 px-1.5 transition-colors duration-150${isActive ? " bg-muted/50" : ""}${isDimmed ? " opacity-45" : ""}`}
                >
                  <motion.span
                    className={`text-lg font-semibold leading-none tabular-nums ${displayValue > 0 ? toneStyles.text : "text-muted-foreground"}`}
                    animate={isLanded && !skipMotion ? { scale: [1, 1.18, 1] } : { scale: 1 }}
                    transition={{ duration: 0.24 }}
                  >
                    {displayValue}
                  </motion.span>
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${toneStyles.dot}`} />
                    {label}
                  </span>
                </div>
              )
            })}
          </div>
        )}

        {extraBadge}

        {tip && (
          <p className="max-w-[34ch] text-xs leading-relaxed text-muted-foreground">{tip}</p>
        )}

        <div className="w-full">{actions}</div>

        {!hideShare && (mode !== "inline" || Boolean(shareMeta)) && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              saveForumShareDraft({
                session_type:
                  shareMeta?.sessionType ??
                  (accuracyLabel === "Akurasi" ? "Latihan" : accuracyLabel),
                title: shareMeta?.title?.trim() || title,
                subtitle:
                  shareMeta?.subtitle !== undefined
                    ? shareMeta.subtitle
                    : typeof subtitle === "string"
                      ? subtitle
                      : null,
                hsk_level: shareMeta?.hskLevel ?? null,
                accuracy: clampedAccuracy,
                xp_earned: xpEarned ?? null,
                stats: statsList,
              })
              router.push("/dashboard/forum?share=1")
            }}
            className="-mt-3 w-full gap-1.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <Share2 className="h-3.5 w-3.5" />
            Bagikan ke Forum
          </Button>
        )}
      </div>
    </motion.div>
  )

  if (mode === "inline") {
    return cardNode
  }

  const baseWrapperClass =
    mode === "overlay"
      ? "fixed inset-0 z-50 flex items-center justify-center bg-background/70 p-4 backdrop-blur-sm sm:p-6 overflow-y-auto"
      : "relative flex flex-col flex-1 items-center justify-center p-4 sm:p-6 bg-background overflow-y-auto overflow-x-hidden min-h-0"

  return (
    <motion.div
      className={wrapperClassName ? `${baseWrapperClass} ${wrapperClassName}` : baseWrapperClass}
      {...backdropMotionProps}
    >
      {cardNode}
    </motion.div>
  )
}
