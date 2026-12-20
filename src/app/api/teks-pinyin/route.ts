import { createClient } from "@/lib/supabase/server"

function syllables(value: string) {
  return value.toLowerCase().match(/[bpmfdtnlgkhjqxzcsryw]{0,2}[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜaeiouü]+(?:ng?|r)?/gu) ?? []
}

export async function GET() {
  const supabase = await createClient()
  const { count, error } = await supabase.from("cerita_paragraphs")
    .select("id", { count: "exact", head: true }).neq("hanzi_text", "")
  if (error) return Response.json({ error: "Contoh tidak dapat dimuat." }, { status: 503 })
  if (!count) return Response.json({ error: "Belum ada contoh." }, { status: 404 })
  const offset = Math.floor(Math.random() * count)
  const { data, error: itemError } = await supabase.from("cerita_paragraphs")
    .select("hanzi_text").neq("hanzi_text", "").order("id").range(offset, offset).maybeSingle()
  if (itemError || !data?.hanzi_text) return Response.json({ error: "Contoh tidak dapat dimuat." }, { status: 503 })
  if (Array.from(data.hanzi_text).length > 2000) return Response.json({ error: "Paragraf melebihi 2.000 karakter. Coba contoh lagi." }, { status: 422 })
  return Response.json({ text: data.hanzi_text })
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null) as { text?: unknown } | null
  const text = typeof body?.text === "string" ? body.text : ""
  if (!text.trim() || Array.from(text).length > 2000) {
    return Response.json({ error: "Masukkan 1–2.000 karakter." }, { status: 400 })
  }
  const chars = [...new Set(text.match(/[\u3400-\u9fff]/gu) ?? [])]
  if (!chars.length) return Response.json({ tokens: [{ text, pinyin: "" }] })
  const supabase = await createClient()
  const readings = new Map<string, string>()
  for (let offset = 0; offset < chars.length; offset += 100) {
    const { data, error } = await supabase.from("characters").select("character, pinyin").in("character", chars.slice(offset, offset + 100))
    if (error) return Response.json({ error: "Kamus tidak dapat dimuat." }, { status: 503 })
    for (const row of data ?? []) {
      const first = Array.isArray(row.pinyin) ? row.pinyin.find((item): item is string => typeof item === "string") : undefined
      if (first) readings.set(row.character, first)
    }
  }
  // Prefer a complete word reading when the input contains a matching word.
  const runs = [...new Set((text.match(/[\u3400-\u9fff]{2,12}/gu) ?? []))]
  const words = new Map<string, string[]>()
  for (let offset = 0; offset < runs.length; offset += 100) {
    const { data: cards } = await supabase.from("flashcard_cards").select("hanzi, pinyin").in("hanzi", runs.slice(offset, offset + 100))
    for (const card of cards ?? []) {
      const reading = syllables(card.pinyin)
      if (reading.length === Array.from(card.hanzi).length) words.set(card.hanzi, reading)
    }
  }
  const tokens: { text: string; pinyin: string }[] = []
  for (const part of text.match(/[\u3400-\u9fff]+|[^\u3400-\u9fff]+/gu) ?? []) {
    if (!/^[\u3400-\u9fff]/u.test(part)) {
      tokens.push({ text: part, pinyin: "" })
      continue
    }
    const word = words.get(part)
    Array.from(part).forEach((char, index) => tokens.push({
      text: char, pinyin: word?.[index] ?? readings.get(char) ?? "",
    }))
  }
  return Response.json({ tokens })
}
