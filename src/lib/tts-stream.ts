export type TtsWordBoundary = { charIndex: number; start: number; end: number }
export type TtsPlaybackEvents = { started: () => void }

export function applyAudioPlaybackRate(audio: HTMLAudioElement, rate: number) {
  audio.defaultPlaybackRate = rate
  audio.playbackRate = rate
  audio.preservesPitch = true
}

export function configureAudioPlaybackRate(audio: HTMLAudioElement, rate: number) {
  applyAudioPlaybackRate(audio, rate)
  audio.addEventListener("loadedmetadata", () => applyAudioPlaybackRate(audio, rate), { once: true })
  audio.addEventListener("playing", () => applyAudioPlaybackRate(audio, rate), { once: true })
}

export function supportsProgressiveMpeg(): boolean {
  if (typeof window === "undefined" || typeof MediaSource === "undefined") return false
  // Firefox may report MSE support for MP3 but still fail to create a decoder
  // for streamed audio/mpeg. Use the normal audio Blob path there instead.
  if (/Firefox\//.test(window.navigator.userAgent)) return false
  return MediaSource.isTypeSupported("audio/mpeg")
}

export function decodeBoundariesHeader(encoded: string | null): TtsWordBoundary[] {
  if (!encoded) return []
  try {
    const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/")
    const binary = atob(base64)
    const bytes = Uint8Array.from(binary, character => character.charCodeAt(0))
    return JSON.parse(new TextDecoder().decode(bytes)) as TtsWordBoundary[]
  } catch {
    return []
  }
}

export type ParsedEdgeFrame = { type: number; payload: Uint8Array }

export function consumeEdgeStreamFrames(buffer: Uint8Array): { frames: ParsedEdgeFrame[]; rest: Uint8Array } {
  const frames: ParsedEdgeFrame[] = []
  let pending = buffer
  while (pending.length >= 5) {
    const frameLength = new DataView(pending.buffer, pending.byteOffset, pending.byteLength).getUint32(1)
    if (pending.length < 5 + frameLength) break
    const type = pending[0]
    const payload = pending.slice(5, 5 + frameLength)
    pending = pending.slice(5 + frameLength)
    frames.push({ type, payload })
  }
  return { frames, rest: pending }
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

export type ActiveAudioHooks = {
  register: (audio: HTMLAudioElement, audioUrl: string, finish: () => void) => void
  clear: (audio: HTMLAudioElement, audioUrl: string) => void
}

export async function playProgressiveEdgeAudio(
  response: Response,
  rate: number,
  signal: AbortSignal,
  hooks: ActiveAudioHooks,
  onBoundary?: (charIndex: number, startMs?: number, endMs?: number) => void,
  trace?: TtsPlaybackEvents,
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
    hooks.clear(audio, audioUrl)
    if (error) rejectPlayback(error)
    else resolvePlayback()
  }

  hooks.register(audio, audioUrl, () => finish())
  audio.onended = () => finish()
  audio.onerror = () => finish(new Error("Failed to play streamed Edge TTS audio"))
  audio.onplaying = () => {
    applyAudioPlaybackRate(audio, rate)
    trace?.started()
  }
  const syncWordHighlight = () => {
    const elapsedMs = audio.currentTime * 1000
    while (wordBoundaries[boundaryIndex] && wordBoundaries[boundaryIndex].start <= elapsedMs + 20) {
      onBoundary?.(wordBoundaries[boundaryIndex].charIndex, wordBoundaries[boundaryIndex].start, wordBoundaries[boundaryIndex].end)
      boundaryIndex += 1
    }
    if (!audio.paused && !audio.ended) animationFrame = requestAnimationFrame(syncWordHighlight)
  }
  audio.onplay = () => {
    animationFrame = requestAnimationFrame(syncWordHighlight)
  }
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
    let complete = false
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

      const parsed = consumeEdgeStreamFrames(pending)
      pending = new Uint8Array(parsed.rest)
      for (const frame of parsed.frames) {
        if (frame.type === 0) {
          await appendAudioChunk(sourceBuffer, frame.payload)
          if (!playAttempt) {
            // Keep feeding the buffer while play() waits for enough MPEG data.
            playAttempt = audio.play().then(
              () => null,
              error => (error instanceof Error ? error : new Error("Audio playback failed")),
            )
          }
        } else if (frame.type === 1) {
          const boundary = JSON.parse(new TextDecoder().decode(frame.payload)) as TtsWordBoundary
          wordBoundaries.push(boundary)
        } else if (frame.type === 2) {
          complete = true
        } else {
          throw new Error("Invalid Edge TTS stream frame")
        }
      }
    }
    if (signal.aborted) return
    if (pending.length > 0) throw new Error("Incomplete Edge TTS stream frame")
    if (!complete) throw new Error("Edge TTS stream ended unexpectedly")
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
