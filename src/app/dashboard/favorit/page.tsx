"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Favorit - Saved / Bookmarked Words */

import { toast } from "sonner";

import * as React from "react"
import { useRouter } from "next/navigation"
import { PageLoader } from "@/components/page-loader"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { addCard, createDeck, createTheme, listDecks, listFavorites, listThemes, removeFavorite, type FavoriteCard, type PersonalDeck, type PersonalTheme } from "@/lib/personal-decks"
import { BookOpen, Flag, Heart, MoreHorizontal, Plus, Trash2 } from "lucide-react"
import { TonePinyin } from "@/components/tone-pinyin"
import { speakMandarin } from "@/lib/tts"
import { getWordDetailPath } from "@/lib/hanzi-segmentation"
import { SwipeToReport } from "@/components/swipe-to-report"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

const DEFAULT_THEME_NAME = "Deck Pribadi"

type FavoriteDeckOption = { deck: PersonalDeck; theme: PersonalTheme }
export default function FavoritesPage() {
  const router = useRouter()
  const [favorites, setFavorites] = React.useState<FavoriteCard[]>([])
  const [deckOptions, setDeckOptions] = React.useState<FavoriteDeckOption[]>([])
  const [loading, setLoading] = React.useState(true)
  const [deleteAllDialogOpen, setDeleteAllDialogOpen] = React.useState(false)
  const [favoriteToAdd, setFavoriteToAdd] = React.useState<FavoriteCard | null>(null)
  const [newDeckTitle, setNewDeckTitle] = React.useState("")
  const [newDeckDescription, setNewDeckDescription] = React.useState("")
  const [createDeckDialogOpen, setCreateDeckDialogOpen] = React.useState(false)
  const [creatingDeck, setCreatingDeck] = React.useState(false)
  const [isScrolling, setIsScrolling] = React.useState(false)
  const listRef = React.useRef<HTMLDivElement>(null)

  React.useEffect(() => {
    loadFavorites()
  }, [])

  React.useEffect(() => {
    const scrollContainer = listRef.current?.closest(".overflow-auto")
    if (!scrollContainer) return

    let idleTimer: ReturnType<typeof setTimeout> | undefined
    const handleScroll = () => {
      setIsScrolling(true)
      if (idleTimer) clearTimeout(idleTimer)
      idleTimer = setTimeout(() => setIsScrolling(false), 700)
    }

    scrollContainer.addEventListener("scroll", handleScroll, { passive: true })
    return () => {
      scrollContainer.removeEventListener("scroll", handleScroll)
      if (idleTimer) clearTimeout(idleTimer)
    }
  }, [loading])

  async function loadFavorites() {
    setLoading(true)
    const [data, themes] = await Promise.all([listFavorites(), listThemes()])
    setFavorites(data)
    const groupedDecks = await Promise.all(themes.map(async theme => ({
      theme,
      decks: await listDecks(theme.id),
    })))
    setDeckOptions(groupedDecks.flatMap(({ theme, decks }) => decks.map(deck => ({ deck, theme }))))
    setLoading(false)
  }

  async function handleAddFavoriteToDeck(card: FavoriteCard, deckId: number) {
    const result = await addCard(deckId, {
      hanzi: card.hanzi,
      pinyin: card.pinyin,
      arti: card.arti || "",
      word_class: card.word_class,
      catatan: card.catatan,
    })
    if (result.error) toast.error(result.error)
    else toast.success(`“${card.hanzi}” ditambahkan ke deck`)
  }

  async function handleCreateDeckForFavorite() {
    if (!favoriteToAdd || !newDeckTitle.trim()) return
    setCreatingDeck(true)
    let themes = await listThemes()
    let defaultTheme = themes.find(theme => theme.name === DEFAULT_THEME_NAME)
    if (!defaultTheme) {
      const themeResult = await createTheme(DEFAULT_THEME_NAME, "📚")
      if (themeResult.error) {
        setCreatingDeck(false)
        toast.error(themeResult.error)
        return
      }
      themes = await listThemes()
      defaultTheme = themes.find(theme => theme.name === DEFAULT_THEME_NAME)
    }
    if (!defaultTheme) {
      setCreatingDeck(false)
      toast.error("Deck pribadi gagal dibuat")
      return
    }
    const deckResult = await createDeck(defaultTheme.id, newDeckTitle.trim(), newDeckDescription.trim() || null)
    if (deckResult.error || !deckResult.id) {
      setCreatingDeck(false)
      toast.error(deckResult.error || "Deck pribadi gagal dibuat")
      return
    }
    const cardResult = await addCard(deckResult.id, {
      hanzi: favoriteToAdd.hanzi,
      pinyin: favoriteToAdd.pinyin,
      arti: favoriteToAdd.arti || "",
      word_class: favoriteToAdd.word_class,
      catatan: favoriteToAdd.catatan,
    })
    setCreatingDeck(false)
    if (cardResult.error) {
      toast.error(`Deck dibuat, tetapi kosakata gagal ditambahkan: ${cardResult.error}`)
      return
    }
    setCreateDeckDialogOpen(false)
    setFavoriteToAdd(null)
    setNewDeckTitle("")
    setNewDeckDescription("")
    toast.success(`Deck dibuat dan “${favoriteToAdd.hanzi}” ditambahkan`)
    await loadFavorites()
  }

  async function handleRemoveFavorite(id: number) {
    const result = await removeFavorite(id)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setFavorites(current => current.filter(card => card.id !== id))
    toast.success("Dihapus dari favorit")
  }

  async function handleRemoveAll() {
    setDeleteAllDialogOpen(true)
  }

  async function confirmRemoveAll() {
    await Promise.all(favorites.map(f => removeFavorite(f.id)))
    loadFavorites()
    setDeleteAllDialogOpen(false)
  }

  async function handleOpenDetail(card: FavoriteCard) {

    if (!card.source_id) {

      // If no source_id, try to find by hanzi
      const { createClient } = await import("@/lib/supabase/browser")
      const supa = createClient()

      // Try flashcard_cards first
      const { data: flashcardData } = await supa
        .from("flashcard_cards")
        .select("id, set_id")
        .eq("hanzi", card.hanzi)
        .maybeSingle()

      if (flashcardData) {

        router.push(`/dashboard/flashcard/${flashcardData.set_id}/word/${flashcardData.id}`)
        return
      }

      // Try word_compounds
      const { data: compoundData } = await supa
        .from("word_compounds")
        .select("id")
        .eq("hanzi", card.hanzi)
        .maybeSingle()

      if (compoundData) {

        router.push(`/dashboard/flashcard/search/word/${compoundData.id}`)
        return
      }

      toast.error("Kata ini tidak ditemukan di database utama")
      return
    }

    // If it's an HSK card, we need to find the set_id
    if (card.source === "hsk") {
      const { createClient } = await import("@/lib/supabase/browser")
      const supa = createClient()

      // Query flashcard_cards to get the set_id
      const { data: cardData } = await supa
        .from("flashcard_cards")
        .select("set_id")
        .eq("id", String(card.source_id))
        .maybeSingle()

      if (cardData?.set_id) {
        router.push(`/dashboard/flashcard/${cardData.set_id}/word/${card.source_id}`)
      } else {
        // Fallback to search page
        router.push(`/dashboard/flashcard/search/word/${card.source_id}`)
      }
    } else {
      // For compound cards, use search page
      router.push(`/dashboard/flashcard/search/word/${card.source_id}`)
    }
  }

  if (loading) {
    return <PageLoader />
  }

  return (
    <div className="flex flex-col gap-6 p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <Heart className="h-6 w-6 text-red-500 fill-red-500" />
            <h1 className="text-2xl font-bold tracking-tight">Kata Favorit</h1>
          </div>
          <p className="text-sm text-muted-foreground">Koleksi kata yang kamu simpan untuk referensi</p>
        </div>
        {favorites.length > 0 && (
          <Button variant="destructive" onClick={handleRemoveAll} className="shrink-0">
            <Trash2 className="mr-2 h-4 w-4" />
            Hapus Semua
          </Button>
        )}
      </div>

      {/* Empty State */}
      {favorites.length === 0 && (
        <Card className="p-12 text-center">
          <div className="flex flex-col items-center gap-4">
            <div className="text-6xl">⭐</div>
            <div>
              <h3 className="text-lg font-medium">Belum ada favorit</h3>
              <p className="text-sm text-muted-foreground">
                Simpan kata yang penting atau menarik dengan menambahkannya ke favorit
              </p>
            </div>
          </div>
        </Card>
      )}

      {/* Favorites Grid */}
      {favorites.length > 0 && (
        <>
          <div className="flex items-center justify-between">
            <p className="text-sm text-muted-foreground">{favorites.length} kata favorit</p>
          </div>
          <div ref={listRef} className="flex flex-col gap-2">
            {favorites.map((card, index) => (
              <SwipeToReport key={card.id} actionMode="favorite" onFavorite={() => handleRemoveFavorite(card.id)} favorited>
                <FavoriteRow
                  card={card}
                  index={index}
                  isScrolling={isScrolling}
                  decks={deckOptions}
                  onOpen={() => handleOpenDetail(card)}
                  onAddToDeck={deckId => handleAddFavoriteToDeck(card, deckId)}
                  onCreateDeck={() => {
                    setFavoriteToAdd(card)
                    setNewDeckTitle("")
                    setNewDeckDescription("")
                    setCreateDeckDialogOpen(true)
                  }}
                />
              </SwipeToReport>
            ))}
          </div>
        </>
      )}

      <Dialog open={createDeckDialogOpen} onOpenChange={open => { if (!creatingDeck) setCreateDeckDialogOpen(open) }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Buat deck baru</DialogTitle>
            <DialogDescription>Deck akan dibuat dan “{favoriteToAdd?.hanzi}” langsung ditambahkan ke dalamnya.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <input autoFocus maxLength={100} value={newDeckTitle} onChange={event => setNewDeckTitle(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && newDeckTitle.trim()) void handleCreateDeckForFavorite() }} placeholder="Nama deck" className="w-full rounded-md border bg-background px-3 py-2 text-sm" />
            <textarea maxLength={200} value={newDeckDescription} onChange={event => setNewDeckDescription(event.target.value)} placeholder="Deskripsi (opsional)" className="min-h-20 w-full rounded-md border bg-background px-3 py-2 text-sm" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDeckDialogOpen(false)} disabled={creatingDeck}>
              Batal
            </Button>
            <Button onClick={() => void handleCreateDeckForFavorite()} disabled={creatingDeck || !newDeckTitle.trim()}>
              {creatingDeck ? "Membuat..." : "Buat Deck"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete All Dialog */}
      <Dialog open={deleteAllDialogOpen} onOpenChange={setDeleteAllDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Hapus Semua Kata Favorit</DialogTitle>
            <DialogDescription>
              Yakin ingin menghapus semua {favorites.length} kata favorit? Tindakan ini tidak dapat dibatalkan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteAllDialogOpen(false)}>
              Batal
            </Button>
            <Button variant="destructive" onClick={confirmRemoveAll}>
              Hapus Semua
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function FavoriteRow({ card, index, isScrolling, decks, onOpen, onAddToDeck, onCreateDeck }: { card: FavoriteCard; index: number; isScrolling: boolean; decks: FavoriteDeckOption[]; onOpen: () => void; onAddToDeck: (deckId: number) => void; onCreateDeck: () => void }) {
  const [deckSearch, setDeckSearch] = React.useState("")
  const filteredDecks = decks.filter(({ deck, theme }) => `${deck.title} ${theme.name}`.toLocaleLowerCase().includes(deckSearch.trim().toLocaleLowerCase()))
  return (
    <div className="flex items-center gap-2 rounded-xl border border-border/40 bg-card/40 p-3 transition-colors hover:bg-muted/30 sm:gap-3 sm:p-4">
      <button type="button" data-bottom-accent="off" aria-label={`Dengarkan ${card.hanzi}`} onClick={() => speakMandarin(card.hanzi)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-4 rounded-lg text-left">
        <span className="font-hanzi min-w-[3.5rem] shrink-0 whitespace-nowrap text-3xl leading-tight text-foreground">{card.hanzi}</span>
        <span className="flex min-w-0 flex-1 flex-col">
        <TonePinyin text={card.pinyin} className="text-sm font-medium" />
        <span className="truncate text-sm text-muted-foreground">{card.arti}</span>
        </span>
        {isScrolling ? (
          <span className="ml-1 grid h-9 min-w-9 shrink-0 place-items-center rounded-full px-1 text-[11px] font-medium tabular-nums text-muted-foreground animate-in fade-in zoom-in-95 duration-200 motion-reduce:animate-none" aria-label={`Kosakata ${index + 1}`}>
            #{index + 1}
          </span>
        ) : null}
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<button type="button" data-bottom-accent="off" aria-label={`Menu kosakata favorit ${card.hanzi}`} title="Menu kosakata" className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground" />}>
          <MoreHorizontal className="h-5 w-5" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52 p-1">
          <DropdownMenuItem onClick={onOpen} className="flex w-full items-center justify-start gap-2 whitespace-nowrap px-2.5 py-2.5 text-left text-sm">
            <BookOpen aria-hidden="true" className="size-4 text-primary" />
            <span>Detail Kosakata</span>
          </DropdownMenuItem>
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="flex w-full items-center justify-start gap-2 whitespace-nowrap px-2.5 py-2.5 text-left text-sm">
              <Plus aria-hidden="true" className="size-4 text-primary" />
              <span>Tambahkan ke deck</span>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent align="start" className="w-64 p-1.5">
              <input
                value={deckSearch}
                onChange={event => setDeckSearch(event.target.value)}
                onKeyDown={event => event.stopPropagation()}
                placeholder="Cari deck..."
                aria-label="Cari deck"
                className="mb-1.5 h-9 w-full rounded-md border bg-background px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              />
              <DropdownMenuItem onClick={onCreateDeck} className="flex items-center gap-2 px-2.5 py-2.5 text-sm">
                <Plus aria-hidden="true" className="size-4" />
                <span>Deck baru</span>
              </DropdownMenuItem>
              {filteredDecks.length > 0 && <DropdownMenuSeparator />}
              {filteredDecks.map(({ deck, theme }) => (
                <DropdownMenuItem key={`${theme.id}-${deck.id}`} onClick={() => onAddToDeck(deck.id)} className="flex flex-col items-start gap-0.5 px-2.5 py-2 text-sm">
                  <span className="w-full truncate">{deck.title}</span>
                  <span className="w-full truncate text-xs text-muted-foreground">{theme.name}</span>
                </DropdownMenuItem>
              ))}
              {deckSearch && filteredDecks.length === 0 && <p className="px-2.5 py-2 text-xs text-muted-foreground">Deck tidak ditemukan</p>}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
          <DropdownMenuItem onClick={() => toast.info("Fitur laporan kosakata favorit belum tersedia.")} className="flex w-full items-center justify-start gap-2 px-2.5 py-2.5 text-left text-sm">
            <Flag aria-hidden="true" className="size-4 text-orange-500" />
            <span>Laporkan</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

