"use client"

import * as React from "react"
import Link from "next/link"
import { Search, Shapes, ArrowDown } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { TonePinyin } from "@/components/tone-pinyin"

type Radical = {
  character: string
  key: string
  meaning: string
  pinyin: string
  hanziCount: number
  wordCount: number
}
type Group = { name: string; description: string; radicals: Radical[] }

export function RadicalExplorer({ groups, error, totalWords }: { groups: Group[]; error: string | null; totalWords: number }) {
  const [groupIndex, setGroupIndex] = React.useState(0)
  const [query, setQuery] = React.useState("")
  const [selected, setSelected] = React.useState<string | null>(null)
  const sectionRef = React.useRef<HTMLElement>(null)
  const searchRef = React.useRef<HTMLInputElement>(null)
  const normalized = query.trim().toLowerCase()
  const all = groups.flatMap(group => group.radicals)
  const visible = normalized
    ? all.filter(r => [r.character, r.key, r.meaning, r.pinyin].some(value => value.toLowerCase().includes(normalized)))
    : groups[groupIndex]?.radicals ?? []
  const hanziCount = all.reduce((sum, r) => sum + r.hanziCount, 0)

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <section className="rounded-2xl border border-border bg-card p-5 sm:p-7">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-3 py-1 text-xs font-semibold text-primary"><Shapes className="size-3.5" /> Radikal Kangxi</span>
          <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">Belajar kosakata lewat <span className="text-primary">radikal Kangxi</span></h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">Pelajari komponen hanzi melalui kelompok radikal untuk mengenali pola dan memperluas kosakata.</p>
        </section>
        <section className="flex flex-col justify-center gap-3 rounded-2xl border border-border bg-card p-5">
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Radikal</span><strong>{all.length}</strong></div>
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Hanzi</span><strong>{error ? "—" : hanziCount.toLocaleString("id-ID")}</strong></div>
          <div className="flex justify-between text-sm"><span className="text-muted-foreground">Kosakata</span><strong>{error ? "—" : totalWords.toLocaleString("id-ID")}</strong></div>
          <Button className="w-full" onClick={() => { sectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); searchRef.current?.focus({ preventScroll: true }) }}><ArrowDown className="size-4" /> Pilih radikal</Button>
        </section>
      </div>
      <section className="space-y-4 rounded-2xl border border-border bg-card p-5 sm:p-7">
        <h2 className="flex items-center gap-2 text-lg font-bold sm:text-xl">
          <Shapes className="size-5 shrink-0 text-primary" /> Cara belajar kosakata lewat radikal
        </h2>
        <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
          <p>Radikal (部首) membantu kita mengelompokkan hanzi berdasarkan bagian tertentu dalam bentuknya. Mengenali bagian ini memudahkan kita membandingkan karakter yang tampak mirip dan menemukan hubungan makna di antaranya.</p>
          <p>Mulailah dari satu kelompok kecil. Misalnya, 氵 adalah salah satu bentuk 水 yang sering muncul pada 河 (sungai) dan 海 (laut). Perhatikan juga 木 pada 林 (hutan) dan 枝 (cabang). Radikal dapat memberi petunjuk makna, walaupun arti lengkap setiap hanzi tetap perlu dipelajari.</p>
          <p>Buka sebuah radikal, lalu baca hanzi dan kosakata yang terkait. Ucapkan pinyin, perhatikan bagian yang sama, dan coba tulis beberapa karakter. Setelah itu, kembali ke kelompok tersebut untuk menguji ingatan dengan menebak arti sebelum membacanya.</p>
        </div>
      </section>
      <section ref={sectionRef} className="scroll-mt-4 space-y-4">
        <div className="relative max-w-md">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input ref={searchRef} value={query} onChange={e => { setQuery(e.target.value); setSelected(null) }} placeholder="Cari radikal, arti, atau pinyin..." className="rounded-full pl-9" />
        </div>
        {error && <p role="alert" className="text-sm text-destructive">Data Supabase gagal dimuat. Jumlah belum tersedia.</p>}
        <div className="grid items-start gap-5 md:grid-cols-[200px_minmax(0,1fr)] lg:grid-cols-[240px_minmax(0,1fr)]">
          <aside>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Kelompok</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-1">
              {groups.map((group, index) => (
                <button key={group.name} type="button" data-bottom-accent="off" aria-pressed={!normalized && groupIndex === index}
                  onClick={() => { setGroupIndex(index); setQuery(""); setSelected(null) }}
                  className={`rounded-xl border px-3 py-2.5 text-left transition-colors ${!normalized && groupIndex === index ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/50"}`}>
                  <span className="block text-sm font-semibold">{group.name}</span>
                  <span className="block text-xs text-muted-foreground">{group.radicals.length} radikal</span>
                </button>
              ))}
            </div>
          </aside>
          <div className="min-w-0">
            <p className="mb-3 text-sm text-muted-foreground">{normalized ? `Hasil pencarian · ${visible.length} radikal` : groups[groupIndex]?.description}</p>
            {visible.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Radikal tidak ditemukan.</p> : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
                {visible.map(radical => (
                  <Link key={radical.key} href={`/dashboard/radikal/${encodeURIComponent(radical.key)}`}
                    className="min-w-0 rounded-2xl border border-border bg-card px-3 py-3 text-center transition-colors hover:border-primary">
                    <span className="block font-hanzi text-4xl leading-tight">{radical.character}</span>
                    {radical.pinyin && <span className="mt-1 block text-sm font-medium"><TonePinyin text={radical.pinyin} /></span>}
                    <span className="block truncate text-xs text-muted-foreground" title={radical.meaning}>{radical.meaning}</span>
                    <span className="mt-2 block border-t border-border pt-2 text-[11px] font-medium text-muted-foreground">{error ? "—" : `${radical.hanziCount} hanzi · ${radical.wordCount} kata`}</span>
                  </Link>
                ))}
              </div>
            )}
            {selected && visible.some(r => r.key === selected) && <p className="mt-3 text-sm text-muted-foreground">{visible.find(r => r.key === selected)?.character} · {visible.find(r => r.key === selected)?.meaning} {visible.find(r => r.key === selected)?.pinyin}</p>}
          </div>
        </div>
      </section>

    </main>
  )
}

