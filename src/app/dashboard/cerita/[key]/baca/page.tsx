"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { useParams } from "next/navigation"
import {
  ChevronDown,
  ChevronLeft,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  X,
} from "lucide-react"
import { PageLoader } from "@/components/page-loader"
import { useStoryVocab } from "@/components/story-detail-sheet"
import { TonePinyin } from "@/components/tone-pinyin"
import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { useSupabase } from "@/hooks/use-supabase"
import { cancelTTS, hydrateGroupStoredTts, preloadStoredTts, speakMandarin } from "@/lib/tts"
import type { StoryMetadata } from "@/lib/stories"

type StorySentence = {
  id: string
  story_id: string
  order_index: number
  hanzi: string
  pinyin: string | null
  translation_id: string
}

type PanelTab = "kosakata" | "tata_bahasa" | "tampilan"
type FontSizeKey = "sm" | "md" | "lg"

const SPEED_OPTIONS = [0.75, 1, 1.25] as const
const STORY_TTS_VOICE_ID = "zh-CN-YunjianNeural"
const STORY_BASE_RATE = 0.8

const FONT_SIZE_CLASSES: Record<FontSizeKey, { hanzi: string; pinyin: string; arti: string }> = {
  sm: { hanzi: "text-lg sm:text-xl", pinyin: "text-[11px]", arti: "text-xs" },
  md: { hanzi: "text-xl sm:text-2xl", pinyin: "text-xs", arti: "text-sm" },
  lg: { hanzi: "text-2xl sm:text-[28px]", pinyin: "text-sm", arti: "text-base" },
}

export default function CeritaBacaPage() {
  const params = useParams<{ key: string }>()
  const slug = params?.key ?? ""
  const supa = useSupabase()

  const [story, setStory] = React.useState<StoryMetadata | null>(null)
  const [sentences, setSentences] = React.useState<StorySentence[]>([])
  const [loading, setLoading] = React.useState(true)
  const [index, setIndex] = React.useState(0)
  const [showPinyin, setShowPinyin] = React.useState(true)
  const [showMeaning, setShowMeaning] = React.useState(false)
  const [activeTab, setActiveTab] = React.useState<PanelTab>("kosakata")
  const [fontSize, setFontSize] = React.useState<FontSizeKey>("md")
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [speedIdx, setSpeedIdx] = React.useState(1)
  const [openGrammarIdx, setOpenGrammarIdx] = React.useState<number | null>(null)
  const [groupReady, setGroupReady] = React.useState(false)
  const [mobilePanelOpen, setMobilePanelOpen] = React.useState(false)

  const lineRefs = React.useRef<Array<HTMLButtonElement | null>>([])
  const playTokenRef = React.useRef(0)
  const speedIdxRef = React.useRef(speedIdx)
  speedIdxRef.current = speedIdx
  const { data: vocab, loading: vocabLoading } = useStoryVocab(story)

  React.useEffect(() => {
    if (!slug) return
    let active = true
    ;(async () => {
      setLoading(true)
      const client = supa as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: string) => {
              maybeSingle: () => Promise<{ data: StoryMetadata | null }>
              order: (c2: string) => Promise<{ data: StorySentence[] | null }>
            }
          }
        }
      }

      const { data: storyData } = await client
        .from("stories")
        .select("*")
        .eq("slug", slug)
        .maybeSingle()

      if (!active) return
      if (!storyData) {
        setStory(null)
        setSentences([])
        setLoading(false)
        return
      }

      const { data: sentenceRows } = await client
        .from("story_sentences")
        .select("id, story_id, order_index, hanzi, pinyin, translation_id")
        .eq("story_id", storyData.id)
        .order("order_index")

      if (!active) return
      setStory(storyData)
      setSentences(sentenceRows ?? [])
      setIndex(0)
      setLoading(false)
    })()
    return () => {
      active = false
      playTokenRef.current += 1
      cancelTTS()
    }
  }, [slug, supa])

  // Smoothly scroll the active sentence into view.
  React.useEffect(() => {
    const el = lineRefs.current[index]
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" })
    }
  }, [index, sentences.length])

  // Check the story's bucket group once: use stored audio where present, skip straight to Edge for missing lines.
  React.useEffect(() => {
    setGroupReady(false)
    if (!story || sentences.length === 0) return
    let active = true
    void hydrateGroupStoredTts(
      STORY_TTS_VOICE_ID,
      `stories/${story.slug}`,
      sentences.map((s) => s.hanzi),
    ).finally(() => {
      if (active) setGroupReady(true)
    })
    return () => {
      active = false
    }
  }, [story, sentences])

  // Preload current and next sentence audio from bucket so Play feels instant.
  React.useEffect(() => {
    if (!groupReady || !story || sentences.length === 0) return
    const group = `stories/${story.slug}`
    const currentSentence = sentences[index]
    const nextSentence = sentences[index + 1]
    if (currentSentence) preloadStoredTts(currentSentence.hanzi, STORY_TTS_VOICE_ID, group)
    if (nextSentence) preloadStoredTts(nextSentence.hanzi, STORY_TTS_VOICE_ID, group)
  }, [groupReady, story, sentences, index])

  // Save reading progress for logged-in users.
  React.useEffect(() => {
    if (!story || sentences.length === 0) return
    const currentSentence = index + 1
    const isCompleted = currentSentence >= sentences.length
    ;(async () => {
      const { data: userData } = await supa.auth.getUser()
      const userId = userData.user?.id
      if (!userId) return
      await (supa as unknown as {
        from: (t: string) => {
          upsert: (row: Record<string, unknown>, opts?: { onConflict?: string }) => Promise<unknown>
        }
      })
        .from("story_progress")
        .upsert(
          {
            user_id: userId,
            story_id: story.id,
            last_sentence_index: currentSentence,
            total_sentences: sentences.length,
            is_completed: isCompleted,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "user_id,story_id" }
        )
    })()
  }, [story, sentences.length, index, supa])

  function stopPlayback() {
    playTokenRef.current += 1
    cancelTTS()
    setIsPlaying(false)
  }

  async function playFrom(startIdx: number) {
    const token = ++playTokenRef.current
    setIsPlaying(true)
    try {
      for (let i = startIdx; i < sentences.length; i++) {
        if (playTokenRef.current !== token) return
        const target = sentences[i]
        if (!target) continue
        setIndex(i)
        const nextSentence = sentences[i + 1]
        if (nextSentence) {
          preloadStoredTts(nextSentence.hanzi, STORY_TTS_VOICE_ID, `stories/${story!.slug}`)
        }
        let failed = false
        await speakMandarin(target.hanzi, {
          rate: SPEED_OPTIONS[speedIdxRef.current] * STORY_BASE_RATE,
          voiceId: STORY_TTS_VOICE_ID,
          group: `stories/${story!.slug}`,
          onFailure: () => { failed = true },
        })
        if (failed || playTokenRef.current !== token) return
        if (i < sentences.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 100))
        }
      }
    } finally {
      if (playTokenRef.current === token) {
        setIsPlaying(false)
      }
    }
  }

  function handlePlayToggle() {
    if (isPlaying) {
      stopPlayback()
      return
    }
    void playFrom(index)
  }

  function handleStep(delta: number) {
    const next = Math.max(0, Math.min(sentences.length - 1, index + delta))
    stopPlayback()
    setIndex(next)
  }

  function handleSelectLine(i: number) {
    if (isPlaying) {
      void playFrom(i)
    } else {
      setIndex(i)
    }
  }

  function handleSpeakVocab(hanzi: string) {
    stopPlayback()
    void speakMandarin(hanzi, { rate: STORY_BASE_RATE, voiceId: STORY_TTS_VOICE_ID })
  }

  if (loading) return <PageLoader />

  if (!story || sentences.length === 0) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center gap-4 px-4 py-20 text-center">
        <h1 className="text-xl font-semibold text-foreground">
          {story ? "Isi cerita belum tersedia" : "Cerita tidak ditemukan"}
        </h1>
        <p className="text-sm text-muted-foreground">
          {story
            ? "Kalimat untuk cerita ini belum ditambahkan ke database."
            : "Cerita yang kamu cari tidak tersedia."}
        </p>
        <Link
          href="/dashboard/cerita"
          data-bottom-accent-tone="surface"
          className={buttonVariants({ variant: "outline", className: "rounded-full" })}
        >
          <ChevronLeft className="mr-1.5 h-4 w-4" />
          Kembali ke daftar cerita
        </Link>
      </div>
    )
  }

  const total = sentences.length
  const progressPct = total > 1 ? Math.round((index / (total - 1)) * 100) : 0
  const grammarNotes = Array.isArray(story.grammar_notes) ? story.grammar_notes : []
  const sizes = FONT_SIZE_CLASSES[fontSize]
  const accentBg = story.accent_color || "#5b3b1e"

  return (
    <div className="relative flex min-h-svh w-full flex-col bg-background text-foreground">
      {/* Ambient cover color overlay while TTS is playing */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 z-0 transition-opacity duration-700 ease-out ${
          isPlaying ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background: `linear-gradient(180deg, color-mix(in srgb, ${accentBg} 68%, var(--background) 32%) 0%, color-mix(in srgb, ${accentBg} 48%, var(--background) 52%) 100%)`,
        }}
      />

      {/* Top header */}
      <header
        style={
          isPlaying
            ? { backgroundColor: `color-mix(in srgb, ${accentBg} 64%, var(--background) 36%)` }
            : undefined
        }
        className={`sticky top-0 z-20 flex items-center justify-center border-b px-4 py-3.5 backdrop-blur-md transition-colors duration-500 sm:px-8 ${
          isPlaying ? "border-foreground/15" : "border-border/60 bg-background/90"
        }`}
      >
        <div className="min-w-0 text-center">
          <h1 className="truncate text-lg font-bold tracking-tight text-foreground sm:text-2xl">
            {story.title_id}
          </h1>
          <div className="mt-0.5 flex items-center justify-center">
            <span className="font-hanzi text-base font-medium text-foreground/90 sm:text-lg">
              {story.title_zh}
            </span>
          </div>
        </div>
      </header>

      {/* Main 2-column content */}
      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-6 px-4 pb-28 pt-2 sm:px-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left: lyric-style line-by-line story */}
        <section className="relative z-10 flex min-w-0 flex-col gap-1.5 py-4 lg:py-6">
          {sentences.map((s, i) => {
            const isActive = i === index
            return (
              <button
                key={s.id}
                ref={(el) => {
                  lineRefs.current[i] = el
                }}
                type="button"
                data-bottom-accent="off"
                onClick={() => handleSelectLine(i)}
                className={`group w-full cursor-pointer rounded-2xl px-4 py-3 text-left transition-all duration-500 ${
                  isActive
                    ? isPlaying
                      ? "bg-foreground/10 text-foreground ring-1 ring-foreground/15 shadow-sm backdrop-blur-xs"
                      : "bg-card text-foreground ring-1 ring-border/70 shadow-sm"
                    : isPlaying
                      ? "bg-transparent text-muted-foreground/65 hover:bg-foreground/5 hover:text-foreground/85"
                      : "bg-transparent text-muted-foreground/55 hover:bg-muted/35 hover:text-foreground/80"
                }`}
              >
                {showPinyin && s.pinyin && (
                  <p
                    className={`mb-1 font-medium leading-snug tracking-wide ${sizes.pinyin} ${
                      isActive ? "" : "opacity-45 group-hover:opacity-75"
                    }`}
                  >
                    <TonePinyin text={s.pinyin} />
                  </p>
                )}
                <p className={`font-hanzi font-medium leading-relaxed tracking-wide ${sizes.hanzi}`}>
                  {s.hanzi}
                </p>
                {showMeaning && s.translation_id && (
                  <p
                    className={`mt-1 leading-relaxed ${sizes.arti} ${
                      isActive ? "text-muted-foreground" : "text-muted-foreground/45 group-hover:text-muted-foreground/80"
                    }`}
                  >
                    {s.translation_id}
                  </p>
                )}
              </button>
            )
          })}
        </section>

        {/* Right: study panel (always visible on desktop, bottom sheet on mobile) */}
        <aside
          onClick={() => setMobilePanelOpen(false)}
          className={
            mobilePanelOpen
              ? "fixed inset-0 z-40 flex items-end bg-black/55 backdrop-blur-xs lg:sticky lg:inset-auto lg:top-24 lg:z-10 lg:block lg:self-start lg:bg-transparent lg:backdrop-blur-none"
              : "hidden lg:sticky lg:top-24 lg:z-10 lg:block lg:self-start"
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={
              isPlaying
                ? { backgroundColor: `color-mix(in srgb, ${accentBg} 56%, var(--background) 44%)` }
                : undefined
            }
            className={`flex max-h-[75dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t p-4 pb-6 shadow-2xl backdrop-blur-md transition-colors duration-500 lg:max-h-[calc(100svh-12rem)] lg:rounded-3xl lg:border lg:pb-4 lg:shadow-none ${
              isPlaying
                ? "border-foreground/15 lg:border-foreground/15 lg:bg-foreground/[0.06]!"
                : "border-border/60 bg-background lg:bg-card/80"
            }`}
          >
            <div className="mb-3 flex items-center justify-between lg:hidden">
              <span className="text-sm font-semibold text-foreground">Panel bacaan</span>
              <button
                type="button"
                data-bottom-accent="off"
                onClick={() => setMobilePanelOpen(false)}
                aria-label="Tutup panel bacaan"
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-muted text-muted-foreground transition-colors hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* Segmented tabs */}
              <div
                className={`grid grid-cols-3 gap-1 rounded-full p-1 transition-colors duration-500 ${
                  isPlaying ? "bg-background/25" : "bg-muted/70"
                }`}
              >
                {([
                  { key: "kosakata", label: "Kosakata" },
                  { key: "tata_bahasa", label: "Tata bahasa" },
                  { key: "tampilan", label: "Tampilan" },
                ] as const).map((tab) => {
                  const active = activeTab === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      data-bottom-accent="off"
                      onClick={() => setActiveTab(tab.key)}
                      className={`cursor-pointer rounded-full px-2 py-1.5 text-xs font-semibold transition-colors duration-300 ${
                        active
                          ? isPlaying
                            ? "bg-foreground/15 text-foreground shadow-sm"
                            : "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {tab.label}
                    </button>
                  )
                })}
              </div>

              {/* Tab content */}
              <div className="mt-4 flex-1 overflow-y-auto pr-1">
                {activeTab === "kosakata" && (
                  <div className="space-y-4">
                    {vocabLoading ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">Memuat kosakata...</p>
                    ) : !vocab || (vocab.sameLevel.length === 0 && vocab.aboveLevel.length === 0) ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        Kosakata belum tersedia untuk cerita ini.
                      </p>
                    ) : (
                      <>
                        {vocab.sameLevel.length > 0 && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between text-xs font-semibold text-foreground/90">
                              <span>{vocab.hskLevel > 1 ? `Kosakata HSK 1–${vocab.hskLevel}` : "Kosakata HSK 1"}</span>
                              <span className="tabular-nums text-muted-foreground">
                                {vocab.sameLevel.length} kata
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              {vocab.sameLevel.map((item) => (
                                <button
                                  key={`same-${item.hanzi}`}
                                  type="button"
                                  data-bottom-accent="off"
                                  onClick={() => handleSpeakVocab(item.hanzi)}
                                  aria-label={`Putar ${item.hanzi}`}
                                  className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors duration-500 active:scale-[0.99] ${
                                    isPlaying
                                      ? "border-foreground/10 bg-background/20 hover:border-foreground/25 hover:bg-background/35"
                                      : "border-border/50 bg-background/60 hover:border-primary/40 hover:bg-muted/40"
                                  }`}
                                >
                                  <span className="w-12 shrink-0 font-hanzi text-base font-semibold text-foreground">
                                    {item.hanzi}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    {item.pinyin && (
                                      <p className="truncate text-xs">
                                        <TonePinyin text={item.pinyin} />
                                      </p>
                                    )}
                                    {item.arti && (
                                      <p className="truncate text-xs text-muted-foreground">{item.arti}</p>
                                    )}
                                  </div>
                                  <Badge
                                    variant="outline"
                                    className={`shrink-0 px-1.5 py-0 text-[10px] font-semibold ${
                                      (item.hsk_level ?? vocab.hskLevel) === vocab.hskLevel
                                        ? "border-primary/30 bg-primary/10 text-primary"
                                        : "border-border/70 bg-muted/60 text-muted-foreground"
                                    }`}
                                  >
                                    HSK {item.hsk_level ?? vocab.hskLevel}
                                  </Badge>
                                </button>
                              ))}
                            </div>
                          </div>
                        )}

                        {vocab.aboveLevel.length > 0 && (
                          <div className="space-y-2 pt-2">
                            <div className="flex items-center justify-between text-xs font-semibold text-foreground/90">
                              <span>Di atas HSK {vocab.hskLevel}</span>
                              <span className="tabular-nums text-muted-foreground">
                                {vocab.aboveLevel.length} kata
                              </span>
                            </div>
                            <div className="space-y-1.5">
                              {vocab.aboveLevel.map((item) => (
                                <button
                                  key={`above-${item.hanzi}`}
                                  type="button"
                                  data-bottom-accent="off"
                                  onClick={() => handleSpeakVocab(item.hanzi)}
                                  aria-label={`Putar ${item.hanzi}`}
                                  className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left transition-colors duration-500 active:scale-[0.99] ${
                                    isPlaying
                                      ? "border-foreground/10 bg-background/20 hover:border-foreground/25 hover:bg-background/35"
                                      : "border-border/50 bg-background/60 hover:border-primary/40 hover:bg-muted/40"
                                  }`}
                                >
                                  <span className="w-12 shrink-0 font-hanzi text-base font-semibold text-foreground">
                                    {item.hanzi}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    {item.pinyin && (
                                      <p className="truncate text-xs">
                                        <TonePinyin text={item.pinyin} />
                                      </p>
                                    )}
                                    {item.arti && (
                                      <p className="truncate text-xs text-muted-foreground">{item.arti}</p>
                                    )}
                                  </div>
                                  {item.hsk_level && (
                                    <Badge variant="outline" className="shrink-0 border-amber-500/30 bg-amber-500/10 px-1.5 py-0 text-[10px] font-semibold text-amber-400">
                                      HSK {item.hsk_level}
                                    </Badge>
                                  )}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {activeTab === "tata_bahasa" && (
                  <div className="space-y-2">
                    {grammarNotes.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        Belum ada catatan tata bahasa untuk cerita ini.
                      </p>
                    ) : (
                      grammarNotes.map((note, idx) => {
                        const isOpen = openGrammarIdx === idx
                        return (
                          <div
                            key={`${note.pattern}-${idx}`}
                            className={`overflow-hidden rounded-2xl border transition-colors duration-500 ${
                              isPlaying ? "border-foreground/10 bg-background/20" : "border-border/50 bg-background/60"
                            }`}
                          >
                            <button
                              type="button"
                              data-bottom-accent="off"
                              onClick={() => setOpenGrammarIdx(isOpen ? null : idx)}
                              className={`flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors ${
                                isPlaying ? "hover:bg-background/20" : "hover:bg-muted/40"
                              }`}
                            >
                              <div className="min-w-0">
                                <span className="font-hanzi text-sm font-semibold text-foreground">
                                  {note.pattern}
                                </span>
                                <p className="mt-0.5 text-[11px] text-muted-foreground">{note.meaning_id}</p>
                              </div>
                              <ChevronDown
                                className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                                  isOpen ? "rotate-180" : ""
                                }`}
                              />
                            </button>
                            {isOpen && (note.explanation_id || note.story_example || note.example) && (
                              <div
                                className={`space-y-2 border-t px-3 py-2.5 text-xs ${
                                  isPlaying ? "border-foreground/10" : "border-border/40"
                                }`}
                              >
                                {note.explanation_id && (
                                  <p className="leading-relaxed text-muted-foreground">{note.explanation_id}</p>
                                )}
                                {note.story_example ? (
                                  <div
                                    className={`rounded-xl p-2.5 space-y-0.5 ${
                                      isPlaying ? "bg-background/20" : "bg-muted/40"
                                    }`}
                                  >
                                    <p className="font-hanzi text-sm text-foreground">
                                      {note.story_example.zh}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground">
                                      {note.story_example.id}
                                    </p>
                                  </div>
                                ) : note.example ? (
                                  <p
                                    className={`rounded-xl p-2.5 font-hanzi text-sm text-foreground ${
                                      isPlaying ? "bg-background/20" : "bg-muted/40"
                                    }`}
                                  >
                                    {note.example}
                                  </p>
                                ) : null}
                              </div>
                            )}
                          </div>
                        )
                      })
                    )}
                  </div>
                )}

                {activeTab === "tampilan" && (
                  <div className="space-y-4 py-1 text-xs">
                    <div className="space-y-2">
                      <p className="font-semibold text-foreground/90">Ukuran teks</p>
                      <div className="grid grid-cols-3 gap-2">
                        {([
                          { key: "sm", ariaLabel: "Ukuran teks kecil", sizeClass: "text-sm" },
                          { key: "md", ariaLabel: "Ukuran teks sedang", sizeClass: "text-lg" },
                          { key: "lg", ariaLabel: "Ukuran teks besar", sizeClass: "text-2xl" },
                        ] as const).map((opt) => (
                          <button
                            key={opt.key}
                            type="button"
                            data-bottom-accent="off"
                            aria-label={opt.ariaLabel}
                            aria-pressed={fontSize === opt.key}
                            onClick={() => setFontSize(opt.key)}
                            className={`flex h-11 cursor-pointer items-center justify-center rounded-xl border font-hanzi font-semibold transition-colors duration-500 ${opt.sizeClass} ${
                              fontSize === opt.key
                                ? "border-primary bg-primary/15 text-primary"
                                : isPlaying
                                  ? "border-foreground/15 bg-background/20 text-muted-foreground hover:text-foreground"
                                  : "border-border/60 bg-muted/40 text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            好
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-border/50 pt-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showPinyin}
                        data-bottom-accent="off"
                        onClick={() => setShowPinyin((v) => !v)}
                        className="flex w-full cursor-pointer items-center justify-between py-1.5 text-left"
                      >
                        <span className="text-foreground/85">Pinyin</span>
                        <span
                          className={`flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                            showPinyin ? "bg-primary" : "bg-muted"
                          }`}
                        >
                          <span
                            className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                              showPinyin ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </span>
                      </button>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={showMeaning}
                        data-bottom-accent="off"
                        onClick={() => setShowMeaning((v) => !v)}
                        className="flex w-full cursor-pointer items-center justify-between py-1.5 text-left"
                      >
                        <span className="text-foreground/85">Arti</span>
                        <span
                          className={`flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                            showMeaning ? "bg-primary" : "bg-muted"
                          }`}
                        >
                          <span
                            className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${
                              showMeaning ? "translate-x-4" : "translate-x-0"
                            }`}
                          />
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </aside>
      </main>

      {/* Bottom sticky player bar */}
      <footer
        style={
          isPlaying
            ? { backgroundColor: `color-mix(in srgb, ${accentBg} 52%, var(--background) 48%)` }
            : undefined
        }
        className={`fixed bottom-0 left-0 right-0 z-30 border-t backdrop-blur-md transition-colors duration-500 lg:left-[var(--sidebar-width,0px)] ${
          isPlaying ? "border-foreground/15" : "border-border/60 bg-background/90"
        }`}
      >
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-2.5 px-4 pb-3.5 pt-2.5 sm:px-6">
          {/* Progress track */}
          <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            {/* Left: cover + sentence counter + speed */}
            <div className="flex min-w-0 items-center gap-2.5">
              {story.cover_url && (
                <Image
                  src={story.cover_url}
                  alt={story.title_id}
                  width={28}
                  height={36}
                  unoptimized
                  className="hidden h-9 w-7 rounded-[3px] object-cover shadow sm:block"
                />
              )}
              <span className="truncate text-xs font-medium tabular-nums text-foreground/90">
                Kalimat {index + 1} dari {total}
              </span>
              <button
                type="button"
                data-bottom-accent="off"
                onClick={() => setSpeedIdx((i) => (i + 1) % SPEED_OPTIONS.length)}
                className="cursor-pointer rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-muted-foreground transition-colors hover:text-foreground"
                title="Ubah kecepatan suara"
              >
                {SPEED_OPTIONS[speedIdx]}x
              </button>
            </div>

            {/* Center: Prev / Play / Next */}
            <div className="flex items-center gap-3">
              <button
                type="button"
                data-bottom-accent="off"
                disabled={index === 0}
                onClick={() => handleStep(-1)}
                aria-label="Kalimat sebelumnya"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>
              <button
                type="button"
                data-bottom-accent="off"
                onClick={handlePlayToggle}
                aria-label={isPlaying ? "Hentikan audio" : "Putar audio kalimat"}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform hover:scale-105 active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="h-5 w-5 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-5 w-5 fill-current" />
                )}
              </button>
              <button
                type="button"
                data-bottom-accent="off"
                disabled={index >= total - 1}
                onClick={() => handleStep(1)}
                aria-label="Kalimat berikutnya"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                data-bottom-accent="off"
                onClick={() => setMobilePanelOpen((v) => !v)}
                aria-expanded={mobilePanelOpen}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:text-foreground lg:hidden"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Panel</span>
              </button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  )
}
