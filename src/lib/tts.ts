import { MAX_STORED_CHARS, TTS_BUCKET, ttsStorageKey, ttsTextHash } from "./tts-key"
import {
  getTapCount,
  hideSpeedBadge,
  markTapSpeedPlayed,
  resetTapSpeedState,
  selectTapSpeed,
  showSpeedBadge,
} from "./tts-badge"
import {
  type TtsPlaybackEvents,
  type TtsWordBoundary,
  applyAudioPlaybackRate,
  configureAudioPlaybackRate,
  decodeBoundariesHeader,
  playProgressiveEdgeAudio,
  supportsProgressiveMpeg,
} from "./tts-stream"
import {
  type TtsVoice,
  edgeNeuralVoices,
  findBestMandarinVoice,
  getAvailableVoices,
  getEdgeVoiceForSession,
  getListVoiceId,
  getNextVoice,
  getRotateVoices,
  getSelectedVoice,
  isSpeechSynthesisSupported,
  setRotateVoices,
  setSelectedVoice,
} from "./tts-voices"

export type { TtsVoice }
export {
  getAvailableVoices,
  getEdgeVoiceForSession,
  getListVoiceId,
  getRotateVoices,
  getSelectedVoice,
  setRotateVoices,
  setSelectedVoice,
}

const STORAGE_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL
  ? `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${TTS_BUCKET}`
  : null
/** File yang belum ada di Storage, supaya tidak dicoba berulang. */
const knownMissing = new Set<string>()
const storedAudioWarmups = new Map<string, number>()
const storedAudioUrls = new Map<string, string>()
const storedBoundaryUrls = new Set<string>()
const preloadedAudio = new Map<string, HTMLAudioElement>()
const pendingStoredLookups = new Map<string, { text: string; voice: string }>()
let lookupTimer: ReturnType<typeof setTimeout> | null = null

let pendingTapSpeakId = 0
let activePrefetchController: AbortController | null = null
let currentAudio: HTMLAudioElement | null = null
let currentAudioUrl: string | null = null
let currentAudioFinish: (() => void) | null = null
let currentTtsController: AbortController | null = null
const ttsClientId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
let ttsRequestId = 0
let pendingParagraph: { text: string; promise: Promise<void> } | null = null
let browserSpeechFinish: (() => void) | null = null

function createPlaybackEvents(onStarted?: () => void): TtsPlaybackEvents {
  let started = false
  return {
    started: () => {
      if (started) return
      started = true
      onStarted?.()
    },
  }
}

function stopActiveEdgePlayback() {
  // Hentikan juga suara cadangan dari perangkat.
  if (isSpeechSynthesisSupported()) window.speechSynthesis.cancel()
  currentTtsController?.abort()
  currentTtsController = null

  const audio = currentAudio
  const audioUrl = currentAudioUrl
  const finish = currentAudioFinish
  currentAudio = null
  currentAudioUrl = null
  currentAudioFinish = null

  if (audio) {
    audio.onended = null
    audio.onerror = null
    audio.pause()
    if (audioUrl) {
      audio.removeAttribute("src")
      audio.load()
    }
  }
  if (audioUrl) URL.revokeObjectURL(audioUrl)
  finish?.()
}

function storedUrl(text: string, voiceId: string, extension: "mp3" | "json", group?: string) {
  if (!STORAGE_BASE || text.length > MAX_STORED_CHARS) return null
  return `${STORAGE_BASE}/${ttsStorageKey(voiceId, text, group)}.${extension}`
}

function storedCacheKey(voiceId: string, text: string, group?: string) {
  return group ? `${voiceId}\u0000${group}\u0000${text}` : `${voiceId}\u0000${text}`
}

async function flushStoredLookups() {
  lookupTimer = null
  const entries = [...pendingStoredLookups.entries()]
  pendingStoredLookups.clear()
  const allowAlternateVoice = getRotateVoices()
  for (let offset = 0; offset < entries.length; offset += 15) {
    const batch = entries.slice(offset, offset + 15)
    try {
      const response = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lookup: true, entries: batch.map(([, entry]) => entry), allowAlternateVoice }),
      })
      if (!response.ok) throw new Error(`TTS lookup: ${response.status}`)
      const data = await response.json() as { results: Array<{ text: string; preferred: string; voice: string | null; boundaries: boolean }> }
      for (const result of data.results) {
        if (!result.voice) continue
        const url = storedUrl(result.text, result.voice, "mp3")
        if (!url) continue
        const key = `${result.preferred}\u0000${result.text}`
        knownMissing.delete(url)
        storedAudioUrls.set(key, url)
        if (result.boundaries) storedBoundaryUrls.add(url.replace(/\.mp3$/, ".json"))
        if (!preloadedAudio.has(url)) {
          const audio = new Audio()
          audio.preload = "auto"
          audio.src = url
          preloadedAudio.set(url, audio)
          if (preloadedAudio.size > 40) {
            const oldest = preloadedAudio.keys().next().value
            if (oldest) preloadedAudio.delete(oldest)
          }
        }
      }
    } catch (error) {
      for (const [key] of batch) storedAudioWarmups.delete(key)
      console.warn("[TTS] Storage lookup failed", error)
    }
  }
  if (storedAudioWarmups.size > 500) {
    const oldest = storedAudioWarmups.keys().next().value
    if (oldest) { storedAudioWarmups.delete(oldest); storedAudioUrls.delete(oldest) }
  }
}

/** Look up existing recordings in batches before requesting their audio. */
export function prefetchStoredTts(text: string) {
  const normalized = text.trim()
  if (typeof window === "undefined" || !STORAGE_BASE || !normalized || normalized.length > MAX_STORED_CHARS) return
  const voice = getNextVoice(normalized).id
  const key = `${voice}\u0000${normalized}`
  const lastLookup = storedAudioWarmups.get(key)
  if (lastLookup && Date.now() - lastLookup < 60_000) return
  storedAudioWarmups.set(key, Date.now())
  pendingStoredLookups.set(key, { text: normalized, voice })
  if (!lookupTimer) lookupTimer = setTimeout(() => { void flushStoredLookups() }, 40)
}

/**
 * Putar file dari Supabase Storage.
 * true  = sudah diputar (selesai atau dihentikan).
 * false = file belum ada / gagal diputar, lanjut ke /api/tts.
 */
function playStoredAudio(
  text: string,
  voiceId: string,
  rate: number,
  onBoundary?: (charIndex: number, startMs?: number, endMs?: number) => void,
  trace?: TtsPlaybackEvents,
  group?: string,
): Promise<boolean> {
  const cacheKey = storedCacheKey(voiceId, text, group)
  const url = storedAudioUrls.get(cacheKey) ?? storedUrl(text, voiceId, "mp3", group)
  if (!url || knownMissing.has(url)) return Promise.resolve(false)

  stopActiveEdgePlayback()
  const existingAudio = preloadedAudio.get(url)
  const audio = existingAudio ?? new Audio(url)
  if (existingAudio) {
    audio.currentTime = 0
  } else {
    audio.preload = "auto"
    if (preloadedAudio.size >= 50) {
      const oldestKey = preloadedAudio.keys().next().value
      if (oldestKey) preloadedAudio.delete(oldestKey)
    }
    preloadedAudio.set(url, audio)
  }
  configureAudioPlaybackRate(audio, rate)
  currentAudio = audio
  currentAudioUrl = null

  // Diambil paralel, audio.play() tidak menunggunya.
  let boundaries: TtsWordBoundary[] = []
  const candidateBoundaryUrl = url.replace(/\.mp3$/, ".json")
  const boundaryUrl = onBoundary && storedBoundaryUrls.has(candidateBoundaryUrl) ? candidateBoundaryUrl : null
  if (boundaryUrl) {
    fetch(boundaryUrl)
      .then(response => (response.ok ? response.json() : []))
      .then((data: TtsWordBoundary[]) => { boundaries = data })
      .catch(() => undefined)
  }

  return new Promise<boolean>(resolve => {
    let started = false
    let settled = false
    let frame = 0
    let index = 0
    const sync = () => {
      cancelAnimationFrame(frame)
      const elapsedMs = audio.currentTime * 1000
      while (boundaries[index] && boundaries[index].start <= elapsedMs + 20) {
        onBoundary?.(Array.from(text.slice(0, boundaries[index].charIndex)).length, boundaries[index].start, boundaries[index].end)
        index += 1
      }
      if (!settled && !audio.paused && !audio.ended) frame = requestAnimationFrame(sync)
    }
    const done = (played: boolean) => {
      if (settled) return
      settled = true
      cancelAnimationFrame(frame)
      audio.onplaying = null
      audio.ontimeupdate = null
      audio.onended = null
      audio.onerror = null
      if (currentAudio === audio) {
        currentAudio = null
        currentAudioFinish = null
      }
      resolve(played)
    }
    const fail = () => {
      if (!started && audio.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) knownMissing.add(url)
      done(false)
    }
    currentAudioFinish = () => done(true)
    audio.onplaying = () => {
      started = true
      storedAudioUrls.set(cacheKey, url)
      trace?.started()
      sync()
    }
    audio.ontimeupdate = sync
    audio.onended = () => done(true)
    audio.onerror = fail
    // Call play() immediately so the browser keeps buffering without restarting
    // the request via load() or waiting for a delayed canplay event.
    if (audio.readyState >= 1) audio.currentTime = 0
    audio.play().catch(error => {
      if (error.name === "NotSupportedError") knownMissing.add(url)
      done(false)
    })
  })
}

/** Check a bucket group folder once, mapping present files to Storage and missing ones straight to Edge TTS. */
export async function hydrateGroupStoredTts(
  voiceId: string,
  group: string,
  texts: string[],
): Promise<void> {
  if (typeof window === "undefined" || texts.length === 0) return
  try {
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ lookupGroup: true, voice: voiceId, group }),
    })
    if (!response.ok) return
    const data = await response.json() as { exists?: boolean; hashes?: string[] }
    const existing = new Set(data.hashes ?? [])
    for (const text of texts) {
      const normalized = text.trim()
      if (!normalized || normalized.length > MAX_STORED_CHARS) continue
      const url = storedUrl(normalized, voiceId, "mp3", group)
      if (!url) continue
      if (data.exists && existing.has(ttsTextHash(normalized))) {
        knownMissing.delete(url)
        storedAudioUrls.set(storedCacheKey(voiceId, normalized, group), url)
      } else {
        knownMissing.add(url)
      }
    }
  } catch {
    // Fallback cleanly to normal lookup if group listing fails.
  }
}

/** Preload a stored bucket MP3 into browser cache so sequential playback has minimal gap. */
export function preloadStoredTts(text: string, voiceId: string, group?: string): void {
  if (typeof window === "undefined") return
  const normalized = text.trim()
  if (!normalized) return
  const url = storedUrl(normalized, voiceId, "mp3", group)
  if (!url || knownMissing.has(url) || preloadedAudio.has(url)) return

  const audio = new Audio()
  audio.preload = "auto"
  audio.onerror = () => {
    knownMissing.add(url)
    preloadedAudio.delete(url)
  }
  audio.src = url
  audio.load()
  preloadedAudio.set(url, audio)
  if (preloadedAudio.size > 50) {
    const oldestKey = preloadedAudio.keys().next().value
    if (oldestKey) preloadedAudio.delete(oldestKey)
  }
}

/** Warm the server audio cache for a card that is likely to be opened next. */
export function prefetchTts(text: string) {
  void text
}

/** Ask the server to fill Storage for a small set of visible content. */
export function prefetchTtsBatch(texts: string[]) {
  if (typeof window === "undefined" || !texts.length) return
  const uniqueTexts = [...new Set(texts.map(t => t.trim()).filter(t => t && t.length <= MAX_STORED_CHARS))]
  if (uniqueTexts.length === 0) return

  activePrefetchController?.abort()
  activePrefetchController = new AbortController()

  fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ batch: true, texts: uniqueTexts }),
    signal: activePrefetchController.signal,
  }).catch(() => undefined)
}

export function cancelTtsPrefetch() {
  activePrefetchController?.abort()
  activePrefetchController = null
}

function waitAbortable(ms: number, signal: AbortSignal): Promise<boolean> {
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

async function fetchEdgeTtsWithRetry(
  payload: Record<string, unknown>,
  signal: AbortSignal,
): Promise<Response | null> {
  const maxRateLimitRetries = 3
  let waited = false
  for (let retry = 0; retry <= maxRateLimitRetries; retry += 1) {
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal,
    })
    if (signal.aborted) return null
    if (response.status !== 429 || retry === maxRateLimitRetries) {
      if (waited) hideSpeedBadge()
      return response
    }

    const retryAfterSec = Number(response.headers.get("Retry-After") ?? "4")
    const waitMs = Math.min(Math.max((Number.isFinite(retryAfterSec) ? retryAfterSec : 4) * 1000, 2000), 10_000)
    waited = true
    showSpeedBadge("Menunggu antrean suara...", true)
    if (!await waitAbortable(waitMs, signal)) return null
  }
  return null
}

async function handleRateLimitFallback(text: string, rate: number): Promise<boolean> {
  const deviceVoice = findBestMandarinVoice()
  if (deviceVoice) {
    showSpeedBadge("Server suara sibuk · pakai suara perangkat")
    await speakWithBrowserTTS(text, rate, deviceVoice)
    return true
  }
  showSpeedBadge("Server suara sibuk · coba lagi sebentar", true)
  return false
}

const activeAudioHooks = {
  register(audio: HTMLAudioElement, audioUrl: string, finish: () => void) {
    currentAudio = audio
    currentAudioUrl = audioUrl
    currentAudioFinish = finish
  },
  clear(audio: HTMLAudioElement, audioUrl: string) {
    if (currentAudio === audio) {
      currentAudio = null
      currentAudioUrl = null
      currentAudioFinish = null
      URL.revokeObjectURL(audioUrl)
    }
  },
}

async function speakWithEdgeTTS(
  text: string,
  voiceId: string,
  rate = 1,
  onBoundary?: (charIndex: number, startMs?: number, endMs?: number) => void,
  trace?: TtsPlaybackEvents,
  allowAlternateVoice = getRotateVoices(),
  group?: string,
  onFailure?: () => void,
): Promise<void> {
  stopActiveEdgePlayback()
  const controller = new AbortController()
  const requestId = ++ttsRequestId
  currentTtsController = controller
  // Use full MP3 blobs for short words/phrases; MSE progressive start can clip the first syllable.
  const progressive = supportsProgressiveMpeg() && text.trim().length > 12

  try {
    let response = await fetchEdgeTtsWithRetry(
      { text, voice: voiceId, clientId: ttsClientId, requestId, progressive, allowAlternateVoice, group },
      controller.signal,
    )

    if (!response || controller.signal.aborted) return
    if (response.status === 204 || response.status === 409) return
    if (response.status === 429) {
      const played = await handleRateLimitFallback(text, rate)
      if (!played) onFailure?.()
      return
    }
    if (!response.ok) {
      const errorText = await response.text()
      console.warn("Edge TTS API error:", errorText)
      throw new Error("Failed to synthesize speech")
    }

    const uploadedUrl = storedUrl(text.trim(), voiceId, "mp3", group)
    // A response using another voice does not make the preferred URL valid.
    if (uploadedUrl && response.headers.get("X-TTS-Source") !== "storage") {
      knownMissing.delete(uploadedUrl)
      storedAudioUrls.set(storedCacheKey(voiceId, text.trim(), group), uploadedUrl)
    } else if (uploadedUrl && response.headers.get("X-TTS-Source") === "storage") {
      storedAudioUrls.set(storedCacheKey(voiceId, text.trim(), group), uploadedUrl)
    }

    if (response.headers.get("X-TTS-Progressive") === "1") {
      try {
        await playProgressiveEdgeAudio(response, rate, controller.signal, activeAudioHooks, onBoundary, trace)
        return
      } catch {
        if (controller.signal.aborted) return
        response = await fetchEdgeTtsWithRetry(
          { text, voice: voiceId, clientId: ttsClientId, requestId, progressive: false, allowAlternateVoice, group },
          controller.signal,
        )
        if (!response || controller.signal.aborted) return
        if (response.status === 429) {
          const played = await handleRateLimitFallback(text, rate)
          if (!played) onFailure?.()
          return
        }
        if (!response.ok || response.status === 204) throw new Error("Buffered TTS request failed")
      }
    }

    const wordBoundaries = decodeBoundariesHeader(response.headers.get("X-TTS-Boundaries"))
    const audioUrl = URL.createObjectURL(await response.blob())
    if (controller.signal.aborted) {
      URL.revokeObjectURL(audioUrl)
      return
    }

    const audio = new Audio(audioUrl)
    configureAudioPlaybackRate(audio, rate)
    currentAudio = audio
    currentAudioUrl = audioUrl

    await new Promise<void>((resolve, reject) => {
      let settled = false
      let boundaryIndex = 0
      let animationFrame = 0
      const syncWordHighlight = () => {
        const elapsedMs = audio.currentTime * 1000
        while (wordBoundaries[boundaryIndex] && wordBoundaries[boundaryIndex].start <= elapsedMs + 20) {
          onBoundary?.(Array.from(text.slice(0, wordBoundaries[boundaryIndex].charIndex)).length, wordBoundaries[boundaryIndex].start, wordBoundaries[boundaryIndex].end)
          boundaryIndex += 1
        }
        if (!audio.paused && !audio.ended) animationFrame = requestAnimationFrame(syncWordHighlight)
      }
      const finish = (error?: Error) => {
        if (settled) return
        settled = true
        audio.removeEventListener("canplay", startGeneratedPlay)
        cancelAnimationFrame(animationFrame)
        audio.onended = null
        audio.onerror = null
        audio.onplay = null
        audio.ontimeupdate = null
        activeAudioHooks.clear(audio, audioUrl)
        if (error) reject(error)
        else resolve()
      }
      currentAudioFinish = () => finish()
      audio.onended = () => finish()
      audio.onerror = () => finish(new Error("Failed to play synthesized speech"))
      audio.onplay = () => { applyAudioPlaybackRate(audio, rate); animationFrame = requestAnimationFrame(syncWordHighlight) }
      audio.onplaying = () => trace?.started()
      audio.ontimeupdate = syncWordHighlight
      function startGeneratedPlay() {
        if (settled) return
        audio.currentTime = 0
        void audio.play().catch(error => {
          finish(error instanceof Error ? error : new Error("Failed to play synthesized speech"))
        })
      }
      if (audio.readyState >= 3) {
        startGeneratedPlay()
      } else {
        audio.addEventListener("canplay", startGeneratedPlay, { once: true })
        audio.load()
      }
    })
  } catch (error) {
    if (!controller.signal.aborted) throw error
  } finally {
    if (currentTtsController === controller) currentTtsController = null
  }
}

function speakWithBrowserTTS(text: string, rate: number, voice?: SpeechSynthesisVoice | null): Promise<void> {
  if (!isSpeechSynthesisSupported() || !text.trim()) return Promise.resolve()
  const resolvedVoice = (voice && typeof voice.name === "string" && typeof voice.lang === "string")
    ? voice
    : findBestMandarinVoice()
  if (!resolvedVoice) return Promise.resolve()

  browserSpeechFinish?.()
  window.speechSynthesis.cancel()

  return new Promise<void>(resolve => {
    let settled = false
    const finish = () => {
      if (settled) return
      settled = true
      if (browserSpeechFinish === finish) browserSpeechFinish = null
      resolve()
    }
    browserSpeechFinish = finish

    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = "zh-CN"
    utterance.rate = rate
    utterance.pitch = 1
    utterance.volume = 1
    utterance.voice = resolvedVoice

    utterance.onend = finish
    utterance.onerror = finish
    window.speechSynthesis.speak(utterance)
  })
}

export async function speakMandarin(text: string, options: { silent?: boolean; rate?: number; voiceId?: string; group?: string; onFailure?: () => void } = {}) {
  if (!text.trim()) return

  pendingParagraph = null
  const tapSpeakId = ++pendingTapSpeakId
  // User taps have priority over background prefetch and previous playback.
  activePrefetchController?.abort()
  activePrefetchController = null
  stopActiveEdgePlayback()
  if (tapSpeakId !== pendingTapSpeakId) return
  const speed = options.rate === undefined ? selectTapSpeed(text) : null
  const firstTap = getTapCount() === 0
  const trace = createPlaybackEvents(() => {
    if (tapSpeakId !== pendingTapSpeakId || !speed) return
    markTapSpeedPlayed(text)
    if (!options.silent) showSpeedBadge(firstTap ? "🔊 Normal" : speed.label)
  })
  if (!options.silent && speed) showSpeedBadge(firstTap ? "🔊 Normal" : speed.label, firstTap)
  const effectiveRate = options.rate ?? speed?.rate ?? 0.9

  const voiceId = options.voiceId ?? getNextVoice(text).id
  const normalized = text.trim()

  // Tidak boleh ada await sebelum baris ini (aturan autoplay iOS).
  if (await playStoredAudio(normalized, voiceId, effectiveRate, undefined, trace, options.group)) return
  if (tapSpeakId !== pendingTapSpeakId) return

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const allowAlternate = options.voiceId === undefined && getRotateVoices()
      await speakWithEdgeTTS(text, voiceId, effectiveRate, undefined, trace, allowAlternate, options.group, options.onFailure)
      return
    } catch (error) {
      if (tapSpeakId !== pendingTapSpeakId) return
      if (attempt === 1) {
        console.warn("Edge TTS failed after retry:", error)
        if (!options.silent && firstTap) showSpeedBadge("🔊 Normal · tap lagi", true)
        options.onFailure?.()
        return
      }
      await new Promise(resolve => setTimeout(resolve, 250))
      if (tapSpeakId !== pendingTapSpeakId) return
    }
  }
}

async function playParagraph(
  text: string,
  rate: number | undefined = undefined,
  onBoundary?: (charIndex: number, startMs?: number, endMs?: number) => void,
  onRate?: (rate: number) => void,
  voiceId?: string,
  group?: string,
): Promise<void> {
  if (!text.trim()) return

  const tapSpeakId = ++pendingTapSpeakId
  activePrefetchController?.abort()
  activePrefetchController = null
  const selectedSpeed = rate === undefined ? selectTapSpeed(text) : null
  const effectiveRate = rate ?? selectedSpeed?.rate ?? 0.9
  const trace = createPlaybackEvents(() => {
    if (tapSpeakId !== pendingTapSpeakId || !selectedSpeed) return
    if (pendingParagraph?.text === text.trim()) pendingParagraph = null
    markTapSpeedPlayed(text)
    showSpeedBadge(selectedSpeed.label)
  })
  onRate?.(effectiveRate)
  if (selectedSpeed) {
    if (getTapCount() === 0) showSpeedBadge("🔊 Normal", true)
    else showSpeedBadge(selectedSpeed.label)
  }

  const voiceForText = voiceId ?? getNextVoice(text).id
  if (await playStoredAudio(text.trim(), voiceForText, effectiveRate, onBoundary, trace, group)) return
  if (tapSpeakId !== pendingTapSpeakId) return
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await speakWithEdgeTTS(text, voiceForText, effectiveRate, onBoundary, trace, voiceId === undefined && getRotateVoices(), group)
      return
    } catch (error) {
      if (tapSpeakId !== pendingTapSpeakId) return
      if (attempt === 1) {
        console.warn("Edge TTS failed after retry:", error)
        if (selectedSpeed) showSpeedBadge("Audio gagal diputar · coba lagi", true)
        return
      }
      await new Promise(resolve => setTimeout(resolve, 250))
      if (tapSpeakId !== pendingTapSpeakId) return
    }
  }
}

export function speakParagraph(
  text: string,
  rate: number | undefined = undefined,
  onBoundary?: (charIndex: number, startMs?: number, endMs?: number) => void,
  onRate?: (rate: number) => void,
  voiceId?: string,
  group?: string,
): Promise<void> {
  const normalized = text.trim()
  if (rate === undefined && !group && pendingParagraph?.text === normalized) {
    // Reuse the in-flight request. Its storage lookup may still be pending.
    return pendingParagraph.promise
  }
  const promise = playParagraph(text, rate, onBoundary, onRate, voiceId, group)
  if (rate === undefined && !group && normalized) {
    pendingParagraph = { text: normalized, promise }
    const clearPending = () => {
      if (pendingParagraph?.promise === promise) pendingParagraph = null
    }
    void promise.then(clearPending, clearPending)
  }
  return promise
}

export function cancelTTS() {
  pendingTapSpeakId += 1
  pendingParagraph = null
  browserSpeechFinish?.()
  stopActiveEdgePlayback()
  hideSpeedBadge()
  resetTapSpeedState()
  if (isSpeechSynthesisSupported()) window.speechSynthesis.cancel()
}

export async function previewEdgeVoice(voiceId: string, text: string): Promise<void> {
  if (!edgeNeuralVoices.some(voice => voice.id === voiceId)) return
  try {
    await speakWithEdgeTTS(text, voiceId, 1, undefined, undefined, false)
  } catch (error) {
    console.warn("Edge TTS voice preview failed:", error)
  }
}
