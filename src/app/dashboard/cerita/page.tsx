"use client"

import * as React from "react"
import Link from "next/link"
import { BookMarked, Heart } from "lucide-react"
import { PageLoader } from "@/components/page-loader"
import { HskLevelFilter } from "@/components/hsk-level-filter"
import { StoryDetailSheet } from "@/components/story-detail-sheet"
import { useSupabase } from "@/hooks/use-supabase"
import type { StoryMetadata } from "@/lib/stories"

function StoryShelfRow({ children }: { children: React.ReactNode }) {
  const rowRef = React.useRef<HTMLDivElement | null>(null)
  const dragRef = React.useRef({
    isDown: false,
    startX: 0,
    scrollLeft: 0,
    lastX: 0,
    velocity: 0,
    moved: false,
    rafId: 0,
  })

  return (
    <div
      ref={rowRef}
      onMouseDown={(e) => {
        const el = rowRef.current
        if (!el) return
        cancelAnimationFrame(dragRef.current.rafId)
        dragRef.current = {
          isDown: true,
          startX: e.pageX - el.offsetLeft,
          scrollLeft: el.scrollLeft,
          lastX: e.pageX,
          velocity: 0,
          moved: false,
          rafId: 0,
        }
      }}
      onMouseMove={(e) => {
        const el = rowRef.current
        if (!el || !dragRef.current.isDown) return
        const x = e.pageX - el.offsetLeft
        const walk = x - dragRef.current.startX
        dragRef.current.velocity = e.pageX - dragRef.current.lastX
        dragRef.current.lastX = e.pageX
        if (Math.abs(walk) > 4) dragRef.current.moved = true
        el.scrollLeft = dragRef.current.scrollLeft - walk
      }}
      onMouseUp={() => {
        const el = rowRef.current
        dragRef.current.isDown = false
        if (!el) return
        let vel = dragRef.current.velocity
        const glide = () => {
          if (Math.abs(vel) < 0.5) return
          el.scrollLeft -= vel
          vel *= 0.92
          dragRef.current.rafId = requestAnimationFrame(glide)
        }
        dragRef.current.rafId = requestAnimationFrame(glide)
      }}
      onMouseLeave={() => {
        dragRef.current.isDown = false
      }}
      onClickCapture={(e) => {
        if (dragRef.current.moved) {
          e.preventDefault()
          e.stopPropagation()
          dragRef.current.moved = false
        }
      }}
      className="flex items-stretch gap-4 overflow-x-auto pb-2 select-none cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0 [&>*]:h-auto [&>*]:w-[calc((100%-1rem)/2.2)] sm:[&>*]:w-[calc((100%-2rem)/3.2)] md:[&>*]:w-[calc((100%-3rem)/4.2)] lg:[&>*]:w-[calc((100%-5rem)/6.2)]"
    >
      {children}
    </div>
  )
}

export default function CeritaCatalogPage() {
  const supa = useSupabase()
  const [stories, setStories] = React.useState<StoryMetadata[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [selectedHsk, setSelectedHsk] = React.useState<number>(0)
  const [selectedStory, setSelectedStory] = React.useState<StoryMetadata | null>(null)
  const [favoriteIds, setFavoriteIds] = React.useState<Set<string>>(new Set())

  React.useEffect(() => {
    let active = true
    ;(async () => {
      const { data: userData } = await supa.auth.getUser()
      const userId = userData.user?.id
      if (!userId || !active) return
      const { data } = await (supa as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: string) => Promise<{ data: { story_id: string }[] | null }>
          }
        }
      })
        .from("story_favorites")
        .select("story_id")
        .eq("user_id", userId)
      if (!active || !data) return
      setFavoriteIds(new Set(data.map((row) => row.story_id)))
    })()
    return () => {
      active = false
    }
  }, [supa])

  async function toggleFavorite(story: StoryMetadata, e: React.MouseEvent) {
    e.stopPropagation()
    const { data: userData } = await supa.auth.getUser()
    const userId = userData.user?.id
    if (!userId) return

    const wasLiked = favoriteIds.has(story.id)
    const nextCount = Math.max(0, story.favorite_count + (wasLiked ? -1 : 1))

    setFavoriteIds((prev) => {
      const next = new Set(prev)
      if (wasLiked) next.delete(story.id)
      else next.add(story.id)
      return next
    })
    setStories((prev) =>
      prev.map((item) => (item.id === story.id ? { ...item, favorite_count: nextCount } : item))
    )
    setSelectedStory((prev) =>
      prev && prev.id === story.id ? { ...prev, favorite_count: nextCount } : prev
    )

    const client = supa as unknown as {
      from: (t: string) => {
        insert: (row: Record<string, unknown>) => Promise<{ error: unknown }>
        delete: () => { eq: (k: string, v: string) => { eq: (k2: string, v2: string) => Promise<{ error: unknown }> } }
        update: (row: Record<string, unknown>) => { eq: (k: string, v: string) => Promise<{ error: unknown }> }
      }
    }
    if (wasLiked) {
      await client.from("story_favorites").delete().eq("user_id", userId).eq("story_id", story.id)
    } else {
      await client.from("story_favorites").insert({ user_id: userId, story_id: story.id })
    }
  }

  React.useEffect(() => {
    let active = true
    ;(async () => {
      setLoading(true)
      setError(null)
      const { data, error: fetchError } = await (supa as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: boolean) => {
              order: (c1: string) => Promise<{ data: StoryMetadata[] | null; error: { message: string } | null }>
            }
          }
        }
      })
        .from("stories")
        .select("*")
        .eq("is_published", true)
        .order("sort_order")

      if (!active) return
      if (fetchError) {
        setError("Daftar cerita belum dapat dimuat.")
        setStories([])
      } else {
        setStories(data ?? [])
      }
      setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [supa])

  const hskLevels = React.useMemo(
    () => Array.from(new Set(stories.map((s) => s.hsk_level))).sort((a, b) => a - b),
    [stories]
  )

  React.useEffect(() => {
    if (selectedHsk !== 0 && hskLevels.length > 0 && !hskLevels.includes(selectedHsk)) {
      setSelectedHsk(0)
    }
  }, [hskLevels, selectedHsk])

  const filtered = React.useMemo(
    () => (selectedHsk === 0 ? stories : stories.filter((s) => s.hsk_level === selectedHsk)),
    [stories, selectedHsk]
  )

  if (loading) return <PageLoader />

  return (
    <div className="flex w-full flex-col gap-6 px-[10%] py-4 sm:py-6">
      {/* Header */}
      <div className="space-y-1">
        <div className="flex items-center gap-2 text-primary">
          <BookMarked className="h-5 w-5" aria-hidden="true" />
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Membaca</h1>
        </div>
        <p className="text-sm text-muted-foreground">
          Jelajahi cerita Mandarin sesuai level HSK dan pelajari kosakata di dalamnya.
        </p>
      </div>

      {/* Filter HSK (shared house component) */}
      {hskLevels.length > 0 && (
        <HskLevelFilter
          levels={hskLevels}
          selectedLevel={selectedHsk}
          onChange={setSelectedHsk}
          label="Daftar Cerita"
          showAllOption
        />
      )}

      {error && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {!error && filtered.length === 0 && (
        <div className="rounded-xl border border-border/50 bg-card/60 p-10 text-center text-sm text-muted-foreground">
          Belum ada cerita yang dipublikasikan.
        </div>
      )}

      {/* Grid sampul buku */}
      {(() => {
        const renderStoryCard = (story: StoryMetadata) => {
          const liked = favoriteIds.has(story.id)
          return (
          <div
            key={story.id}
            role="button"
            tabIndex={0}
            data-bottom-accent="off"
            onClick={() => setSelectedStory(story)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault()
                setSelectedStory(story)
              }
            }}
            className="group flex h-full cursor-pointer flex-col gap-2.5 rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <div className="relative aspect-[3/4] w-full [perspective:900px]">
              {/* Lapisan ketebalan lembaran buku di sisi kanan (muncul saat hover / tap hold) */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-[3px] right-0 w-2.5 translate-x-0 rounded-r-[2px] bg-[repeating-linear-gradient(90deg,#f5f0e6_0px,#f5f0e6_1.5px,#d6cec0_1.5px,#d6cec0_3px)] opacity-0 shadow-md transition-[transform,opacity] duration-300 ease-out group-hover:translate-x-2 group-hover:opacity-100 group-active:translate-x-2 group-active:opacity-100"
              />
              <div className="relative h-full w-full origin-left overflow-hidden rounded-[4px] rounded-l-[2px] border border-white/10 bg-muted/40 shadow-[2px_6px_16px_rgba(0,0,0,0.35)] transition-[transform,box-shadow] duration-300 ease-out group-hover:-translate-y-0.5 group-hover:[transform:rotateY(-12deg)] group-hover:shadow-[8px_12px_22px_rgba(0,0,0,0.45)] group-active:-translate-y-0.5 group-active:[transform:rotateY(-12deg)] group-active:shadow-[8px_12px_22px_rgba(0,0,0,0.45)]">
                {story.cover_url ? (
                  <img
                    src={story.cover_url}
                    alt={story.title_id}
                    loading="lazy"
                    draggable={false}
                    className="h-full w-full object-cover object-center"
                  />
                ) : (
                  <div
                    className="flex h-full w-full items-center justify-center p-4 text-center font-hanzi text-xl font-bold text-white/90"
                    style={{ backgroundColor: story.accent_color || "#1e293b" }}
                  >
                    {story.title_zh}
                  </div>
                )}
                {/* Lekukan punggung buku (book spine crease) */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-4 bg-[linear-gradient(90deg,rgba(255,255,255,0.22)_0%,rgba(0,0,0,0.28)_30%,rgba(255,255,255,0.16)_52%,rgba(0,0,0,0.1)_72%,transparent_100%)]"
                />
                <span className="pointer-events-none absolute right-2 top-2 rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-white/90 backdrop-blur-sm transition-opacity duration-200 group-hover:opacity-0 group-active:opacity-0">
                  HSK {story.hsk_level}
                </span>
              </div>
            </div>

            <div className="flex flex-1 flex-col gap-1 px-0.5">
              <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground group-hover:text-primary transition-colors">
                {story.title_id}
              </h2>
              <p className="truncate font-hanzi text-xs text-muted-foreground">{story.title_zh}</p>
              <div className="mt-auto flex items-center justify-between gap-2 pt-1.5 text-xs text-muted-foreground">
                <span className="truncate">{story.category}</span>
                <button
                  type="button"
                  data-bottom-accent="off"
                  aria-label={liked ? "Hapus dari favorit" : "Tambah ke favorit"}
                  aria-pressed={liked}
                  onClick={(e) => void toggleFavorite(story, e)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 transition-colors hover:bg-rose-500/10 hover:text-rose-400 ${
                    liked ? "text-rose-400" : "text-muted-foreground"
                  }`}
                >
                  <Heart className={`h-4 w-4 ${liked ? "fill-rose-400 text-rose-400" : ""}`} aria-hidden="true" />
                  <span className="tabular-nums font-medium">{story.favorite_count}</span>
                </button>
              </div>
            </div>
          </div>
          )
        }

        const byCategory = new Map<string, StoryMetadata[]>()
        for (const story of filtered) {
          const cat = story.category || "Lainnya"
          const list = byCategory.get(cat) ?? []
          list.push(story)
          byCategory.set(cat, list)
        }

        return (
          <>
            {selectedHsk === 0 ? (
              <StoryShelfRow>
                {filtered.map(renderStoryCard)}
              </StoryShelfRow>
            ) : (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                {filtered.map(renderStoryCard)}
              </div>
            )}

            {selectedHsk === 0 && byCategory.size > 0 && (
              <div className="space-y-8 pt-4">
                {[...byCategory.entries()].map(([category, items]) => (
                  <section key={category} className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                        {category}
                      </h2>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {items.length} cerita
                      </span>
                    </div>
                    <StoryShelfRow>
                      {items.map(renderStoryCard)}
                    </StoryShelfRow>
                  </section>
                ))}
              </div>
            )}
          </>
        )
      })()}

      <StoryDetailSheet
        story={selectedStory}
        liked={selectedStory ? favoriteIds.has(selectedStory.id) : false}
        onToggleFavorite={(story, e) => void toggleFavorite(story, e)}
        onClose={() => setSelectedStory(null)}
      />
    </div>
  )
}
