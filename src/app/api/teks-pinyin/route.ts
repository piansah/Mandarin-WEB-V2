import { createClient } from "@/lib/supabase/server"

function syllables(value: string) {
  return value.toLowerCase().match(/[bpmfdtnlgkhjqxzcsryw]{0,2}[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜaeiouü]+(?:ng?|r)?/gu) ?? []
}

export async function GET() {
  const supabase = await createClient()
  const supa = supabase as unknown as {
    from: (t: string) => {
      select: (c: string, o?: { count?: "exact"; head?: boolean }) => {
        eq: (k: string, v: unknown) => {
          neq: (k2: string, v2: unknown) => {
            order: (c2: string) => {
              range: (from: number, to: number) => {
                maybeSingle: () => Promise<{ data: { hanzi: string; story_id: string; order_index: number } | null; error: { message: string } | null }>
              }
            }
          } & Promise<{ count: number | null; error: { message: string } | null }>
        }
        neq: (k: string, v: unknown) => Promise<{ count: number | null; error: { message: string } | null }>
      }
    }
  }

  const { count, error } = await supa
    .from("story_sentences")
    .select("id, stories!inner(is_published)", { count: "exact", head: true })
    .eq("stories.is_published", true)
    .neq("hanzi", "")
  if (error) return Response.json({ error: "Contoh tidak dapat dimuat." }, { status: 503 })
  if (!count) return Response.json({ error: "Belum ada contoh." }, { status: 404 })

  const offset = Math.floor(Math.random() * count)
  const { data, error: itemError } = await supa
    .from("story_sentences")
    .select("hanzi, story_id, order_index, stories!inner(is_published)")
    .eq("stories.is_published", true)
    .neq("hanzi", "")
    .order("id")
    .range(offset, offset)
    .maybeSingle()

  if (itemError || !data?.hanzi) return Response.json({ error: "Contoh tidak dapat dimuat." }, { status: 503 })

  // Ambil hingga 3 kalimat berurutan dari cerita yang sama agar contoh terasa utuh.
  const { data: siblings } = await (supabase as unknown as {
    from: (t: string) => {
      select: (c: string) => {
        eq: (k: string, v: string) => {
          gte: (k2: string, v2: number) => {
            order: (c2: string) => {
              limit: (n: number) => Promise<{ data: Array<{ hanzi: string }> | null }>
            }
          }
        }
      }
    }
  })
    .from("story_sentences")
    .select("hanzi")
    .eq("story_id", data.story_id)
    .gte("order_index", data.order_index)
    .order("order_index")
    .limit(3)

  const combined = (siblings?.length ? siblings.map((s) => s.hanzi.trim()).filter(Boolean).join(" ") : data.hanzi.trim())
    .slice(0, 2000)
  return Response.json({ text: combined })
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
