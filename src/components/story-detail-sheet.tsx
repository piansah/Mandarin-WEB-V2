"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { BookOpen, ChevronDown, Heart, Loader2, Share2, X } from "lucide-react"
import { TonePinyin } from "@/components/tone-pinyin"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import ReadingMorphCard from "@/components/ui/reading-morph-card"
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
  gridClassName = "grid-cols-2 gap-2 sm:grid-cols-4",
}: {
  title: string
  items: StoryVocabItem[]
  storyHskLevel: number
  isAbove?: boolean
  gridClassName?: string
}) {
  if (items.length === 0) return null
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{title}</p>
        <span className="text-[11px] tabular-nums text-muted-foreground">{items.length} kata</span>
      </div>
      <div className={`grid ${gridClassName}`}>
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
  gridClassName,
}: {
  data: StoryVocabData | null
  loading: boolean
  gridClassName?: string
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
        gridClassName={gridClassName}
      />
      <VocabGroup
        title={`Di atas HSK ${data.hskLevel}`}
        items={data.aboveLevel}
        storyHskLevel={data.hskLevel}
        gridClassName={gridClassName}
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
  const router = useRouter()
  const [activeTab, setActiveTab] = React.useState<"tata_bahasa" | "kosakata">("tata_bahasa")
  const [openGrammarIdx, setOpenGrammarIdx] = React.useState<number | null>(null)
  const [copied, setCopied] = React.useState(false)
  const [dragY, setDragY] = React.useState(0)
  const [isDragging, setIsDragging] = React.useState(false)
  const [entered, setEntered] = React.useState(false)
  const [closing, setClosing] = React.useState(false)
  const scrollRef = React.useRef<HTMLDivElement>(null)
  const dragRef = React.useRef({ active: false, startY: 0, startTime: 0, latestDy: 0 })
  const closeTimerRef = React.useRef<number | null>(null)
  const { data: vocab, loading: vocabLoading } = useStoryVocab(story)
  const hasSentences = (vocab?.sentenceCount ?? 0) > 0

  const closeWithAnimation = React.useCallback(() => {
    if (closing) return
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setClosing(true)
      setIsDragging(false)
      setDragY(window.innerHeight)
      closeTimerRef.current = window.setTimeout(() => {
        onClose()
      }, 260)
      return
    }
    onClose()
  }, [closing, onClose])

  React.useEffect(() => {
    setActiveTab("tata_bahasa")
    setOpenGrammarIdx(null)
    setCopied(false)
    setDragY(0)
    setIsDragging(false)
    setClosing(false)
    setEntered(false)
    if (!story) return
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setEntered(true))
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    }
  }, [story?.id])

  React.useEffect(() => {
    if (!story) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeWithAnimation()
    }
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = "hidden"
    window.addEventListener("keydown", onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener("keydown", onKeyDown)
    }
  }, [story, closeWithAnimation])

  const handlePointerStart = (e: React.PointerEvent) => {
    if (closing || typeof window === "undefined" || window.innerWidth >= 1024) return
    if (e.pointerType === "mouse" && e.button !== 0) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    dragRef.current = {
      active: true,
      startY: e.clientY,
      startTime: Date.now(),
      latestDy: 0,
    }
  }

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragRef.current.active || closing) return
    const dy = e.clientY - dragRef.current.startY
    if (dy <= 0) {
      dragRef.current.latestDy = 0
      setIsDragging(false)
      setDragY(0)
      return
    }
    dragRef.current.latestDy = dy
    setIsDragging(true)
    setDragY(dy)
  }

  const handleTouchStart = (e: React.TouchEvent, fromHandle = false) => {
    if (closing || typeof window === "undefined" || window.innerWidth >= 1024) return
    if (e.touches.length !== 1) return
    const atTop = fromHandle || (scrollRef.current?.scrollTop ?? 0) <= 0
    if (!atTop) {
      dragRef.current.active = false
      return
    }
    dragRef.current = {
      active: true,
      startY: e.touches[0].clientY,
      startTime: Date.now(),
      latestDy: 0,
    }
  }

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!dragRef.current.active || closing) return
    if ((scrollRef.current?.scrollTop ?? 0) > 0 && dragRef.current.latestDy <= 0) {
      dragRef.current.active = false
      return
    }
    const dy = e.touches[0].clientY - dragRef.current.startY
    if (dy <= 0) {
      dragRef.current.latestDy = 0
      setIsDragging(false)
      setDragY(0)
      return
    }
    dragRef.current.latestDy = dy
    setIsDragging(true)
    setDragY(dy)
  }

  const handleTouchEnd = () => {
    if (!dragRef.current.active || closing) return
    const dy = dragRef.current.latestDy
    const elapsed = Math.max(1, Date.now() - dragRef.current.startTime)
    const velocity = dy / elapsed
    dragRef.current.active = false
    dragRef.current.latestDy = 0
    setIsDragging(false)
    if (dy > 110 || (dy > 45 && velocity > 0.55)) {
      closeWithAnimation()
    } else {
      setDragY(0)
    }
  }

  if (!story) return null

  const accentBg = story.accent_color || "#5b3b1e"
  const grammarNotes = Array.isArray(story.grammar_notes) ? story.grammar_notes : []
  const tags = Array.isArray(story.tags) ? story.tags : []
  const totalVocab = vocab ? vocab.sameLevel.length + vocab.aboveLevel.length : 0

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
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm transition-opacity duration-250 lg:items-center lg:p-6"
      style={{
        opacity: closing ? 0 : entered ? Math.max(0.2, 1 - dragY / 420) : 0,
      }}
      onClick={closeWithAnimation}
      role="dialog"
      aria-modal="true"
      aria-label={story.title_id}
    >
      <div
        className="relative flex h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-border/60 bg-background shadow-2xl lg:!transform-none lg:h-[min(86dvh,740px)] lg:max-w-5xl lg:flex-row lg:rounded-3xl lg:border"
        style={{
          transform: !entered ? "translate3d(0,100%,0)" : `translate3d(0,${dragY}px,0)`,
          transition: isDragging
            ? "none"
            : closing
              ? "transform 260ms cubic-bezier(0.32, 0.72, 0, 1)"
              : "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)",
          willChange: "transform",
        }}
        onClick={(e) => e.stopPropagation()}
        onTouchStart={(e) => handleTouchStart(e, false)}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {/* Mobile grab handle */}
        <div
          className="absolute inset-x-0 top-0 z-20 flex h-8 cursor-grab touch-none select-none items-center justify-center active:cursor-grabbing lg:hidden"
          onPointerDown={handlePointerStart}
          onPointerMove={handlePointerMove}
          onPointerUp={handleTouchEnd}
          onPointerCancel={handleTouchEnd}
        >
          <span className="h-1.5 w-12 rounded-full bg-foreground/25 dark:bg-white/40" />
        </div>

        {/* Scrollable wrapper on mobile; pinned 2-col layout on desktop */}
        <div ref={scrollRef} className="flex flex-1 flex-col overflow-y-auto overscroll-y-contain lg:flex-row lg:overflow-hidden">
          {/* Left column: ReadingMorphCard + action bar */}
          <div
            className="flex flex-col gap-3 p-4 pb-3 pt-7 lg:w-[390px] lg:shrink-0 lg:border-r lg:border-border/50 lg:p-5 lg:pt-5 xl:w-[420px]"
            style={{
              background: `linear-gradient(180deg, color-mix(in srgb, ${accentBg} 18%, var(--background) 82%) 0%, var(--background) 60%)`,
            }}
          >
            <div className="h-[380px] sm:h-[420px] lg:min-h-0 lg:flex-1">
              <ReadingMorphCard
                key={story.id}
                title={story.title_id}
                author={story.author ? `${story.title_zh} · ${story.author}` : story.title_zh}
                synopsis={story.synopsis_lead || story.synopsis_body || ""}
                scenes={story.cover_url ? [{ src: story.cover_url, alt: story.title_id }] : []}
                accentColor={accentBg}
                stats={[
                  { value: `HSK ${story.hsk_level}`, label: "Level" },
                  { value: hasSentences ? String(vocab!.sentenceCount) : "—", label: "Kalimat" },
                  { value: vocab ? String(totalVocab) : "—", label: "Kosakata" },
                  { value: story.category, label: "Genre", restOnly: true },
                ]}
                resumeLabel={hasSentences ? "Mulai membaca" : vocabLoading ? "Memuat..." : "Segera hadir"}
                resumeDisabled={!hasSentences}
                onResume={() => {
                  if (!hasSentences) return
                  onClose()
                  router.push(`/dashboard/cerita/${story.slug}/baca`)
                }}
                width="100%"
                height="100%"
                fontHref={null}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/70 px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
                <BookOpen className="h-3 w-3" aria-hidden="true" />
                Sekali duduk
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-bottom-accent="off"
                  aria-pressed={liked}
                  onClick={(e) => onToggleFavorite?.(story, e)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium transition-colors ${
                    liked
                      ? "border-rose-500/40 bg-rose-500/15 text-rose-400 hover:bg-rose-500/25"
                      : "border-border/70 bg-card/70 text-foreground/85 hover:bg-muted/60"
                  }`}
                >
                  <Heart className={`h-3.5 w-3.5 ${liked ? "fill-rose-400 text-rose-400" : ""}`} aria-hidden="true" />
                  <span className="tabular-nums">Favorit {story.favorite_count}</span>
                </button>
                <button
                  type="button"
                  data-bottom-accent="off"
                  onClick={() => void handleShare()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border/70 bg-card/70 px-3 py-1 text-[11px] font-medium text-foreground/85 transition-colors hover:bg-muted/60"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {copied ? "Disalin" : "Bagikan"}
                </button>
              </div>
            </div>
          </div>

          {/* Right column: header tabs + synopsis + content */}
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border/50 bg-background/95 px-4 py-3 backdrop-blur-sm lg:px-5 lg:py-3.5">
              <div
                role="tablist"
                aria-label="Detail cerita"
                className="inline-flex items-center gap-1 rounded-full bg-muted/70 p-1"
              >
                {([
                  { key: "tata_bahasa", label: "Tata bahasa", count: grammarNotes.length },
                  { key: "kosakata", label: "Kosakata", count: vocab ? totalVocab : null },
                ] as const).map((tab) => {
                  const active = activeTab === tab.key
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      data-bottom-accent="off"
                      onClick={() => setActiveTab(tab.key)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>{tab.label}</span>
                      {tab.count !== null && (
                        <span className="tabular-nums text-[11px] font-medium text-muted-foreground">
                          {tab.count}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              <button
                type="button"
                data-bottom-accent="off"
                onClick={onClose}
                aria-label="Tutup detail cerita"
                className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-border/60 bg-card/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:flex"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 p-4 lg:overflow-y-auto lg:p-5">
              {(story.synopsis_lead || story.synopsis_body || tags.length > 0) && (
                <section className="space-y-2 border-b border-border/40 pb-4">
                  {story.synopsis_lead && (
                    <p className="text-sm font-semibold leading-relaxed text-foreground sm:text-base">
                      {story.synopsis_lead}
                    </p>
                  )}
                  {story.synopsis_body && (
                    <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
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

              {activeTab === "tata_bahasa" ? (
                <section className="space-y-2.5" role="tabpanel">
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
                              className="flex w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted/40"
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
                                  <div className="space-y-1 rounded-lg border border-border/40 bg-muted/25 p-3">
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
                                  <div className="rounded-lg border border-border/40 bg-muted/25 p-3 font-hanzi text-sm text-foreground/90">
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
              ) : (
                <section className="space-y-2.5" role="tabpanel">
                  <StoryVocabSection
                    data={vocab}
                    loading={vocabLoading}
                    gridClassName="grid-cols-2 gap-2 sm:grid-cols-3"
                  />
                </section>
              )}

              {story.attribution && (
                <p className="border-t border-border/40 pt-4 text-[11px] text-muted-foreground">
                  {story.attribution}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Sticky bottom CTA on mobile */}
        <div className="border-t border-border/50 bg-background/95 p-3.5 backdrop-blur-sm lg:hidden">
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
