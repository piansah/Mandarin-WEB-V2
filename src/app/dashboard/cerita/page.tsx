"use client"

import * as React from "react"
import Image from "next/image"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { BookMarked, Clock, Heart, Lock } from "lucide-react"
import { PageLoader } from "@/components/page-loader"
import { HskLevelFilter } from "@/components/hsk-level-filter"
import { StoryDetailSheet } from "@/components/story-detail-sheet"
import { GuestLimitBanner, GuestLoginPrompt } from "@/components/guest-login-prompt"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { useGuest } from "@/contexts/guest-context"
import { getGuestAllowedStoryIds } from "@/lib/guest-access"
import { useSupabase } from "@/hooks/use-supabase"
import { getClientUserId } from "@/lib/supabase/browser"
import type { StoryMetadata } from "@/lib/stories"

type StoryCatalogItem = StoryMetadata & { story_sentences?: Array<{ count: number }> }
const isStoryAvailable = (story: StoryCatalogItem) => (story.story_sentences?.[0]?.count ?? 0) > 0

const loadedCoverUrls = new Set<string>()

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
      className="flex items-stretch gap-4 overflow-x-auto pt-3 pb-3 pr-3 select-none cursor-grab active:cursor-grabbing [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>*]:shrink-0 [&>*]:h-auto [&>*]:w-[calc((100%-1rem)/2.2)] sm:[&>*]:w-[calc((100%-2rem)/3.2)] md:[&>*]:w-[calc((100%-3rem)/4.2)] lg:[&>*]:w-[calc((100%-5rem)/6.2)]"
    >
      {children}
    </div>
  )
}

export default function CeritaCatalogPage() {
  const supa = useSupabase()
  const queryClient = useQueryClient()
  const developerMode = useDeveloperMode()
  const { isGuest } = useGuest()
  const guestModeActive = isGuest && !developerMode.enabled
  const [guestPromptOpen, setGuestPromptOpen] = React.useState(false)
  const [selectedHsk, setSelectedHsk] = React.useState<number>(0)
  const [groupBy, setGroupBy] = React.useState<"genre" | "author">("genre")
  const [selectedStory, setSelectedStory] = React.useState<StoryMetadata | null>(null)
  const [favoriteIds, setFavoriteIds] = React.useState<Set<string>>(new Set())
  const [, bumpLoaded] = React.useState(0)
  const [coversTimedOut, setCoversTimedOut] = React.useState(false)
  const userIdRef = React.useRef<string | null>(null)
  const pendingFavoriteIdsRef = React.useRef<Set<string>>(new Set())
  const handledStoryParamRef = React.useRef(false)

  const {
    data: stories = [],
    isLoading: loading,
    isError,
  } = useQuery({
    queryKey: ["stories-catalog"],
    queryFn: async () => {
      const { data, error: fetchError } = await (supa as unknown as {
        from: (t: string) => {
          select: (c: string) => {
            eq: (k: string, v: boolean) => {
              order: (c1: string) => Promise<{ data: StoryCatalogItem[] | null; error: { message: string } | null }>
            }
          }
        }
      })
        .from("stories")
        .select("*, story_sentences(count)")
        .eq("is_published", true)
        .order("sort_order")

      if (fetchError) throw new Error(fetchError.message)
      return data ?? []
    },
    staleTime: 5 * 60_000,
    gcTime: 15 * 60_000,
  })
  const error = isError ? "Daftar cerita belum dapat dimuat." : null

  const markCoverLoaded = React.useCallback((url: string) => {
    if (loadedCoverUrls.has(url)) return
    loadedCoverUrls.add(url)
    bumpLoaded((n) => n + 1)
  }, [])

  const initialCoverUrls = React.useMemo(() => {
    const available = stories
      .filter(isStoryAvailable)
      .sort((a, b) => a.hsk_level - b.hsk_level)
    const source = available.length > 0 ? available.slice(0, 6) : stories.slice(0, 6)
    return Array.from(new Set(source.map((s) => s.cover_url).filter((u): u is string => Boolean(u))))
  }, [stories])

  const allInitialCoversLoaded =
    initialCoverUrls.length === 0 || initialCoverUrls.every((url) => loadedCoverUrls.has(url))
  const coversReady = allInitialCoversLoaded || coversTimedOut

  React.useEffect(() => {
    if (loading || allInitialCoversLoaded || coversTimedOut) return
    const timer = window.setTimeout(() => setCoversTimedOut(true), 2500)
    return () => window.clearTimeout(timer)
  }, [loading, allInitialCoversLoaded, coversTimedOut])

  React.useEffect(() => {
    let active = true
      ; (async () => {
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
    if (guestModeActive) {
      setGuestPromptOpen(true)
      return
    }
    if (pendingFavoriteIdsRef.current.has(story.id)) return

    let userId = userIdRef.current ?? (await getClientUserId(supa))
    if (!userId) {
      const { data: userData } = await supa.auth.getUser()
      userId = userData.user?.id ?? null
    }
    if (!userId) return
    userIdRef.current = userId

    pendingFavoriteIdsRef.current.add(story.id)
    const wasLiked = favoriteIds.has(story.id)
    const prevCount = story.favorite_count
    const nextCount = Math.max(0, prevCount + (wasLiked ? -1 : 1))

    setFavoriteIds((prev) => {
      const next = new Set(prev)
      if (wasLiked) next.delete(story.id)
      else next.add(story.id)
      return next
    })
    queryClient.setQueryData<StoryCatalogItem[]>(["stories-catalog"], (prev) =>
      (prev ?? []).map((item) => (item.id === story.id ? { ...item, favorite_count: nextCount } : item))
    )
    setSelectedStory((prev) =>
      prev && prev.id === story.id ? { ...prev, favorite_count: nextCount } : prev
    )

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
        setFavoriteIds((prev) => {
          const next = new Set(prev)
          if (wasLiked) next.add(story.id)
          else next.delete(story.id)
          return next
        })
        queryClient.setQueryData<StoryCatalogItem[]>(["stories-catalog"], (prev) =>
          (prev ?? []).map((item) => (item.id === story.id ? { ...item, favorite_count: prevCount } : item))
        )
        setSelectedStory((prev) =>
          prev && prev.id === story.id ? { ...prev, favorite_count: prevCount } : prev
        )
      }
    } finally {
      pendingFavoriteIdsRef.current.delete(story.id)
    }
  }

  const guestAllowedStoryIds = React.useMemo(
    () => getGuestAllowedStoryIds(stories),
    [stories]
  )

  const hskLevels = React.useMemo(
    () => Array.from(new Set(stories.map((s) => s.hsk_level))).sort((a, b) => a - b),
    [stories]
  )

  React.useEffect(() => {
    if (selectedHsk !== 0 && hskLevels.length > 0 && !hskLevels.includes(selectedHsk)) {
      setSelectedHsk(0)
    }
  }, [hskLevels, selectedHsk])

  // Open the default metadata sheet when navigated from a Forum story card (?story=<slug>).
  React.useEffect(() => {
    if (typeof window === "undefined" || stories.length === 0 || handledStoryParamRef.current) return
    const slug = new URLSearchParams(window.location.search).get("story")?.trim()
    handledStoryParamRef.current = true
    if (!slug) return
    const matched = stories.find((s) => s.slug === slug)
    if (matched) {
      if (guestModeActive && !guestAllowedStoryIds.has(matched.id)) {
        setGuestPromptOpen(true)
      } else {
        setSelectedStory(matched)
      }
    }
    window.history.replaceState({}, "", "/dashboard/cerita")
  }, [stories, guestModeActive, guestAllowedStoryIds])

  const filtered = React.useMemo(
    () => (selectedHsk === 0 ? stories : stories.filter((s) => s.hsk_level === selectedHsk)),
    [stories, selectedHsk]
  )

  if (loading) return <PageLoader />

  return (
    <>
      {!coversReady && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-background">
          <PageLoader />
        </div>
      )}
      <div className={`flex w-full flex-col gap-6 px-[10%] py-4 sm:py-6 ${coversReady ? "" : "invisible"}`}>
        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-primary">
            <BookMarked className="h-5 w-5" aria-hidden="true" />
            <h1 className="text-2xl font-bold tracking-tight text-foreground">Membaca</h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Jelajahi cerita dalam bahasa Mandarin sesuai level HSK dan pelajari kosakata di dalamnya.
          </p>
        </div>

        {guestModeActive && (
          <GuestLimitBanner message="Mode tamu: hanya 3 cerita pertama HSK 1 yang terbuka. Masuk gratis untuk membuka seluruh perpustakaan cerita." />
        )}

        {/* Filter HSK (shared house component) */}
        {hskLevels.length > 0 && (
          <HskLevelFilter
            levels={hskLevels}
            selectedLevel={selectedHsk}
            onChange={setSelectedHsk}
            label="Daftar cerita yang tersedia"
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
          const renderStoryCard = (story: StoryCatalogItem) => {
            const liked = favoriteIds.has(story.id)
            const available = isStoryAvailable(story)
            const guestLocked = guestModeActive && !guestAllowedStoryIds.has(story.id)
            const interactive = available || guestLocked
            const handleCardClick = () => {
              if (guestLocked) {
                setGuestPromptOpen(true)
                return
              }
              if (available) setSelectedStory(story)
            }
            return (
              <div
                key={story.id}
                role={interactive ? "button" : undefined}
                tabIndex={interactive ? 0 : undefined}
                aria-disabled={!interactive || undefined}
                data-bottom-accent="off"
                onClick={interactive ? handleCardClick : undefined}
                onKeyDown={
                  interactive
                    ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault()
                        handleCardClick()
                      }
                    }
                    : undefined
                }
                className={`group flex h-full flex-col gap-2.5 rounded-xl text-left ${interactive
                    ? "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    : "cursor-default"
                  }`}
              >
                <div className="relative aspect-[3/4] w-full [perspective:900px]">
                  {/* Lapisan ketebalan lembaran buku di sisi kanan (muncul saat hover / tap hold) */}
                  {available && !guestLocked && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-y-[3px] right-0 w-2.5 translate-x-0 rounded-r-[2px] bg-[repeating-linear-gradient(90deg,#f5f0e6_0px,#f5f0e6_1.5px,#d6cec0_1.5px,#d6cec0_3px)] opacity-0 shadow-md transition-[transform,opacity] duration-300 ease-out group-hover:translate-x-2 group-hover:opacity-100 group-active:translate-x-2 group-active:opacity-100"
                    />
                  )}
                  <div
                    style={{ backgroundColor: story.accent_color || undefined }}
                    className={`relative h-full w-full origin-left overflow-hidden rounded-[4px] rounded-l-[2px] border border-white/10 bg-muted/40 shadow-[2px_6px_16px_rgba(0,0,0,0.35)] ${available && !guestLocked
                        ? "transition-[transform,box-shadow] duration-300 ease-out group-hover:-translate-y-0.5 group-hover:[transform:rotateY(-12deg)] group-hover:shadow-[8px_12px_22px_rgba(0,0,0,0.45)] group-active:-translate-y-0.5 group-active:[transform:rotateY(-12deg)] group-active:shadow-[8px_12px_22px_rgba(0,0,0,0.45)]"
                        : "opacity-75"
                      }`}
                  >
                    {story.cover_url ? (
                      <Image
                        src={story.cover_url}
                        alt={story.title_id}
                        fill
                        sizes="(max-width: 640px) 45vw, (max-width: 1024px) 25vw, 240px"
                        unoptimized
                        priority
                        draggable={false}
                        onLoad={() => markCoverLoaded(story.cover_url!)}
                        onError={() => markCoverLoaded(story.cover_url!)}
                        className="object-cover object-center"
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
                    {guestLocked && (
                      <span className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-semibold leading-none text-white backdrop-blur-sm">
                        <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                        Kunci
                      </span>
                    )}
                    <span
                      className={`pointer-events-none absolute right-2 top-2 rounded-full bg-black/30 px-2 py-0.5 text-[10px] font-semibold leading-none tracking-wide text-white/90 backdrop-blur-sm ${available && !guestLocked ? "transition-opacity duration-200 group-hover:opacity-0 group-active:opacity-0" : ""
                        }`}
                    >
                      HSK {story.hsk_level}
                    </span>
                  </div>
                </div>

                <div className="flex flex-1 flex-col gap-1 px-0.5">
                  <h2
                    className={`line-clamp-2 text-sm font-semibold leading-snug text-foreground ${available ? "transition-colors group-hover:text-primary" : ""
                      }`}
                  >
                    {story.title_id}
                  </h2>
                  <p className="truncate font-hanzi text-xs text-muted-foreground">{story.title_zh}</p>
                  <div className="mt-auto pt-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="truncate">{story.category}</span>
                      <button
                        type="button"
                        data-bottom-accent="off"
                        aria-label={liked ? "Hapus dari favorit" : "Tambah ke favorit"}
                        aria-pressed={liked}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => void toggleFavorite(story, e)}
                        className={`inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full px-1.5 py-0.5 transition-colors hover:bg-rose-500/10 hover:text-rose-400 ${liked ? "text-rose-400" : "text-muted-foreground"
                          }`}
                      >
                        <Heart className={`h-4 w-4 ${liked ? "fill-rose-400 text-rose-400" : ""}`} aria-hidden="true" />
                        <span className="tabular-nums font-medium">{story.favorite_count}</span>
                      </button>
                    </div>
                    {!available && (
                      <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-amber-400/90">
                        <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>Segera hadir</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )
          }

          const availableFiltered = filtered
            .filter(isStoryAvailable)
            .sort((a, b) => a.hsk_level - b.hsk_level)
          const sortedFiltered = [...filtered].sort(
            (a, b) => Number(isStoryAvailable(b)) - Number(isStoryAvailable(a))
          )

          const groupMap = new Map<string, StoryCatalogItem[]>()
          for (const story of filtered) {
            const key =
              groupBy === "genre"
                ? story.category || "Lainnya"
                : story.author?.trim() || "Anonim"
            const list = groupMap.get(key) ?? []
            list.push(story)
            groupMap.set(key, list)
          }
          const groupedEntries = [...groupMap.entries()]
          if (groupBy === "author") {
            for (const [, list] of groupedEntries) {
              list.sort((a, b) => a.hsk_level - b.hsk_level)
            }
            groupedEntries.sort(
              (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "id")
            )
          }

          return (
            <>
              {selectedHsk === 0 ? (
                availableFiltered.length > 0 ? (
                  <StoryShelfRow>
                    {availableFiltered.map(renderStoryCard)}
                  </StoryShelfRow>
                ) : (
                  <div className="rounded-xl border border-border/50 bg-card/60 p-6 text-center text-sm text-muted-foreground">
                    Belum ada cerita yang tersedia untuk dibaca saat ini.
                  </div>
                )
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                  {sortedFiltered.map(renderStoryCard)}
                </div>
              )}

              {selectedHsk === 0 && groupedEntries.length > 0 && (
                <div className="space-y-8 pt-4">
                  <div className="flex items-center justify-end">
                    <div
                      role="tablist"
                      aria-label="Kelompokkan cerita"
                      className="inline-flex items-center gap-1 rounded-full bg-muted/70 p-1"
                    >
                      {([
                        { key: "genre", label: "Genre" },
                        { key: "author", label: "Penulis" },
                      ] as const).map((opt) => {
                        const active = groupBy === opt.key
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            data-bottom-accent="off"
                            onClick={() => setGroupBy(opt.key)}
                            className={`cursor-pointer rounded-full px-3.5 py-1 text-xs font-semibold transition-colors ${
                              active
                                ? "bg-background text-foreground shadow-sm"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  {groupedEntries.map(([groupLabel, items]) => (
                    <section key={`${groupBy}-${groupLabel}`} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                          {groupLabel}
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

      </div>

      <StoryDetailSheet
        story={selectedStory}
        liked={selectedStory ? favoriteIds.has(selectedStory.id) : false}
        onToggleFavorite={(story, e) => void toggleFavorite(story, e)}
        onClose={() => setSelectedStory(null)}
      />

      {guestPromptOpen && (
        <GuestLoginPrompt
          mode="locked"
          description="Tanpa akun, kamu bisa membaca 3 cerita pertama HSK 1. Masuk gratis untuk membuka seluruh koleksi cerita Mandarin."
          onBack={() => setGuestPromptOpen(false)}
        />
      )}
    </>
  )
}
