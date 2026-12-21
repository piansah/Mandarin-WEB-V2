"use client"

import * as React from "react"
import Link from "next/link"
import { Check, Download, Eye, FileJson, Film, Pencil, Trash2 } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatVideoTime, inferVideoSeries, parseVideoImport, type VideoImport, type VideoLesson } from "@/lib/video-lessons"
import { deleteVideo, exportVideo, importVideo, setVideoPublished } from "@/app/dashboard/admin/video/actions"

const example = JSON.stringify({
  title: "Judul bahasa Indonesia", title_zh: "中文标题", series_name: "Nama seri", youtube_url: "https://www.youtube.com/watch?v=abcdefghijk",
  youtube_video_id: "abcdefghijk", source_name: "Nama kreator",
  description: "Deskripsi materi", duration_seconds: null, is_published: false,
  segments: [{ segment_index: 0, start_seconds: 0, end_seconds: 3.5, hanzi: "什么是真正的财富？", pinyin: "Shénme shì zhēnzhèng de cáifù?", translation_id: "Apa kekayaan sejati?" }],
}, null, 2)

export function VideoAdmin({ lessons, loadError }: { lessons: VideoLesson[]; loadError?: string }) {
  const [raw, setRaw] = React.useState("")
  const [preview, setPreview] = React.useState<VideoImport | null>(null)
  const [message, setMessage] = React.useState("")
  const [busy, setBusy] = React.useState(false)
  const [confirmId, setConfirmId] = React.useState<string | null>(null)
  const [deleteError, setDeleteError] = React.useState("")
  const [deleteTitle, setDeleteTitle] = React.useState("")
  const [sourceFilter, setSourceFilter] = React.useState("all")
  const [seriesFilter, setSeriesFilter] = React.useState("all")
  const selectedLesson = lessons.find(lesson => lesson.id === confirmId)
  const titleMatches = !!selectedLesson?.title.trim() && deleteTitle.trim() === selectedLesson.title.trim()
  const sourceOptions = React.useMemo(() => {
    const sources = new Map<string, string>()
    for (const lesson of lessons) {
      const source = lesson.source_name?.trim() || "Tanpa sumber"
      const key = source.toLocaleLowerCase()
      if (!sources.has(key)) sources.set(key, source)
    }
    return [...sources.entries()].map(([key, name]) => ({ key, name }))
  }, [lessons])
  const seriesOptions = React.useMemo(() => {
    const seriesNames = new Map<string, string>()
    for (const lesson of lessons) {
      const series = lesson.series_name?.trim() || inferVideoSeries(lesson.title)
      const key = series.toLocaleLowerCase()
      if (!seriesNames.has(key)) seriesNames.set(key, series)
    }
    return [...seriesNames.entries()].map(([key, name]) => ({ key, name }))
  }, [lessons])
  const filteredLessons = React.useMemo(() => sourceFilter === "all"
    ? lessons
    : lessons.filter(lesson => `source:${(lesson.source_name?.trim() || "Tanpa sumber").toLocaleLowerCase()}` === sourceFilter), [lessons, sourceFilter])
  const filteredBySeries = React.useMemo(() => seriesFilter === "all"
    ? filteredLessons
    : filteredLessons.filter(lesson => `series:${(lesson.series_name?.trim() || inferVideoSeries(lesson.title)).toLocaleLowerCase()}` === seriesFilter), [filteredLessons, seriesFilter])
  const lessonGroups = React.useMemo(() => {
    const grouped = new Map<string, { series: string; videos: VideoLesson[] }>()
    for (const lesson of filteredBySeries) {
      const series = lesson.series_name?.trim() || inferVideoSeries(lesson.title)
      const key = series.toLocaleLowerCase()
      const group = grouped.get(key)
      if (group) group.videos.push(lesson)
      else grouped.set(key, { series, videos: [lesson] })
    }
    return [...grouped.values()]
  }, [filteredBySeries])

  function closeDelete() {
    setConfirmId(null)
    setDeleteTitle("")
    setDeleteError("")
  }

  async function confirmDelete() {
    if (!confirmId || busy || !titleMatches) return
    setBusy(true)
    setDeleteError("")
    try {
      const result = await deleteVideo(confirmId)
      if (result.error) { setDeleteError(result.error); return }
      closeDelete()
      setMessage("Materi dihapus.")
    } catch { setDeleteError("Materi gagal dihapus. Coba lagi.") }
    finally { setBusy(false) }
  }

  async function downloadVideo(id: string) {
    if (busy) return
    setBusy(true)
    setMessage("")
    try {
      const result = await exportVideo(id)
      if (!result.data) { setMessage(result.error ?? "Materi gagal diekspor."); return }
      const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      const filename = result.data.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").slice(0, 100).trim() || id
      link.href = url
      link.download = `${filename}.json`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setMessage("JSON berhasil diekspor.")
    } catch { setMessage("Materi gagal diekspor. Coba lagi.") }
    finally { setBusy(false) }
  }

  function inspect() {
    try { setPreview(parseVideoImport(raw)); setMessage("") }
    catch (error) { setPreview(null); setMessage(error instanceof Error ? error.message : "JSON tidak valid.") }
  }

  async function run(action: () => Promise<{ error?: string }>, success: string, clear = false) {
    setBusy(true); setMessage("")
    try {
      const result = await action()
      if (result.error) { setMessage(result.error); return }
      setMessage(success)
      if (clear) { setRaw(""); setPreview(null) }
      setConfirmId(null)
    } catch { setMessage("Operasi gagal. Coba lagi.") }
    finally { setBusy(false) }
  }

  return <main className="space-y-6 p-4 sm:p-6">
    <header className="space-y-1">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Film className="size-6 text-primary" /> Kelola Video</h1>
      <p className="text-sm text-muted-foreground">Impor materi dari JSON, periksa transkrip, lalu terbitkan.</p>
    </header>
    <section className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="video-json" className="font-semibold">Import JSON</label>
        <Button variant="outline" size="sm" disabled={busy} onClick={() => { setRaw(example); setPreview(null); setMessage("") }}><FileJson /> Contoh JSON</Button>
      </div>
      <textarea id="video-json" value={raw} disabled={busy} spellCheck={false} placeholder="Tempel JSON dari Gemini di sini…"
        onChange={event => { setRaw(event.target.value); setPreview(null); setMessage("") }}
        className="min-h-56 w-full resize-y rounded-xl border border-border bg-background p-3 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" />
      <Button variant="outline" disabled={!raw.trim() || busy} onClick={inspect}>Lihat pratinjau</Button>
      {preview && <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
        <h2 className="font-semibold">Pratinjau · {preview.title}</h2>
        <p className="text-sm text-muted-foreground">{preview.segments.length} segmen · Seri: {preview.series_name || inferVideoSeries(preview.title)} · {preview.source_name ?? "Kreator belum diisi"}</p>
        <div className="max-h-80 space-y-2 overflow-y-auto">
          {preview.segments.map(segment => <div key={segment.segment_index} className="rounded-lg border border-border bg-card p-3">
            <span className="text-xs text-muted-foreground">{formatVideoTime(segment.start_seconds)} – {formatVideoTime(segment.end_seconds)}</span>
            <p className="font-hanzi text-lg">{segment.hanzi}</p><p className="text-sm text-primary">{segment.pinyin}</p><p className="text-sm text-muted-foreground">{segment.translation_id}</p>
          </div>)}
        </div>
        <Button disabled={busy} onClick={() => void run(() => importVideo(raw), "Draf berhasil disimpan.", true)}><Check /> Simpan sebagai draf</Button>
      </div>}
      {message && <p role="status" className="break-words text-sm text-muted-foreground">{message}</p>}
    </section>
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Daftar video</h2>
        {!!lessons.length && <div className="flex flex-wrap gap-2">
          <Select value={seriesFilter} onValueChange={value => { if (value) setSeriesFilter(value) }}>
            <SelectTrigger aria-label="Filter berdasarkan seri" className="w-auto min-w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua seri</SelectItem>
              {seriesOptions.map(series => <SelectItem key={series.key} value={`series:${series.key}`}>{series.name}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={sourceFilter} onValueChange={value => { if (value) setSourceFilter(value) }}>
            <SelectTrigger aria-label="Filter berdasarkan nama sumber" className="w-auto min-w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Semua sumber</SelectItem>
              {sourceOptions.map(source => <SelectItem key={source.key} value={`source:${source.key}`}>{source.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>}
      </div>
      {loadError ? <p className="text-sm text-destructive">Gagal memuat tabel video. Pastikan migrasi sudah dijalankan. {loadError}</p> : !lessons.length ? <p className="text-sm text-muted-foreground">Belum ada video.</p> : !lessonGroups.length ? <p className="text-sm text-muted-foreground">Tidak ada video untuk sumber ini.</p> : lessonGroups.map(group => <div key={group.series.toLocaleLowerCase()} className="space-y-2">
        <h3 className="flex items-baseline gap-2 pt-2 text-sm font-semibold">{group.series}<span className="text-xs font-normal text-muted-foreground">{group.videos.length} video</span></h3>
        {group.videos.map(lesson => <article key={lesson.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
        <div><p className="font-semibold">{lesson.title}</p><p className="text-xs text-muted-foreground">{lesson.is_published ? "Terbit" : "Draf"}</p></div>
        <div className="flex flex-wrap gap-2">
          {lesson.is_published && <Link href={`/dashboard/video/${lesson.id}`} className={buttonVariants({ variant: "outline", size: "sm" })}><Eye /> Lihat</Link>}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void downloadVideo(lesson.id)}><Download /> Export JSON</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(() => setVideoPublished(lesson.id, !lesson.is_published), lesson.is_published ? "Materi dijadikan draf." : "Materi diterbitkan.")}>{lesson.is_published ? "Jadikan draf" : "Terbitkan"}</Button>
          <Link href={`/dashboard/admin/video?edit=${encodeURIComponent(lesson.id)}`} aria-label={`Edit ${lesson.title}`} title="Edit" className={buttonVariants({ variant: "outline", size: "icon-sm" })}><Pencil /></Link>
          <Button size="icon-sm" variant="destructive" aria-label={`Hapus ${lesson.title}`} title="Hapus" disabled={busy} onClick={() => { setDeleteTitle(""); setDeleteError(""); setConfirmId(lesson.id) }}><Trash2 /></Button>
        </div>
        </article>)}
      </div>)}
    </section>
    <Dialog open={confirmId !== null} onOpenChange={open => { if (!open && !busy) closeDelete() }}>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Hapus materi video?</DialogTitle>
          <DialogDescription>Materi {selectedLesson?.title ? `“${selectedLesson.title}”` : "ini"} beserta seluruh transkripnya akan dihapus permanen.</DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <label htmlFor="delete-video-title" className="text-sm font-medium">Ketik judul materi untuk konfirmasi</label>
          <Input id="delete-video-title" value={deleteTitle} onChange={event => setDeleteTitle(event.target.value)} disabled={busy} autoComplete="off" />
        </div>
        {deleteError && <p role="alert" className="text-sm text-destructive">{deleteError}</p>}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={closeDelete}>Batal</Button>
          <Button variant="destructive" disabled={busy || !titleMatches} onClick={() => void confirmDelete()}>{busy ? "Menghapus…" : "Ya, hapus"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </main>
}
