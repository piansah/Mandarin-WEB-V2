"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useParams } from "next/navigation"
import { ArrowLeft, Check, CircleAlert, Eye, EyeOff, Headphones, Languages, LoaderCircle, Pause, Play, RotateCcw } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { TonePinyin } from "@/components/tone-pinyin"
import { cancelTTS } from "@/lib/tts"
import { saveUserScore } from "@/lib/user-scores"

type VoiceCode = "A" | "B" | "C" | "D" | "E" | "F"
type Speaker = { id: string; label: string; pinyin: string; voice_code: VoiceCode; avatar: string }
type DialogueLine = {
  speaker_id: string
  hanzi: string
  pinyin: string
  translation_id: string
  is_question_line?: boolean
  pause_after_ms?: number
}
type QuestionJson = { speakers: Speaker[]; dialogue: DialogueLine[] }
type Choice = { key: string; hanzi?: string; pinyin?: string; translation_id?: string }
type ListeningQuestion = {
  id: string
  question_index: number
  question_json: QuestionJson
  choices: Choice[]
  display_mode: "hanzi" | "translation_id" | "bilingual"
}
type ListeningSet = { id: string; title: string; description: string | null; topic: string | null; hsk_level: number | null }
type SessionData = { set: ListeningSet; questions: ListeningQuestion[] }

const VOICES: Record<VoiceCode, string> = {
  A: "zh-CN-YunxiNeural",
  B: "zh-CN-XiaoxiaoNeural",
  C: "zh-CN-YunyangNeural",
  D: "zh-CN-XiaoyiNeural",
  E: "zh-CN-YunjianNeural",
  F: "zh-CN-XiaoxuanNeural",
}
const SPEEDS = [
  { label: "Lambat", rate: 0.6 },
  { label: "Pelan", rate: 0.75 },
  { label: "Normal", rate: 1 },
]

function isSessionData(value: unknown): value is SessionData {
  if (!value || typeof value !== "object") return false
  const data = value as Partial<SessionData>
  return Boolean(data.set?.id && Array.isArray(data.questions) && data.questions.length === 10)
}

export function ListeningPracticeSession() {
  const params = useParams<{ id: string }>()
  const setId = params.id
  const [data, setData] = React.useState<SessionData | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [loadError, setLoadError] = React.useState<string | null>(null)
  const [index, setIndex] = React.useState(0)
  const [choice, setChoice] = React.useState<string | null>(null)
  const [checked, setChecked] = React.useState<{ correct: boolean; correctKey: string | null; explanation: string | null } | null>(null)
  const [correctCount, setCorrectCount] = React.useState(0)
  const [checking, setChecking] = React.useState(false)
  const [showPinyinAndMeaningStep, setShowPinyinAndMeaningStep] = React.useState(0)
  const [transcriptVisible, setTranscriptVisible] = React.useState(false)
  const [rate, setRate] = React.useState(1)
  const [isSpeaking, setIsSpeaking] = React.useState(false)
  const [isPreparingAudio, setIsPreparingAudio] = React.useState(false)
  const [audioError, setAudioError] = React.useState<string | null>(null)
  const [savingScore, setSavingScore] = React.useState(false)
  const [scoreError, setScoreError] = React.useState<string | null>(null)
  const [finished, setFinished] = React.useState(false)
  const playbackRun = React.useRef(0)
  const playbackAbortRef = React.useRef<AbortController | null>(null)
  const audioContextRef = React.useRef<AudioContext | null>(null)
  const audioSourceRef = React.useRef<AudioBufferSourceNode | null>(null)
  const dialogueBufferCacheRef = React.useRef(new Map<string, AudioBuffer>())
  const rateRef = React.useRef(rate)

  React.useEffect(() => {
    rateRef.current = rate
    const context = audioContextRef.current
    const source = audioSourceRef.current
    if (context && source) source.playbackRate.setValueAtTime(rate, context.currentTime)
  }, [rate])

  React.useEffect(() => {
    let active = true
    setLoading(true)
    setLoadError(null)
    fetch(`/api/listening/sets/${encodeURIComponent(setId)}`, { cache: "no-store" })
      .then(async response => {
        const result = await response.json().catch(() => null)
        if (!response.ok) throw new Error(result?.error ?? "Sesi gagal dimuat.")
        if (!isSessionData(result)) throw new Error("Format paket latihan tidak valid.")
        if (active) setData(result)
      })
      .catch(error => { if (active) setLoadError(error instanceof Error ? error.message : "Sesi gagal dimuat.") })
      .finally(() => { if (active) setLoading(false) })
    return () => {
      active = false
      playbackRun.current += 1
      playbackAbortRef.current?.abort()
      try { audioSourceRef.current?.stop() } catch { /* source may have ended */ }
      void audioContextRef.current?.close().catch(() => undefined)
      cancelTTS()
    }
  }, [setId])

  const question = data?.questions[index]
  const total = data?.questions.length ?? 10
  const showPinyin = showPinyinAndMeaningStep === 0
  const showMeaning = showPinyinAndMeaningStep === 0 || showPinyinAndMeaningStep === 1 || showPinyinAndMeaningStep === 3

  function stopDialoguePlayback() {
    playbackRun.current += 1
    playbackAbortRef.current?.abort()
    playbackAbortRef.current = null
    try { audioSourceRef.current?.stop() } catch { /* source may have ended */ }
    audioSourceRef.current = null
    setIsSpeaking(false)
    setIsPreparingAudio(false)
  }

  async function playDialogue() {
    if (!question) return
    if (isSpeaking) {
      stopDialoguePlayback()
      return
    }
    const run = ++playbackRun.current
    const controller = new AbortController()
    playbackAbortRef.current = controller
    setIsSpeaking(true)
    setIsPreparingAudio(true)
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

      let buffer = dialogueBufferCacheRef.current.get(question.id)
      if (!buffer) {
        const speakerVoices = new Map(question.question_json.speakers.map(speaker => [speaker.id, VOICES[speaker.voice_code] ?? VOICES.A]))
        const lines = question.question_json.dialogue
          .map(line => ({ text: line.hanzi.trim(), voice: speakerVoices.get(line.speaker_id) ?? VOICES.A }))
          .filter(line => line.text.length > 0)
        if (lines.length === 0) throw new Error("Percakapan ini belum memiliki teks untuk diputar.")

        // Generate each turn with its assigned character voice, then decode and
        // stitch the clips before starting playback so there is no network gap.
        const clips = await Promise.all(lines.map(async (line, lineIndex) => {
          const response = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: line.text,
              voice: line.voice,
              clientId: `listening-${setId}-${question.id}-${run}-${lineIndex}-${Date.now()}`,
              requestId: 1,
              progressive: false,
              allowAlternateVoice: false,
            }),
            signal: controller.signal,
          })
          if (!response.ok || response.status === 204) {
            const result = await response.json().catch(() => null)
            throw new Error(result?.error ?? "Audio percakapan gagal disiapkan.")
          }
          const encoded = await response.arrayBuffer()
          return context!.decodeAudioData(encoded)
        }))
        if (controller.signal.aborted || playbackRun.current !== run) return

        const channelCount = Math.max(1, ...clips.map(clip => clip.numberOfChannels))
        const gapSamples = Math.round(context.sampleRate * 0.08)
        const frameCount = clips.reduce((totalFrames, clip) => totalFrames + clip.length, 0) + gapSamples * Math.max(0, clips.length - 1)
        buffer = context.createBuffer(channelCount, frameCount, context.sampleRate)
        let offset = 0
        for (const clip of clips) {
          for (let channel = 0; channel < channelCount; channel += 1) {
            const input = clip.getChannelData(Math.min(channel, clip.numberOfChannels - 1))
            buffer.getChannelData(channel).set(input, offset)
          }
          offset += clip.length + gapSamples
        }
        dialogueBufferCacheRef.current.set(question.id, buffer)
        if (dialogueBufferCacheRef.current.size > 2) {
          const oldestKey = dialogueBufferCacheRef.current.keys().next().value
          if (oldestKey) dialogueBufferCacheRef.current.delete(oldestKey)
        }
      }
      if (controller.signal.aborted || playbackRun.current !== run) return

      const source = context.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = rateRef.current
      source.connect(context.destination)
      audioSourceRef.current = source
      setIsPreparingAudio(false)
      await new Promise<void>(resolve => {
        source.onended = () => {
          if (audioSourceRef.current === source) audioSourceRef.current = null
          resolve()
        }
        source.start()
      })
    } catch (error) {
      if (playbackRun.current === run && !controller.signal.aborted) {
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
    if (!question || !choice || checked || checking) return
    setChecking(true)
    setScoreError(null)
    try {
      const response = await fetch(`/api/listening/sets/${encodeURIComponent(setId)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question_id: question.id, choice_key: choice }),
      })
      const result = await response.json().catch(() => null)
      if (!response.ok) throw new Error(result?.error ?? "Jawaban belum dapat diperiksa.")
      const nextCorrectCount = correctCount + (result.is_correct ? 1 : 0)
      setChecked({
        correct: Boolean(result.is_correct),
        correctKey: typeof result.correct_key === "string" ? result.correct_key : null,
        explanation: typeof result.explanation_id === "string" ? result.explanation_id : null,
      })
      setCorrectCount(nextCorrectCount)
      if (index === total - 1) {
        setSavingScore(true)
        const saved = await saveUserScore("listening_session", `set:${setId}`, Math.round(nextCorrectCount / total * 100), {
          correct_count: nextCorrectCount,
          question_count: total,
        })
        setSavingScore(false)
        if (saved.error) setScoreError("Skor sesi belum tersimpan. Progres jawaban tetap terlihat.")
      }
    } catch (error) {
      setScoreError(error instanceof Error ? error.message : "Jawaban belum dapat diperiksa.")
    } finally {
      setChecking(false)
    }
  }

  function nextQuestion() {
    if (index === total - 1) {
      stopDialoguePlayback()
      setFinished(true)
      return
    }
    stopDialoguePlayback()
    setIndex(current => current + 1)
    setChoice(null)
    setChecked(null)
    setShowPinyinAndMeaningStep(0)
    setTranscriptVisible(false)
  }

  function restartSession() {
    stopDialoguePlayback()
    setIndex(0)
    setChoice(null)
    setChecked(null)
    setCorrectCount(0)
    setShowPinyinAndMeaningStep(0)
    setTranscriptVisible(false)
    setSavingScore(false)
    setScoreError(null)
    setFinished(false)
  }

  if (loading) return <div className="flex min-h-[55vh] items-center justify-center gap-2 text-sm text-muted-foreground"><LoaderCircle className="size-4 animate-spin" /> Memuat latihan…</div>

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

  if (finished) {
    const score = Math.round(correctCount / total * 100)
    return (
      <main className="mx-auto flex w-full max-w-2xl flex-col gap-5 p-4 sm:p-6">
        <Card><CardContent className="flex flex-col items-center gap-4 py-12 text-center">
          <div className="flex size-14 items-center justify-center rounded-full bg-primary/10 text-primary"><Check className="size-7" /></div>
          <Badge variant="secondary">Sesi selesai</Badge>
          <h1 className="text-2xl font-bold">{data.set.title}</h1>
          <p className="text-muted-foreground">Jawaban benar</p>
          <p className="text-5xl font-bold tabular-nums">{correctCount}<span className="text-2xl text-muted-foreground">/{total}</span></p>
          <p className="text-sm text-muted-foreground">Skor {score}%{savingScore ? " · menyimpan…" : ""}</p>
          {scoreError && <p className="text-sm text-destructive">{scoreError}</p>}
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Button type="button" onClick={restartSession}><RotateCcw className="size-4" /> Ulangi sesi</Button>
            <Link href="/dashboard/latihan-mendengar" className={buttonVariants({ variant: "outline" })}>Kembali ke paket</Link>
          </div>
        </CardContent></Card>
      </main>
    )
  }

  if (!question) return null
  const speakers = new Map(question.question_json.speakers.map((speaker, speakerIndex) => [speaker.id, { ...speaker, speakerIndex }]))

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-3 sm:p-6">
      <header className="flex items-center gap-3">
        <Link href="/dashboard/latihan-mendengar" aria-label="Keluar dari latihan" className={buttonVariants({ variant: "ghost", size: "icon" })}><ArrowLeft className="size-4" /></Link>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">{data.set.title}</p>
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            {data.set.hsk_level !== null && <Badge variant="outline" className="border-primary/30 bg-primary/10 text-primary">HSK {data.set.hsk_level}</Badge>}
            <span>Soal {index + 1} dari {total} · {correctCount} benar</span>
          </p>
        </div>
        <Headphones className="size-5 text-primary" aria-hidden="true" />
      </header>
      <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={index + 1} aria-valuemin={1} aria-valuemax={total}>
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${(index + 1) / total * 100}%` }} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="flex min-h-[300px] flex-col gap-5 p-4 sm:p-6">
              <div>
                <Badge variant="secondary">MENYIMAK</Badge>
                <p className="mt-2 text-sm text-muted-foreground">Dengarkan percakapan, lalu pilih jawaban.</p>
              </div>
              <div className="flex flex-1 flex-col items-center justify-center gap-5 rounded-2xl border bg-muted/20 p-5">
                <Button type="button" size="icon" aria-label={isSpeaking ? "Hentikan percakapan" : "Putar percakapan"} onClick={() => void playDialogue()} className="size-16 rounded-full">
                  {isPreparingAudio ? <LoaderCircle className="size-6 animate-spin" /> : isSpeaking ? <Pause className="size-6" /> : <Play className="size-6" />}
                </Button>
                <div className="flex items-center justify-center gap-2">
                  {SPEEDS.map(speed => (
                    <Button key={speed.rate} type="button" size="sm" variant={rate === speed.rate ? "default" : "outline"} onClick={() => setRate(speed.rate)}>
                      {speed.rate}×
                    </Button>
                  ))}
                </div>
                <div className="space-y-1 text-center text-xs text-muted-foreground">
                  <p>{isPreparingAudio ? "Menyiapkan suara tiap pembicara…" : "Putar ulang audio kapan saja. Kecepatan dapat diubah saat latihan."}</p>
                  {audioError && <p role="alert" className="text-destructive">{audioError}</p>}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
              <fieldset disabled={Boolean(checked)} className="grid gap-2 sm:grid-cols-2">
                <legend className="mb-2 text-sm font-semibold">Pilih jawaban</legend>
                {question.choices.map(item => {
                  const selected = choice === item.key
                  const isCorrectChoice = Boolean(checked && item.key === checked.correctKey)
                  const isWrongSelection = checked && !checked.correct && item.key === choice
                  return (
                    <button key={item.key} type="button" aria-pressed={selected} onClick={() => setChoice(item.key)}
                      className={`min-h-16 rounded-xl border bg-card px-3 py-3 text-left transition-colors ${selected ? "border-primary bg-primary/5 ring-2 ring-primary/20" : "hover:border-primary/50"} ${isCorrectChoice ? "border-emerald-500 bg-emerald-500/10" : ""} ${isWrongSelection ? "border-destructive bg-destructive/5" : ""}`}>
                      <span className="flex items-start gap-3">
                        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold">{item.key}</span>
                        <span className="min-w-0 flex-1">
                          {question.display_mode !== "translation_id" && item.hanzi && <span className="block text-base leading-relaxed">{item.hanzi}</span>}
                          {question.display_mode !== "translation_id" && item.pinyin && <span className="mt-0.5 block text-xs font-medium"><TonePinyin text={item.pinyin} /></span>}
                          {question.display_mode !== "hanzi" && item.translation_id && <span className="mt-0.5 block text-sm text-muted-foreground">{item.translation_id}</span>}
                          {!item.hanzi && !item.translation_id && <span className="block text-sm">—</span>}
                        </span>
                        {isCorrectChoice && <Check className="mt-1 size-4 shrink-0 text-emerald-600" />}
                      </span>
                    </button>
                  )
                })}
              </fieldset>

              {checked && <div className={`rounded-xl border px-3 py-3 text-sm ${checked.correct ? "border-emerald-500/40 bg-emerald-500/10" : "border-destructive/40 bg-destructive/5"}`}>
                <p className="font-semibold">{checked.correct ? "Benar!" : "Belum tepat."}</p>
                {checked.explanation && <p className="mt-1 text-muted-foreground">{checked.explanation}</p>}
              </div>}
              {scoreError && !checked && <p role="alert" className="text-sm text-destructive">{scoreError}</p>}

              <div className="flex justify-end">
                {checked ? (
                  <Button type="button" disabled={savingScore} onClick={nextQuestion}>{index === total - 1 ? "Lihat hasil" : "Soal berikutnya"} <ArrowLeft className="size-4 rotate-180" /></Button>
                ) : (
                  <Button type="button" disabled={!choice || checking} onClick={() => void checkAnswer()}>
                    {checking ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />}
                    {checking ? "Memeriksa…" : "Periksa Jawaban"}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
            <div className="flex min-h-10 flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold">Percakapan</h2>
                <p className="text-xs text-muted-foreground">Buka setelah mencoba memahami audio.</p>
              </div>
              {transcriptVisible && (
                <div className="flex flex-wrap items-center gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowPinyinAndMeaningStep(step => (step + 1) % 4)}>
                    <Languages className="size-4" />
                    {showPinyinAndMeaningStep === 0 ? "Sembunyikan pinyin" : showPinyinAndMeaningStep === 1 ? "Sembunyikan arti" : showPinyinAndMeaningStep === 2 ? "Tampilkan arti" : "Tampilkan pinyin"}
                  </Button>
                  <Button type="button" variant="ghost" size="icon" aria-label="Sembunyikan percakapan" onClick={() => setTranscriptVisible(false)}>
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
                          className="size-12 shrink-0 rounded-full border border-primary object-cover ring-1 ring-background"
                        />
                      )}
                      <div className={`max-w-[calc(92%_-_3.5rem)] rounded-2xl border px-3 py-2.5 sm:max-w-[calc(82%_-_3.5rem)] ${right ? "rounded-tr-sm bg-primary/10" : "rounded-tl-sm bg-card"}`}>
                        <div className="mb-1 flex items-start justify-between gap-2">
                          <span className="inline-flex min-w-0 items-baseline gap-1 whitespace-nowrap">
                            <span className="text-xs font-semibold text-primary">{speaker?.label ?? "Pembicara"}</span>
                            {showPinyin && speaker?.pinyin && <><span className="text-xs text-muted-foreground">–</span><TonePinyin text={speaker.pinyin} className="text-xs font-medium" /></>}
                          </span>
                          {line.is_question_line && <Badge variant="outline" className="px-1.5 py-0 text-[10px]">Pertanyaan</Badge>}
                        </div>
                        <p className="text-lg leading-relaxed sm:text-xl">{line.hanzi}</p>
                        {showPinyin && line.pinyin && <p className="mt-1 text-sm font-medium"><TonePinyin text={line.pinyin} /></p>}
                        {showMeaning && line.translation_id && <p className="mt-1 text-sm text-muted-foreground">{line.translation_id}</p>}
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
                  <Button type="button" variant="outline" onClick={() => setTranscriptVisible(true)}>
                    <Eye className="size-4" /> Lihat teks & pinyin
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
