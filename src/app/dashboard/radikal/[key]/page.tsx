import { HanziList } from "@/components/radical-hanzi-list"
import { WordList } from "@/components/radical-word-list"
import { notFound } from "next/navigation"
import { BookOpen, Layers } from "lucide-react"
import { createClient } from "@/lib/supabase/server"
import { withRadicalCache } from "@/lib/radical-cache"
import { getRadicalGroups, getRadicalPinyin, normalizeRadical } from "@/lib/kangxi-radicals"
import { TonePinyin } from "@/components/tone-pinyin"
import { RadicalTools, WordSpeaker, RadicalStrokePill } from "@/components/radical-tools"

export default async function RadicalDetail({ params }: { params: Promise<{ key: string }> }) {
  const { key: rawKey } = await params
  let decodedKey = rawKey
  try {
    for (let i = 0; i < 2 && decodedKey.includes("%"); i++) decodedKey = decodeURIComponent(decodedKey)
  } catch { notFound() }
  const key = normalizeRadical(decodedKey)
  const radical = getRadicalGroups().flatMap(g => g.radicals).find(r => r.key === key)
  if (!radical) notFound()
  const supabase = await createClient()
  const { data: radicalDetails } = await supabase.from("characters")
    .select("character, decomposition, radical, definition, etymology_type, etymology_hint, etymology_semantic, etymology_phonetic")
    .in("character", [...new Set([key, radical.character])])
  const detail = radicalDetails?.find(row => row.character === radical.character) ?? radicalDetails?.find(row => row.character === key)
  const etymologyTypes: Record<string, { label: string; description: string }> = {
    pictophonetic: { label: "Makna dan bunyi", description: "Komponen semantik memberi petunjuk makna, sedangkan komponen fonetik memberi petunjuk pengucapan." },
    ideographic: { label: "Ideografis", description: "Bentuk atau gabungan komponen menyampaikan suatu gagasan atau makna." },
    pictographic: { label: "Piktografis", description: "Bentuk karakter berasal dari gambar benda atau bentuk yang diwakilinya." },
  }
  const activeType = detail?.etymology_type ? etymologyTypes[detail.etymology_type] : undefined
  const { hanzi, words, errorMessage } = await withRadicalCache("detail:" + key, async client => {
  const chars = new Set<string>()
  const hanzi: { character: string; definition: string | null; pinyin: string; level: number }[] = []
  const words: { id: string; hanzi: string; arti: string; pinyin: string; level: number }[] = []
  let errorMessage = ""
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await client.from("characters").select("character, radical, definition, pinyin").order("character").range(offset, offset + 999)
    if (error) { errorMessage = error.message; break }
    for (const row of data ?? []) if (normalizeRadical(row.radical) === key) {
      chars.add(row.character)
      hanzi.push({ character: row.character, definition: row.definition, pinyin: Array.isArray(row.pinyin) ? row.pinyin.filter((p): p is string => typeof p === "string").join(", ") : "", level: 10 })
    }
    if ((data?.length ?? 0) < 1000) break
  }
  const levels = new Map<string, number>()
  if (!errorMessage) {
    for (let offset = 0; ; offset += 1000) {
      const { data, error } = await client.from("flashcard_cards").select("id, hanzi, arti, pinyin, flashcard_sets(hsk_level)").order("id").range(offset, offset + 999)
      if (error) { errorMessage = error.message; break }
      for (const row of data ?? []) {
        const set = row.flashcard_sets
        const level = set?.hsk_level ?? 10
        for (const char of Array.from(row.hanzi)) levels.set(char, Math.min(levels.get(char) ?? 10, level))
        if (Array.from(row.hanzi).some(c => chars.has(c))) words.push({ id: row.id, hanzi: row.hanzi, arti: row.arti, pinyin: row.pinyin, level })
      }
      if ((data?.length ?? 0) < 1000) break
    }
  }
  for (const item of hanzi) item.level = levels.get(item.character) ?? 10
  hanzi.sort((a, b) => a.level - b.level || a.character.localeCompare(b.character, "zh"))
  words.sort((a, b) => a.level - b.level || a.hanzi.localeCompare(b.hanzi, "zh"))
    if (errorMessage) throw new Error(errorMessage)
    return { hanzi, words, errorMessage }
  }).catch(() => ({ hanzi: [], words: [], errorMessage: "Data tidak tersedia" }))
  const variants: Record<string, string> = { 人: "亻", 水: "氵, 氺", 手: "扌", 心: "忄, ⺗", 火: "灬", 示: "礻", 衣: "衤", 犬: "犭", 金: "钅", 言: "讠", 食: "饣", 刀: "刂", 牛: "牜", 艸: "艹", 糸: "纟", 阜: "阝" }
  const pinyin = getRadicalPinyin(key)
  const levelsList = [...new Set(hanzi.map(h => h.level))].sort((a,b) => a-b)
  const wordLevels = [...new Set(words.map(w => w.level))].sort((a,b) => a-b)
  const levelName = (level: number) => level === 10 ? "Tanpa level HSK" : "HSK " + level
  return <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6">
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(220px,1fr)]">
      <section className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-5 gap-y-3 rounded-2xl border border-border bg-card p-5 sm:p-8">
        <div className="row-start-1 flex flex-col items-center gap-2 sm:row-span-2"><span className="font-hanzi text-6xl sm:text-8xl">{radical.character}</span><WordSpeaker text={radical.character}/></div>
        <div className="col-start-2 min-w-0 space-y-2">
          <div className="flex flex-wrap gap-2 text-xs font-semibold text-primary"><RadicalStrokePill character={radical.character}/></div>
          <h1 className="text-2xl font-bold sm:text-3xl">Radikal <TonePinyin text={pinyin}/></h1>
          {detail?.definition && <p className="text-lg font-medium text-muted-foreground">{detail.definition}</p>}
          {variants[key] && <p className="text-sm text-muted-foreground">Varian: <span className="font-hanzi text-lg">{variants[key]}</span></p>}
        </div>
          {detail && <div className="col-span-2 min-w-0 space-y-3 border-t border-border pt-3 text-sm sm:col-span-1 sm:col-start-2">
            {detail.character !== radical.character && <p className="text-xs text-muted-foreground">Data bentuk · {detail.character}</p>}
            <div className="flex flex-wrap gap-2">
              {detail.decomposition && <span className="rounded-lg bg-muted px-2 py-1">Dekomposisi · <span className="font-hanzi">{detail.decomposition}</span></span>}
              {detail.radical && <span className="rounded-lg bg-muted px-2 py-1">Radikal · <span className="font-hanzi">{detail.radical}</span></span>}
            </div>
            {activeType && <div className="space-y-1 rounded-xl border border-primary/25 bg-primary/5 p-3">
              <p className="font-semibold text-primary">{activeType.label}</p>
              <p className="leading-relaxed text-muted-foreground">{activeType.description}</p>
            </div>}
            {(detail.etymology_semantic || detail.etymology_phonetic) && <div className="flex flex-wrap gap-3">
              {detail.etymology_semantic && <p className="text-muted-foreground">Semantik · <span className="font-hanzi text-foreground">{detail.etymology_semantic}</span></p>}
              {detail.etymology_phonetic && <p className="text-muted-foreground">Fonetik · <span className="font-hanzi text-foreground">{detail.etymology_phonetic}</span></p>}
            </div>}
          </div>}
      </section>
      <RadicalTools character={radical.character}/>
    </div>
    {errorMessage && <p role="alert" className="text-destructive">Data radikal gagal dimuat.</p>}
    <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">Radikal <strong>{radical.character}</strong> (dibaca <TonePinyin text={pinyin}/>) memiliki arti <strong>{detail?.definition?.toLowerCase() || "—"}</strong>. Dalam koleksi belajar terdapat <strong>{hanzi.length} hanzi</strong> dan <strong>{words.length} kosakata</strong> yang mengandung radikal ini.</p>
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 text-xl font-bold"><BookOpen className="size-5 text-primary"/> Hanzi dengan radikal {radical.character}</h2>
      <HanziList hanzi={hanzi}/>
    </section>
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 text-xl font-bold"><Layers className="size-5 text-primary"/> Kosakata dengan radikal {radical.character}</h2>
      <WordList words={words}/>
    </section>
  </main>
}

















