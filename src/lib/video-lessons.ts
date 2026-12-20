export type VideoLesson = {
  id: string
  title: string
  title_zh: string | null
  series_name: string | null
  youtube_url: string
  youtube_video_id: string
  source_name: string | null
  description: string | null
  duration_seconds: number | null
  is_published: boolean
  created_at: string
}

export type VideoSegment = {
  id: string
  video_id: string
  segment_index: number
  start_seconds: number
  end_seconds: number
  hanzi: string
  pinyin: string
  translation_id: string
  created_at: string
}

export type VideoImport = Omit<VideoLesson, "id" | "created_at" | "is_published"> & {
  segments: Omit<VideoSegment, "id" | "video_id" | "created_at">[]
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Format objek JSON tidak valid.")
  return value as Record<string, unknown>
}

function required(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${label} wajib diisi.`)
  return value.trim()
}

function optional(value: unknown, label: string): string | null {
  if (value == null || value === "") return null
  if (typeof value !== "string") throw new Error(`${label} harus berupa teks.`)
  return value.trim() || null
}

export function youtubeId(input: string): string | null {
  try {
    const url = new URL(input)
    if (!["https:", "http:"].includes(url.protocol)) return null
    const host = url.hostname.toLowerCase()
    let id: string | null = null
    if (host === "youtu.be") id = url.pathname.split("/")[1]
    else if (["youtube.com", "www.youtube.com", "m.youtube.com", "www.youtube-nocookie.com"].includes(host)) {
      const parts = url.pathname.split("/")
      id = parts[1] === "watch" ? url.searchParams.get("v") : ["shorts", "embed", "live"].includes(parts[1]) ? parts[2] : null
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null
  } catch { return null }
}

export function validateVideoImport(value: unknown): VideoImport {
  const data = object(value)
  const title = required(data.title, "title")
  const youtube_url = required(data.youtube_url, "youtube_url")
  const id = youtubeId(youtube_url)
  if (!id) throw new Error("URL YouTube tidak valid.")
  if (data.youtube_video_id != null && data.youtube_video_id !== id) throw new Error("youtube_video_id tidak cocok dengan URL.")
  const duration = data.duration_seconds ?? null
  if (duration !== null && (typeof duration !== "number" || !Number.isFinite(duration) || duration <= 0 || duration >= 10000000)) throw new Error("duration_seconds harus positif atau null.")
  if (!Array.isArray(data.segments) || !data.segments.length || data.segments.length > 500) throw new Error("segments harus berisi 1–500 baris.")
  let previous = -1
  const segments = data.segments.map((entry, index) => {
    const s = object(entry)
    const start = s.start_seconds
    const end = s.end_seconds
    if (s.segment_index !== index) throw new Error(`segment_index baris ${index + 1} harus ${index}.`)
    if (typeof start !== "number" || typeof end !== "number" || !Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start || end >= 10000000 || start < previous) throw new Error(`Timestamp baris ${index + 1} tidak valid atau tidak berurutan.`)
    if (duration !== null && end > duration) throw new Error(`Timestamp baris ${index + 1} melebihi durasi video.`)
    previous = start
    return { segment_index: index, start_seconds: start, end_seconds: end, hanzi: required(s.hanzi, `hanzi baris ${index + 1}`), pinyin: required(s.pinyin, `pinyin baris ${index + 1}`), translation_id: required(s.translation_id, `translation_id baris ${index + 1}`) }
  })
  return { title, title_zh: optional(data.title_zh, "title_zh"), series_name: optional(data.series_name, "series_name") || inferVideoSeries(title), youtube_url, youtube_video_id: id, source_name: optional(data.source_name, "source_name"), description: optional(data.description, "description"), duration_seconds: duration, segments }
}

export function parseVideoImport(text: string): VideoImport {
  if (text.length > 1000000) throw new Error("JSON terlalu besar (maksimal 1 MB).")
  const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")
  let data: unknown
  try { data = JSON.parse(cleaned) } catch { throw new Error("JSON tidak valid. Periksa tanda kutip dan koma.") }
  return validateVideoImport(data)
}

export function formatVideoTime(seconds: number) {
  const total = Math.max(0, Math.floor(seconds))
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`
}

/** Infer a display series for older videos that do not have series_name yet. */
export function inferVideoSeries(title: string) {
  const normalized = title.normalize("NFKC").trim().replace(/\s+/g, " ")
  const candidate = (normalized.split(/\s*[–—|:：]\s*|\s+-\s+/u)[0] ?? normalized).trim()
  const comparable = candidate.toLocaleLowerCase().replace(/&/g, " and ").replace(/[^\p{L}\p{N}]+/gu, " ").trim()
  if (/^upin\s+(?:and\s+)?ipin(?:\b|$)/u.test(comparable)) return "Upin & Ipin"
  if (comparable.replace(/\s+/g, "").startsWith("boboiboy")) return "BoBoiBoy"
  return candidate || normalized
}

/** Pair dialogue lines by position, retaining empty lines in each field. */
export function videoDialogueLines(segment: Pick<VideoSegment, "hanzi" | "pinyin" | "translation_id">) {
  const lines = (value: string) => value.replace(/\\r\\n|\\n|\\r/g, "\n").split(/\r\n|\n|\r/).map(line => line.trim())
  const hanzi = lines(segment.hanzi)
  const pinyin = lines(segment.pinyin)
  const translation = lines(segment.translation_id)
  return Array.from({ length: Math.max(hanzi.length, pinyin.length, translation.length) }, (_, index) => ({
    hanzi: hanzi[index] ?? "", pinyin: pinyin[index] ?? "", translation_id: translation[index] ?? "",
  })).filter(line => line.hanzi || line.pinyin || line.translation_id)
}
