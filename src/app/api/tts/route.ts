import { createClient } from "@supabase/supabase-js"
import { after } from "next/server"
import { EdgeTTS } from "node-edge-tts"
import { createClient as createServerSupabase } from "@/lib/supabase/server"
import { MAX_STORED_CHARS, TTS_BUCKET, sanitizeTtsGroup, ttsStorageKey } from "@/lib/tts-key"
import { createListeningAdminClient } from "@/lib/listening-practice-server"

export const runtime = "nodejs"
export const maxDuration = 60

const allowedVoices = new Set([
  "zh-CN-XiaoxiaoNeural",
  "zh-CN-YunxiNeural",
  "zh-CN-YunyangNeural",
  "zh-CN-XiaoyiNeural",
  "zh-CN-YunjianNeural",
  "zh-CN-XiaoxuanNeural",
  "zh-CN-liaoning-XiaobeiNeural",
  "zh-CN-shaanxi-XiaoniNeural",
])
type WordBoundary = { part: string; start: number; end: number }
type SynthesizedSpeech = { audio: Buffer; boundaries: Array<{ charIndex: number; start: number; end: number }> }
const synthesisCache = new Map<string, SynthesizedSpeech>()
const latestRequestByClient = new Map<string, number>()
const STALE_REQUEST = "Speech request was replaced by a newer tap"
const encoder = new TextEncoder()
type EdgeWaiter = { isLatest: () => boolean; signal: AbortSignal; resolve: (release: (() => void) | null) => void; onAbort: () => void }
let edgeSlotBusy = false
const edgeWaiters: EdgeWaiter[] = []

const RATE_LIMIT_WINDOW_MS = 60_000
const RATE_LIMIT_NORMAL_MAX = 90
const RATE_LIMIT_BATCH_MAX = 10
const RATE_LIMIT_LOOKUP_MAX = 30
const RATE_LIMIT_MAX_ENTRIES = 1_000
const rateLimitBuckets = new Map<string, { count: number; resetAt: number }>()

const ALLOWED_GROUP_PATTERNS = [
  /^stories\/[a-z0-9_-]+$/,
  /^listening\/[a-z0-9_-]+\/[a-z0-9_-]+$/,
]
const knownTextCache = new Set<string>()
const knownGroupCache = new Set<string>()

function isAllowedTtsGroup(group?: string): group is string {
  return Boolean(group && ALLOWED_GROUP_PATTERNS.some((pattern) => pattern.test(group)))
}

function checkRateLimit(request: Request, scope: "normal" | "batch" | "lookup"): Response | null {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
  const ip = forwarded || request.headers.get("x-real-ip")?.trim() || "unknown"
  const key = `${scope}:${ip}`
  const now = Date.now()
  const max = scope === "batch" ? RATE_LIMIT_BATCH_MAX : scope === "lookup" ? RATE_LIMIT_LOOKUP_MAX : RATE_LIMIT_NORMAL_MAX

  let bucket = rateLimitBuckets.get(key)
  if (!bucket || now >= bucket.resetAt) {
    bucket = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS }
    if (rateLimitBuckets.size >= RATE_LIMIT_MAX_ENTRIES) {
      const oldestKey = rateLimitBuckets.keys().next().value
      if (oldestKey) rateLimitBuckets.delete(oldestKey)
    }
    rateLimitBuckets.set(key, bucket)
  }

  bucket.count += 1
  if (bucket.count > max) {
    const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))
    return Response.json(
      { error: "Terlalu banyak permintaan audio. Coba lagi sebentar." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    )
  }
  return null
}

// Setelah Edge menolak dengan 429, jangan kirim request baru selama jeda ini.
const RATE_LIMIT_COOLDOWN_MS = 4_000
let edgeBlockedUntil = 0
const isRateLimit = (error: unknown) => error instanceof Error && /429|too many requests/i.test(error.message)
const rateLimitResponse = () => Response.json(
  { error: "Edge TTS rate limited" },
  { status: 429, headers: { "Retry-After": String(Math.max(1, Math.ceil((edgeBlockedUntil - Date.now()) / 1000))) } },
)

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseSecret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
const storageAdmin = supabaseUrl && supabaseSecret
  ? createClient(supabaseUrl, supabaseSecret, { auth: { persistSession: false, autoRefreshToken: false } })
  : null
const savedToStorage = new Set<string>()
// Hanya teks yang ada di tabel ini yang disimpan (mencegah Storage diisi teks sembarang).
const TEXT_TABLES = ["flashcard_cards", "word_compounds", "word_examples", "hanzi_items", "story_sentences"]

const PREVIEW_TEXTS = new Set([
  "我今天要去学校，放学后和朋友一起吃饭。",
  "我周末想去图书馆看书。",
  "医院今天很忙，我要晚一点回家。",
  "你晚上有空吗？我们一起去买东西吧。",
  "今天的天气很好，我们出去散步吧。",
  "我妹妹喜欢画画，也喜欢听音乐。",
  "你先坐一会儿，我马上给你倒杯茶。",
  "这家店的面很好吃，下次我们再来吧。",
  "今天天气很好，我们一起去公园吧。",
])

async function isKnownText(text: string) {
  if (PREVIEW_TEXTS.has(text) || knownTextCache.has(text)) return true
  if (!storageAdmin) return false
  const remember = () => {
    if (knownTextCache.size >= 2_000) {
      const oldest = knownTextCache.values().next().value
      if (oldest) knownTextCache.delete(oldest)
    }
    knownTextCache.add(text)
    return true
  }
  for (const table of TEXT_TABLES) {
    const { data, error } = await storageAdmin.from(table).select("hanzi").eq("hanzi", text).limit(1)
    if (error) console.warn(`TTS text lookup failed (${table}):`, error.message)
    else if (data?.length) return remember()
  }

  // Listening dialogue and narrator prompts live inside question_json rather
  // than a standalone content table. Cache only text stored with a question.
  const listeningAdmin = createListeningAdminClient()
  if (!listeningAdmin) return false

  // Teks pilihan jawaban juga boleh disimpan ke Storage.
  const choiceResult = await listeningAdmin.from("listening_questions")
    .select("set_id")
    .contains("answers_json", { choices: [{ hanzi: text }] })
    .limit(1)
  if (choiceResult.error) console.warn("TTS choice lookup failed:", choiceResult.error.message)
  else if (choiceResult.data?.length) return remember()

  const [dialogueResult, promptResult] = await Promise.all([
    listeningAdmin.from("listening_questions")
      .select("set_id")
      .contains("question_json", { dialogue: [{ hanzi: text }] })
      .limit(20),
    listeningAdmin.from("listening_questions")
      .select("set_id")
      .contains("question_json", { prompt: { hanzi: text } })
      .limit(20),
  ])
  if (dialogueResult.error && promptResult.error) {
    console.warn("TTS listening text lookup failed:", dialogueResult.error.message, promptResult.error.message)
    return false
  }

  const setIds = [...new Set([...(dialogueResult.data ?? []), ...(promptResult.data ?? [])].map(question => question.set_id))]
  if (setIds.length === 0) return false
  const { data: publishedSets, error: setError } = await listeningAdmin
    .from("listening_sets")
    .select("id")
    .in("id", setIds)
    .limit(1)
  if (setError) console.warn("TTS listening set lookup failed:", setError.message)
  return Boolean(publishedSets?.length) ? remember() : false
}

async function isKnownGroup(group?: string): Promise<boolean> {
  if (!group) return true
  if (!isAllowedTtsGroup(group)) return false
  if (knownGroupCache.has(group)) return true

  const parts = group.split("/")
  if (parts[0] === "stories" && parts.length === 2) {
    if (!storageAdmin) return false
    const { data, error } = await storageAdmin.from("stories").select("slug").eq("slug", parts[1]).eq("is_published", true).limit(1)
    if (error || !data?.length) return false
  } else if (parts[0] === "listening" && parts.length === 3) {
    const listeningAdmin = createListeningAdminClient()
    if (!listeningAdmin) return false
    const { data, error } = await listeningAdmin
      .from("listening_questions")
      .select("id")
      .eq("set_id", parts[1])
      .eq("id", parts[2])
      .limit(1)
    if (error || !data?.length) return false
  } else {
    return false
  }

  if (knownGroupCache.size >= 500) {
    const oldest = knownGroupCache.values().next().value
    if (oldest) knownGroupCache.delete(oldest)
  }
  knownGroupCache.add(group)
  return true
}

async function storedFiles(voice: string, text: string, group?: string) {
  if (!storageAdmin) return { audio: false, boundaries: false }
  const base = ttsStorageKey(voice, text, group)
  const folder = base.slice(0, base.lastIndexOf("/"))
  const objectName = base.slice(base.lastIndexOf("/") + 1)
  const { data, error } = await storageAdmin.storage.from(TTS_BUCKET).list(folder, { search: objectName, limit: 10 })
  if (error) {
    console.warn("TTS storage lookup failed:", error.message)
    return { audio: false, boundaries: false }
  }
  return {
    audio: Boolean(data?.some(file => file.name === `${objectName}.mp3`)),
    boundaries: Boolean(data?.some(file => file.name === `${objectName}.json`)),
  }
}

async function isStored(voice: string, text: string, group?: string) {
  return (await storedFiles(voice, text, group)).audio
}

async function readStoredSpeech(voice: string, text: string, group?: string) {
  if (!supabaseUrl || text.length > MAX_STORED_CHARS) return null
  const base = ttsStorageKey(voice, text, group)
  try {
    if (storageAdmin) {
      const bucket = storageAdmin.storage.from(TTS_BUCKET)
      const { data: audio, error } = await bucket.download(`${base}.mp3`)
      if (!error && audio) {
        const { data: boundaries } = await bucket.download(`${base}.json`)
        const words = boundaries ? await boundaries.text().catch(() => "[]") : "[]"
        return { audio, words, voice }
      }
      return null
    }
    const publicRes = await fetch(`${supabaseUrl}/storage/v1/object/public/${TTS_BUCKET}/${base}.mp3`, {
      cache: "no-store",
    })
    if (!publicRes.ok) return null
    const audio = await publicRes.blob()
    const boundaryRes = await fetch(`${supabaseUrl}/storage/v1/object/public/${TTS_BUCKET}/${base}.json`, {
      cache: "no-store",
    }).catch(() => null)
    const words = boundaryRes?.ok ? await boundaryRes.text().catch(() => "[]") : "[]"
    return { audio, words, voice }
  } catch {
    return null
  }
}

async function readAvailableSpeech(voice: string, text: string, allowAlternate: boolean, group?: string) {
  const preferred = await readStoredSpeech(voice, text, group)
  if (preferred || !allowAlternate || !storageAdmin || text.length > MAX_STORED_CHARS) return preferred

  const alternatives = [...allowedVoices].filter(id => id !== voice && !id.includes("liaoning") && !id.includes("shaanxi"))
  try {
    return await Promise.any(alternatives.map(async id => {
      const speech = await readStoredSpeech(id, text, group)
      if (!speech) throw new Error("Recording unavailable")
      return speech
    }))
  } catch {
    return null
  }
}

async function saveToStorage(voice: string, text: string, speech: SynthesizedSpeech, group?: string) {
  if (!storageAdmin || text.length > MAX_STORED_CHARS) return
  const base = ttsStorageKey(voice, text, group)
  if (savedToStorage.has(base)) return
  savedToStorage.add(base)

  try {
    if (await isStored(voice, text, group)) return
    if (!await isKnownGroup(group)) {
      console.warn("TTS storage skipped: group is not allowed/registered", { group, voice })
      savedToStorage.delete(base)
      return
    }
    if (!await isKnownText(text)) {
      console.warn("TTS storage skipped: text is not registered in content tables", { text, voice })
      savedToStorage.delete(base)
      return
    }
    const bucket = storageAdmin.storage.from(TTS_BUCKET)
    // JSON dulu, mp3 terakhir: kalau mp3 ada, boundaries pasti sudah ada.
    const json = await bucket.upload(`${base}.json`, Buffer.from(JSON.stringify(speech.boundaries)), {
      contentType: "application/json",
      cacheControl: "31536000",
      upsert: true,
    })
    if (json.error) throw json.error
    const mp3 = await bucket.upload(`${base}.mp3`, speech.audio, {
      contentType: "audio/mpeg",
      cacheControl: "31536000",
      upsert: false,
    })
    if (mp3.error && !/exists|duplicate/i.test(mp3.error.message)) throw mp3.error
  } catch (error) {
    savedToStorage.delete(base)
    console.warn("TTS storage upload failed:", error)
  }
}

function makeEdgeSlotRelease() {
  let released = false
  return () => {
    if (released) return
    released = true
    while (edgeWaiters.length) {
      const waiter = edgeWaiters.shift()!
      waiter.signal.removeEventListener("abort", waiter.onAbort)
      if (waiter.signal.aborted || !waiter.isLatest()) {
        waiter.resolve(null)
        continue
      }
      waiter.resolve(makeEdgeSlotRelease())
      return
    }
    edgeSlotBusy = false
  }
}

function acquireEdgeSlot(isLatest: () => boolean, signal: AbortSignal): Promise<(() => void) | null> {
  if (signal.aborted || !isLatest()) return Promise.resolve(null)
  if (!edgeSlotBusy) {
    edgeSlotBusy = true
    return Promise.resolve(makeEdgeSlotRelease())
  }

  return new Promise(resolve => {
    const waiter: EdgeWaiter = {
      isLatest,
      signal,
      resolve,
      onAbort: () => {
        const index = edgeWaiters.indexOf(waiter)
        if (index >= 0) edgeWaiters.splice(index, 1)
        resolve(null)
      },
    }
    edgeWaiters.push(waiter)
    signal.addEventListener("abort", waiter.onAbort, { once: true })
    if (signal.aborted) waiter.onAbort()
  })
}

async function nextUnlessAborted<T>(iterator: AsyncGenerator<T>, signal: AbortSignal) {
  if (signal.aborted) {
    void iterator.return(undefined).catch(() => undefined)
    return null
  }

  let onAbort: (() => void) | undefined
  const aborted = new Promise<null>(resolve => {
    onAbort = () => {
      void iterator.return(undefined).catch(() => undefined)
      resolve(null)
    }
    signal.addEventListener("abort", onAbort, { once: true })
  })
  try {
    return await Promise.race([iterator.next(), aborted])
  } finally {
    if (onAbort) signal.removeEventListener("abort", onAbort)
  }
}

function waitForRetry(ms: number, signal: AbortSignal) {
  if (signal.aborted) return Promise.resolve(false)
  return new Promise<boolean>(resolve => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve(true)
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      resolve(false)
    }
    signal.addEventListener("abort", onAbort, { once: true })
  })
}

function encodeProgressiveFrame(type: 0 | 1 | 2, payload = new Uint8Array()): Uint8Array {
  const frame = new Uint8Array(5 + payload.length)
  frame[0] = type
  new DataView(frame.buffer).setUint32(1, payload.length)
  frame.set(payload, 5)
  return frame
}

function progressiveResponse(stream: ReadableStream<Uint8Array>) {
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-edge-tts-stream",
      "Cache-Control": "no-store",
      "X-TTS-Progressive": "1",
    },
  })
}

async function synthesize(text: string, voice: string, isLatestRequest: () => boolean, signal: AbortSignal) {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    const releaseEdgeSlot = await acquireEdgeSlot(isLatestRequest, signal)
    if (!releaseEdgeSlot) throw new Error(STALE_REQUEST)
    try {
      if (!isLatestRequest()) throw new Error(STALE_REQUEST)

      const tts = new EdgeTTS({ voice, lang: "zh-CN", saveSubtitles: true, timeout: 60_000 })
      const chunks: Buffer[] = []
      const wordBoundaries: WordBoundary[] = []
      for await (const chunk of tts.streamAudio(text)) {
        if (Buffer.isBuffer(chunk)) chunks.push(chunk)
        else wordBoundaries.push(chunk)
      }
      const audio = Buffer.concat(chunks)
      if (!audio.length) throw new Error("Edge TTS returned empty audio")
      let cursor = 0
      const boundaries = wordBoundaries.flatMap(boundary => {
        const foundAt = text.indexOf(boundary.part, cursor)
        if (foundAt < 0) return []
        const codePointIndex = Array.from(text.slice(0, foundAt)).length
        cursor = foundAt + boundary.part.length
        return [{ charIndex: codePointIndex, start: boundary.start, end: boundary.end }]
      })
      return { audio, boundaries }
    } catch (error) {
      lastError = error
      if (error instanceof Error && error.message === STALE_REQUEST) throw error
      if (!isLatestRequest()) throw new Error(STALE_REQUEST)
      if (isRateLimit(error) && attempt === 2) {
        edgeBlockedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS
        throw error
      }
    } finally {
      releaseEdgeSlot()
    }
    if (attempt < 2) {
      const delay = isRateLimit(lastError) ? 350 * (attempt + 1) : 500
      if (!await waitForRetry(delay, signal)) throw new Error(STALE_REQUEST)
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Edge TTS synthesis failed")
}

function getOrSynthesize(text: string, voice: string, isLatestRequest: () => boolean, signal: AbortSignal) {
  const key = `${voice}\u0000${text}`
  const existing = synthesisCache.get(key)
  if (existing) return Promise.resolve(existing)
  return synthesize(text, voice, isLatestRequest, signal).then(audio => {
    synthesisCache.set(key, audio)
    if (synthesisCache.size > 100) {
      const oldestKey = synthesisCache.keys().next().value
      if (oldestKey) synthesisCache.delete(oldestKey)
    }
    return audio
  })
}

async function synthesizeAndStore(text: string, voice: string, signal: AbortSignal) {
  if (signal.aborted) return "cancelled"
  if (await isStored(voice, text)) return "stored"
  if (signal.aborted) return "cancelled"
  if (!await isKnownText(text)) return "unknown"

  const key = `${voice}\u0000${text}`
  if (Date.now() < edgeBlockedUntil && !synthesisCache.has(key)) return "rate_limited"
  const speech = synthesisCache.get(key) ?? await synthesize(text, voice, () => !signal.aborted, signal)
  if (signal.aborted) return "cancelled"
  synthesisCache.set(key, speech)
  await saveToStorage(voice, text, speech)
  return "stored"
}

export async function POST(request: Request) {
  let body: { text?: unknown; voice?: unknown; group?: unknown; clientId?: unknown; requestId?: unknown; progressive?: unknown; batch?: unknown; texts?: unknown; allowAlternateVoice?: unknown; lookup?: unknown; lookupGroup?: unknown; entries?: unknown }

  try {
    body = await request.json()
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  if (body.lookup === true) {
    const lookupLimited = checkRateLimit(request, "lookup")
    if (lookupLimited) return lookupLimited
    if (!Array.isArray(body.entries) || body.entries.length > 15) {
      return Response.json({ error: "Expected up to 15 entries" }, { status: 400 })
    }
    const entries = body.entries as Array<{ text?: unknown; voice?: unknown }>
    const results: Array<{ text: string; preferred: string; voice: string | null; boundaries: boolean }> = []
    let next = 0
    async function worker() {
      while (next < entries.length && !request.signal.aborted) {
        const entry = entries[next++]
        if (!entry || typeof entry.text !== "string" || typeof entry.voice !== "string" || !allowedVoices.has(entry.voice)) continue
        const text = entry.text.trim()
        if (!text || text.length > MAX_STORED_CHARS) continue
        const preferred = entry.voice
        const preferredFiles = await storedFiles(preferred, text)
        const alternatives = body.allowAlternateVoice === true && !preferredFiles.audio
          ? [...allowedVoices].filter(id => id !== preferred && !id.includes("liaoning") && !id.includes("shaanxi"))
          : []
        const otherFiles = await Promise.all(alternatives.map(async voice => ({ voice, ...await storedFiles(voice, text) })))
        const match = preferredFiles.audio ? { voice: preferred, ...preferredFiles } : otherFiles.find(file => file.audio)
        const found = match?.voice ?? null
        const boundaries = match?.boundaries ?? false
        results.push({ text, preferred, voice: found, boundaries })
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, entries.length) }, worker))
    return Response.json({ results })
  }

  if (body.lookupGroup === true) {
    const lookupLimited = checkRateLimit(request, "lookup")
    if (lookupLimited) return lookupLimited
    const voice = typeof body.voice === "string" && allowedVoices.has(body.voice) ? body.voice : ""
    const safeGroup = typeof body.group === "string" ? sanitizeTtsGroup(body.group) : ""
    if (!voice || !isAllowedTtsGroup(safeGroup) || !storageAdmin) {
      return Response.json({ exists: false, hashes: [] })
    }
    const { data, error } = await storageAdmin.storage
      .from(TTS_BUCKET)
      .list(`${voice}/${safeGroup}`, { limit: 1000 })
    if (error || !data) {
      return Response.json({ exists: false, hashes: [] })
    }
    const hashes = data
      .filter(file => file.name.endsWith(".mp3"))
      .map(file => file.name.slice(0, -4))
    return Response.json({ exists: hashes.length > 0, hashes })
  }

  if (body.batch === true) {
    const batchLimited = checkRateLimit(request, "batch")
    if (batchLimited) return batchLimited
    const serverSupa = await createServerSupabase()
    const { data: { user } } = await serverSupa.auth.getUser()
    if (!user) return Response.json({ error: "Silakan masuk untuk menjalankan batch TTS." }, { status: 401 })
    if (!Array.isArray(body.texts) || body.texts.length > 30 || !body.texts.every(text => typeof text === "string")) {
      return Response.json({ error: "texts must contain at most 30 strings" }, { status: 400 })
    }
    if (!storageAdmin) return Response.json({ error: "TTS Storage is not configured on the server" }, { status: 503 })
    const texts = [...new Set((body.texts as string[]).map(text => text.trim()).filter(text => text && text.length <= MAX_STORED_CHARS))]
    const voice = typeof body.voice === "string" && allowedVoices.has(body.voice) ? body.voice : "zh-CN-XiaoxiaoNeural"
    const results: Array<{ text: string; status: string }> = []
    for (const text of texts) {
      if (request.signal.aborted) break
      try {
        results.push({ text, status: await synthesizeAndStore(text, voice, request.signal) })
      } catch (error) {
        const limited = isRateLimit(error)
        console.warn("TTS batch item failed:", { text, error })
        results.push({ text, status: limited ? "rate_limited" : "failed" })
        if (limited) break
      }
    }
    return Response.json({ results })
  }

  const normalLimited = checkRateLimit(request, "normal")
  if (normalLimited) return normalLimited

  const text = typeof body.text === "string" ? body.text.trim() : ""
  const voice = typeof body.voice === "string" && allowedVoices.has(body.voice)
    ? body.voice
    : "zh-CN-XiaoxiaoNeural"
  const rawGroup = typeof body.group === "string" ? sanitizeTtsGroup(body.group) : undefined
  const group = isAllowedTtsGroup(rawGroup) ? rawGroup : undefined

  if (!text || text.length > 2000) {
    return Response.json({ error: "Text must be between 1 and 2000 characters" }, { status: 400 })
  }

  const clientId = typeof body.clientId === "string" ? body.clientId : "legacy-client"
  const requestId = typeof body.requestId === "number" && Number.isSafeInteger(body.requestId)
    ? body.requestId
    : Date.now()
  const latestRequestId = latestRequestByClient.get(clientId)
  if (latestRequestId === undefined || requestId > latestRequestId) {
    latestRequestByClient.set(clientId, requestId)
  }
  if (latestRequestByClient.size > 500) {
    const oldestClientId = latestRequestByClient.keys().next().value
    if (oldestClientId) latestRequestByClient.delete(oldestClientId)
  }
  const isLatestRequest = () => !request.signal.aborted && latestRequestByClient.get(clientId) === requestId

  // Serve an existing recording before starting Edge synthesis, including when
  // the bucket is private or the browser could not access its public URL.
  const stored = await readAvailableSpeech(voice, text, body.allowAlternateVoice === true, group)
  if (!isLatestRequest()) return new Response(null, { status: 204 })
  if (stored) {
    return new Response(stored.audio, {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
        "X-TTS-Source": "storage",
        "X-TTS-Voice": stored.voice,
        "X-TTS-Boundaries": Buffer.from(stored.words, "utf8").toString("base64url"),
      },
    })
  }

  if (Date.now() < edgeBlockedUntil && !synthesisCache.has(`${voice}\u0000${text}`)) return rateLimitResponse()

  // Prevent unauthenticated callers from using Edge TTS as a free arbitrary-text
  // synthesizer. Storage hits above still serve instantly for guests.
  if (!synthesisCache.has(`${voice}\u0000${text}`)) {
    const serverSupa = await createServerSupabase()
    const { data: { user } } = await serverSupa.auth.getUser()
    if (!user) {
      if (text.length > MAX_STORED_CHARS || !await isKnownText(text)) {
        return Response.json({ error: "Silakan masuk untuk memutar teks bebas." }, { status: 401 })
      }
    }
  }

  if (body.progressive === true) {
    const key = `${voice}\u0000${text}`
    const cached = synthesisCache.get(key)
    if (cached) {
      after(() => saveToStorage(voice, text, cached, group))
      const stream = new ReadableStream<Uint8Array>({
        start(controller) {
          for (const boundary of cached.boundaries) {
            controller.enqueue(encodeProgressiveFrame(1, encoder.encode(JSON.stringify(boundary))))
          }
          const chunkSize = 16 * 1024
          for (let offset = 0; offset < cached.audio.length; offset += chunkSize) {
            controller.enqueue(encodeProgressiveFrame(0, new Uint8Array(cached.audio.subarray(offset, offset + chunkSize))))
          }
          controller.enqueue(encodeProgressiveFrame(2))
          controller.close()
        },
      })
      return progressiveResponse(stream)
    }

    // Start the response as soon as Edge sends its first audio frame. The
    // browser can begin playback while later frames are still being generated.
    let iterator: AsyncGenerator<Buffer | WordBoundary> | null = null
    let firstChunk: Buffer | null = null
    let wordBoundaries: WordBoundary[] = []
    let lastError: unknown
    let releaseEdgeSlot: (() => void) | null = null
    for (let attempt = 0; attempt < 3 && !firstChunk; attempt++) {
      try {
        if (!isLatestRequest()) return new Response(null, { status: 204 })
        releaseEdgeSlot = await acquireEdgeSlot(isLatestRequest, request.signal)
        if (!releaseEdgeSlot) return new Response(null, { status: 204 })
        wordBoundaries = []
        iterator = new EdgeTTS({ voice, lang: "zh-CN", saveSubtitles: true, timeout: 60_000 }).streamAudio(text)
        while (true) {
          const first = await nextUnlessAborted(iterator, request.signal)
          if (!first) {
            releaseEdgeSlot()
            releaseEdgeSlot = null
            return new Response(null, { status: 204 })
          }
          if (first.done) throw new Error("Edge TTS returned no audio")
          if (Buffer.isBuffer(first.value)) {
            if (first.value.length === 0) continue
            firstChunk = first.value
            break
          }
          wordBoundaries.push(first.value)
        }
      } catch (error) {
        lastError = error
        await iterator?.return(undefined).catch(() => undefined)
        iterator = null
        releaseEdgeSlot?.()
        releaseEdgeSlot = null
        if (error instanceof Error && error.message === STALE_REQUEST) {
          return new Response(null, { status: 204 })
        }
        if (!isLatestRequest()) return new Response(null, { status: 204 })
        if (isRateLimit(error) && attempt === 2) {
          edgeBlockedUntil = Date.now() + RATE_LIMIT_COOLDOWN_MS
          console.warn("Edge TTS rate limited:", error)
          return rateLimitResponse()
        }
        if (attempt < 2) {
          const delay = isRateLimit(error) ? 350 * (attempt + 1) : 500
          if (!await waitForRetry(delay, request.signal)) {
            return new Response(null, { status: 204 })
          }
        }
      }
    }
    if (!iterator || !firstChunk) {
      releaseEdgeSlot?.()
      console.warn("Edge TTS progressive synthesis failed:", lastError)
      return Response.json({ error: "Speech synthesis failed" }, { status: 502 })
    }

    const streamIterator = iterator
    const initialChunk = firstChunk
    const releaseProgressiveSlot = releaseEdgeSlot
    releaseEdgeSlot = null
    const audioChunks: Buffer[] = [initialChunk]
    let streamCancelled = false
    const abortStream = () => {
      streamCancelled = true
      void streamIterator.return(undefined).catch(() => undefined)
    }
    request.signal.addEventListener("abort", abortStream, { once: true })
    // after() didaftarkan di sini (masih dalam scope request); hasilnya diisi saat stream selesai.
    let settleSpeech!: (speech: SynthesizedSpeech | null) => void
    const completedSpeech = new Promise<SynthesizedSpeech | null>(resolve => { settleSpeech = resolve })
    after(async () => {
      const speech = await completedSpeech
      if (speech) await saveToStorage(voice, text, speech, group)
    })
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        void (async () => {
          try {
            const boundaries: SynthesizedSpeech["boundaries"] = []
            const emitBoundary = (boundary: WordBoundary) => {
              const match = new RegExp(boundary.part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gu")
              const matches = [...text.matchAll(match)]
              const nextMatch = matches.find(item => item.index !== undefined && Array.from(text.slice(0, item.index)).length >= (boundaries.at(-1)?.charIndex ?? -1) + Array.from(boundary.part).length)
              const charIndex = nextMatch?.index
              if (charIndex === undefined) return
              const aligned = { charIndex: Array.from(text.slice(0, charIndex)).length, start: boundary.start, end: boundary.end }
              boundaries.push(aligned)
              controller.enqueue(encodeProgressiveFrame(1, encoder.encode(JSON.stringify(aligned))))
            }
            wordBoundaries.forEach(emitBoundary)
            controller.enqueue(encodeProgressiveFrame(0, new Uint8Array(initialChunk)))
            while (isLatestRequest()) {
              const next = await nextUnlessAborted(streamIterator, request.signal)
              if (!next) break
              if (next.done) break
              if (Buffer.isBuffer(next.value)) {
                audioChunks.push(next.value)
                controller.enqueue(encodeProgressiveFrame(0, new Uint8Array(next.value)))
              } else {
                wordBoundaries.push(next.value)
                emitBoundary(next.value)
              }
            }
            if (!isLatestRequest()) {
              if (!streamCancelled) controller.error(new Error(STALE_REQUEST))
              return
            }
            const audio = Buffer.concat(audioChunks)
            synthesisCache.set(key, { audio, boundaries })
            settleSpeech({ audio, boundaries })
            if (synthesisCache.size > 100) {
              const oldestKey = synthesisCache.keys().next().value
              if (oldestKey) synthesisCache.delete(oldestKey)
            }
            controller.enqueue(encodeProgressiveFrame(2))
            controller.close()
            request.signal.removeEventListener("abort", abortStream)
          } catch (error) {
            request.signal.removeEventListener("abort", abortStream)
            if (streamCancelled) return
            console.warn("Edge TTS progressive stream failed:", error)
            controller.error(error)
          } finally {
            settleSpeech(null) // diabaikan kalau sudah terisi
            releaseProgressiveSlot?.()
          }
        })()
      },
      async cancel() {
        settleSpeech(null)
        streamCancelled = true
        request.signal.removeEventListener("abort", abortStream)
        await streamIterator.return(undefined).catch(() => undefined)
        releaseProgressiveSlot?.()
      },
    })
    return progressiveResponse(stream)
  }

  try {
    const audio = await getOrSynthesize(text, voice, isLatestRequest, request.signal)
    after(() => saveToStorage(voice, text, audio, group))
    if (!isLatestRequest()) return new Response(null, { status: 204 })
    const encodedBoundaries = Buffer.from(JSON.stringify(audio.boundaries), "utf8").toString("base64url")
    return new Response(new Uint8Array(audio.audio), {
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
        "X-TTS-Boundaries": encodedBoundaries,
      },
    })
  } catch (error) {
    if (error instanceof Error && error.message === STALE_REQUEST) {
      return new Response(null, { status: 204 })
    }
    console.warn("Edge TTS synthesis failed:", error)
    if (isRateLimit(error)) return rateLimitResponse()
    return Response.json({ error: "Speech synthesis failed" }, { status: 502 })
  }
}