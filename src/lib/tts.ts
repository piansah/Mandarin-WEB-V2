import { MAX_STORED_CHARS, TTS_BUCKET, hashText, ttsStorageKey } from "./tts-key"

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

type TtsSpeed = {
  rate: number
  label: string
}

const speeds: TtsSpeed[] = [
  { rate: 0.9, label: "🔊 Normal" },
  { rate: 0.6, label: "🐢 Pelan" },
  { rate: 0.4, label: "🐌 Lambat" },
]
const TAP_SPEED_RESET_MS = 30_000

export type TtsVoice = {
  id: string
  name: string
  gender: "male" | "female" | "unknown"
  provider: "edge" | "browser"
}

const edgeNeuralVoices: TtsVoice[] = [
  { id: "zh-CN-XiaoxiaoNeural", name: "Xiaoxiao", gender: "female", provider: "edge" },
  { id: "zh-CN-YunxiNeural", name: "Yunxi", gender: "male", provider: "edge" },
  { id: "zh-CN-YunyangNeural", name: "Yunyang", gender: "male", provider: "edge" },
  { id: "zh-CN-XiaoyiNeural", name: "Xiaoyi", gender: "female", provider: "edge" },
  { id: "zh-CN-YunjianNeural", name: "Yunjian", gender: "male", provider: "edge" },
  { id: "zh-CN-XiaoxuanNeural", name: "Xiaoxuan", gender: "female", provider: "edge" },
  { id: "zh-CN-liaoning-XiaobeiNeural", name: "Xiaobei", gender: "female", provider: "edge" },
  { id: "zh-CN-shaanxi-XiaoniNeural", name: "Xiaoni", gender: "female", provider: "edge" },
]
const standardEdgeNeuralVoices = edgeNeuralVoices.filter(voice =>
  voice.id !== "zh-CN-liaoning-XiaobeiNeural" && voice.id !== "zh-CN-shaanxi-XiaoniNeural",
)

function getBrowserVoices(): TtsVoice[] {
  if (!isSupported()) return []
  loadVoices()

  // Filter hanya voice Mandarin dari browser
  const zhVoices = voices.filter(voice =>
    voice.lang === "zh-CN" ||
    voice.lang === "zh-TW" ||
    voice.lang === "zh-HK" ||
    voice.lang.startsWith("zh") ||
    /mandarin|chinese/i.test(voice.name),
  )

  return zhVoices.map(voice => ({
    id: voice.name,
    name: voice.name,
    gender: voice.name.toLowerCase().includes("female") || voice.name.toLowerCase().includes("xiaoxiao") || voice.name.toLowerCase().includes("xiaoyi") || voice.name.toLowerCase().includes("xiaoxuan") ? "female" :
           voice.name.toLowerCase().includes("male") || voice.name.toLowerCase().includes("yunxi") || voice.name.toLowerCase().includes("yunyang") || voice.name.toLowerCase().includes("yunjian") ? "male" : "unknown",
    provider: "browser" as const,
  }))
}

let voices: SpeechSynthesisVoice[] = []
let tapText: string | null = null
let tapCount = 0
let tapTimer: ReturnType<typeof setTimeout> | null = null
let badgeTimer: ReturnType<typeof setTimeout> | null = null
let pendingTapSpeakId = 0
let voicesListenerReady = false
let voicesLoadAttempted = false
let currentText: string | null = null
let badgePositionObserver: ResizeObserver | null = null
let badgePositionTarget: HTMLElement | null = null
let selectedVoice: TtsVoice | null = edgeNeuralVoices[0]
let lastVoiceIndex = -1
let rotateVoices = true
const prefetches = new Map<string, Promise<void>>()
const prefetchClientId = `tts-prefetch-${Date.now()}-${Math.random().toString(36).slice(2)}`
let prefetchRequestId = 0
let activePrefetchController: AbortController | null = null
let currentAudio: HTMLAudioElement | null = null
let currentAudioUrl: string | null = null
let currentAudioFinish: (() => void) | null = null
let currentTtsController: AbortController | null = null
const ttsClientId = `${Date.now()}-${Math.random().toString(36).slice(2)}`
let ttsRequestId = 0
type TtsWordBoundary = { charIndex: number; start: number; end: number }
type TtsTrace = { started: (source: string) => void; log: (message: string, details?: unknown) => void }
let lastTraceText = ""
let lastTraceTime = 0
let traceTapCount = 0
let pendingParagraph: { text: string; promise: Promise<void> } | null = null

function traceTtsRequest(text: string, caller: string, onStarted?: () => void): TtsTrace {
  const now = Date.now()
  const normalized = text.trim()
  traceTapCount = normalized === lastTraceText && now - lastTraceTime < TAP_SPEED_RESET_MS ? traceTapCount + 1 : 1
  lastTraceText = normalized
  lastTraceTime = now
  const tap = traceTapCount
  const log = (message: string, details?: unknown) => {
    if (typeof window !== "undefined") console.info(`[TTS] Tap #${tap} · ${message}`, details ?? "")
  }
  let started = false
  log("request", { caller, text: normalized, userActivation: typeof navigator !== "undefined" ? navigator.userActivation?.isActive : undefined })
  return {
    log,
    started: source => {
      if (started) return
      started = true
      onStarted?.()
      log("audio playing", { source, delayMs: Date.now() - now })
    },
  }
}

function stopActiveEdgePlayback() {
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
    audio.removeAttribute("src")
    audio.load()
  }
  if (audioUrl) URL.revokeObjectURL(audioUrl)
  finish?.()
}

function positionSpeedBadge(badge: HTMLElement) {
  const content = document.querySelector<HTMLElement>('[data-slot="sidebar-inset"]')
  if (!content) {
    badge.style.left = "50%"
    badgePositionObserver?.disconnect()
    badgePositionObserver = null
    badgePositionTarget = null
    return
  }

  const rect = content.getBoundingClientRect()
  badge.style.left = `${rect.left + rect.width / 2}px`

  if (badgePositionTarget !== content && typeof ResizeObserver !== "undefined") {
    badgePositionObserver?.disconnect()
    badgePositionTarget = content
    badgePositionObserver = new ResizeObserver(() => {
      const updatedRect = content.getBoundingClientRect()
      badge.style.left = `${updatedRect.left + updatedRect.width / 2}px`
    })
    badgePositionObserver.observe(content)
  }
}

function isSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window
}

function supportsProgressiveMpeg() {
  if (typeof window === "undefined" || typeof MediaSource === "undefined") return false
  // Firefox may report MSE support for MP3 but still fail to create a decoder
  // for streamed audio/mpeg. Use the normal audio Blob path there instead.
  if (/Firefox\//.test(window.navigator.userAgent)) return false
  return MediaSource.isTypeSupported("audio/mpeg")
}

function loadVoices() {
  if (!isSupported()) return
  voices = window.speechSynthesis.getVoices()
  voicesLoadAttempted = true
}

function ensureVoiceListener() {
  if (!isSupported() || voicesListenerReady) return
  voicesListenerReady = true
  loadVoices()
  window.speechSynthesis.addEventListener("voiceschanged", loadVoices)
}

// Pre-load voices immediately when module loads
if (isSupported()) {
  loadVoices()
  // Try again after a short delay (some browsers delay voice loading)
  setTimeout(loadVoices, 100)
  setTimeout(loadVoices, 500)
}

function showSpeedBadge(label: string, persistent = false) {
  if (typeof document === "undefined") return

  let badge = document.getElementById("tts-speed-badge")
  if (!badge) {
    badge = document.createElement("div")
    badge.id = "tts-speed-badge"
    badge.setAttribute("role", "status")
    badge.setAttribute("aria-live", "polite")
    badge.className = "tts-speed-badge"
    document.body.appendChild(badge)
  }

  positionSpeedBadge(badge)
  badge.textContent = `${label}`
  badge.dataset.kind = label.startsWith("Kalimat baru") ? "new" : "speed"
  badge.dataset.visible = "true"
  if (badgeTimer) clearTimeout(badgeTimer)
  if (persistent) { badgeTimer = null; return }
  badgeTimer = setTimeout(() => {
    badge?.removeAttribute("data-visible")
    badgePositionObserver?.disconnect()
    badgePositionObserver = null
    badgePositionTarget = null
  }, 1600)
}

function hideSpeedBadge() {
  if (badgeTimer) clearTimeout(badgeTimer)
  badgeTimer = null
  if (typeof document !== "undefined") document.getElementById("tts-speed-badge")?.removeAttribute("data-visible")
  badgePositionObserver?.disconnect()
  badgePositionObserver = null
  badgePositionTarget = null
}

function selectTapSpeed(text: string): TtsSpeed {
  if (text !== tapText) {
    tapCount = 0
    tapText = text
  }

  const speed = speeds[tapCount % speeds.length]
  resetTapSpeedTimer()
  return speed
}

function resetTapSpeedTimer() {
  if (tapTimer) clearTimeout(tapTimer)
  tapTimer = setTimeout(() => {
    tapCount = 0
    tapText = null
  }, TAP_SPEED_RESET_MS)
}

function markTapSpeedPlayed(text: string) {
  if (tapText !== text) return
  tapCount += 1
  resetTapSpeedTimer()
}

function applyAudioPlaybackRate(audio: HTMLAudioElement, rate: number) {
  audio.defaultPlaybackRate = rate
  audio.playbackRate = rate
  audio.preservesPitch = true
}

function configureAudioPlaybackRate(audio: HTMLAudioElement, rate: number) {
  applyAudioPlaybackRate(audio, rate)
  audio.addEventListener("loadedmetadata", () => applyAudioPlaybackRate(audio, rate), { once: true })
  audio.addEventListener("playing", () => applyAudioPlaybackRate(audio, rate), { once: true })
}

function findBestMandarinVoice(): SpeechSynthesisVoice | null {
  if (!voices.length) loadVoices()
  const zhVoices = voices.filter(voice =>
    voice.lang === "zh-CN" ||
    voice.lang === "zh-TW" ||
    voice.lang.startsWith("zh") ||
    /mandarin|chinese/i.test(voice.name),
  )
  if (!zhVoices.length) return null

  // Utamakan natural/online voices jika tersedia di sistem (mis. Xiaoxiao, Yunxi, Google)
  const natural = zhVoices.find(v => /natural|online|xiaoxiao|yunxi|google/i.test(v.name))
  if (natural) return natural

  const mainland = zhVoices.find(v => v.lang === "zh-CN")
  return mainland || zhVoices[0]
}

function getNextVoice(text: string): TtsVoice {
  // Satu teks selalu memakai satu suara, supaya cukup satu file di Storage.
  if (rotateVoices) {
    return standardEdgeNeuralVoices[hashText(text.trim()) % standardEdgeNeuralVoices.length]
  }

  return selectedVoice?.provider === "edge" ? selectedVoice : edgeNeuralVoices[0]
}

function storedUrl(text: string, voiceId: string, extension: "mp3" | "json") {
  if (!STORAGE_BASE || text.length > MAX_STORED_CHARS) return null
  return `${STORAGE_BASE}/${ttsStorageKey(voiceId, text)}.${extension}`
}

async function flushStoredLookups() {
  lookupTimer = null
  const entries = [...pendingStoredLookups.entries()]
  pendingStoredLookups.clear()
  const allowAlternateVoice = rotateVoices
  for (let offset = 0; offset < entries.length; offset += 30) {
    const batch = entries.slice(offset, offset + 30)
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
  trace?: TtsTrace,
): Promise<boolean> {
  const url = storedAudioUrls.get(`${voiceId}\u0000${text}`)
  if (!url || knownMissing.has(url)) return Promise.resolve(false)

  trace?.log("trying bucket", { url })

  stopActiveEdgePlayback()
  const audio = preloadedAudio.get(url) ?? new Audio(url)
  preloadedAudio.delete(url)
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
      trace?.log("bucket audio error", { code: audio.error?.code, message: audio.error?.message })
      if (!started && audio.error?.code === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) knownMissing.add(url)
      done(started)
    }
    currentAudioFinish = () => done(true)
    audio.onplaying = () => { started = true; trace?.started("bucket"); sync() }
    audio.ontimeupdate = sync
    audio.onended = () => done(true)
    audio.onerror = fail
    audio.play().catch(error => {
      if (error.name === "NotSupportedError") knownMissing.add(url)
      trace?.log("bucket play rejected", { name: error.name, message: error.message })
      done(false)
    })
  })
}

/** Warm the server audio cache for a card that is likely to be opened next. */
export function prefetchTts(text: string) {
  const normalizedText = text.trim()
  if (!normalizedText || normalizedText.length > 2000 || typeof window === "undefined" || currentTtsController) return
  const voiceId = getNextVoice(normalizedText).id
  const key = `${voiceId}\u0000${normalizedText}`
  if (prefetches.has(key)) return

  const requestId = ++prefetchRequestId
  const controller = new AbortController()
  activePrefetchController = controller
  const pending = (async () => {
    const response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: normalizedText, voice: voiceId, clientId: prefetchClientId, requestId, progressive: true, allowAlternateVoice: rotateVoices }),
      signal: controller.signal,
    })
    if (response.ok) {
      await response.arrayBuffer()
    }
  })().catch(() => {}).finally(() => {
    if (activePrefetchController === controller) activePrefetchController = null
    if (controller.signal.aborted) prefetches.delete(key)
  })
  prefetches.set(key, pending)
  if (prefetches.size > 500) {
    const oldestKey = prefetches.keys().next().value
    if (oldestKey) prefetches.delete(oldestKey)
  }
}

/** Ask the server to fill Storage for a small set of visible content. */
export function prefetchTtsBatch(texts: string[]) {
  if (typeof window === "undefined" || texts.length === 0 || currentTtsController) return
  activePrefetchController?.abort()
  const controller = new AbortController()
  activePrefetchController = controller
  const voiceId = rotateVoices ? standardEdgeNeuralVoices[0].id : selectedVoice?.id ?? standardEdgeNeuralVoices[0].id
  void fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ batch: true, texts: [...new Set(texts.map(text => text.trim()).filter(Boolean))].slice(0, 30), voice: voiceId }),
    signal: controller.signal,
  }).then(async response => {
    if (!response.ok) {
      const details = await response.text().catch(() => "")
      console.warn("TTS storage batch failed:", response.status, details)
      return
    }
    const result = await response.json() as { results?: Array<{ text: string; status: string }> }
    const failed = result.results?.filter(item => item.status === "failed" || item.status === "rate_limited") ?? []
    if (failed.length) console.warn("TTS storage batch incomplete:", failed)
  }).catch(error => {
    if (!controller.signal.aborted) console.warn("TTS storage batch request failed:", error)
  }).finally(() => {
    if (activePrefetchController === controller) activePrefetchController = null
  })
}

export function cancelTtsPrefetch() {
  activePrefetchController?.abort()
  activePrefetchController = null
}

export function getEdgeVoiceForSession(): string {
  if (!rotateVoices) return selectedVoice?.provider === "edge" ? selectedVoice.id : standardEdgeNeuralVoices[0].id

  let nextIndex = Math.floor(Math.random() * standardEdgeNeuralVoices.length)
  if (standardEdgeNeuralVoices.length > 1 && nextIndex === lastVoiceIndex) {
    nextIndex = (nextIndex + 1 + Math.floor(Math.random() * (standardEdgeNeuralVoices.length - 1))) % standardEdgeNeuralVoices.length
  }
  lastVoiceIndex = nextIndex
  return standardEdgeNeuralVoices[nextIndex].id
}

function appendAudioChunk(sourceBuffer: SourceBuffer, chunk: Uint8Array): Promise<void> {
  return new Promise((resolve, reject) => {
    const onUpdateEnd = () => {
      sourceBuffer.removeEventListener("updateend", onUpdateEnd)
      sourceBuffer.removeEventListener("error", onError)
      resolve()
    }
    const onError = () => {
      sourceBuffer.removeEventListener("updateend", onUpdateEnd)
      sourceBuffer.removeEventListener("error", onError)
      reject(new Error("Could not buffer Edge TTS audio"))
    }
    sourceBuffer.addEventListener("updateend", onUpdateEnd, { once: true })
    sourceBuffer.addEventListener("error", onError, { once: true })
    try {
      // Copy into a plain ArrayBuffer because fetch streams may expose a
      // Uint8Array backed by SharedArrayBuffer in newer TypeScript DOM types.
      sourceBuffer.appendBuffer(new Uint8Array(chunk).buffer)
    } catch (error) {
      sourceBuffer.removeEventListener("updateend", onUpdateEnd)
      sourceBuffer.removeEventListener("error", onError)
      reject(error)
    }
  })
}

async function playProgressiveEdgeAudio(
  response: Response,
  rate: number,
  signal: AbortSignal,
  onBoundary?: (charIndex: number, startMs?: number, endMs?: number) => void,
  trace?: TtsTrace,
): Promise<void> {
  if (!response.body || typeof MediaSource === "undefined" || !MediaSource.isTypeSupported("audio/mpeg")) {
    throw new Error("Progressive MPEG playback is not supported")
  }

  const mediaSource = new MediaSource()
  const audioUrl = URL.createObjectURL(mediaSource)
  const audio = new Audio()
  configureAudioPlaybackRate(audio, rate)
  let resolvePlayback!: () => void
  let rejectPlayback!: (error: Error) => void
  let settled = false
  let animationFrame = 0
  let boundaryIndex = 0
  const wordBoundaries: TtsWordBoundary[] = []
  const playback = new Promise<void>((resolve, reject) => {
    resolvePlayback = resolve
    rejectPlayback = reject
  })
  const finish = (error?: Error) => {
    if (settled) return
    settled = true
    cancelAnimationFrame(animationFrame)
    audio.onended = null
    audio.onerror = null
    if (currentAudio === audio) {
      currentAudio = null
      currentAudioUrl = null
      currentAudioFinish = null
      URL.revokeObjectURL(audioUrl)
    }
    if (error) rejectPlayback(error)
    else resolvePlayback()
  }

  currentAudio = audio
  currentAudioUrl = audioUrl
  currentAudioFinish = () => finish()
  audio.onended = () => finish()
  audio.onerror = () => finish(new Error("Failed to play streamed Edge TTS audio"))
  audio.onplaying = () => { applyAudioPlaybackRate(audio, rate); trace?.started("edge stream") }
  const syncWordHighlight = () => {
    const elapsedMs = audio.currentTime * 1000
    while (wordBoundaries[boundaryIndex] && wordBoundaries[boundaryIndex].start <= elapsedMs + 20) {
      onBoundary?.(wordBoundaries[boundaryIndex].charIndex, wordBoundaries[boundaryIndex].start, wordBoundaries[boundaryIndex].end)
      boundaryIndex += 1
    }
    if (!audio.paused && !audio.ended) animationFrame = requestAnimationFrame(syncWordHighlight)
  }
  audio.onplay = () => { animationFrame = requestAnimationFrame(syncWordHighlight) }
  audio.ontimeupdate = syncWordHighlight

  let resolveSourceOpen!: () => void
  let rejectSourceOpen!: (error: Error) => void
  const sourceOpen = new Promise<void>((resolve, reject) => {
    resolveSourceOpen = resolve
    rejectSourceOpen = reject
  })
  const onSourceOpen = () => resolveSourceOpen()
  const onSourceError = () => rejectSourceOpen(new Error("Could not open Edge TTS audio stream"))
  const onAbort = () => rejectSourceOpen(new Error("Edge TTS playback was cancelled"))
  mediaSource.addEventListener("sourceopen", onSourceOpen, { once: true })
  mediaSource.addEventListener("sourceclose", onSourceError, { once: true })
  signal.addEventListener("abort", onAbort, { once: true })
  audio.src = audioUrl

  try {
    await sourceOpen
    if (signal.aborted) return
    mediaSource.removeEventListener("sourceclose", onSourceError)
    const sourceBuffer = mediaSource.addSourceBuffer("audio/mpeg")
    const reader = response.body.getReader()
    let playAttempt: Promise<Error | null> | null = null
    let pending = new Uint8Array()
    while (true) {
      if (signal.aborted) {
        await reader.cancel()
        return
      }
      const { value, done } = await reader.read()
      if (done) break
      if (!value?.length) continue

      const combined = new Uint8Array(pending.length + value.length)
      combined.set(pending)
      combined.set(value, pending.length)
      pending = combined

      while (pending.length >= 5) {
        const frameLength = new DataView(pending.buffer, pending.byteOffset, pending.byteLength).getUint32(1)
        if (pending.length < 5 + frameLength) break
        const frameType = pending[0]
        const payload = pending.slice(5, 5 + frameLength)
        pending = pending.slice(5 + frameLength)

        if (frameType === 0) {
          await appendAudioChunk(sourceBuffer, payload)
          if (!playAttempt) {
            // Keep feeding the buffer while play() waits for enough MPEG data.
            playAttempt = audio.play().then(
              () => null,
              error => error instanceof Error ? error : new Error("Audio playback failed"),
            )
          }
        } else if (frameType === 1) {
          const boundary = JSON.parse(new TextDecoder().decode(payload)) as TtsWordBoundary
          wordBoundaries.push(boundary)
        } else if (frameType !== 2) {
          throw new Error("Invalid Edge TTS stream frame")
        }
      }
    }
    if (signal.aborted) return
    if (pending.length > 0) throw new Error("Incomplete Edge TTS stream frame")
    if (mediaSource.readyState === "open") mediaSource.endOfStream()
    if (!playAttempt) throw new Error("Edge TTS stream contained no audio")
    const playError = await playAttempt
    if (playError) throw playError
    await playback
  } catch (error) {
    if (!signal.aborted) {
      finish(error instanceof Error ? error : new Error("Progressive Edge TTS playback failed"))
      await playback.catch(() => undefined)
      throw error
    }
  } finally {
    mediaSource.removeEventListener("sourceopen", onSourceOpen)
    mediaSource.removeEventListener("sourceclose", onSourceError)
    signal.removeEventListener("abort", onAbort)
    if (!settled) finish()
  }
}

async function speakWithEdgeTTS(
  text: string,
  voiceId: string,
  rate = 1,
  onBoundary?: (charIndex: number, startMs?: number, endMs?: number) => void,
  trace?: TtsTrace,
  allowAlternateVoice = rotateVoices,
): Promise<void> {
  stopActiveEdgePlayback()
  const controller = new AbortController()
  const requestId = ++ttsRequestId
  currentTtsController = controller
  const progressive = supportsProgressiveMpeg()

  try {
    trace?.log("requesting API")
    let response = await fetch("/api/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, voice: voiceId, clientId: ttsClientId, requestId, progressive, allowAlternateVoice }),
      signal: controller.signal,
    })

    if (controller.signal.aborted) return
    trace?.log("API response", { status: response.status, source: response.headers.get("X-TTS-Source"), voice: response.headers.get("X-TTS-Voice") })
    if (response.status === 204 || response.status === 409) { trace?.log("API request replaced", { status: response.status }); return }
    if (!response.ok) {
      const errorText = await response.text()
      console.warn("Edge TTS API error:", errorText)
      throw new Error("Failed to synthesize speech")
    }

    const uploadedUrl = storedUrl(text.trim(), voiceId, "mp3")
    // A response using another voice does not make the preferred URL valid.
    if (uploadedUrl && response.headers.get("X-TTS-Source") !== "storage") knownMissing.delete(uploadedUrl)

    if (response.headers.get("X-TTS-Progressive") === "1") {
      try {
        await playProgressiveEdgeAudio(response, rate, controller.signal, onBoundary, trace)
        currentText = null
        return
      } catch (error) {
        if (controller.signal.aborted) return
        trace?.log("stream playback failed, trying buffered audio", error)
        response = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voice: voiceId, clientId: ttsClientId, requestId, progressive: false, allowAlternateVoice }),
          signal: controller.signal,
        })
        if (!response.ok || response.status === 204) throw new Error("Buffered TTS request failed")
      }
    }

    let wordBoundaries: TtsWordBoundary[] = []
    const encodedBoundaries = response.headers.get("X-TTS-Boundaries")
    if (encodedBoundaries) {
      try {
        const base64 = encodedBoundaries.replace(/-/g, "+").replace(/_/g, "/")
        const binary = atob(base64)
        const bytes = Uint8Array.from(binary, character => character.charCodeAt(0))
        wordBoundaries = JSON.parse(new TextDecoder().decode(bytes)) as TtsWordBoundary[]
      } catch {
        wordBoundaries = []
      }
    }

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
        cancelAnimationFrame(animationFrame)
        audio.onended = null
        audio.onerror = null
        audio.onplay = null
        audio.ontimeupdate = null
        if (currentAudio === audio) {
          currentAudio = null
          currentAudioUrl = null
          currentAudioFinish = null
          URL.revokeObjectURL(audioUrl)
        }
        if (error) reject(error)
        else resolve()
      }
      currentAudioFinish = () => finish()
      audio.onended = () => finish()
      audio.onerror = () => finish(new Error("Failed to play synthesized speech"))
      audio.onplay = () => { applyAudioPlaybackRate(audio, rate); animationFrame = requestAnimationFrame(syncWordHighlight) }
      audio.onplaying = () => trace?.started(response.headers.get("X-TTS-Source") === "storage" ? "bucket via API" : "edge audio")
      audio.ontimeupdate = syncWordHighlight
      void audio.play().catch(error => {
        finish(error instanceof Error ? error : new Error("Failed to play synthesized speech"))
      })
    })
  } catch (error) {
    if (!controller.signal.aborted) throw error
  } finally {
    if (currentTtsController === controller) currentTtsController = null
  }
}

function speakWithBrowserTTS(text: string, rate: number, voice?: SpeechSynthesisVoice | null) {
  if (!isSupported() || !text.trim()) return

  window.speechSynthesis.cancel()
  const utterance = new SpeechSynthesisUtterance(text)
  utterance.lang = "zh-CN"
  utterance.rate = rate
  utterance.pitch = 1
  utterance.volume = 1

  // Pastikan voice adalah SpeechSynthesisVoice yang valid
  if (voice && typeof voice.name === "string" && typeof voice.lang === "string") {
    utterance.voice = voice
  } else {
    utterance.voice = findBestMandarinVoice()
  }

  utterance.onend = () => { currentText = null }
  utterance.onerror = () => { currentText = null }

  currentText = text
  window.speechSynthesis.speak(utterance)
}

export async function speakMandarin(text: string, options: { silent?: boolean; rate?: number } = {}) {
  if (!text.trim()) return

  pendingParagraph = null
  const tapSpeakId = ++pendingTapSpeakId
  // User taps have priority over background prefetch and previous playback.
  activePrefetchController?.abort()
  activePrefetchController = null
  stopActiveEdgePlayback()
  if (tapSpeakId !== pendingTapSpeakId) return
  const speed = options.rate === undefined ? selectTapSpeed(text) : null
  const trace = traceTtsRequest(text, "speakMandarin", () => {
    if (tapSpeakId !== pendingTapSpeakId || !speed) return
    markTapSpeedPlayed(text)
    if (!options.silent) showSpeedBadge(speed.label)
  })
  if (!options.silent && speed && tapCount > 0) showSpeedBadge(speed.label)
  const effectiveRate = options.rate ?? speed?.rate ?? 0.9

  const voiceToUse = getNextVoice(text)

  if (voiceToUse && "provider" in voiceToUse && voiceToUse.provider === "edge") {
    // Tidak boleh ada await sebelum baris ini (aturan autoplay iOS).
    if (await playStoredAudio(text.trim(), voiceToUse.id, effectiveRate, undefined, trace)) return
    if (tapSpeakId !== pendingTapSpeakId) return

    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await speakWithEdgeTTS(text, voiceToUse.id, effectiveRate, undefined, trace)
        currentText = null
        return
      } catch (error) {
        trace.log("playback failed", { attempt: attempt + 1, error })
        if (tapSpeakId !== pendingTapSpeakId) return
        if (attempt === 1) {
          console.warn("Edge TTS failed after retry:", error)
          return
        }
        await new Promise(resolve => setTimeout(resolve, 250))
        if (tapSpeakId !== pendingTapSpeakId) return
      }
    }
  }
}

async function playParagraph(
  text: string,
  rate: number | undefined = undefined,
  _onBoundary?: (charIndex: number, startMs?: number, endMs?: number) => void,
  onRate?: (rate: number) => void,
  voiceId?: string,
): Promise<void> {
  if (!text.trim()) return

  const tapSpeakId = ++pendingTapSpeakId
  activePrefetchController?.abort()
  activePrefetchController = null
  const selectedSpeed = rate === undefined ? selectTapSpeed(text) : null
  const effectiveRate = rate ?? selectedSpeed?.rate ?? 0.9
  const trace = traceTtsRequest(text, "speakParagraph", () => {
    if (tapSpeakId !== pendingTapSpeakId || !selectedSpeed) return
    if (pendingParagraph?.text === text.trim()) pendingParagraph = null
    markTapSpeedPlayed(text)
    showSpeedBadge(selectedSpeed.label)
  })
  onRate?.(effectiveRate)
  if (selectedSpeed) {
    if (tapCount === 0) showSpeedBadge("Kalimat baru", true)
    else showSpeedBadge(selectedSpeed.label)
  }

  const voiceForText = voiceId ?? getNextVoice(text).id
  if (await playStoredAudio(text.trim(), voiceForText, effectiveRate, _onBoundary, trace)) {
    currentText = null
    return
  }
  if (tapSpeakId !== pendingTapSpeakId) return
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await speakWithEdgeTTS(text, voiceForText, effectiveRate, _onBoundary, trace, voiceId === undefined && rotateVoices)
      currentText = null
      return
    } catch (error) {
      trace.log("playback failed", { attempt: attempt + 1, error })
      if (tapSpeakId !== pendingTapSpeakId) return
      if (attempt === 1) {
        console.warn("Edge TTS failed after retry:", error)
        if (selectedSpeed) showSpeedBadge("Kalimat baru · tap lagi", true)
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
): Promise<void> {
  const normalized = text.trim()
  if (rate === undefined && pendingParagraph?.text === normalized) {
    showSpeedBadge("Kalimat baru · menyiapkan", true)
    console.info("[TTS] Waiting for the first playback", { text: normalized })
    return pendingParagraph.promise
  }
  const promise = playParagraph(text, rate, onBoundary, onRate, voiceId)
  if (rate === undefined && normalized) {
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
  currentText = null
  stopActiveEdgePlayback()
  hideSpeedBadge()
  tapText = null
  tapCount = 0
  if (tapTimer) clearTimeout(tapTimer)
  tapTimer = null
  if (isSupported()) window.speechSynthesis.cancel()
}

export function getAvailableVoices(): TtsVoice[] {
  return edgeNeuralVoices
}

export async function previewEdgeVoice(voiceId: string): Promise<void> {
  if (!edgeNeuralVoices.some(voice => voice.id === voiceId)) return
  try {
    await speakWithEdgeTTS("你好", voiceId, 1, undefined, undefined, false)
  } catch (error) {
    console.warn("Edge TTS voice preview failed:", error)
  }
}

export function setSelectedVoice(voice: TtsVoice | null) {
  selectedVoice = voice?.provider === "edge" ? voice : edgeNeuralVoices[0]
}

export function getSelectedVoice(): TtsVoice | null {
  return selectedVoice
}

export function setRotateVoices(enabled: boolean) {
  rotateVoices = enabled
  if (enabled) {
    lastVoiceIndex = -1
  }
}

export function getRotateVoices(): boolean {
  return rotateVoices
}
