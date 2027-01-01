"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Check, CircleAlert, Languages, LoaderCircle, Play, RotateCcw, Square, X } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { PracticeHeader } from "@/components/practice-header"
import { PageLoader } from "@/components/page-loader"
import { SessionResultCard } from "@/components/session-result-card"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"
import { TonePinyin } from "@/components/tone-pinyin"
import { ListeningCharacterDialog } from "@/components/listening/listening-character-dialog"
import { ListeningTranscriptCard } from "@/components/listening/listening-transcript-card"
import { extractHskLevel } from "@/lib/forum"
import { playErrorSound, playQuizCorrectSound } from "@/lib/audio-fx"
import { cancelTTS, speakParagraph } from "@/lib/tts"
import { createClient, getClientUserId } from "@/lib/supabase/browser"
import { saveUserScore } from "@/lib/user-scores"
import { useGuest } from "@/contexts/guest-context"
import {
  type CachedDialogueAudio,
  type CheckedAnswer,
  type DialogueAudioLine,
  type DialogueClipPreparation,
  type DialoguePlaybackTiming,
  type ListeningQuestion,
  type SavedAnswer,
  type SavedListeningProgress,
  type SessionData,
  type Speaker,
  NARRATOR_SPEAKER_ID,
  SPEEDS,
  VOICES,
  applyListeningPlaybackRate,
  audioBufferToWav,
  computeListeningStreak,
  getDialogueAudioLines,
  isSessionData,
  playPreparedAudio,
  readSavedProgress,
  trimSilence,
  waitForAudioPause,
} from "@/lib/listening-session-helpers"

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
    const nextQ = data?.questions[index + 1]
    const savedAnswer = nextQ ? answersByQuestion[nextQ.id] : undefined
    setIndex(current => current + 1)
    setChoice(savedAnswer?.choiceKey ?? null)
    setChecked(savedAnswer?.checked ?? null)
    setShowPinyin(false)
    setShowMeaning(false)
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
        streakCount={computeListeningStreak(data.questions, answersByQuestion, index)}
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
                            {showMeaning && item.translation_id && <span className="mt-0.5 block text-sm font-normal text-muted-foreground">{item.translation_id}</span >}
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

          <ListeningTranscriptCard
            dialogue={question.question_json.dialogue}
            speakers={speakers}
            transcriptVisible={transcriptVisible}
            showPinyin={showPinyin}
            showMeaning={showMeaning}
            onToggleVisible={setTranscriptVisible}
          />
        </div>
      </main>
      <ListeningCharacterDialog
        selectedSpeaker={selectedSpeaker}
        onSelectSpeaker={setSelectedSpeaker}
        onClose={() => setSelectedSpeaker(null)}
      />
    </div>
  )
}
