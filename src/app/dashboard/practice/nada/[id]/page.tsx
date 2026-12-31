"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   page.tsx -- Practice Nada - Tone Training Session */

import * as React from "react"
import { PageLoader } from "@/components/page-loader"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import { CheckCircle2, XCircle, Ear, Eye, Flame, Inbox, ListChecks, Turtle, Volume2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { LightningProgressBar } from "@/components/ui/lightning-progress-bar"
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
  hanzi: string        // kata utuh, bisa 1+ suku kata (mis. "你好")
  pinyin: string        // pinyin utuh kata (mis. "nǐ hǎo")
  arti: string
  tones: number[]        // nada tiap suku kata, urut sesuai hanzi (mis. [3, 3])
  syllables: string[]    // base syllable TANPA tanda nada, sejajar dgn `tones`
  // (mis. ["ni", "hao"]) — dipakai buat regenerate
  // pinyin bertanda nada tiap kombinasi jawaban.
  exampleSentence?: string
  examplePinyin?: string
  exampleTranslation?: string
}

const TONE_COLORS: Record<number, string> = {
  1: "text-red-600 dark:text-red-400", 2: "text-amber-600 dark:text-amber-400", 3: "text-emerald-600 dark:text-emerald-400", 4: "text-sky-600 dark:text-sky-400", 0: "text-muted-foreground",
}
const TONE_MARKS: Record<number, string> = {
  1: "‾", 2: "↗", 3: "↓↑", 4: "↘", 0: "·",
}
const TONE_LABELS: Record<number, string> = {
  1: "Nada 1 — Datar ‾", 2: "Nada 2 — Naik ↗", 3: "Nada 3 — Turun-Naik ↓↑", 4: "Nada 4 — Turun ↘", 0: "Nada 0 — Ringan ·",
}

const TONE_REFERENCE = [
  { tone: 1, hanzi: "妈", pinyin: "mā", code: "55", label: "Datar" },
  { tone: 2, hanzi: "麻", pinyin: "má", code: "35", label: "Naik" },
  { tone: 3, hanzi: "马", pinyin: "mǎ", code: "214", label: "Turun-Naik" },
  { tone: 4, hanzi: "骂", pinyin: "mà", code: "51", label: "Turun" },
] as const

const TONE_PATH: Record<number, string> = {
  1: "M6 10 L46 10",
  2: "M6 24 Q26 17 46 10",
  3: "M6 28 Q20 40 46 17",
  4: "M6 10 L46 37",
}

function PitchContour({ tone, className = "w-12 h-8" }: { tone: number; className?: string }) {
  return (
    <svg viewBox="0 0 52 46" className={`${className} ${TONE_COLORS[tone] ?? "text-muted-foreground"}`} aria-hidden="true">
      <line x1="4" y1="10" x2="48" y2="10" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="2 3" />
      <line x1="4" y1="24" x2="48" y2="24" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="2 3" />
      <line x1="4" y1="37" x2="48" y2="37" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="2 3" />
      {TONE_PATH[tone] ? (
        <path
          d={TONE_PATH[tone]}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <circle cx="26" cy="24" r="4" fill="currentColor" />
      )}
    </svg>
  )
}

function detectToneSandhi(hanzi: string, tones: number[]): string | null {
  const chars = [...hanzi].filter(isHanziChar)
  if (chars.length !== tones.length || chars.length < 2) return null

  for (let i = 0; i < chars.length - 1; i++) {
    const ch = chars[i]
    const next = tones[i + 1]
    if (ch === "不" && next === 4 && tones[i] === 2) {
      return "Aturan sandhi: 不 aslinya nada 4 (bù), tapi diucapkan nada 2 (bú) sebelum nada 4."
    }
    if (ch === "一" && next === 4 && tones[i] === 2) {
      return "Aturan sandhi: 一 aslinya nada 1 (yī), tapi diucapkan nada 2 (yí) sebelum nada 4."
    }
    if (ch === "一" && [1, 2, 3].includes(next) && tones[i] === 4) {
      return "Aturan sandhi: 一 aslinya nada 1 (yī), tapi diucapkan nada 4 (yì) sebelum nada 1/2/3."
    }
    if (tones[i] === 3 && next === 3) {
      return "Aturan sandhi: dua nada 3 berurutan diucapkan seperti nada 2 + nada 3."
    }
  }
  return null
}

function extractTone(pinyin: string): number {
  const toneMap: Record<string, number> = {
    ā: 1, á: 2, ǎ: 3, à: 4,
    ē: 1, é: 2, ě: 3, è: 4,
    ī: 1, í: 2, ǐ: 3, ì: 4,
    ō: 1, ó: 2, ǒ: 3, ò: 4,
    ū: 1, ú: 2, ǔ: 3, ù: 4,
    ǖ: 1, ǘ: 2, ǚ: 3, ǜ: 4,
  }
  for (const char of pinyin) {
    if (toneMap[char]) return toneMap[char]
  }
  return 0
}

// Hapus tanda diakritik nada dari sebuah syllable, balikin bentuk dasarnya
// (mis. "hǎo" -> "hao"). Dipakai supaya kita bisa regenerate syllable
// dengan nada berbeda saat bikin pilihan jawaban.
function stripToneMarks(syllable: string): string {
  const map: Record<string, string> = {
    ā: "a", á: "a", ǎ: "a", à: "a",
    ē: "e", é: "e", ě: "e", è: "e",
    ī: "i", í: "i", ǐ: "i", ì: "i",
    ō: "o", ó: "o", ǒ: "o", ò: "o",
    ū: "u", ú: "u", ǔ: "u", ù: "u",
    ǖ: "ü", ǘ: "ü", ǚ: "ü", ǜ: "ü",
  }
  return [...syllable].map(ch => map[ch] ?? ch).join("")
}

const TONE_VOWEL_MARKS: Record<string, string[]> = {
  a: ["a", "ā", "á", "ǎ", "à"],
  e: ["e", "ē", "é", "ě", "è"],
  i: ["i", "ī", "í", "ǐ", "ì"],
  o: ["o", "ō", "ó", "ǒ", "ò"],
  u: ["u", "ū", "ú", "ǔ", "ù"],
  ü: ["ü", "ǖ", "ǘ", "ǚ", "ǜ"],
}

// Tempelkan tanda nada ke base syllable (tanpa diakritik) sesuai aturan
// penempatan nada standar pinyin: prioritas 'a' -> 'e' -> 'ou' (tanda di 'o')
// -> vokal terakhir dalam syllable (menangani kasus seperti "ui" -> i,
// "iu" -> u, "uo"/"duo" -> o, dst).
function applyToneToSyllable(baseSyllable: string, tone: number): string {
  if (!tone || tone === 0 || !baseSyllable) return baseSyllable
  const lower = baseSyllable.toLowerCase()

  let markIndex = -1
  const aIdx = lower.indexOf("a")
  const eIdx = lower.indexOf("e")
  const ouIdx = lower.indexOf("ou")

  if (aIdx !== -1) markIndex = aIdx
  else if (eIdx !== -1) markIndex = eIdx
  else if (ouIdx !== -1) markIndex = ouIdx
  else {
    for (let i = lower.length - 1; i >= 0; i--) {
      if ("iouü".includes(lower[i])) { markIndex = i; break }
    }
  }

  if (markIndex === -1) return baseSyllable

  const vowelChar = lower[markIndex]
  const marks = TONE_VOWEL_MARKS[vowelChar]
  if (!marks) return baseSyllable

  const marked = marks[tone] ?? vowelChar
  return baseSyllable.slice(0, markIndex) + marked + baseSyllable.slice(markIndex + 1)
}

// Ubah kombinasi nada (mis. [3, 3]) jadi string pinyin bertanda nada utuh
// (mis. "nǐ hǎo"), berdasarkan base syllables kata tsb. Dipakai untuk
// menampilkan pilihan jawaban sebagai pinyin asli, bukan angka nada.
function comboToPinyin(baseSyllables: string[], combo: number[]): string {
  return combo.map((tone, i) => applyToneToSyllable(baseSyllables[i] ?? "", tone)).join(" ")
}

// Pecah SATU token (hasil split spasi) jadi satu atau lebih suku kata.
// Penting: token seperti "kèqi" atau "guānxi" itu 2 suku kata yang
// nempel tanpa spasi (umum buat kata majemuk 2-karakter), jadi tetap
// harus dipecah lebih lanjut lewat algoritma ini, bukan diperlakukan
// sebagai 1 suku kata utuh.
function splitSyllableToken(token: string): string[] {
  const vowels = "aeiouüāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ"
  const initials = ["zh", "ch", "sh", "b", "p", "m", "f", "d", "t", "n", "l", "g", "k", "h", "j", "q", "x", "r", "z", "c", "s", "y", "w"]
  const syllables: string[] = []
  let pos = 0

  while (pos < token.length) {
    let end = pos
    const rest = token.slice(pos).toLowerCase()
    const initial = initials.find(ini => rest.startsWith(ini))
    if (initial) end += initial.length

    let hasVowel = false
    while (end < token.length && vowels.includes(token[end].toLowerCase())) {
      hasVowel = true
      end++
    }

    if (hasVowel && end < token.length) {
      const tail = token.slice(end).toLowerCase()
      if (tail.startsWith("ng")) end += 2
      else if ((tail[0] === "n" || tail[0] === "r") && !vowels.includes(tail[1] || "")) end += 1
    }

    if (end <= pos) break
    syllables.push(token.slice(pos, end))
    pos = end
  }

  return syllables.length ? syllables : [token]
}

// Pecah pinyin utuh sebuah kata jadi array per-suku-kata. Dipisah spasi
// dulu (kalau ada), TAPI tiap token hasil split itu tetap diproses lewat
// splitSyllableToken — supaya token gabungan seperti "kèqi" (客气) atau
// "guānxi" (关系) tetap kepecah jadi ["kè","qi"] / ["guān","xi"], bukan
// dianggap 1 suku kata utuh cuma karena ada spasi di bagian lain string.
// Sebelumnya, begitu ADA spasi di mana pun dalam string, seluruh string
// langsung di-split-spasi tanpa pemecahan lebih lanjut — itu bikin jumlah
// suku kata < jumlah karakter hanzi untuk kata 3+ karakter, dan tone
// karakter belakangan salah dipetakan (fallback ke suku kata pertama).
function splitPinyinSyllables(pinyin: string): string[] {
  const trimmed = pinyin.trim()
  if (!trimmed) return []
  return trimmed.split(/\s+/).filter(Boolean).flatMap(splitSyllableToken)
}

function isHanziChar(char: string): boolean {
  const code = char.charCodeAt(0)
  return (code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf)
}

// Kartu tetap utuh sebagai kata (bisa multi-suku-kata), bukan dipecah
// per-karakter. Tiap kata dapat array nada per suku kata, mis. "你好" ->
// [3, 3], plus base syllables tanpa tanda nada ["ni", "hao"] buat
// regenerate pinyin pilihan jawaban. Kata yang punya suku kata bernada 0
// (ringan / tidak terbaca), atau jumlah suku kata pinyin tidak pas dengan
// jumlah karakter hanzi, dibuang dari kuis — karena pilihan jawaban
// dibatasi ke kombinasi nada 1-4 saja.
function buildWordCards(
  cards: Array<{
    id: number
    hanzi: string
    pinyin: string
    arti: string
    exampleSentence?: string
    examplePinyin?: string
    exampleTranslation?: string
  }>
): Card[] {
  return cards.flatMap(card => {
    const hanziChars = [...card.hanzi].filter(isHanziChar)
    const syllables = splitPinyinSyllables(card.pinyin)
    if (hanziChars.length === 0) return []

    // Kalau jumlah suku kata hasil parsing tetap tidak pas dengan jumlah
    // karakter hanzi (mis. data pinyin di database memang tidak lengkap/
    // rusak), JANGAN fallback diam-diam ke syllables[0] — itu dulu bikin
    // karakter belakangan kartu 3+ suku kata salah dapat tone (lihat bug
    // 不客气 / 没关系). Lebih aman skip kartu ini dari kuis nada.
    if (syllables.length !== hanziChars.length) return []

    const tones = syllables.map(extractTone)
    const baseSyllables = syllables.map(stripToneMarks)

    if (tones.some(t => t === 0)) return []

    return [{
      id: card.id,
      hanzi: card.hanzi,
      pinyin: card.pinyin,
      arti: card.arti,
      tones,
      syllables: baseSyllables,
      exampleSentence: card.exampleSentence,
      examplePinyin: card.examplePinyin,
      exampleTranslation: card.exampleTranslation,
    }]
  })
}

function toneComboKey(combo: number[]): string {
  return combo.join("-")
}

function randomToneCombo(length: number): number[] {
  return Array.from({ length }, () => Math.floor(Math.random() * 4) + 1)
}

// Kata 1 suku kata: tetap 4 pilihan tunggal nada 1-4 (perilaku lama).
// Kata multi-suku-kata: jawaban adalah kombinasi nada penuh (mis. [3,3]),
// dan 3 distraktor kombinasi acak di-generate — dijamin beda dari jawaban
// benar & beda satu sama lain (dedup lewat Set), lalu diacak urutannya.
// Catatan: fungsi ini tetap kerja di level "kombinasi nada" (number[][])
// buat validasi benar/salah — konversi ke pinyin cuma soal tampilan,
// lihat comboToPinyin().
function generateChoices(correctTones: number[]): number[][] {
  if (correctTones.length === 1) {
    return [[1], [2], [3], [4]]
  }

  const seen = new Set<string>([toneComboKey(correctTones)])
  const distractors: number[][] = []
  let attempts = 0
  const maxAttempts = 500

  while (distractors.length < 3 && attempts < maxAttempts) {
    attempts++
    const combo = randomToneCombo(correctTones.length)
    const key = toneComboKey(combo)
    if (seen.has(key)) continue
    seen.add(key)
    distractors.push(combo)
  }

  const all = [correctTones, ...distractors]
  for (let i = all.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
      ;[all[i], all[j]] = [all[j], all[i]]
  }
  return all
}

function toneCombosEqual(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((t, i) => t === b[i])
}

// Badge hasil (benar/salah) full SVG — pengganti emoji. Saat benar,
// muncul "burst" garis radial 8 arah di belakang lingkaran ikon, warnanya
// ngikutin palet emerald/red yang sudah dipakai di seluruh halaman ini,
// jadi tidak menambah asset/warna baru. Saat salah, cuma lingkaran ikon X
// tanpa burst — biar feedback gagal tetap tenang, tidak berlebihan.
function ResultBadge({ correct }: { correct: boolean }) {
  return (
    <div className="relative flex items-center justify-center h-14 w-14">
      {correct && (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 h-full w-full text-emerald-500 animate-in zoom-in-50 fade-in duration-500"
        >
          {Array.from({ length: 8 }).map((_, i) => {
            const angle = (i / 8) * Math.PI * 2
            const x1 = 50 + Math.cos(angle) * 36
            const y1 = 50 + Math.sin(angle) * 36
            const x2 = 50 + Math.cos(angle) * 47
            const y2 = 50 + Math.sin(angle) * 47
            return (
              <line
                key={i}
                x1={x1} y1={y1} x2={x2} y2={y2}
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
                opacity={0.55}
              />
            )
          })}
        </svg>
      )}
      <div
        className={`relative z-10 flex items-center justify-center h-11 w-11 rounded-full animate-in zoom-in-75 duration-300 ${correct ? "bg-emerald-500/15 text-emerald-500" : "bg-red-500/15 text-red-500"
          }`}
      >
        {correct ? <CheckCircle2 className="h-6 w-6" /> : <XCircle className="h-6 w-6" />}
      </div>
    </div>
  )
}

export default function NadaPracticePage() {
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
  const [selected, setSelected] = React.useState<number[] | null>(null)
  const [showResult, setShowResult] = React.useState(false)
  const [correct, setCorrect] = React.useState(0)
  const [done, setDone] = React.useState(false)
  const [deckTitle, setDeckTitle] = React.useState("Latihan Nada")
  const [deckLevel, setDeckLevel] = React.useState("")
  // Berapa soal sudah dijawab (benar + salah) — dipakai buat akurasi sesi
  // real-time di header, terpisah dari `idx` karena `idx` cuma nunjukin
  // posisi soal, bukan berapa yang sudah benar-benar dijawab.
  const [answered, setAnswered] = React.useState(0)
  // Benar beruntun (reset ke 0 begitu salah satu kali) — metrik yang lebih
  // relevan buat drilling nada dibanding stat SRS ala flashcard.
  const [streak, setStreak] = React.useState(0)
  const [lastResult, setLastResult] = React.useState<"correct" | "wrong" | null>(null)
  const [blindMode, setBlindMode] = React.useState(true)
  const [slowMode, setSlowMode] = React.useState(false)
  const [autoPlay, setAutoPlay] = React.useState(true)
  const audioRate = slowMode ? 0.6 : 0.9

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
          setDeckTitle(setData.title ?? "Latihan Nada")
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

      const exampleMap = await fetchWordExamplesForWords(
        supa,
        rawCards.map(card => ({ hanzi: card.hanzi ?? "", pinyin: card.pinyin, arti: card.arti })),
      )

      const cardsWithExamples = rawCards.map(card => {
        const ex = card.hanzi ? exampleMap.get(card.hanzi) : undefined
        return {
          ...card,
          exampleSentence: ex?.hanzi ?? `${card.hanzi}。`,
          examplePinyin: ex?.pinyin ?? card.pinyin,
          exampleTranslation: ex?.arti ?? card.arti,
        }
      })

      setCards(buildWordCards(cardsWithExamples))
      setLoading(false)
    }
    load()
  }, [deckId, supa, isPersonal])

  const total = cards.length
  const q = cards[idx]
  const progress = total > 0 ? (answered / total) * 100 : 0

  const choices = React.useMemo(() => {
    if (!q) return []
    return generateChoices(q.tones)
  }, [idx, q])

  function handleSelect(combo: number[]) {
    if (showResult) return
    setSelected(combo)
    setShowResult(true)
    setAnswered(a => a + 1)
    speakMandarin(q.hanzi, { rate: audioRate })
    if (toneCombosEqual(combo, q.tones)) {
      playCorrectSfx()
      setCorrect(c => c + 1)
      setStreak(s => s + 1)
      setLastResult("correct")
    } else {
      playWrongSfx()
      setStreak(0)
      setLastResult("wrong")
    }
  }

  function handleNext() {
    if (idx + 1 >= total) setDone(true)
    else { setIdx(i => i + 1); setSelected(null); setShowResult(false) }
  }

  function restart() {
    setIdx(0)
    setDone(false)
    setCorrect(0)
    setSelected(null)
    setShowResult(false)
    setStreak(0)
    setAnswered(0)
    setLastResult(null)
  }

  const accuracy = answered > 0 ? Math.round((correct / answered) * 100) : 0

  // Save score when session completes (but not for personal decks)
  React.useEffect(() => {
    if (done && !isPersonal && total > 0) {
      saveUserScore("nada_session", String(deckId), accuracy).catch(() => { })
    }
  }, [done, accuracy, deckId, isPersonal, total])

  // Auto-play audio saat pindah soal (selalu aktif di Mode Telinga).
  React.useEffect(() => {
    if (!q || done || loading || (!autoPlay && !blindMode)) return
    const timer = window.setTimeout(() => {
      speakMandarin(q.hanzi, { rate: audioRate })
    }, 160)
    return () => window.clearTimeout(timer)
  }, [idx, q, done, loading, autoPlay, blindMode, audioRate])

  // Shortcut keyboard: Space/Enter buat lanjut ke soal berikutnya setelah
  // jawaban ditampilkan (paralel sama pola flip flashcard), dan angka
  // 1-4 buat langsung pilih jawaban sesuai POSISI di grid 2x2 (bukan
  // makna rating seperti di flashcard — di sini benar-benar cuma memilih
  // kotak ke berapa) selama belum menjawab.
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null
      if (target && ["INPUT", "TEXTAREA"].includes(target.tagName)) return
      if (!q || done) return

      if (e.key === "r" || e.key === "R") {
        e.preventDefault()
        speakMandarin(q.hanzi, { rate: audioRate })
        return
      }

      if (showResult) {
        if (e.code === "Space" || e.key === "Enter") {
          e.preventDefault()
          handleNext()
        }
        return
      }

      const posByKey: Record<string, number> = { "1": 0, "2": 1, "3": 2, "4": 3 }
      const pos = posByKey[e.key]
      if (pos !== undefined && choices[pos]) {
        e.preventDefault()
        handleSelect(choices[pos])
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [q, done, showResult, choices, idx])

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
                <Inbox className="h-6 w-6" aria-hidden="true" />
              </div>
              <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground">Tidak Ada Soal</h2>
              <Button variant="outline" className="h-11 w-full rounded-xl" onClick={() => router.back()}>Kembali</Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const pct = Math.round((correct / total) * 100)
  const wrong = total - correct
  const ringColor = pct >= 80 ? "#34d399" : pct >= 50 ? "#f59e0b" : "#f87171"

  const isCorrectAnswer = selected ? toneCombosEqual(selected, q.tones) : false
  const sandhiNote = detectToneSandhi(q.hanzi, q.tones)
  const hideHanzi = blindMode && !showResult
  const hanziSizeClass = q.hanzi.length <= 2 ? "text-8xl" : q.hanzi.length <= 4 ? "text-6xl" : "text-4xl"

  return (
    <div className={styles.page}>
      {done && (
        <SessionResultCard
          mode="overlay"
          title="Latihan Selesai"
          subtitle={`${total} soal dijawab`}
          shareMeta={{
            sessionType: "Latihan Nada",
            title: deckTitle,
            subtitle: `${total} soal dijawab`,
            hskLevel: extractHskLevel(deckLevel),
          }}
          accuracy={pct}
          accuracyColor={ringColor}
          stats={[
            { label: "Benar", value: correct, tone: "positive" },
            { label: "Salah", value: wrong, tone: "negative" },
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
        {/*
          Header — pakai PracticeHeader (sama persis dgn swipe-flashcard-session,
          flashcard kumulatif, quiz, dst). Cuma 3 stat (bukan 4 kayak flashcard)
          karena "Jatuh Tempo"/"Sudah Dikuasai" itu SRS-specific dan nggak
          relevan buat kuis nada yang sifatnya cepat & biner:
          - Akurasi Sesi: satu-satunya yang 1:1 sama relevansinya dgn flashcard
          - Benar Beruntun: metrik konsistensi yang lebih pas buat drilling
            pola nada dibanding stat SRS
          - Sisa Soal: total - idx, info praktis "berapa lagi"
        */}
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
              label: <><span className="hidden sm:inline">Benar </span>Beruntun</>,
              value: streak,
            },
            { icon: ListChecks, label: "Sisa Soal", value: total - idx },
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

        <div className="flex-1 flex flex-col items-center justify-start gap-4 md:gap-5 px-4 sm:px-6 pt-4 md:pt-6 pb-8">
          <div className="w-full max-w-sm md:max-w-3xl mx-auto flex flex-col gap-4 md:gap-5">
            {/* Toolbar mode latihan & kontrol audio */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-xl border border-border/60 bg-card/70 p-0.5">
                <button
                  type="button"
                  onClick={() => { setBlindMode(true); setAutoPlay(true) }}
                  aria-pressed={blindMode}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${blindMode ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <Ear className="h-3.5 w-3.5" aria-hidden="true" />
                  Dengarkan
                </button>
                <button
                  type="button"
                  onClick={() => setBlindMode(false)}
                  aria-pressed={!blindMode}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${!blindMode ? "bg-primary/15 text-primary" : "text-muted-foreground hover:text-foreground"}`}
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Hanzi
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSlowMode(v => !v)}
                  aria-pressed={slowMode}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${slowMode ? "border-primary/40 bg-primary/10 text-primary" : "border-border/60 bg-card/70 text-muted-foreground hover:text-foreground"}`}
                  title="Putar lebih pelan untuk mendengar kontur nada"
                >
                  <Turtle className="h-3.5 w-3.5" aria-hidden="true" />
                  {slowMode ? "0.6×" : "Normal"}
                </button>
                <button
                  type="button"
                  onClick={() => setAutoPlay(v => !v)}
                  aria-pressed={autoPlay || blindMode}
                  disabled={blindMode}
                  className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer disabled:opacity-70 ${autoPlay || blindMode ? "border-primary/40 bg-primary/10 text-primary" : "border-border/60 bg-card/70 text-muted-foreground hover:text-foreground"}`}
                  title="Putar audio otomatis saat soal baru muncul"
                >
                  <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Auto
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[1fr_1.3fr] gap-4 md:gap-5">
              {/* Kartu Hanzi */}
              <div className="relative w-full max-w-sm mx-auto md:max-w-none md:mx-0">
                <div
                  role="button"
                  tabIndex={0}
                  aria-label={hideHanzi ? "Dengarkan audio soal" : `Dengarkan pelafalan ${q.hanzi}`}
                  className="group relative z-10 flex flex-col items-center justify-center gap-3 py-10 px-8 md:h-full rounded-3xl border border-border/50 bg-gradient-to-br from-card to-card/80 shadow-lg overflow-hidden cursor-pointer transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
                  onClick={() => speakMandarin(q.hanzi, { rate: audioRate })}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault()
                      speakMandarin(q.hanzi, { rate: audioRate })
                    }
                  }}
                >
                  {!hideHanzi && (
                    <div
                      aria-hidden="true"
                      className="absolute -right-6 -bottom-8 select-none pointer-events-none font-hanzi text-foreground/[0.06] dark:text-foreground/[0.1]"
                      style={{ fontSize: "8rem", lineHeight: 1, transform: "scaleX(-1) rotate(-8deg)" }}
                    >
                      {q.hanzi}
                    </div>
                  )}
                  {hideHanzi ? (
                    <div className="relative flex flex-col items-center gap-2 py-3">
                      <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary/10 text-primary transition-transform group-hover:scale-105">
                        <Volume2 className="h-8 w-8" aria-hidden="true" />
                      </span>
                      <span className="text-sm font-medium text-foreground">
                        Dengarkan nadanya
                      </span>
                    </div>
                  ) : (
                    <div
                      className={`relative font-hanzi ${hanziSizeClass} text-foreground transition-colors duration-200 group-hover:text-primary group-active:text-primary`}
                    >
                      {q.hanzi}
                    </div>
                  )}
                  <span className="relative text-xs text-muted-foreground/80">
                    Ketuk untuk dengar{slowMode ? " (pelan)" : ""}<span className="hidden sm:inline"> · R</span>
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      speakMandarin(q.hanzi, { rate: audioRate })
                    }}
                    className="absolute top-4 right-4 p-2 rounded-full bg-primary/10 hover:bg-primary/20 text-primary transition-colors cursor-pointer"
                    title="Dengarkan pelafalan (R)"
                    aria-label="Putar ulang pelafalan"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Grid 2x2 pilihan jawaban */}
              <div className="grid grid-cols-2 md:auto-rows-fr gap-3 w-full max-w-sm mx-auto md:max-w-none md:mx-0 md:h-full">
                {choices.map((combo, i) => {
                  const isCorrect = toneCombosEqual(combo, q.tones)
                  const isSelected = selected ? toneCombosEqual(selected, combo) : false
                  let cls = "relative flex flex-col items-center justify-center gap-1 p-4 rounded-2xl border-2 text-sm font-semibold h-auto transition-all duration-200 "
                  if (!showResult) {
                    cls += "border-border/50 bg-card/50 hover:border-primary/50 hover:bg-primary/5 hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 active:scale-[0.98] cursor-pointer"
                  } else if (isCorrect) {
                    cls += `border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 ${isSelected ? "scale-[1.02] shadow-lg" : ""}`
                  } else if (isSelected && !isCorrect) {
                    cls += "border-red-500 bg-red-500/10 text-red-600 dark:text-red-400 scale-[1.02] shadow-lg"
                  } else {
                    cls += "border-border/30 bg-card/20 opacity-50"
                  }

                  const choicePinyin = comboToPinyin(q.syllables, combo)

                  return (
                    <button key={i} className={cls} onClick={() => handleSelect(combo)} disabled={showResult}>
                      <span
                        aria-hidden="true"
                        className="hidden sm:inline-flex items-center justify-center absolute top-2.5 left-2.5 h-5 min-w-5 px-1 rounded-md border border-border/50 bg-muted/40 text-[10px] font-medium text-muted-foreground tabular-nums"
                      >
                        {i + 1}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <TonePinyin text={choicePinyin} className="text-lg font-bold" />
                      </div>
                      <span className="text-xs text-muted-foreground text-center leading-tight">
                        {combo.length === 1 ? TONE_LABELS[combo[0]] : combo.map(t => TONE_MARKS[t]).join(" ")}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/*
              Blok feedback digabung jadi SATU card 2 kolom bareng "Contoh
              penggunaan" — sebelumnya feedback (badge+status+pinyin) itu
              card sendiri yang isinya cuma dikit tapi lebar penuh, jadi
              banyak ruang kosong kiri-kanan pas di desktop. Sekarang:
              kolom kiri = hasil (ResultBadge SVG, status, streak chip,
              TonePinyin + chip nada per suku kata), kolom kanan = contoh
              kalimat. Kalau kartu itu kebetulan tidak punya contoh di DB,
              grid otomatis balik ke 1 kolom (`sm:grid-cols-2` cuma aktif
              kalau `q.exampleSentence` ada) jadi kolom hasil tetap full-
              width, tidak nyisain kolom kanan kosong. Di mobile (`grid-
              cols-1` default) tetap ditumpuk vertikal biar tidak sempit.
            */}
            {showResult && (
              <div
                key={idx}
                className={`animate-in fade-in zoom-in-95 duration-300 w-full rounded-2xl border overflow-hidden ${isCorrectAnswer ? "border-emerald-500/30" : "border-red-500/30"
                  }`}
              >
                <div className={`grid grid-cols-1 ${q.exampleSentence ? "sm:grid-cols-2" : ""}`}>
                  <div
                    className={`flex flex-col items-center justify-center gap-2 p-4 ${isCorrectAnswer ? "bg-emerald-500/10" : "bg-red-500/10"
                      } ${q.exampleSentence ? "border-b sm:border-b-0 sm:border-r border-border/20" : ""}`}
                  >
                    <ResultBadge correct={isCorrectAnswer} />

                    <div className="flex flex-col items-center gap-1">
                      <p className={`font-bold text-base ${isCorrectAnswer ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                        {isCorrectAnswer ? "Benar!" : "Belum Tepat"}
                      </p>

                      {isCorrectAnswer && streak >= 2 && (
                        <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-500/10 border border-orange-500/25 text-orange-400 text-xs font-semibold">
                          <Flame className="h-3 w-3" />
                          {streak} beruntun
                        </span>
                      )}
                    </div>

                    <div className="flex flex-col items-center gap-1.5">
                      <TonePinyin text={q.pinyin} className="text-lg font-bold" />
                      {q.arti && (
                        <p className="text-xs font-medium text-muted-foreground">{q.arti}</p>
                      )}
                      <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                        {q.tones.map((t, ti) => (
                          <div
                            key={ti}
                            className="flex flex-col items-center rounded-lg border border-border/40 bg-background/70 px-1.5 py-1"
                          >
                            <PitchContour tone={t} className="w-9 h-6" />
                            <span className={`text-[10px] font-bold leading-none ${TONE_COLORS[t]}`}>
                              Nada {t}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {q.exampleSentence && (
                    <div className="flex flex-col justify-center gap-1.5 p-4 bg-muted/10">
                      <div className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">
                        Contoh Kalimat:
                      </div>
                      <div className="flex items-center gap-2">
                        <div
                          className="font-hanzi text-xl text-foreground cursor-pointer hover:text-primary transition-colors"
                          onClick={() => speakMandarin(q.exampleSentence!, { rate: audioRate })}
                        >
                          {q.exampleSentence}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            speakMandarin(q.exampleSentence!, { rate: audioRate })
                          }}
                          className="p-1.5 rounded-full hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors cursor-pointer"
                          title="Dengarkan pengucapan"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>
                      {q.examplePinyin && (
                        <TonePinyin text={q.examplePinyin} className="text-sm text-primary font-medium" />
                      )}
                      {q.exampleTranslation && (
                        <div className="text-sm text-muted-foreground">{q.exampleTranslation}</div>
                      )}
                    </div>
                  )}
                </div>

                {sandhiNote && (
                  <div className="border-t border-border/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300">
                    {sandhiNote}
                  </div>
                )}
              </div>
            )}

            {/* Strip referensi 4 nada — bisa diklik untuk membandingkan bunyi */}
            <section aria-label="Panduan cepat 4 nada" className="pt-2">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-xs font-semibold text-muted-foreground">
                  Panduan cepat 4 nada
                </h2>
                <span className="text-[11px] text-muted-foreground/80">
                  Ketuk untuk dengar contoh
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {TONE_REFERENCE.map((item) => (
                  <button
                    key={item.tone}
                    type="button"
                    onClick={() => speakMandarin(item.hanzi, { rate: audioRate, voiceId: "zh-CN-XiaoxiaoNeural" })}
                    className="group flex items-center gap-2.5 rounded-xl border border-border/50 bg-card/70 px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/5 cursor-pointer"
                  >
                    <PitchContour tone={item.tone} className="w-10 h-7 shrink-0" />
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-1.5">
                        <TonePinyin text={item.pinyin} className="text-sm font-bold" />
                        <span className="font-hanzi text-xs text-muted-foreground">{item.hanzi}</span>
                      </div>
                      <div className="text-[10px] text-muted-foreground truncate">
                        Nada {item.tone} · {item.code}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          </div>
        </div>

        <footer className="sticky bottom-0 z-20 shrink-0 border-t border-border/50 bg-background/85 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Button variant="outline" className="h-10 rounded-xl px-4 text-sm" onClick={() => router.back()}>
              ← Kembali
            </Button>
            <Button
              className="h-10 rounded-xl px-6 text-sm font-semibold sm:min-w-36"
              onClick={handleNext}
              disabled={!showResult}
            >
              {idx + 1 >= total ? "Lihat Hasil" : "Lanjut →"}
            </Button>
          </div>
        </footer>
      </div>
    </div>
  )
}
