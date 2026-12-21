"use client"

import * as React from "react"
import Link from "next/link"
import Script from "next/script"
import { ArrowLeft, Ellipsis, ExternalLink, Eye, Gauge, ListRestart, Languages, Pause, Play } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { TonePinyin } from "@/components/tone-pinyin"
import { formatVideoTime, videoDialogueLines, type VideoLesson, type VideoSegment } from "@/lib/video-lessons"

const TRANSCRIPT_OFFSET_SECONDS = 0.01
const SPEED_OPTIONS = [
  { rate: 1, label: "Normal" },
  { rate: 0.75, label: "Pelan" },
  { rate: 0.5, label: "Lambat" },
]

function dialogueLineStartTimes(segment: VideoSegment) {
  const lines = videoDialogueLines(segment)
  if (!lines.length) return []

  const duration = segment.end_seconds - segment.start_seconds
  const weights = lines.map(line => Math.max(1, Array.from(line.hanzi.replace(/\s/g, "")).length))
  const totalWeight = weights.reduce((sum, weight) => sum + weight, 0)
  let elapsedWeight = 0
  return weights.map(weight => {
    const start = segment.start_seconds + duration * elapsedWeight / totalWeight
    elapsedWeight += weight
    return start
  })
}

function activeDialogueLineIndex(segment: VideoSegment | undefined, time: number) {
  if (!segment) return -1
  const lineStarts = dialogueLineStartTimes(segment)
  if (!lineStarts.length) return -1
  for (let index = 0; index < lineStarts.length; index += 1) {
    if (index === lineStarts.length - 1 || time < lineStarts[index + 1]) return index
  }
  return lineStarts.length - 1
}

type Player = {
  getCurrentTime(): number; seekTo(seconds: number, allowSeekAhead: boolean): void; playVideo(): void; pauseVideo(): void; destroy(): void
  getAvailablePlaybackRates(): number[]; getPlaybackRate(): number; setPlaybackRate(rate: number): void
}
type YoutubeWindow = Window & {
  YT?: { Player: new (element: HTMLElement, options: {
    videoId: string; width: string; height: string; playerVars: { origin: string; playsinline: number }
    events: { onReady: () => void; onError: () => void; onPlaybackRateChange: (event: { data: number }) => void; onStateChange: (event: { data: number }) => void }
  }) => Player }
  onYouTubeIframeAPIReady?: () => void
}

export function VideoLessonPlayer({ lesson, segments }: { lesson: VideoLesson; segments: VideoSegment[] }) {
  const container = React.useRef<HTMLDivElement>(null)
  const player = React.useRef<Player | null>(null)
  const pendingSeek = React.useRef<number | null>(null)
  const transcript = React.useRef<HTMLDivElement>(null)
  const transcriptEnd = React.useRef<HTMLDivElement>(null)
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

  React.useEffect(() => {
    if (!autoScroll) {
      if (transcriptEnd.current) transcriptEnd.current.style.height = "0px"
      return
    }
    if (active < 0) return
    let timer: number | undefined
    function followActive() {
      const remaining = 5000 - (Date.now() - lastManualScroll.current)
      if (remaining > 0) { timer = window.setTimeout(followActive, remaining); return }
      const list = transcript.current
      const segmentRow = list?.querySelector<HTMLElement>(`[data-segment-index="${active}"]`)
      const row = segmentRow?.querySelector<HTMLElement>(`[data-dialogue-index="${activeDialogue}"]`) ?? segmentRow
      if (!list || !row) return
      // Allow even the final segment to reach the top of the panel.
      if (transcriptEnd.current) {
        transcriptEnd.current.style.height = `${Math.max(0, list.clientHeight - row.offsetHeight)}px`
      }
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

  function renderControls() {
    return <>
      <Button size="sm" variant={autoScroll ? "default" : "outline"} aria-pressed={autoScroll} onClick={() => { lastManualScroll.current = 0; setAutoScroll(value => !value) }}><ListRestart /> Auto-scroll</Button>
      <Button size="sm" variant={showPinyin ? "default" : "outline"} aria-pressed={showPinyin} onClick={() => setShowPinyin(v => !v)}><Eye /> Pinyin</Button>
      <Button size="sm" variant={showTranslation ? "default" : "outline"} aria-pressed={showTranslation} onClick={() => setShowTranslation(v => !v)}><Languages /> Arti</Button>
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
    </>
  }

  return <main className="space-y-5 p-4 sm:p-6">
    <Script src="https://www.youtube.com/iframe_api" strategy="afterInteractive" onReady={() => { if ((window as YoutubeWindow).YT?.Player) setApiReady(true) }} onError={() => setFailed(true)} />
    <Link href="/dashboard/video" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Semua video</Link>
    <header className="space-y-1">
      <h1 className="text-xl font-bold sm:text-2xl">{lesson.title}</h1>
      {lesson.title_zh && <p className="font-hanzi text-base text-muted-foreground">{lesson.title_zh}</p>}
      {lesson.description && <p className="text-xs text-muted-foreground sm:text-sm">{lesson.description}</p>}
      <a href={lesson.youtube_url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1.5 break-words text-xs text-primary hover:underline sm:text-sm"><ExternalLink className="size-3.5 shrink-0" /> {lesson.source_name ? `Sumber: ${lesson.source_name}` : "Buka sumber YouTube"}</a>
    </header>
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <section className="space-y-3">
        <div className="relative aspect-video overflow-hidden rounded-2xl border border-border bg-black text-white">
          <div ref={container} className="absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" />
          {!ready && !failed && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm">Memuat pemutar…</span>}
          {failed && <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm">Video tidak dapat diputar di sini. Buka di YouTube melalui tautan di bawah.</div>}
        </div>
      </section>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-3 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-semibold">Transkrip</h2>
          <div className="hidden flex-wrap gap-2 md:flex">{renderControls()}</div>
          <div className="flex items-center gap-2 md:hidden">
            <Button size="icon-sm" variant="outline" aria-label={isPlaying ? "Jeda video" : "Putar video"} title={isPlaying ? "Jeda video" : "Putar video"} disabled={!ready || failed} onClick={() => isPlaying ? player.current?.pauseVideo() : player.current?.playVideo()}>{isPlaying ? <Pause /> : <Play />}</Button>
            <Button size="icon-sm" variant="outline" aria-label="Pengaturan transkrip" aria-haspopup="dialog" onClick={() => setSettingsOpen(true)}><Ellipsis /></Button>
          </div>
        </div>
        <Dialog open={settingsOpen} onOpenChange={setSettingsOpen}>
          <DialogContent className="top-auto bottom-0 left-0 w-full max-w-none translate-x-0 translate-y-0 rounded-t-2xl rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:max-w-none">
            <DialogHeader><DialogTitle>Pengaturan transkrip</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-3 [&>button]:h-8 [&>button]:w-full">{settingsOpen && renderControls()}</div>
          </DialogContent>
        </Dialog>
        <div ref={transcript} onWheel={markManualScroll} onTouchMove={markManualScroll} className="max-h-[65vh] space-y-2 overflow-y-auto pr-1">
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
                  <span className="text-xs text-muted-foreground">#{segment.segment_index + 1}.{lineIndex + 1} · {formatVideoTime(lineStarts[lineIndex] ?? segment.start_seconds)}</span>
                  {showPinyin && line.pinyin && <span className="block text-xs sm:text-sm"><TonePinyin text={line.pinyin} /></span>}
                  {line.hanzi && <span className="block font-hanzi text-lg sm:text-xl">{line.hanzi}</span>}
                  {showTranslation && line.translation_id && <span className="mt-1 block text-xs text-muted-foreground sm:text-sm">{line.translation_id}</span>}
                </button>
              })}
            </div>
          })}
          <div ref={transcriptEnd} aria-hidden="true" className="pointer-events-none" />
        </div>
      </section>
    </div>
  </main>
}
