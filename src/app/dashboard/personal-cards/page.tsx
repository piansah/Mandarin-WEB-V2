"use client"

import { toast } from "sonner"
import * as React from "react"
import { useRouter } from "next/navigation"
import { PageLoader } from "@/components/page-loader"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { createDeck, createTheme, listDecks, listThemes, type PersonalDeck, type PersonalTheme } from "@/lib/personal-decks"
import { BookOpen, Layers, Plus } from "lucide-react"

const DEFAULT_THEME_NAME = "Deck Pribadi"

export default function PersonalCardsPage() {
  const router = useRouter()
  const [items, setItems] = React.useState<Array<{ deck: PersonalDeck; theme: PersonalTheme }>>([])
  const [loading, setLoading] = React.useState(true)
  const [createOpen, setCreateOpen] = React.useState(false)
  const [title, setTitle] = React.useState("")
  const [description, setDescription] = React.useState("")
  const [saving, setSaving] = React.useState(false)

  const loadDecks = React.useCallback(async () => {
    setLoading(true)
    const themes = await listThemes()
    const groups = await Promise.all(themes.map(async theme => ({
      theme,
      decks: await listDecks(theme.id),
    })))
    setItems(groups.flatMap(({ theme, decks }) => decks.map(deck => ({ deck, theme }))))
    setLoading(false)
  }, [])

  React.useEffect(() => { void loadDecks() }, [loadDecks])

  async function handleCreateDeck() {
    if (!title.trim()) return
    setSaving(true)
    let themes = await listThemes()
    let defaultTheme = themes.find(theme => theme.name === DEFAULT_THEME_NAME)
    if (!defaultTheme) {
      const createdTheme = await createTheme(DEFAULT_THEME_NAME, "📚")
      if (createdTheme.error) {
        setSaving(false)
        toast.error(createdTheme.error)
        return
      }
      themes = await listThemes()
      defaultTheme = themes.find(theme => theme.name === DEFAULT_THEME_NAME)
    }
    if (!defaultTheme) {
      setSaving(false)
      toast.error("Tema internal deck pribadi gagal dibuat.")
      return
    }
    const result = await createDeck(defaultTheme.id, title.trim(), description.trim() || null)
    setSaving(false)
    if (result.error) {
      toast.error(result.error)
      return
    }
    setCreateOpen(false)
    setTitle("")
    setDescription("")
    await loadDecks()
    toast.success("Deck pribadi berhasil dibuat")
  }

  if (loading) return <PageLoader />

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2"><Layers className="h-6 w-6 text-primary" /><h1 className="text-2xl font-bold tracking-tight">Deck Pribadi</h1></div>
          <p className="mt-1 text-sm text-muted-foreground">Buat dan kelola deck kosakata pribadimu.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button variant="outline" onClick={() => router.push("/dashboard/personal-cards/latihan")}><BookOpen className="mr-2 h-4 w-4" />Latihan Flashcard</Button>
          <Button onClick={() => setCreateOpen(true)}><Plus className="mr-2 h-4 w-4" />Tambah Deck Pribadi</Button>
        </div>
      </header>

      {items.length === 0 ? (
        <Card className="p-10 text-center sm:p-12">
          <div className="flex flex-col items-center gap-4">
            <div className="text-5xl">📇</div>
            <div><h2 className="text-lg font-medium">Belum ada deck pribadi</h2><p className="mt-1 text-sm text-muted-foreground">Buat deck untuk mulai menyimpan kosakata.</p></div>
            <Button onClick={() => setCreateOpen(true)}><Plus className="mr-2 h-4 w-4" />Tambah Deck Pribadi</Button>
          </div>
        </Card>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">{items.length} deck</p>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {items.map(({ deck, theme }) => (
              <Card
                key={`${theme.id}-${deck.id}`}
                role="link"
                tabIndex={0}
                onClick={() => router.push(`/dashboard/personal-cards/${theme.id}/${deck.id}`)}
                onKeyDown={event => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault()
                    router.push(`/dashboard/personal-cards/${theme.id}/${deck.id}`)
                  }
                }}
                className="group cursor-pointer rounded-2xl border-border/70 bg-card/70 transition-colors hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <CardHeader className="gap-1 px-4 pb-2 pt-5">
                  <div className="min-w-0"><CardTitle className="truncate text-sm font-bold">{deck.title}</CardTitle><CardDescription className="mt-1 line-clamp-2 text-xs">{deck.description || theme.name}</CardDescription></div>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 px-4 pb-5 pt-0">
                  <span className="text-xs font-medium text-primary">{deck.card_count ?? 0} Kosakata</span>
                  <Button className="w-full" onClick={() => router.push(`/dashboard/personal-cards/${theme.id}/${deck.id}`)}>Buka</Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      <Dialog open={createOpen} onOpenChange={open => { if (!saving) setCreateOpen(open) }}>
        <DialogContent>
          <DialogHeader><DialogTitle>Tambah Deck Pribadi</DialogTitle><DialogDescription>Buat deck kosakata baru.</DialogDescription></DialogHeader>
          <div className="space-y-4 py-2">
            <div><label htmlFor="personal-deck-title" className="mb-2 block text-sm font-medium">Nama deck</label><input id="personal-deck-title" autoFocus maxLength={100} value={title} onChange={event => setTitle(event.target.value)} onKeyDown={event => { if (event.key === "Enter" && title.trim()) void handleCreateDeck() }} placeholder="Contoh: Kosakata harian" className="w-full rounded-md border bg-background px-3 py-2" /></div>
            <div><label htmlFor="personal-deck-description" className="mb-2 block text-sm font-medium">Deskripsi <span className="text-muted-foreground">(opsional)</span></label><textarea id="personal-deck-description" maxLength={200} value={description} onChange={event => setDescription(event.target.value)} placeholder="Catatan singkat tentang deck ini" className="min-h-20 w-full rounded-md border bg-background px-3 py-2" /></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setCreateOpen(false)} disabled={saving}>Batal</Button><Button onClick={() => void handleCreateDeck()} disabled={saving || !title.trim()}>{saving ? "Membuat..." : "Buat Deck"}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
