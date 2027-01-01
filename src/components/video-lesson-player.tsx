"use client"

import * as React from "react"
import Link from "next/link"
import Script from "next/script"
import { ArrowLeft, ExternalLink, Eye, Gauge, ListRestart, Languages, Maximize2, Minimize2, Pause, Play, SkipBack, SkipForward, SlidersHorizontal } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TonePinyin } from "@/components/tone-pinyin"
import {
  TRANSCRIPT_OFFSET_SECONDS,
  activeDialogueLineIndex,
  dialogueLineStartTimes,
  videoDialogueLines,
  type VideoLesson,
  type VideoSegment,
} from "@/lib/video-lessons"

const SPEED_OPTIONS = [
  { rate: 1, label: "Normal" },
  { rate: 0.75, label: "Pelan" },
  { rate: 0.5, label: "Lambat" },
]

type Player = {
  getCurrentTime(): number; seekTo(seconds: number, allowSeekAhead: boolean): void; playVideo(): void; pauseVideo(): void; destroy(): void
  getAvailablePlaybackRates(): number[]; getPlaybackRate(): number; setPlaybackRate(rate: number): void
}
type YoutubeWindow = Window & {
  YT?: {
    Player: new (element: HTMLElement, options: {
      videoId: string; width: string; height: string; playerVars: { origin: string; playsinline: number }
      events: { onReady: () => void; onError: () => void; onPlaybackRateChange: (event: { data: number }) => void; onStateChange: (event: { data: number }) => void }
    }) => Player
  }
  onYouTubeIframeAPIReady?: () => void
}

export function VideoLessonPlayer({ lesson, segments }: { lesson: VideoLesson; segments: VideoSegment[] }) {
  const container = React.useRef<HTMLDivElement>(null)
  const player = React.useRef<Player | null>(null)
  const pendingSeek = React.useRef<number | null>(null)
  const transcript = React.useRef<HTMLDivElement>(null)
  const lastManualScroll = React.useRef(0)
  const scrollFrame = React.useRef<number | null>(null)
  const [apiReady, setApiReady] = React.useState(false)
  const [ready, setReady] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [time, setTime] = React.useState(0)
  const [showPinyin, setShowPinyin] = React.useState(true)
  const [showTranslation, setShowTranslation] = React.useState(true)
  const [autoScroll, setAutoScroll] = React.useState(true)
  const [settingsOpen, setSettingsOpen] = React.useState(false)
  const [theaterMode, setTheaterMode] = React.useState(false)
  const [playbackRate, setPlaybackRate] = React.useState(1)
  const [availableRates, setAvailableRates] = React.useState<number[]>([1])
  const controlsDisabled = !ready || failed
  const speedOptions = SPEED_OPTIONS.filter(option => availableRates.includes(option.rate))
  const selectedSpeed = speedOptions.reduce((closest, option) =>
    Math.abs(option.rate - playbackRate) < Math.abs(closest.rate - playbackRate) ? option : closest, SPEED_OPTIONS[0])

  React.useEffect(() => {
    const win = window as YoutubeWindow
    const previous = win.onYouTubeIframeAPIReady
    const callback = () => { previous?.(); setApiReady(true) }
    win.onYouTubeIframeAPIReady = callback
    if (win.YT?.Player) setApiReady(true)
    return () => { if (win.onYouTubeIframeAPIReady === callback) win.onYouTubeIframeAPIReady = previous }
  }, [])

  React.useEffect(() => {
    const win = window as YoutubeWindow
    if (!apiReady || !win.YT?.Player || !container.current) return
    const holder = container.current
    const target = document.createElement("div")
    holder.replaceChildren(target)
    const instance = new win.YT.Player(target, {
      videoId: lesson.youtube_video_id, width: "100%", height: "100%",
      playerVars: { origin: window.location.origin, playsinline: 1 },
      events: {
        onReady: () => {
          setReady(true)
          if (player.current) {
            setAvailableRates(player.current.getAvailablePlaybackRates())
            setPlaybackRate(player.current.getPlaybackRate())
          }
          if (pendingSeek.current !== null && player.current) {
            player.current.seekTo(pendingSeek.current, true)
            player.current.playVideo()
            pendingSeek.current = null
          }
        },
        onPlaybackRateChange: event => setPlaybackRate(event.data),
        onStateChange: event => setIsPlaying(event.data === 1),
        onError: () => { pendingSeek.current = null; setFailed(true); setIsPlaying(false) },
      },
    })
    player.current = instance
    return () => { player.current = null; instance.destroy(); holder.replaceChildren() }
  }, [apiReady, lesson.youtube_video_id])

  React.useEffect(() => {
    if (!ready) return
    const timer = window.setInterval(() => {
      try { const value = player.current?.getCurrentTime(); if (typeof value === "number" && Number.isFinite(value)) setTime(value) } catch { /* Player is being disposed. */ }
    }, 250)
    return () => window.clearInterval(timer)
  }, [ready])

  function seek(seconds: number) {
    if (failed) return
    if (!player.current || !ready) { pendingSeek.current = seconds; return }
    player.current.seekTo(seconds, true)
    player.current.playVideo()
    setTime(seconds)
  }

  const transcriptTime = time - TRANSCRIPT_OFFSET_SECONDS
  const active = segments.findIndex(segment => transcriptTime >= segment.start_seconds && transcriptTime < segment.end_seconds)
  const activeDialogue = activeDialogueLineIndex(active >= 0 ? segments[active] : undefined, transcriptTime)
  const durationSeconds = segments.length > 0 ? segments[segments.length - 1].end_seconds : 0
  const progressPct = durationSeconds > 0 ? Math.max(0, Math.min(100, (Math.max(0, transcriptTime) / durationSeconds) * 100)) : 0

  function stepSegment(delta: number) {
    if (segments.length === 0) return
    const baseIndex = active >= 0 ? active : delta > 0 ? -1 : 0
    const targetIndex = Math.max(0, Math.min(segments.length - 1, baseIndex + delta))
    seek(segments[targetIndex].start_seconds)
  }

  function cycleSpeed() {
    if (controlsDisabled || speedOptions.length <= 1) return
    const currentIdx = speedOptions.findIndex(o => o.rate === selectedSpeed.rate)
    const next = speedOptions[(currentIdx + 1) % speedOptions.length]
    player.current?.setPlaybackRate(next.rate)
  }

  React.useEffect(() => {
    if (!autoScroll || active < 0) return
    let timer: number | undefined
    function followActive() {
      const remaining = 5000 - (Date.now() - lastManualScroll.current)
      if (remaining > 0) { timer = window.setTimeout(followActive, remaining); return }
      const list = transcript.current
      const segmentRow = list?.querySelector<HTMLElement>(`[data-segment-index="${active}"]`)
      const row = segmentRow?.querySelector<HTMLElement>(`[data-dialogue-index="${activeDialogue}"]`) ?? segmentRow
      if (!list || !row) return
      const listRect = list.getBoundingClientRect()
      const rowRect = row.getBoundingClientRect()
      const top = list.scrollTop + rowRect.top - listRect.top - list.clientTop
      const target = Math.max(0, Math.min(top, list.scrollHeight - list.clientHeight))
      const start = list.scrollTop
      if (Math.abs(start - target) < 1) return
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        list.scrollTop = target
        return
      }
      let started: number | undefined
      const animate = (now: number) => {
        started ??= now
        const duration = playbackRate <= 0.5 ? 1700 : playbackRate < 1 ? 1300 : 850
        const progress = Math.min(1, (now - started) / duration)
        const eased = (1 - Math.cos(Math.PI * progress)) / 2
        list.scrollTop = start + (target - start) * eased
        if (progress < 1) scrollFrame.current = window.requestAnimationFrame(animate)
        else scrollFrame.current = null
      }
      scrollFrame.current = window.requestAnimationFrame(animate)
    }
    followActive()
    return () => {
      if (timer !== undefined) window.clearTimeout(timer)
      if (scrollFrame.current !== null) window.cancelAnimationFrame(scrollFrame.current)
      scrollFrame.current = null
    }
  }, [active, activeDialogue, autoScroll, playbackRate])

  function markManualScroll() {
    lastManualScroll.current = Date.now()
    if (scrollFrame.current !== null) window.cancelAnimationFrame(scrollFrame.current)
    scrollFrame.current = null
  }

  function renderControls(includeSpeed = true) {
    return <>
      <Button size="sm" variant={autoScroll ? "default" : "outline"} aria-pressed={autoScroll} onClick={() => { lastManualScroll.current = 0; setAutoScroll(value => !value) }}><ListRestart /> Auto-scroll</Button>
      <Button size="sm" variant={showPinyin ? "default" : "outline"} aria-pressed={showPinyin} onClick={() => setShowPinyin(v => !v)}><Eye /> Pinyin</Button>
      <Button size="sm" variant={showTranslation ? "default" : "outline"} aria-pressed={showTranslation} onClick={() => setShowTranslation(v => !v)}><Languages /> Arti</Button>
      {includeSpeed && (
        <Select value={String(selectedSpeed.rate)} disabled={controlsDisabled} onValueChange={value => player.current?.setPlaybackRate(Number(value))}>
          <SelectTrigger disabled={controlsDisabled} hideIcon aria-label="Kecepatan video dan transkrip" data-slot="button" data-bottom-accent="on"
            className={buttonVariants({ size: "sm", className: "w-auto gap-1.5" })}>
            <Gauge className="size-3.5" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {speedOptions.map(({ rate, label }) => <SelectItem key={rate} value={String(rate)}>{label}</SelectItem>)}
          </SelectContent>
        </Select>
      )}
    </>
  }

  return <main className={theaterMode ? "pb-20 pt-[56.25vw] md:space-y-5 md:p-6 md:pb-6 md:pt-6" : "space-y-4 p-4 pb-20 sm:p-6 md:space-y-5 md:pb-6"}>
    <Script src="https://www.youtube.com/iframe_api" strategy="afterInteractive" onReady={() => { if ((window as YoutubeWindow).YT?.Player) setApiReady(true) }} onError={() => setFailed(true)} />
    <Link href="/dashboard/video" className={theaterMode ? "hidden items-center gap-2 text-sm text-muted-foreground hover:text-primary md:inline-flex" : "inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"}><ArrowLeft className="size-4" /> Semua video</Link>
    <header className={theaterMode ? "hidden space-y-1 md:block" : "space-y-1"}>
      <h1 className="text-xl font-bold sm:text-2xl">{lesson.title}</h1>
      {lesson.title_zh && <p className="font-hanzi text-base text-muted-foreground">{lesson.title_zh}</p>}
      {lesson.description && <p className="text-xs text-muted-foreground sm:text-sm">{lesson.description}</p>}
      <a href={lesson.youtube_url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 break-words text-xs text-primary hover:underline sm:text-sm"><ExternalLink className="size-3.5 shrink-0" /> {lesson.source_name ? `Sumber: ${lesson.source_name}` : "Buka sumber YouTube"}</a>
    </header>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className={theaterMode ? "fixed inset-x-0 top-0 z-40 w-full bg-black md:static md:space-y-3 md:bg-transparent" : "w-full space-y-3"}>
        <div className={theaterMode ? "relative aspect-video w-full overflow-hidden bg-black text-white md:rounded-2xl md:border md:border-border" : "relative aspect-video w-full overflow-hidden rounded-2xl border border-border bg-black text-white"}>
          <div ref={container} className="absolute inset-0 h-full w-full [&_iframe]:!absolute [&_iframe]:!inset-0 [&_iframe]:block [&_iframe]:!h-full [&_iframe]:!w-full" />
          {!ready && !failed && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm">Memuat pemutar…</span>}
          {failed && <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm">Video tidak dapat diputar di sini. Buka di YouTube melalui tautan di bawah.</div>}
        </div>
      </section>
      <section className={theaterMode ? "fixed inset-x-0 top-[56.25vw] bottom-0 z-20 flex flex-col bg-card px-2.5 pt-2.5 pb-0 md:static md:block md:space-y-3 md:rounded-2xl md:border md:border-border md:p-4" : "rounded-2xl border border-border bg-card p-3 sm:p-4 md:space-y-3"}>
        <div className="hidden flex-wrap items-center justify-between gap-2 md:flex">
          <h2 className="font-semibold">Transkrip</h2>
          <div className="flex flex-wrap gap-2">{renderControls()}</div>
        </div>
        <div ref={transcript} onWheel={markManualScroll} onTouchMove={markManualScroll} className={theaterMode ? "min-h-0 flex-1 space-y-2 overflow-y-auto pr-1 pb-[calc(5rem+env(safe-area-inset-bottom))] md:max-h-[65vh] md:pb-0" : "max-h-[calc(100svh-18rem)] space-y-2 overflow-y-auto pr-1 md:max-h-[65vh]"}>
          {segments.map((segment, index) => {
            const lines = videoDialogueLines(segment)
            const lineStarts = dialogueLineStartTimes(segment)
            return <div key={segment.id} data-segment-index={index} className="space-y-2">
              {lines.map((line, lineIndex) => {
                const isCurrentLine = active === index && activeDialogue === lineIndex
                return <button type="button" key={lineIndex} data-dialogue-index={lineIndex}
                  onClick={() => seek(lineStarts[lineIndex] ?? segment.start_seconds)}
                  aria-current={isCurrentLine ? "true" : undefined}
                  style={{ transitionDuration: playbackRate < 1 ? "600ms" : "200ms" }}
                  className={`block w-full rounded-xl border p-3 text-left transition-colors ${isCurrentLine ? "border-primary bg-primary/10" : "border-border bg-background hover:border-primary/50"}`}>
                  {showPinyin && line.pinyin && <span className="block text-xs sm:text-sm"><TonePinyin text={line.pinyin} /></span>}
                  {line.hanzi && <span className="block font-hanzi text-lg sm:text-xl">{line.hanzi}</span>}
                  {showTranslation && line.translation_id && <span className="mt-1 block text-xs text-muted-foreground sm:text-sm">{line.translation_id}</span>}
                </button>
              })}
            </div>
          })}
        </div>
      </section>
    </div>

    {/* Floating glass player dock (mobile) matching Membaca play mode */}
    {settingsOpen && (
      <>
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/25 md:hidden"
          onClick={() => setSettingsOpen(false)}
        />
        <div
          role="dialog"
          aria-label="Pengaturan transkrip"
          className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 rounded-2xl border border-border bg-card p-4 shadow-xl md:hidden"
        >
          <p className="mb-3 text-sm font-semibold">Pengaturan transkrip</p>
          <div className="grid grid-cols-3 gap-2 [&>button]:h-9 [&>button]:w-full [&>button]:px-2 [&>button]:text-xs">
            {renderControls(false)}
          </div>
        </div>
      </>
    )}
    {settingsOpen && (
      <>
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/25 md:hidden"
          onClick={() => setSettingsOpen(false)}
        />
        <div
          role="dialog"
          aria-label="Pengaturan transkrip"
          className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-40 rounded-2xl border border-border bg-card p-4 shadow-xl md:hidden"
        >
          <p className="mb-3 text-sm font-semibold">Pengaturan transkrip</p>
          <div className="grid grid-cols-3 gap-2 [&>button]:h-9 [&>button]:w-full [&>button]:px-2 [&>button]:text-xs">
            {renderControls(false)}
          </div>
        </div>
      </>
    )}
    <footer className="pointer-events-none fixed inset-x-0 bottom-3 z-30 px-3 pb-[env(safe-area-inset-bottom)] md:hidden">
      <div className="pointer-events-auto mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-border/70 bg-background/90 shadow-[0_12px_36px_-10px_rgba(0,0,0,0.22)] backdrop-blur-xl dark:shadow-[0_16px_44px_-10px_rgba(0,0,0,0.55)]">
        <div className="h-[3px] w-full bg-muted">
          <div
            className="h-full bg-primary transition-[width] duration-300 ease-out"
            style={{ width: `${progressPct}%` }}
          />
        </div>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2.5">
          {/* Left: Speed cycle */}
          <div className="flex min-w-0 items-center">
            <button
              type="button"
              data-bottom-accent="off"
              disabled={controlsDisabled || speedOptions.length <= 1}
              onClick={cycleSpeed}
              aria-label="Ubah kecepatan video"
              className="cursor-pointer rounded-lg bg-muted/70 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              {selectedSpeed.rate}x
            </button>
          </div>

          {/* Center: Prev / Play-Pause / Next */}
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-bottom-accent="off"
              disabled={controlsDisabled || segments.length === 0 || active <= 0}
              onClick={() => stepSegment(-1)}
              aria-label="Segmen sebelumnya"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>
            <button
              type="button"
              data-bottom-accent="off"
              disabled={controlsDisabled}
              onClick={() => isPlaying ? player.current?.pauseVideo() : player.current?.playVideo()}
              aria-label={isPlaying ? "Jeda video" : "Putar video"}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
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
              disabled={controlsDisabled || segments.length === 0 || active >= segments.length - 1}
              onClick={() => stepSegment(1)}
              aria-label="Segmen berikutnya"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>
          </div>

          {/* Right: Lebar layar + Pengaturan transkrip */}
          <div className="flex items-center justify-end gap-1.5">
            <button
              type="button"
              data-bottom-accent="off"
              onClick={() => setTheaterMode(v => !v)}
              aria-pressed={theaterMode}
              aria-label={theaterMode ? "Keluar mode lebar layar" : "Mode lebar layar"}
              title={theaterMode ? "Keluar mode lebar layar" : "Mode lebar layar"}
              className={`flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg transition-colors ${theaterMode ? "bg-primary/15 text-primary" : "bg-muted/70 text-muted-foreground hover:bg-muted hover:text-foreground"}`}
            >
              {theaterMode ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </button>
            <button
              type="button"
              data-bottom-accent="off"
              onClick={() => setSettingsOpen(v => !v)}
              aria-expanded={settingsOpen}
              aria-haspopup="dialog"
              aria-label="Pengaturan transkrip"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-muted/70 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  </main>
}
