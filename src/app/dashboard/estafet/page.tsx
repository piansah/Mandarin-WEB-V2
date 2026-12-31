import { BookText } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { CumulativeFlashcardSetList, type CumulativeFlashcardSet } from "@/components/cumulative-flashcard-set-list"
import { getHanziSetDeckDescription } from "@/lib/hanzi-set-description"

export default async function EstafetPage() {
  const supa = await createClient()
  const { data, error } = await supa
    .from("hanzi_sets")
    .select("key, title, description, badge, hsk_level, unlock_after, sort_order, hanzi_items(section_label, section_tag)")
    .order("sort_order", { ascending: true })

  if (error) {
    return <div className="px-[10%] py-4 text-sm text-destructive sm:py-6">Gagal memuat daftar Kalimat: {error.message}</div>
  }

  const sets: CumulativeFlashcardSet[] = (data ?? []).map((set) => ({
    key: set.key,
    title: set.title,
    description: set.description?.trim() || getHanziSetDeckDescription(set.hanzi_items),
    badge: set.badge,
    hsk_level: set.hsk_level,
    unlock_after: set.unlock_after,
    itemCount: set.hanzi_items?.length ?? 0,
  }))

  return (
    <main className="flex w-full flex-col gap-6 px-[10%] py-4 sm:py-6">
      <header className="mb-4 flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <BookText className="h-6 w-6 text-primary" aria-hidden="true" />
          <h1 className="text-2xl font-bold tracking-tight">Kalimat</h1>
        </div>
        <p className="text-sm text-muted-foreground">Latihan kalimat yang disusun dari kosakata deck kumulatif.</p>
      </header>
      {sets.length ? <CumulativeFlashcardSetList sets={sets} /> : <p className="py-12 text-center text-sm text-muted-foreground">Belum ada kumpulan kalimat untuk dibaca.</p>}
    </main>
  )
}
