"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { useParams } from "next/navigation"
import {
  ArrowLeft,
  BookOpen,
  ChevronDown,
  Heart,
  Share2,
} from "lucide-react"
import { PageLoader } from "@/components/page-loader"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"
import { StoryVocabSection, useStoryVocab } from "@/components/story-detail-sheet"
import { useGuestSessionLock } from "@/hooks/use-guest-session-lock"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { useSupabase } from "@/hooks/use-supabase"
import { getClientUserId } from "@/lib/supabase/browser"
import type { StoryMetadata } from "@/lib/stories"

export default function CeritaDetailPage() {
  const params = useParams<{ key: string }>()
  const slug = params?.key ?? ""
  const supa = useSupabase()
  const guestLock = useGuestSessionLock("membaca", slug)
  const [story, setStory] = React.useState<StoryMetadata | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [openGrammarIdx, setOpenGrammarIdx] = React.useState<number | null>(null)
  const [copied, setCopied] = React.useState(false)
  const [liked, setLiked] = React.useState(false)
  const userIdRef = React.useRef<string | null>(null)
  const togglingFavRef = React.useRef(false)
  const { data: vocab, loading: vocabLoading } = useStoryVocab(story)
  const hasSentences = (vocab?.sentenceCount ?? 0) > 0

  React.useEffect(() => {
    if (!slug) return
    let active = true
    ;(async () => {
      setLoading(true)
      const { data } = await (supa as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: string) => {
              maybeSingle: () => Promise<{ data: StoryMetadata | null }>
            }
          }
        }
      })
        .from("stories")
        .select("*")
        .eq("slug", slug)
        .maybeSingle()

      if (!active) return
      setStory(data ?? null)
      setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [slug, supa])

  React.useEffect(() => {
    if (!story?.id) {
      setLiked(false)
      return
    }
    let active = true
    ;(async () => {
      let userId = await getClientUserId(supa)
      if (!userId) {
        const { data: userData } = await supa.auth.getUser()
        userId = userData.user?.id ?? null
      }
      if (!userId || !active) return
      userIdRef.current = userId
      const { data } = await (supa as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: string) => {
              eq: (k2: string, v2: string) => {
                maybeSingle: () => Promise<{ data: { story_id: string } | null }>
              }
            }
          }
        }
      })
        .from("story_favorites")
        .select("story_id")
        .eq("user_id", userId)
        .eq("story_id", story.id)
        .maybeSingle()
      if (!active) return
      setLiked(Boolean(data))
    })()
    return () => {
      active = false
    }
  }, [story?.id, supa])

  async function handleToggleFavorite() {
    if (!story || togglingFavRef.current) return
    let userId = userIdRef.current ?? (await getClientUserId(supa))
    if (!userId) {
      const { data: userData } = await supa.auth.getUser()
      userId = userData.user?.id ?? null
    }
    if (!userId) return
    userIdRef.current = userId

    togglingFavRef.current = true
    const wasLiked = liked
    const prevCount = story.favorite_count
    const nextCount = Math.max(0, prevCount + (wasLiked ? -1 : 1))

    setLiked(!wasLiked)
    setStory((prev) => (prev ? { ...prev, favorite_count: nextCount } : prev))

    try {
      const client = supa as unknown as {
        from: (t: string) => {
          insert: (row: Record<string, unknown>) => Promise<{ error: { code?: string; message?: string } | null }>
          delete: () => {
            eq: (k: string, v: string) => {
              eq: (k2: string, v2: string) => Promise<{ error: { code?: string; message?: string } | null }>
            }
          }
        }
      }
      const { error } = wasLiked
        ? await client.from("story_favorites").delete().eq("user_id", userId).eq("story_id", story.id)
        : await client.from("story_favorites").insert({ user_id: userId, story_id: story.id })

      if (error && !(!wasLiked && error.code === "23505")) {
        setLiked(wasLiked)
        setStory((prev) => (prev ? { ...prev, favorite_count: prevCount } : prev))
      }
    } finally {
      togglingFavRef.current = false
    }
  }

  async function handleShare() {
    try {
      await navigator.clipboard.writeText(window.location.href)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Ignore clipboard errors.
    }
  }

  if (guestLock.checking || loading) return <PageLoader />

  if (guestLock.locked) {
    return (
      <GuestLoginPrompt
        mode="locked"
        description="Tanpa akun, kamu bisa membaca 3 cerita pertama HSK 1. Masuk gratis untuk membuka seluruh koleksi cerita Mandarin."
        backHref="/dashboard/cerita"
      />
    )
  }

  if (!story) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col items-center justify-center gap-4 px-4 py-20 text-center">
        <h1 className="text-xl font-semibold text-foreground">Cerita tidak ditemukan</h1>
        <p className="text-sm text-muted-foreground">Cerita ini mungkin belum dipublikasikan atau URL tidak valid.</p>
        <Link href="/dashboard/cerita" className={buttonVariants({ variant: "outline", className: "rounded-full" })}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Kembali ke daftar cerita
        </Link>
      </div>
    )
  }

  const accentBg = story.accent_color || "#5b3b1e"
  const grammarNotes = Array.isArray(story.grammar_notes) ? story.grammar_notes : []
  const tags = Array.isArray(story.tags) ? story.tags : []

  return (
    <div className="min-h-full w-full pb-16">
      {/* Hero Banner */}
      <div
        className="w-full px-4 pb-10 pt-6 sm:px-6 lg:px-8"
        style={{
          background: `linear-gradient(180deg, ${accentBg} 0%, color-mix(in srgb, ${accentBg} 72%, #0b1117 28%) 100%)`,
        }}
      >
        <div className="w-full space-y-6">
          <Link
            href="/dashboard/cerita"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-white/85 transition-colors hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Cerita</span>
          </Link>

          <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:gap-8">
            {/* Cover */}
            <div className="group relative mx-auto w-44 shrink-0 [perspective:900px] sm:mx-0 sm:w-48">
              {/* Lapisan ketebalan lembaran buku di sisi kanan (muncul saat hover / tap hold) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-[4px] right-0 w-3 translate-x-0 rounded-r-[2px] bg-[repeating-linear-gradient(90deg,#f5f0e6_0px,#f5f0e6_1.5px,#d6cec0_1.5px,#d6cec0_3px)] opacity-0 shadow-md transition-[transform,opacity] duration-300 ease-out group-hover:translate-x-2.5 group-hover:opacity-100 group-active:translate-x-2.5 group-active:opacity-100"
              />
              <div className="relative origin-left overflow-hidden rounded-[5px] rounded-l-[2px] border border-white/15 bg-black/20 shadow-[4px_12px_28px_rgba(0,0,0,0.45)] transition-[transform,box-shadow] duration-300 ease-out group-hover:[transform:rotateY(-12deg)] group-hover:shadow-[10px_16px_32px_rgba(0,0,0,0.55)] group-active:[transform:rotateY(-12deg)] group-active:shadow-[10px_16px_32px_rgba(0,0,0,0.55)]">
                <div className="relative aspect-[3/4] w-full">
                  {story.cover_url ? (
                    <Image
                      src={story.cover_url}
                      alt={story.title_id}
                      fill
                      sizes="240px"
                      unoptimized
                      priority
                      className="object-cover object-center"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center p-4 text-center font-hanzi text-2xl font-bold text-white">
                      {story.title_zh}
                    </div>
                  )}
                </div>
                {/* Lekukan punggung buku (book spine crease) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-5 bg-[linear-gradient(90deg,rgba(255,255,255,0.22)_0%,rgba(0,0,0,0.3)_30%,rgba(255,255,255,0.16)_52%,rgba(0,0,0,0.1)_72%,transparent_100%)]"
                />
              </div>
            </div>

            {/* Metadata */}
            <div className="flex flex-1 flex-col items-center space-y-3 text-center sm:items-start sm:text-left">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-white sm:text-4xl">
                  {story.title_id}
                </h1>
                <p className="mt-1 font-hanzi text-lg text-white/90 sm:text-xl">
                  {story.title_zh}
                </p>
                {story.author && (
                  <p className="mt-1 text-sm text-white/75">{story.author}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-xs font-medium text-white/90">
                  {story.category}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/25 px-3 py-1 text-xs font-medium text-white/90">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Sekali duduk
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-2 sm:justify-start">
                {hasSentences ? (
                  <Link
                    href={`/dashboard/cerita/${story.slug}/baca`}
                    className={buttonVariants({
                      className:
                        "h-10 rounded-full bg-white px-6 text-sm font-semibold text-slate-900 hover:bg-white/90",
                    })}
                  >
                    Mulai membaca
                  </Link>
                ) : (
                  <Button
                    type="button"
                    disabled
                    className="h-10 rounded-full bg-white px-6 text-sm font-semibold text-slate-900 hover:bg-white/90"
                    title="Mode baca segera hadir"
                  >
                    {vocabLoading ? "Memuat cerita..." : "Mulai membaca (Segera hadir)"}
                  </Button>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2 pt-1 sm:justify-start">
                <button
                  type="button"
                  data-bottom-accent="off"
                  aria-pressed={liked}
                  onClick={() => void handleToggleFavorite()}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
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
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white/90 transition-colors hover:bg-white/20"
                >
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {copied ? "Link disalin" : "Bagikan"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Body */}
      <div className="w-full space-y-10 px-4 pt-8 sm:px-6 lg:px-8">
        {/* Synopsis & Tags */}
        {(story.synopsis_lead || story.synopsis_body || tags.length > 0) && (
          <section className="max-w-2xl space-y-3">
            {story.synopsis_lead && (
              <p className="text-lg font-semibold leading-relaxed text-foreground sm:text-xl">
                {story.synopsis_lead}
              </p>
            )}
            {story.synopsis_body && (
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
                {story.synopsis_body}
              </p>
            )}
            {tags.length > 0 && (
              <div className="flex flex-wrap gap-2 pt-1">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-border/60 bg-muted/50 px-3 py-1 text-xs font-medium text-foreground/85"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </section>
        )}

        {/* Tata bahasa + Kosakata */}
        <div className="grid gap-8 lg:grid-cols-[minmax(280px,1fr)_minmax(0,1.5fr)]">
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-foreground">Tata bahasa</h2>
            {grammarNotes.length === 0 ? (
              <div className="rounded-xl border border-border/50 bg-card/60 p-5 text-sm text-muted-foreground">
                Belum ada catatan tata bahasa untuk cerita ini.
              </div>
            ) : (
              <div className="space-y-2.5">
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
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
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
                        <div className="space-y-3 border-t border-border/40 px-4 py-3.5">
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

          <section className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-foreground">Kosakata di cerita ini</h2>
              {hasSentences && (
                <span className="text-xs tabular-nums text-muted-foreground">
                  {vocab!.sentenceCount} kalimat
                </span>
              )}
            </div>
            <StoryVocabSection data={vocab} loading={vocabLoading} />
          </section>
        </div>

        {/* Attribution */}
        {story.attribution && (
          <p className="border-t border-border/40 pt-6 text-xs text-muted-foreground">
            {story.attribution}
          </p>
        )}
      </div>
    </div>
  )
}
