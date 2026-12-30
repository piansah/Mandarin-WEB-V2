"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { Search, PanelLeft, BookOpen, ArrowRight, Home, Layers, BookText, Star, User, Settings, Loader2, PenLine, Network, Gamepad2, Bell, Video, Lock, Headphones, Code2, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { DashboardThemeToggle } from "@/components/dashboard-theme-toggle"
import { useSidebar } from "@/components/ui/sidebar"
import { useSupabase } from "@/hooks/use-supabase"
import { fetchUnlockedTiers, unlockedHSKFromTiers } from "@/lib/tier-unlock"
import { getUserScoresByType } from "@/lib/user-scores"
import { getHanziSetDeckDescription } from "@/lib/hanzi-set-description"
import { fetchModulOverview } from "@/lib/modul"
import { useDeveloperMode } from "@/components/developer-mode-provider"

type SearchResult = {
  type: 'page' | 'flashcard' | 'module' | 'quiz' | 'story' | 'games' | 'video'
  title: string
  description?: string
  url: string
  icon: React.ReactNode
  category?: string
  locked?: boolean
}

const menuItems: SearchResult[] = [
  { type: 'page', title: 'Beranda', description: 'Halaman utama dashboard', url: '/dashboard', icon: <Home className="h-4 w-4" /> },
  { type: 'page', title: 'Modul', description: 'Daftar modul pembelajaran', url: '/dashboard/modul', icon: <BookOpen className="h-4 w-4" /> },
  { type: 'page', title: 'Kosakata', description: 'Flashcard kosakata, quiz, nada & tulis per deck', url: '/dashboard/flashcard', icon: <Layers className="h-4 w-4" /> },
  { type: 'page', title: 'Belajar Lewat Video', description: 'Daftar video Mandarin dengan transkrip, pinyin, dan terjemahan', url: '/dashboard/video', icon: <Video className="h-4 w-4" /> },
  { type: 'page', title: 'Mendengarkan', description: 'Dengarkan percakapan Mandarin dan jawab pertanyaan', url: '/dashboard/latihan-mendengar', icon: <Headphones className="h-4 w-4" /> },
  { type: 'page', title: 'Peta Hanzi', description: 'Eksplorasi koneksi antar karakter Hanzi', url: '/dashboard/peta-hanzi', icon: <Network className="h-4 w-4" /> },
  { type: 'page', title: 'Tulis Hanzi', description: 'Buat lembar latihan menulis Hanzi kustom', url: '/dashboard/tulis-hanzi', icon: <PenLine className="h-4 w-4" /> },
  { type: 'page', title: 'Mini Games', description: 'Permainan untuk belajar Mandarin', url: '/dashboard/games', icon: <Gamepad2 className="h-4 w-4" /> },
  { type: 'page', title: 'Kalimat', description: 'Kumpulan kalimat dari deck kumulatif', url: '/dashboard/estafet', icon: <BookText className="h-4 w-4" /> },
  { type: 'page', title: 'Forum', description: 'Diskusi, hasil latihan, tips belajar & saran', url: '/dashboard/forum', icon: <MessageSquare className="h-4 w-4" /> },
  { type: 'page', title: 'Favorit', description: 'Kata favorit kamu', url: '/dashboard/favorit', icon: <Star className="h-4 w-4" /> },
  { type: 'page', title: 'Profile', description: 'Profil pengguna', url: '/dashboard/profile', icon: <User className="h-4 w-4" /> },
  { type: 'page', title: 'Settings', description: 'Pengaturan aplikasi', url: '/dashboard/settings', icon: <Settings className="h-4 w-4" /> },
]

export function DashboardHeader({ isGuest = false }: { isGuest?: boolean } = {}) {
  const { pinned, togglePinned, isMobile, setOpenMobile } = useSidebar()
  const router = useRouter()
  const supabase = useSupabase()
  const developerMode = useDeveloperMode()
  const [searchQuery, setSearchQuery] = React.useState("")
  const [searchResults, setSearchResults] = React.useState<SearchResult[]>([])
  const [isSearching, setIsSearching] = React.useState(false)
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [mobileSearchActive, setMobileSearchActive] = React.useState(false)
  const searchRef = React.useRef<HTMLDivElement>(null)
  const debounceRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    const closeOnOutsidePress = (event: PointerEvent) => {
      if (searchRef.current && !searchRef.current.contains(event.target as Node)) setSearchOpen(false)
    }
    document.addEventListener("pointerdown", closeOnOutsidePress)
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress)
    }
  }, [])

  React.useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  React.useEffect(() => {
    if (mobileSearchActive) {
      document.body.classList.add("mobile-search-active")
    } else {
      document.body.classList.remove("mobile-search-active")
    }
    return () => {
      document.body.classList.remove("mobile-search-active")
    }
  }, [mobileSearchActive])

  const handleSearch = React.useCallback(async (query: string) => {
    setSearchQuery(query)

    if (debounceRef.current) clearTimeout(debounceRef.current)

    if (!query.trim()) {
      setSearchResults([])
      return
    }

    const lowerQuery = query.toLowerCase()
    const filteredMenu = menuItems.filter(item =>
      item.title.toLowerCase().includes(lowerQuery) ||
      (item.description && item.description.toLowerCase().includes(lowerQuery))
    )

    setSearchResults(filteredMenu)

    debounceRef.current = setTimeout(async () => {
      setIsSearching(true)
      try {
        const supa = supabase
        const results: SearchResult[] = []

        const safeQuery = query.trim().replace(/[\\%_]/g, "\\$&")
        const pattern = `%${safeQuery}%`
        const isExactFlashcardDeckLabel = /^flashcard deck \d+$/i.test(query.trim())
        // Fetch each list's access data alongside search data so locked rows
        // never become direct links from the global search.
        const [flashcardResponse, estafetResponse, moduleOverview, storiesResponse, quizScores, tiers] = await Promise.all([
          supa.from("flashcard_sets").select("id, title, description, hsk_level").eq("is_default", true).order("id", { ascending: true }),
          supa.from("hanzi_sets").select("key, title, hsk_level, unlock_after, hanzi_items(section_label, section_tag)").ilike("title", pattern).limit(20),
          fetchModulOverview(supa).catch((error) => {
            console.error("Failed to load module access for search", error)
            return null
          }),
          supa.from("cerita_sets").select("key, title, title_zh").ilike("title", pattern).limit(5),
          getUserScoresByType("quiz"),
          fetchUnlockedTiers(),
        ])

        const flashcardSets = flashcardResponse.data ?? []
        const unlockedHSK = new Set(unlockedHSKFromTiers(tiers))
        const normalizedQuery = query.trim().toLocaleLowerCase()
        const matchingFlashcards = flashcardSets.filter(set => {
          const titleMatches = set.title.toLocaleLowerCase().includes(normalizedQuery)
          const description = set.description?.trim().toLocaleLowerCase() ?? ""
          const subtitleMatches = isExactFlashcardDeckLabel
            ? description === normalizedQuery
            : description.includes(normalizedQuery)
          return titleMatches || subtitleMatches
        })

        matchingFlashcards.forEach(set => {
          const level = set.hsk_level ?? 1
          const sameLevelDecks = flashcardSets.filter(deck => (deck.hsk_level ?? 1) === level)
          const deckIndex = sameLevelDecks.findIndex(deck => deck.id === set.id)
          const previousDeck = deckIndex > 0 ? sameLevelDecks[deckIndex - 1] : null
          const isLocked = !developerMode.enabled && (!unlockedHSK.has(level) || (previousDeck !== null && (quizScores[String(previousDeck.id)] ?? 0) < 80))

          results.push({
            type: 'flashcard',
            title: set.title,
            description: set.description || `HSK ${set.hsk_level || ''}`,
            url: `/dashboard/flashcard/${set.id}`,
            icon: <Layers className="h-4 w-4" />,
            category: 'Flashcard',
            locked: isLocked,
          })
        })

        // Estafet cards are searchable by title and obey tier plus quiz locks.
        estafetResponse.data?.forEach(set => {
          const isUnlockedByQuiz = set.unlock_after === 0 || (quizScores[String(set.unlock_after)] ?? 0) >= 80
          const isLocked = !developerMode.enabled && (!unlockedHSK.has(set.hsk_level) || !isUnlockedByQuiz)
          results.push({
            type: 'page',
            title: set.title,
            description: getHanziSetDeckDescription(set.hanzi_items),
            url: `/dashboard/flashcard/cumulative/${set.key}`,
            icon: <BookText className="h-4 w-4" />,
            category: 'Membaca',
            locked: isLocked,
          })
        })

        // Keep the module search aligned with the page's sequential unlock state.
        moduleOverview?.modules
          .filter(module => module.title.toLocaleLowerCase().includes(normalizedQuery))
          .slice(0, 5)
          .forEach(module => {
            results.push({
              type: 'module',
              title: module.title,
              description: 'Modul pembelajaran',
              url: `/dashboard/modul/${module.slug}`,
              icon: <BookOpen className="h-4 w-4" />,
              category: 'Modul',
              locked: !developerMode.enabled && module.status === "locked",
            })
          })

        if (storiesResponse.data && Array.isArray(storiesResponse.data)) {
          storiesResponse.data.forEach((story: { key: string; title: string; title_zh: string | null }) => {
            results.push({
              type: 'story',
              title: story.title,
              description: story.title_zh || '',
              url: `/dashboard/cerita/${story.key}`,
              icon: <BookOpen className="h-4 w-4" />,
              category: 'Cerita'
            })
          })
        }

        // Search published video lessons by title, Mandarin title, and source.
        const videoResponse = await fetch(`/api/video/search?q=${encodeURIComponent(query.trim())}`)
        if (videoResponse.ok) {
          const videos = await videoResponse.json() as Array<{
            id: string; title: string; title_zh: string | null; source_name: string | null
          }>
          videos.forEach(video => {
            results.push({
              type: 'video',
              title: video.title,
              description: [video.title_zh, video.source_name].filter(Boolean).join(' · '),
              url: `/dashboard/video/${video.id}`,
              icon: <Video className="h-4 w-4" />,
              category: 'Video'
            })
          })
        }

        const listeningResponse = await fetch("/api/listening/sets", { cache: "no-store" })
        if (listeningResponse.ok) {
          const listeningResult = await listeningResponse.json() as { data?: Array<{
            id: string; title: string; topic: string | null; description: string | null; question_count: number
          }> }
          listeningResult.data?.filter(set =>
            [set.title, set.topic, set.description].some(value => value?.toLocaleLowerCase().includes(normalizedQuery))
          ).slice(0, 5).forEach(set => {
            results.push({
              type: 'page',
              title: set.title,
              description: `${set.question_count} soal · Mendengarkan`,
              url: `/dashboard/latihan-mendengar/${set.id}`,
              icon: <Headphones className="h-4 w-4" />,
              category: 'Mendengarkan',
              locked: set.question_count < 10,
            })
          })
        }

        setSearchResults([...filteredMenu, ...results])
      } catch (e) {
        console.error(e)
      } finally {
        setIsSearching(false)
      }
    }, 300)
  }, [supabase, developerMode.enabled])

  const handleResultClick = (result: SearchResult) => {
    setSearchOpen(false)
    setSearchQuery("")
    setSearchResults([])
    router.push(result.url)
  }

  return (
    <header className="flex shrink-0 items-center justify-between gap-4 px-4 py-3 relative">
      {!mobileSearchActive && (
        <Button
          type="button"
          data-bottom-accent="off"
          onClick={() => isMobile ? setOpenMobile(true) : togglePinned()}
          variant="ghost"
          className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-muted md:flex"
          aria-label={isMobile ? "Buka sidebar" : pinned ? "Lepas kunci sidebar" : "Kunci sidebar tetap terbuka"}
          aria-pressed={isMobile ? undefined : pinned}
          title={isMobile ? "Buka sidebar" : pinned ? "Lepas kunci sidebar" : "Kunci sidebar tetap terbuka"}
        >
          <PanelLeft className="h-5 w-5" />
        </Button>
      )}

      <div className={`flex items-center gap-2 ${mobileSearchActive ? 'w-full' : 'ml-auto'}`} ref={searchRef}>
        
        {/* Input Search - Hidden on mobile unless active */}
        <div className={`relative ${mobileSearchActive ? 'w-full flex-1' : 'hidden md:block'}`}>
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          {mobileSearchActive && !searchQuery && (
            <span aria-hidden="true" className="pointer-events-none absolute left-9 right-3 top-1/2 -translate-y-1/2 overflow-hidden text-ellipsis whitespace-nowrap text-base text-muted-foreground">
              Cari Modul, Kosakata, Peta Hanzi, Video
            </span>
          )}
          <Input
            type="search"
            placeholder="Cari Modul, Kosakata, Peta Hanzi, Video..."
            value={searchQuery}
            onChange={(e) => {
              handleSearch(e.target.value)
              setSearchOpen(true)
            }}
            onFocus={() => setSearchOpen(true)}
            data-bottom-accent={mobileSearchActive ? "on" : undefined}
            className={`pl-9 h-9 ${mobileSearchActive ? `w-full pr-3 [&::-webkit-search-cancel-button]:hidden ${!searchQuery ? 'placeholder:text-transparent' : ''}` : 'w-[450px] pr-16'}`}
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 sm:flex">
            <span className="text-xs">⌘</span>K
          </kbd>

          {/* Search Results Dropdown */}
          {searchOpen && searchQuery.trim() && (
            <div className="absolute top-full left-0 right-0 mt-2 bg-card border border-border rounded-md shadow-lg z-50 max-h-[70vh] overflow-auto">
              {isSearching ? (
                <div className="p-4 text-center text-sm text-muted-foreground flex items-center justify-center gap-2">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Mencari...
                </div>
              ) : (
                <div className="p-2">
                  {searchResults.length > 0 ? (
                    searchResults.map((result, i) => (
                      <button
                        key={i}
                        type="button"
                        disabled={result.locked}
                        aria-disabled={result.locked}
                        title={result.locked ? "Konten ini masih terkunci" : undefined}
                        data-bottom-accent="off"
                        onClick={() => {
                          if (result.locked) return
                          handleResultClick(result)
                          setMobileSearchActive(false)
                        }}
                        className={`w-full text-left p-3 rounded-md flex items-start gap-3 transition-colors ${result.locked ? "cursor-not-allowed opacity-60" : "hover:bg-muted"}`}
                      >
                        <div className="mt-0.5 text-muted-foreground">
                          {result.icon}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2">
                            <div className="font-medium truncate">{result.title}</div>
                            {result.category && (
                              <Badge variant="outline" className="text-[10px] px-1.5 py-0.5 shrink-0">
                                {result.category}
                              </Badge>
                            )}
                            {result.locked && (
                              <Badge variant="secondary" className="gap-1 text-[10px] px-1.5 py-0.5 shrink-0">
                                <Lock className="h-3 w-3" />
                                Terkunci
                              </Badge>
                            )}
                          </div>
                          {result.description && (
                            <div className="text-sm text-muted-foreground truncate">{result.description}</div>
                          )}
                        </div>
                      </button>
                    ))
                  ) : (
                    <div className="p-4 text-center text-sm text-muted-foreground">
                      Tidak ada hasil ditemukan
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Mobile Search Trigger Icon */}
        {!mobileSearchActive && (
          <Button variant="ghost" size="icon" data-bottom-accent="off" className="h-9 w-9 md:hidden rounded-full shrink-0" onClick={() => setMobileSearchActive(true)}>
            <Search className="h-4 w-4" />
          </Button>
        )}

        {/* Mobile Cancel Search */}
        {mobileSearchActive && (
          <Button type="button" variant="outline" size="icon" data-bottom-accent="on" aria-label="Tutup pencarian" className="md:hidden h-9 w-9 shrink-0 rounded-md" onClick={() => { setMobileSearchActive(false); setSearchOpen(false); }}>
            <ArrowRight className="h-4 w-4" />
          </Button>
        )}

        {/* Notifikasi & Theme Toggle - Sembunyikan jika mobile search aktif */}
        {!mobileSearchActive && (
          <div className="flex items-center gap-2 shrink-0">
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Notifikasi"
                title="Notifikasi"
                className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              >
                <Bell className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-80 p-0">
                <div className="flex items-center justify-between border-b px-3.5 py-2.5">
                  <span className="text-sm font-semibold">Notifikasi</span>
                </div>
                <div className="px-3.5 py-6 text-center text-xs text-muted-foreground">
                  Belum ada notifikasi baru.
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
            <DashboardThemeToggle />
            {isGuest && (
              <Button
                type="button"
                size="sm"
                data-bottom-accent="off"
                onClick={() => router.push("/login")}
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                Masuk
              </Button>
            )}
          </div>
        )}

        {!mobileSearchActive && developerMode.isAdmin && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            data-bottom-accent="off"
            disabled={developerMode.busy || developerMode.loading}
            aria-pressed={developerMode.enabled}
            aria-label={developerMode.enabled ? "Matikan mode developer" : "Aktifkan mode developer"}
            onClick={() => void developerMode.toggle()}
            className={`hidden h-9 w-9 shrink-0 rounded-full md:inline-flex ${developerMode.enabled ? "bg-primary/15 text-primary hover:bg-primary/25 hover:text-primary" : ""}`}
            title={developerMode.enabled ? "Matikan mode developer" : "Aktifkan mode developer"}
          >
            <Code2 className="h-4 w-4" />
          </Button>
        )}
      </div>
    </header>
  )
}

