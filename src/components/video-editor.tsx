"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowLeft, Plus, Save, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { updateVideo } from "@/app/dashboard/admin/video/actions"
import { inferVideoSeries, parseVideoImport, youtubeId, type VideoImport, type VideoLesson, type VideoSegment } from "@/lib/video-lessons"

const PAGE_SIZE = 20
const fieldClass = "w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
type Segment = VideoImport["segments"][number] & { key: number }

export function VideoEditor({ lesson, segments }: { lesson: VideoLesson; segments: VideoSegment[] }) {
  const [metadata, setMetadata] = React.useState({ title: lesson.title, title_zh: lesson.title_zh ?? "", series_name: lesson.series_name?.trim() || inferVideoSeries(lesson.title), youtube_url: lesson.youtube_url, source_name: lesson.source_name ?? "", description: lesson.description ?? "", duration_seconds: lesson.duration_seconds?.toString() ?? "" })
  const [rows, setRows] = React.useState<Segment[]>(segments.map((s, key) => ({ key, segment_index: key, start_seconds: s.start_seconds, end_seconds: s.end_seconds, hanzi: s.hanzi, pinyin: s.pinyin, translation_id: s.translation_id })))
  const nextKey = React.useRef(segments.length)
  const [page, setPage] = React.useState(0)
  const [busy, setBusy] = React.useState(false)
  const [message, setMessage] = React.useState("")
  const [removeKey, setRemoveKey] = React.useState<number | null>(null)
  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const currentPage = Math.min(page, pages - 1)

  function changeRow(key: number, patch: Partial<Segment>) {
    setRows(items => items.map(item => item.key === key ? { ...item, ...patch } : item)); setMessage("")
  }

  function addRow() {
    const start = rows.at(-1)?.end_seconds ?? 0
    const key = nextKey.current++
    setRows(items => [...items, { key, segment_index: items.length, start_seconds: start, end_seconds: start + 1, hanzi: "", pinyin: "", translation_id: "" }])
    setPage(Math.floor(rows.length / PAGE_SIZE)); setMessage("")
  }

  async function save() {
    setMessage("")
    const raw = JSON.stringify({ ...metadata, youtube_video_id: youtubeId(metadata.youtube_url), duration_seconds: metadata.duration_seconds === "" ? null : Number(metadata.duration_seconds), segments: rows.map((row, segment_index) => ({ segment_index, start_seconds: row.start_seconds, end_seconds: row.end_seconds, hanzi: row.hanzi, pinyin: row.pinyin, translation_id: row.translation_id })) })
    try { parseVideoImport(raw) } catch (error) { setMessage(error instanceof Error ? error.message : "Data tidak valid."); return }
    setBusy(true)
    try {
      const result = await updateVideo(lesson.id, raw)
      setMessage(result.error ?? "Perubahan berhasil disimpan.")
    } catch { setMessage("Perubahan gagal disimpan. Pastikan migrasi edit video sudah dijalankan.") }
    finally { setBusy(false) }
  }

  return <main className="space-y-6 p-4 sm:p-6">
    <Link href="/dashboard/admin/video" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary"><ArrowLeft className="size-4" /> Kelola Video</Link>
    <header><h1 className="text-2xl font-bold">Edit Video</h1><p className="text-sm text-muted-foreground">{lesson.is_published ? "Perubahan akan langsung terlihat setelah disimpan." : "Edit metadata dan transkrip materi ini."}</p></header>
    <fieldset disabled={busy} className="space-y-4 rounded-2xl border border-border bg-card p-4 sm:p-6">
      <legend className="px-2 font-semibold">Informasi video</legend>
      {([ ["title", "Judul"], ["title_zh", "Judul Mandarin"], ["series_name", "Nama seri"], ["youtube_url", "URL YouTube"], ["source_name", "Nama kreator"], ["description", "Deskripsi"] ] as const).map(([key, label]) => <label key={key} className="block space-y-1 text-sm font-medium"><span>{label}</span><input className={fieldClass} value={metadata[key]} onChange={e => { setMetadata(m => ({ ...m, [key]: e.target.value })); setMessage("") }} /></label>)}
      <div className="grid gap-3">
        <label className="space-y-1 text-sm font-medium"><span>Durasi (detik)</span><input className={fieldClass} type="number" min="0.001" step="any" value={metadata.duration_seconds} onChange={e => setMetadata(m => ({ ...m, duration_seconds: e.target.value }))} /></label>
      </div>
    </fieldset>
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h2 className="text-lg font-semibold">Transkrip · {rows.length} segmen</h2><Button variant="outline" disabled={busy || rows.length >= 500} onClick={addRow}><Plus /> Tambah segmen</Button></div>
      <fieldset disabled={busy} className="space-y-3">
        {rows.slice(currentPage * PAGE_SIZE, (currentPage + 1) * PAGE_SIZE).map((row, offset) => <div key={row.key} className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center justify-between"><span className="text-sm font-semibold">Segmen {currentPage * PAGE_SIZE + offset + 1}</span>
            {removeKey === row.key ? <div className="flex gap-2"><Button size="sm" variant="destructive" onClick={() => { setRows(items => items.filter(item => item.key !== row.key)); setRemoveKey(null); setMessage("") }}>Ya, hapus</Button><Button size="sm" variant="outline" onClick={() => setRemoveKey(null)}>Batal</Button></div> : <Button size="icon-sm" variant="ghost" aria-label="Hapus segmen" onClick={() => setRemoveKey(row.key)}><Trash2 /></Button>}
          </div>
          <div className="grid grid-cols-2 gap-3">{([ ["start_seconds", "Mulai (detik)"], ["end_seconds", "Selesai (detik)"] ] as const).map(([key, label]) => <label key={key} className="space-y-1 text-xs text-muted-foreground"><span>{label}</span><input className={fieldClass} type="number" min="0" step="any" value={row[key]} onChange={e => changeRow(row.key, { [key]: Number(e.target.value) })} /></label>)}</div>
          {([ ["hanzi", "Hanzi"], ["pinyin", "Pinyin"], ["translation_id", "Terjemahan Indonesia"] ] as const).map(([key, label]) => <label key={key} className="block space-y-1 text-xs text-muted-foreground"><span>{label}</span><textarea rows={2} className={fieldClass} value={row[key]} onChange={e => changeRow(row.key, { [key]: e.target.value })} /></label>)}
        </div>)}
      </fieldset>
      <div className="flex items-center justify-center gap-3"><Button variant="outline" size="sm" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Sebelumnya</Button><span className="text-sm">{currentPage + 1} / {pages}</span><Button variant="outline" size="sm" disabled={currentPage >= pages - 1} onClick={() => setPage(currentPage + 1)}>Berikutnya</Button></div>
    </section>
    <div className="space-y-2"><Button disabled={busy} onClick={() => void save()}><Save /> {busy ? "Menyimpan…" : "Simpan perubahan"}</Button>{message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}</div>
  </main>
}
