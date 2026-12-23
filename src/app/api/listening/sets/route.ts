import { createClient } from "@/lib/supabase/server"
import { createListeningAdminClient } from "@/lib/listening-practice-server"
import { getListeningUnlockStatuses } from "@/lib/listening-unlocks"
import { isDeveloperModeEnabled } from "@/lib/developer-mode-server"

export async function GET() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return Response.json({ error: "Silakan masuk untuk membuka latihan." }, { status: 401 })

  const admin = createListeningAdminClient()
  if (!admin) return Response.json({ error: "Koneksi data latihan belum tersedia." }, { status: 503 })

  const setsQuery = admin.from("listening_sets")
    .select("id, title, description, level, hsk_level, sort_order")
    .order("sort_order", { ascending: true })
    .order("title", { ascending: true })
  const questionsQuery = admin.from("listening_questions").select("set_id")
  const [setsResult, questionsResult] = await Promise.all([
    setsQuery,
    questionsQuery,
  ])

  if (setsResult.error || questionsResult.error) {
    return Response.json({ error: "Daftar latihan belum dapat dimuat." }, { status: 503 })
  }

  const listeningSets = setsResult.data ?? []
  const developerBypass = await isDeveloperModeEnabled()
  const unlockResult = await getListeningUnlockStatuses(supabase, user.id, listeningSets, "listening", [], developerBypass)
  if (!unlockResult.data) {
    return Response.json({ error: unlockResult.error ?? "Progres sesi belum dapat dibaca." }, { status: 503 })
  }
  const unlockStatuses = unlockResult.data

  const totalCounts = new Map<string, number>()
  for (const row of questionsResult.data ?? []) {
    totalCounts.set(row.set_id, (totalCounts.get(row.set_id) ?? 0) + 1)
  }

  return Response.json({
    data: listeningSets.map(set => ({
      ...set,
      question_count: totalCounts.get(set.id) ?? 0,
      unlock_after_deck: unlockStatuses.get(set.id)?.unlock_after_deck ?? 5,
      is_unlocked: unlockStatuses.get(set.id)?.is_unlocked ?? false,
      locked_by_previous_session: unlockStatuses.get(set.id)?.locked_by_previous_session ?? false,
      previous_session_title: unlockStatuses.get(set.id)?.previous_session_title ?? null,
    })),
  })
}
