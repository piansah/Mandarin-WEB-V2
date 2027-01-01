"use client"

import * as React from "react"
import Link from "next/link"
import Script from "next/script"
import { toast } from "sonner"
import { ArrowLeft, Clock, Pause, Play, Plus, Save, Scissors, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { TonePinyin } from "@/components/tone-pinyin"
import { updateVideo } from "@/app/dashboard/admin/video/actions"
import {
  TRANSCRIPT_OFFSET_SECONDS,
  activeDialogueLineIndex,
  canSplitDialogueSegment,
  dialogueLineStartTimes,
  formatVideoTime,
  formatVideoTimePrecise,
  inferVideoSeries,
  parseVideoImport,
  parseVideoTimeInput,
  splitDialogueSegments,
  videoDialogueLines,
  youtubeId,
  type VideoImport,
  type VideoLesson,
  type VideoSegment,
} from "@/lib/video-lessons"

const PAGE_SIZE = 20
const fieldClass = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
type Segment = VideoImport["segments"][number] & { key: number; start_input?: string; end_input?: string }

type EditorPlayer = {
  getCurrentTime(): number
  seekTo(seconds: number, allowSeekAhead: boolean): void
  playVideo(): void
  pauseVideo(): void
  destroy(): void
}

type YoutubeEditorWindow = Window & {
  YT?: {
    Player: new (element: HTMLElement, options: {
      videoId: string
      width: string
      height: string
      playerVars: { origin: string; playsinline: number }
      events: { onReady: () => void; onStateChange?: (event: { data: number }) => void; onError: () => void }
    }) => EditorPlayer
  }
  onYouTubeIframeAPIReady?: () => void
}

export function VideoEditor({ lesson, segments }: { lesson: VideoLesson; segments: VideoSegment[] }) {
  const [metadata, setMetadata] = React.useState({ title: lesson.title, title_zh: lesson.title_zh ?? "", series_name: lesson.series_name?.trim() || inferVideoSeries(lesson.title), youtube_url: lesson.youtube_url, source_name: lesson.source_name ?? "", description: lesson.description ?? "", duration_seconds: lesson.duration_seconds?.toString() ?? "" })
  const [rows, setRows] = React.useState<Segment[]>(segments.map((s, key) => ({ key, segment_index: key, start_seconds: s.start_seconds, end_seconds: s.end_seconds, hanzi: s.hanzi, pinyin: s.pinyin, translation_id: s.translation_id })))
  const nextKey = React.useRef(segments.length)
  const [page, setPage] = React.useState(0)
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState("")
  const [removeKey, setRemoveKey] = React.useState<number | null>(null)
  const playerContainer = React.useRef<HTMLDivElement>(null)
  const playerRef = React.useRef<EditorPlayer | null>(null)
  const previewTranscriptRef = React.useRef<HTMLDivElement>(null)
  const editTranscriptRef = React.useRef<HTMLFieldSetElement>(null)
  const lastSyncedSegmentRef = React.useRef(-1)
  const pendingEditScrollRef = React.useRef<number | null>(null)
  const pendingSeek = React.useRef<number | null>(null)
  const [apiReady, setApiReady] = React.useState(false)
  const [playerReady, setPlayerReady] = React.useState(false)
  const [playerFailed, setPlayerFailed] = React.useState(false)
  const [currentTime, setCurrentTime] = React.useState(0)
  const [isPlaying, setIsPlaying] = React.useState(false)
  const [timeUnit, setTimeUnit] = React.useState<"min_sec" | "seconds">("min_sec")
  const activeVideoId = youtubeId(metadata.youtube_url) ?? lesson.youtube_video_id
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pages - 1)
  const transcriptTime = currentTime - TRANSCRIPT_OFFSET_SECONDS
  const activeSegmentIndex = rows.findIndex(row => transcriptTime >= row.start_seconds && transcriptTime < row.end_seconds)
  const activeLineIndex = activeDialogueLineIndex(activeSegmentIndex >= 0 ? rows[activeSegmentIndex] : undefined, transcriptTime)
  const hasMultiLineRows = rows.some(row => videoDialogueLines(row).length > 1)
  const hasSplittableRows = rows.some(canSplitDialogueSegment)

  React.useEffect(() => {
    const win = window as YoutubeEditorWindow
    const previous = win.onYouTubeIframeAPIReady
    const callback = () => { previous?.(); setApiReady(true) }
    win.onYouTubeIframeAPIReady = callback
    if (win.YT?.Player) setApiReady(true)
    return () => { if (win.onYouTubeIframeAPIReady === callback) win.onYouTubeIframeAPIReady = previous }
  }, [])

  React.useEffect(() => {
    const win = window as YoutubeEditorWindow
    if (!apiReady || !win.YT?.Player || !playerContainer.current || !activeVideoId) return
    setPlayerReady(false)
    setPlayerFailed(false)
    const holder = playerContainer.current
    const target = document.createElement("div")
    holder.replaceChildren(target)
    const instance = new win.YT.Player(target, {
      videoId: activeVideoId,
      width: "100%",
      height: "100%",
      playerVars: { origin: window.location.origin, playsinline: 1 },
      events: {
        onReady: () => {
          setPlayerReady(true)
          if (pendingSeek.current !== null && playerRef.current) {
            playerRef.current.seekTo(pendingSeek.current, true)
            playerRef.current.playVideo()
            pendingSeek.current = null
          }
        },
        onStateChange: (event) => {
          setIsPlaying(event.data === 1)
        },
        onError: () => {
          pendingSeek.current = null
          setIsPlaying(false)
          setPlayerFailed(true)
        },
      },
    })
    playerRef.current = instance
    return () => {
      playerRef.current = null
      instance.destroy()
      holder.replaceChildren()
    }
  }, [apiReady, activeVideoId])

  React.useEffect(() => {
    if (!playerReady) return
    const timer = window.setInterval(() => {
      try {
        const value = playerRef.current?.getCurrentTime()
        if (typeof value === "number" && Number.isFinite(value)) setCurrentTime(value)
      } catch {
        // Player is being disposed.
      }
    }, 250)
    return () => window.clearInterval(timer)
  }, [playerReady])

  React.useEffect(() => {
    if (activeSegmentIndex < 0) return
    const list = previewTranscriptRef.current
    const segmentEl = list?.querySelector<HTMLElement>(`[data-preview-segment="${activeSegmentIndex}"]`)
    const lineEl = segmentEl?.querySelector<HTMLElement>(`[data-preview-line="${activeLineIndex}"]`) ?? segmentEl
    if (!list || !lineEl) return
    const listRect = list.getBoundingClientRect()
    const lineRect = lineEl.getBoundingClientRect()
    const targetTop = list.scrollTop + lineRect.top - listRect.top - list.clientTop
    list.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" })
  }, [activeSegmentIndex, activeLineIndex])

  React.useEffect(() => {
    const list = editTranscriptRef.current
    const scrollToSegment = (segmentIndex: number) => {
      const cardEl = list?.querySelector<HTMLElement>(`[data-edit-segment="${segmentIndex}"]`)
      if (!list || !cardEl) return
      const listRect = list.getBoundingClientRect()
      const cardRect = cardEl.getBoundingClientRect()
      const targetTop = list.scrollTop + cardRect.top - listRect.top - list.clientTop
      list.scrollTo({ top: Math.max(0, targetTop), behavior: "smooth" })
    }

    if (pendingEditScrollRef.current !== null && Math.floor(pendingEditScrollRef.current / PAGE_SIZE) === currentPage) {
      const segmentToScroll = pendingEditScrollRef.current
      pendingEditScrollRef.current = null
      scrollToSegment(segmentToScroll)
      return
    }

    if (lastSyncedSegmentRef.current === activeSegmentIndex) return
    lastSyncedSegmentRef.current = activeSegmentIndex
    if (activeSegmentIndex < 0) return
    const activeEl = document.activeElement
    const isEditingField = activeEl instanceof HTMLInputElement || activeEl instanceof HTMLTextAreaElement
    if (list && isEditingField && list.contains(activeEl)) return

    const targetPage = Math.floor(activeSegmentIndex / PAGE_SIZE)
    if (targetPage !== currentPage) {
      pendingEditScrollRef.current = activeSegmentIndex
      setPage(targetPage)
      return
    }
    scrollToSegment(activeSegmentIndex)
  }, [activeSegmentIndex, currentPage])

  function seekTo(seconds: number) {
    if (playerFailed) return
    if (!playerRef.current || !playerReady) {
      pendingSeek.current = seconds
      return
    }
    playerRef.current.seekTo(seconds, true)
    playerRef.current.playVideo()
    setIsPlaying(true)
    setCurrentTime(seconds)
  }

  function toggleSegmentPlayback(isCurrentSegment: boolean, seconds: number) {
    if (isCurrentSegment && isPlaying) {
      playerRef.current?.pauseVideo()
      setIsPlaying(false)
      return
    }
    seekTo(seconds)
  }

  function changeRow(key: number, patch: Partial<Segment>) {
    setRows(items => items.map(item => item.key === key ? { ...item, ...patch } : item)); setMessage("")
  }

  function addRow() {
    const start = rows.at(-1)?.end_seconds ?? 0
    const key = nextKey.current++
    setRows(items => [...items, { key, segment_index: items.length, start_seconds: start, end_seconds: start + 1, hanzi: "", pinyin: "", translation_id: "" }])
    setPage(Math.floor(rows.length / PAGE_SIZE)); setMessage("")
  }

  function toggleTimeUnit() {
    setTimeUnit(prev => (prev === "min_sec" ? "seconds" : "min_sec"))
    setRows(items => items.map(item => ({ ...item, start_input: undefined, end_input: undefined })))
  }

  function splitMultiLineRows() {
    const split = splitDialogueSegments(rows)
    setRows(split.map(segment => ({ ...segment, key: nextKey.current++ })))
    setPage(0)
    const remainingMulti = split.filter(row => videoDialogueLines(row).length > 1).length
    if (remainingMulti > 0) {
      const msg = split.length === rows.length
        ? "Segmen multi-baris tidak dapat dipecah otomatis karena jumlah baris Hanzi, Pinyin, dan Terjemahan belum sama."
        : `Semua halaman dipecah menjadi ${split.length} segmen (${remainingMulti} segmen belum dipecah karena baris Hanzi/Pinyin/Arti belum sama).`
      setMessage(msg)
      toast.warning(msg)
      return
    }
    const msg = `Semua segmen di seluruh halaman dipecah menjadi ${split.length} baris. Klik Simpan perubahan untuk menyimpan.`
    setMessage(msg)
    toast.success(msg)
  }

  function handleEnterToSave(e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing || busy) return
    e.preventDefault()
    void save()
  }

  async function save() {
    setMessage("")
    const resolveTime = (rawText: string | undefined, fallback: number, segmentNumber: number, fieldLabel: string): number => {
      if (rawText === undefined) return fallback
      if (timeUnit === "min_sec") {
        const parsed = parseVideoTimeInput(rawText)
        if (parsed === null) {
          throw new Error(`Format waktu ${fieldLabel} di segmen ${segmentNumber} tidak valid (gunakan menit:detik atau menit.detik, mis. 1:30 atau 1.30).`)
        }
        return parsed
      }
      if (rawText.trim() === "" || !Number.isFinite(Number(rawText))) {
        throw new Error(`Waktu ${fieldLabel} di segmen ${segmentNumber} wajib diisi angka.`)
      }
      return Number(rawText)
    }
    let parsed: VideoImport
    let raw: string
    try {
      raw = JSON.stringify({
        ...metadata,
        youtube_video_id: youtubeId(metadata.youtube_url),
        duration_seconds: metadata.duration_seconds === "" ? null : Number(metadata.duration_seconds),
        segments: rows.map((row, segment_index) => ({
          segment_index,
          start_seconds: resolveTime(row.start_input, row.start_seconds, segment_index + 1, "Mulai"),
          end_seconds: resolveTime(row.end_input, row.end_seconds, segment_index + 1, "Selesai"),
          hanzi: row.hanzi,
          pinyin: row.pinyin,
          translation_id: row.translation_id,
        })),
      })
      parsed = parseVideoImport(raw)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Data tidak valid."
      setMessage(errorMessage)
      toast.error(errorMessage)
      return
    }
    setBusy(true)
    try {
      const result = await updateVideo(lesson.id, raw)
      if (!result.error) {
        setRows(prev => parsed.segments.map((segment, index) => ({ ...segment, key: prev[index]?.key ?? nextKey.current++ })))
        setMessage("Perubahan berhasil disimpan.")
        toast.success("Perubahan berhasil disimpan.")
      } else {
        setMessage(result.error)
        toast.error(result.error)
      }
    } catch {
      const errorMessage = "Perubahan gagal disimpan. Pastikan migrasi edit video sudah dijalankan."
      setMessage(errorMessage)
      toast.error(errorMessage)
    }
    finally { setBusy(false) }
  }

  return <main className="space-y-6 p-4 sm:p-6">
    <Script src="https://www.youtube.com/iframe_api" strategy="afterInteractive" onReady={() => { if ((window as YoutubeEditorWindow).YT?.Player) setApiReady(true) }} onError={() => setPlayerFailed(true)} />
    <Link href="/dashboard/admin/video" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Kelola Video</Link>
    <header><h1 className="text-2xl font-bold">Edit Video</h1><p className="text-sm text-muted-foreground">{lesson.is_published ? "Perubahan akan langsung terlihat setelah disimpan." : "Edit metadata dan transkrip materi ini."}</p></header>
    <div className="grid gap-6 md:h-[max(640px,calc(100dvh-11rem))] md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] md:items-stretch">
      <div className="flex flex-col gap-4 md:h-full md:min-h-0">
        <section className="shrink-0 space-y-2 rounded-2xl border border-border bg-card p-3 sm:p-4">
          <div className="relative aspect-video overflow-hidden rounded-xl border border-border bg-black text-white">
            <div ref={playerContainer} className="absolute inset-0 [&_iframe]:h-full [&_iframe]:w-full" />
            {!playerReady && !playerFailed && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm">Memuat pemutar…</span>}
            {playerFailed && <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm">Video tidak dapat diputar di sini.</div>}
          </div>
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Posisi video: <strong className="font-mono text-foreground">{formatVideoTime(currentTime)}</strong> ({currentTime.toFixed(2)} dtk)</span>
            <a href={metadata.youtube_url || lesson.youtube_url} target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">Buka di YouTube</a>
          </div>
        </section>
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4 md:min-h-0 md:flex-1">
          <div className="flex shrink-0 items-center justify-between gap-2">
            <h2 className="text-sm font-semibold">Pratinjau Transkrip (Tampilan User)</h2>
            <span className="text-xs text-muted-foreground">{rows.length} segmen</span>
          </div>
          <div ref={previewTranscriptRef} className="max-h-[40vh] space-y-2 overflow-y-auto pr-1 md:min-h-0 md:max-h-none md:flex-1">
            {rows.map((row, index) => {
              const lines = videoDialogueLines(row)
              const lineStarts = dialogueLineStartTimes(row)
              return <div key={row.key} data-preview-segment={index} className="space-y-2">
                {lines.map((line, lineIndex) => {
                  const isCurrentLine = activeSegmentIndex === index && activeLineIndex === lineIndex
                  return <button type="button" key={lineIndex} data-preview-line={lineIndex} data-bottom-accent="off"
                    onClick={() => seekTo(lineStarts[lineIndex] ?? row.start_seconds)}
                    aria-current={isCurrentLine ? "true" : undefined}
                    className={`block w-full rounded-xl border p-3 text-left transition-colors ${isCurrentLine ? "border-primary bg-primary/10" : "border-border bg-background hover:border-primary/50"}`}>
                    <span className="text-xs text-muted-foreground">#{index + 1}.{lineIndex + 1} · {formatVideoTime(lineStarts[lineIndex] ?? row.start_seconds)}</span>
                    {line.pinyin && <span className="block text-xs sm:text-sm"><TonePinyin text={line.pinyin} /></span>}
                    {line.hanzi && <span className="block font-hanzi text-lg sm:text-xl">{line.hanzi}</span>}
                    {line.translation_id && <span className="mt-1 block text-xs text-muted-foreground sm:text-sm">{line.translation_id}</span>}
                  </button>
                })}
              </div>
            })}
          </div>
        </section>
      </div>
      <div className="flex flex-col gap-4 md:h-full md:min-h-0">
        <details className="shrink-0 rounded-2xl border border-border bg-card p-4 sm:p-5 md:max-h-[45%] md:overflow-y-auto">
          <summary className="cursor-pointer text-sm font-semibold">Informasi video</summary>
          <fieldset disabled={busy} className="mt-4 space-y-3">
            {([ ["title", "Judul"], ["title_zh", "Judul Mandarin"], ["series_name", "Nama seri"], ["youtube_url", "URL YouTube"], ["source_name", "Nama kreator"], ["description", "Deskripsi"] ] as const).map(([key, label]) => <label key={key} className="block space-y-1 text-sm font-medium"><span>{label}</span><input className={fieldClass} value={metadata[key]} onChange={e => { setMetadata(m => ({ ...m, [key]: e.target.value })); setMessage("") }} onKeyDown={handleEnterToSave} /></label>)}
            <div className="grid gap-3">
              <label className="space-y-1 text-sm font-medium"><span>Durasi (detik)</span><input className={fieldClass} type="number" min="0.001" step="any" value={metadata.duration_seconds} onChange={e => setMetadata(m => ({ ...m, duration_seconds: e.target.value }))} onKeyDown={handleEnterToSave} /></label>
            </div>
          </fieldset>
        </details>
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4 md:min-h-0 md:flex-1">
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">Transkrip · {rows.length} segmen</h2>
              <p className="text-xs text-muted-foreground">
                Posisi video: <strong className="font-mono text-foreground">{formatVideoTime(currentTime)}</strong> ({currentTime.toFixed(2)} dtk)
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={busy} onClick={toggleTimeUnit} title="Ubah satuan waktu input antara Menit.Detik dan Detik">
                <Clock className="size-3.5" /> {timeUnit === "min_sec" ? "Menit.Detik" : "Detik"}
              </Button>
              {(hasSplittableRows || hasMultiLineRows) && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={busy || !hasSplittableRows}
                  onClick={splitMultiLineRows}
                  title={
                    hasSplittableRows
                      ? "Pecah seluruh segmen multi-baris di semua halaman sekaligus"
                      : "Tidak ada segmen multi-baris yang bisa dipecah otomatis (jumlah baris Hanzi/Pinyin/Arti belum sama)"
                  }
                >
                  <Scissors /> Pecah multi-baris
                </Button>
              )}
              <Button variant="outline" size="sm" disabled={busy || rows.length >= 500} onClick={addRow}><Plus /> Tambah segmen</Button>
            </div>
          </div>
          <fieldset ref={editTranscriptRef} disabled={busy} className="space-y-3 md:min-h-0 md:flex-1 md:overflow-y-auto md:pr-1">
            {rows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((row, offset) => {
              const segmentIndex = currentPage * PAGE_SIZE + offset
              const isCurrentSegment = activeSegmentIndex === segmentIndex
              return <div
                key={row.key}
                data-edit-segment={segmentIndex}
                aria-current={isCurrentSegment ? "true" : undefined}
                className={`space-y-3 rounded-xl border p-4 transition-colors ${isCurrentSegment ? "border-primary bg-primary/10" : "border-border bg-background"}`}
              >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">Segmen {segmentIndex + 1}</span>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    data-bottom-accent="off"
                    className="gap-1 rounded-full text-primary"
                    aria-label={isCurrentSegment && isPlaying ? `Jeda video di segmen ${segmentIndex + 1}` : `Putar segmen ${segmentIndex + 1}`}
                    onClick={() => toggleSegmentPlayback(isCurrentSegment, row.start_seconds)}
                  >
                    {isCurrentSegment && isPlaying ? <Pause className="size-3" /> : <Play className="size-3" />} {formatVideoTime(row.start_seconds)}
                  </Button>
                </div>
                {removeKey === row.key ? <div className="flex gap-2"><Button size="sm" variant="destructive" onClick={() => { setRows(items => items.filter(item => item.key !== row.key)); setRemoveKey(null); setMessage("") }}>Ya, hapus</Button><Button size="sm" variant="outline" onClick={() => setRemoveKey(null)}>Batal</Button></div> : <Button size="icon-sm" variant="ghost" aria-label="Hapus segmen" onClick={() => setRemoveKey(row.key)}><Trash2 /></Button>}
              </div>
              <div className="grid grid-cols-2 gap-3">{([ ["start_seconds", "Mulai"], ["end_seconds", "Selesai"] ] as const).map(([key, label]) => {
              const inputKey = key === "start_seconds" ? "start_input" : "end_input"
              const formattedDefault = timeUnit === "min_sec" ? formatVideoTimePrecise(row[key]) : String(row[key])
              const secondaryHint = timeUnit === "min_sec" ? `${row[key]} dtk` : formatVideoTimePrecise(row[key])
              return <div key={key} className="space-y-1">
                <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
                  <label htmlFor={`seg-${row.key}-${key}`}>{label} <span className="font-mono text-[11px] opacity-80">({secondaryHint})</span></label>
                  <button
                    type="button"
                    data-bottom-accent="off"
                    className="text-[11px] font-medium text-primary hover:underline"
                    onClick={() => {
                      const v = Number(currentTime.toFixed(2))
                      changeRow(row.key, {
                        [key]: v,
                        [inputKey]: timeUnit === "min_sec" ? formatVideoTimePrecise(v) : String(v),
                      })
                    }}
                  >
                    Ambil
                  </button>
                </div>
                <input
                  id={`seg-${row.key}-${key}`}
                  className={fieldClass}
                  type={timeUnit === "min_sec" ? "text" : "number"}
                  inputMode="decimal"
                  min={timeUnit === "seconds" ? "0" : undefined}
                  step={timeUnit === "seconds" ? "any" : undefined}
                  placeholder={timeUnit === "min_sec" ? "0:00" : "0"}
                  value={row[inputKey] ?? formattedDefault}
                  onChange={e => {
                    const text = e.target.value
                    const parsed = timeUnit === "min_sec"
                      ? parseVideoTimeInput(text)
                      : (text.trim() !== "" && Number.isFinite(Number(text)) ? Number(text) : null)
                    changeRow(row.key, {
                      [inputKey]: text,
                      ...(parsed !== null ? { [key]: parsed } : {}),
                    })
                  }}
                  onKeyDown={handleEnterToSave}
                />
              </div>
            })}</div>
              {([ ["hanzi", "Hanzi"], ["pinyin", "Pinyin"], ["translation_id", "Terjemahan Indonesia"] ] as const).map(([key, label]) => <label key={key} className="block space-y-1 text-xs text-muted-foreground"><span>{label}</span><textarea rows={2} className={`${fieldClass} field-sizing-content min-h-[3.25rem] resize-none overflow-hidden`} value={row[key]} onChange={e => changeRow(row.key, { [key]: e.target.value })} onKeyDown={handleEnterToSave} /></label>)}
            </div>
            })}
          </fieldset>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Sebelumnya</Button><span className="text-sm">{currentPage + 1} / {pages}</span><Button variant="outline" size="sm" disabled={currentPage >= pages - 1} onClick={() => setPage(currentPage + 1)}>Berikutnya</Button></div>
            <Button disabled={busy} onClick={() => void save()}><Save /> {busy ? "Menyimpan…" : "Simpan perubahan"}</Button>
          </div>
          {message && <p role="status" className="shrink-0 text-sm text-muted-foreground">{message}</p>}
        </section>
      </div>
    </div>
  </main>
}
