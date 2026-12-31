"use client"

import * as React from "react"
import { useQuery } from "@tanstack/react-query"
import Link from "next/link"
import { ArrowRight, Headphones, Lock, RefreshCw } from "lucide-react"
import { PageLoader } from "@/components/page-loader"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { HskLevelFilter } from "@/components/hsk-level-filter"
import { TonePinyin } from "@/components/tone-pinyin"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { GuestLimitBanner, GuestLoginPrompt } from "@/components/guest-login-prompt"
import { useGuest } from "@/contexts/guest-context"

type ListeningSet = {
  id: string
  title: string
  description: string | null
  level: string | null
  hsk_level: number | null
  question_count: number
  characters: { label: string; pinyin: string }[]
  unlock_after_deck: number
  is_unlocked: boolean
  is_completed?: boolean
  best_score?: number | null
  locked_by_previous_session: boolean
  previous_session_title: string | null
  locked_by_guest?: boolean
}

export function ListeningPracticeList() {
  const developerMode = useDeveloperMode()
  const { isGuest } = useGuest()
  const [guestPromptOpen, setGuestPromptOpen] = React.useState(false)
  const [selectedHsk, setSelectedHsk] = React.useState(1)

  const { data: sets = [], isLoading: loading, error: queryError, refetch } = useQuery({
    queryKey: ["listening-sets", developerMode.enabled],
    staleTime: 2 * 60_000,
    gcTime: 10 * 60_000,
    queryFn: async () => {
      const response = await fetch("/api/listening/sets", { cache: "no-store" })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.error ?? "Daftar latihan gagal dimuat.")
      return (Array.isArray(result?.data) ? result.data : []) as ListeningSet[]
    },
  })
  const error = queryError ? (queryError instanceof Error ? queryError.message : "Daftar latihan gagal dimuat.") : null
  const loadSets = () => refetch()

  const hskLevels = React.useMemo(() => [...new Set(sets.map(set => set.hsk_level).filter((level): level is number => Number.isInteger(level)))].sort((a, b) => a - b), [sets])
  React.useEffect(() => {
    if (hskLevels.length > 0 && !hskLevels.includes(selectedHsk)) setSelectedHsk(hskLevels[0])
  }, [hskLevels, selectedHsk])
  const visibleSets = React.useMemo(
    () => hskLevels.length === 0 ? sets : sets.filter(set => set.hsk_level === selectedHsk),
    [sets, hskLevels, selectedHsk],
  )

  if (loading) {
    return <PageLoader />
  }

  return (
    <main className="space-y-6 px-[10%] py-4 sm:py-6">
      <header className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <Headphones className="size-6 text-primary" aria-hidden="true" />
          <h1 className="text-2xl font-bold tracking-tight">Mendengarkan</h1>
        </div>
        <p className="text-sm text-muted-foreground">Dengarkan percakapan Mandarin, lalu pilih jawaban yang paling tepat.</p>
      </header>

      {isGuest && !developerMode.enabled && (
        <GuestLimitBanner message="Mode tamu: 3 sesi pertama mendengarkan HSK 1 terbuka. Masuk gratis untuk membuka semua sesi." />
      )}

      {error ? (
        <Card><CardContent className="flex flex-col items-center gap-3 py-10 text-center">
          <p className="text-sm text-destructive">{error}</p>
          <Button type="button" variant="outline" onClick={() => void loadSets()}><RefreshCw className="size-4" /> Coba lagi</Button>
        </CardContent></Card>
      ) : sets.length === 0 ? (
        <Card><CardContent className="flex min-h-48 flex-col items-center justify-center gap-2 text-center">
          <Headphones className="size-8 text-muted-foreground/60" aria-hidden="true" />
          <p className="font-semibold">Belum ada Sesi Latihan</p>
          <p className="max-w-md text-sm text-muted-foreground">Sesi Latihan yang tersedia akan muncul di sini.</p>
        </CardContent></Card>
      ) : (
        <div className="space-y-4">
          {hskLevels.length > 0 && <HskLevelFilter levels={hskLevels} selectedLevel={selectedHsk} onChange={setSelectedHsk} label="Sesi Latihan" />}
          {visibleSets.length === 0 ? (
            <Card><CardContent className="py-8 text-center text-sm text-muted-foreground">Tidak ada paket untuk filter HSK ini.</CardContent></Card>
          ) : (
            <section aria-label="Sesi Latihan mendengar" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {visibleSets.map(set => {
                const ready = set.question_count >= 10
                const lockedTitle = set.locked_by_previous_session
                  ? `Selesaikan sesi sebelumnya: ${set.previous_session_title ?? "paket sebelumnya"}`
                  : `Selesaikan quiz Flashcard Deck ${set.unlock_after_deck}`
                return (
                  <Card key={set.id} className="flex h-full flex-col">
                    <CardContent className="flex h-full flex-col gap-4 p-5">
                      <div className="flex min-h-7 items-center justify-between gap-2">
                        {set.hsk_level !== null && <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">HSK {set.hsk_level}</Badge>}
                        {set.best_score != null && (
                          <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary tabular-nums">
                            {Math.round(set.best_score)}%
                          </Badge>
                        )}
                      </div>
                      <div className="min-h-20">
                        <h2 className="line-clamp-2 text-lg font-semibold">{set.title}</h2>
                        {set.description && <p className="mt-2 line-clamp-3 text-sm text-muted-foreground">{set.description}</p>}
                        {set.characters.length > 0 && (
                          <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 text-xs text-foreground">
                            {set.characters.map((character, index) => (
                              <React.Fragment key={`${character.label}-${character.pinyin}`}>
                                {index > 0 && <span className="text-muted-foreground">,</span>}
                                <span className="inline-flex items-baseline gap-1 font-semibold">
                                  <span>{character.label}</span>
                                  <span aria-hidden="true" className="text-muted-foreground">·</span>
                                  <TonePinyin text={character.pinyin} className="font-semibold" />
                                </span>
                              </React.Fragment>
                            ))}
                          </p>
                        )}
                      </div>
                      <div className="mt-auto flex items-center gap-2">
                        {!set.is_unlocked && !developerMode.enabled ? (
                          set.locked_by_guest || isGuest ? (
                            <Button
                              type="button"
                              data-bottom-accent="off"
                              className="w-full bg-muted text-muted-foreground hover:bg-muted/80 shadow-[0_4px_0_color-mix(in_oklch,var(--muted-foreground)_35%,var(--background))]"
                              onClick={() => setGuestPromptOpen(true)}
                            >
                              <Lock className="size-4" /> Terkunci
                            </Button>
                          ) : (
                            <Button
                              type="button"
                              data-bottom-accent="off"
                              className="w-full bg-muted text-muted-foreground shadow-[0_4px_0_color-mix(in_oklch,var(--muted-foreground)_35%,var(--background))] disabled:opacity-100"
                              disabled
                              title={lockedTitle}
                            >
                              <Lock className="size-4" /> Terkunci
                            </Button>
                          )
                        ) : ready ? (
                          <Link href={`/dashboard/latihan-mendengar/${set.id}`} className={buttonVariants({ className: "w-full" })}>
                            Mulai sesi <ArrowRight className="size-4" />
                          </Link>
                        ) : (
                          <Button type="button" className="w-full" disabled title="Paket perlu memiliki 10 soal">
                            Belum siap · perlu 10 soal
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </section>
          )}
        </div>
      )}

      {guestPromptOpen && (
        <GuestLoginPrompt
          mode="locked"
          description="Tanpa akun, kamu bisa mencoba 3 sesi mendengarkan pertama HSK 1. Masuk gratis untuk membuka semua sesi dan menyimpan skormu."
          onBack={() => setGuestPromptOpen(false)}
        />
      )}
    </main>
  )
}
