"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Practice Flashcard - Swipe Flashcard Session */

import * as React from "react"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { SessionResultCard } from "@/components/session-result-card"
import { getStudyTip } from "@/components/flashcard-session/utils"
import { extractHskLevel } from "@/lib/forum"
import { useSupabase } from "@/hooks/use-supabase"
import { getClientUserId } from "@/lib/supabase/browser"
import {
  backfillUserScoreMeta,
  parseFlashcardScoreMeta,
  saveUserScore,
  xpFromScore,
  type FlashcardScoreMeta,
} from "@/lib/user-scores"
import { SwipeFlashcardSession, type SwipeFlashcard } from "@/components/swipe-flashcard-session"
import { orderNumeralsBeforeTen } from "@/lib/flashcard-order"
import { fetchWordExamplesForWords, getWordExampleKey } from "@/lib/word-example-fallback"
import { PageLoader } from "@/components/page-loader"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { useGuest } from "@/contexts/guest-context"
import { useGuestSessionLock } from "@/hooks/use-guest-session-lock"

export default function FlashcardPracticePage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const deckId = Number(params.id)
  const isPersonal = searchParams.get("personal") === "true"
  const supa = useSupabase()
  const { isGuest } = useGuest()
  const developerMode = useDeveloperMode()
  const guestLock = useGuestSessionLock("kosakata", deckId, { skip: isPersonal })

  const [cards, setCards] = React.useState<SwipeFlashcard[]>([])
  const [loading, setLoading] = React.useState(true)
  const [userId, setUserId] = React.useState<string | null>(null)
  const [deckTitle, setDeckTitle] = React.useState<string>("Kartu Hafalan")
  const [deckLevel, setDeckLevel] = React.useState<string>("Level A1")
  const [allCardIds, setAllCardIds] = React.useState<string[]>([])
  const [sessionId, setSessionId] = React.useState<string | null>(null)
  const [savedResult, setSavedResult] = React.useState<{
    score: number
    meta: FlashcardScoreMeta | null
  } | null>(null)
  const deckBadgeRef = React.useRef<string | undefined>(undefined)
  const examplesLoadedRef = React.useRef(false)

  React.useEffect(() => {
    let cancelled = false
    examplesLoadedRef.current = false
    deckBadgeRef.current = undefined

    async function load() {
      // Generate unique session ID
      const newSessionId = crypto.randomUUID()
      setSessionId(newSessionId)

      // eslint-disable-next-line
      let rawCards: any[] = []
      const progressByCard = new Map<string, { srs_level: number; interval_days: number; ease_factor: number; next_review: string | null; last_reviewed: string | null; last_quality: number | null }>()
      const reviewedCardIds = new Set<string>()
      let deckHskLevel: number | undefined = undefined
      let deckBadge: string | undefined
      let uid: string | null = null
      let scoreRow: { score: number; meta: unknown } | null = null

      if (isPersonal) {
        // Wave 1 (parallel): session ID + personal cards
        const [resolvedUid, personalRes] = await Promise.all([
          getClientUserId(supa),
          supa
            .from("personal_cards")
            .select("id, hanzi, pinyin, arti, catatan, word_class")
            .eq("deck_id", deckId)
            .order("created_at", { ascending: true }),
        ])
        if (cancelled) return
        uid = resolvedUid
        rawCards = personalRes.data ?? []
        setUserId(uid)
        setDeckTitle("Deck Personal")
        setDeckLevel("Latihan Bebas")
      } else {
        // Wave 1 (parallel): session ID + set metadata + deck cards
        const [resolvedUid, setRes, cardsRes] = await Promise.all([
          getClientUserId(supa),
          supa
            .from("flashcard_sets")
            .select("title, description, hsk_level, badge")
            .eq("id", deckId)
            .maybeSingle(),
          // word_class ditambahkan agar bisa ditampilkan sebagai
          // "HSK {level} - {word_class}" di atas kartu.
          supa
            .from("flashcard_cards")
            .select("id, hanzi, pinyin, arti, catatan, word_class")
            .eq("set_id", deckId)
            .order("created_at", { ascending: true }),
        ])
        if (cancelled) return
        uid = resolvedUid
        setUserId(uid)

        const setData = setRes.data
        deckHskLevel = setData?.hsk_level ?? undefined
        deckBadge = setData?.badge ?? undefined
        deckBadgeRef.current = deckBadge

        if (setData) {
          setDeckTitle(setData.title ?? "Kartu Hafalan")
          const parts = [setData.description, setData.hsk_level ? `HSK ${setData.hsk_level}` : null].filter(Boolean)
          setDeckLevel(parts.length > 0 ? parts.join(" - ") : "Level A1")
        }

        rawCards = cardsRes.data ?? []

        // Check active draft synchronously before Wave 2 so we can skip user_scores if resuming.
        const cardIds = rawCards.map(c => String(c.id))
        let hasActiveDraft = false
        if (uid && cardIds.length > 0) {
          const activeUserId = uid
          try {
            const draftRaw = localStorage.getItem(`flashcard_session_${activeUserId}_${cardIds.join("_")}`)
            if (draftRaw) {
              const parsed = JSON.parse(draftRaw) as {
                timestamp?: number
                savedIdx?: number
                sessionReviews?: unknown[]
                latestRatings?: unknown[]
              }
              const hoursDiff = (Date.now() - (parsed.timestamp || 0)) / (1000 * 60 * 60)
              const hasProgress =
                (parsed.savedIdx ?? 0) > 0 ||
                (Array.isArray(parsed.sessionReviews) && parsed.sessionReviews.length > 0) ||
                (Array.isArray(parsed.latestRatings) && parsed.latestRatings.length > 0)
              hasActiveDraft = hasProgress && hoursDiff >= 0 && hoursDiff < 24
            }
          } catch {
            hasActiveDraft = false
          }

          // Wave 2 (parallel): all SRS progress chunks + saved fc_session score
          const progressChunks: string[][] = []
          for (let i = 0; i < cardIds.length; i += 100) {
            progressChunks.push(cardIds.slice(i, i + 100))
          }

          const [progressResults, scoreRes] = await Promise.all([
            Promise.all(
              progressChunks.map((chunk) =>
                supa
                  .from("user_card_progress")
                  .select("card_id, srs_level, interval_days, ease_factor, next_review, last_reviewed, last_quality")
                  .eq("user_id", activeUserId)
                  .in("card_id", chunk),
              ),
            ),
            hasActiveDraft
              ? Promise.resolve({ data: null })
              : supa
                  .from("user_scores")
                  .select("score, meta")
                  .eq("user_id", activeUserId)
                  .eq("type", "fc_session")
                  .eq("key", String(deckId))
                  .maybeSingle(),
          ])
          if (cancelled) return

          for (const res of progressResults) {
            for (const row of res.data ?? []) {
              if (row.card_id) {
                progressByCard.set(String(row.card_id), {
                  srs_level: row.srs_level ?? 0,
                  interval_days: row.interval_days ?? 1,
                  ease_factor: row.ease_factor ?? 2.5,
                  next_review: row.next_review ?? null,
                  last_reviewed: row.last_reviewed ?? null,
                  last_quality: row.last_quality ?? null,
                })
                reviewedCardIds.add(String(row.card_id))
              }
            }
          }

          scoreRow = scoreRes.data
        }
      }

      const orderedCards = orderNumeralsBeforeTen(rawCards)
      const initialCards: SwipeFlashcard[] = orderedCards.map(card => {
        const progress = progressByCard.get(String(card.id))
        return {
          ...card,
          srsLevel: progress?.srs_level ?? 0,
          intervalDays: progress?.interval_days,
          easeFactor: progress?.ease_factor,
          nextReview: progress?.next_review,
          lastReviewed: progress?.last_reviewed,
          lastQuality: progress?.last_quality as SwipeFlashcard["lastQuality"],
          deckHskLevel: isPersonal ? undefined : deckHskLevel,
          wordClass: card.word_class ?? undefined,
          // Kartu baru = belum pernah punya baris di user_card_progress.
          // Jika belum login, semua kartu ditampilkan sebagai kartu baru.
          isNew: uid ? !reviewedCardIds.has(String(card.id)) : true,
        }
      })

      if (scoreRow && progressByCard.size > 0) {
        let meta = parseFlashcardScoreMeta(scoreRow.meta)
        if (!meta && progressByCard.size > 0) {
          let mudah = 0
          let ingat = 0
          let sulit = 0
          let lupa = 0
          for (const progress of progressByCard.values()) {
            if (progress.last_quality === 5) mudah++
            else if (progress.last_quality === 4) ingat++
            else if (progress.last_quality === 3) sulit++
            else if (progress.last_quality === 0) lupa++
          }
          const total = mudah + ingat + sulit + lupa
          if (total > 0) {
            meta = { mudah, ingat, sulit, lupa, total }
            void backfillUserScoreMeta("fc_session", String(deckId), meta)
          }
        }
        const displayScore = meta
          ? Math.round(((meta.mudah + meta.ingat) / meta.total) * 100)
          : scoreRow.score
        setSavedResult({ score: displayScore, meta })
      } else {
        setSavedResult(null)
      }

      setCards(initialCards)
      setAllCardIds(rawCards.map(c => String(c.id)))
      setLoading(false)
    }

    void load()
    return () => { cancelled = true }
  }, [deckId, supa, isPersonal])

  // Lazy non-blocking example sentence hydration: skipped completely while viewing saved result.
  React.useEffect(() => {
    if (loading || savedResult || cards.length === 0 || examplesLoadedRef.current) return
    examplesLoadedRef.current = true
    let cancelled = false
    const badge = isPersonal ? undefined : deckBadgeRef.current

    void fetchWordExamplesForWords(
      supa,
      cards.map(card => ({
        hanzi: card.hanzi ?? "",
        pinyin: card.pinyin,
        arti: card.arti,
        badge,
      })),
    ).then((exampleMap) => {
      if (cancelled || exampleMap.size === 0) return
      setCards(prev =>
        prev.map(card => {
          const ex = card.hanzi ? exampleMap.get(getWordExampleKey(card.hanzi, badge)) : undefined
          if (!ex) return card
          return {
            ...card,
            exampleSentence: ex.hanzi,
            examplePinyin: ex.pinyin,
            exampleTranslation: ex.arti,
          }
        }),
      )
    }).catch(() => {
      // Abaikan kegagalan contoh kalimat background; kartu tetap bisa dipelajari.
    })

    return () => { cancelled = true }
  }, [loading, savedResult, cards, supa, isPersonal])

  const wordDetailPath = React.useCallback(
    (card: SwipeFlashcard) => `/dashboard/flashcard/${deckId}/word/${card.id}`,
    [deckId]
  )

  const handleComplete = React.useCallback(async (
    stats: { mudah: number; lupa: number; sulit: number; ingat: number }
  ) => {
    // For personal decks, don't save scores or SRS progress
    if (isPersonal) return

    const total = stats.mudah + stats.lupa + stats.sulit + stats.ingat
    const pct = total > 0 ? Math.round(((stats.mudah + stats.ingat) / total) * 100) : 0
    saveUserScore("fc_session", String(deckId), pct, {
      mudah: stats.mudah,
      ingat: stats.ingat,
      sulit: stats.sulit,
      lupa: stats.lupa,
      total,
    }).catch(() => { })

    // Reviews are saved immediately during the session, so at completion
    // we only need to save the user score. The session hook handles
    // retrying any failed reviews internally.
  }, [deckId, isPersonal])

  const showSavedOverlay = !loading && savedResult !== null
  const savedMeta = savedResult?.meta ?? null
  const savedRingColor =
    savedResult && savedResult.score >= 80
      ? "#34d399"
      : savedResult && savedResult.score >= 50
        ? "#f59e0b"
        : "#f87171"
  const savedRatedLabel = savedMeta ? `${savedMeta.total} kata dinilai` : undefined

  if (isGuest && isPersonal && !developerMode.enabled) {
    return (
      <GuestLoginPrompt
        mode="locked"
        title="Latih deck pribadimu"
        description="Masuk gratis untuk membuat dan melatih deck kosakata pribadimu."
        backHref="/dashboard/flashcard"
      />
    )
  }

  if (guestLock.checking) return <PageLoader />

  if (guestLock.locked) {
    return (
      <GuestLoginPrompt
        mode="locked"
        description="Tanpa akun, kamu bisa mencoba 3 deck pertama HSK 1. Masuk gratis untuk membuka seluruh kosakata HSK 1–6 dan menyimpan progresmu."
        backHref="/dashboard/flashcard"
      />
    )
  }

  return (
    <div className="relative flex min-h-full flex-col">
      {showSavedOverlay && savedResult && (
        <SessionResultCard
          mode="overlay"
          wrapperClassName="flashcard-result"
          title="Sesi Selesai"
          subtitle={savedRatedLabel}
          xpEarned={xpFromScore("fc_session", savedResult.score)}
          accuracy={savedResult.score}
          accuracyColor={savedRingColor}
          shareMeta={{
            sessionType: "Flashcard",
            title: deckTitle || "Flashcard",
            subtitle: savedRatedLabel ?? (deckLevel || null),
            hskLevel: extractHskLevel(deckLevel),
          }}
          stats={
            savedMeta
              ? [
                  { label: "Mudah", value: savedMeta.mudah, tone: "positive" },
                  { label: "Ingat", value: savedMeta.ingat, tone: "neutral" },
                  { label: "Sulit", value: savedMeta.sulit, tone: "warn" },
                  { label: "Lupa", value: savedMeta.lupa, tone: "negative" },
                ]
              : undefined
          }
          tip={getStudyTip(savedResult.score, savedMeta?.lupa ?? 0)}
          actions={
            <div className="grid w-full grid-cols-2 gap-2.5">
              <Button variant="outline" className="h-11 rounded-xl" onClick={() => router.back()}>
                Kembali
              </Button>
              <Button className="h-11 rounded-xl" onClick={() => setSavedResult(null)}>
                Ulangi
              </Button>
            </div>
          }
        />
      )}
      <div
        className={`flex min-h-full flex-1 flex-col${showSavedOverlay ? " pointer-events-none" : ""}`}
        aria-hidden={showSavedOverlay || undefined}
      >
        <SwipeFlashcardSession
          cards={cards}
          loading={loading}
          disableSwipe={showSavedOverlay}
          wordDetailPath={wordDetailPath}
          onComplete={handleComplete}
          deckTitle={deckTitle}
          deckLevel={deckLevel}
          userId={userId}
          deckCardIds={allCardIds}
          deckId={isPersonal ? undefined : deckId}
          sessionId={sessionId}
        />
      </div>
    </div>
  )
}
