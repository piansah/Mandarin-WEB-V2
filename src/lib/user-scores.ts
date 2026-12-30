import { createClient, getClientUserId } from "@/lib/supabase/browser"
import { localDateString } from "@/lib/local-date"
import type { Json } from "@/lib/database.types"

// Harus sinkron dengan `type` yang dikenali di
// supabase/functions/get-user-stats/index.ts
export type ScoreType =
  | "quiz"
  | "modul_quiz"
  | "grammar"
  | "kal"
  | "hanzi"
  | "cerita"
  | "cerita_quiz"
  | "fc_session"
  | "nada_session"
  | "speaking_session"
  | "listening_session"
  | "tulis_session"
  | "nada_word"
  | "lesson"
  | "modul"
  | "minigame_snake"
  | "minigame_match"
  | "minigame_speedrun"

type SaveResult = { error: string | null; skipped?: boolean; xpEarned?: number }

const STREAK_CELEBRATION_EVENT = "mandarin:streak-celebration"
export const PROGRESS_CHANGED_EVENT = "mandarin:progress-changed"

export function emitProgressChanged() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(PROGRESS_CHANGED_EVENT))
  }
}

/** Mark a successfully completed session and announce the first completion of the local day. */
export async function recordCompletedStudySession(
  supa: ReturnType<typeof createClient>
): Promise<void> {
  try {
    const { data: streak, error } = await supa.rpc("claim_daily_streak_celebration", {
      p_study_date: localDateString(),
    })
    if (error) {
      return
    }
    if (streak != null && typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent(STREAK_CELEBRATION_EVENT, { detail: { streak } }))
    }
  } catch {
    // Abaikan error jaringan sementara saat memeriksa perayaan streak.
  }
}

/**
 * Simpan skor task ke tabel `user_scores`.
 * - Kalau user belum punya skor untuk (type, key) ini → insert.
 * - Kalau sudah ada dan skor baru lebih tinggi/sama → di-upsert (overwrite).
 * - Kalau skor baru lebih rendah → dilewati (skor terbaik tetap dipertahankan).
 */
export function xpFromScore(type: ScoreType, score: number): number {
  switch (type) {
    case "quiz":
    case "modul_quiz":
    case "grammar":
      return score >= 80 ? 36 : score >= 60 ? 18 : 9
    case "kal":
      return score >= 48 ? 36 : score >= 36 ? 18 : 9
    case "hanzi":
      return score >= 100 ? 36 : 0
    case "cerita":
      return score >= 95 ? 36 : 0
    case "fc_session":
      return Math.min(score || 0, 36)
    case "listening_session":
    case "nada_session":
    case "speaking_session":
    case "tulis_session":
      return Math.min(score || 0, 24)
    case "lesson":
    case "modul":
      return 10
    case "cerita_quiz":
      return score >= 80 ? 20 : score >= 60 ? 12 : 6
    default:
      return 0
  }
}

export async function saveUserScore(type: ScoreType, key: string, score: number, meta?: Record<string, unknown> | null): Promise<SaveResult> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return { error: "not-authenticated" }

  const { data: existing, error: readErr } = await supa
    .from("user_scores")
    .select("score")
    .eq("user_id", user.id)
    .eq("type", type)
    .eq("key", key)
    .maybeSingle()

  if (readErr) return { error: readErr.message }

  if (existing && existing.score >= score && !meta) {
    await recordCompletedStudySession(supa)
    return { error: null, skipped: true, xpEarned: 0 }
  }
  // Kalau skor lama lebih tinggi tapi ada meta baru, tetap lanjut upsert (update meta saja, skor tetap pakai yang lama)
  const finalScore = existing && existing.score > score ? existing.score : score
  const xpEarned = Math.max(0, xpFromScore(type, finalScore) - (existing ? xpFromScore(type, existing.score) : 0))

  const { error } = await supa
    .from("user_scores")
    .upsert({ user_id: user.id, type, key, score: finalScore, ...(meta && { meta: meta as unknown }) } as any, { onConflict: "user_id,type,key" }) // eslint-disable-line @typescript-eslint/no-explicit-any

  if (error) return { error: error.message }
  await recordCompletedStudySession(supa)
  emitProgressChanged()
  return { error: null, xpEarned }
}

/** Hapus skor tersimpan milik user sebelum user memulai ulang latihan. */
export async function deleteUserScore(type: ScoreType, key: string): Promise<SaveResult> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return { error: "not-authenticated" }

  const { error } = await supa
    .from("user_scores")
    .delete()
    .eq("user_id", user.id)
    .eq("type", type)
    .eq("key", key)

  if (!error) emitProgressChanged()
  return { error: error?.message ?? null }
}

/** Ambil semua skor milik user untuk satu `type`, sebagai map key -> score. */
export async function getUserScoresByType(type: ScoreType): Promise<Record<string, number>> {
  const supa = createClient()
  const userId = await getClientUserId(supa)
  if (!userId) return {}

  const { data, error } = await supa
    .from("user_scores")
    .select("key, score")
    .eq("user_id", userId)
    .eq("type", type)

  if (error || !data) return {}

  const map: Record<string, number> = {}
  data.forEach((row) => {
    map[row.key] = row.score
  })
  return map
}

export type DeckPracticeScores = {
  fcDone: boolean
  quizScore: number | null
  nadaDone: boolean
  tulisDone: boolean
}

/**
 * Ambil status selesai & skor untuk 4 tipe latihan pada satu deck (fc_session, quiz, nada_session, tulis_session).
 */
export async function getDeckPracticeScores(deckKey: string | number): Promise<DeckPracticeScores> {
  const supa = createClient()
  const userId = await getClientUserId(supa)
  if (!userId) {
    return { fcDone: false, quizScore: null, nadaDone: false, tulisDone: false }
  }

  const { data, error } = await supa
    .from("user_scores")
    .select("type, score")
    .eq("user_id", userId)
    .eq("key", String(deckKey))
    .in("type", ["fc_session", "quiz", "nada_session", "tulis_session"])

  if (error || !data) {
    return { fcDone: false, quizScore: null, nadaDone: false, tulisDone: false }
  }

  let fcDone = false
  let quizScore: number | null = null
  let nadaDone = false
  let tulisDone = false

  for (const row of data) {
    if (row.type === "fc_session") fcDone = true
    if (row.type === "quiz") quizScore = row.score
    if (row.type === "nada_session") nadaDone = true
    if (row.type === "tulis_session") tulisDone = true
  }

  return { fcDone, quizScore, nadaDone, tulisDone }
}

export type EstafetPracticeScores = {
  quizScore: number | null
  speakingDone: boolean
  speakingScore: number | null
}

export type HanziReadProgressRecord = {
  score: number
  readIds: number[]
}

/** Load all Estafet reading progress in one query. `synced` distinguishes an
 * empty database result from an unavailable session/query so callers do not
 * resurrect stale local data after a deliberate database reset. */
export async function getHanziReadProgressBySet(): Promise<{
  synced: boolean
  bySet: Record<string, HanziReadProgressRecord>
}> {
  const supa = createClient()
  const {
    data: { session },
  } = await supa.auth.getSession()
  const user = session?.user
  if (!user) return { synced: false, bySet: {} }

  const { data, error } = await supa
    .from("user_scores")
    .select("key, score, meta")
    .eq("user_id", user.id)
    .eq("type", "hanzi")

  if (error || !data) return { synced: false, bySet: {} }

  const bySet: Record<string, HanziReadProgressRecord> = {}
  for (const row of data) {
    const meta = row.meta as { read_ids?: number[] } | null
    bySet[row.key] = {
      score: row.score,
      readIds: Array.isArray(meta?.read_ids) ? meta.read_ids : [],
    }
  }
  return { synced: true, bySet }
}

/**
 * Ambil status selesai & skor untuk latihan pada set estafet (kal = Quiz Kalimat, speaking_session = Latihan Berbicara).
 */
export async function getEstafetPracticeScores(setKey: string): Promise<EstafetPracticeScores> {
  const supa = createClient()
  const userId = await getClientUserId(supa)
  if (!userId) {
    return { quizScore: null, speakingDone: false, speakingScore: null }
  }

  const { data, error } = await supa
    .from("user_scores")
    .select("type, score")
    .eq("user_id", userId)
    .eq("key", setKey)
    .in("type", ["kal", "speaking_session"])

  if (error || !data) {
    return { quizScore: null, speakingDone: false, speakingScore: null }
  }

  let quizScore: number | null = null
  let speakingDone = false
  let speakingScore: number | null = null

  for (const row of data) {
    if (row.type === "kal") quizScore = row.score
    if (row.type === "speaking_session") {
      speakingDone = true
      speakingScore = row.score
    }
  }

  return { quizScore, speakingDone, speakingScore }
}

/**
 * Ambil daftar ID kalimat yang sudah selesai dibaca untuk satu hanzi set key.
 * Data disimpan di user_scores sebagai type="hanzi_read", key=setKey, meta={ ids: number[] }.
 */
export async function getHanziReadProgress(setKey: string): Promise<number[]> {
  const progress = await getHanziReadProgressBySet()
  return progress.bySet[setKey]?.readIds ?? []
}

/**
 * Simpan daftar ID kalimat yang sudah selesai dibaca ke Supabase.
 * Selalu mempertahankan score yang sudah ada (tidak di-overwrite ke 0).
 */
export async function saveHanziReadProgress(setKey: string, completedIds: number[]): Promise<void> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return

  // Cek apakah row sudah ada agar bisa preserve score-nya
  const { data: existing } = await supa
    .from("user_scores")
    .select("score")
    .eq("user_id", user.id)
    .eq("type", "hanzi")
    .eq("key", setKey)
    .maybeSingle()

  // Pakai score yang sudah ada (bisa 100 kalau sudah selesai), jangan di-reset ke 0
  const preservedScore = existing?.score ?? 0

  const { error } = await supa
    .from("user_scores")
    .upsert(
      {
        user_id: user.id,
        type: "hanzi" as ScoreType,
        key: setKey,
        score: preservedScore,
        meta: { read_ids: completedIds } as unknown,
      } as any, // eslint-disable-line @typescript-eslint/no-explicit-any
      { onConflict: "user_id,type,key" }
    )

  if (error) throw error
  emitProgressChanged()
}

export type QuizScoreMeta = {
  correct: number
  wrong: number
  skip: number
  total: number
}

export function parseQuizScoreMeta(meta: unknown): QuizScoreMeta | null {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return null
  const m = meta as Record<string, unknown>
  const { correct, wrong, skip, total } = m
  if (
    typeof correct !== "number" || !Number.isFinite(correct) ||
    typeof wrong !== "number" || !Number.isFinite(wrong) ||
    typeof skip !== "number" || !Number.isFinite(skip) ||
    typeof total !== "number" || !Number.isFinite(total)
  ) {
    return null
  }
  if (correct < 0 || wrong < 0 || skip < 0 || total <= 0) return null
  return {
    correct: Math.round(correct),
    wrong: Math.round(wrong),
    skip: Math.round(skip),
    total: Math.round(total),
  }
}

export type FlashcardScoreMeta = {
  mudah: number
  ingat: number
  sulit: number
  lupa: number
  total: number
}

export function parseFlashcardScoreMeta(meta: unknown): FlashcardScoreMeta | null {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return null
  const m = meta as Record<string, unknown>
  const { mudah, ingat, sulit, lupa, total } = m
  if (
    typeof mudah !== "number" || !Number.isFinite(mudah) ||
    typeof ingat !== "number" || !Number.isFinite(ingat) ||
    typeof sulit !== "number" || !Number.isFinite(sulit) ||
    typeof lupa !== "number" || !Number.isFinite(lupa) ||
    typeof total !== "number" || !Number.isFinite(total)
  ) {
    return null
  }
  if (mudah < 0 || ingat < 0 || sulit < 0 || lupa < 0 || total <= 0) return null
  return {
    mudah: Math.round(mudah),
    ingat: Math.round(ingat),
    sulit: Math.round(sulit),
    lupa: Math.round(lupa),
    total: Math.round(total),
  }
}

/** Backfill missing `meta` stats silently without touching score or claiming daily streak. */
export async function backfillUserScoreMeta(
  type: ScoreType,
  key: string,
  meta: QuizScoreMeta | FlashcardScoreMeta,
): Promise<void> {
  try {
    const supa = createClient()
    const userId = await getClientUserId(supa)
    if (!userId) return
    await supa
      .from("user_scores")
      .update({ meta: meta as unknown as Json })
      .eq("user_id", userId)
      .eq("type", type)
      .eq("key", key)
      .is("meta", null)
  } catch {
    // Abaikan kegagalan jaringan sementara karena backfill bersifat silent.
  }
}
