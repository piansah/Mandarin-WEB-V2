"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Check, CircleAlert, Eye, EyeOff, Languages, LoaderCircle, Play, RotateCcw, Square, Volume2, X, LogIn } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PracticeHeader } from "@/components/practice-header"
import { PageLoader } from "@/components/page-loader"
import { SessionResultCard } from "@/components/session-result-card"
import { extractHskLevel } from "@/lib/forum"
import { playCorrectSfx, playWrongSfx } from "@/lib/answer-sfx"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"
import { TonePinyin } from "@/components/tone-pinyin"
import { getListeningCharacterProfile, getMentionedListeningCharacters } from "@/lib/listening-characters"
import { playErrorSound, playQuizCorrectSound } from "@/lib/audio-fx"
import { cancelTTS, speakParagraph } from "@/lib/tts"
import { createClient, getClientUserId } from "@/lib/supabase/browser"
import { saveUserScore } from "@/lib/user-scores"
import { useGuest } from "@/contexts/guest-context"

type VoiceCode = "A" | "B" | "C" | "D" | "E" | "F"
type Speaker = { id: string; label: string; pinyin: string; voice_code: VoiceCode; avatar: string }
type DialogueLine = {
  speaker_id: string
  hanzi: string
  pinyin: string
  translation_id: string
  pause_after_ms?: number
}
type NarratorPrompt = { hanzi: string; pinyin: string; translation_id: string; voice_code: VoiceCode }
type QuestionJson = { speakers: Speaker[]; dialogue: DialogueLine[]; prompt: NarratorPrompt }
type DialoguePlaybackTiming = { speakerId: string; start: number; end: number }
type CachedDialogueAudio = { url: string; timings: DialoguePlaybackTiming[] }
type DialogueAudioLine = { speakerId: string; text: string; voice: string; pauseAfterMs: number }
type DialogueClipPreparation = { lines: DialogueAudioLine[]; clips: Promise<AudioBuffer>[] }
type Choice = { key: string; hanzi?: string; pinyin?: string; translation_id?: string }
type ListeningQuestion = {
  id: string
  question_index: number
  question_json: QuestionJson
  choices: Choice[]
}
type ListeningSet = { id: string; title: string; description: string | null; topic: string | null; level?: string | null; hsk_level: number | null }
type SessionData = { set: ListeningSet; questions: ListeningQuestion[]; answer_session_token: string }
type CheckedAnswer = { correct: boolean; correctKey: string | null; explanation: string | null }
type SavedAnswer = { choiceKey: string; checked: CheckedAnswer | null }
type SavedListeningProgress = { version: 1; index: number; answers: Record<string, SavedAnswer>; finished: boolean }

const VOICES: Record<VoiceCode, string> = {
  A: "zh-CN-YunxiNeural",
  B: "zh-CN-XiaoxiaoNeural",
  C: "zh-CN-YunyangNeural",
  D: "zh-CN-XiaoyiNeural",
  E: "zh-CN-YunjianNeural",
  F: "zh-CN-XiaoxuanNeural",
}
const SPEEDS = [
  { rate: 0.9, display: "1×", label: "Normal" },
  { rate: 0.75, display: "0,75×", label: "Pelan" },
  { rate: 0.5, display: "0,5×", label: "Lambat" },
]
const NARRATOR_SPEAKER_ID = "__narrator__"

function audioBufferToWav(buffer: AudioBuffer) {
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

function applyListeningPlaybackRate(audio: HTMLAudioElement, rate: number) {
  audio.defaultPlaybackRate = rate
  audio.playbackRate = rate
  audio.preservesPitch = true
}

function playPreparedAudio(audio: HTMLAudioElement, signal: AbortSignal): Promise<void> {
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
function trimSilence(context: AudioContext, clip: AudioBuffer) {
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

function getDialogueAudioLines(question: ListeningQuestion): DialogueAudioLine[] {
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

function waitForAudioPause(durationMs: number, signal: AbortSignal): Promise<void> {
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

function isSessionData(value: unknown): value is SessionData {
  if (!value || typeof value !== "object") return false
  const data = value as Partial<SessionData>
  return Boolean(data.set?.id && Array.isArray(data.questions) && data.questions.length === 10 && typeof data.answer_session_token === "string")
}

function readSavedProgress(raw: string | null, questions: ListeningQuestion[]): SavedListeningProgress | null {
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

function renderProfileText(text: string): React.ReactNode {
  const pattern = /([\u4e00-\u9fff]+)\s*[–-]\s*([A-Za-zÀ-ÖØ-öø-ÿāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+(?:\s+[A-Za-zÀ-ÖØ-öø-ÿāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+)*)/g
  const parts: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    const hanzi = match[1]
    const pinyin = match[2]
    parts.push(
      <React.Fragment key={`${match.index}-${hanzi}`}>
        {hanzi} – <TonePinyin text={pinyin} className="font-medium" />
      </React.Fragment>
    )
    lastIndex = pattern.lastIndex
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }
  return parts.length > 0 ? parts : text
}

export function ListeningPracticeSession() {
  const params = useParams<{ id: string }>()
  const setId = params.id
  const { isGuest } = useGuest()
  const [data, setData] = React.useState<SessionData | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [guestLocked, setGuestLocked] = React.useState(false)
  const [index, setIndex] = React.useState(0)
  const [choice, setChoice] = React.useState<string | null>(null)
  const [checked, setChecked] = React.useState<CheckedAnswer | null>(null)
  const [correctCount, setCorrectCount] = React.useState(0)
  const [answersByQuestion, setAnswersByQuestion] = React.useState<Record<string, SavedAnswer>>({})
  const [progressRestored, setProgressRestored] = React.useState(false)
  const [checking, setChecking] = React.useState(false)
  const [showPinyin, setShowPinyin] = React.useState(false)
  const [showMeaning, setShowMeaning] = React.useState(false)
  const [answerHintStep, setAnswerHintStep] = React.useState(0)
  const [transcriptVisible, setTranscriptVisible] = React.useState(false)
  const [rate, setRate] = React.useState(SPEEDS[0].rate)
  const [isSpeaking, setIsSpeaking] = React.useState(false)
  const [activeTtsTarget, setActiveTtsTarget] = React.useState<string | null>(null)
  const [activeSpeakerId, setActiveSpeakerId] = React.useState<string | null>(null)
  const [selectedSpeaker, setSelectedSpeaker] = React.useState<Speaker | null>(null)
  const [isPreparingAudio, setIsPreparingAudio] = React.useState(false)
  const [audioError, setAudioError] = React.useState<string | null>(null)
  const [savingScore, setSavingScore] = React.useState(false)
  const [scoreError, setScoreError] = React.useState<string | null>(null)
  const [xpEarned, setXpEarned] = React.useState<number | null>(null)
  const [savedScore, setSavedScore] = React.useState<number | null>(null)
  const [finished, setFinished] = React.useState(false)
  const playbackRun = React.useRef(0)
  const playbackAbortRef = React.useRef<AbortController | null>(null)
  const dialogueWarmupAbortRef = React.useRef<AbortController | null>(null)
  const answerSpeechTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const audioContextRef = React.useRef<AudioContext | null>(null)
  const audioRef = React.useRef<HTMLAudioElement | null>(null)
  const dialogueAudioCacheRef = React.useRef(new Map<string, CachedDialogueAudio>())
  const dialoguePreparationRef = React.useRef(new Map<string, Promise<CachedDialogueAudio>>())
  const dialogueClipPreparationRef = React.useRef(new Map<string, DialogueClipPreparation>())
  const rateRef = React.useRef(rate)
  const ttsRunRef = React.useRef(0)

  React.useEffect(() => {
    let active = true
    setProgressRestored(false)
    setLoading(true)
    setLoadError(null)
    setGuestLocked(false)
    setData(null)
    setIndex(0)
    setChoice(null)
    setChecked(null)
    setCorrectCount(0)
    setAnswersByQuestion({})
    setSavedScore(null)
    setFinished(false)
    setAnswerHintStep(0)
    fetch(`/api/listening/sets/${encodeURIComponent(setId)}`, { cache: "no-store" })
      .then(async response => {
        const result = await response.json().catch(() => null)
        if (response.status === 401 || result?.code === "GUEST_LOCKED") {
          if (active) setGuestLocked(true)
          return
        }
        if (!response.ok) throw new Error(result?.error ?? "Sesi gagal dimuat.")
        if (!isSessionData(result)) throw new Error("Format Sesi Latihan tidak valid.")
        let stored: SavedListeningProgress | null = null
        try {
          stored = readSavedProgress(window.localStorage.getItem(`listening_practice:${setId}`), result.questions)
        } catch {
          stored = null
        }
        // Fallback ke skor DB jika localStorage kosong atau selesai tanpa detail jawaban (mis. buka dari perangkat lain).
        let dbCompleted: { score: number; correctCount: number } | null = null
        if (!stored || (stored.finished && Object.keys(stored.answers).length === 0)) {
          try {
            const supa = createClient()
            const userId = await getClientUserId(supa)
            if (userId) {
              const { data: scoreRow } = await supa
                .from("user_scores")
                .select("score, meta")
                .eq("user_id", userId)
                .eq("type", "listening_session")
                .eq("key", `set:${setId}`)
                .maybeSingle()
              if (scoreRow && typeof scoreRow.score === "number") {
                const meta = scoreRow.meta && typeof scoreRow.meta === "object"
                  ? (scoreRow.meta as Record<string, unknown>)
                  : null
                const metaCorrect = typeof meta?.correct_count === "number" && Number.isFinite(meta.correct_count)
                  ? meta.correct_count
                  : Math.round((scoreRow.score / 100) * result.questions.length)
                dbCompleted = { score: scoreRow.score, correctCount: metaCorrect }
              }
            }
          } catch {
            dbCompleted = null
          }
        }
        if (active) {
          if (dbCompleted) {
            setIndex(0)
            setAnswersByQuestion({})
            setChoice(null)
            setChecked(null)
            setCorrectCount(dbCompleted.correctCount)
            setSavedScore(dbCompleted.score)
            setFinished(true)
          } else {
            const restoredIndex = stored?.index ?? 0
            const currentQuestion = result.questions[restoredIndex]
            const currentAnswer = currentQuestion ? stored?.answers[currentQuestion.id] : undefined
            const restoredAnswers = stored?.answers ?? {}
            setIndex(restoredIndex)
            setAnswersByQuestion(restoredAnswers)
            setChoice(currentAnswer?.choiceKey ?? null)
            setChecked(currentAnswer?.checked ?? null)
            setCorrectCount(Object.values(restoredAnswers).filter(answer => answer.checked?.correct).length)
            setFinished(stored?.finished ?? false)
          }
          setData(result)
          setProgressRestored(true)
        }
      })
      .catch(error => { if (active) setLoadError(error instanceof Error ? error.message : "Sesi gagal dimuat.") })
      .finally(() => { if (active) setLoading(false) })
    return () => {
      active = false
      playbackRun.current += 1
      playbackAbortRef.current?.abort()
      dialogueWarmupAbortRef.current?.abort()
      audioRef.current?.pause()
      audioRef.current = null
      for (const cachedAudio of dialogueAudioCacheRef.current.values()) URL.revokeObjectURL(cachedAudio.url)
      dialogueAudioCacheRef.current.clear()
      dialogueClipPreparationRef.current.clear()
      if (answerSpeechTimeoutRef.current) clearTimeout(answerSpeechTimeoutRef.current)
      void audioContextRef.current?.close().catch(() => undefined)
      cancelTTS()
    }
  }, [setId])

  React.useEffect(() => {
    if (!data || data.set.id !== setId || !progressRestored) return
    const progress: SavedListeningProgress = { version: 1, index, answers: answersByQuestion, finished }
    const saveProgress = () => {
      try {
        window.localStorage.setItem(`listening_practice:${setId}`, JSON.stringify(progress))
      } catch {
        // Session remains usable if browser storage is unavailable or full.
      }
    }
    saveProgress()
    window.addEventListener("pagehide", saveProgress)
    return () => window.removeEventListener("pagehide", saveProgress)
  }, [answersByQuestion, data, finished, index, progressRestored, setId])

  const question = data?.questions[index]
  const total = data?.questions.length ?? 10

  function stopDialoguePlayback(keepWarmup = false) {
    playbackRun.current += 1
    playbackAbortRef.current?.abort()
    playbackAbortRef.current = null
    if (!keepWarmup) {
      dialogueWarmupAbortRef.current?.abort()
      dialogueWarmupAbortRef.current = null
      if (question) {
        dialoguePreparationRef.current.delete(question.id)
        dialogueClipPreparationRef.current.delete(question.id)
      }
    }
    cancelTTS()
    audioRef.current?.pause()
    if (audioRef.current) audioRef.current.currentTime = 0
    audioRef.current = null
    setIsSpeaking(false)
    setIsPreparingAudio(false)
    setActiveSpeakerId(null)
  }

  function cancelPendingAnswerSpeech() {
    if (answerSpeechTimeoutRef.current) clearTimeout(answerSpeechTimeoutRef.current)
    answerSpeechTimeoutRef.current = null
  }

  function queueAnswerSpeech(text: string, voice: string, delayMs: number) {
    cancelPendingAnswerSpeech()
    if (!text.trim()) return
    const targetGroup = question?.id ? `listening/${setId}/${question.id}` : undefined
    answerSpeechTimeoutRef.current = setTimeout(() => {
      answerSpeechTimeoutRef.current = null
      void speakParagraph(text, 1, undefined, undefined, voice, targetGroup).catch(error => {
        console.warn("Listening answer TTS failed:", error)
      })
    }, delayMs)
  }

  function cacheDialogueAudio(questionId: string, cachedAudio: CachedDialogueAudio) {
    const existing = dialogueAudioCacheRef.current.get(questionId)
    if (existing && existing.url !== cachedAudio.url) URL.revokeObjectURL(existing.url)
    dialogueAudioCacheRef.current.delete(questionId)
    dialogueAudioCacheRef.current.set(questionId, cachedAudio)

    while (dialogueAudioCacheRef.current.size > 2) {
      const oldestKey = dialogueAudioCacheRef.current.keys().next().value
      const oldestAudio = oldestKey ? dialogueAudioCacheRef.current.get(oldestKey) : undefined
      if (!oldestKey || !oldestAudio) break
      URL.revokeObjectURL(oldestAudio.url)
      dialogueAudioCacheRef.current.delete(oldestKey)
      dialogueClipPreparationRef.current.delete(oldestKey)
    }
    dialogueClipPreparationRef.current.delete(questionId)
  }

  async function prepareDialogueAudio(questionToPrepare: ListeningQuestion, context: AudioContext, signal: AbortSignal): Promise<CachedDialogueAudio> {
    const lines = getDialogueAudioLines(questionToPrepare)
    if (lines.length === 0) throw new Error("Percakapan ini belum memiliki teks untuk diputar.")

    // Preload each turn with its assigned speaker voice and assemble one cached
    // audio file so playback can start immediately after the user taps play.
    // Jeda antar request hanya perlu kalau audio sebelumnya disintesis Edge.
    let needsGap = false
    const prepareLine = async (line: DialogueAudioLine, lineIndex: number) => {
      let retryAfterMs = 0
      const maxAttempts = 4
      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        if (attempt > 0) {
          await waitForAudioPause(Math.min(Math.max(2500 * attempt, retryAfterMs), 15_000), signal)
        } else if (lineIndex > 0 && needsGap) {
          await new Promise(resolve => setTimeout(resolve, 250))
        }
        const response = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: line.text,
            voice: line.voice,
            group: `listening/${setId}/${questionToPrepare.id}`,
            clientId: `listening-${setId}-${questionToPrepare.id}-warm-${lineIndex}-${Date.now()}`,
            requestId: 1,
            progressive: false,
            allowAlternateVoice: false,
          }),
          signal,
        })
        if (response.status === 429 && attempt < maxAttempts - 1) {
          retryAfterMs = Number(response.headers.get("Retry-After") ?? 0) * 1000
          continue
        }
        if (!response.ok || response.status === 204) {
          const result = await response.json().catch(() => null)
          throw new Error(result?.error ?? "Audio percakapan gagal disiapkan.")
        }
        needsGap = response.headers.get("X-TTS-Source") !== "storage"
        const encoded = await response.arrayBuffer()
        return trimSilence(context, await context.decodeAudioData(encoded))
      }
      throw new Error("Audio percakapan gagal disiapkan.")
    }
    // The TTS service synthesizes one voice at a time. Keep the first line at
    // the head of that queue so the user hears speech as soon as it is ready.
    const clipPromises: Promise<AudioBuffer>[] = []
    for (const [lineIndex, line] of lines.entries()) {
      const previousClip = clipPromises[lineIndex - 1]
      clipPromises.push(previousClip
        ? previousClip.then(() => prepareLine(line, lineIndex))
        : prepareLine(line, lineIndex))
    }
    dialogueClipPreparationRef.current.set(questionToPrepare.id, { lines, clips: clipPromises })
    const clips = await Promise.all(clipPromises)

    if (signal.aborted) throw new DOMException("Audio preload dibatalkan.", "AbortError")
    const channelCount = Math.max(1, ...clips.map(clip => clip.numberOfChannels))
    const gapSamplesByLine = lines.map(line => Math.round(context.sampleRate * line.pauseAfterMs / 1000))
    const frameCount = clips.reduce((totalFrames, clip, lineIndex) => totalFrames + clip.length + (lineIndex < clips.length - 1 ? gapSamplesByLine[lineIndex] : 0), 0)
    const buffer = context.createBuffer(channelCount, frameCount, context.sampleRate)
    let offset = 0
    const lineTimings: DialoguePlaybackTiming[] = []
    for (const [lineIndex, clip] of clips.entries()) {
      const start = offset / context.sampleRate
      for (let channel = 0; channel < channelCount; channel += 1) {
        const input = clip.getChannelData(Math.min(channel, clip.numberOfChannels - 1))
        buffer.getChannelData(channel).set(input, offset)
      }
      offset += clip.length
      lineTimings.push({ speakerId: lines[lineIndex].speakerId, start, end: offset / context.sampleRate })
      if (lineIndex < clips.length - 1) offset += gapSamplesByLine[lineIndex]
    }
    return { url: URL.createObjectURL(audioBufferToWav(buffer)), timings: lineTimings }
  }

  function getPreparedDialogueAudio(questionToPrepare: ListeningQuestion, context: AudioContext, signal: AbortSignal) {
    const cached = dialogueAudioCacheRef.current.get(questionToPrepare.id)
    if (cached) return Promise.resolve(cached)

    const existingPreparation = dialoguePreparationRef.current.get(questionToPrepare.id)
    if (existingPreparation) return existingPreparation

    const preparation = prepareDialogueAudio(questionToPrepare, context, signal)
    dialoguePreparationRef.current.set(questionToPrepare.id, preparation)
    const clipEntry = dialogueClipPreparationRef.current.get(questionToPrepare.id)
    void preparation.then(cachedAudio => {
      cacheDialogueAudio(questionToPrepare.id, cachedAudio)
    }).catch(() => {
      // Buang persiapan yang gagal supaya tombol play bisa mencoba lagi.
      if (dialogueClipPreparationRef.current.get(questionToPrepare.id) === clipEntry) {
        dialogueClipPreparationRef.current.delete(questionToPrepare.id)
      }
    }).finally(() => {
      if (dialoguePreparationRef.current.get(questionToPrepare.id) === preparation) {
        dialoguePreparationRef.current.delete(questionToPrepare.id)
      }
    })
    return preparation
  }

  React.useEffect(() => {
    if (!question) return
    const AudioContextClass = window.AudioContext
    if (!AudioContextClass) return

    const controller = new AbortController()
    dialogueWarmupAbortRef.current = controller
    let context = audioContextRef.current
    if (!context || context.state === "closed") {
      context = new AudioContextClass()
      audioContextRef.current = context
    }
    void getPreparedDialogueAudio(question, context, controller.signal).catch(() => {
      // Background warmup is best-effort; playDialogue can retry and surface errors.
    })
    return () => {
      controller.abort()
      if (dialogueWarmupAbortRef.current === controller) dialogueWarmupAbortRef.current = null
      dialoguePreparationRef.current.delete(question.id)
      dialogueClipPreparationRef.current.delete(question.id)
    }
  }, [data, index, setId])

  function selectPlaybackRate(nextRate: number) {
    rateRef.current = nextRate
    const audio = audioRef.current
    if (audio) applyListeningPlaybackRate(audio, nextRate)
    setRate(nextRate)
  }

  async function playDialogue() {
    if (!question) return
    if (isSpeaking) {
      stopDialoguePlayback(true)
      return
    }
    const run = ++playbackRun.current
    cancelPendingAnswerSpeech()
    cancelTTS()
    const controller = new AbortController()
    playbackAbortRef.current = controller
    setIsSpeaking(true)
    setIsPreparingAudio(true)
    setActiveSpeakerId(null)
    setAudioError(null)
    try {
      const AudioContextClass = window.AudioContext
      if (!AudioContextClass) throw new Error("Peramban ini belum mendukung pemutaran audio latihan.")
      let context = audioContextRef.current
      if (!context || context.state === "closed") {
        context = new AudioContextClass()
        audioContextRef.current = context
      }
      await context.resume()

      const cachedAudio = dialogueAudioCacheRef.current.get(question.id)
      if (!cachedAudio) {
        // The warmup fetches all speaker turns in parallel. Start playback as
        // soon as turn one is ready instead of waiting for the stitched file.
        let preparation = dialogueClipPreparationRef.current.get(question.id)
        if (!preparation) {
          const warmup = new AbortController()
          dialogueWarmupAbortRef.current = warmup
          void getPreparedDialogueAudio(question, context, warmup.signal).catch(() => { })
          preparation = dialogueClipPreparationRef.current.get(question.id)
        }
        if (!preparation) throw new Error("Audio percakapan belum dapat disiapkan.")

        for (const [lineIndex, line] of preparation.lines.entries()) {
          if (controller.signal.aborted || playbackRun.current !== run) return
          const clip = await preparation.clips[lineIndex]
          if (controller.signal.aborted || playbackRun.current !== run) return
          setActiveSpeakerId(line.speakerId)
          if (lineIndex === 0) setIsPreparingAudio(false)

          const clipUrl = URL.createObjectURL(audioBufferToWav(clip))
          const clipAudio = new Audio(clipUrl)
          applyListeningPlaybackRate(clipAudio, rateRef.current)
          clipAudio.addEventListener("loadedmetadata", () => applyListeningPlaybackRate(clipAudio, rateRef.current), { once: true })
          clipAudio.addEventListener("playing", () => applyListeningPlaybackRate(clipAudio, rateRef.current), { once: true })
          audioRef.current = clipAudio
          try {
            await playPreparedAudio(clipAudio, controller.signal)
          } finally {
            if (audioRef.current === clipAudio) audioRef.current = null
            clipAudio.pause()
            URL.revokeObjectURL(clipUrl)
          }

          if (controller.signal.aborted || playbackRun.current !== run) return
          if (lineIndex < preparation.lines.length - 1 && line.pauseAfterMs > 0) {
            await waitForAudioPause(line.pauseAfterMs, controller.signal)
          }
        }
        setActiveSpeakerId(null)
        return
      }

      if (controller.signal.aborted || playbackRun.current !== run) return

      const readyAudio = cachedAudio
      const audio = new Audio(readyAudio.url)
      applyListeningPlaybackRate(audio, rateRef.current)
      audio.addEventListener("loadedmetadata", () => applyListeningPlaybackRate(audio, rateRef.current), { once: true })
      audio.addEventListener("playing", () => applyListeningPlaybackRate(audio, rateRef.current), { once: true })
      audioRef.current = audio
      setIsPreparingAudio(false)
      await new Promise<void>((resolve, reject) => {
        const lineTimings = readyAudio.timings
        let animationFrameId = 0
        const updateActiveSpeaker = () => {
          if (audioRef.current !== audio || playbackRun.current !== run || audio.paused) return
          const line = lineTimings.find(timing => audio.currentTime >= timing.start && audio.currentTime < timing.end)
          setActiveSpeakerId(current => current === (line?.speakerId ?? null) ? current : line?.speakerId ?? null)
          animationFrameId = window.requestAnimationFrame(updateActiveSpeaker)
        }
        const finish = () => {
          window.cancelAnimationFrame(animationFrameId)
          audio.removeEventListener("ended", finish)
          audio.removeEventListener("pause", finish)
          audio.removeEventListener("play", updateActiveSpeaker)
          if (playbackRun.current === run) setActiveSpeakerId(null)
          resolve()
        }
        audio.addEventListener("ended", finish, { once: true })
        audio.addEventListener("pause", finish, { once: true })
        audio.addEventListener("play", updateActiveSpeaker)
        updateActiveSpeaker()
        void audio.play().catch(error => {
          reject(error)
          finish()
        })
      })
    } catch (error) {
      const errorName = typeof error === "object" && error !== null && "name" in error ? error.name : null
      const errorMessage = error instanceof Error ? error.message : String(error)
      const isAbortError = errorName === "AbortError" || /signal is aborted without reason/i.test(errorMessage)
      if (playbackRun.current === run && !controller.signal.aborted && !isAbortError) {
        setAudioError(error instanceof Error ? error.message : "Audio percakapan gagal diputar.")
      }
    } finally {
      if (playbackRun.current === run) {
        if (playbackAbortRef.current === controller) playbackAbortRef.current = null
        setIsPreparingAudio(false)
        setIsSpeaking(false)
      }
    }
  }

  async function checkAnswer() {
    const answerSessionToken = data?.answer_session_token
    if (!question || !choice || !answerSessionToken || checked || checking) return
    stopDialoguePlayback(true)
    cancelPendingAnswerSpeech()
    cancelTTS()
    setChecking(true)
    setScoreError(null)
    try {
      const response = await fetch(`/api/listening/sets/${encodeURIComponent(setId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question_id: question.id, choice_key: choice, answer_session_token: answerSessionToken }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.error ?? "Jawaban belum dapat diperiksa.")
      const nextCorrectCount = correctCount + (result.is_correct ? 1 : 0)
      const checkedResult: CheckedAnswer = {
        correct: Boolean(result.is_correct),
        correctKey: typeof result.correct_key === "string" ? result.correct_key : null,
        explanation: typeof result.explanation_id === "string" ? result.explanation_id : null,
      }
      if (checkedResult.correct) playQuizCorrectSound()
      else playErrorSound()
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        navigator.vibrate?.(checkedResult.correct ? 32 : [45, 35, 45])
      }
      const answerToRead = question.choices.find(item => item.key === (checkedResult.correctKey ?? choice))
      queueAnswerSpeech(
        answerToRead?.hanzi ?? "",
        VOICES[question.question_json.prompt.voice_code] ?? VOICES.E,
        checkedResult.correct ? 850 : 400,
      )
      setChecked(checkedResult)
      setAnswersByQuestion(current => ({ ...current, [question.id]: { choiceKey: choice, checked: checkedResult } }))
      setCorrectCount(nextCorrectCount)
      if (index === total - 1 && !isGuest) {
        setSavingScore(true)
        void saveUserScore("listening_session", `set:${setId}`, Math.round(nextCorrectCount / total * 100), {
          correct_count: nextCorrectCount,
          question_count: total,
        }).then(saved => {
          if (saved.error) setScoreError("Skor sesi belum tersimpan. Progres jawaban tetap terlihat.")
          else if (typeof saved.xpEarned === "number") setXpEarned(saved.xpEarned)
        }).catch(() => {
          setScoreError("Skor sesi belum tersimpan. Progres jawaban tetap terlihat.")
        }).finally(() => setSavingScore(false))
      }
    } catch (error) {
      setScoreError(error instanceof Error ? error.message : "Jawaban belum dapat diperiksa.")
    } finally {
      setChecking(false)
    }
  }

  function selectChoice(nextChoice: string) {
    if (!question || checked) return
    setChoice(nextChoice)
    setAnswersByQuestion(current => ({ ...current, [question.id]: { choiceKey: nextChoice, checked: null } }))
  }

  function speakListeningText(text: string, voice: string, target: string) {
    if (!text.trim()) return
    stopDialoguePlayback(true)
    cancelPendingAnswerSpeech()
    const run = ++ttsRunRef.current
    setActiveTtsTarget(target)
    void speakParagraph(
      text,
      rateRef.current,
      undefined,
      undefined,
      voice,
      question?.id ? `listening/${setId}/${question.id}` : undefined,
    ).catch(error => {
      console.warn("Listening TTS failed:", error)
    }).finally(() => {
      if (ttsRunRef.current === run) setActiveTtsTarget(null)
    })
  }

  function nextQuestion() {
    if (index === total - 1) {
      stopDialoguePlayback()
      setFinished(true)
      return
    }
    stopDialoguePlayback()
    cancelPendingAnswerSpeech()
    cancelTTS()
    const nextQuestion = data?.questions[index + 1]
    const savedAnswer = nextQuestion ? answersByQuestion[nextQuestion.id] : undefined
    setIndex(current => current + 1)
    setChoice(savedAnswer?.choiceKey ?? null)
    setChecked(savedAnswer?.checked ?? null)
    setShowPinyin(false)
    setShowMeaning(false)
    setAnswerHintStep(0)
    setTranscriptVisible(false)
  }

  function previousQuestion() {
    if (!data || index === 0) return
    stopDialoguePlayback()
    cancelPendingAnswerSpeech()
    cancelTTS()
    const previous = data.questions[index - 1]
    const savedAnswer = answersByQuestion[previous.id]
    setIndex(current => current - 1)
    setChoice(savedAnswer?.choiceKey ?? null)
    setChecked(savedAnswer?.checked ?? null)
    setShowPinyin(false)
    setShowMeaning(false)
    setAnswerHintStep(0)
    setTranscriptVisible(false)
  }

  function restartSession() {
    stopDialoguePlayback()
    cancelPendingAnswerSpeech()
    cancelTTS()
    setIndex(0)
    setChoice(null)
    setChecked(null)
    setCorrectCount(0)
    setAnswersByQuestion({})
    setShowPinyin(false)
    setShowMeaning(false)
    setAnswerHintStep(0)
    setTranscriptVisible(false)
    setSavingScore(false)
    setScoreError(null)
    setSavedScore(null)
    setFinished(false)
  }

  if (loading) return <PageLoader />

  if (guestLocked) {
    return (
      <GuestLoginPrompt
        mode="locked"
        description="Tanpa akun, kamu bisa mencoba 3 sesi mendengarkan pertama HSK 1. Masuk gratis untuk membuka semua sesi dan menyimpan skormu."
        backHref="/dashboard/latihan-mendengar"
      />
    )
  }

  if (loadError || !data) return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4 sm:p-6">
      <Link href="/dashboard/latihan-mendengar" className={buttonVariants({ variant: "ghost", className: "w-fit" })}><ArrowLeft className="size-4" /> Kembali ke paket</Link>
      <Card><CardContent className="flex flex-col items-center gap-3 py-12 text-center">
        <CircleAlert className="size-8 text-destructive" />
        <p className="font-semibold">Latihan belum dapat dimulai</p>
        <p className="max-w-lg text-sm text-muted-foreground">{loadError ?? "Paket tidak tersedia."}</p>
      </CardContent></Card>
    </main>
  )

  if (finished && isGuest) {
    return <GuestLoginPrompt backHref="/dashboard/latihan-mendengar" />
  }

  if (!question) return null
  const score = savedScore ?? Math.round(correctCount / total * 100)
  const wrongCount = Math.max(0, total - correctCount)
  const scoreColor = score >= 80 ? "#34d399" : score >= 60 ? "#f59e0b" : "#f87171"
  const speakers = new Map(question.question_json.speakers.map((speaker, speakerIndex) => [speaker.id, { ...speaker, speakerIndex }]))
  const dialogueSpeakers = question.question_json.speakers.filter(speaker => question.question_json.dialogue.some(line => line.speaker_id === speaker.id))

  return (
    <div className="relative flex min-h-full w-full flex-col">
      {finished && (
        <SessionResultCard
          mode="overlay"
          title={score >= 80 ? "Sesi Selesai" : score >= 60 ? "Lumayan!" : "Terus Berlatih!"}
          subtitle={`${data.set.title} · ${total} soal dijawab${savingScore ? " · menyimpan…" : ""}`}
          shareMeta={{
            sessionType: "Latihan Mendengarkan",
            title: data.set.title,
            subtitle: [data.set.topic, `${total} soal dijawab`].filter(Boolean).join(" · "),
            hskLevel: data.set.hsk_level ?? extractHskLevel(data.set.level),
          }}
          xpEarned={xpEarned}
          statusNote={scoreError ? <p className="mt-1 text-xs text-destructive">{scoreError}</p> : null}
          accuracy={score}
          accuracyColor={scoreColor}
          stats={[
            { label: "Benar", value: correctCount, tone: "positive" },
            { label: "Salah", value: wrongCount, tone: "negative" },
          ]}
          actions={
            <div className="grid w-full grid-cols-2 gap-2.5">
              <Link
                href="/dashboard/latihan-mendengar"
                className={buttonVariants({ variant: "outline", className: "h-11 rounded-xl" })}
              >
                Kembali
              </Link>
              <Button type="button" className="h-11 rounded-xl" onClick={restartSession}>
                <RotateCcw className="mr-2 size-4" />
                Ulangi
              </Button>
            </div>
          }
        />
      )}
      <PracticeHeader
        title={data.set.title}
        subtitle={data.set.level ? `${data.set.level} · Soal ${index + 1} dari ${total}` : `Soal ${index + 1} dari ${total}`}
        progress={total > 0 ? Object.values(answersByQuestion).filter(a => a.checked).length / total * 100 : 0}
        rightContent={`${correctCount}/${index + 1}`}
        streakCount={(() => {
          let streak = 0
          for (let i = index; i >= 0; i--) {
            const q = data.questions[i]
            const ans = q ? answersByQuestion[q.id]?.checked : undefined
            if (!ans) continue
            if (ans.correct) streak += 1
            else break
          }
          return streak
        })()}
        lastAnswerResult={checked ? (checked.correct ? "correct" : "wrong") : null}
        showStats={false}
      />

      <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-3 sm:p-6">
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <div className="flex flex-col gap-4">
            <Card>
              <CardContent className="flex min-h-[300px] flex-col gap-5 p-4 sm:p-6">
                <div>
                  <Badge variant="secondary" className="font-medium">Menyimak</Badge>
                  <p className="mt-2 text-sm text-muted-foreground">Dengarkan audio, lalu pilih jawaban</p>
                </div>
                <div className="flex flex-1 flex-col items-center justify-center gap-5 rounded-xl border border-border/50 bg-muted/15 p-5">
                  <div className="flex items-center gap-2">
                    <Button type="button" size="icon" aria-label={isSpeaking ? "Hentikan audio" : "Putar percakapan dan pertanyaan"} onClick={() => void playDialogue()} className="size-16 !rounded-full">
                      {isPreparingAudio ? <LoaderCircle className="size-6 animate-spin" /> : isSpeaking ? <Square className="size-5 fill-current" /> : <Play className="size-6" />}
                    </Button>
                  </div>
                  <div className="flex items-center justify-center gap-2" role="group" aria-label="Kecepatan audio">
                    {SPEEDS.map(speed => (
                      <Button
                        key={speed.rate}
                        type="button"
                        size="sm"
                        variant={rate === speed.rate ? "default" : "outline"}
                        aria-label={`${speed.label}, ${speed.display}`}
                        aria-pressed={rate === speed.rate}
                        onClick={() => selectPlaybackRate(speed.rate)}
                      >
                        {speed.display}
                      </Button>
                    ))}
                  </div>
                  {dialogueSpeakers.length > 0 && (
                    <div role="group" aria-label="Suara percakapan dan narator" className="grid w-full grid-cols-2 items-center gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-center">
                      {dialogueSpeakers.map(speaker => {
                        const active = activeSpeakerId === speaker.id
                        return (
                          <div
                            key={speaker.id}
                            onClick={() => setSelectedSpeaker(speaker)}
                            aria-label={`Lihat profil ${speaker.label}${active ? ", sedang berbicara" : ""}`}
                            aria-current={active ? "true" : undefined}
                            className={`flex min-w-0 cursor-pointer flex-col items-center gap-1.5 rounded-2xl border p-2 text-center transition-colors sm:flex-row sm:gap-1 sm:rounded-full sm:py-1 sm:pl-1 sm:pr-1.5 sm:text-left ${active ? "border-primary bg-primary/10 ring-2 ring-primary/20" : "border-border bg-card/70 hover:border-primary/50 hover:bg-card"}`}
                          >
                            <Image src={speaker.avatar} alt="" aria-hidden="true" width={36} height={36} className={`size-10 shrink-0 rounded-full border object-cover sm:size-9 ${active ? "border-primary ring-2 ring-primary/30" : "border-border"}`} />
                            <span className={`inline-flex min-w-0 items-baseline gap-1 whitespace-nowrap rounded-xl border px-1.5 py-1 text-sm font-normal ${active ? "rounded-bl-sm border-primary/50 bg-primary/15 text-primary" : "border-border bg-background text-foreground"}`}>
                              <span>{speaker.label}</span>
                              {speaker.pinyin && <><span aria-hidden="true">–</span><TonePinyin text={speaker.pinyin} className="text-xs font-medium" /></>}
                            </span>
                          </div>
                        )
                      })}
                      <div
                        aria-label={`Narator${activeSpeakerId === NARRATOR_SPEAKER_ID ? ", sedang berbicara" : ""}`}
                        aria-current={activeSpeakerId === NARRATOR_SPEAKER_ID ? "true" : undefined}
                        className={`col-span-2 justify-self-center rounded-full border px-3 py-2 text-xs font-semibold transition-colors sm:col-auto ${activeSpeakerId === NARRATOR_SPEAKER_ID ? "border-primary bg-primary/10 text-primary ring-2 ring-primary/20" : "border-border bg-card/70 text-muted-foreground"}`}
                      >
                        Narator
                      </div>
                    </div>
                  )}
                  <div className="space-y-1 text-center text-xs text-muted-foreground">
                    <p>{isPreparingAudio ? "Menyiapkan suara tiap pembicara…" : "Kecepatan audio dapat dipilih kapan saja"}</p>
                    {audioError && <p role="alert" className="text-destructive">{audioError}</p>}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
                <section
                  onClick={() => speakListeningText(question.question_json.prompt.hanzi, VOICES[question.question_json.prompt.voice_code] ?? VOICES.E, `prompt:${question.id}`)}
                  className={`cursor-pointer rounded-xl border p-3 transition-colors sm:p-4 ${activeTtsTarget === `prompt:${question.id}` ? "border-primary bg-primary/15" : "border-primary/25 bg-primary/5 hover:bg-primary/10"}`}
                  aria-label="Pertanyaan, ketuk untuk memutar audio"
                  title="Ketuk untuk memutar audio pertanyaan"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium text-muted-foreground">Pertanyaan</p>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        onClick={(e) => e.stopPropagation()}
                        aria-label={
                          showPinyin && showMeaning
                            ? "Pengaturan tampilan: Pinyin dan Arti aktif"
                            : showPinyin
                              ? "Pengaturan tampilan: Pinyin aktif"
                              : showMeaning
                                ? "Pengaturan tampilan: Arti aktif"
                                : "Atur tampilan Pinyin dan Arti"
                        }
                        title="Atur tampilan Pinyin dan Arti"
                        className={buttonVariants({
                          variant: "ghost",
                          size: showPinyin || showMeaning ? "sm" : "icon",
                          className: `-mr-1 -mt-1 h-8 shrink-0 rounded-full hover:bg-primary/15 hover:text-primary aria-expanded:bg-primary/15 aria-expanded:text-primary data-popup-open:bg-primary/15 data-popup-open:text-primary ${
                            showPinyin || showMeaning
                              ? "bg-primary/15 px-2.5 text-primary hover:bg-primary/25 hover:text-primary"
                              : "size-8"
                          }`,
                        })}
                      >
                        {showPinyin && showMeaning ? (
                          <span className="text-[11px] font-bold leading-none">PY·ID</span>
                        ) : showPinyin ? (
                          <span className="text-[11px] font-bold leading-none">PY</span>
                        ) : showMeaning ? (
                          <span className="text-[11px] font-bold leading-none">ID</span>
                        ) : (
                          <Languages className="size-4" />
                        )}
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        className="w-48"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenuCheckboxItem
                          checked={showPinyin}
                          onCheckedChange={(checked) => setShowPinyin(Boolean(checked))}
                          closeOnClick={false}
                        >
                          Tampilkan Pinyin
                        </DropdownMenuCheckboxItem>
                        <DropdownMenuCheckboxItem
                          checked={showMeaning}
                          onCheckedChange={(checked) => setShowMeaning(Boolean(checked))}
                          closeOnClick={false}
                        >
                          Tampilkan Arti
                        </DropdownMenuCheckboxItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                  <p className="mt-1.5 text-lg font-normal leading-relaxed">{question.question_json.prompt.hanzi}</p>
                  {showPinyin && question.question_json.prompt.pinyin && <p className="mt-1 text-sm font-medium"><TonePinyin text={question.question_json.prompt.pinyin} /></p>}
                  {showMeaning && question.question_json.prompt.translation_id && <p className="mt-1 text-sm text-muted-foreground">{question.question_json.prompt.translation_id}</p>}
                </section>
                <fieldset disabled={Boolean(checked)} className="grid gap-2 sm:grid-cols-2">
                  <legend className="mb-2 text-sm font-semibold">Pilih jawaban</legend>
                  {question.choices.map(item => {
                    const selected = choice === item.key
                    const isCorrectChoice = Boolean(checked && item.key === checked.correctKey)
                    const isWrongSelection = Boolean(checked && !checked.correct && selected)
                    return (
                      <button key={item.key} type="button" data-bottom-accent="off" aria-pressed={selected} onClick={() => {
                        selectChoice(item.key)
                        if (item.hanzi) speakListeningText(item.hanzi, VOICES[question.question_json.prompt.voice_code] ?? VOICES.E, `choice:${question.id}:${item.key}`)
                      }}
                        title={item.hanzi ? `Pilih jawaban ${item.key} dan putar audio` : `Pilih jawaban ${item.key}`}
                        aria-invalid={isWrongSelection}
                        className={`min-h-16 rounded-xl border bg-card px-3 py-3 text-left font-normal transition-colors ${selected ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "hover:border-primary/50"} ${isCorrectChoice && !isWrongSelection ? "border-emerald-500 bg-emerald-500/10" : ""} ${isWrongSelection ? "!border-destructive !bg-destructive/10 ring-2 ring-destructive/20" : ""}`}>
                        <span className="flex items-center gap-3">
                          <span className={`flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${
                            isWrongSelection
                              ? "bg-destructive text-destructive-foreground"
                              : isCorrectChoice
                                ? "bg-emerald-500 text-white"
                                : selected
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-muted text-foreground"
                          }`}>{item.key}</span>
                          <span className="min-w-0 flex-1">
                            {item.hanzi && <span className="block text-base font-normal leading-relaxed">{item.hanzi}</span>}
                            {showPinyin && item.pinyin && <span className="mt-0.5 block text-xs font-medium"><TonePinyin text={item.pinyin} /></span>}
                            {showMeaning && item.translation_id && <span className="mt-0.5 block text-sm font-normal text-muted-foreground">{item.translation_id}</span>}
                            {!item.hanzi && item.translation_id && <span className="block text-sm">{item.translation_id}</span>}
                            {!item.hanzi && !item.translation_id && <span className="block text-sm">—</span>}
                          </span>
                          {isWrongSelection ? <X className="mt-1 size-4 shrink-0 text-destructive" /> : isCorrectChoice && <Check className="mt-1 size-4 shrink-0 text-emerald-600" />}
                        </span>
                      </button>
                    )
                  })}
                </fieldset>

                {checked && <div className={`rounded-xl border px-3 py-3 text-sm ${checked.correct ? "border-emerald-500/40 bg-emerald-500/10" : "border-destructive/40 bg-destructive/5"}`}>
                  <p className="font-medium">{checked.correct ? "Benar" : "Belum tepat"}</p>
                  {checked.explanation && <p className="mt-1 text-muted-foreground">{checked.explanation}</p>}
                </div>}
                {scoreError && <p role="alert" className="text-sm text-destructive">{scoreError}</p>}

                <div className="flex items-center justify-between gap-3">
                  <Button type="button" variant="outline" data-bottom-accent-tone="surface" disabled={index === 0 || checking} onClick={previousQuestion}>
                    <ArrowLeft className="size-4" /> Sebelumnya
                  </Button>
                  {checked ? (
                    <Button type="button" disabled={savingScore} onClick={nextQuestion}>{index === total - 1 ? "Lihat hasil" : "Soal berikutnya"} <ArrowLeft className="size-4 rotate-180" /></Button>
                  ) : (
                    <Button type="button" size="default" className="min-w-24 gap-2 px-4" disabled={!choice || checking} onClick={() => void checkAnswer()}>
                      {checking && <LoaderCircle className="size-4 animate-spin" />}
                      <span>{checking ? "Memeriksa…" : "Periksa"}</span>
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
              <div className="flex min-h-10 flex-nowrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold">Percakapan</h2>
                  <p className="text-xs text-muted-foreground">Buka setelah mencoba memahami audio</p>
                </div>
                {transcriptVisible && (
                  <div className="flex shrink-0 items-center gap-1">
                    <Button type="button" variant="ghost" size="icon" data-bottom-accent="off" className="rounded-full" aria-label="Sembunyikan percakapan" onClick={() => setTranscriptVisible(false)}>
                      <EyeOff className="size-4" />
                    </Button>
                  </div>
                )}
              </div>

              <div className={`relative overflow-hidden rounded-xl ${transcriptVisible ? "min-h-0 sm:min-h-[280px]" : "h-36 sm:h-auto sm:min-h-[280px]"}`}>
                <div
                  aria-label="Transkrip percakapan"
                  aria-hidden={!transcriptVisible}
                  className={`flex flex-col gap-3 rounded-xl bg-muted/35 p-3 transition-[filter,opacity] sm:min-h-[280px] sm:p-4 ${transcriptVisible ? "min-h-0" : "h-36 min-h-36 sm:h-auto"} ${transcriptVisible ? "" : "pointer-events-none select-none blur-md opacity-60"}`}
                >
                  {question.question_json.dialogue.map((line, lineIndex) => {
                    const speaker = speakers.get(line.speaker_id)
                    const right = Boolean(speaker && speaker.speakerIndex % 2 === 1)
                    return (
                      <div key={`${line.speaker_id}-${lineIndex}`} className={`flex items-start gap-2 ${right ? "flex-row-reverse justify-start" : "justify-start"}`}>
                        {speaker?.avatar && (
                          <Image
                            src={speaker.avatar}
                            alt=""
                            aria-hidden="true"
                            width={48}
                            height={48}
                            className="size-9 shrink-0 rounded-full border border-primary object-cover ring-1 ring-background sm:size-12"
                          />
                        )}
                        <div className={`max-w-[calc(92%_-_3.5rem)] rounded-2xl border px-3 py-2.5 sm:max-w-[calc(82%_-_3.5rem)] ${right ? "rounded-tr-sm bg-primary/10" : "rounded-tl-sm bg-card"}`}>
                          <div className="mb-1 flex items-start justify-between gap-2">
                            <span className="inline-flex min-w-0 items-baseline gap-1 whitespace-nowrap">
                              <span className="text-xs font-normal text-primary">{speaker?.label ?? "Pembicara"}</span>
                              {speaker?.pinyin && <><span className="text-xs text-muted-foreground">–</span><TonePinyin text={speaker.pinyin} className="text-xs font-medium" /></>}
                            </span>
                          </div>
                          <p className="text-base leading-relaxed sm:text-xl">{line.hanzi}</p>
                          {showPinyin && line.pinyin && <p className="mt-1 text-xs font-medium sm:text-sm"><TonePinyin text={line.pinyin} /></p>}
                          {showMeaning && line.translation_id && <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{line.translation_id}</p>}
                        </div>
                      </div>
                    )
                  })}
                </div>
                {!transcriptVisible && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl border bg-background/55 p-5 text-center backdrop-blur-sm">
                    <EyeOff className="size-6 text-muted-foreground" aria-hidden="true" />
                    <div>
                      <p className="text-sm font-semibold">Percakapan disamarkan</p>
                      <p className="mt-1 text-xs text-muted-foreground">Coba dengarkan dulu, lalu tampilkan teks jika dibutuhkan.</p>
                    </div>
                    <Button type="button" variant="ghost" size="icon" data-bottom-accent="off" className="rounded-full" aria-label="Tampilkan percakapan" title="Tampilkan percakapan" onClick={() => setTranscriptVisible(true)}>
                      <Eye className="size-4" />
                    </Button>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </main>
      <Dialog open={Boolean(selectedSpeaker)} onOpenChange={open => { if (!open) setSelectedSpeaker(null) }}>
        {selectedSpeaker && (() => {
          const profile = getListeningCharacterProfile(selectedSpeaker.label)
          return (
            <DialogContent showCloseButton={false} className="max-h-[85dvh] overflow-y-auto bg-background/50 p-4 backdrop-blur-md sm:max-w-md sm:p-6">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                data-bottom-accent="off"
                aria-label="Tutup profil"
                onClick={() => setSelectedSpeaker(null)}
                className="absolute right-3 top-3 h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </Button>
              <DialogHeader>
                <div className="flex flex-col items-center gap-3 text-center">
                  <Image
                    src={selectedSpeaker.avatar}
                    alt={selectedSpeaker.label}
                    width={128}
                    height={128}
                    className="size-28 shrink-0 rounded-full object-cover shadow-md sm:size-32"
                  />
                  <div className="min-w-0 space-y-1.5">
                    <DialogTitle className="flex flex-wrap items-baseline justify-center gap-1.5 text-xl">
                      <span>{selectedSpeaker.label}</span>
                      {(profile?.pinyin || selectedSpeaker.pinyin) && (
                        <>
                          <span aria-hidden="true" className="text-muted-foreground">–</span>
                          <TonePinyin
                            text={profile?.pinyin ?? selectedSpeaker.pinyin}
                            className="text-sm font-medium"
                          />
                        </>
                      )}
                    </DialogTitle>
                    <DialogDescription className="sr-only">
                      Profil tokoh {selectedSpeaker.label}
                    </DialogDescription>
                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      {profile ? (
                        <>
                          <Badge variant="secondary">{profile.roleBadge}</Badge>
                          <Badge variant="outline">{profile.gender}</Badge>
                          <Badge variant="outline">{profile.age} tahun</Badge>
                        </>
                      ) : (
                        <Badge variant="secondary">Pembicara</Badge>
                      )}
                    </div>
                  </div>
                </div>
              </DialogHeader>
              {profile ? (
                <div className="space-y-3 text-sm">
                  <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Asal &amp; Keluarga</p>
                    <p className="mt-1 leading-relaxed text-foreground">{renderProfileText(profile.originAndFamily)}</p>
                  </div>
                  <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                    <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hubungan dengan yang Lain</p>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4 leading-relaxed text-foreground">
                      {profile.relationships.map((relation, idx) => (
                        <li key={idx}>{renderProfileText(relation)}</li>
                      ))}
                    </ul>
                  </div>
                  {(() => {
                    const mentioned = getMentionedListeningCharacters(profile.hanzi)
                    if (mentioned.length === 0) return null
                    return (
                      <div className="space-y-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tokoh Terkait</p>
                        <div className="grid grid-cols-2 gap-2">
                          {mentioned.map(char => (
                            <div
                              key={char.label}
                              onClick={() =>
                                setSelectedSpeaker({
                                  id: char.label,
                                  label: char.label,
                                  pinyin: char.pinyin,
                                  voice_code: "A",
                                  avatar: char.avatar,
                                })
                              }
                              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border/70 bg-muted/30 p-2 transition-colors hover:border-primary/50 hover:bg-muted/50"
                            >
                              <Image
                                src={char.avatar}
                                alt={char.label}
                                width={40}
                                height={40}
                                className="size-10 shrink-0 rounded-full object-cover"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-foreground">
                                  {char.label} – <TonePinyin text={char.pinyin} className="text-xs font-medium" />
                                </p>
                                {char.roleBadge && (
                                  <p className="truncate text-xs text-muted-foreground">{char.roleBadge}</p>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )
                  })()}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Biodata detail untuk tokoh ini belum tersedia.
                </p>
              )}
            </DialogContent>
          )
        })()}
      </Dialog>
    </div>
  )
}