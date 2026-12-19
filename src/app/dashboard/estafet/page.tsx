import { BookText } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { CumulativeFlashcardSetList, type CumulativeFlashcardSet } from "@/components/cumulative-flashcard-set-list"

export default async function EstafetPage() {
  const supa = await createClient()
  const { data, error } = await supa
    .from("hanzi_sets")
    .select("key, title, sub, description, badge, hsk_level, unlock_after, sort_order, hanzi_items(count)")
    .order("sort_order", { ascending: true })

  if (error) {
    return <div className="mx-auto w-full max-w-7xl p-4 sm:p-6"><p className="text-sm text-destructive">Gagal memuat daftar Estafet: {error.message}</p></div>
  }

  const sets: CumulativeFlashcardSet[] = (data ?? []).map((set) => ({
    key: set.key,
    title: set.title,
    sub: set.sub,
    description: set.description,
    badge: set.badge,
    hsk_level: set.hsk_level,
    unlock_after: set.unlock_after,
    itemCount: set.hanzi_items?.[0]?.count ?? 0,
  }))

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-5 p-4 sm:p-6">
      <header className="flex items-start gap-3">
        <BookText className="mt-1 h-6 w-6 text-primary" aria-hidden="true" />
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Estafet</h1>
          <p className="mt-1 text-sm text-muted-foreground">Pilih set kalimat untuk membaca, memahami, dan berlatih.</p>
        </div>
      </header>
      {sets.length ? <CumulativeFlashcardSetList sets={sets} /> : <p className="py-12 text-center text-sm text-muted-foreground">Belum ada set Estafet.</p>}
    </main>
  )
}
