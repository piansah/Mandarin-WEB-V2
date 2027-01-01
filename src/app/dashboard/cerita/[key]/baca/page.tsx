"use client"

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { useParams, useRouter } from "next/navigation"
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Heart,
  Loader2,
  Pause,
  Play,
  Share2,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Zap,
} from "lucide-react"
import { PageLoader } from "@/components/page-loader"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"
import { useStoryVocab } from "@/components/story-detail-sheet"
import { useGuestSessionLock } from "@/hooks/use-guest-session-lock"
import { TonePinyin } from "@/components/tone-pinyin"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { useSupabase } from "@/hooks/use-supabase"
import { getClientUserId } from "@/lib/supabase/browser"
import { cancelTTS, hydrateGroupStoredTts, preloadStoredTts, speakMandarin } from "@/lib/tts"
import { saveForumShareDraft } from "@/lib/forum"
import { emitProgressChanged, saveUserScore } from "@/lib/user-scores"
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
  const router = useRouter()
  const supa = useSupabase()
  const guestLock = useGuestSessionLock("membaca", slug)
  const [finishing, setFinishing] = React.useState(false)
  const [finishResult, setFinishResult] = React.useState<{
    xpEarned: number
    alreadyCompleted: boolean
    isGuest: boolean
  } | null>(null)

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
  const [desktopPanelOpen, setDesktopPanelOpen] = React.useState(true)
  const [panelDragY, setPanelDragY] = React.useState(0)
  const [panelDragging, setPanelDragging] = React.useState(false)
  const [panelEntered, setPanelEntered] = React.useState(false)
  const [panelClosing, setPanelClosing] = React.useState(false)
  const panelDragRef = React.useRef({ active: false, startY: 0, startTime: 0, latestDy: 0 })
  const panelCloseTimerRef = React.useRef<number | null>(null)

  const closeMobilePanel = React.useCallback(() => {
    if (panelClosing || !mobilePanelOpen) return
    setPanelClosing(true)
    setPanelDragging(false)
    setPanelDragY(typeof window !== "undefined" ? window.innerHeight : 600)
    panelCloseTimerRef.current = window.setTimeout(() => {
      setMobilePanelOpen(false)
      setPanelClosing(false)
      setPanelDragY(0)
    }, 260)
  }, [mobilePanelOpen, panelClosing])

  React.useEffect(() => {
    if (!mobilePanelOpen) {
      setPanelEntered(false)
      setPanelDragY(0)
      setPanelDragging(false)
      return
    }
    let raf2 = 0
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setPanelEntered(true))
    })
    return () => {
      cancelAnimationFrame(raf1)
      cancelAnimationFrame(raf2)
      if (panelCloseTimerRef.current) window.clearTimeout(panelCloseTimerRef.current)
    }
  }, [mobilePanelOpen])

  const handlePanelPointerStart = (e: React.PointerEvent) => {
    if (panelClosing || (e.pointerType === "mouse" && e.button !== 0)) return
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    panelDragRef.current = { active: true, startY: e.clientY, startTime: Date.now(), latestDy: 0 }
  }

  const handlePanelPointerMove = (e: React.PointerEvent) => {
    if (!panelDragRef.current.active || panelClosing) return
    const dy = e.clientY - panelDragRef.current.startY
    if (dy <= 0) {
      panelDragRef.current.latestDy = 0
      setPanelDragging(false)
      setPanelDragY(0)
      return
    }
    panelDragRef.current.latestDy = dy
    setPanelDragging(true)
    setPanelDragY(dy)
  }

  const handlePanelPointerEnd = () => {
    if (!panelDragRef.current.active || panelClosing) return
    const dy = panelDragRef.current.latestDy
    const elapsed = Math.max(1, Date.now() - panelDragRef.current.startTime)
    const velocity = dy / elapsed
    panelDragRef.current.active = false
    panelDragRef.current.latestDy = 0
    setPanelDragging(false)
    if (dy > 110 || (dy > 45 && velocity > 0.55)) {
      closeMobilePanel()
    } else {
      setPanelDragY(0)
    }
  }
  const [liked, setLiked] = React.useState(false)
  const [copied, setCopied] = React.useState(false)

  const lineRefs = React.useRef<Array<HTMLButtonElement | null>>([])
  const playTokenRef = React.useRef(0)
  const speedIdxRef = React.useRef(speedIdx)
  React.useEffect(() => {
    speedIdxRef.current = speedIdx
  }, [speedIdx])
  const userIdRef = React.useRef<string | null>(null)
  const togglingFavRef = React.useRef(false)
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

  const [coverColor, setCoverColor] = React.useState<string | null>(null)

  React.useEffect(() => {
    const url = story?.cover_url
    if (!url) {
      setCoverColor(null)
      return
    }
    let active = true
    const img = new window.Image()
    img.crossOrigin = "anonymous"
    img.onload = () => {
      if (!active) return
      try {
        const size = 24
        const canvas = document.createElement("canvas")
        canvas.width = size
        canvas.height = size
        const ctx = canvas.getContext("2d")
        if (!ctx) return
        ctx.drawImage(img, 0, 0, size, size)
        const data = ctx.getImageData(0, 0, size, size).data
        const buckets = new Map<string, { w: number; r: number; g: number; b: number }>()
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i]
          const g = data[i + 1]
          const b = data[i + 2]
          const a = data[i + 3]
          if (a < 180) continue
          const max = Math.max(r, g, b)
          const min = Math.min(r, g, b)
          if (max < 35 || min > 225) continue
          const sat = max === 0 ? 0 : (max - min) / max
          const w = 0.25 + sat * 1.75
          const key = `${Math.floor(r / 24)}-${Math.floor(g / 24)}-${Math.floor(b / 24)}`
          const cur = buckets.get(key) ?? { w: 0, r: 0, g: 0, b: 0 }
          cur.w += w
          cur.r += r * w
          cur.g += g * w
          cur.b += b * w
          buckets.set(key, cur)
        }
        let best: { w: number; r: number; g: number; b: number } | null = null
        for (const bucket of buckets.values()) {
          if (!best || bucket.w > best.w) best = bucket
        }
        if (best && best.w > 0) {
          const hex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, "0")
          setCoverColor(`#${hex(best.r / best.w)}${hex(best.g / best.w)}${hex(best.b / best.w)}`)
        }
      } catch {
        setCoverColor(null)
      }
    }
    img.onerror = () => {
      if (active) setCoverColor(null)
    }
    img.src = url
    return () => {
      active = false
    }
  }, [story?.cover_url])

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

  async function handleFinishReading() {
    if (!story || sentences.length === 0 || finishing) return
    stopPlayback()
    setFinishing(true)
    try {
      const { data: userData } = await supa.auth.getUser()
      const userId = userData.user?.id
      if (userId) {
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
              last_sentence_index: sentences.length,
              total_sentences: sentences.length,
              is_completed: true,
              updated_at: new Date().toISOString(),
            },
            { onConflict: "user_id,story_id" },
          )
      }

      const res = await saveUserScore("cerita", story.slug, 100, {
        title: story.title_id,
        title_zh: story.title_zh,
        hsk_level: story.hsk_level,
        sentence_count: sentences.length,
      })
      if (!res.error) {
        emitProgressChanged()
      }
      setFinishResult({
        xpEarned: res.xpEarned ?? 0,
        alreadyCompleted: Boolean(res.skipped),
        isGuest: res.error === "not-authenticated",
      })
    } finally {
      setFinishing(false)
    }
  }

  function handleShareStoryToForum() {
    if (!story) return
    saveForumShareDraft({
      session_type: "Membaca Cerita",
      title: story.title_id,
      title_zh: story.title_zh,
      subtitle: `${sentences.length} kalimat · ${story.category}`,
      hsk_level: story.hsk_level,
      accuracy: 100,
      xp_earned: finishResult && finishResult.xpEarned > 0 ? finishResult.xpEarned : 36,
      cover_url: story.cover_url,
      story_slug: story.slug,
      accent_color: story.accent_color,
    })
    router.push("/dashboard/forum?share=1")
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
  const accentBg = coverColor || story.accent_color || "#5b3b1e"

  return (
    <div
      data-playing={isPlaying ? "true" : "false"}
      style={{ ["--story-accent" as string]: accentBg }}
      className="story-reader relative flex min-h-svh w-full flex-col bg-[var(--reader-bg)] text-foreground transition-colors duration-700"
    >
      {/* Editorial header aligned with reading content */}
      <header className="sticky top-0 z-20 border-b border-[var(--reader-border)] bg-[var(--reader-header)] backdrop-blur-xl transition-colors duration-700">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-8">
          {/* Left: mini 3:4 cover + Latin title + Hanzi · Author */}
          <div className="flex min-w-0 items-center gap-3.5">
            <div
              style={!story.cover_url ? { backgroundColor: accentBg } : undefined}
              className="relative hidden h-12 w-9 shrink-0 overflow-hidden rounded-[4px] rounded-l-[2px] border border-black/10 shadow-sm sm:block dark:border-white/15"
            >
              {story.cover_url ? (
                <Image
                  src={story.cover_url}
                  alt={story.title_id}
                  fill
                  sizes="36px"
                  unoptimized
                  className="object-cover object-center"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center p-0.5 text-center font-hanzi text-[10px] font-bold leading-tight text-white/90">
                  {story.title_zh.slice(0, 2)}
                </div>
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-2 bg-[linear-gradient(90deg,rgba(255,255,255,0.22)_0%,rgba(0,0,0,0.28)_35%,rgba(255,255,255,0.14)_60%,transparent_100%)]"
              />
            </div>

            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold tracking-tight text-foreground sm:text-xl">
                {story.title_id}
              </h1>
              <p className="mt-0.5 flex items-center gap-1.5 truncate text-xs text-muted-foreground sm:text-sm">
                <span lang="zh-Hans" className="font-hanzi font-medium text-foreground/80">
                  {story.title_zh}
                </span>
                {story.author && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{story.author}</span>
                  </>
                )}
              </p>
            </div>
          </div>

          {/* Right: quiet metadata + Favorite & Share */}
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-1.5 text-xs text-muted-foreground md:flex">
              <span>{story.category}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{total} kalimat</span>
            </div>
            <span aria-hidden="true" className="hidden h-4 w-px bg-[var(--reader-border)] md:block" />
            <button
              type="button"
              data-bottom-accent="off"
              aria-pressed={liked}
              aria-label={liked ? "Hapus dari favorit" : "Tambah ke favorit"}
              onClick={() => void handleToggleFavorite()}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors duration-300 ${
                liked
                  ? "border-rose-500/40 bg-rose-500/15 text-rose-500 hover:bg-rose-500/25 dark:text-rose-400"
                  : "border-[var(--reader-border)] bg-[var(--reader-subtle)] text-foreground/80 hover:bg-[var(--reader-subtle-hover)] hover:text-foreground"
              }`}
            >
              <Heart className={`h-3.5 w-3.5 ${liked ? "fill-current" : ""}`} aria-hidden="true" />
              <span className="tabular-nums">{story.favorite_count}</span>
            </button>
            <button
              type="button"
              data-bottom-accent="off"
              onClick={() => void handleShare()}
              aria-label={copied ? "Link cerita disalin" : "Bagikan cerita"}
              title={copied ? "Link disalin" : "Bagikan"}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[var(--reader-border)] bg-[var(--reader-subtle)] text-foreground/80 transition-colors duration-300 hover:bg-[var(--reader-subtle-hover)] hover:text-foreground"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              ) : (
                <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main 2-column content */}
      <main
        className={`mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-6 px-4 pb-32 pt-2 sm:px-8 ${
          desktopPanelOpen ? "lg:grid-cols-[minmax(0,1fr)_340px]" : "lg:grid-cols-1"
        }`}
      >
        {/* Left: lyric-style line-by-line story */}
        <section
          className={`relative z-10 flex min-w-0 flex-col gap-2 py-4 lg:py-6 ${
            desktopPanelOpen ? "" : "lg:mx-auto lg:w-full lg:max-w-3xl"
          }`}
        >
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
                className={`group w-full cursor-pointer rounded-2xl border text-left transition-[background-color,border-color,box-shadow,color] duration-700 ${
                  isActive
                    ? "relative overflow-hidden border-[var(--reader-border)] bg-[var(--reader-surface)] px-5 py-4 text-foreground shadow-[0_8px_28px_-12px_rgba(0,0,0,0.14)] backdrop-blur-sm dark:shadow-[0_12px_32px_-12px_rgba(0,0,0,0.45)]"
                    : "border-transparent bg-transparent px-5 py-3.5 text-foreground/45 hover:bg-[var(--reader-subtle)] hover:text-foreground/80"
                }`}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-3 left-1.5 w-[3px] rounded-full bg-primary"
                  />
                )}
                {showPinyin && s.pinyin && (
                  <p
                    className={`mb-1 font-medium leading-snug tracking-wide ${sizes.pinyin} ${
                      isActive ? "" : "opacity-55 group-hover:opacity-85"
                    }`}
                  >
                    <TonePinyin text={s.pinyin} />
                  </p>
                )}
                <p lang="zh-Hans" className={`font-hanzi font-medium leading-relaxed tracking-wide ${sizes.hanzi}`}>
                  {s.hanzi}
                </p>
                {showMeaning && s.translation_id && (
                  <p
                    className={`mt-1 leading-relaxed ${sizes.arti} ${
                      isActive ? "text-muted-foreground" : "text-muted-foreground/60 group-hover:text-muted-foreground/90"
                    }`}
                  >
                    {s.translation_id}
                  </p>
                )}
              </button>
            )
          })}

          {/* End-of-story completion trigger */}
          <div className="mt-6 flex flex-col items-center gap-3 rounded-2xl border border-[var(--reader-border)] bg-[var(--reader-surface)] p-5 text-center backdrop-blur-sm">
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold text-foreground">Akhir cerita</p>
              <p className="text-xs text-muted-foreground">
                Tandai selesai untuk klaim XP dan bagikan ke Forum
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              disabled={finishing}
              onClick={() => void handleFinishReading()}
              className="gap-1.5"
            >
              {finishing ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4" />
                  Selesai membaca
                </>
              )}
            </Button>
          </div>
        </section>

        {/* Right: study panel (collapsible on desktop, bottom sheet on mobile) */}
        <aside
          onClick={closeMobilePanel}
          style={
            mobilePanelOpen
              ? { opacity: panelClosing ? 0 : panelEntered ? Math.max(0.2, 1 - panelDragY / 420) : 0 }
              : undefined
          }
          className={
            mobilePanelOpen
              ? `fixed inset-0 z-40 flex items-end bg-black/55 backdrop-blur-xs transition-opacity duration-250 lg:sticky lg:inset-auto lg:top-24 lg:z-10 lg:self-start lg:bg-transparent lg:!opacity-100 lg:backdrop-blur-none ${
                  desktopPanelOpen ? "lg:block" : "lg:hidden"
                }`
              : `hidden lg:sticky lg:top-24 lg:z-10 lg:self-start lg:!opacity-100 ${
                  desktopPanelOpen ? "lg:block" : "lg:hidden"
                }`
          }
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={
              mobilePanelOpen
                ? {
                    transform: !panelEntered ? "translate3d(0,100%,0)" : `translate3d(0,${panelDragY}px,0)`,
                    transition: panelDragging
                      ? "none"
                      : panelClosing
                        ? "transform 260ms cubic-bezier(0.32, 0.72, 0, 1)"
                        : "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)",
                    willChange: "transform",
                  }
                : undefined
            }
            className="flex max-h-[75dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-[var(--reader-border)] bg-[var(--reader-surface)] p-4 pb-6 pt-2 shadow-xl backdrop-blur-xl transition-colors duration-700 lg:!transform-none lg:max-h-[calc(100svh-12rem)] lg:rounded-2xl lg:border lg:p-4 lg:pb-4 lg:shadow-[0_8px_30px_-14px_rgba(0,0,0,0.12)] dark:lg:shadow-[0_12px_32px_-14px_rgba(0,0,0,0.4)]"
          >
            {/* Mobile grab handle */}
            <div
              className="mb-2 flex h-7 w-full cursor-grab touch-none select-none items-center justify-center active:cursor-grabbing lg:hidden"
              onPointerDown={handlePanelPointerStart}
              onPointerMove={handlePanelPointerMove}
              onPointerUp={handlePanelPointerEnd}
              onPointerCancel={handlePanelPointerEnd}
            >
              <span className="h-1.5 w-12 rounded-full bg-foreground/25 dark:bg-white/40" />
            </div>
            {/* Segmented tabs (nested radii: rounded-2xl panel -> rounded-xl track -> rounded-lg tab) */}
            <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--reader-subtle)] p-1 transition-colors duration-700">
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
                    className={`cursor-pointer rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors duration-300 ${
                      active
                        ? "bg-[var(--reader-tab-active)] text-foreground shadow-xs"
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
                                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-transparent bg-[var(--reader-subtle)] px-3 py-2 text-left transition-colors duration-300 hover:border-[var(--reader-border)] hover:bg-[var(--reader-subtle-hover)] active:scale-[0.99]"
                              >
                                <span lang="zh-Hans" className="w-12 shrink-0 font-hanzi text-base font-semibold text-foreground">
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
                                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-transparent bg-[var(--reader-subtle)] px-3 py-2 text-left transition-colors duration-300 hover:border-[var(--reader-border)] hover:bg-[var(--reader-subtle-hover)] active:scale-[0.99]"
                              >
                                <span lang="zh-Hans" className="w-12 shrink-0 font-hanzi text-base font-semibold text-foreground">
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
                          className="overflow-hidden rounded-xl border border-[var(--reader-border)] bg-[var(--reader-subtle)] transition-colors duration-300"
                        >
                          <button
                            type="button"
                            data-bottom-accent="off"
                            onClick={() => setOpenGrammarIdx(isOpen ? null : idx)}
                            className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[var(--reader-subtle-hover)]"
                          >
                            <div className="min-w-0">
                              <span lang="zh-Hans" className="font-hanzi text-sm font-semibold text-foreground">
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
                            <div className="space-y-2 border-t border-[var(--reader-border)] px-3 py-2.5 text-xs">
                              {note.explanation_id && (
                                <p className="leading-relaxed text-muted-foreground">{note.explanation_id}</p>
                              )}
                              {note.story_example ? (
                                <div className="space-y-0.5 rounded-lg bg-[var(--reader-subtle)] p-2.5">
                                  <p lang="zh-Hans" className="font-hanzi text-sm text-foreground">
                                    {note.story_example.zh}
                                  </p>
                                  <p className="text-[11px] text-muted-foreground">
                                    {note.story_example.id}
                                  </p>
                                </div>
                              ) : note.example ? (
                                <p lang="zh-Hans" className="rounded-lg bg-[var(--reader-subtle)] p-2.5 font-hanzi text-sm text-foreground">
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
                          className={`flex h-11 cursor-pointer items-center justify-center rounded-xl border font-hanzi font-semibold transition-colors duration-300 ${opt.sizeClass} ${
                            fontSize === opt.key
                              ? "border-primary bg-primary/15 text-primary"
                              : "border-[var(--reader-border)] bg-[var(--reader-subtle)] text-muted-foreground hover:bg-[var(--reader-subtle-hover)] hover:text-foreground"
                          }`}
                        >
                          好
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5 border-t border-[var(--reader-border)] pt-3">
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
                          showPinyin ? "bg-primary" : "bg-[var(--reader-subtle-hover)]"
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
                          showMeaning ? "bg-primary" : "bg-[var(--reader-subtle-hover)]"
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

      {/* Floating glass player dock */}
      <footer className="pointer-events-none fixed inset-x-0 bottom-3 z-30 px-3 sm:bottom-5 sm:px-6 lg:left-[var(--sidebar-width,0px)]">
        <div className="pointer-events-auto mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-[var(--reader-border)] bg-[var(--reader-dock)] shadow-[0_12px_36px_-10px_rgba(0,0,0,0.22)] backdrop-blur-xl transition-colors duration-700 dark:shadow-[0_16px_44px_-10px_rgba(0,0,0,0.55)]">
          {/* Integrated progress track */}
          <div className="h-[3px] w-full bg-[var(--reader-subtle-hover)]">
            <div
              className="h-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2.5">
            {/* Left: cover + sentence counter + speed */}
            <div className="flex min-w-0 items-center gap-2.5">
              {story.cover_url && (
                <Image
                  src={story.cover_url}
                  alt={story.title_id}
                  width={28}
                  height={36}
                  unoptimized
                  className="hidden h-9 w-7 rounded-[3px] object-cover ring-1 ring-black/10 sm:block dark:ring-white/10"
                />
              )}
              <span className="hidden truncate text-xs font-medium tabular-nums text-foreground/90 sm:inline">
                Kalimat {index + 1} / {total}
              </span>
              <button
                type="button"
                data-bottom-accent="off"
                onClick={() => setSpeedIdx((i) => (i + 1) % SPEED_OPTIONS.length)}
                className="cursor-pointer rounded-lg bg-[var(--reader-subtle)] px-2 py-1 text-[11px] font-semibold tabular-nums text-muted-foreground transition-colors hover:bg-[var(--reader-subtle-hover)] hover:text-foreground"
                title="Ubah kecepatan suara"
              >
                {SPEED_OPTIONS[speedIdx]}x
              </button>
            </div>

            {/* Center: Prev / Play / Next */}
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                data-bottom-accent="off"
                disabled={index === 0}
                onClick={() => handleStep(-1)}
                aria-label="Kalimat sebelumnya"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--reader-subtle-hover)] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
              >
                <SkipBack className="h-4 w-4 fill-current" />
              </button>
              <button
                type="button"
                data-bottom-accent="off"
                onClick={handlePlayToggle}
                aria-label={isPlaying ? "Hentikan audio" : "Putar audio kalimat"}
                className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 active:scale-95"
              >
                {isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="ml-0.5 h-4 w-4 fill-current" />
                )}
              </button>
              <button
                type="button"
                data-bottom-accent="off"
                disabled={index >= total - 1}
                onClick={() => handleStep(1)}
                aria-label="Kalimat berikutnya"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--reader-subtle-hover)] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
              >
                <SkipForward className="h-4 w-4 fill-current" />
              </button>
            </div>

            {/* Right: Panel toggle */}
            <div className="flex items-center justify-end">
              <button
                type="button"
                data-bottom-accent="off"
                onClick={() => {
                  if (typeof window !== "undefined" && window.innerWidth >= 1024) {
                    setDesktopPanelOpen((v) => !v)
                  } else if (mobilePanelOpen) {
                    closeMobilePanel()
                  } else {
                    setMobilePanelOpen(true)
                  }
                }}
                aria-expanded={desktopPanelOpen || mobilePanelOpen}
                aria-label="Panel baca"
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--reader-subtle)] px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-[var(--reader-subtle-hover)] hover:text-foreground"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Panel</span>
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Story completion overlay */}
      {finishResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm">
          <div className="flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-border/60 bg-card p-6 text-center shadow-2xl">
            <div className="flex h-28 w-20 items-center justify-center overflow-hidden rounded-xl bg-muted ring-1 ring-black/10 dark:ring-white/10">
              {story.cover_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={story.cover_url}
                  alt={story.title_id}
                  className="h-full w-full object-cover"
                />
              ) : (
                <BookOpen className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
              )}
            </div>

            <div className="flex flex-col items-center gap-1">
              <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Cerita selesai
              </span>
              <h2 className="mt-1 text-lg font-semibold leading-snug text-foreground">
                {story.title_id}
              </h2>
              {story.title_zh && (
                <p lang="zh-Hans" className="font-hanzi text-sm text-muted-foreground">
                  {story.title_zh}
                </p>
              )}
              <p className="text-xs text-muted-foreground">
                HSK {story.hsk_level} · {sentences.length} kalimat
              </p>
            </div>

            {finishResult.xpEarned > 0 ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
                <Zap className="h-4 w-4" aria-hidden="true" />+{finishResult.xpEarned} XP
              </span>
            ) : finishResult.alreadyCompleted ? (
              <p className="text-xs text-muted-foreground">
                Sudah pernah ditamatkan · XP sudah diklaim
              </p>
            ) : finishResult.isGuest ? (
              <p className="text-xs text-muted-foreground">
                Masuk akun untuk menyimpan XP
              </p>
            ) : null}

            <div className="flex w-full flex-col gap-2.5">
              <Button
                type="button"
                onClick={handleShareStoryToForum}
                className="w-full gap-1.5"
              >
                <Share2 className="h-4 w-4" />
                Bagikan ke Forum
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setFinishResult(null)
                    setIndex(0)
                  }}
                >
                  Baca lagi
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.push("/dashboard/cerita")}
                >
                  Daftar cerita
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
