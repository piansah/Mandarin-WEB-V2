import { toast } from "sonner";
import * as React from "react"
import { useSupabase } from "@/hooks/use-supabase"
import { SwipeFlashcard, FlashcardPrefs, SessionHeaderStats } from "./types"
import { shuffleArray, loadPrefs, savePrefs, normalizeChinese, getSimilarity } from "./utils"
import { prefetchStoredTts, prefetchTts, speakMandarin } from "@/lib/tts"
import { SrsState, getCardSrsState, countSaved, todayStr, isCardDue, recordSrsReview, recordSrsReviewBatch, countSwipeMastered, computeSessionAccuracy, computeSessionStats } from "@/lib/srs"
import { notifySrsStatsChanged } from "@/lib/srs-stats-cache"
import { deleteUserScore } from "@/lib/user-scores"

type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  // eslint-disable-next-line
  onresult: ((event: any) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

export const COMPLETION_SAVE_TIMEOUT_MS = 12_000

export function withSaveTimeout<T>(promise: Promise<T>, timeoutMs = COMPLETION_SAVE_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Penyimpanan melebihi batas waktu.")), timeoutMs)
    promise.then(
      (value) => { clearTimeout(timer); resolve(value) },
      (error) => { clearTimeout(timer); reject(error) },
    )
  })
}

export function useFlashcardSession({
  cards,
  userId,
  deckCardIds,
  wordDetailPath: _wordDetailPath,
  onComplete,
  disableSwipeProp = false,
  studyOnly = false,
  deckId,
  sessionId,
  storageKey
}: {
  cards: SwipeFlashcard[]
  userId?: string | null
  deckCardIds?: string[]
  wordDetailPath?: (card: SwipeFlashcard) => string | null
  // eslint-disable-next-line
  onComplete?: (stats: any, reviews: any[]) => void | Promise<void>
  disableSwipeProp?: boolean
  studyOnly?: boolean
  deckId?: number
  sessionId?: string | null
  storageKey?: string
}) {
  const supa = useSupabase()

  const [prefs, setPrefs] = React.useState<FlashcardPrefs>({ autoPlayTts: true, cardOrder: "sequential", swipeEnabled: true })
  const [showSettings, setShowSettings] = React.useState(false)
  const [showResetModal, setShowResetModal] = React.useState(false)
  const [resetting, setResetting] = React.useState(false)
  const [resetSuccess, setResetSuccess] = React.useState(false)
  const [orderedCards, setOrderedCards] = React.useState<SwipeFlashcard[]>([])
  const restoredOrderIdsRef = React.useRef<string[] | null>(null)
  const prevCardOrderRef = React.useRef(prefs.cardOrder)

  React.useEffect(() => {
    setPrefs(loadPrefs())
  }, [])

  React.useEffect(() => {
    if (cards.length === 0) {
      setOrderedCards([])
      prevCardOrderRef.current = prefs.cardOrder
      return
    }
    const orderChanged = prevCardOrderRef.current !== prefs.cardOrder
    prevCardOrderRef.current = prefs.cardOrder
    const byId = new Map(cards.map(item => [String(item.id), item]))

    // Keep current order when cards are enriched in place (e.g. background examples).
    setOrderedCards(prev => {
      if (
        !orderChanged &&
        prev.length === cards.length &&
        prev.every(item => byId.has(String(item.id)))
      ) {
        return prev.map(item => byId.get(String(item.id)) ?? item)
      }
      const restoredIds = restoredOrderIdsRef.current
      if (restoredIds?.length) {
        const restored = restoredIds.map(id => byId.get(id)).filter((item): item is SwipeFlashcard => Boolean(item))
        const restoredSet = new Set(restored.map(item => String(item.id)))
        return [...restored, ...cards.filter(item => !restoredSet.has(String(item.id)))]
      }
      return prefs.cardOrder === "shuffle" ? shuffleArray(cards) : [...cards]
    })
  }, [cards, prefs.cardOrder])

  const disableSwipe = disableSwipeProp || !prefs.swipeEnabled

  const sessionStorageKey = storageKey
    ? `flashcard_session_${userId}_${storageKey}`
    : `flashcard_session_${userId}_${deckCardIds?.join('_')}`

  const deckIds = React.useMemo(() => {
    const rawIds = deckCardIds && deckCardIds.length > 0 ? deckCardIds.map(String) : cards.map(c => String(c.id))
    return Array.from(new Set(rawIds))
  }, [deckCardIds, cards])

  const deckIdsRef = React.useRef(deckIds)
  deckIdsRef.current = deckIds

  const [idx, setIdx] = React.useState(0)
  const [flip, setFlip] = React.useState<0 | 1 | 2>(0)
  const [done, setDone] = React.useState(false)

  const [dueToday, setDueToday] = React.useState(0)
  const [sessionReviews, setSessionReviews] = React.useState<{ cardId: string; quality: 0 | 3 | 4 | 5; state: SrsState }[]>([])
  const [completionSaveStatus, setCompletionSaveStatus] = React.useState<"idle" | "saving" | "saved" | "error">("idle")
  const [completionRetryToken, setCompletionRetryToken] = React.useState(0)
  const completionSavePromiseRef = React.useRef<Promise<boolean> | null>(null)
  const saveErrorShownRef = React.useRef(false)
  const streakSavedRef = React.useRef(false)
  const [latestRatings, setLatestRatings] = React.useState<Map<string, 0 | 3 | 4 | 5>>(new Map())
  const [lapsedCardIds, setLapsedCardIds] = React.useState<Set<string>>(new Set())
  const failedCardIdsRef = React.useRef<Set<string>>(new Set())
  const recordedCardIdsRef = React.useRef<Set<string>>(new Set())
  const canSaveSrs = !!userId && !!deckId
  const restoredKeyRef = React.useRef<string | null>(null)
  const restoreDoneRef = React.useRef(false)
  const restoringSessionRef = React.useRef(false)

  const [fullDeckIds, setFullDeckIds] = React.useState<string[]>([])
  const fullDeckIdsRef = React.useRef(fullDeckIds)
  React.useEffect(() => { fullDeckIdsRef.current = fullDeckIds }, [fullDeckIds])
  const [dbSavedIds, setDbSavedIds] = React.useState<Set<string>>(new Set())

  React.useEffect(() => {
    if (!sessionStorageKey || typeof window === "undefined") return
    if (restoredKeyRef.current === sessionStorageKey) return
    if (cards.length === 0) return

    restoredKeyRef.current = sessionStorageKey
    restoreDoneRef.current = true

    try {
      const saved = localStorage.getItem(sessionStorageKey)
      if (saved) {
        const parsed = JSON.parse(saved)
        const hoursDiff = (Date.now() - (parsed.timestamp || Date.now())) / (1000 * 60 * 60)
        const maxResumeHours = storageKey?.startsWith("review-") ? 24 * 7 : 24
        if (hoursDiff < maxResumeHours) {
          restoringSessionRef.current = true
          const loadedReviews = parsed.sessionReviews ?? []
          const restoredReviews = new Map<string, typeof loadedReviews[number]>()
          for (const review of loadedReviews) {
            if (review?.state != null && typeof review.cardId === "string") restoredReviews.set(review.cardId, review)
          }
          const validReviews = [...restoredReviews.values()]
          setSessionReviews(validReviews)
          recordedCardIdsRef.current = new Set(validReviews.map(review => review.cardId))

          const loadedRatings = parsed.latestRatings ?? []
          const validRatings = new Map<string, 0 | 3 | 4 | 5>()
          for (const [cardId, rating] of loadedRatings) {
            if (typeof cardId === 'string' && [0, 3, 4, 5].includes(rating)) {
              validRatings.set(cardId, rating as 0 | 3 | 4 | 5)
            }
          }
          setLatestRatings(validRatings)
          failedCardIdsRef.current.clear()

          const loadedLapsedIds = parsed.lapsedCardIds ?? []
          const validLapsedIds = new Set<string>()
          for (const id of loadedLapsedIds) {
            if (typeof id === 'string') {
              validLapsedIds.add(id)
            }
          }
          setLapsedCardIds(validLapsedIds)

          const loadedRepeatQueueIds = parsed.repeatQueueIds ?? []
          const loadedOrderedIds = parsed.orderedCardIds
          if (Array.isArray(loadedOrderedIds)) {
            restoredOrderIdsRef.current = loadedOrderedIds.filter((id: unknown): id is string => typeof id === "string")
            const cardsById = new Map(cards.map(c => [String(c.id), c] as [string, SwipeFlashcard]))
            const ordered = restoredOrderIdsRef.current.map(id => cardsById.get(id)).filter((item): item is SwipeFlashcard => Boolean(item))
            const orderedIds = new Set(ordered.map(c => String(c.id)))
            setOrderedCards([...ordered, ...cards.filter(c => !orderedIds.has(String(c.id)))])
          }
          const validRepeatQueue: SwipeFlashcard[] = []
          const cardsById = new Map(cards.map(c => [String(c.id), c] as [string, SwipeFlashcard]))
          for (const id of loadedRepeatQueueIds) {
            const card = cardsById.get(id)
            if (card) {
              validRepeatQueue.push(card)
            }
          }
          setRepeatQueue(validRepeatQueue)

          const savedIdx = parsed.savedIdx ?? 0
          const totalCards = cards.length + validRepeatQueue.length
          const clampedIdx = totalCards > 0 ? Math.min(Math.max(0, savedIdx), totalCards - 1) : 0
          setIdx(clampedIdx)
        } else {
          localStorage.removeItem(sessionStorageKey)
        }
      }
    } catch {}
  }, [sessionStorageKey, cards])

  React.useEffect(() => {
    if (restoringSessionRef.current && orderedCards.length > 0) {
      restoringSessionRef.current = false
    }
  }, [orderedCards])

  const [repeatQueue, setRepeatQueue] = React.useState<SwipeFlashcard[]>([])

  React.useEffect(() => {
    if (repeatQueue.length === 0 && idx >= orderedCards.length && orderedCards.length > 0) {
      setIdx(Math.max(0, orderedCards.length - 1))
    }
  }, [repeatQueue.length, idx, orderedCards.length])
  const [dragX, setDragX] = React.useState(0)
  const [dragY, setDragY] = React.useState(0)
  const [isDragging, setIsDragging] = React.useState(false)
  
  const startX = React.useRef(0)
  const startY = React.useRef(0)
  const cardRef = React.useRef<HTMLDivElement | null>(null)
  
  const [isRecording, setIsRecording] = React.useState(false)
  const [feedback, setFeedback] = React.useState<{ type: "ok" | "warn" | "err" | "interim"; msg: string; hanzi?: string } | null>(null)
  const recogRef = React.useRef<SpeechRecognitionLike | null>(null)
  const [flyOut, setFlyOut] = React.useState<{ x: number; y: number } | null>(null)
  const scoreSavedRef = React.useRef(false)
  const skipPersistRef = React.useRef(false)
  const [selectedRating, setSelectedRating] = React.useState<0 | 3 | 4 | 5 | null>(null)
  const [resultRingValue, setResultRingValue] = React.useState(0)
  const prefersReducedMotionRef = React.useRef(false)

  React.useEffect(() => {
    prefersReducedMotionRef.current = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches
  }, [])

  const totalOriginal = orderedCards.length
  const currentTotal = totalOriginal + repeatQueue.length
  const card = idx < totalOriginal ? orderedCards[idx] : repeatQueue[idx - totalOriginal]
  const progress = currentTotal > 0 ? (idx / currentTotal) * 100 : 0

  React.useEffect(() => {
    if (flip === 1 && !isRecording && card?.hanzi && prefs.autoPlayTts) {
      speakMandarin(card.hanzi)
    }
  }, [flip, idx, isRecording, card?.hanzi, prefs.autoPlayTts])

  // Warm Storage audio for the current and next cards immediately so flip/tap plays without waiting.
  React.useEffect(() => {
    if (done) return
    if (card?.hanzi) prefetchStoredTts(card.hanzi)
    if (card?.exampleSentence) prefetchStoredTts(card.exampleSentence)
    const nextIndex = idx + 1
    const nextCard = nextIndex < totalOriginal
      ? orderedCards[nextIndex]
      : repeatQueue[nextIndex - totalOriginal]
    if (nextCard?.hanzi) prefetchStoredTts(nextCard.hanzi)
    if (nextCard?.exampleSentence) prefetchStoredTts(nextCard.exampleSentence)
  }, [done, idx, totalOriginal, orderedCards, repeatQueue, card?.hanzi, card?.exampleSentence])

  React.useEffect(() => {
    if (done) return
    const nextIndex = idx + 1
    const nextCard = nextIndex < totalOriginal
      ? orderedCards[nextIndex]
      : repeatQueue[nextIndex - totalOriginal]
    if (!nextCard?.hanzi) return
    const timer = setTimeout(() => prefetchTts(nextCard.hanzi), 1200)
    return () => clearTimeout(timer)
  }, [done, idx, totalOriginal, orderedCards, repeatQueue])

  React.useEffect(() => {
    if (!done || cards.length === 0 || scoreSavedRef.current) return
    scoreSavedRef.current = true
    const key = sessionStorageKey
    setCompletionSaveStatus("saving")
    const savePromise = (async () => {
      try {
        await withSaveTimeout((async () => {
          const failedReviews = sessionReviews.filter(r => failedCardIdsRef.current.has(r.cardId))
          if (failedReviews.length > 0 && canSaveSrs) {
            await recordSrsReviewBatch(supa, userId, failedReviews, sessionId)
          }

          const sessionStats = computeSessionStats(latestRatings, lapsedCardIds)
          await onComplete?.({ mudah: sessionStats.mudah, lupa: sessionStats.lupa, sulit: sessionStats.sulit, ingat: sessionStats.ingat }, sessionReviews)
        })())
        if (typeof window !== "undefined") localStorage.removeItem(key)
        setCompletionSaveStatus("saved")
        return true
      } catch (error) {
        scoreSavedRef.current = false
        completionSavePromiseRef.current = null
        console.error("Gagal menyimpan hasil sesi flashcard:", error)
        setCompletionSaveStatus("error")
        toast.error("Hasil sesi belum tersimpan. Coba simpan lagi.")
        return false
      }
    })()
    completionSavePromiseRef.current = savePromise
  }, [done, cards.length, latestRatings, lapsedCardIds, onComplete, sessionReviews, userId, deckCardIds, supa, sessionId, canSaveSrs, completionRetryToken, sessionStorageKey])

  const ensureCompletionSaved = React.useCallback(async () => {
    if (completionSavePromiseRef.current) {
      try {
        return await completionSavePromiseRef.current
      } catch {
        return false
      }
    }
    return completionSaveStatus !== "error"
  }, [completionSaveStatus])

  React.useEffect(() => {
    if (!done || cards.length === 0) {
      setResultRingValue(0)
      return
    }
    const target = computeSessionAccuracy(latestRatings, lapsedCardIds)

    if (prefersReducedMotionRef.current || target === 0) {
      setResultRingValue(target)
      return
    }

    let raf = 0
    const start = performance.now()
    const duration = 550
    function tick(now: number) {
      const t = Math.min(1, (now - start) / duration)
      const eased = 1 - Math.pow(1 - t, 3)
      setResultRingValue(Math.round(eased * target))
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { if (raf) cancelAnimationFrame(raf) }
  }, [done, cards.length, latestRatings, lapsedCardIds])

  React.useEffect(() => {
    if (typeof window === "undefined" || done || skipPersistRef.current || restoringSessionRef.current) return
    if (!restoreDoneRef.current) return
    if (idx === 0 && sessionReviews.length === 0 && latestRatings.size === 0 && repeatQueue.length === 0) return
    try {
      const key = sessionStorageKey
      localStorage.setItem(key, JSON.stringify({
        savedIdx: idx,
        orderedCardIds: orderedCards.map(c => String(c.id)),
        sessionReviews,
        latestRatings: Array.from(latestRatings.entries()),
        repeatQueueIds: repeatQueue.map(c => String(c.id)),
        lapsedCardIds: Array.from(lapsedCardIds),
        timestamp: Date.now()
      }))
    } catch {
    }
  }, [idx, orderedCards, sessionReviews, latestRatings, repeatQueue, lapsedCardIds, done, userId, deckCardIds, storageKey, sessionStorageKey])

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.code !== "Space") return
      const target = e.target as HTMLElement | null
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return
      if (!card || flyOut || done) return
      if (flip === 2) return
      e.preventDefault()
      setFlip((f) => (f === 0 ? 1 : f === 1 ? 2 : f))
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [flip, flyOut, done, card])

  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return
      if (!card || flyOut || done) return

      if (!studyOnly && e.key === "1") { e.preventDefault(); setSelectedRating(0); advance(0); return }
      if (!studyOnly && e.key === "2") { e.preventDefault(); setSelectedRating(3); advance(3); return }
      if (!studyOnly && e.key === "3") { e.preventDefault(); setSelectedRating(4); advance(4); return }
      if (!studyOnly && e.key === "4") { e.preventDefault(); setSelectedRating(5); advance(5); return }
      if (e.key === "ArrowLeft") { e.preventDefault(); goToPrevious(); return }
      if (e.key === "ArrowRight") { e.preventDefault(); skipCard(); return }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
    // eslint-disable-next-line
  }, [card, flyOut, done, idx, studyOnly])

  function handleCardClick() {
    if (isDragging || dragX > 10 || dragX < -10 || dragY > 10 || dragY < -10) return

    if (flip === 0) setFlip(1)
    else if (flip === 1) setFlip(2)
  }

  const deckIdsStr = deckIds.join(",")
  const fullDeckIdsStr = fullDeckIds.join(",")

  React.useEffect(() => {
    let cancelled = false

    async function fetchFullDeckIds() {
      if (!deckId) {
        if (!cancelled) setFullDeckIds(deckIdsRef.current)
        return
      }

      try {
        const allIds: string[] = []
        let from = 0
        const chunkSize = 1000

        while (true) {
          const { data, error } = await supa
            .from("flashcard_cards")
            .select("id")
            .eq("set_id", deckId)
            .order("id")
            .range(from, from + chunkSize - 1)

          if (error) {
            console.error("fetchFullDeckIds error:", error)
            if (!cancelled) setFullDeckIds(deckIdsRef.current)
            return
          }

          if (!data || data.length === 0) break

          for (const row of data) {
            if (row.id != null) {
              allIds.push(String(row.id))
            }
          }

          if (data.length < chunkSize) break
          from += chunkSize
        }

        if (!cancelled) setFullDeckIds(allIds)
      } catch (e) {
        console.error("fetchFullDeckIds exception:", e)
        if (!cancelled) setFullDeckIds(deckIdsRef.current)
      }
    }

    fetchFullDeckIds()
    return () => { cancelled = true }
  }, [deckId, supa, deckIdsStr])

  React.useEffect(() => {
    let cancelled = false

    async function fetchHeaderStats() {
      if (!userId) {
        if (!cancelled) setDueToday(0)
        return
      }

      const today = todayStr()
      let dueCount = 0
      const savedIds = new Set<string>()

      const targetIds = fullDeckIdsRef.current.length > 0 ? fullDeckIdsRef.current : deckIdsRef.current

      for (let i = 0; i < targetIds.length; i += 100) {
        const chunk = targetIds.slice(i, i + 100)
        const { data, error } = await supa
          .from("user_card_progress")
          .select("card_id, next_review")
          .eq("user_id", userId)
          .in("card_id", chunk)

        if (error) {
          console.error("fetchHeaderStats error:", error)
          return
        }

        const progressMap = new Map<string, { next_review: string | null }>()
        for (const row of data ?? []) {
          if (row.card_id) {
            progressMap.set(String(row.card_id), {
              next_review: row.next_review
            })
          }
        }

        for (const id of chunk) {
          const p = progressMap.get(id)
          if (p) {
            savedIds.add(id)
            if (!p.next_review || p.next_review <= today) {
              dueCount++
            }
          }
        }
      }

      if (!cancelled) {
        setDueToday(dueCount)
        setDbSavedIds(savedIds)
      }
    }

    fetchHeaderStats()
    return () => { cancelled = true }
  }, [userId, supa, deckIdsStr, fullDeckIdsStr])

  const headerStats = React.useMemo<SessionHeaderStats>(() => {
    const totalCards = fullDeckIds.length > 0 ? fullDeckIds.length : deckIds.length
    const saved = countSaved(fullDeckIds.length > 0 ? fullDeckIds : deckIds, dbSavedIds, sessionReviews)
    const mastered = countSwipeMastered(latestRatings, fullDeckIds.length > 0 ? fullDeckIds : deckIds, lapsedCardIds)
    const rated = latestRatings.size
    const accuracy = computeSessionAccuracy(latestRatings, lapsedCardIds)
    const clampedDueToday = Math.min(dueToday, saved)

    return {
      dueToday: clampedDueToday,
      totalCards,
      accuracy,
      mastered,
      rated,
      saved
    }
  }, [fullDeckIds, deckIds, dbSavedIds, sessionReviews, latestRatings, lapsedCardIds, dueToday])

  const sessionStats = React.useMemo(() => {
    return computeSessionStats(latestRatings, lapsedCardIds)
  }, [latestRatings, lapsedCardIds])



  const isAdvancingRef = React.useRef(false)

  function animateFlyOutAndAdvance(quality: 0 | 3 | 4 | 5, toX: number, toY: number) {
    if (isAdvancingRef.current) return
    isAdvancingRef.current = true
    setIsDragging(false)
    setFlyOut({ x: toX, y: toY })
    setTimeout(() => {
      advance(quality)
      setFlyOut(null)
      isAdvancingRef.current = false
    }, 250)
  }

  function advance(quality: 0 | 3 | 4 | 5) {
    if (!card) return

    // Sesi custom memakai empat arah swipe hanya untuk navigasi. Jangan
    // menyimpan rating, mengubah SRS, atau memasukkan kartu ke antrean ulang.
    if (studyOnly) {
      setDragX(0); setDragY(0); setFlip(0); setFeedback(null); setSelectedRating(null)
      if (idx + 1 >= currentTotal) setDone(true)
      else setIdx((i: number) => i + 1)
      return
    }

    const cardIdStr = String(card.id)

    const isFromRepeatQueue = idx >= totalOriginal
    const isDue = isCardDue(card.nextReview)
    const alreadyRecordedInSession = recordedCardIdsRef.current.has(cardIdStr)
    const isDeckPractice = canSaveSrs
    const hasPreviousRating = card.lastReviewed != null
    const isUnscheduledDeckReassessment = isDeckPractice && hasPreviousRating && !isDue && !isFromRepeatQueue
    const ratingChanged = card.lastQuality != null && card.lastQuality !== quality
    // Before a deck card is due, only a changed rating reschedules it. Keep the
    // repetition stage fixed so repeating a deck cannot inflate the interval.
    // Once due, the swipe is a normal SRS review and advances the stage.
    const shouldRecordSrs = !alreadyRecordedInSession && (isUnscheduledDeckReassessment
      ? ratingChanged
      : (isDue || quality === 0))
    const alreadyPendingInRepeatQueue = repeatQueue
      .slice(Math.max(0, idx - totalOriginal + 1))
      .some(repeatCard => String(repeatCard.id) === cardIdStr)
    const willAddRepeat = quality === 0 && !alreadyPendingInRepeatQueue

    if (!isFromRepeatQueue && shouldRecordSrs) {
      recordedCardIdsRef.current.add(cardIdStr)
      setSessionReviews(prev => {
        const filtered = prev.filter(r => r.cardId !== cardIdStr)
        return [...filtered, { cardId: cardIdStr, quality, state: getCardSrsState(card) }]
      })

      if (canSaveSrs) {
        void recordSrsReview(
          supa,
          userId,
          { cardId: cardIdStr, quality, state: getCardSrsState(card) },
          sessionId,
          isUnscheduledDeckReassessment ? card.lastQuality : undefined,
        )
          .then(() => {
            failedCardIdsRef.current.delete(cardIdStr)
          })
          .catch((error: unknown) => {
            recordedCardIdsRef.current.delete(cardIdStr)
            console.error("Gagal menyimpan progress SRS untuk kartu:", cardIdStr, error)
            failedCardIdsRef.current.add(cardIdStr)
            if (!saveErrorShownRef.current) {
              toast.error("Gagal menyimpan progress SRS")
              saveErrorShownRef.current = true
            }
          })

        if (!streakSavedRef.current) {
          void (async () => {
            try {
              const { error } = await supa.from("daily_streaks").upsert(
                { user_id: userId, date: todayStr() },
                { onConflict: "user_id,date", ignoreDuplicates: true }
              )
              if (!error) {
                streakSavedRef.current = true
              }
            } catch (err: unknown) {
              console.error("Gagal merekam daily streak:", err)
            }
          })()
        }
      }
    }

    // A card sent back into this session's Lupa queue stays rated Lupa. Its
    // later swipes are for practice and must not overwrite that result.
    setLatestRatings(prev => new Map(prev).set(cardIdStr, isFromRepeatQueue ? 0 : quality))

    if (quality === 0) {
      if (willAddRepeat) setRepeatQueue(prev => [...prev, card])
      setLapsedCardIds(prev => new Set(prev).add(cardIdStr))
    }

    setDragX(0); setDragY(0); setFlip(0); setFeedback(null); setSelectedRating(null)

    if (idx + 1 >= currentTotal + (willAddRepeat ? 1 : 0)) {
      setDone(true)
    } else {
      setIdx((i: number) => i + 1)
    }
  }

  function goToPrevious() {
    if (idx === 0) return
    setDragX(0); setDragY(0); setFlip(0); setFeedback(null); setSelectedRating(null)
    setIdx((i: number) => Math.max(0, i - 1))
  }

  function hideAnswer() {
    setFlip(0); setFeedback(null); setSelectedRating(null)
  }

  function skipCard() {
    if (!card) return
    setDragX(0); setDragY(0); setFlip(0); setFeedback(null); setSelectedRating(null)
    if (idx + 1 >= currentTotal) setDone(true)
    else setIdx((i: number) => i + 1)
  }

  function onPointerDown(e: React.PointerEvent) {
    if (flyOut || !card) return
    if ((e.target as HTMLElement).closest("[data-no-drag]")) return
    if (disableSwipe) return

    startX.current = e.clientX
    startY.current = e.clientY
    setIsDragging(true)
    cardRef.current?.setPointerCapture(e.pointerId)
  }

  function onPointerMove(e: React.PointerEvent) {
    if (!isDragging || flyOut || disableSwipe) return
    const nextDragX = e.clientX - startX.current
    const nextDragY = e.clientY - startY.current

    if (Math.abs(nextDragX) > 14 || Math.abs(nextDragY) > 14) setFlip(currentFlip => (currentFlip === 2 ? currentFlip : 2))

    setDragX(nextDragX)
    setDragY(nextDragY)
  }

  function onPointerUp() {
    if (!isDragging || flyOut || disableSwipe) return
    const absX = Math.abs(dragX)

    if (dragY > absX && dragY > 80) animateFlyOutAndAdvance(3, 0, 500)
    else if (dragY < -absX && dragY < -80) animateFlyOutAndAdvance(4, 0, -500)
    else if (absX > dragY && absX > 80) {
      if (dragX > 0) animateFlyOutAndAdvance(5, 500, 0)
      else animateFlyOutAndAdvance(0, -500, 0)
    } else {
      setDragX(0); setDragY(0); setIsDragging(false)
    }
  }

  function onPointerCancel() {
    setDragX(0); setDragY(0); setIsDragging(false)
  }

  function toggleListen() {
    if (typeof window === "undefined" || !card) return
    const speechWindow = window as Window & {
      SpeechRecognition?: SpeechRecognitionConstructor
      webkitSpeechRecognition?: SpeechRecognitionConstructor
    }
    const SR = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
    if (!SR) {
      setFeedback({ type: "err", msg: "Browser tidak mendukung. Gunakan Chrome." })
      return
    }

    if (isRecording) {
      recogRef.current?.stop()
      setIsRecording(false)
      return
    }

    setIsRecording(true)
    setFeedback(null)
    const recog = new SR()
    recog.lang = "zh-CN"
    recog.interimResults = true
    recog.maxAlternatives = 1

    // eslint-disable-next-line
    recog.onresult = (e: any) => {
      const result = e.results[0]
      const isFinal = result.isFinal
      const text = result[0].transcript.trim()

      if (!isFinal) {
        setFeedback({ type: "interim", msg: `"${text}" ...` })
        return
      }

      const tNorm = normalizeChinese(text.toLowerCase())
      const hzNorm = normalizeChinese(card.hanzi)

      let bestScore = getSimilarity(tNorm, hzNorm)
      if (hzNorm.includes(tNorm) && tNorm.length / hzNorm.length >= 0.75) {
        bestScore = Math.max(bestScore, 85)
      }

      const displayResult = bestScore >= 60 ? card.hanzi : text

      if (bestScore >= 80) setFeedback({ type: "ok", msg: `✓ Bagus! ${bestScore}% Tepat Sekali!`, hanzi: displayResult })
      else if (bestScore >= 60) setFeedback({ type: "warn", msg: `${bestScore}% — Hampir Sesuai`, hanzi: displayResult })
      else setFeedback({ type: "err", msg: `${bestScore}% — HUH WKWK?!`, hanzi: displayResult })
    }

    recog.onerror = () => { setFeedback({ type: "err", msg: "Gagal mendengarkan" }); setIsRecording(false) }
    recog.onend = () => setIsRecording(false)

    recogRef.current = recog
    recog.start()
  }

  async function resetDeckProgress(deckId: number) {
    try {
      setResetting(true)
      const { data: { user } } = await supa.auth.getUser()
      if (!user) return

      const { data: cardData } = await supa.from("flashcard_cards").select("id").eq("set_id", deckId)

      if (cardData && cardData.length > 0) {
        const cardIds = cardData.map(c => c.id)
        const { error } = await supa.from("user_card_progress").delete().in("card_id", cardIds).eq("user_id", user.id)
        if (error) throw error
        notifySrsStatsChanged(user.id)
      }

      const { error: scoreErr } = await deleteUserScore("fc_session", String(deckId))
      if (scoreErr) throw new Error(scoreErr)

      skipPersistRef.current = true

      const key = sessionStorageKey
      localStorage.removeItem(key)

      setSessionReviews([])
      setDbSavedIds(new Set())
      setLatestRatings(new Map())
      setLapsedCardIds(new Set())
      setDueToday(0)
      failedCardIdsRef.current.clear()
      restoredKeyRef.current = null
      restoreDoneRef.current = false

      setShowResetModal(false)
      setResetSuccess(true)
      setTimeout(() => {
        localStorage.removeItem(key)
        window.location.reload()
      }, 1500)
      setTimeout(() => setResetSuccess(false), 3000)
    } catch (error) {
      skipPersistRef.current = false
      console.error("Error resetting SRS:", error)
      const message = error instanceof Error ? error.message : String(error)
      toast.error("Gagal reset SRS: " + message)
    } finally {
      setResetting(false)
    }
  }

  return {
    prefs, setPrefs, updatePrefs: (p: FlashcardPrefs) => { setPrefs(p); savePrefs(p) },
    showSettings, setShowSettings,
    showResetModal, setShowResetModal,
    resetting, resetSuccess, resetDeckProgress,
    idx, flip, done,
    dragX, dragY, isDragging, flyOut,
    cardRef, handleCardClick, onPointerDown, onPointerMove, onPointerCancel, onPointerUp,
    card, progress, currentTotal,
    headerStats, resultRingValue,
    completionSaveStatus,
    ensureCompletionSaved,
    retryCompletionSave: () => {
      completionSavePromiseRef.current = null
      scoreSavedRef.current = false
      setCompletionRetryToken(token => token + 1)
    },
    selectedRating, advance, goToPrevious, hideAnswer, skipCard,
    isRecording, toggleListen, feedback,
    sessionStats
  }
}
