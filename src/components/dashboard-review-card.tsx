"use client"

import * as React from "react"
import { ArrowRight, Volume2 } from "lucide-react"
import { cancelTTS, speakMandarin } from "@/lib/tts"

export const DEFAULT_PREVIEW_WORDS = ["学", "习", "中"]

export function resolveReviewPreviewWords(words: string[]): string[] {
  const unique = Array.from(
    new Set(
      words
        .map((word) => word.trim())
        .filter((word) => word.length > 0),
    ),
  )
  return unique.length > 0 ? unique : DEFAULT_PREVIEW_WORDS
}

export function getReviewCardFontClass(hanzi: string): string {
  if (hanzi.length <= 2) return "text-3xl sm:text-4xl"
  if (hanzi.length === 3) return "text-2xl sm:text-3xl"
  return "text-xl sm:text-2xl"
}

export type DashboardReviewCardProps = {
  dueCount: number
  words: string[]
  onStartReview: () => void
}

export function DashboardReviewCard({
  dueCount,
  words,
  onStartReview,
}: DashboardReviewCardProps) {
  const previewWords = React.useMemo(() => resolveReviewPreviewWords(words), [words])
  const wordsKey = previewWords.join("|")

  const [activeIdx, setActiveIdx] = React.useState(0)
  const [dragX, setDragX] = React.useState(0)
  const [isDragging, setIsDragging] = React.useState(false)
  const [exitDir, setExitDir] = React.useState<-1 | 0 | 1>(0)
  const [speaking, setSpeaking] = React.useState(false)

  const mountedRef = React.useRef(true)
  const dragRef = React.useRef({ active: false, startX: 0, startY: 0, pointerId: -1, latestX: 0 })
  const exitTimerRef = React.useRef<number | null>(null)

  React.useEffect(() => {
    setActiveIdx(0)
    setDragX(0)
    setIsDragging(false)
    setExitDir(0)
  }, [wordsKey])

  React.useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current)
      cancelTTS()
    }
  }, [])

  const speakWord = React.useCallback((word: string) => {
    cancelTTS()
    setSpeaking(true)
    void speakMandarin(word).finally(() => {
      if (mountedRef.current) setSpeaking(false)
    })
  }, [])

  const advanceCard = React.useCallback(
    (dir: -1 | 1) => {
      if (exitDir !== 0) return
      const nextIdx = (activeIdx + 1) % previewWords.length
      const nextWord = previewWords[nextIdx]
      setExitDir(dir)
      setDragX(0)
      setIsDragging(false)
      speakWord(nextWord)
      if (exitTimerRef.current !== null) window.clearTimeout(exitTimerRef.current)
      exitTimerRef.current = window.setTimeout(() => {
        exitTimerRef.current = null
        if (!mountedRef.current) return
        setActiveIdx(nextIdx)
        setExitDir(0)
      }, 190)
    },
    [activeIdx, exitDir, previewWords, speakWord],
  )

  const currentWord = previewWords[activeIdx % previewWords.length]
  const offsets = [2, 1, 0].filter((offset) => offset < previewWords.length)

  return (
    <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 p-5 text-white shadow-sm dark:from-emerald-600/95 dark:to-teal-800 dark:ring-1 dark:ring-emerald-400/20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 blur-2xl"
      />
      <div className="relative z-10 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="flex min-w-0 flex-col items-start">
          <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-white/80">
            Flashcard
          </span>
          <div className="mt-1 text-5xl font-bold leading-none tracking-tight tabular-nums text-white">
            {dueCount}
          </div>
          <p className="mt-1.5 text-sm font-medium leading-snug text-white/90">
            kartu siap
            <br />
            diulang hari ini
          </p>
          <button
            type="button"
            data-bottom-accent="off"
            onClick={onStartReview}
            className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-bold text-emerald-700 shadow-sm transition-transform hover:scale-[1.02] hover:bg-emerald-50 active:scale-[0.98]"
          >
            <span>Mulai ulang</span>
            <ArrowRight className="size-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="relative h-[148px] w-[118px] shrink-0 select-none sm:h-[158px] sm:w-[130px]">
          {offsets.map((offset) => {
            const word = previewWords[(activeIdx + offset) % previewWords.length]
            if (offset > 0) {
              const isShiftingForward = exitDir !== 0
              const transform =
                offset === 2
                  ? isShiftingForward
                    ? "translate3d(9px, 3px, 0) rotate(3.5deg) scale(0.96)"
                    : "translate3d(18px, 6px, 0) rotate(7deg) scale(0.92)"
                  : isShiftingForward
                    ? "translate3d(0px, 0px, 0) rotate(-2deg) scale(1)"
                    : "translate3d(9px, 3px, 0) rotate(3.5deg) scale(0.96)"
              return (
                <div
                  key={`back-${offset}`}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-2xl bg-white/90 p-3 text-slate-900 shadow-md ring-1 ring-black/5 transition-transform duration-200 ease-out"
                  style={{ transform, zIndex: 3 - offset }}
                >
                  <span
                    lang="zh-Hans"
                    className={`font-hanzi text-center font-normal leading-tight tracking-tight text-slate-900/70 ${getReviewCardFontClass(word)}`}
                  >
                    {word}
                  </span>
                </div>
              )
            }

            const frontTransform =
              exitDir !== 0
                ? `translate3d(${exitDir * 140}px, -8px, 0) rotate(${exitDir * 18}deg)`
                : isDragging
                  ? `translate3d(${dragX}px, 0, 0) rotate(${-2 + dragX * 0.08}deg)`
                  : "translate3d(0, 0, 0) rotate(-2deg)"
            const frontTransition =
              exitDir !== 0
                ? "transform 190ms ease-in, opacity 190ms ease-in"
                : isDragging
                  ? "none"
                  : "transform 240ms cubic-bezier(0.22, 1, 0.36, 1)"

            return (
              <div
                key="front"
                className="drc-float absolute inset-0"
                style={{
                  zIndex: 10,
                  animationPlayState: isDragging || exitDir !== 0 ? "paused" : "running",
                }}
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={`Kartu kosakata ${currentWord}. Ketuk untuk dengar suara atau geser ke kata berikutnya`}
                  className="relative flex h-full w-full cursor-grab touch-pan-y items-center justify-center rounded-2xl bg-white p-3 text-slate-900 shadow-[0_14px_30px_-10px_rgba(0,0,0,0.28)] ring-1 ring-black/5 outline-none focus-visible:ring-2 focus-visible:ring-white/90 active:cursor-grabbing"
                  style={{
                    transform: frontTransform,
                    opacity: exitDir !== 0 ? 0 : 1,
                    transition: frontTransition,
                  }}
                  onPointerDown={(e) => {
                    if (e.pointerType === "mouse" && e.button !== 0) return
                    if (exitDir !== 0) return
                    dragRef.current = {
                      active: true,
                      startX: e.clientX,
                      startY: e.clientY,
                      pointerId: e.pointerId,
                      latestX: 0,
                    }
                    e.currentTarget.setPointerCapture?.(e.pointerId)
                  }}
                  onPointerMove={(e) => {
                    if (!dragRef.current.active) return
                    const dx = e.clientX - dragRef.current.startX
                    dragRef.current.latestX = dx
                    setIsDragging(true)
                    setDragX(dx)
                  }}
                  onPointerUp={() => {
                    if (!dragRef.current.active) return
                    const dx = dragRef.current.latestX
                    dragRef.current.active = false
                    setIsDragging(false)
                    if (Math.abs(dx) > 42) {
                      advanceCard(dx > 0 ? 1 : -1)
                    } else if (Math.abs(dx) < 8) {
                      setDragX(0)
                      speakWord(currentWord)
                    } else {
                      setDragX(0)
                    }
                  }}
                  onPointerCancel={() => {
                    if (!dragRef.current.active) return
                    dragRef.current.active = false
                    setIsDragging(false)
                    setDragX(0)
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      speakWord(currentWord)
                    } else if (e.key === "ArrowLeft") {
                      e.preventDefault()
                      advanceCard(-1)
                    } else if (e.key === "ArrowRight") {
                      e.preventDefault()
                      advanceCard(1)
                    }
                  }}
                >
                  <span
                    lang="zh-Hans"
                    className={`font-hanzi text-center font-normal leading-tight tracking-tight text-slate-900 ${getReviewCardFontClass(currentWord)}`}
                  >
                    {currentWord}
                  </span>
                  <Volume2
                    className={`pointer-events-none absolute bottom-2.5 right-2.5 size-3.5 transition-colors ${
                      speaking ? "text-emerald-600" : "text-slate-400"
                    }`}
                    aria-hidden="true"
                  />
                </div>
              </div>
            )
          })}
        </div>
      </div>

      <style>{`@keyframes drc-float { 0%, 100% { transform: translateY(0px) rotate(0deg); } 50% { transform: translateY(-4px) rotate(1deg); } } .drc-float { animation: drc-float 4.2s ease-in-out infinite; } @media (prefers-reduced-motion: reduce) { .drc-float { animation: none; } }`}</style>
    </div>
  )
}
