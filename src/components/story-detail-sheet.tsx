"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { BookOpen, ChevronDown, Heart, Loader2, Share2, X } from "lucide-react"
import { TonePinyin } from "@/components/tone-pinyin"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { useSupabase } from "@/hooks/use-supabase"
import { initGlobalSearchCache, segmentSentenceByPinyin } from "@/lib/hanzi-segmentation"
import { speakMandarin } from "@/lib/tts"
import type { StoryMetadata } from "@/lib/stories"

type StoryVocabItem = {
  hanzi: string
  pinyin: string
  arti: string
  hsk_level: number | null
}

type StoryVocabData = {
  hskLevel: number
  sentenceCount: number
  sameLevel: StoryVocabItem[]
  aboveLevel: StoryVocabItem[]
}

export function useStoryVocab(story: Pick<StoryMetadata, "id" | "hsk_level"> | null) {
  const supa = useSupabase()
  const [data, setData] = React.useState<StoryVocabData | null>(null)
  const [loading, setLoading] = React.useState(false)

  React.useEffect(() => {
    if (!story) {
      setData(null)
      setLoading(false)
      return
    }
    let active = true
    setLoading(true)
    setData(null)

    ;(async () => {
      try {
        const [{ data: sentenceRows }] = await Promise.all([
          (supa as unknown as {
            from: (t: string) => {
              select: (c: string) => {
                eq: (k: string, v: string) => {
                  order: (c2: string) => Promise<{
                    data: Array<{ hanzi: string; pinyin: string | null; translation_id: string }> | null
                  }>
                }
              }
            }
          })
            .from("story_sentences")
            .select("hanzi, pinyin, translation_id")
            .eq("story_id", story.id)
            .order("order_index"),
          initGlobalSearchCache(),
        ])

        if (!active) return
        const sentences = sentenceRows ?? []
        if (sentences.length === 0) {
          setData({ hskLevel: story.hsk_level, sentenceCount: 0, sameLevel: [], aboveLevel: [] })
          setLoading(false)
          return
        }

        const seen = new Set<string>()
        const sameLevel: StoryVocabItem[] = []
        const aboveLevel: StoryVocabItem[] = []

        for (const s of sentences) {
          const segments = segmentSentenceByPinyin(s.hanzi, s.pinyin, s.translation_id)
          for (const seg of segments) {
            if (!seg.found || seg.isPunct || seg.source !== "hsk") continue
            const hanzi = seg.hanzi.trim()
            if (!hanzi || seen.has(hanzi)) continue
            seen.add(hanzi)

            const item: StoryVocabItem = {
              hanzi,
              pinyin: (seg.pinyin ?? "").trim(),
              arti: (seg.arti ?? "").trim(),
              hsk_level: seg.hsk ?? null,
            }
            if (item.hsk_level !== null && item.hsk_level > story.hsk_level) {
              aboveLevel.push(item)
            } else {
              sameLevel.push(item)
            }
          }
        }

        aboveLevel.sort((a, b) => (a.hsk_level ?? 99) - (b.hsk_level ?? 99))
        setData({ hskLevel: story.hsk_level, sentenceCount: sentences.length, sameLevel, aboveLevel })
      } catch {
        if (!active) return
        setData(null)
      } finally {
        if (active) setLoading(false)
      }
    })()

    return () => {
      active = false
    }
  }, [story?.id, story?.hsk_level, supa])

  return { data, loading }
}

function VocabGroup({
  title,
  items,
  storyHskLevel,
  isAbove = false,
}: {
  title: string
  items: StoryVocabItem[]
  storyHskLevel: number
  isAbove?: boolean
}) {
  if (items.length === 0) return null
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <span className="text-[11px] tabular-nums text-muted-foreground">{items.length} kata</span>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {items.map((item) => {
          const badgeClass = isAbove
            ? "border-amber-500/30 bg-amber-500/10 text-amber-400"
            : item.hsk_level === storyHskLevel
              ? "border-primary/30 bg-primary/10 text-primary"
              : "border-border/70 bg-muted/60 text-muted-foreground"
          return (
            <button
              key={`${item.hanzi}-${item.hsk_level ?? "x"}`}
              type="button"
              data-bottom-accent="off"
              onClick={() => void speakMandarin(item.hanzi)}
              aria-label={`Putar audio ${item.hanzi}`}
              className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-border/50 bg-card/60 px-2.5 py-2 text-left transition-colors hover:border-primary/40 hover:bg-muted/40 active:scale-[0.99]"
            >
              <div className="min-w-0 flex-1">
                <span className="block font-hanzi text-base font-semibold leading-tight text-foreground">
                  {item.hanzi}
                </span>
                {item.pinyin && (
                  <p className="mt-0.5 text-xs leading-tight">
                    <TonePinyin text={item.pinyin} />
                  </p>
                )}
                {item.arti && (
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.arti}</p>
                )}
              </div>
              {item.hsk_level != null && (
                <Badge variant="outline" className={`shrink-0 px-1.5 py-0 text-[10px] font-semibold ${badgeClass}`}>
                  HSK {item.hsk_level}
                </Badge>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function StoryVocabSection({
  data,
  loading,
}: {
  data: StoryVocabData | null
  loading: boolean
}) {
  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-border/50 bg-card/60 p-4 text-xs text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
        Memuat kosakata cerita...
      </div>
    )
  }

  if (!data || data.sentenceCount === 0) {
    return (
      <div className="rounded-xl border border-border/50 bg-card/60 p-4 text-xs text-muted-foreground">
        Belum ada kalimat untuk cerita ini sehingga kosakata belum tersedia.
      </div>
    )
  }

  if (data.sameLevel.length === 0 && data.aboveLevel.length === 0) {
    return (
      <div className="rounded-xl border border-border/50 bg-card/60 p-4 text-xs text-muted-foreground">
        Belum ada kosakata yang cocok dengan kamus flashcard.
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <VocabGroup
        title={data.hskLevel > 1 ? `Kosakata HSK 1–${data.hskLevel}` : "Kosakata HSK 1"}
        items={data.sameLevel}
        storyHskLevel={data.hskLevel}
      />
      <VocabGroup
        title={`Di atas HSK ${data.hskLevel}`}
        items={data.aboveLevel}
        storyHskLevel={data.hskLevel}
        isAbove
      />
    </div>
  )
}

type StoryDetailSheetProps = {
  story: StoryMetadata | null
  liked?: boolean
  onToggleFavorite?: (story: StoryMetadata, e: React.MouseEvent) => void
  onClose: () => void
}

export function StoryDetailSheet({
  story,
  liked = false,
  onToggleFavorite,
  onClose,
}: StoryDetailSheetProps) {
  const [openGrammarIdx, setOpenGrammarIdx] = React.useState<number | null>(null)
  const [copied, setCopied] = React.useState(false)
  const { data: vocab, loading: vocabLoading } = useStoryVocab(story)
  const hasSentences = (vocab?.sentenceCount ?? 0) > 0

  React.useEffect(() => {
    setOpenGrammarIdx(null)
    setCopied(false)
  }, [story?.id])

  React.useEffect(() => {
    if (!story) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [story, onClose])

  if (!story) return null

  const accentBg = story.accent_color || "#5b3b1e"
  const grammarNotes = Array.isArray(story.grammar_notes) ? story.grammar_notes : []
  const tags = Array.isArray(story.tags) ? story.tags : []

  async function handleShare() {
    if (!story) return
    try {
      const url = `${window.location.origin}/dashboard/cerita/${story.slug}`
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Ignore clipboard errors.
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/55 backdrop-blur-sm animate-in fade-in-0 duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={story.title_id}
    >
      <div
        className="relative flex h-[86dvh] w-full flex-col overflow-hidden rounded-t-2xl border-t border-border/60 bg-background shadow-2xl animate-in slide-in-from-bottom-6 duration-200 sm:h-[95dvh] sm:max-w-2xl lg:max-w-3xl sm:rounded-none sm:rounded-tl-3xl sm:border-l sm:border-t sm:slide-in-from-right-8"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="pointer-events-none absolute inset-x-0 top-2 z-20 flex justify-center sm:hidden">
          <span className="h-1 w-10 rounded-full bg-white/35" />
        </div>

        {/* Close button */}
        <button
          type="button"
          data-bottom-accent="off"
          onClick={onClose}
          aria-label="Tutup detail cerita"
          className="absolute right-4 top-4 z-20 flex h-8 w-8 items-center justify-center rounded-full bg-black/30 text-white/90 backdrop-blur-sm transition-colors hover:bg-black/50 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto">
          {/* Hero banner */}
          <div
            className="px-5 pb-12 pt-8 sm:px-6 sm:pt-7"
            style={{
              background: `linear-gradient(180deg, ${accentBg} 0%, color-mix(in srgb, ${accentBg} 65%, #0b1117 35%) 100%)`,
            }}
          >
            <div className="flex items-start gap-4 sm:gap-5">
              {/* Cover with spine crease + 3D thickness on hover / tap hold */}
              <div className="group relative w-28 shrink-0 cursor-pointer [perspective:900px] sm:w-32">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-[3px] right-0 w-2.5 translate-x-0 rounded-r-[2px] bg-[repeating-linear-gradient(90deg,#f5f0e6_0px,#f5f0e6_1.5px,#d6cec0_1.5px,#d6cec0_3px)] opacity-0 shadow-md transition-[transform,opacity] duration-300 ease-out group-hover:translate-x-2 group-hover:opacity-100 group-active:translate-x-2 group-active:opacity-100"
                />
                <div className="relative origin-left overflow-hidden rounded-[4px] rounded-l-[2px] border border-white/15 bg-black/20 shadow-[4px_10px_24px_rgba(0,0,0,0.45)] transition-[transform,box-shadow] duration-300 ease-out group-hover:[transform:rotateY(-12deg)] group-hover:shadow-[8px_14px_28px_rgba(0,0,0,0.55)] group-active:[transform:rotateY(-12deg)] group-active:shadow-[8px_14px_28px_rgba(0,0,0,0.55)]">
                  <div className="relative aspect-[3/4] w-full">
                    {story.cover_url ? (
                      <Image
                        src={story.cover_url}
                        alt={story.title_id}
                        fill
                        sizes="160px"
                        unoptimized
                        priority
                        draggable={false}
                        className="object-cover object-center"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center p-2 text-center font-hanzi text-base font-bold text-white">
                        {story.title_zh}
                      </div>
                    )}
                  </div>
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 w-3.5 bg-[linear-gradient(90deg,rgba(255,255,255,0.22)_0%,rgba(0,0,0,0.3)_30%,rgba(255,255,255,0.16)_52%,rgba(0,0,0,0.1)_72%,transparent_100%)]"
                  />
                  <span className="pointer-events-none absolute right-1.5 top-1.5 rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-white/90 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-0 group-active:opacity-0">
                    HSK {story.hsk_level}
                  </span>
                </div>
              </div>

              {/* Meta */}
              <div className="min-w-0 flex-1 space-y-2.5 pr-6 pt-1">
                <div>
                  <h2 className="text-xl font-bold leading-snug tracking-tight text-white sm:text-2xl">
                    {story.title_id}
                  </h2>
                  <p className="mt-0.5 font-hanzi text-sm text-white/90 sm:text-base">
                    {story.title_zh}
                  </p>
                  {story.author && (
                    <p className="mt-0.5 text-xs text-white/75">{story.author}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                    {story.category}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/25 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                    <BookOpen className="h-3 w-3" aria-hidden="true" />
                    Sekali duduk
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    data-bottom-accent="off"
                    aria-pressed={liked}
                    onClick={(e) => onToggleFavorite?.(story, e)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                      liked
                        ? "border-rose-400/50 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30"
                        : "border-white/20 bg-white/10 text-white/90 hover:bg-white/20"
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${liked ? "fill-rose-400 text-rose-400" : ""}`} aria-hidden="true" />
                    <span className="tabular-nums">Favorit {story.favorite_count}</span>
                  </button>
                  <button
                    type="button"
                    data-bottom-accent="off"
                    onClick={() => void handleShare()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-medium text-white/90 transition-colors hover:bg-white/20"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {copied ? "Disalin" : "Bagikan"}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Content */}
          <div className="relative z-10 -mt-6 space-y-6 rounded-tl-3xl bg-background p-5 pt-6 sm:p-6 sm:pt-7">
            {(story.synopsis_lead || story.synopsis_body || tags.length > 0) && (
              <section className="space-y-2.5">
                {story.synopsis_lead && (
                  <p className="text-base font-semibold leading-relaxed text-foreground">
                    {story.synopsis_lead}
                  </p>
                )}
                {story.synopsis_body && (
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {story.synopsis_body}
                  </p>
                )}
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-border/60 bg-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-foreground/85"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            )}

            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">Kosakata di cerita ini</h3>
                {hasSentences && (
                  <span className="text-[11px] tabular-nums text-muted-foreground">
                    {vocab!.sentenceCount} kalimat
                  </span>
                )}
              </div>
              <StoryVocabSection data={vocab} loading={vocabLoading} />
            </section>

            <section className="space-y-2.5">
              <h3 className="text-sm font-semibold text-foreground">Tata bahasa</h3>
              {grammarNotes.length === 0 ? (
                <div className="rounded-xl border border-border/50 bg-card/60 p-4 text-xs text-muted-foreground">
                  Belum ada catatan tata bahasa untuk cerita ini.
                </div>
              ) : (
                <div className="space-y-2">
                  {grammarNotes.map((note, idx) => {
                    const isOpen = openGrammarIdx === idx
                    return (
                      <div
                        key={`${note.pattern}-${idx}`}
                        className="overflow-hidden rounded-xl border border-border/50 bg-card/60"
                      >
                        <button
                          type="button"
                          data-bottom-accent="off"
                          onClick={() => setOpenGrammarIdx(isOpen ? null : idx)}
                          className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40"
                        >
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-hanzi text-sm font-semibold text-foreground">
                                {note.pattern}
                              </span>
                              {note.hsk_level && (
                                <Badge variant="outline" className="border-primary/30 bg-primary/10 px-1.5 py-0 text-[10px] text-primary">
                                  HSK {note.hsk_level}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-muted-foreground">{note.meaning_id}</p>
                          </div>
                          <ChevronDown
                            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${
                              isOpen ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                        {isOpen && (note.explanation_id || note.story_example || note.example) && (
                          <div className="space-y-3 border-t border-border/40 px-3.5 py-3">
                            {note.explanation_id && (
                              <p className="text-xs leading-relaxed text-muted-foreground">
                                {note.explanation_id}
                              </p>
                            )}
                            {note.story_example ? (
                              <div className="rounded-lg border border-border/40 bg-muted/25 p-3 space-y-1">
                                <p className="text-[11px] font-medium text-muted-foreground">Di cerita ini</p>
                                <p className="font-hanzi text-sm text-foreground">
                                  {note.story_example.highlight && note.story_example.zh.includes(note.story_example.highlight) ? (
                                    <>
                                      {note.story_example.zh.split(note.story_example.highlight)[0]}
                                      <span className="font-semibold text-primary">
                                        {note.story_example.highlight}
                                      </span>
                                      {note.story_example.zh.split(note.story_example.highlight).slice(1).join(note.story_example.highlight)}
                                    </>
                                  ) : (
                                    note.story_example.zh
                                  )}
                                </p>
                                <p className="text-xs text-muted-foreground">{note.story_example.id}</p>
                              </div>
                            ) : note.example ? (
                              <div className="rounded-lg border border-border/40 bg-muted/25 p-3 text-sm font-hanzi text-foreground/90">
                                {note.example}
                              </div>
                            ) : null}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}
            </section>

            {story.attribution && (
              <p className="border-t border-border/40 pt-4 text-[11px] text-muted-foreground">
                {story.attribution}
              </p>
            )}
          </div>
        </div>

        {/* Sticky bottom CTA */}
        <div className="border-t border-border/50 bg-background/95 p-4 backdrop-blur-sm">
          {hasSentences ? (
            <Link
              href={`/dashboard/cerita/${story.slug}/baca`}
              onClick={onClose}
              className={buttonVariants({ className: "h-11 w-full rounded-full font-semibold" })}
            >
              Mulai membaca
            </Link>
          ) : (
            <Button
              type="button"
              disabled
              className="h-11 w-full rounded-full font-semibold"
              title="Mode baca segera hadir"
            >
              {vocabLoading ? "Memuat cerita..." : "Mulai membaca (Segera hadir)"}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}
