import { createClient } from "@/lib/supabase/server"
import { createListeningAdminClient, isRecord } from "@/lib/listening-practice-server"
import { getListeningUnlockStatuses } from "@/lib/listening-unlocks"
import { isDeveloperModeEnabled } from "@/lib/developer-mode-server"
import { getListeningCharacterByVoice, type ListeningVoiceCode } from "@/lib/listening-characters"
import { getGuestAllowedListeningSetIds } from "@/lib/guest-access"

const VOICE_CODE_BY_ID: Record<string, ListeningVoiceCode> = {
  "zh-CN-YunxiNeural": "A",
  "zh-CN-XiaoxiaoNeural": "B",
  "zh-CN-YunyangNeural": "C",
  "zh-CN-XiaoyiNeural": "D",
  "zh-CN-YunjianNeural": "E",
  "zh-CN-XiaoxuanNeural": "F",
}

function collectSetCharacters(questionRows: { set_id: string; question_json: unknown }[]) {
  const charactersBySet = new Map<string, Map<string, { label: string; pinyin: string }>>()
  const addCharacter = (setId: string, candidate: unknown) => {
    if (!isRecord(candidate)) return
    const voice = candidate.voice_code ?? candidate.voice
    const voiceCode = typeof voice === "string" && ["A", "B", "C", "D", "E", "F"].includes(voice)
      ? voice as ListeningVoiceCode
      : typeof voice === "string" ? VOICE_CODE_BY_ID[voice] : undefined
    if (!voiceCode) return

    const character = getListeningCharacterByVoice(voiceCode)
    const characters = charactersBySet.get(setId) ?? new Map<string, { label: string; pinyin: string }>()
    characters.set(character.voice_code, { label: character.label, pinyin: character.pinyin })
    charactersBySet.set(setId, characters)
  }

  for (const row of questionRows) {
    if (!isRecord(row.question_json)) continue
    const speakers = row.question_json.speakers
    if (Array.isArray(speakers)) speakers.forEach(speaker => addCharacter(row.set_id, speaker))
    if (Array.isArray(row.question_json.dialogue)) {
      row.question_json.dialogue.forEach(line => {
        if (!isRecord(line)) return
        addCharacter(row.set_id, line)
        if (isRecord(line.speaker)) addCharacter(row.set_id, line.speaker)
      })
    }
  }

  return charactersBySet
}

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const admin = createListeningAdminClient()
  if (!admin) return Response.json({ error: "Koneksi data latihan belum tersedia." }, { status: 503 })

  const setsQuery = admin.from("listening_sets")
    .select("id, title, description, level, hsk_level, sort_order")
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true })
  const questionsQuery = admin.from("listening_questions").select("set_id, question_json")
  const [setsResult, questionsResult] = await Promise.all([
    setsQuery,
    questionsQuery,
  ])

  if (setsResult.error || questionsResult.error) {
    return Response.json({ error: "Daftar latihan belum dapat dimuat." }, { status: 503 })
  }

  const listeningSets = setsResult.data ?? []
  const developerBypass = await isDeveloperModeEnabled()

  const totalCounts = new Map<string, number>()
  for (const row of questionsResult.data ?? []) {
    totalCounts.set(row.set_id, (totalCounts.get(row.set_id) ?? 0) + 1)
  }
  const charactersBySet = collectSetCharacters(questionsResult.data ?? [])

  if (!user) {
    const guestAllowedIds = getGuestAllowedListeningSetIds(listeningSets)
    return Response.json({
      data: listeningSets.map(set => {
        const isUnlocked = developerBypass || guestAllowedIds.has(set.id)
        return {
          ...set,
          question_count: totalCounts.get(set.id) ?? 0,
          characters: [...(charactersBySet.get(set.id)?.values() ?? [])],
          unlock_after_deck: 0,
          is_unlocked: isUnlocked,
          is_completed: false,
          best_score: null,
          locked_by_previous_session: false,
          previous_session_title: null,
          locked_by_guest: !isUnlocked,
        }
      }),
    })
  }

  const unlockResult = await getListeningUnlockStatuses(supabase, user.id, listeningSets, "listening", [], developerBypass)
  if (!unlockResult.data) {
    return Response.json({ error: unlockResult.error ?? "Progres sesi belum dapat dibaca." }, { status: 503 })
  }
  const unlockStatuses = unlockResult.data

  const { data: listeningScores } = await supabase
    .from("user_scores")
    .select("key, score")
    .eq("user_id", user.id)
    .eq("type", "listening_session")

  const bestScoreBySet = new Map<string, number>()
  for (const row of listeningScores ?? []) {
    const normalizedKey = row.key.startsWith("set:") ? row.key.slice(4) : row.key
    const prev = bestScoreBySet.get(normalizedKey) ?? -1
    if (typeof row.score === "number" && row.score > prev) {
      bestScoreBySet.set(normalizedKey, row.score)
    }
  }

  return Response.json({
    data: listeningSets.map(set => ({
      ...set,
      question_count: totalCounts.get(set.id) ?? 0,
      characters: [...(charactersBySet.get(set.id)?.values() ?? [])],
      unlock_after_deck: unlockStatuses.get(set.id)?.unlock_after_deck ?? 5,
      is_unlocked: unlockStatuses.get(set.id)?.is_unlocked ?? false,
      is_completed: bestScoreBySet.has(set.id),
      best_score: bestScoreBySet.get(set.id) ?? null,
      locked_by_previous_session: unlockStatuses.get(set.id)?.locked_by_previous_session ?? false,
      previous_session_title: unlockStatuses.get(set.id)?.previous_session_title ?? null,
      locked_by_guest: false,
    })),
  })
}
