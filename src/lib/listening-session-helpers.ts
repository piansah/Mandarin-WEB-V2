export type VoiceCode = "A" | "B" | "C" | "D" | "E" | "F"
export type Speaker = { id: string; label: string; pinyin: string; voice_code: VoiceCode; avatar: string }
export type DialogueLine = {
  speaker_id: string
  hanzi: string
  pinyin: string
  translation_id: string
  pause_after_ms?: number
}
export type NarratorPrompt = { hanzi: string; pinyin: string; translation_id: string; voice_code: VoiceCode }
export type QuestionJson = { speakers: Speaker[]; dialogue: DialogueLine[]; prompt: NarratorPrompt }
export type DialoguePlaybackTiming = { speakerId: string; start: number; end: number }
export type CachedDialogueAudio = { url: string; timings: DialoguePlaybackTiming[] }
export type DialogueAudioLine = { speakerId: string; text: string; voice: string; pauseAfterMs: number }
export type DialogueClipPreparation = { lines: DialogueAudioLine[]; clips: Promise<AudioBuffer>[] }
export type Choice = { key: string; hanzi?: string; pinyin?: string; translation_id?: string }
export type ListeningQuestion = {
  id: string
  question_index: number
  question_json: QuestionJson
  choices: Choice[]
}
export type ListeningSet = { id: string; title: string; description: string | null; topic: string | null; level?: string | null; hsk_level: number | null }
export type SessionData = { set: ListeningSet; questions: ListeningQuestion[]; answer_session_token: string }
export type CheckedAnswer = { correct: boolean; correctKey: string | null; explanation: string | null }
export type SavedAnswer = { choiceKey: string; checked: CheckedAnswer | null }
export type SavedListeningProgress = { version: 1; index: number; answers: Record<string, SavedAnswer>; finished: boolean }

export const VOICES: Record<VoiceCode, string> = {
  A: "zh-CN-YunxiNeural",
  B: "zh-CN-XiaoxiaoNeural",
  C: "zh-CN-YunyangNeural",
  D: "zh-CN-XiaoyiNeural",
  E: "zh-CN-YunjianNeural",
  F: "zh-CN-XiaoxuanNeural",
}

export const SPEEDS = [
  { rate: 0.9, display: "1×", label: "Normal" },
  { rate: 0.75, display: "0,75×", label: "Pelan" },
  { rate: 0.5, display: "0,5×", label: "Lambat" },
]

export const NARRATOR_SPEAKER_ID = "__narrator__"

export function audioBufferToWav(buffer: AudioBuffer) {
  const channelCount = buffer.numberOfChannels
  const frameCount = buffer.length
  const bytesPerSample = 2
  const dataSize = frameCount * channelCount * bytesPerSample
  const wav = new ArrayBuffer(44 + dataSize)
  const view = new DataView(wav)
  const writeAscii = (offset: number, value: string) => {
    for (let index = 0; index < value.length; index += 1) view.setUint8(offset + index, value.charCodeAt(index))
  }

  writeAscii(0, "RIFF")
  view.setUint32(4, 36 + dataSize, true)
  writeAscii(8, "WAVE")
  writeAscii(12, "fmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channelCount, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * channelCount * bytesPerSample, true)
  view.setUint16(32, channelCount * bytesPerSample, true)
  view.setUint16(34, bytesPerSample * 8, true)
  writeAscii(36, "data")
  view.setUint32(40, dataSize, true)

  const channels = Array.from({ length: channelCount }, (_, index) => buffer.getChannelData(index))
  let offset = 44
  for (let frame = 0; frame < frameCount; frame += 1) {
    for (let channel = 0; channel < channelCount; channel += 1) {
      const sample = Math.max(-1, Math.min(1, channels[channel][frame]))
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      offset += bytesPerSample
    }
  }

  return new Blob([wav], { type: "audio/wav" })
}

export function applyListeningPlaybackRate(audio: HTMLAudioElement, rate: number) {
  audio.defaultPlaybackRate = rate
  audio.playbackRate = rate
  audio.preservesPitch = true
}

export function playPreparedAudio(audio: HTMLAudioElement, signal: AbortSignal): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let settled = false
    const cleanup = () => {
      audio.removeEventListener("ended", onEnded)
      audio.removeEventListener("error", onError)
      signal.removeEventListener("abort", onAbort)
    }
    const finish = (error?: Error) => {
      if (settled) return
      settled = true
      cleanup()
      if (error) reject(error)
      else resolve()
    }
    const onEnded = () => finish()
    const onError = () => finish(new Error("Audio percakapan gagal diputar."))
    const onAbort = () => {
      audio.pause()
      finish()
    }

    audio.addEventListener("ended", onEnded, { once: true })
    audio.addEventListener("error", onError, { once: true })
    signal.addEventListener("abort", onAbort, { once: true })
    if (signal.aborted) {
      onAbort()
      return
    }
    void audio.play().catch(error => {
      finish(error instanceof Error ? error : new Error("Audio percakapan gagal diputar."))
    })
  })
}

// Buang hening di awal/akhir klip Edge TTS supaya jeda antar pembicara pendek.
export function trimSilence(context: AudioContext, clip: AudioBuffer) {
  const threshold = 0.008
  const padding = Math.round(clip.sampleRate * 0.04) // sisakan 40 ms
  const data = clip.getChannelData(0)
  let start = 0
  let end = data.length - 1
  while (start < end && Math.abs(data[start]) < threshold) start++
  while (end > start && Math.abs(data[end]) < threshold) end--
  start = Math.max(0, start - padding)
  end = Math.min(data.length, end + padding + 1)

  const trimmed = context.createBuffer(clip.numberOfChannels, end - start, clip.sampleRate)
  for (let channel = 0; channel < clip.numberOfChannels; channel++) {
    trimmed.getChannelData(channel).set(clip.getChannelData(channel).subarray(start, end))
  }
  return trimmed
}

export function getDialogueAudioLines(question: ListeningQuestion): DialogueAudioLine[] {
  const speakerVoices = new Map(question.question_json.speakers.map(speaker => [speaker.id, VOICES[speaker.voice_code] ?? VOICES.A]))
  const lines = question.question_json.dialogue
    .map(line => ({ speakerId: line.speaker_id, text: line.hanzi.trim(), voice: speakerVoices.get(line.speaker_id) ?? VOICES.A, pauseAfterMs: line.pause_after_ms ?? 80 }))
    .filter(line => line.text.length > 0)
  const prompt = question.question_json.prompt
  if (prompt.hanzi.trim()) {
    if (lines.length > 0) lines[lines.length - 1].pauseAfterMs = Math.max(lines[lines.length - 1].pauseAfterMs, 350)
    lines.push({ speakerId: NARRATOR_SPEAKER_ID, text: prompt.hanzi.trim(), voice: VOICES[prompt.voice_code] ?? VOICES.E, pauseAfterMs: 0 })
  }
  return lines
}

export function waitForAudioPause(durationMs: number, signal: AbortSignal): Promise<void> {
  return new Promise(resolve => {
    const finish = () => {
      window.clearTimeout(timeout)
      signal.removeEventListener("abort", finish)
      resolve()
    }
    const timeout = window.setTimeout(finish, durationMs)
    signal.addEventListener("abort", finish, { once: true })
    if (signal.aborted) finish()
  })
}

export function isSessionData(value: unknown): value is SessionData {
  if (!value || typeof value !== "object") return false
  const data = value as Partial<SessionData>
  return Boolean(data.set?.id && Array.isArray(data.questions) && data.questions.length === 10 && typeof data.answer_session_token === "string")
}

export function readSavedProgress(raw: string | null, questions: ListeningQuestion[]): SavedListeningProgress | null {
  if (!raw) return null
  try {
    const value = JSON.parse(raw) as Partial<SavedListeningProgress>
    if (value.version !== 1 || !Number.isInteger(value.index) || !value.answers || typeof value.answers !== "object") return null
    const questionById = new Map(questions.map(question => [question.id, question]))
    const answers: Record<string, SavedAnswer> = {}
    for (const [questionId, candidate] of Object.entries(value.answers)) {
      const question = questionById.get(questionId)
      if (!question || !candidate || typeof candidate !== "object") continue
      const savedAnswer = candidate as Partial<SavedAnswer>
      if (typeof savedAnswer.choiceKey !== "string" || !question.choices.some(item => item.key === savedAnswer.choiceKey)) continue
      let checked: CheckedAnswer | null = null
      if (savedAnswer.checked && typeof savedAnswer.checked === "object" && typeof savedAnswer.checked.correct === "boolean") {
        const correctKey = typeof savedAnswer.checked.correctKey === "string" && question.choices.some(item => item.key === savedAnswer.checked?.correctKey)
          ? savedAnswer.checked.correctKey
          : null
        checked = {
          correct: savedAnswer.checked.correct,
          correctKey,
          explanation: typeof savedAnswer.checked.explanation === "string" ? savedAnswer.checked.explanation : null,
        }
      }
      answers[questionId] = { choiceKey: savedAnswer.choiceKey, checked }
    }
    return {
      version: 1,
      index: Math.max(0, Math.min(questions.length - 1, value.index as number)),
      answers,
      finished: value.finished === true,
    }
  } catch {
    return null
  }
}

export function computeListeningStreak(
  questions: ListeningQuestion[],
  answersByQuestion: Record<string, SavedAnswer>,
  currentIndex: number,
): number {
  let streak = 0
  for (let i = currentIndex; i >= 0; i--) {
    const q = questions[i]
    const ans = q ? answersByQuestion[q.id]?.checked : undefined
    if (!ans) continue
    if (ans.correct) streak += 1
    else break
  }
  return streak
}
