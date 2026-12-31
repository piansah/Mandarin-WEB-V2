"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Practice Tulis - Hanzi Writing Session */

import * as React from "react"
import { PageLoader } from "@/components/page-loader"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import {
  RotateCcw,
  Eye,
  Shield,
  Flame,
  ListChecks,
  CheckCircle2,
  Layers,
  Inbox,
  Printer,
  Volume2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { LightningProgressBar } from "@/components/ui/lightning-progress-bar"
import { StrokeOrderDisplay } from "@/components/hanzi-practice-sheet/stroke-order-display"
import { useSupabase } from "@/hooks/use-supabase"
import { speakMandarin } from "@/lib/tts"
import { playCorrectSfx, playWrongSfx } from "@/lib/answer-sfx"
import { TonePinyin } from "@/components/tone-pinyin"
import { PracticeHeader } from "@/components/practice-header"
import { SessionResultCard } from "@/components/session-result-card"
import { extractHskLevel } from "@/lib/forum"
import { saveUserScore } from "@/lib/user-scores"
import { fetchWordExamplesForWords } from "@/lib/word-example-fallback"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"
import { useDeveloperMode } from "@/components/developer-mode-provider"
import { useGuest } from "@/contexts/guest-context"
import { useGuestSessionLock } from "@/hooks/use-guest-session-lock"
import styles from "./page.module.css"

type Card = {
  id: number
  hanzi: string           // kata/kosakata UTUH (mis. "你好"), bukan dipecah per suku kata
  chars: string[]         // karakter-karakter penyusun `hanzi`, ditulis berurutan dalam 1 kartu yang sama
  pinyin: string          // pinyin kata utuh
  arti: string
  exampleSentence?: string
  examplePinyin?: string
  exampleTranslation?: string
}

type HanziWriterLike = {
  quiz: (options: {
    onMistake?: (strokeData?: { totalMistakes?: number }) => void
    onCorrectStroke?: (strokeData?: { strokeNum?: number }) => void
    onComplete?: (summaryData?: { totalMistakes?: number }) => void
  }) => void
  animateCharacter: (options?: { onComplete?: () => void }) => void
  cancelQuiz: () => void
  destroy?: () => void
}

// Garis bantu 田字格 (Tianzige) di belakang kanvas HanziWriter
function TianzigeGrid() {
  return (
    <svg
      viewBox="0 0 260 260"
      className="pointer-events-none absolute inset-3 h-[260px] w-[260px] text-border"
      aria-hidden="true"
    >
      <rect x="0.5" y="0.5" width="259" height="259" fill="none" stroke="currentColor" strokeOpacity="0.65" strokeWidth="1" />
      <line x1="130" y1="0" x2="130" y2="260" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="5 5" />
      <line x1="0" y1="130" x2="260" y2="130" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="5 5" />
      <line x1="0" y1="0" x2="260" y2="260" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" strokeDasharray="4 6" />
      <line x1="260" y1="0" x2="0" y2="260" stroke="currentColor" strokeOpacity="0.25" strokeWidth="1" strokeDasharray="4 6" />
    </svg>
  )
}

export default function TulisHanziPage() {
  const params = useParams()
  const router = useRouter()
  const searchParams = useSearchParams()
  const deckId = Number(params.id)
  const isPersonal = searchParams.get("personal") === "true"
  const supa = useSupabase()
  const { isGuest } = useGuest()
  const developerMode = useDeveloperMode()
  const guestLock = useGuestSessionLock("kosakata", deckId, { skip: isPersonal })

  const [cards, setCards] = React.useState<Card[]>([])
  const [loading, setLoading] = React.useState(true)
  const [idx, setIdx] = React.useState(0)
  // Posisi karakter yang sedang ditulis DI DALAM kosakata `idx` saat ini
  // (mis. kosakata "你好" -> charIdx 0 = "你", charIdx 1 = "好"). Reset ke 0
  // tiap kali pindah ke kosakata berikutnya.
  const [charIdx, setCharIdx] = React.useState(0)
  const [done, setDone] = React.useState(false)
  const [deckTitle, setDeckTitle] = React.useState("Latihan Menulis")
  const [deckLevel, setDeckLevel] = React.useState("")

  // `correct` = total kosakata yang sudah DISELESAIKAN (benar/salah tetap
  // dihitung selesai). `cleanCount` = subset yang selesai dalam batas
  // toleransi kesalahan (lihat WORD_MISTAKE_TOLERANCE) — inilah yang
  // dipakai sebagai "akurasi" sesungguhnya, karena writer.quiz tetap
  // membiarkan user coba lagi sampai benar, jadi "selesai" saja tidak
  // berarti "bersih".
  const [correct, setCorrect] = React.useState(0)
  const [cleanCount, setCleanCount] = React.useState(0)
  const [answered, setAnswered] = React.useState(0)
  const [streak, setStreak] = React.useState(0)
  const [lastResult, setLastResult] = React.useState<"correct" | "wrong" | null>(null)
  const [completedIds, setCompletedIds] = React.useState<Set<number>>(() => new Set())

  const [writerReady, setWriterReady] = React.useState(false)
  const [strictMode, setStrictMode] = React.useState(false)
  const [hintPlaying, setHintPlaying] = React.useState(false)
  const [mistakeCount, setMistakeCount] = React.useState(0)

  // Progres goresan karakter yang sedang berjalan — dipakai buat indikator
  // "goresan x/y" di atas kanvas, bukan cuma "selesai / belum".
  const [strokeCount, setStrokeCount] = React.useState<number | null>(null)
  const [strokeProgress, setStrokeProgress] = React.useState(0)


  const writerRef = React.useRef<HanziWriterLike | null>(null)
  const containerRef = React.useRef<HTMLDivElement>(null)
  const strictModeRef = React.useRef(false)
  const mistakeRef = React.useRef(0)        // mistake beruntun di goresan SEKARANG (buat retry strict-mode)
  const charMistakesRef = React.useRef(0)   // total mistake sepanjang karakter INI SAJA (buat cek "bersih" per karakter)
  const wordMistakesRef = React.useRef(0)   // akumulasi mistake sepanjang KOSAKATA ini (semua karakternya)
  const cancelledRef = React.useRef(false)
  const writerInitIdRef = React.useRef(0)
  const idxRef = React.useRef(0)
  const charIdxRef = React.useRef(0)
  const totalRef = React.useRef(0)

  React.useEffect(() => {
    async function load() {
      // eslint-disable-next-line
      let rawCards: any[] = []

      if (isPersonal) {
        // For personal decks, fetch from personal_cards table
        const { data: personalCards } = await supa
          .from("personal_cards")
          .select("id, hanzi, pinyin, arti")
          .eq("deck_id", deckId)
          .order("created_at", { ascending: true })

        rawCards = personalCards ?? []
        setDeckTitle("Deck Personal")
        setDeckLevel("Latihan Bebas")
      } else {
        // For regular flashcard decks
        const { data: setData } = await supa
          .from("flashcard_sets")
          .select("title, description, hsk_level")
          .eq("id", deckId)
          .maybeSingle()

        if (setData) {
          setDeckTitle(setData.title ?? "Latihan Menulis")
          const parts = [setData.description, setData.hsk_level ? `HSK ${setData.hsk_level}` : null].filter(Boolean)
          setDeckLevel(parts.length > 0 ? parts.join(" - ") : "")
        }

        const { data } = await supa
          .from("flashcard_cards")
          .select("id, hanzi, pinyin, arti")
          .eq("set_id", deckId)
          .order("created_at", { ascending: true })

        rawCards = data ?? []
      }

      // Ambil contoh kalimat per KATA ASAL (bukan per karakter) — sama
      // persis pola di halaman Nada — supaya tiap karakter yang berasal
      // dari kata yang sama menunjukkan contoh kalimat yang sama juga.
      const exampleMap = await fetchWordExamplesForWords(
        supa,
        rawCards.map(card => ({ hanzi: card.hanzi ?? "", pinyin: card.pinyin, arti: card.arti })),
      )

      // Satu baris kosakata = SATU kartu, bukan dipecah per suku kata/karakter.
      // Karakter penyusunnya (`chars`) tetap ditulis berurutan satu-satu di
      // kanvas yang sama, tapi progres "Sisa Kartu" & hitungan sesi tetap
      // dihitung per KOSAKATA UTUH, bukan per karakter di dalamnya.
      const parsed: Card[] = []
      for (const c of rawCards) {
        const ex = c.hanzi ? exampleMap.get(c.hanzi) : undefined
        const chars = [...c.hanzi].filter(char => {
          const code = char.charCodeAt(0)
          return (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf)
        })
        if (chars.length === 0) continue
        parsed.push({
          id: c.id,
          hanzi: c.hanzi,
          chars,
          pinyin: c.pinyin,
          arti: c.arti,
          exampleSentence: ex?.hanzi,
          examplePinyin: ex?.pinyin,
          exampleTranslation: ex?.arti,
        })
      }

      setCards(parsed)
      totalRef.current = parsed.length
      setLoading(false)
    }
    load()
  }, [deckId, supa, isPersonal])

  const card = cards[idx]
  const total = cards.length
  const totalChars = React.useMemo(() => cards.reduce((sum, c) => sum + c.chars.length, 0), [cards])
  const progress = total > 0 ? (answered / total) * 100 : 0
  const accuracy = answered > 0 ? Math.round((cleanCount / answered) * 100) : 0
  const printHref = `/dashboard/tulis-hanzi?deck=${deckId}${isPersonal ? "&personal=true" : ""}`

  // Toleransi kesalahan per KOSAKATA (bukan per karakter) buat status
  // "Bersih"/streak. Kosakata multi-karakter jauh lebih rawan kena 1-2
  // salah goresan kecil dibanding kosakata 1 karakter, jadi syarat
  // "harus 100% tanpa salah sama sekali" kerasa nggak adil buat pemula.
  // Toleransi ini dihitung dari TOTAL kesalahan di semua karakter
  // penyusun kosakata itu, bukan per karakter.
  const WORD_MISTAKE_TOLERANCE = 3

  function startQuiz(writer: HanziWriterLike, currentCard: Card, chIdx: number, initId: number) {
    if (writerRef.current !== writer || writerInitIdRef.current !== initId || cancelledRef.current) return
    mistakeRef.current = 0
    charMistakesRef.current = 0
    setMistakeCount(0)
    setStrokeProgress(0)

    writer.quiz({
      onMistake: (strokeData) => {
        if (writerRef.current !== writer || writerInitIdRef.current !== initId || cancelledRef.current) return
        const currentStrokeMistakes = mistakeRef.current + 1
        mistakeRef.current = currentStrokeMistakes
        charMistakesRef.current += 1
        setMistakeCount(currentStrokeMistakes)
        playWrongSfx()

        if (strictModeRef.current && currentStrokeMistakes >= 3) {
          mistakeRef.current = 0
          setMistakeCount(0)
          initWriter(currentCard, chIdx)
        }
      },
      onCorrectStroke: () => {
        if (writerRef.current !== writer || writerInitIdRef.current !== initId || cancelledRef.current) return
        mistakeRef.current = 0
        setMistakeCount(0)
        setStrokeProgress(p => p + 1)
      },
      onComplete: () => {
        if (writerRef.current !== writer || writerInitIdRef.current !== initId || cancelledRef.current) return

        const isLastChar = chIdx >= currentCard.chars.length - 1

        if (!isLastChar) {
          // Masih ada karakter berikutnya DI KOSAKATA YANG SAMA — lanjut
          // tanpa menambah hitungan kartu/progres, kosakata dianggap satu
          // unit utuh sampai semua karakternya selesai ditulis.
          wordMistakesRef.current += charMistakesRef.current
          setTimeout(() => {
            if (writerRef.current !== writer || writerInitIdRef.current !== initId || cancelledRef.current) return
            setCharIdx(chIdx + 1)
          }, 500)
          return
        }

        // Karakter terakhir kosakata ini selesai — baru di sini kosakata
        // dihitung "selesai" dan pengucapan kata UTUH diputar.
        speakMandarin(currentCard.hanzi)

        const isClean = wordMistakesRef.current + charMistakesRef.current <= WORD_MISTAKE_TOLERANCE
        playCorrectSfx()
        setAnswered(a => a + 1)
        setCorrect(c => c + 1)
        setCompletedIds(prev => {
          const next = new Set(prev)
          next.add(currentCard.id)
          return next
        })
        if (isClean) {
          setCleanCount(c => c + 1)
          setStreak(s => s + 1)
          setLastResult("correct")
        } else {
          setStreak(0)
          setLastResult("wrong")
        }

        setTimeout(() => {
          if (writerRef.current !== writer || writerInitIdRef.current !== initId || cancelledRef.current) return
          const nextIdx = idxRef.current + 1
          if (nextIdx >= totalRef.current) {
            setDone(true)
          } else {
            setIdx(nextIdx)
            setCharIdx(0)
          }
        }, 1200)
      },
    })
  }

  function initWriter(currentCard: Card, chIdx: number) {
    const char = currentCard.chars[chIdx]
    if (!containerRef.current || !char) return
    const initId = ++writerInitIdRef.current
    const previousWriter = writerRef.current
    writerRef.current = null
    previousWriter?.cancelQuiz()
    previousWriter?.destroy?.()
    setWriterReady(false)
    setHintPlaying(false)
    setStrokeCount(null)
    setStrokeProgress(0)
    containerRef.current.innerHTML = ""
    mistakeRef.current = 0
    charMistakesRef.current = 0
    setMistakeCount(0)
    if (chIdx === 0) wordMistakesRef.current = 0

    const targetDiv = document.createElement("div")
    containerRef.current.appendChild(targetDiv)

    import("hanzi-writer").then(({ default: HanziWriter }) => {
      if (
        cancelledRef.current ||
        writerInitIdRef.current !== initId ||
        !containerRef.current?.contains(targetDiv)
      ) return

      const isDark = document.documentElement.classList.contains("dark")
      const writer = HanziWriter.create(targetDiv, char, {
        width: 260,
        height: 260,
        padding: 26,
        strokeColor: isDark ? "#e8e8f4" : "#0f172a",
        outlineColor: strictModeRef.current ? "rgba(0,0,0,0)" : isDark ? "#2a2a3e" : "#cbd5e1",
        drawingColor: isDark ? "#4ade80" : "#10b981",
        drawingWidth: 6,
        showOutline: !strictModeRef.current,
        showCharacter: false,
        highlightOnComplete: true,
        highlightColor: isDark ? "#4ade80" : "#10b981",
      })
      writerRef.current = writer
      setWriterReady(true)

      // Jumlah goresan karakter — cuma buat badge "N Goresan" & progres
      // "x/y", tidak mempengaruhi penilaian quiz sama sekali. Tipe return
      // asli library ini `Promise<void | CharacterJson>` (bisa `void`
      // kalau gagal dimuat), jadi di-guard dulu sebelum diakses.
      HanziWriter.loadCharacterData(char)
        .then((charData: void | { strokes: string[] }) => {
          if (writerInitIdRef.current === initId && !cancelledRef.current && charData && Array.isArray(charData.strokes)) {
            setStrokeCount(charData.strokes.length)
          }
        })
        .catch(() => { /* badge goresan opsional, aman kalau gagal dimuat */ })

      startQuiz(writer, currentCard, chIdx, initId)
    })
  }

  React.useEffect(() => {
    idxRef.current = idx
    charIdxRef.current = charIdx
    const currentCard = cards[idx]
    if (!currentCard?.chars[charIdx] || !containerRef.current || loading) return
    cancelledRef.current = false
    initWriter(currentCard, charIdx)
    return () => {
      cancelledRef.current = true
      writerInitIdRef.current += 1
      const activeWriter = writerRef.current
      writerRef.current = null
      activeWriter?.cancelQuiz()
      activeWriter?.destroy?.()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cards, idx, charIdx, loading])

  function handleClear() {
    if (!card) return
    initWriter(card, charIdx)
  }

  function handleHint() {
    if (!writerRef.current || hintPlaying || !card) return
    const activeWriter = writerRef.current
    const initId = writerInitIdRef.current
    setHintPlaying(true)
    activeWriter.animateCharacter({
      onComplete: () => {
        if (writerRef.current !== activeWriter || writerInitIdRef.current !== initId || cancelledRef.current) return
        setHintPlaying(false)
        startQuiz(activeWriter, card, charIdx, initId)
      },
    })
  }

  function handleStrictMode() {
    const next = !strictMode
    setStrictMode(next)
    strictModeRef.current = next
    if (card) initWriter(card, charIdx)
  }

  function restart() {
    setIdx(0)
    setCharIdx(0)
    setDone(false)
    setCorrect(0)
    setCleanCount(0)
    setAnswered(0)
    setStreak(0)
    setLastResult(null)
    setCompletedIds(new Set())
  }

  function handleNextOrSkip() {
    if (idx + 1 >= total) setDone(true)
    else {
      setIdx(i => i + 1)
      setCharIdx(0)
    }
  }

  // Shortcut keyboard: Space = panduan animasi (paling sering dipakai
  // pas macet), R = ulangi karakter, S = Strict Mode — semua di-skip
  // kalau fokus lagi di input/textarea (tidak ada di halaman ini, tapi
  // jaga konsisten dgn pola Nada/Flashcard).
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return
      if (!card || done || loading) return

      if (e.code === "Space") {
        e.preventDefault()
        handleHint()
      } else if (e.key.toLowerCase() === "r") {
        e.preventDefault()
        handleClear()
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault()
        handleStrictMode()
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card, done, loading, hintPlaying, strictMode])

  React.useEffect(() => {
    if (!done || total === 0) return
    const target = Math.round((cleanCount / total) * 100)

    // Save score when session completes (but not for personal decks)
    if (!isPersonal) {
      saveUserScore("tulis_session", String(deckId), target).catch(() => { })
    }

  }, [done, total, cleanCount])

  if (isGuest && isPersonal && !developerMode.enabled) {
    return (
      <GuestLoginPrompt
        mode="locked"
        title="Latih deck pribadimu"
        description="Masuk gratis untuk membuat dan melatih deck kosakata pribadimu."
        backHref="/dashboard/flashcard"
      />
    )
  }

  if (guestLock.checking || loading) {
    return <PageLoader className={styles.page} />
  }

  if (guestLock.locked) {
    return (
      <GuestLoginPrompt
        mode="locked"
        description="Tanpa akun, kamu bisa mencoba 3 deck pertama HSK 1. Masuk gratis untuk membuka seluruh kosakata HSK 1–6 dan menyimpan progresmu."
        backHref="/dashboard/flashcard"
      />
    )
  }

  if (total === 0) {
    return (
      <div className={styles.page}>
        <div className="relative flex flex-col flex-1 items-center justify-center p-4 sm:p-6 bg-background overflow-y-auto overflow-x-hidden min-h-0">
          <div className="relative my-auto w-full max-w-[420px] overflow-hidden rounded-2xl border border-border/60 bg-card/95 shadow-2xl">
            <div className="flex flex-col items-center gap-6 p-6 text-center sm:p-7">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-muted/40 text-muted-foreground">
                <Inbox className="h-6 w-6" />
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">Belum Ada Kartu</h2>
              <Button variant="outline" className="h-11 w-full rounded-xl" onClick={() => router.back()}>Kembali</Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const pct = Math.round((cleanCount / total) * 100)
  const withMistakes = correct - cleanCount
  const ringColor = pct >= 80 ? "#34d399" : pct >= 50 ? "#f59e0b" : "#f87171"

  return (
    <div className={styles.page}>
      {done && (
        <SessionResultCard
          mode="overlay"
          title="Latihan Selesai"
          subtitle={`${total} kosakata ditulis`}
          shareMeta={{
            sessionType: "Latihan Menulis",
            title: deckTitle,
            subtitle: `${total} kosakata ditulis`,
            hskLevel: extractHskLevel(deckLevel),
          }}
          accuracy={pct}
          accuracyColor={ringColor}
          accuracyLabel="Akurasi Bersih"
          stats={[
            { label: "Bersih", value: cleanCount, tone: "positive" },
            { label: "Ada Salah", value: withMistakes, tone: "warn" },
          ]}
          actions={
            <div className="grid w-full grid-cols-2 gap-2.5">
              <Button variant="outline" className="h-11 rounded-xl" onClick={() => router.back()}>
                Kembali
              </Button>
              <Button className="h-11 rounded-xl" onClick={restart}>
                Ulangi
              </Button>
            </div>
          }
        />
      )}
      <div
        className={`flex flex-col flex-1 relative z-10 min-h-0${done ? " pointer-events-none" : ""}`}
        aria-hidden={done || undefined}
      >
        {/* Header — pakai PracticeHeader + LightningProgressBar (seragam dengan Latihan Nada) */}
        <PracticeHeader
          title={deckTitle}
          subtitle={deckLevel}
          showStats
          collapsibleStats
          streakCount={streak}
          lastAnswerResult={lastResult}
          stats={[
            { icon: CheckCircle2, label: "Akurasi Sesi", value: `${accuracy}%`, progressPercent: accuracy },
            {
              icon: Flame,
              label: <><span className="hidden sm:inline">Bersih </span>Beruntun</>,
              value: streak,
            },
            { icon: ListChecks, label: "Sisa Kartu", value: total - idx },
          ]}
        >
          <LightningProgressBar
            progress={progress}
            streak={streak}
            lastAnswerResult={lastResult}
            badgeContent={`${idx + 1}/${total}`}
            animKey={answered}
          />
        </PracticeHeader>

        {/* Layout 2 panel di desktop: Kiri = latihan & panduan interaktif, Kanan = urutan goresan + cetak PDF */}
        <div className="flex-1 flex flex-col items-center justify-start px-4 sm:px-6 pt-4 md:pt-6 pb-8">
          <div className="mx-auto grid w-full max-w-4xl grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-6">
            {/* Panel Kiri: Info kosakata + Kanvas Tianzige + Kontrol + Contoh */}
            <div className="flex flex-col gap-2.5 w-full">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1">
                Latihan Menulis
              </h2>
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-border/60 bg-card/80 p-5 w-full">
              <div className="flex flex-col items-center gap-1 text-center">
                <div className="flex items-center gap-2">
                  {card.chars.length > 1 ? (
                    <div className="flex items-center gap-1.5 font-hanzi text-3xl">
                      {card.chars.map((ch, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setCharIdx(i)}
                          className={`cursor-pointer transition-colors ${
                            i === charIdx
                              ? "text-foreground"
                              : i < charIdx
                                ? "text-muted-foreground/40 hover:text-muted-foreground"
                                : "text-muted-foreground/70 hover:text-foreground"
                          }`}
                        >
                          {ch}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <span className="font-hanzi text-3xl text-foreground">{card.hanzi}</span>
                  )}
                  <button
                    type="button"
                    onClick={() => speakMandarin(card.hanzi)}
                    className="p-1.5 rounded-full bg-primary/10 hover:bg-primary/20 text-primary transition-colors cursor-pointer"
                    title="Dengarkan pelafalan"
                    aria-label={`Dengarkan pelafalan ${card.hanzi}`}
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
                <TonePinyin text={card.pinyin} className="text-lg text-primary font-medium" />
                <span className="text-sm text-muted-foreground">{card.arti}</span>
                {strokeCount !== null && (
                  <div className="flex items-center gap-1.5 mt-1">
                    <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted/50 text-[11px] font-semibold text-muted-foreground">
                      <Layers className="h-3 w-3" />
                      {strokeCount} Goresan
                    </span>
                    <span className="px-2 py-0.5 rounded-full border border-primary/25 bg-primary/10 text-[11px] font-semibold text-primary tabular-nums">
                      {strokeProgress}/{strokeCount}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center gap-3 w-full">
                {/* Kanvas + garis bantu 田字格 */}
                <div className="relative rounded-3xl border-2 border-border/50 bg-background p-3 shadow-sm shrink-0">
                  <TianzigeGrid />
                  <div ref={containerRef} className="relative z-10 w-[260px] h-[260px]" />
                  {!writerReady && (
                    <div className="absolute inset-0 z-20 flex items-center justify-center rounded-3xl bg-card">
                      <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
                    </div>
                  )}
                  {hintPlaying && (
                    <div className="absolute top-3 left-3 z-20 bg-primary/20 border border-primary/40 text-primary text-[10px] font-bold px-2 py-0.5 rounded-full animate-pulse">
                      PANDUAN
                    </div>
                  )}
                  {strictMode && (
                    <div className="absolute top-3 right-3 z-20 bg-amber-500/20 border border-amber-500/40 text-amber-600 dark:text-amber-400 text-[10px] font-bold px-2 py-0.5 rounded-full">
                      STRICT
                    </div>
                  )}
                  {mistakeCount > 0 && (
                    <div className="absolute bottom-3 left-3 z-20 flex gap-1">
                      {[1, 2, 3].map(n => (
                        <div key={n} className={`h-2.5 w-2.5 rounded-full ${mistakeCount >= n ? "bg-red-500" : "bg-muted"}`} />
                      ))}
                    </div>
                  )}
                </div>

                {/* 3 tombol kontrol */}
                <div className="grid w-full max-w-[288px] grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={handleClear}
                    title="Ulangi karakter ini (R)"
                    aria-label="Ulangi karakter ini"
                    className="flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl border border-border/60 bg-background text-muted-foreground shadow-sm transition-all hover:border-primary/50 hover:text-foreground active:scale-95 cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span className="text-[11px] font-medium">Ulangi <span className="hidden sm:inline text-muted-foreground/70">· R</span></span>
                  </button>

                  <button
                    type="button"
                    onClick={handleHint}
                    disabled={hintPlaying || !writerReady}
                    title="Tampilkan panduan animasi (Space)"
                    aria-label="Tampilkan panduan animasi"
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl border shadow-sm transition-all active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer ${hintPlaying
                        ? "border-primary/60 bg-primary/20 text-primary"
                        : "border-border/60 bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"
                      }`}
                  >
                    <Eye className="h-4 w-4" />
                    <span className="text-[11px] font-medium">Panduan</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleStrictMode}
                    title="Strict Mode: sembunyikan panduan garis (S)"
                    aria-label="Strict Mode"
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-2xl border shadow-sm transition-all active:scale-95 cursor-pointer ${strictMode
                        ? "border-amber-500/60 bg-amber-500/20 text-amber-600 dark:text-amber-400"
                        : "border-border/60 bg-background text-muted-foreground hover:border-primary/50 hover:text-foreground"
                      }`}
                  >
                    <Shield className="h-4 w-4" />
                    <span className="text-[11px] font-medium">Strict <span className="hidden sm:inline text-muted-foreground/70">· S</span></span>
                  </button>
                </div>

                {/* Contoh penggunaan */}
                {card.exampleSentence && (
                  <div className="w-full flex flex-col gap-1.5 p-3.5 rounded-xl border border-border/50 bg-background/70">
                    <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                      Contoh · penggunaan
                    </div>
                    <div className="flex items-center gap-2">
                      <div
                        className="font-hanzi text-xl text-foreground cursor-pointer hover:text-primary transition-colors"
                        onClick={() => speakMandarin(card.exampleSentence!)}
                      >
                        {card.exampleSentence}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakMandarin(card.exampleSentence!)}
                        className="p-1 rounded-full hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors cursor-pointer shrink-0"
                        title="Dengarkan contoh kalimat"
                        aria-label="Dengarkan contoh kalimat"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    </div>
                    {card.examplePinyin && (
                      <TonePinyin text={card.examplePinyin} className="text-sm text-primary font-medium" />
                    )}
                    {card.exampleTranslation && (
                      <div className="text-xs text-muted-foreground">{card.exampleTranslation}</div>
                    )}
                  </div>
                )}
              </div>
              </div>
            </div>

            {/* Panel Kanan: Cetak PDF Deck + Urutan Goresan + Daftar Kata */}
            <aside className="flex flex-col gap-2.5 w-full">
              <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground px-1">
                Panduan &amp; Lembar Cetak
              </h2>
              <div className="flex flex-col gap-4">
              {/* Kartu Cetak PDF */}
              <div className="rounded-2xl border border-border/60 bg-card/80 p-4 flex flex-col gap-3">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Printer className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold text-foreground">
                      Lembar Latihan Kertas (PDF)
                    </h2>
                    <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
                      Cetak seluruh {total} kata ({totalChars} karakter) dari deck ini untuk latihan tulis tangan di kertas.
                    </p>
                  </div>
                </div>
                <Link
                  href={printHref}
                  className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-opacity hover:opacity-90"
                >
                  <Printer className="h-4 w-4" aria-hidden="true" />
                  Buka Lembar Cetak PDF
                </Link>
              </div>

              {/* Urutan Goresan Step-by-Step */}
              <div className="rounded-2xl border border-border/60 bg-card/80 p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold text-foreground">
                    Urutan Goresan: <span className="font-hanzi text-base text-primary">{card.chars[charIdx]}</span>
                  </h2>
                  {strokeCount !== null && (
                    <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                      {strokeCount} langkah
                    </span>
                  )}
                </div>
                <StrokeOrderDisplay char={card.chars[charIdx]} />
              </div>

              {/* Daftar Kata Deck untuk lompat cepat */}
              <div className="rounded-2xl border border-border/60 bg-card/80 p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-foreground">Daftar Kata Deck</h2>
                  <span className="text-[11px] text-muted-foreground tabular-nums">
                    {completedIds.size}/{total} selesai
                  </span>
                </div>
                <div className="flex max-h-56 flex-wrap gap-1.5 overflow-y-auto px-0.5 pt-0.5 pb-1.5">
                  {cards.map((c, i) => {
                    const isActive = i === idx
                    const isDone = completedIds.has(c.id)
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => { setIdx(i); setCharIdx(0) }}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 font-hanzi text-sm transition-colors cursor-pointer ${
                          isActive
                            ? "border-primary bg-primary/15 text-primary font-semibold"
                            : isDone
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "border-border/50 bg-background/70 text-foreground/80 hover:border-primary/40"
                        }`}
                      >
                        {c.hanzi}
                      </button>
                    )
                  })}
                </div>
              </div>
              </div>
            </aside>
          </div>
        </div>

        {/* Sticky footer konsisten dengan Latihan Nada */}
        <footer className="sticky bottom-0 z-20 shrink-0 border-t border-border/50 bg-background/85 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Button variant="outline" className="h-10 rounded-xl px-4 text-sm" onClick={() => router.back()}>
              ← Kembali
            </Button>
            <Button
              variant="outline"
              className="h-10 rounded-xl px-6 text-sm font-semibold sm:min-w-36"
              onClick={handleNextOrSkip}
            >
              {idx + 1 >= total ? "Selesai" : "Lewati →"}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  )
}
