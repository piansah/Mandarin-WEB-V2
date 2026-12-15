import { EdgeTTS } from "node-edge-tts"

export const runtime = "nodejs"

const allowedVoices = new Set([
  "zh-CN-XiaoxiaoNeural",
  "zh-CN-YunxiNeural",
  "zh-CN-YunyangNeural",
  "zh-CN-XiaoyiNeural",
  "zh-CN-YunjianNeural",
  "zh-CN-XiaoxuanNeural",
])
type WordBoundary = { part: string; start: number; end: number }
type SynthesizedSpeech = { audio: Buffer; boundaries: Array<{ charIndex: number; start: number; end: number }> }
const synthesisCache = new Map<string, SynthesizedSpeech>()
const inFlightSyntheses = new Map<string, Promise<SynthesizedSpeech>>()
const latestRequestByClient = new Map<string, number>()
const STALE_REQUEST = "Speech request was replaced by a newer tap"

async function synthesize(text: string, voice: string, isLatestRequest: () => boolean) {
  let lastError: unknown
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      if (!isLatestRequest()) throw new Error(STALE_REQUEST)

      const tts = new EdgeTTS({ voice, lang: "zh-CN", saveSubtitles: true, timeout: 20_000 })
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
        cursor = foundAt + boundary.part.length
        return [{ charIndex: foundAt, start: boundary.start, end: boundary.end }]
      })
      return { audio, boundaries }
    } catch (error) {
      lastError = error
      if (error instanceof Error && error.message === STALE_REQUEST) throw error
      if (attempt < 2) {
        const isRateLimited = error instanceof Error && /429|too many requests/i.test(error.message)
        const waitMs = isRateLimited ? 2_000 * (attempt + 1) : 500
        await new Promise(resolve => setTimeout(resolve, waitMs))
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Edge TTS synthesis failed")
}

function getOrSynthesize(text: string, voice: string, isLatestRequest: () => boolean) {
  const key = `${voice}\u0000${text}`
  const existing = synthesisCache.get(key)
  if (existing) return Promise.resolve(existing)
  const inFlight = inFlightSyntheses.get(key)
  if (inFlight) return inFlight

  const pending = synthesize(text, voice, isLatestRequest)
  inFlightSyntheses.set(key, pending)
  void pending.then(audio => {
    synthesisCache.set(key, audio)
    inFlightSyntheses.delete(key)
    if (synthesisCache.size > 100) {
      const oldestKey = synthesisCache.keys().next().value
      if (oldestKey) synthesisCache.delete(oldestKey)
    }
  }, () => {
    inFlightSyntheses.delete(key)
  })
  return pending
}

export async function POST(request: Request) {
  let body: { text?: unknown; voice?: unknown; clientId?: unknown; requestId?: unknown }

  try {
    body = await request.json()
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 })
  }

  const text = typeof body.text === "string" ? body.text.trim() : ""
  const voice = typeof body.voice === "string" && allowedVoices.has(body.voice)
    ? body.voice
    : "zh-CN-XiaoxiaoNeural"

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
  const isLatestRequest = () => latestRequestByClient.get(clientId) === requestId

  try {
    const audio = await getOrSynthesize(text, voice, isLatestRequest)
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
    return Response.json({ error: "Speech synthesis failed" }, { status: 502 })
  }
}
