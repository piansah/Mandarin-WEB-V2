"use client"

import * as React from "react"
import { RadicalLevelFilter } from "@/components/radical-level-filter"
import { TonePinyin } from "@/components/tone-pinyin"
import { WordSpeaker } from "@/components/radical-tools"

type Hanzi = { character: string; definition: string | null; pinyin: string; level: number }

export function HanziList({ hanzi }: { hanzi: Hanzi[] }) {
  const [level, setLevel] = React.useState<number | null>(null)
  const [limit, setLimit] = React.useState(60)
  const levels = [...new Set(hanzi.map(h => h.level))].sort((a,b) => a-b)
  const filtered = level === null ? hanzi : hanzi.filter(h => h.level === level)
  return <div className="space-y-4">
    <RadicalLevelFilter levels={levels} level={level} counts={Object.fromEntries(levels.map(l => [l, hanzi.filter(item => item.level === l).length]))} onChange={value => { setLevel(value); setLimit(60) }}/>

    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {filtered.slice(0, limit).map(h => <div key={h.character} className="flex flex-col items-center gap-1 rounded-2xl border border-border bg-card p-3 text-center">
        <div className="relative"><span className="font-hanzi text-3xl">{h.character}</span><span className="absolute left-full top-1/2 ml-1.5 -translate-y-1/2"><WordSpeaker text={h.character} compact/></span></div>
        {h.pinyin && <div className="text-xs"><TonePinyin text={h.pinyin}/></div>}
        <p className="text-xs text-muted-foreground">{h.definition || "—"}</p>
      </div>)}
    </div>
    {!filtered.length && <p className="text-sm text-muted-foreground">Belum ada hanzi terkait.</p>}
    {filtered.length > limit && <button type="button" onClick={() => setLimit(v => v + 60)} className="rounded-xl border border-border px-4 py-2 text-sm">Tampilkan lebih banyak</button>}
  </div>
}





