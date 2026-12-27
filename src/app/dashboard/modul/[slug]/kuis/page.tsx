"use client"

import { Button } from "@/components/ui/button"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* Modul quiz uses the same one-question-at-a-time flow as grammar practice. */

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft, CheckCircle2, Mic, RotateCcw, Volume2, XCircle, LogIn } from "lucide-react"
import { PageLoader } from "@/components/page-loader"
import { PracticeHeader } from "@/components/practice-header"
import { ResultWatermark } from "@/components/result-watermark"
import { ResultScoreRing, ResultSequence } from "@/components/result-sequence"
import { TonePinyin } from "@/components/tone-pinyin"
import { playErrorSound, playQuizCorrectSound, playSuccessSound } from "@/lib/audio-fx"
import { fetchModuleQuiz, fetchSavedModuleQuizResult, saveQuizResult, type ModulQuiz, type ModulQuizResult } from "@/lib/modul"
import { speakMandarin } from "@/lib/tts"
import { scorePronunciation } from "@/lib/pronunciation-scoring"
import { shuffle } from "@/lib/array-utils"
import { useGuest } from "@/contexts/guest-context"

type SavedQuizState = {
  answers?: Record<string, string>
  currentIndex?: number
  finished?: boolean
}

type SpeechRecognitionLike = {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}
type SpeechRecognitionConstructor = new () => SpeechRecognitionLike
const MODULE_SPEAKING_PASS_THRESHOLD = 80
const MODULE_SPEAKING_RETRY_THRESHOLD = 60
const MODULE_SPEAKING_FAILED_ATTEMPTS_BEFORE_RETRY = 3
const MODULE_SPEAKING_MAX_FAILED_ATTEMPTS = 5

function parsedAnswer(value: string | undefined): unknown {
  if (!value) return null
  try { return JSON.parse(value) as unknown } catch { return value }
}

function completeFillBlankSentence(questionText: string, correctAnswer: string): string {
  const prompt = questionText
    .replace(/^\s*lengkapi\s+kalimat\s*:?\s*/i, "")
    .replace(/\s*[（(][^（）()]*[）)]\s*$/u, "")
  return prompt.replace(/__+|_{2,}/g, correctAnswer).replace(/\s+/g, "").trim()
}

type Matching = NonNullable<ModulQuiz["questions"][number]["matching"]>

// Bandingkan teks, bukan id, supaya item kembar boleh dipasangkan silang
function isPairCorrect(matching: Matching, leftId: string, rightId: string | undefined): boolean {
  const textOf = (id: string | undefined) => matching.right.find((item) => item.id === id)?.text
  const expected = matching.correctPairs.find((pair) => pair.leftId === leftId)
  const picked = textOf(rightId)
  return Boolean(expected && picked !== undefined && textOf(expected.rightId) === picked)
}

function answerIsCorrect(question: ModulQuiz["questions"][number], answer: string | undefined): boolean {
  if (answer === undefined) return false
  if (question.questionType === "word_order") {
    const submitted = parsedAnswer(answer)
    return Array.isArray(submitted) && JSON.stringify(submitted) === JSON.stringify(question.correctOrder ?? [])
  }
  if (question.questionType === "matching") {
    const submitted = parsedAnswer(answer)
    if (!submitted || typeof submitted !== "object" || Array.isArray(submitted) || !question.matching) return false
    const pairs = submitted as Record<string, string>
    const matching = question.matching
    return matching.correctPairs.every((pair) => isPairCorrect(matching, pair.leftId, pairs[pair.leftId]))
      && Object.keys(pairs).length === matching.correctPairs.length
  }
  if (question.questionType === "speaking") {
    const result = parsedAnswer(answer)
    const minimumAccuracy = MODULE_SPEAKING_PASS_THRESHOLD
    const passThreshold = result && typeof result === "object" && "passThreshold" in result
      ? Number(result.passThreshold)
      : minimumAccuracy
    return Boolean(result && typeof result === "object" && "accuracy" in result && Number(result.accuracy) >= passThreshold)
  }
  return answer === question.correctOptionId
}

function playAnswerFeedback(correct: boolean, source: "answer" | "match" = "answer") {
  if (correct) {
    if (source === "match") playSuccessSound()
    else playQuizCorrectSound()
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(32)
    return source === "match" ? 450 : 850
  } else {
    playErrorSound()
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.([45, 35, 45])
    return 400
  }
}

function getFeedbackSpeechText(question: ModulQuiz["questions"][number]): string {
  const hanzi = question.feedback?.hanzi
  return (Array.isArray(hanzi) ? hanzi : [hanzi]).filter(Boolean).join(" ")
}

function readQuizState(): Record<string, SavedQuizState> {
  try {
    return JSON.parse(localStorage.getItem("modul_quiz_state") ?? "{}") as Record<string, SavedQuizState>
  } catch {
    return {}
  }
}

export default function ModulKuisPage() {
  const params = useParams<{ slug: string }>()
  const router = useRouter()
  const { isGuest } = useGuest()
  const [quiz, setQuiz] = React.useState<ModulQuiz | null>(null)
  const [savedQuizResult, setSavedQuizResult] = React.useState<ModulQuizResult | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState<string | null>(null)
  const [answers, setAnswers] = React.useState<Record<string, string>>({})
  const [selectedOptionId, setSelectedOptionId] = React.useState<string | null>(null)
  const [currentIndex, setCurrentIndex] = React.useState(0)
  const [finished, setFinished] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const [syncError, setSyncError] = React.useState<string | null>(null)
  const [wordAnswer, setWordAnswer] = React.useState<string[]>([])
  const [matchingAnswer, setMatchingAnswer] = React.useState<Record<string, string>>({})
  const [matchingWrongLeftIds, setMatchingWrongLeftIds] = React.useState<string[]>([])
  const [matchingWrongRightIds, setMatchingWrongRightIds] = React.useState<string[]>([])
  const matchingWrongTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)
  const [pendingMatchId, setPendingMatchId] = React.useState<{ id: string; side: "left" | "right" } | null>(null)
  const [speechResult, setSpeechResult] = React.useState<{ transcript: string; accuracy: number; passThreshold: number } | null>(null)
  const [speakingFailedAttempts, setSpeakingFailedAttempts] = React.useState(0)
  const [speechError, setSpeechError] = React.useState<string | null>(null)
  const [isRecording, setIsRecording] = React.useState(false)
  const [feedbackDismissed, setFeedbackDismissed] = React.useState(false)
  const recognitionRef = React.useRef<SpeechRecognitionLike | null>(null)
  const feedbackTtsTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  function cancelPendingFeedbackSpeech() {
    if (feedbackTtsTimeoutRef.current) clearTimeout(feedbackTtsTimeoutRef.current)
    feedbackTtsTimeoutRef.current = null
  }

  function queueFeedbackSpeech(text: string, delayMs: number) {
    cancelPendingFeedbackSpeech()
    if (!text) return
    feedbackTtsTimeoutRef.current = setTimeout(() => {
      feedbackTtsTimeoutRef.current = null
      speakMandarin(text, { silent: true, rate: 0.8 })
    }, delayMs)
  }

  React.useEffect(() => {
    let active = true
    setLoading(true)
    fetchModuleQuiz(params.slug)
      .then(async (data) => {
        if (!active) return
        if (!data || data.questions.length === 0) {
          setError("Kuis untuk modul ini belum tersedia.")
          return
        }

        const storageKey = `modul_quiz_${params.slug}`
        const existing = readQuizState()[storageKey]
        const savedResult = await fetchSavedModuleQuizResult(data.moduleId)
        if (!active) return
        setFeedbackDismissed(false)
        setQuiz(data)
        if (existing && !existing.finished) {
          setSavedQuizResult(null)
          setFinished(false)
          setAnswers(existing.answers ?? {})
          setCurrentIndex(Math.min(existing.currentIndex ?? 0, data.questions.length - 1))
        } else if (savedResult) {
          setSavedQuizResult(savedResult)
          setFinished(true)
          setAnswers({})
          setCurrentIndex(0)
        } else {
          setSavedQuizResult(null)
          setFinished(false)
          setAnswers({})
          setCurrentIndex(0)
          const savedState = readQuizState()
          savedState[storageKey] = { answers: {}, currentIndex: 0, finished: false }
          localStorage.setItem("modul_quiz_state", JSON.stringify(savedState))
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : String(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [params.slug])

  const questions = quiz?.questions ?? []
  const currentQuestion = questions[currentIndex]
  const currentAnswer = currentQuestion ? answers[currentQuestion.id] : undefined
  const isChecked = currentAnswer !== undefined
  const isCorrect = Boolean(currentQuestion && answerIsCorrect(currentQuestion, currentAnswer))
  const earnedAccuracy = questions.reduce((total, question) => {
    const answer = answers[question.id]
    if (question.questionType === "speaking") {
      const result = parsedAnswer(answer)
      return total + (result && typeof result === "object" && "accuracy" in result ? Math.max(0, Math.min(100, Number(result.accuracy) || 0)) : 0)
    }
    return total + (answerIsCorrect(question, answer) ? 100 : 0)
  }, 0)
  const computedCorrectCount = questions.filter((question) => answerIsCorrect(question, answers[question.id])).length
  const progress = questions.length ? (currentIndex / questions.length) * 100 : 0
  const computedScorePercent = questions.length ? Math.round(earnedAccuracy / questions.length) : 0
  const correctCount = savedQuizResult?.correctCount ?? computedCorrectCount
  const resolvedWrongCount = savedQuizResult?.wrongCount ?? Math.max(0, questions.length - correctCount)
  const scorePercent = savedQuizResult?.scorePercent ?? computedScorePercent
  const passed = savedQuizResult?.passed ?? Boolean(quiz && scorePercent >= quiz.passingScore)

  React.useEffect(() => {
    if (!currentQuestion) return
    const savedAnswer = parsedAnswer(answers[currentQuestion.id])
    setSelectedOptionId(typeof savedAnswer === "string" ? savedAnswer : null)
    setWordAnswer(currentQuestion.questionType === "word_order" && Array.isArray(savedAnswer) ? savedAnswer.map(String) : [])
    setMatchingAnswer(currentQuestion.questionType === "matching" && savedAnswer && typeof savedAnswer === "object" && !Array.isArray(savedAnswer) ? savedAnswer as Record<string, string> : {})
    setMatchingWrongLeftIds([])
    setMatchingWrongRightIds([])
    setSpeechResult(currentQuestion.questionType === "speaking" && savedAnswer && typeof savedAnswer === "object" && !Array.isArray(savedAnswer) && "transcript" in savedAnswer && "accuracy" in savedAnswer
      ? { transcript: String(savedAnswer.transcript), accuracy: Number(savedAnswer.accuracy), passThreshold: "passThreshold" in savedAnswer ? Number(savedAnswer.passThreshold) : MODULE_SPEAKING_PASS_THRESHOLD }
      : null)
    setPendingMatchId(null)
    setSpeechError(null)
  }, [currentQuestion?.id, answers])

  React.useEffect(() => {
    setSpeakingFailedAttempts(0)
  }, [currentQuestion?.id])

  React.useEffect(() => () => {
    recognitionRef.current?.stop()
    if (matchingWrongTimeoutRef.current) clearTimeout(matchingWrongTimeoutRef.current)
    if (feedbackTtsTimeoutRef.current) clearTimeout(feedbackTtsTimeoutRef.current)
  }, [])

  const shuffledWordBank = React.useMemo(
    () => currentQuestion?.questionType === "word_order" ? shuffle(currentQuestion.options) : [],
    [currentQuestion?.id],
  )
  const shuffledMatchingRight = React.useMemo(
    () => currentQuestion?.matching ? shuffle(currentQuestion.matching.right) : [],
    [currentQuestion?.id],
  )

  function saveState(nextAnswers: Record<string, string>, nextIndex: number, isFinished = false) {
    const storageKey = `modul_quiz_${params.slug}`
    const savedState = readQuizState()
    savedState[storageKey] = { answers: nextAnswers, currentIndex: nextIndex, finished: isFinished }
    localStorage.setItem("modul_quiz_state", JSON.stringify(savedState))
  }

  function handleCheckAnswer() {
    if (!currentQuestion || isChecked) return
    if (currentQuestion.questionType === "speaking" && recognitionRef.current) {
      recognitionRef.current.stop()
      recognitionRef.current = null
      setIsRecording(false)
    }
    let answerValue: string | null = null
    if (currentQuestion.questionType === "word_order") {
      if (!currentQuestion.correctOrder?.length || wordAnswer.length !== currentQuestion.correctOrder.length) return
      answerValue = JSON.stringify(wordAnswer)
    } else if (currentQuestion.questionType === "matching") {
      if (!currentQuestion.matching?.left.length || currentQuestion.matching.correctPairs.length !== currentQuestion.matching.left.length || Object.keys(matchingAnswer).length !== currentQuestion.matching.left.length) return
      const matching = currentQuestion.matching
      const wrongPairs = matching.correctPairs.filter((pair) => !isPairCorrect(matching, pair.leftId, matchingAnswer[pair.leftId]))
      if (wrongPairs.length) {
        setMatchingWrongLeftIds(wrongPairs.map((pair) => pair.leftId))
        setMatchingWrongRightIds(wrongPairs.map((pair) => matchingAnswer[pair.leftId]).filter(Boolean))
        if (matchingWrongTimeoutRef.current) clearTimeout(matchingWrongTimeoutRef.current)
        matchingWrongTimeoutRef.current = setTimeout(() => {
          setMatchingWrongLeftIds([])
          setMatchingWrongRightIds([])
          matchingWrongTimeoutRef.current = null
        }, 1000)
        return
      }
      setMatchingWrongLeftIds([])
      setMatchingWrongRightIds([])
      answerValue = JSON.stringify(matchingAnswer)
    } else if (currentQuestion.questionType === "speaking") {
      if (!speechResult) return
      answerValue = JSON.stringify(speechResult)
    } else {
      if (!selectedOptionId) return
      answerValue = selectedOptionId
    }
    const nextAnswers = { ...answers, [currentQuestion.id]: answerValue }
    const correct = answerIsCorrect(currentQuestion, answerValue)
    const soundDuration = playAnswerFeedback(correct)
    if (currentQuestion.questionType !== "matching") {
      queueFeedbackSpeech(getFeedbackSpeechText(currentQuestion), soundDuration)
    }
    setAnswers(nextAnswers)
    setFeedbackDismissed(false)
    saveState(nextAnswers, currentIndex)
  }

  function startSpeakingAttempt() {
    if (!currentQuestion) return
    setSpeechError(null)
    const speechWindow = window as Window & { SpeechRecognition?: SpeechRecognitionConstructor; webkitSpeechRecognition?: SpeechRecognitionConstructor }
    const Recognition = speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition
    if (!Recognition) {
      setSpeechError("Browser ini belum mendukung pengenalan suara. Coba gunakan Chrome terbaru.")
      return
    }
    const target = currentQuestion.speakingTarget
      ?? currentQuestion.options.find((option) => option.id === currentQuestion.correctOptionId)?.text
    if (!target) {
      setSpeechError("Teks target speaking belum tersedia pada data soal.")
      return
    }
    setSpeechResult(null)
    const attemptPassThreshold = speakingFailedAttempts >= MODULE_SPEAKING_FAILED_ATTEMPTS_BEFORE_RETRY
      ? MODULE_SPEAKING_RETRY_THRESHOLD
      : MODULE_SPEAKING_PASS_THRESHOLD
    const recognition = new Recognition()
    recognition.lang = "zh-CN"
    recognition.continuous = false
    recognition.interimResults = true
    recognition.maxAlternatives = 1
    let recognizedTranscript = ""
    recognition.onresult = (event) => {
      recognizedTranscript = Array.from({ length: event.results.length }, (_, index) => event.results[index])
        .map((result) => result[0].transcript.trim())
        .filter(Boolean)
        .join(" ")
      if (recognizedTranscript) {
        const accuracy = scorePronunciation(recognizedTranscript, target)
        setSpeechResult({ transcript: recognizedTranscript, accuracy, passThreshold: attemptPassThreshold })
      }
    }
    recognition.onerror = () => {
      setSpeechError("Gagal mendengarkan. Pastikan izin mikrofon diberikan, lalu coba lagi.")
      setIsRecording(false)
    }
    recognition.onend = () => {
      if (recognitionRef.current === recognition) recognitionRef.current = null
      setIsRecording(false)
      if (recognizedTranscript) {
        const accuracy = scorePronunciation(recognizedTranscript, target)
        setSpeechResult({ transcript: recognizedTranscript, accuracy, passThreshold: attemptPassThreshold })
        if (accuracy < attemptPassThreshold) setSpeakingFailedAttempts((attempts) => Math.min(attempts + 1, MODULE_SPEAKING_MAX_FAILED_ATTEMPTS))
      }
    }
    recognitionRef.current = recognition
    setIsRecording(true)
    try {
      recognition.start()
    } catch {
      recognitionRef.current = null
      setIsRecording(false)
      setSpeechError("Mikrofon belum siap. Tunggu sebentar, lalu tekan rekam lagi.")
    }
  }

  function clearWrongMatch() {
    if (matchingWrongTimeoutRef.current) clearTimeout(matchingWrongTimeoutRef.current)
    matchingWrongTimeoutRef.current = null
    setMatchingWrongLeftIds([])
    setMatchingWrongRightIds([])
  }

  function chooseMatch(id: string, side: "left" | "right") {
    const matching = currentQuestion?.matching
    if (!matching) return
    clearWrongMatch()

    // Pilihan pertama boleh dari kiri atau kanan; sisi yang sama = ganti/batal
    if (!pendingMatchId || pendingMatchId.side === side) {
      setPendingMatchId(pendingMatchId?.id === id ? null : { id, side })
      return
    }

    const leftId = side === "left" ? id : pendingMatchId.id
    const rightId = side === "right" ? id : pendingMatchId.id
    setPendingMatchId(null) // benar atau salah, pilihan langsung dikosongkan

    if (!isPairCorrect(matching, leftId, rightId)) {
      setMatchingWrongLeftIds([leftId])
      setMatchingWrongRightIds([rightId])
      matchingWrongTimeoutRef.current = setTimeout(clearWrongMatch, 600)
      return
    }

    playAnswerFeedback(true, "match")
    setMatchingAnswer((current) => ({ ...current, [leftId]: rightId }))
  }

  async function handleNext() {
    if (!quiz || !currentQuestion || !isChecked) return
    cancelPendingFeedbackSpeech()
    if (currentIndex < questions.length - 1) {
      const nextIndex = currentIndex + 1
      setFeedbackDismissed(false)
      setCurrentIndex(nextIndex)
      setSelectedOptionId(answers[questions[nextIndex].id] ?? null)
      saveState(answers, nextIndex)
      return
    }

    setSaving(true)
    try {
      const savedResult = await saveQuizResult(quiz.moduleId, scorePercent, passed, correctCount, questions.length)
      setSavedQuizResult(savedResult)
      setSyncError(null)
      saveState(answers, currentIndex, true)
      setFinished(true)
    } catch (err) {
      setSavedQuizResult({
        scorePercent,
        passed,
        correctCount,
        wrongCount: Math.max(0, questions.length - correctCount),
        questionCount: questions.length,
      })
      setSyncError(err instanceof Error ? err.message : "Skor kuis gagal disinkronkan.")
      saveState(answers, currentIndex, true)
      setFinished(true)
    } finally {
      setSaving(false)
    }
  }

  function handlePrevious() {
    if (currentIndex <= 0) return
    cancelPendingFeedbackSpeech()
    const previousIndex = currentIndex - 1
    setFeedbackDismissed(true)
    setCurrentIndex(previousIndex)
    setSelectedOptionId(answers[questions[previousIndex].id] ?? null)
    saveState(answers, previousIndex)
  }

  function handleRetry() {
    cancelPendingFeedbackSpeech()
    setAnswers({})
    setSavedQuizResult(null)
    setSyncError(null)
    setFeedbackDismissed(false)
    setSelectedOptionId(null)
    setCurrentIndex(0)
    setFinished(false)
    setError(null)
    setWordAnswer([])
    setMatchingAnswer({})
    setPendingMatchId(null)
    setSpeechResult(null)
    saveState({}, 0)
  }

  if (loading) return <PageLoader />

  if (error || !quiz) {
    return (
      <div className="flex min-h-[50vh] flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
        <p className="text-sm text-red-400">{error ?? "Kuis tidak ditemukan."}</p>
        <Link href={`/dashboard/modul/${params.slug}`} className="text-sm text-primary hover:underline">Kembali ke modul</Link>
      </div>
    )
  }

  if (finished) {
    // Guest mode: show login prompt instead of result
    if (isGuest) {
      return (
        <ResultSequence className="relative flex min-h-[calc(100dvh-5rem)] flex-col items-center justify-center gap-6 overflow-hidden p-5 text-foreground sm:p-8">
          <ResultWatermark />
          <div className="text-6xl">🎉</div>
          <div className="relative z-10 text-center">
            <h2 className="text-2xl sm:text-3xl font-bold text-foreground">Latihan selesai!</h2>
            <p className="mt-3 text-sm text-muted-foreground">Ingin simpan progres belajarmu?</p>
          </div>
          <div className="relative z-10 flex w-full max-w-xs gap-3 result-action-pair">
            <button type="button" className="h-12 flex-1 border border-border/60 bg-background transition-colors hover:bg-muted/50" onClick={() => router.push(`/dashboard/modul/${params.slug}`)}>Kembali</button>
            <Button className="h-11 flex-1" onClick={() => router.push("/login")}>
              <LogIn className="h-4 w-4 mr-2" />
              Masuk
            </Button>
          </div>
        </ResultSequence>
      )
    }

    const scoreColor = passed ? "#34d399" : "#f87171"
    return (
      <ResultSequence className="relative flex min-h-[calc(100dvh-5rem)] flex-col items-center justify-center gap-7 overflow-hidden p-5 text-foreground sm:p-8">
        <ResultWatermark />
        <div className="relative z-10 flex flex-col items-center gap-1 text-center">
          <h1 className="text-2xl font-bold sm:text-3xl">{passed ? "Kuis Selesai!" : "Perlu Mengulang"}</h1>
          <p className="text-sm text-muted-foreground">{savedQuizResult?.questionCount ?? questions.length} soal dijawab · Batas lulus {quiz.passingScore}%</p>
        </div>

        <ResultScoreRing value={scorePercent} color={scoreColor} />

        <div className="relative z-10 max-w-sm rounded-2xl border border-border/60 bg-background/75 p-4 text-center text-sm text-muted-foreground">
          {passed ? "Bagus! Modul ini berhasil diselesaikan." : `Skor kamu ${scorePercent}%. Coba ulangi kuis untuk mencapai nilai ${quiz.passingScore}%.`}
        </div>

        {syncError ? <p className="relative z-10 max-w-sm text-center text-xs text-amber-500">Nilai hanya tersedia di perangkat ini: {syncError}</p> : null}

        <div className="relative z-10 flex flex-wrap justify-center gap-2">
          <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 py-1.5 pl-2 pr-3">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400"><CheckCircle2 className="h-3.5 w-3.5" /></span>
            <span className="text-sm font-semibold tabular-nums text-emerald-400">{correctCount}</span>
            <span className="text-xs text-emerald-300">Benar</span>
          </div>
          <div className="flex items-center gap-2 rounded-full border border-red-500/30 bg-red-500/10 py-1.5 pl-2 pr-3">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-500/15 text-red-400"><XCircle className="h-3.5 w-3.5" /></span>
            <span className="text-sm font-semibold tabular-nums text-red-400">{resolvedWrongCount}</span>
            <span className="text-xs text-red-300">Salah</span>
          </div>
        </div>

        <div className="relative z-10 flex w-full max-w-sm gap-3 result-action-pair">
          <button type="button" className="h-12 flex-1 border border-border/60 bg-background transition-colors hover:bg-muted/50" onClick={() => router.push(`/dashboard/modul/${params.slug}`)}>Kembali</button>
          {!passed && <Button type="button" className="h-11 flex-1" onClick={handleRetry}><RotateCcw className="mr-2 inline h-4 w-4" />Ulangi</Button>}
        </div>
      </ResultSequence>
    )
  }

  if (!currentQuestion) return null

  const typeLabels: Record<string, string> = {
    mcq: /baca|kalimat/i.test(currentQuestion.questionText) ? "Baca dan pilih jawaban" : "Pilihan ganda kosakata",
    true_false: "Benar atau salah",
    audio: "Dengarkan",
    fill_blank: "Lengkapi kalimat",
    word_order: "Susun kalimat",
    sentence_choice: "Pilih kalimat",
    matching: "Cocokkan pasangan",
    speaking: "Berbicara",
  }
  const typeLabel = typeLabels[currentQuestion.questionType] ?? "Pilih jawaban"
  const answersArePinyin = /\bpinyin\b/i.test(currentQuestion.questionText)
  const correctAnswerText = currentQuestion.options.find((option) => option.id === currentQuestion.correctOptionId)?.text
    ?? currentQuestion.speakingTarget
    ?? ""
  const completedFillBlankSentence = currentQuestion.questionType === "fill_blank"
    ? completeFillBlankSentence(currentQuestion.questionText, correctAnswerText)
    : ""
  const questionHanziMark = currentQuestion.questionText.match(/[\u3400-\u9fff]/g)?.slice(0, 3).join("") || "学"
  const speakingTargetText = currentQuestion.speakingTarget ?? correctAnswerText
  const speakingHanziCount = (speakingTargetText.match(/[\u3400-\u9fff]/g) ?? []).length
  const feedbackValues = (value: string | string[] | undefined) =>
    value === undefined ? [] : Array.isArray(value) ? value : [value]
  const feedbackHanzi = feedbackValues(currentQuestion.feedback?.hanzi)
  const feedbackPinyin = feedbackValues(currentQuestion.feedback?.pinyin)
  const feedbackMeaning = feedbackValues(currentQuestion.feedback?.arti)
  const feedbackRows = Array.from({ length: Math.max(feedbackHanzi.length, feedbackPinyin.length, feedbackMeaning.length) }, (_, index) => ({
    hanzi: feedbackHanzi[index] ?? "",
    pinyin: feedbackPinyin[index] ?? "",
    meaning: feedbackMeaning[index] ?? "",
  }))
  const feedbackSpeechText = currentQuestion.questionType === "fill_blank"
    ? completedFillBlankSentence
    : feedbackHanzi.filter(Boolean).join(" ")
  const pinyinPromptParts = currentQuestion.questionType === "word_order"
    ? currentQuestion.questionText.match(/^(.*?\bpinyin(?:\s+berikut)?\s*:\s*)(.+)$/i)
    : null
  const needsChoice = ["mcq", "true_false", "audio", "fill_blank", "sentence_choice"].includes(currentQuestion.questionType)
  const canCheckAnswer = currentQuestion.questionType === "word_order"
    ? Boolean(currentQuestion.correctOrder?.length && wordAnswer.length === currentQuestion.correctOrder.length)
    : currentQuestion.questionType === "matching"
      ? Boolean(currentQuestion.matching?.left.length && currentQuestion.matching.correctPairs.length === currentQuestion.matching.left.length && Object.keys(matchingAnswer).length === currentQuestion.matching.left.length)
      : currentQuestion.questionType === "speaking"
        ? Boolean(speechResult && (speechResult.accuracy >= speechResult.passThreshold || speakingFailedAttempts >= MODULE_SPEAKING_MAX_FAILED_ATTEMPTS))
        : Boolean(selectedOptionId)
  const promptParts = currentQuestion.questionText.split(/(__+|_{2,})/g)

  return (
    <div className="relative flex h-full min-h-0 min-w-0 flex-1 flex-col">
      <PracticeHeader
        title={quiz.title}
        subtitle={`${questions.length} soal · Kuis Modul`}
        progress={progress}
        rightContent={`${currentIndex + 1}/${questions.length}`}
        showStats={false}
      />

      <main className="flex w-full flex-1 flex-col overflow-hidden">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-5 pb-5 sm:px-6 sm:pt-8 sm:pb-8">
          <section className="relative isolate flex flex-col justify-center gap-5 overflow-hidden rounded-3xl border border-border/70 bg-card p-5 pt-14 sm:p-8 sm:pt-16 max-w-5xl mx-auto w-full min-h-0">
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-12 -right-4 z-0 select-none font-hanzi text-[11rem] font-black leading-none text-primary/[0.11] dark:text-primary/[0.08] sm:-bottom-16 sm:right-2 sm:text-[14rem]" style={{ WebkitTextStroke: "1.25px hsl(var(--primary) / 0.08)" }}>{questionHanziMark}</span>
          <div className="absolute left-5 right-5 top-5 z-10 flex items-center justify-between sm:left-8 sm:right-8 sm:top-8">
            <span className="rounded-full bg-primary/10 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-primary">{typeLabel}</span>
            <span className="rounded-full border border-border/70 bg-background/80 px-2.5 py-1 text-xs font-semibold tabular-nums text-muted-foreground">{currentIndex + 1} / {questions.length}</span>
          </div>
          <div className="relative z-10">
            <h2 className="relative z-10 text-xl font-semibold leading-relaxed text-foreground sm:text-2xl">
              {currentQuestion.questionType === "matching"
                ? currentQuestion.questionText || "Cocokkan pasangan yang benar"
                : currentQuestion.questionType === "fill_blank"
                  ? promptParts.map((part, index) => /^_{2,}$/.test(part) ? <span key={index} className="mx-1 inline-block w-8 min-w-0 border-b-2 border-primary align-baseline" aria-label="Bagian kosong" /> : <React.Fragment key={index}><TonePinyin text={part} /></React.Fragment>)
                  : currentQuestion.questionType === "speaking"
                    ? null
                    : pinyinPromptParts
                      ? <><TonePinyin text={pinyinPromptParts[1]} /><TonePinyin text={pinyinPromptParts[2]} className="font-semibold" /></>
                      : <TonePinyin text={currentQuestion.questionText} />}
            </h2>
          </div>

          {needsChoice ? (
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3">
              {currentQuestion.options.map((option, optionIndex) => {
                const selected = selectedOptionId === option.id
                const correctOption = option.id === currentQuestion.correctOptionId
                const stateClass = isChecked
                  ? correctOption ? "border-emerald-500 bg-emerald-500/10 text-foreground" : selected ? "border-border/50 bg-muted/30 text-foreground" : "border-border/50 opacity-55"
                  : selected ? "border-primary bg-primary/10 text-foreground" : "border-border/70 hover:border-primary/60 hover:bg-muted/40"
                const optionLetter = String.fromCharCode(65 + optionIndex) // A, B, C, D...
                return (
                  <button key={option.id} type="button" data-bottom-accent="off" disabled={isChecked} aria-pressed={selected} className={`relative z-10 flex min-h-16 items-center gap-3 rounded-2xl border p-4 text-left transition-colors disabled:cursor-default ${selected && !isChecked ? "quiz-choice-selected" : ""} ${stateClass}`} onClick={() => setSelectedOptionId(option.id)}>
                    <span className={`absolute -top-3 -left-3 z-20 grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold border-2 ${selected ? "bg-primary border-primary text-primary-foreground shadow-lg" : "bg-background border-border text-muted-foreground shadow-md"}`}>{optionLetter}</span>
                    <div className="flex min-w-0 flex-1 flex-col pl-2">
                      {answersArePinyin
                        ? <TonePinyin text={option.text} className="!leading-[1.45] break-words text-sm font-medium sm:text-base" />
                        : <span className="break-words text-sm font-medium leading-relaxed sm:text-base">{option.text}</span>}
                      {option.pinyin ? <TonePinyin text={option.pinyin} className="text-xs truncate" /> : null}
                    </div>
                    {isChecked && correctOption ? <CheckCircle2 className="ml-auto hidden h-5 w-5 shrink-0 text-emerald-500 md:block" /> : null}
                    {isChecked && selected && !correctOption ? <XCircle className="ml-auto hidden h-5 w-5 shrink-0 text-muted-foreground md:block" /> : null}
                  </button>
                )
              })}
            </div>
          ) : null}

          {currentQuestion.questionType === "word_order" ? (
            <div className="relative z-10 flex flex-col gap-5">
              <div className="flex min-h-20 flex-wrap items-center gap-2 rounded-2xl border border-border/60 bg-background/60 p-4">
                {wordAnswer.length ? wordAnswer.map((tokenId, index) => {
                  const token = currentQuestion.options.find((option) => option.id === tokenId)
                  return (
                    <button key={`${tokenId}-${index}`} type="button" disabled={isChecked} onClick={() => setWordAnswer((current) => current.filter((_, itemIndex) => itemIndex !== index))} className="quiz-choice-selected relative z-10 flex flex-col items-center gap-1 rounded-xl border border-primary/50 bg-primary/10 px-3 py-2 text-base font-medium">
                      {answersArePinyin ? <TonePinyin text={token?.text ?? tokenId} /> : <span>{token?.text ?? tokenId}</span>}
                      {!answersArePinyin && token?.pinyin ? <TonePinyin text={token.pinyin} className="text-xs" /> : null}
                    </button>
                  )
                }) : <span className="text-sm text-muted-foreground">Ketuk kata untuk menyusun kalimat...</span>}
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {shuffledWordBank.filter((token) => !wordAnswer.includes(token.id)).map((token) => (
                    <button key={token.id} type="button" disabled={isChecked} onClick={() => { setWordAnswer((current) => [...current, token.id]); if (!answersArePinyin) speakMandarin(token.text) }} className="flex flex-col items-center gap-1 rounded-xl border border-border/70 bg-card px-4 py-3 text-lg font-medium transition-colors hover:border-primary/60 disabled:opacity-35">
                      {answersArePinyin ? <TonePinyin text={token.text} /> : <span>{token.text}</span>}
                      {!answersArePinyin && token.pinyin ? <TonePinyin text={token.pinyin} className="text-xs" /> : null}
                    </button>
                ))}
              </div>
            </div>
          ) : null}

          {currentQuestion.questionType === "matching" && currentQuestion.matching ? (
            <div className="relative z-10 flex flex-col gap-5">
              <div className="grid grid-cols-2 items-stretch gap-3 sm:gap-5">
                {[currentQuestion.matching.left, shuffledMatchingRight].map((items, columnIndex) => (
                  <div key={columnIndex} className="grid auto-rows-fr gap-2">
                    {items.map((item) => {
                      const matched = columnIndex === 0
                        ? matchingAnswer[item.id] !== undefined
                        : Object.values(matchingAnswer).includes(item.id)
                      const selected = pendingMatchId?.id === item.id
                      const matchedRight = columnIndex === 0 ? matchingAnswer[item.id] : undefined
                      const isWrong = columnIndex === 0
                        ? matchingWrongLeftIds.includes(item.id)
                        : matchingWrongRightIds.includes(item.id)
                      return <button key={item.id} type="button" disabled={isChecked || matched} onClick={(event) => {
                        event.currentTarget.blur()
                        chooseMatch(item.id, columnIndex === 0 ? "left" : "right")
                      }} data-bottom-accent="off" className={`relative z-10 h-full min-h-14 rounded-2xl border p-3 text-sm font-medium transition-colors sm:p-4 sm:text-base ${selected && !isWrong ? "quiz-choice-selected" : ""} ${isWrong ? "border-red-500 bg-red-500/10 text-foreground" : matchedRight || (columnIndex === 1 && matched) ? "border-primary/60 bg-primary/5" : selected ? "border-primary bg-primary/10" : "border-border/70 hover:border-border hover:bg-muted/40"}`}>
                        {columnIndex === 1 && item.pinyin
                          ? <TonePinyin text={item.pinyin} />
                          : <span className={columnIndex === 0 ? "font-hanzi" : undefined}>{item.text}</span>}
                      </button>
                    })}
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {currentQuestion.questionType === "speaking" ? (
            <div className="relative z-10 flex flex-col items-center gap-4 text-center">
              <div className="relative flex min-h-52 w-full items-center justify-center rounded-2xl border border-border/60 bg-background/50 px-14 pb-10 pt-20 sm:min-h-60 sm:pb-12 sm:pt-24">
                <button type="button" data-bottom-accent="off" aria-label="Putar suara Hanzi" onClick={() => speakMandarin(speakingTargetText)} className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-xl text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"><Volume2 className="h-5 w-5" /></button>
                <p className={`max-w-full text-center font-bold tracking-wide text-foreground ${speakingHanziCount <= 6 ? "whitespace-nowrap text-[clamp(1.25rem,7vw,3rem)] sm:text-5xl" : "line-clamp-2 text-4xl sm:text-5xl"}`}><TonePinyin text={speakingTargetText} /></p>
              </div>
              <button type="button" disabled={isChecked || isRecording} onClick={startSpeakingAttempt} className="grid h-16 w-16 place-items-center rounded-full bg-primary text-primary-foreground transition-transform active:scale-95 disabled:opacity-50"><Mic className="h-7 w-7" /></button>
              {speechResult ? <div className="space-y-1 text-sm"><p>Hasil yang terdengar: <strong><TonePinyin text={speechResult.transcript} /></strong></p><p className="font-semibold text-primary">Akurasi {speechResult.accuracy}% · batas lulus {speechResult.passThreshold}%</p>{speakingFailedAttempts >= MODULE_SPEAKING_MAX_FAILED_ATTEMPTS ? <p className="text-red-400">Batas percobaan tercapai. Jawaban ditandai salah.</p> : speakingFailedAttempts >= MODULE_SPEAKING_FAILED_ATTEMPTS_BEFORE_RETRY ? <p className="text-muted-foreground">Batas percobaan berikutnya turun menjadi {MODULE_SPEAKING_RETRY_THRESHOLD}%.</p> : null}</div> : null}
              {speechError ? <p className="text-sm text-red-500">{speechError}</p> : null}
            </div>
          ) : null}

        </section>
        </div>
      </main>

      {!isChecked || feedbackDismissed ? (
        <div className="shrink-0 border-t border-border/40 bg-background/95 backdrop-blur-md">
          <div className="flex w-full items-center justify-between gap-3 px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] md:px-8">
            <button
              type="button"
              disabled={currentIndex === 0}
              onClick={handlePrevious}
              className={`h-11 rounded-xl px-4 text-sm text-muted-foreground transition-colors hover:text-foreground ${currentIndex === 0 ? "invisible" : ""}`}
            >
              Sebelumnya
            </button>

            {isChecked ? (
              <button
                type="button"
                disabled={saving}
                onClick={handleNext}
                className="h-11 min-w-32 rounded-xl bg-primary px-6 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
              >
                {saving ? "Menyimpan…" : currentIndex === questions.length - 1 ? "Lihat Hasil" : "Lanjut"}
              </button>
            ) : (
              <button
                type="button"
                disabled={!canCheckAnswer || (isRecording && currentQuestion.questionType !== "speaking")}
                onClick={handleCheckAnswer}
                className="h-11 min-w-32 rounded-xl bg-primary px-6 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Periksa
              </button>
            )}
          </div>
        </div>
      ) : null}

      {isChecked && !feedbackDismissed ? (
        <aside className="absolute inset-x-0 bottom-0 z-30 px-3 md:px-6" aria-live="polite">
          <div className={`mx-auto flex w-full max-w-3xl animate-in slide-in-from-bottom-6 fade-in flex-col gap-3 rounded-t-3xl border-2 px-5 pt-5 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-[0_-12px_32px_rgba(0,0,0,0.22)] duration-300 md:rounded-3xl md:pb-4 overflow-hidden ${isCorrect ? "border-emerald-500 bg-card text-foreground" : "border-red-500 bg-card text-foreground"}`}>
            <div className="flex items-center gap-2 font-semibold">
              {isCorrect ? <CheckCircle2 className="hidden h-5 w-5 shrink-0 md:block" /> : <XCircle className="hidden h-5 w-5 shrink-0 md:block" />}
              {isCorrect ? "Jawaban kamu benar!" : currentQuestion.questionType === "speaking" ? "Rekaman belum tersedia. Coba rekam ulang." : "Belum tepat. Pelajari jawaban yang benar:"}
            </div>

            {currentQuestion.questionType === "fill_blank" ? (
              <div className="flex items-center gap-3">
                <p className="min-w-0 flex-1 text-xl font-bold text-white font-hanzi">{completedFillBlankSentence}</p>
                <button type="button" data-bottom-accent="off" disabled={!feedbackSpeechText} aria-label="Putar kalimat Hanzi" onClick={() => speakMandarin(feedbackSpeechText)} className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-current/80 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"><Volume2 className="h-5 w-5" /></button>
              </div>
            ) : feedbackRows.length && currentQuestion.questionType !== "matching" ? (
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  data-bottom-accent="off"
                  disabled={!feedbackSpeechText}
                  aria-label="Putar pelafalan Hanzi"
                  onClick={() => feedbackSpeechText && speakMandarin(feedbackSpeechText)}
                  className="flex min-w-0 flex-1 flex-col items-start gap-2 text-left disabled:cursor-default"
                >
                  {feedbackRows.map((row, index) => (
                    <span key={index} className="flex min-w-0 flex-col items-start gap-0.5">
                      <span className="text-lg font-bold text-white">{row.hanzi}</span>
                      {row.pinyin ? <span><TonePinyin text={row.pinyin} className="text-sm" /></span> : null}
                      {row.meaning ? <span className="text-sm text-white/75">{row.meaning}</span> : null}
                    </span>
                  ))}
                </button>
                <button
                  type="button"
                  data-bottom-accent="off"
                  disabled={!feedbackSpeechText}
                  aria-label="Putar Hanzi"
                  onClick={() => feedbackSpeechText && speakMandarin(feedbackSpeechText)}
                  className="grid h-10 w-10 shrink-0 place-items-center rounded-lg text-current/80 transition-colors hover:bg-white/10 hover:text-white disabled:opacity-40"
                >
                  <Volume2 className="h-5 w-5" />
                </button>
              </div>
            ) : !isCorrect ? (
              <p className="text-sm text-white/80">
                {currentQuestion.questionType === "word_order"
                  ? <span>Urutan benar: {(currentQuestion.correctOrder ?? []).map((id, idx) => {
                    const option = currentQuestion.options.find((option) => option.id === id)
                    return <span key={id}>{idx > 0 && " "}<TonePinyin text={option?.text ?? id} /></span>
                  })}</span>
                  : currentQuestion.questionType === "matching"
                    ? "Masih ada pasangan yang tertukar."
                    : <span>Jawaban benar: <TonePinyin text={correctAnswerText} /></span>}
              </p>
            ) : null}

            <button type="button" disabled={saving} onClick={handleNext} className={`h-11 w-full rounded-xl font-bold transition-colors disabled:opacity-60 ${isCorrect ? "bg-emerald-500 text-emerald-950 hover:bg-emerald-400" : "bg-red-500 text-white hover:bg-red-400"}`}>
              {saving ? "Menyimpan…" : currentIndex === questions.length - 1 ? "Lihat Hasil" : "Lanjut"}
            </button>
          </div>
        </aside>
      ) : null}
    </div>
  )
}
