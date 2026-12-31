import { createHmac, timingSafeEqual } from "node:crypto"
import { createClient } from "@/lib/supabase/server"
import { createListeningAdminClient, isRecord } from "@/lib/listening-practice-server"
import { getListeningCharacterByVoice, type ListeningVoiceCode } from "@/lib/listening-characters"
import { getListeningUnlockStatuses } from "@/lib/listening-unlocks"
import { isDeveloperModeEnabled } from "@/lib/developer-mode-server"
import { getGuestAllowedListeningSetIds } from "@/lib/guest-access"
import type { Json } from "@/lib/database.types"

type Choice = { key: string; hanzi?: string; pinyin?: string; translation_id?: string }
type VoiceCode = ListeningVoiceCode
type Speaker = { id: string; label: string; pinyin: string; voice_code: VoiceCode; avatar: string }
type DialogueLine = {
  speaker_id: string
  hanzi: string
  pinyin: string
  translation_id: string
  is_question_line?: boolean
  pause_after_ms?: number
}
type NarratorPrompt = { hanzi: string; pinyin: string; translation_id: string; voice_code: VoiceCode }
type ParsedQuestionJson = { speakers: Speaker[]; dialogue: DialogueLine[]; prompt: NarratorPrompt }

const VOICE_CODES = new Set<VoiceCode>(["A", "B", "C", "D", "E", "F"])
const ANSWER_SESSION_TTL_MS = 2 * 60 * 60 * 1000

function getAnswerSessionSecret() {
  return process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
}

function createAnswerSessionToken(userId: string, setId: string) {
  const secret = getAnswerSessionSecret()
  if (!secret) return null
  const payload = Buffer.from(JSON.stringify({ userId, setId, expiresAt: Date.now() + ANSWER_SESSION_TTL_MS })).toString("base64url")
  const signature = createHmac("sha256", secret).update(payload).digest("base64url")
  return `${payload}.${signature}`
}

function isValidAnswerSessionToken(token: string, userId: string, setId: string) {
  const secret = getAnswerSessionSecret()
  if (!secret) return false
  const [payload, signature, extra] = token.split(".")
  if (!payload || !signature || extra !== undefined) return false

  const expected = createHmac("sha256", secret).update(payload).digest()
  const received = Buffer.from(signature, "base64url")
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) return false

  try {
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      userId?: unknown
      setId?: unknown
      expiresAt?: unknown
    }
    return claims.userId === userId && claims.setId === setId
      && typeof claims.expiresAt === "number" && claims.expiresAt > Date.now()
  } catch {
    return false
  }
}

function readChoices(value: Json | undefined): Choice[] {
  if (!Array.isArray(value)) return []
  const choices = value.flatMap(item => {
    if (!isRecord(item) || typeof item.key !== "string") return []
    const choice: Choice = { key: item.key }
    if (typeof item.hanzi === "string") choice.hanzi = item.hanzi
    if (typeof item.pinyin === "string") choice.pinyin = item.pinyin
    const translation = item.translation_id ?? item.text_id ?? item.translation ?? item.arti
    if (typeof translation === "string") choice.translation_id = translation
    if (![choice.hanzi, choice.translation_id].some(text => text?.trim())) return []
    return [choice]
  })
  const keys = choices.map(choice => choice.key)
  return choices.length === 4 && new Set(keys).size === 4 && ["A", "B", "C", "D"].every(key => keys.includes(key)) ? choices : []
}

function readQuestionJson(value: Json): ParsedQuestionJson | null {
  if (!isRecord(value) || !Array.isArray(value.dialogue) || value.dialogue.length === 0) return null
  const sourceSpeakers = Array.isArray(value.speakers) ? value.speakers : []
  const speakers: Speaker[] = []
  const speakerByIdentity = new Map<string, Speaker>()
  const voiceCode = (candidate: unknown, fallback: VoiceCode): VoiceCode => {
    if (typeof candidate !== "string") return fallback
    if (VOICE_CODES.has(candidate as VoiceCode)) return candidate as VoiceCode
    const idToCode: Record<string, VoiceCode> = {
      "zh-CN-YunxiNeural": "A", "zh-CN-XiaoxiaoNeural": "B", "zh-CN-YunyangNeural": "C",
      "zh-CN-XiaoyiNeural": "D", "zh-CN-YunjianNeural": "E", "zh-CN-XiaoxuanNeural": "F",
    }
    return idToCode[candidate] ?? fallback
  }
  const createSpeaker = (id: string, candidateVoice: unknown, fallbackVoice: VoiceCode): Speaker => {
    const code = voiceCode(candidateVoice, fallbackVoice)
    const character = getListeningCharacterByVoice(code)
    return { id, label: character.label, pinyin: character.pinyin, voice_code: character.voice_code, avatar: character.avatar }
  }

  for (const [speakerIndex, item] of sourceSpeakers.entries()) {
    if (!isRecord(item)) continue
    const idValue = item.id ?? item.speaker_id
    const labelValue = item.label ?? item.name ?? item.speaker_name
    const id = typeof idValue === "string" ? idValue.trim() : ""
    const label = typeof labelValue === "string" ? labelValue.trim() : ""
    if (!id || !label || speakerByIdentity.has(id)) continue
    const speaker = createSpeaker(id, item.voice_code ?? item.voice, speakerIndex % 2 === 0 ? "A" : "B")
    speakers.push(speaker)
    speakerByIdentity.set(id, speaker)
    speakerByIdentity.set(label, speaker)
    speakerByIdentity.set(speaker.label, speaker)
  }

  const dialogue = value.dialogue.flatMap((entry, lineIndex): DialogueLine[] => {
    if (!isRecord(entry) || typeof entry.hanzi !== "string" || !entry.hanzi.trim()) return []
    const embeddedSpeaker = isRecord(entry.speaker) ? entry.speaker : null
    const rawIdentity = entry.speaker_id ?? embeddedSpeaker?.id ?? entry.speaker_name ?? entry.speaker_label ?? entry.character ?? entry.role ?? entry.speaker
    const labelCandidate = entry.speaker_label ?? entry.speaker_name ?? entry.character ?? entry.label ?? embeddedSpeaker?.label ?? embeddedSpeaker?.name ?? (typeof entry.speaker === "string" ? entry.speaker : null)
    const identity = typeof rawIdentity === "string" && rawIdentity.trim()
      ? rawIdentity.trim()
      : `speaker-${lineIndex % 2 + 1}`
    let speaker = speakerByIdentity.get(identity)
    if (!speaker && typeof labelCandidate === "string" && labelCandidate.trim()) speaker = speakerByIdentity.get(labelCandidate.trim())
    if (!speaker) {
      const label = typeof labelCandidate === "string" && labelCandidate.trim()
        ? labelCandidate.trim()
        : `Pembicara ${speakers.length + 1}`
      speaker = createSpeaker(
        identity,
        entry.voice_code ?? entry.voice ?? embeddedSpeaker?.voice_code ?? embeddedSpeaker?.voice,
        speakers.length % 2 === 0 ? "A" : "B",
      )
      speakers.push(speaker)
      speakerByIdentity.set(identity, speaker)
      speakerByIdentity.set(label, speaker)
      speakerByIdentity.set(speaker.label, speaker)
    }
    const translation = entry.translation_id ?? entry.text_id ?? entry.translation ?? entry.arti
    return [{
      speaker_id: speaker.id,
      hanzi: entry.hanzi,
      pinyin: typeof entry.pinyin === "string" ? entry.pinyin : "",
      translation_id: typeof translation === "string" ? translation : "",
      ...(typeof entry.is_question_line === "boolean" ? { is_question_line: entry.is_question_line } : {}),
      ...(typeof entry.pause_after_ms === "number" && Number.isFinite(entry.pause_after_ms) ? { pause_after_ms: Math.max(0, Math.min(1500, entry.pause_after_ms)) } : {}),
    }]
  })
  if (dialogue.length !== value.dialogue.length) return null
  const promptLine = [...dialogue].reverse().find(line => line.is_question_line)
  const promptSource = isRecord(value.prompt) ? value.prompt : null
  const promptHanzi = typeof promptSource?.hanzi === "string" && promptSource.hanzi.trim()
    ? promptSource.hanzi.trim()
    : promptLine?.hanzi.trim()
  if (!promptHanzi) return null
  const prompt: NarratorPrompt = {
    hanzi: promptHanzi,
    pinyin: typeof promptSource?.pinyin === "string" ? promptSource.pinyin : promptLine?.pinyin ?? "",
    translation_id: typeof (promptSource?.translation_id ?? promptSource?.text_id ?? promptSource?.translation) === "string"
      ? String(promptSource?.translation_id ?? promptSource?.text_id ?? promptSource?.translation)
      : promptLine?.translation_id ?? "",
    voice_code: voiceCode(promptSource?.voice_code ?? promptSource?.voice, "E"),
  }
  const chatDialogue = dialogue.flatMap(line => line.is_question_line ? [] : [{
    speaker_id: line.speaker_id,
    hanzi: line.hanzi,
    pinyin: line.pinyin,
    translation_id: line.translation_id,
    ...(line.pause_after_ms !== undefined ? { pause_after_ms: line.pause_after_ms } : {}),
  }])
  if (chatDialogue.length === 0) return null
  const participantIds = new Set(chatDialogue.map(line => line.speaker_id))
  return { speakers: speakers.filter(speaker => participantIds.has(speaker.id)), dialogue: chatDialogue, prompt }
}

function hasValidAnswers(value: Json): value is Json & Record<string, unknown> {
  if (!isRecord(value) || typeof value.correct_key !== "string") return false
  const choices = readChoices(value.choices as Json | undefined)
  return choices.length === 4 && choices.some(choice => choice.key === value.correct_key)
}

export async function GET(_request: Request, context: RouteContext<"/api/listening/sets/[id]">) {
  const { id } = await context.params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const admin = createListeningAdminClient()
  if (!admin) return Response.json({ error: "Koneksi data latihan belum tersedia." }, { status: 503 })

  const setsQuery = admin.from("listening_sets")
    .select("id, title, description, level, hsk_level, sort_order")
  const { data: sets, error: setError } = await setsQuery
  if (setError) return Response.json({ error: "Sesi Latihan belum dapat dimuat." }, { status: 503 })
  const set = (sets ?? []).find(item => item.id === id)
  if (!set) return Response.json({ error: "Sesi Latihan tidak ditemukan." }, { status: 404 })

  const developerBypass = await isDeveloperModeEnabled()
  if (!user) {
    const guestAllowedIds = getGuestAllowedListeningSetIds(sets ?? [])
    if (!developerBypass && !guestAllowedIds.has(id)) {
      return Response.json({
        error: "Mode tamu hanya dapat membuka 3 sesi pertama HSK 1. Masuk untuk membuka sesi lainnya.",
        code: "GUEST_LOCKED",
      }, { status: 401 })
    }
  } else {
    const unlockResult = await getListeningUnlockStatuses(supabase, user.id, sets ?? [], "listening", [], developerBypass)
    if (!unlockResult.data) return Response.json({ error: unlockResult.error }, { status: 503 })
    const unlockStatus = unlockResult.data.get(id)
    if (!unlockStatus?.is_unlocked) {
      return Response.json({
        error: unlockStatus?.locked_by_previous_session
          ? `Selesaikan sesi sebelumnya${unlockStatus.previous_session_title ? ` (${unlockStatus.previous_session_title})` : ""} untuk membuka paket ini.`
          : `Selesaikan quiz Flashcard Deck ${unlockStatus?.unlock_after_deck ?? 5} untuk membuka paket ini.`,
      }, { status: 403 })
    }
  }

  const questionsQuery = admin.from("listening_questions")
    .select("id, question_index, question_json, answers_json")
    .eq("set_id", id)
    .order("question_index", { ascending: true })
    .limit(100)
  const { data: questions, error } = await questionsQuery
  if (error) return Response.json({ error: "Soal latihan belum dapat dimuat." }, { status: 503 })
  const safeQuestions = (questions ?? []).flatMap(question => {
    const questionJson = readQuestionJson(question.question_json)
    if (!questionJson || !hasValidAnswers(question.answers_json)) return []
    const answers = question.answers_json
    return [{
      id: question.id,
      question_index: question.question_index,
      question_json: questionJson,
      choices: readChoices(answers.choices as Json | undefined),
    }]
  }).slice(0, 10)

  if (safeQuestions.length < 10) {
    return Response.json({ error: "Paket ini belum memiliki 10 soal dengan format yang bisa dibaca." }, { status: 409 })
  }

  const answerSessionToken = createAnswerSessionToken(user?.id ?? "guest", id)
  if (!answerSessionToken) return Response.json({ error: "Sesi latihan belum dapat disiapkan." }, { status: 503 })

  return Response.json({ set, questions: safeQuestions, answer_session_token: answerSessionToken })
}

export async function POST(request: Request, context: RouteContext<"/api/listening/sets/[id]">) {
  const { id: setId } = await context.params
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  const sessionSubject = user?.id ?? "guest"
  const body = await request.json().catch(() => null) as { question_id?: unknown; choice_key?: unknown; answer_session_token?: unknown } | null
  if (typeof body?.question_id !== "string" || typeof body.choice_key !== "string") {
    return Response.json({ error: "Pilih salah satu jawaban." }, { status: 400 })
  }
  const answerSessionToken = typeof body.answer_session_token === "string" ? body.answer_session_token : null
  if (answerSessionToken && !isValidAnswerSessionToken(answerSessionToken, sessionSubject, setId)) {
    return Response.json({ error: "Sesi latihan kedaluwarsa. Muat ulang Sesi Latihan." }, { status: 403 })
  }

  const admin = createListeningAdminClient()
  if (!admin) return Response.json({ error: "Koneksi data latihan belum tersedia." }, { status: 503 })

  // Older open tabs may submit before receiving the signed session token.
  // Recheck access for those requests so a UI refresh is not required just to
  // submit an answer; current sessions use the faster token path above.
  if (!answerSessionToken) {
    const { data: sets, error: setError } = await admin
      .from("listening_sets")
      .select("id, title, hsk_level, sort_order")
    if (setError) return Response.json({ error: "Sesi Latihan belum dapat diperiksa." }, { status: 503 })
    const set = (sets ?? []).find(item => item.id === setId)
    if (!set) return Response.json({ error: "Sesi Latihan tidak ditemukan." }, { status: 404 })

    const developerBypass = await isDeveloperModeEnabled()
    if (!user) {
      const guestAllowedIds = getGuestAllowedListeningSetIds(sets ?? [])
      if (!developerBypass && !guestAllowedIds.has(setId)) {
        return Response.json({
          error: "Mode tamu hanya dapat membuka 3 sesi pertama HSK 1. Masuk untuk membuka sesi lainnya.",
          code: "GUEST_LOCKED",
        }, { status: 401 })
      }
    } else {
      const unlockResult = await getListeningUnlockStatuses(supabase, user.id, sets ?? [], "listening", [], developerBypass)
      if (!unlockResult.data) return Response.json({ error: unlockResult.error }, { status: 503 })
      const unlockStatus = unlockResult.data.get(setId)
      if (!unlockStatus?.is_unlocked) {
        return Response.json({
          error: unlockStatus?.locked_by_previous_session
            ? `Selesaikan sesi sebelumnya${unlockStatus.previous_session_title ? ` (${unlockStatus.previous_session_title})` : ""} untuk membuka paket ini.`
            : `Selesaikan quiz Flashcard Deck ${unlockStatus?.unlock_after_deck ?? 5} untuk membuka paket ini.`,
        }, { status: 403 })
      }
    }
  }

  const questionQuery = admin.from("listening_questions")
    .select("answers_json")
    .eq("id", body.question_id)
    .eq("set_id", setId)
  const { data: question, error } = await questionQuery.maybeSingle()
  if (error) return Response.json({ error: "Jawaban belum dapat diperiksa." }, { status: 503 })
  if (!question) return Response.json({ error: "Soal tidak ditemukan." }, { status: 404 })

  if (!hasValidAnswers(question.answers_json)) {
    return Response.json({ error: "Pilihan jawaban untuk soal ini belum valid." }, { status: 409 })
  }
  const answers = question.answers_json
  const choices = readChoices(answers.choices as Json | undefined)
  if (!choices.some(choice => choice.key === body.choice_key)) {
    return Response.json({ error: "Pilihan jawaban tidak valid." }, { status: 400 })
  }

  return Response.json({
    is_correct: answers.correct_key === body.choice_key,
    correct_key: typeof answers.correct_key === "string" ? answers.correct_key : null,
    explanation_id: typeof answers.explanation_id === "string" ? answers.explanation_id : null,
  })
}
