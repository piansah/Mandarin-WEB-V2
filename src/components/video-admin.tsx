"use client"

import * as React from "react"
import Link from "next/link"
import { Check, Download, Eye, FileJson, Film, Pencil, Scissors, Trash2 } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatVideoTime, inferVideoSeries, parseVideoImport, type VideoImport, type VideoLesson } from "@/lib/video-lessons"
import { deleteVideo, exportVideo, importVideo, setVideoPublished, splitAllExistingVideoSegments } from "@/app/dashboard/admin/video/actions"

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
  const [importOpen, setImportOpen] = React.useState(false)
  const [confirmId, setConfirmId] = React.useState<string | null>(null)
  const [deleteError, setDeleteError] = React.useState("")
  const [deleteTitle, setDeleteTitle] = React.useState("")
  const [sourceFilter, setSourceFilter] = React.useState("all")
  const [seriesFilter, setSeriesFilter] = React.useState("all")
  const [statusFilter, setStatusFilter] = React.useState("all")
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
  const filteredByStatus = React.useMemo(() => statusFilter === "all"
    ? filteredBySeries
    : filteredBySeries.filter(lesson => statusFilter === "published" ? lesson.is_published : !lesson.is_published), [filteredBySeries, statusFilter])
  const lessonGroups = React.useMemo(() => {
    const grouped = new Map<string, { series: string; videos: VideoLesson[] }>()
    for (const lesson of filteredByStatus) {
      const series = lesson.series_name?.trim() || inferVideoSeries(lesson.title)
      const key = series.toLocaleLowerCase()
      const group = grouped.get(key)
      if (group) group.videos.push(lesson)
      else grouped.set(key, { series, videos: [lesson] })
    }
    return [...grouped.values()]
  }, [filteredByStatus])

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
      if (clear) { setRaw(""); setPreview(null); setImportOpen(false) }
      setConfirmId(null)
    } catch { setMessage("Operasi gagal. Coba lagi.") }
    finally { setBusy(false) }
  }

  async function handleSplitAllLegacy() {
    setBusy(true); setMessage("")
    try {
      const result = await splitAllExistingVideoSegments()
      if (result.error) { setMessage(result.error); return }
      const count = result.updatedCount ?? 0
      setMessage(count > 0 ? `${count} video lama berhasil dipecah menjadi segmen per baris.` : "Semua video sudah dalam format segmen per baris.")
    } catch { setMessage("Gagal merapikan segmen video lama.") }
    finally { setBusy(false) }
  }

  return <main className="space-y-6 p-4 sm:p-6">
    <header className="space-y-1">
      <h1 className="flex items-center gap-2 text-2xl font-bold"><Film className="size-6 text-primary" /> Kelola Video</h1>
      <p className="text-sm text-muted-foreground">Impor materi dari JSON, periksa transkrip, lalu terbitkan.</p>
    </header>
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Daftar video</h2>
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy} onClick={() => { setMessage(""); setImportOpen(true) }}><FileJson /> Import JSON</Button>
          {!!lessons.length && <Button variant="outline" disabled={busy} onClick={() => void handleSplitAllLegacy()}><Scissors /> Rapikan segmen lama</Button>}
          {!!lessons.length && <>
            <Select value={statusFilter} onValueChange={value => { if (value) setStatusFilter(value) }}>
              <SelectTrigger aria-label="Filter berdasarkan status" className="w-auto min-w-36"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Semua status</SelectItem>
                <SelectItem value="published">Terbit</SelectItem>
                <SelectItem value="draft">Draf</SelectItem>
              </SelectContent>
            </Select>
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
          </>}
        </div>
      </div>
      {message && !importOpen && <p role="status" className="break-words text-sm text-muted-foreground">{message}</p>}
      {loadError ? <p className="text-sm text-destructive">Gagal memuat tabel video. Pastikan migrasi sudah dijalankan. {loadError}</p> : !lessons.length ? <p className="text-sm text-muted-foreground">Belum ada video.</p> : !lessonGroups.length ? <p className="text-sm text-muted-foreground">Tidak ada video untuk sumber ini.</p> : lessonGroups.map(group => <div key={group.series.toLocaleLowerCase()} className="space-y-2">
        <h3 className="flex items-baseline gap-2 pt-2 text-sm font-semibold">{group.series}<span className="text-xs font-normal text-muted-foreground">{group.videos.length} video</span></h3>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {group.videos.map(lesson => <article key={lesson.id} className="flex min-h-44 flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-4">
            <div className="space-y-2">
              <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${lesson.is_published ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"}`}>
                {lesson.is_published ? "Terbit" : "Draf"}
              </span>
              <h4 className="line-clamp-2 min-h-10 text-sm font-semibold leading-5">{lesson.title}</h4>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {lesson.is_published && <Button render={<Link href={`/dashboard/video/${lesson.id}`} />} nativeButton={false} data-bottom-accent="on" size="sm" variant="outline" className="w-full"><Eye /> Lihat</Button>}
              <Button size="sm" variant="outline" className="w-full" disabled={busy} onClick={() => void downloadVideo(lesson.id)}><Download /> Export JSON</Button>
              <Button size="sm" variant="outline" className="w-full" disabled={busy} onClick={() => void run(() => setVideoPublished(lesson.id, !lesson.is_published), lesson.is_published ? "Materi dijadikan draf." : "Materi diterbitkan.")}>{lesson.is_published ? "Jadikan draf" : "Terbitkan"}</Button>
              <div className="flex items-center justify-end gap-2">
                <Link href={`/dashboard/admin/video?edit=${encodeURIComponent(lesson.id)}`} aria-label={`Edit ${lesson.title}`} title="Edit" className={buttonVariants({ variant: "outline", size: "icon-sm" })}><Pencil /></Link>
                <Button size="icon-sm" variant="destructive" aria-label={`Hapus ${lesson.title}`} title="Hapus" disabled={busy} onClick={() => { setDeleteTitle(""); setDeleteError(""); setConfirmId(lesson.id) }}><Trash2 /></Button>
              </div>
            </div>
          </article>)}
        </div>
      </div>)}
    </section>
    <Dialog open={importOpen} onOpenChange={open => { if (!busy) setImportOpen(open) }}>
      <DialogContent className="max-h-[92vh] w-[calc(100%-2rem)] sm:max-w-5xl overflow-y-auto p-5 sm:p-7">
        <DialogHeader>
          <DialogTitle>Import JSON</DialogTitle>
          <DialogDescription>Tempel data video beserta transkrip, lalu periksa pratinjau sebelum menyimpan sebagai draf.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="video-json" className="text-sm font-medium">JSON materi video</label>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => { setRaw(example); setPreview(null); setMessage("") }}><FileJson /> Contoh JSON</Button>
          </div>
          <textarea id="video-json" value={raw} disabled={busy} spellCheck={false} placeholder="Tempel JSON dari Gemini di sini…"
            onChange={event => { setRaw(event.target.value); setPreview(null); setMessage("") }}
            className="min-h-[42vh] max-h-[58vh] w-full resize-y rounded-xl border border-border bg-background p-3 font-mono text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          <Button variant="outline" disabled={!raw.trim() || busy} onClick={inspect}>Lihat pratinjau</Button>
          {preview && <div className="space-y-3 rounded-xl border border-primary/30 bg-primary/5 p-4">
            <h2 className="font-semibold">Pratinjau · {preview.title}</h2>
            <p className="text-sm text-muted-foreground">{preview.segments.length} segmen · Seri: {preview.series_name || inferVideoSeries(preview.title)} · {preview.source_name ?? "Kreator belum diisi"}</p>
            <div className="max-h-64 space-y-2 overflow-y-auto">
              {preview.segments.map(segment => <div key={segment.segment_index} className="rounded-lg border border-border bg-card p-3">
                <span className="text-xs text-muted-foreground">{formatVideoTime(segment.start_seconds)} – {formatVideoTime(segment.end_seconds)}</span>
                <p className="font-hanzi text-lg">{segment.hanzi}</p><p className="text-sm text-primary">{segment.pinyin}</p><p className="text-sm text-muted-foreground">{segment.translation_id}</p>
              </div>)}
            </div>
            <Button disabled={busy} onClick={() => void run(() => importVideo(raw), "Draf berhasil disimpan.", true)}><Check /> Simpan sebagai draf</Button>
          </div>}
          {message && importOpen && <p role="status" className="break-words text-sm text-muted-foreground">{message}</p>}
        </div>
      </DialogContent>
    </Dialog>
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
