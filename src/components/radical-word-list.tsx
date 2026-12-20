"use client"

import * as React from "react"
import { RadicalLevelFilter } from "@/components/radical-level-filter"
import { TonePinyin } from "@/components/tone-pinyin"
import { WordSpeaker } from "@/components/radical-tools"

type Word = { id: string; hanzi: string; arti: string; pinyin: string; level: number }

export function WordList({ words }: { words: Word[] }) {
  const [level, setLevel] = React.useState<number | null>(null)
  const [limit, setLimit] = React.useState(60)
  const levels = [...new Set(words.map(w => w.level))].sort((a,b) => a-b)
  const filtered = level === null ? words : words.filter(w => w.level === level)
  return <>
    <RadicalLevelFilter levels={levels} level={level} counts={Object.fromEntries(levels.map(l => [l, words.filter(item => item.level === l).length]))} onChange={value => { setLevel(value); setLimit(60) }}/>

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {filtered.slice(0, limit).map(w => <div key={w.id} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4">
        <div className="min-w-0"><div className="font-hanzi text-2xl">{w.hanzi}</div><div className="text-sm"><TonePinyin text={w.pinyin}/></div><p className="text-sm text-muted-foreground">{w.arti}</p></div>
        <WordSpeaker text={w.hanzi}/>
      </div>)}
    </div>
    {!filtered.length && <p className="text-sm text-muted-foreground">Belum ada kosakata terkait.</p>}
    {filtered.length > limit && <button type="button" onClick={() => setLimit(v => v + 60)} className="rounded-xl border border-border px-4 py-2 text-sm">Tampilkan lebih banyak</button>}
  </>
}

