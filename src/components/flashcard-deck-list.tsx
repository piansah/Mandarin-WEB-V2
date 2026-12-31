"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import Link from "next/link"
import { Lock } from "lucide-react"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { HskLevelFilter } from "@/components/hsk-level-filter"
import { getUserScoresByType } from "@/lib/user-scores"
import { useSupabase } from "@/hooks/use-supabase"
import { useUnlockedHSK, clampToUnlockedLevel, lockedLevelMessage } from "@/lib/tier-unlock"
import { toast } from "sonner"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { GuestLimitBanner, GuestLoginPrompt } from "@/components/guest-login-prompt"
import { useGuest } from "@/contexts/guest-context"
import { getGuestAllowedFlashcardSetIds } from "@/lib/guest-access"

export type FlashcardSet = {
  id: number
  title: string
  description: string | null
  hsk_level: number | null
  badge: string | null
  wordCount: number
}

export function FlashcardDeckList({ sets, vocabCountByLevel }: { sets: FlashcardSet[]; vocabCountByLevel?: Record<number, number> }) {
  const unlockedHSK = useUnlockedHSK()
  const developerMode = useDeveloperMode()
  const { isGuest } = useGuest()
  const [guestPromptOpen, setGuestPromptOpen] = React.useState(false)
  const guestModeActive = isGuest && !developerMode.enabled
  const guestAllowedIds = React.useMemo(() => getGuestAllowedFlashcardSetIds(sets), [sets])
  const effectiveUnlockedHSK = guestModeActive ? [1] : unlockedHSK
  const levels = [...new Set(sets.map(set => set.hsk_level ?? 1))].sort((a, b) => a - b)
  const [selectedLevel, setSelectedLevel] = React.useState(1)
  const effectiveLevel = effectiveUnlockedHSK ? clampToUnlockedLevel(selectedLevel, effectiveUnlockedHSK) : selectedLevel
  const isLevelLocked = !!effectiveUnlockedHSK && !effectiveUnlockedHSK.includes(effectiveLevel)
  const decks = sets.filter(deck => (deck.hsk_level ?? 1) === effectiveLevel)
  const totalVocabCount = vocabCountByLevel?.[effectiveLevel] ?? 0

  // Badge "%"/"Belum" di tiap kartu pakai skor QUIZ.
  // Buka-kunci Day berikutnya mengikuti skor QUIZ dari Day sebelumnya
  // Flashcard -> Quiz -> Nada/Menulis.
  const [mounted, setMounted] = React.useState(false)

  React.useEffect(() => {
    setMounted(true)
  }, [])

  const { data: quizScores = {} } = useQuery({
    queryKey: ["user-scores", "quiz"],
    queryFn: () => getUserScoresByType("quiz"),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  })

  return (
    <section className="flex flex-col gap-5">
      {guestModeActive && (
        <GuestLimitBanner message="Mode tamu: 3 sesi pertama kosakata HSK 1 terbuka. Masuk gratis untuk membuka semua deck." />
      )}
      <HskLevelFilter
        levels={levels}
        selectedLevel={effectiveLevel}
        onChange={setSelectedLevel}
        unlockedLevels={effectiveUnlockedHSK ?? undefined}
        label={`HSK ${effectiveLevel} - ${totalVocabCount} Kosakata`}
      />

      {isLevelLocked ? (
        <p className="py-12 text-center text-sm text-muted-foreground">{lockedLevelMessage(effectiveLevel)}</p>
      ) : decks.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Belum ada deck untuk HSK {effectiveLevel}.</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {decks.map((deck, index) => {
            const score = quizScores[String(deck.id)]
            const isDone = score !== undefined
            const prevDeck = index > 0 ? decks[index - 1] : null
            const prevDone = !prevDeck ? true : (quizScores[String(prevDeck.id)] ?? 0) >= 80
            // Before mount, treat as unlocked to match server-rendered HTML and avoid hydration mismatch
            const isLocked = developerMode.enabled
              ? false
              : guestModeActive
                ? !guestAllowedIds.has(deck.id)
                : mounted && !prevDone

            const cardInner = (
              <Card
                className={`flex h-full flex-col border-border/50 bg-card/50 backdrop-blur-sm transition-all ${
                  isLocked ? "opacity-55" : "hover:border-primary/40 hover:shadow-md hover:shadow-primary/5"
                }`}
              >
                <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-2">
                  <Badge variant="outline" className="border-primary/30 bg-primary/10 text-[10px] text-primary">
                    {deck.badge ?? `HSK ${deck.hsk_level ?? 1}`}
                  </Badge>
                  {isLocked ? (
                    <Badge variant="secondary" className="gap-1 border-transparent bg-muted text-[10px] uppercase text-muted-foreground">
                      <Lock className="h-3 w-3" />
                      Kunci
                    </Badge>
                  ) : isDone ? (
                    <Badge variant="outline" className="border-emerald-500/30 bg-emerald-500/10 text-[10px] text-emerald-600 dark:text-emerald-400">
                      {score}%
                    </Badge>
                  ) : null}
                </CardHeader>
                <CardContent className="flex flex-1 flex-col p-4 pt-2">
                  <h3 className="mb-1 text-sm font-bold leading-tight transition-colors group-hover:text-primary">{deck.title}</h3>
                  <p className="text-xs text-muted-foreground">{deck.description ?? ""}</p>
                  <p className="mb-4 mt-3 text-xs text-primary/80">{deck.wordCount} Kosakata</p>
                  <div className="mt-auto">
                    <Button
                      size="default"
                      variant="default"
                      data-bottom-accent={isLocked ? "off" : "on"}
                      disabled={isLocked}
                      className={`mt-auto w-full whitespace-nowrap px-1.5 text-xs disabled:opacity-100 ${isLocked
                        ? "bg-muted text-muted-foreground shadow-[0_4px_0_color-mix(in_oklch,var(--muted-foreground)_35%,var(--background))]"
                        : ""
                      }`}
                    >
                      {isLocked ? "Terkunci" : "Buka"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )

            const deckCard = isLocked ? (
              <div
                key={deck.id}
                className="block cursor-pointer"
                onClick={() => {
                  if (guestModeActive) {
                    setGuestPromptOpen(true)
                    return
                  }
                  const prevDeck = index > 0 ? decks[index - 1] : null
                  if (prevDeck) {
                    const prevScore = quizScores[String(prevDeck.id)]
                    toast.error(
                      prevScore !== undefined && prevScore < 80
                        ? <>Selesaikan <strong>“{prevDeck.title}”</strong> dengan nilai <strong>minimal 80%</strong> untuk membuka deck ini. Nilai kamu: {prevScore}%.</>
                        : <>Selesaikan <strong>“{prevDeck.title}”</strong> dengan nilai <strong>minimal 80%</strong> untuk membuka deck ini.</>,
                    )
                  }
                }}
              >
                {cardInner}
              </div>
            ) : (
              <Link href={`/dashboard/flashcard/${deck.id}`} key={deck.id} className="group block">
                {cardInner}
              </Link>
            )

            return deckCard
          })}
        </div>
      )}

      {guestPromptOpen && (
        <GuestLoginPrompt
          mode="locked"
          description="Tanpa akun, kamu bisa mencoba 3 deck pertama HSK 1. Masuk gratis untuk membuka seluruh kosakata HSK 1–6 dan menyimpan progresmu."
          onBack={() => setGuestPromptOpen(false)}
        />
      )}
    </section>
  )
}
