"use client"

import Link from "next/link"
import { useMemo, useState } from "react"
import { Film, Lock, Play, Search, X } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { GuestLimitBanner, GuestLoginPrompt } from "@/components/guest-login-prompt"
import { useGuest } from "@/contexts/guest-context"
import { formatVideoTime, inferVideoSeries, type VideoLesson } from "@/lib/video-lessons"

export function VideoLessonList({ lessons, loadError }: { lessons: VideoLesson[]; loadError: boolean }) {
  const { isGuest } = useGuest()
  const developerMode = useDeveloperMode()
  const guestLocked = isGuest && !developerMode.enabled
  const [guestPromptOpen, setGuestPromptOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [selectedSeries, setSelectedSeries] = useState("all")
  const seriesOptions = useMemo(() => {
    const options = new Map<string, string>()
    lessons.forEach(lesson => {
      const name = lesson.series_name?.trim() || inferVideoSeries(lesson.title)
      const key = name.toLocaleLowerCase()
      if (!options.has(key)) options.set(key, name)
    })
    return [...options.entries()].sort((a, b) => a[1].localeCompare(b[1], "id"))
  }, [lessons])

  const groups = useMemo(() => {
    const search = query.trim().toLowerCase()
    const grouped = new Map<string, { name: string; videos: VideoLesson[] }>()
    for (const lesson of lessons) {
      const name = lesson.series_name?.trim() || inferVideoSeries(lesson.title)
      const key = name.toLowerCase()
      if (selectedSeries !== "all" && key !== selectedSeries) continue
      if (search && ![lesson.title, lesson.title_zh, lesson.description, lesson.source_name, name].some(value => value?.toLowerCase().includes(search))) continue
      const group = grouped.get(key)
      if (group) group.videos.push(lesson)
      else grouped.set(key, { name, videos: [lesson] })
    }
    return [...grouped.values()]
  }, [lessons, query, selectedSeries])

  return (
    <main className="space-y-6 px-[10%] py-4 sm:py-6">
      <header className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-bold"><Film className="size-6 text-primary" /> Belajar Lewat Video</h1>
        <p className="text-sm text-muted-foreground">Tonton video Mandarin sambil mengikuti transkrip, pinyin, dan terjemahan.</p>
      </header>
      {guestLocked && (
        <GuestLimitBanner message="Fitur Nonton Video terkunci di mode tamu. Masuk gratis untuk menonton seluruh video beserta transkrip sinkron." />
      )}
      {!loadError && lessons.length > 0 && <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" aria-label="Cari video, seri, atau sumber" placeholder="Cari judul, seri, atau sumber…" value={query} onChange={event => setQuery(event.target.value)} className="h-10 pr-9 pl-9 [&::-webkit-search-cancel-button]:appearance-none" />
          {query && <button type="button" data-bottom-accent="off" aria-label="Hapus pencarian" onClick={() => setQuery("")} className="absolute top-1/2 right-2 -translate-y-1/2 border-0 bg-transparent p-1 text-muted-foreground shadow-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"><X className="size-4" /></button>}
        </div>
        <Select value={selectedSeries} onValueChange={value => { if (value) setSelectedSeries(value) }}>
          <SelectTrigger aria-label="Filter berdasarkan seri" className="w-full sm:w-auto sm:min-w-48">
            <SelectValue placeholder="Semua seri" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Semua seri</SelectItem>
            {seriesOptions.map(([key, name]) => <SelectItem key={key} value={key}>{name}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>}
      {loadError ? <p className="text-sm text-destructive">Materi belum dapat dimuat. Pastikan tabel video sudah tersedia.</p> : !lessons.length ? <p className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">Belum ada video yang diterbitkan.</p> : !groups.length ? <p className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">Tidak ada video yang cocok dengan seri atau pencarian.</p> :
        groups.map(group => <section key={group.name.toLowerCase()} className="space-y-3">
          <div className="flex flex-wrap items-baseline gap-2"><h2 className="text-lg font-semibold">{group.name}</h2><span className="text-xs text-muted-foreground">{group.videos.length} video</span></div>
          <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {group.videos.map(lesson => <article key={lesson.id} className={`flex flex-col overflow-hidden rounded-2xl border border-border bg-card ${guestLocked ? "opacity-85" : ""}`}>
              {/* YouTube thumbnails link to the original lesson player. */}
              {guestLocked ? (
                <button
                  type="button"
                  data-bottom-accent="off"
                  onClick={() => setGuestPromptOpen(true)}
                  className="relative block aspect-video w-full cursor-pointer overflow-hidden border-0 bg-muted p-0 shadow-none"
                  aria-label={`Masuk untuk menonton ${lesson.title}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`https://i.ytimg.com/vi/${lesson.youtube_video_id}/hqdefault.jpg`} alt="" className="h-full w-full object-cover opacity-80" loading="lazy" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                    <span className="rounded-full bg-black/70 p-3 text-white"><Lock className="size-5" /></span>
                  </span>
                </button>
              ) : (
                <Link href={`/dashboard/video/${lesson.id}`} className="relative block aspect-video overflow-hidden bg-muted" aria-label={`Buka ${lesson.title}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`https://i.ytimg.com/vi/${lesson.youtube_video_id}/hqdefault.jpg`} alt="" className="h-full w-full object-cover" loading="lazy" />
                  <span className="absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-black/65 p-3 text-white"><Play className="size-5 fill-current" /></span></span>
                </Link>
              )}
              <div className="flex flex-1 flex-col items-start gap-1 p-3">
                <h2 className="h-10 line-clamp-2 text-sm font-bold leading-5">{lesson.title}</h2>
                <p className="h-4 w-full truncate font-hanzi text-xs leading-4 text-muted-foreground">{lesson.title_zh}</p>
                {lesson.source_name && <p className="h-4 w-full truncate text-xs leading-4 text-muted-foreground">{lesson.source_name}</p>}
                {lesson.duration_seconds != null && <p className="text-xs leading-4 text-muted-foreground">{formatVideoTime(lesson.duration_seconds)}</p>}
                {guestLocked ? (
                  <Button
                    type="button"
                    data-bottom-accent="off"
                    className="mt-auto w-full whitespace-nowrap bg-muted px-1.5 text-xs text-muted-foreground hover:bg-muted/80"
                    onClick={() => setGuestPromptOpen(true)}
                  >
                    <Lock className="mr-1.5 size-3.5" /> Masuk untuk menonton
                  </Button>
                ) : (
                  <Link
                    href={`/dashboard/video/${lesson.id}`}
                    data-slot="button"
                    data-bottom-accent="on"
                    className={buttonVariants({ className: "mt-auto w-full whitespace-nowrap px-1.5 text-xs" })}
                  >
                    Buka video
                  </Link>
                )}
              </div>
            </article>)}
          </div>
        </section>)}

      {guestPromptOpen && (
        <GuestLoginPrompt
          mode="locked"
          description="Fitur Nonton Video tersedia setelah masuk akun. Masuk gratis untuk menonton seluruh video dengan transkrip sinkron, pinyin bernada, dan terjemahan."
          onBack={() => setGuestPromptOpen(false)}
        />
      )}
    </main>
  )
}
