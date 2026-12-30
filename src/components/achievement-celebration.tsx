"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   achievement-celebration.tsx -- Global popup trigger for newly unlocked titles & badges with Forum share */

import * as React from "react"
import { useRouter } from "next/navigation"
import { Award, Share2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import { playAchievementSound } from "@/lib/audio-fx"
import { saveForumShareDraft } from "@/lib/forum"
import { recordAchievementNotifications } from "@/lib/notifications"
import { fetchUserProfile } from "@/lib/user-profile"
import { PROGRESS_CHANGED_EVENT } from "@/lib/user-scores"
import {
  ACHIEVEMENT_CELEBRATION_EVENT,
  diffUnlockedAchievements,
  readAchievementBaseline,
  writeAchievementBaseline,
  type UnlockedAchievement,
} from "@/lib/achievement-unlock"

const WAIT_STREAK_INTERVAL_MS = 500
const WAIT_STREAK_MAX_MS = 20_000

export function AchievementCelebration() {
  const router = useRouter()
  const [queue, setQueue] = React.useState<UnlockedAchievement[]>([])
  const [activeIndex, setActiveIndex] = React.useState(0)
  const inFlightRef = React.useRef(false)
  const lastPlayedRef = React.useRef<string | null>(null)
  const waitTimerRef = React.useRef<number | null>(null)
  const debounceTimerRef = React.useRef<number | null>(null)

  const currentItem = queue[activeIndex] ?? null
  const hasNext = activeIndex < queue.length - 1

  const enqueueWhenStreakIdle = React.useCallback((items: UnlockedAchievement[]) => {
    if (items.length === 0) return

    const startedAt = Date.now()
    const attempt = () => {
      const streakOpen = Boolean(
        document.querySelector('[data-streak-celebration="open"]'),
      )
      if (streakOpen && Date.now() - startedAt < WAIT_STREAK_MAX_MS) {
        waitTimerRef.current = window.setTimeout(attempt, WAIT_STREAK_INTERVAL_MS)
        return
      }
      setQueue((prev) => {
        if (prev.length === 0) {
          setActiveIndex(0)
          return items
        }
        return [...prev, ...items]
      })
    }

    if (waitTimerRef.current !== null) {
      window.clearTimeout(waitTimerRef.current)
    }
    attempt()
  }, [])

  const checkAchievements = React.useCallback(async () => {
    if (inFlightRef.current) return
    inFlightRef.current = true
    try {
      const profile = await fetchUserProfile()
      if (!profile) return

      const prev = readAchievementBaseline(profile.userId)
      const unlocked = diffUnlockedAchievements(prev, {
        title: profile.title,
        level: profile.level,
        totalScore: profile.totalScore,
        badges: profile.badges,
      })

      writeAchievementBaseline(profile.userId, {
        title: profile.title,
        level: profile.level,
        badges: profile.badges,
      })

      if (unlocked.length > 0) {
        void recordAchievementNotifications(profile.userId, unlocked)
        enqueueWhenStreakIdle(unlocked)
      }
    } catch {
      // Ignore transient network errors during background achievement checks
    } finally {
      inFlightRef.current = false
    }
  }, [enqueueWhenStreakIdle])

  // Initial check (sets baseline for existing users without spamming popups)
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      void checkAchievements()
    }, 1200)
    return () => {
      window.clearTimeout(timer)
      if (waitTimerRef.current !== null) window.clearTimeout(waitTimerRef.current)
      if (debounceTimerRef.current !== null) window.clearTimeout(debounceTimerRef.current)
    }
  }, [checkAchievements])

  // Re-check after any completed session/progress update
  React.useEffect(() => {
    const handleProgressChanged = () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current)
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void checkAchievements()
      }, 900)
    }

    const handleManualEvent = (event: Event) => {
      const detail = (event as CustomEvent<UnlockedAchievement[]>).detail
      if (Array.isArray(detail) && detail.length > 0) {
        enqueueWhenStreakIdle(detail)
      }
    }

    window.addEventListener(PROGRESS_CHANGED_EVENT, handleProgressChanged)
    window.addEventListener(ACHIEVEMENT_CELEBRATION_EVENT, handleManualEvent)
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, handleProgressChanged)
      window.removeEventListener(ACHIEVEMENT_CELEBRATION_EVENT, handleManualEvent)
    }
  }, [checkAchievements, enqueueWhenStreakIdle])

  // Play success SFX once per revealed item
  React.useEffect(() => {
    if (!currentItem) {
      lastPlayedRef.current = null
      return
    }
    const id = `${currentItem.kind}:${currentItem.kind === "badge" ? currentItem.key : currentItem.name}`
    if (lastPlayedRef.current !== id) {
      lastPlayedRef.current = id
      playAchievementSound(currentItem.kind)
    }
  }, [currentItem])

  const handleCloseOrNext = () => {
    if (hasNext) {
      setActiveIndex((prev) => prev + 1)
    } else {
      setQueue([])
      setActiveIndex(0)
    }
  }

  const handleShareToForum = () => {
    if (!currentItem) return
    saveForumShareDraft({
      session_type: currentItem.kind === "title" ? "Gelar Baru" : "Badge Baru",
      title: currentItem.name,
      subtitle:
        currentItem.kind === "title"
          ? `Level ${currentItem.level} · ${currentItem.totalScore.toLocaleString("id-ID")} XP`
          : currentItem.description,
      accuracy: 100,
      achievement_kind: currentItem.kind,
      cover_url: currentItem.kind === "badge" ? currentItem.image : null,
    })
    setQueue([])
    setActiveIndex(0)
    router.push("/dashboard/forum?share=1")
  }

  return (
    <Dialog
      open={Boolean(currentItem)}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleCloseOrNext()
      }}
    >
      <DialogContent
        showCloseButton={false}
        overlayClassName="bg-black/60 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md"
        className="max-w-sm border-0 bg-transparent p-6 text-center text-white shadow-none ring-0"
      >
        {currentItem && (
          <div className="flex flex-col items-center gap-4">
            {queue.length > 1 && (
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-white/85">
                {activeIndex + 1} / {queue.length}
              </span>
            )}

            {currentItem.kind === "badge" ? (
              <>
                <div className="relative h-48 w-48 sm:h-52 sm:w-52">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={currentItem.image}
                    alt={currentItem.name}
                    className="h-full w-full object-contain drop-shadow-md"
                  />
                  <span
                    aria-hidden="true"
                    className="badge-coin-shine"
                    style={{
                      maskImage: `url("${currentItem.image}")`,
                      WebkitMaskImage: `url("${currentItem.image}")`,
                    }}
                  />
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-xs font-medium text-emerald-300">
                    Badge baru terbuka
                  </span>
                  <DialogTitle className="text-2xl font-semibold tracking-tight text-white drop-shadow-sm">
                    {currentItem.name}
                  </DialogTitle>
                  <DialogDescription className="max-w-xs text-sm leading-relaxed text-white/80">
                    {currentItem.description}
                  </DialogDescription>
                </div>
              </>
            ) : (
              <div className="flex flex-col items-center gap-3 py-2">
                <span className="text-xs font-medium text-emerald-300">
                  Gelar baru terbuka
                </span>
                <DialogTitle className="flex justify-center">
                  <Badge
                    variant="secondary"
                    className="h-auto gap-1.5 border border-amber-300/40 bg-amber-500/20 px-4 py-2 text-base font-semibold text-amber-200 backdrop-blur-sm sm:text-lg [&>svg]:size-4!"
                  >
                    <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {currentItem.name}
                  </Badge>
                </DialogTitle>
                <DialogDescription className="text-sm tabular-nums text-white/80">
                  Level {currentItem.level} · {currentItem.totalScore.toLocaleString("id-ID")} XP
                </DialogDescription>
              </div>
            )}

            <div className="flex w-full max-w-xs flex-col gap-2.5 pt-2">
              <Button
                type="button"
                onClick={handleShareToForum}
                className="w-full gap-1.5"
              >
                <Share2 className="h-4 w-4" />
                Bagikan ke Forum
              </Button>
              <Button
                type="button"
                variant="ghost"
                data-bottom-accent="off"
                onClick={handleCloseOrNext}
                className="w-full border border-white/25 bg-white/12 text-white backdrop-blur-sm hover:bg-white/20 hover:text-white"
              >
                {hasNext ? "Berikutnya" : "Tutup"}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
