"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Personal Cards - Deck Editor and Flashcard */

import { toast } from "sonner";

import * as React from "react"
import { useRouter, useParams } from "next/navigation"
import { PageLoader } from "@/components/page-loader"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { listCards, addCard, deleteCard, deleteDeck, listFavorites, toggleFavorite, updateDeck, type PersonalCard } from "@/lib/personal-decks"
import { listDecks, type PersonalDeck } from "@/lib/personal-decks"
import { listThemes, type PersonalTheme } from "@/lib/personal-decks"
import { Plus, Trash2, ArrowLeft, BookOpen, Search, X, Languages, Filter, ChevronDown, Layers, Music, Edit2, CheckCircle2, ListChecks, Flag, MoreHorizontal, Pencil } from "lucide-react"
import { useSupabase } from "@/hooks/use-supabase"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer"
import { TonePinyin } from "@/components/tone-pinyin"
import { HskBadge } from "@/components/hsk-badge"
import { speakMandarin } from "@/lib/tts"
import { performSmartSearch, initGlobalSearchCache, getWordDetailPath, type GlobalWord } from "@/lib/hanzi-segmentation"
import { useSidebar } from "@/components/ui/sidebar"
import { SwipeToReport } from "@/components/swipe-to-report"
type Card = {
  id: string
  hanzi: string
  pinyin: string
  arti: string | null
  word_class: string | null
  catatan: string | null
  created_at: string | null
}

export default function DeckDetailPage() {
  const params = useParams()
  const themeId = parseInt(params.themeId as string)
  const deckId = parseInt(params.deckId as string)
  const router = useRouter()
  const supa = useSupabase()
  const { pinned, isMobile } = useSidebar()

  // The sidebar floats as an overlay, but when pinned open on desktop it
  // takes up real layout space — offset the fixed footer to match.
  // On mobile the sidebar is always an overlay (Sheet), so the persisted
  // `pinned` cookie must NOT push the footer off-screen there, otherwise
  // this bar collapses to a thin strip pinned to the right edge.
  const sidebarOffset = pinned && !isMobile ? '280px' : '0px'

  const [theme, setTheme] = React.useState<PersonalTheme | null>(null)
  const [deck, setDeck] = React.useState<PersonalDeck | null>(null)
  const [cards, setCards] = React.useState<PersonalCard[]>([])
  const [favoriteHanzi, setFavoriteHanzi] = React.useState<Set<string>>(new Set())
  const [loading, setLoading] = React.useState(true)
  const [isScrolling, setIsScrolling] = React.useState(false)
  const [showAddModal, setShowAddModal] = React.useState(false)
  const [showEditDeckDialog, setShowEditDeckDialog] = React.useState(false)
  const [editDeckTitle, setEditDeckTitle] = React.useState("")
  const [editDeckDescription, setEditDeckDescription] = React.useState("")
  const [savingDeck, setSavingDeck] = React.useState(false)
  const [showDeleteDeckDialog, setShowDeleteDeckDialog] = React.useState(false)
  const [deletingDeck, setDeletingDeck] = React.useState(false)

  React.useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const handleScroll = () => {
      setIsScrolling(true)
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => setIsScrolling(false), 700)
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", handleScroll)
      if (timer) clearTimeout(timer)
    }
  }, [])

  // Search states
  const [searchQuery, setSearchQuery] = React.useState("")
  const [searchResults, setSearchResults] = React.useState<GlobalWord[]>([])
  const [isSearching, setIsSearching] = React.useState(false)
  const [searchFilter, setSearchFilter] = React.useState<"all" | "hsk" | "common" | "native">("all")
  const [searchType, setSearchType] = React.useState<"all" | "hanzi" | "pinyin" | "arti">("all")

  const [adding, setAdding] = React.useState(false)

  React.useEffect(() => {
    loadData()
    initGlobalSearchCache()
  }, [themeId, deckId])

  async function loadData() {
    setLoading(true)
    const [themesData, decksData, cardsData, favoritesData] = await Promise.all([
      listThemes(),
      listDecks(themeId),
      listCards(deckId),
      listFavorites(),
    ])
    const currentTheme = themesData.find((t) => t.id === themeId)
    const currentDeck = decksData.find((d) => d.id === deckId)
    setTheme(currentTheme || null)
    setDeck(currentDeck || null)
    setCards(cardsData)
    setFavoriteHanzi(new Set(favoritesData.map(favorite => favorite.hanzi)))
    setLoading(false)
  }

  async function handleAddCard(card: GlobalWord) {
    setAdding(true)
    const result = await addCard(deckId, {
      hanzi: card.hanzi,
      pinyin: card.pinyin || "",
      arti: card.arti || "",
      word_class: card.badge || null,
      catatan: null,
    })
    setAdding(false)
    if (!result.error) {
      setShowAddModal(false)
      setSearchQuery("")
      setSearchResults([])
      loadData()
    } else {
      toast.error(result.error)
    }
  }

  async function handleSearch(query: string) {
    setSearchQuery(query)

    if (!query.trim()) {
      setSearchResults([])
      return
    }

    setIsSearching(true)

    try {

      // Use the existing search system from hanzi-segmentation
      const results = await performSmartSearch(query, searchFilter, searchType)

      setSearchResults(results)
    } catch (e) {
      console.error("Search error:", e)
      setSearchResults([])
    } finally {
      setIsSearching(false)
    }
  }

  async function handleDeleteCard(id: string) {
    if (!confirm("Yakin ingin menghapus kartu ini?")) return
    const result = await deleteCard(id)
    if (!result.error) {
      loadData()
    } else {
      toast.error(result.error)
    }
  }

  async function handleDeleteDeck() {
    setDeletingDeck(true)
    const result = await deleteDeck(deckId)
    setDeletingDeck(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    toast.success("Deck berhasil dihapus")
    router.push("/dashboard/personal-cards")
  }

  async function handleUpdateDeck() {
    if (!editDeckTitle.trim()) return
    setSavingDeck(true)
    const result = await updateDeck(deckId, editDeckTitle.trim(), editDeckDescription.trim() || null)
    setSavingDeck(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setDeck(current => current ? { ...current, title: editDeckTitle.trim(), description: editDeckDescription.trim() || null } : current)
    setShowEditDeckDialog(false)
    toast.success("Deck berhasil diperbarui")
  }

  if (loading) {
    return <PageLoader />
  }

  if (!theme || !deck) {
    return (
      <div className="flex flex-col gap-6 p-6">
        <p className="text-sm text-muted-foreground">Data tidak ditemukan.</p>
        <Button variant="outline" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4 mr-2" />
          Kembali
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6 p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex min-w-0 items-center gap-3 sm:gap-4">
        <div className="min-w-0 flex-1">
          <h1 title={deck.title} className="truncate text-xl font-bold tracking-tight sm:text-2xl">{deck.title}</h1>
          <p className="text-sm text-muted-foreground">{theme.name} · {cards.length} kartu</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Button onClick={() => setShowAddModal(true)} className="hidden sm:flex">
            <Plus className="h-4 w-4 mr-2" />
            Tambah Kartu
          </Button>
          <Button onClick={() => setShowAddModal(true)} size="icon" className="sm:hidden" aria-label="Tambah kartu">
            <Plus className="h-4 w-4" />
          </Button>
          <Button
            onClick={() => {
              setEditDeckTitle(deck.title)
              setEditDeckDescription(deck.description || "")
              setShowEditDeckDialog(true)
            }}
            variant="outline"
            className="hidden sm:flex"
          >
            <Pencil className="mr-2 h-4 w-4" />
            Edit Deck
          </Button>
          <Button
            onClick={() => {
              setEditDeckTitle(deck.title)
              setEditDeckDescription(deck.description || "")
              setShowEditDeckDialog(true)
            }}
            variant="outline"
            size="icon"
            className="sm:hidden"
            aria-label="Edit deck"
          >
            <Pencil className="h-4 w-4" />
          </Button>
          <Button onClick={() => setShowDeleteDeckDialog(true)} variant="destructive" className="hidden sm:flex">
            <Trash2 className="mr-2 h-4 w-4" />
            Hapus Deck
          </Button>
          <Button onClick={() => setShowDeleteDeckDialog(true)} variant="destructive" size="icon" className="sm:hidden" aria-label="Hapus deck">
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <Dialog open={showEditDeckDialog} onOpenChange={open => { if (!savingDeck) setShowEditDeckDialog(open) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Deck</DialogTitle>
            <DialogDescription>Ubah nama dan deskripsi deck pribadi.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label htmlFor="edit-deck-title" className="mb-2 block text-sm font-medium">Nama deck</label>
              <Input id="edit-deck-title" autoFocus maxLength={100} value={editDeckTitle} onChange={event => setEditDeckTitle(event.target.value)} />
            </div>
            <div>
              <label htmlFor="edit-deck-description" className="mb-2 block text-sm font-medium">Deskripsi <span className="text-muted-foreground">(opsional)</span></label>
              <textarea id="edit-deck-description" maxLength={200} value={editDeckDescription} onChange={event => setEditDeckDescription(event.target.value)} className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowEditDeckDialog(false)} disabled={savingDeck}>Batal</Button>
            <Button onClick={() => void handleUpdateDeck()} disabled={savingDeck || !editDeckTitle.trim()}>{savingDeck ? "Menyimpan..." : "Simpan Perubahan"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={showDeleteDeckDialog} onOpenChange={open => { if (!deletingDeck) setShowDeleteDeckDialog(open) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus deck?</DialogTitle>
            <DialogDescription>Deck “{deck?.title}” beserta semua kartu di dalamnya akan dihapus. Tindakan ini tidak dapat dibatalkan.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDeleteDeckDialog(false)} disabled={deletingDeck}>Batal</Button>
            <Button variant="destructive" onClick={() => void handleDeleteDeck()} disabled={deletingDeck}>{deletingDeck ? "Menghapus..." : "Hapus Deck"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Card Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <Card className="w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <CardHeader>
              <CardTitle>Tambah Kartu Baru</CardTitle>
              <CardDescription>Cari dan tambahkan kosakata dari database</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Search Input */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  type="search"
                  placeholder="Cari kosakata (hanzi, pinyin, atau arti)..."
                  value={searchQuery}
                  onChange={(e) => handleSearch(e.target.value)}
                  className="pl-9 pr-10"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => { setSearchQuery(""); setSearchResults([]); }}
                    className="absolute right-3 top-1/2 -translate-y-1/2"
                  >
                    <X className="h-4 w-4 text-muted-foreground hover:text-foreground" />
                  </button>
                )}
              </div>

              {/* Filter Dropdowns */}
              <div className="flex gap-2">
                {/* Category Filter */}
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <Button variant="outline" size="sm" className="gap-2">
                      <Languages className="h-4 w-4" />
                      {searchFilter === "all" ? "Semua" : searchFilter === "hsk" ? "HSK" : searchFilter === "common" ? "Common" : "Native"}
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => { setSearchFilter("all"); handleSearch(searchQuery); }}>
                      Semua
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { setSearchFilter("hsk"); handleSearch(searchQuery); }}>
                      HSK
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { setSearchFilter("common"); handleSearch(searchQuery); }}>
                      Common
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { setSearchFilter("native"); handleSearch(searchQuery); }}>
                      Native
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                {/* Search Type Filter */}
                <DropdownMenu>
                  <DropdownMenuTrigger>
                    <Button variant="outline" size="sm" className="gap-2">
                      <Search className="h-4 w-4" />
                      {searchType === "all" ? "Semua Tipe" : searchType === "hanzi" ? "汉字" : searchType === "pinyin" ? "Pinyin" : "Arti"}
                      <ChevronDown className="h-4 w-4" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    <DropdownMenuItem onClick={() => { setSearchType("all"); handleSearch(searchQuery); }}>
                      Semua Tipe
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { setSearchType("hanzi"); handleSearch(searchQuery); }}>
                      汉字 (Hanzi)
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { setSearchType("pinyin"); handleSearch(searchQuery); }}>
                      Pinyin
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => { setSearchType("arti"); handleSearch(searchQuery); }}>
                      Arti
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Search Results */}
              {isSearching ? (
                <div className="flex items-center justify-center py-8 gap-2 text-muted-foreground">
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                  <span className="text-sm">Mencari...</span>
                </div>
              ) : searchResults.length > 0 ? (
                <div className="flex flex-col gap-2 max-h-[400px] overflow-y-auto">
                  {searchResults.map((card, index) => (
                    <div
                      key={`${card.source}-${card.id}-${index}`}
                      className="flex cursor-pointer items-center gap-4 rounded-xl border border-border/40 bg-card/40 p-4 transition-colors hover:bg-muted/30"
                    >
                      <div className="font-hanzi min-w-[3.5rem] shrink-0 whitespace-nowrap text-3xl leading-tight text-foreground">{card.hanzi}</div>
                      <div className="flex min-w-0 flex-1 flex-col">
                        <TonePinyin text={card.pinyin || ""} className="text-sm font-medium" />
                        <span className="truncate text-sm text-muted-foreground">{card.arti || ""}</span>
                      </div>
                      <div className="ml-1 flex shrink-0 items-center gap-2">
                        {card.hsk_level && <HskBadge hskLevel={card.hsk_level} />}
                        <Button
                          size="icon"
                          onClick={(e) => { e.stopPropagation(); handleAddCard(card); }}
                          disabled={adding}
                          className="h-7 w-7"
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : searchQuery ? (
                <div className="flex flex-col items-center justify-center py-8 text-sm text-muted-foreground gap-2">
                  <span>Tidak ada hasil ditemukan</span>
                  <span className="text-xs text-muted-foreground">Coba ubah filter atau kata kunci pencarian</span>
                </div>
              ) : (
                <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                  Mulai mencari kosakata untuk ditambahkan
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => { setShowAddModal(false); setSearchQuery(""); setSearchResults([]); }}>
                  Batal
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Empty State */}
      {cards.length === 0 && (
        <Card className="p-12 text-center">
          <div className="flex flex-col items-center gap-4">
            <div className="text-6xl">📝</div>
            <div>
              <h3 className="text-lg font-medium">Belum ada kartu</h3>
              <p className="text-sm text-muted-foreground">Mulai dengan menambahkan kartu kosakata pertama</p>
            </div>
            <Button onClick={() => setShowAddModal(true)}>
              <Plus className="h-4 w-4 mr-2" />
              Tambah Kartu Pertama
            </Button>
          </div>
        </Card>
      )}

      {/* Cards List */}
      {cards.length > 0 && (
        <div className="flex flex-col gap-2">
          {cards.map((card, index) => (
            <SwipeToReport key={card.id} actionMode="favorite" favorited={favoriteHanzi.has(card.hanzi)} onFavorite={async () => {
              const result = await toggleFavorite({ hanzi: card.hanzi, pinyin: card.pinyin, arti: card.arti || "", word_class: card.word_class, catatan: card.catatan })
              if (result.error) toast.error(result.error)
              else {
                setFavoriteHanzi(current => {
                  const next = new Set(current)
                  if (result.isFavorited) next.add(card.hanzi)
                  else next.delete(card.hanzi)
                  return next
                })
                toast.success(result.isFavorited ? "Ditambahkan ke favorit" : "Dihapus dari favorit")
              }
            }}>
              <PersonalCardRow
                card={card}
                index={index}
                isScrolling={isScrolling}
                onDelete={() => handleDeleteCard(card.id)}
              />
            </SwipeToReport>
          ))}
        </div>
      )}

      {/* Sticky Bottom Bar */}
      {cards.length > 0 && (
        <div
          className="fixed bottom-0 right-0 z-30 bg-background/95 backdrop-blur-md border-t border-border/40 transition-[left] duration-200 ease-linear"
          style={{ left: sidebarOffset, paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          <div className="mx-auto w-full max-w-6xl px-6 py-4">
            <Drawer>
              <DrawerTrigger render={<Button className="w-full" size="lg" />}>
                Mulai Latihan
              </DrawerTrigger>
              <DrawerContent>
                <div className="mx-auto w-full max-w-sm">
                  <DrawerHeader className="text-center pb-2">
                    <DrawerTitle className="text-xs tracking-widest text-muted-foreground uppercase">
                      Pilih Latihan
                    </DrawerTitle>
                  </DrawerHeader>
                  <div className="p-4 grid grid-cols-4 gap-2.5">
                    <div
                      onClick={() => router.push(`/dashboard/practice/flashcard/${deckId}?personal=true`)}
                      className="flex flex-col items-center justify-center gap-3 p-3 rounded-xl border border-primary/50 bg-primary/5 shadow-sm hover:bg-primary/10 cursor-pointer transition-colors relative"
                    >
                      <div className="absolute top-2 right-2 h-2 w-2 rounded-full bg-primary animate-pulse" />
                      <div className="h-11 w-11 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                        <Layers className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-semibold text-center leading-tight">Flashcard</span>
                    </div>

                    <div
                      onClick={() => router.push(`/dashboard/practice/quiz/${deckId}?personal=true`)}
                      className="flex flex-col items-center justify-center gap-3 p-3 rounded-xl border border-border/50 bg-card hover:bg-muted/50 hover:border-primary/50 cursor-pointer transition-colors"
                    >
                      <div className="h-11 w-11 rounded-full bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                        <ListChecks className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-semibold text-center leading-tight">Quiz</span>
                    </div>

                    <div
                      onClick={() => router.push(`/dashboard/practice/nada/${deckId}?personal=true`)}
                      className="flex flex-col items-center justify-center gap-3 p-3 rounded-xl border border-border/50 bg-card hover:bg-muted/50 hover:border-primary/50 cursor-pointer transition-colors"
                    >
                      <div className="h-11 w-11 rounded-full bg-violet-500/10 flex items-center justify-center text-violet-500">
                        <Music className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-semibold text-center leading-tight">Latihan Nada</span>
                    </div>

                    <div
                      onClick={() => router.push(`/dashboard/practice/tulis/${deckId}?personal=true`)}
                      className="flex flex-col items-center justify-center gap-3 p-3 rounded-xl border border-border/50 bg-card hover:bg-muted/50 hover:border-primary/50 cursor-pointer transition-colors"
                    >
                      <div className="h-11 w-11 rounded-full bg-orange-500/10 flex items-center justify-center text-orange-500">
                        <Edit2 className="h-5 w-5" />
                      </div>
                      <span className="text-xs font-semibold text-center leading-tight">Tulis Hanzi</span>
                    </div>
                  </div>
                </div>
              </DrawerContent>
            </Drawer>
          </div>
        </div>
      )}
    </div>
  )
}

function PersonalCardRow({ card, index, isScrolling, onDelete }: { card: Card; index: number; isScrolling: boolean; onDelete: () => void }) {
  const router = useRouter()

  async function handleOpenDetail() {
    // Personal cards don't have source info, so we need to search for the word
    // to find if it exists in flashcard_cards or word_compounds
    const { createClient } = await import("@/lib/supabase/browser")
    const supa = createClient()

    // Try to find in flashcard_cards first
    const { data: flashcardData } = await supa
      .from("flashcard_cards")
      .select("id, set_id")
      .eq("hanzi", card.hanzi)
      .maybeSingle()

    if (flashcardData) {
      router.push(`/dashboard/flashcard/${flashcardData.set_id}/word/${flashcardData.id}`)
    } else {
      // Try to find in word_compounds
      const { data: compoundData } = await supa
        .from("word_compounds")
        .select("id")
        .eq("hanzi", card.hanzi)
        .maybeSingle()

      if (compoundData) {
        router.push(`/dashboard/flashcard/search/word/${compoundData.id}`)
      } else {
        // If not found in either, show alert
        toast.error("Kata ini tidak ditemukan di database utama")
      }
    }
  }

  return (
    <div className="flex items-center gap-2 rounded-xl border border-border/40 bg-card/40 p-3 transition-colors hover:bg-muted/30 sm:gap-3 sm:p-4">
      <button type="button" data-bottom-accent="off" aria-label={`Dengarkan ${card.hanzi}`} onClick={() => speakMandarin(card.hanzi)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-lg text-left">
        <span className="font-hanzi min-w-[3.5rem] shrink-0 whitespace-nowrap text-3xl leading-tight text-foreground">{card.hanzi}</span>
        <span className="flex min-w-0 flex-1 flex-col">
          <TonePinyin text={card.pinyin} className="text-sm font-medium" />
          <span className="truncate text-sm text-muted-foreground">{card.arti}</span>
        </span>
        {isScrolling && <span className="ml-1 grid h-9 min-w-9 shrink-0 place-items-center rounded-full px-1 text-[11px] font-medium tabular-nums text-muted-foreground animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none" aria-label={`Kosakata ${index + 1}`}>#{index + 1}</span>}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<button type="button" data-bottom-accent="off" aria-label={`Menu kosakata ${card.hanzi}`} title="Menu kosakata" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" />}>
          <MoreHorizontal className="h-5 w-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48 p-1">
          <DropdownMenuItem onClick={handleOpenDetail} className="flex w-full items-center justify-start gap-2 whitespace-nowrap px-2.5 py-2.5 text-left text-sm">
            <BookOpen aria-hidden="true" className="size-4 text-primary" />
            <span>Detail Kosakata</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => toast.info("Fitur laporan kosakata deck pribadi belum tersedia.")} className="flex w-full items-center justify-start gap-2 px-2.5 py-2.5 text-left text-sm">
            <Flag aria-hidden="true" className="size-4 text-orange-500" />
            <span>Laporkan</span>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={onDelete} variant="destructive" className="flex w-full items-center justify-start gap-2 px-2.5 py-2.5 text-left text-sm">
            <Trash2 aria-hidden="true" className="size-4" />
            <span>Hapus</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
