
/**
 * MODUL — data layer untuk `/dashboard/modul` dan `/dashboard/modul/[slug]`.
 *
 * Sumber data: schema `public`, tabel dengan prefix `modul_` (modul_levels,
 * modul_modules, modul_module_parts, modul_vocab_cards, dst), plus tabel
 * per-user `modul_user_module_progress` dan `modul_bookmarks`.
 *
 * PENTING sebelum file ini bisa jalan:
 * 1. Migration `migration_modul_public.sql` sudah dijalankan di Supabase.
 * Karena semua tabel ada di schema `public`, TIDAK perlu setting apapun
 * di Settings -> API -> Exposed schemas — public sudah exposed by default.
 *
 * Status modul ("locked" / "active" / "completed") TIDAK disimpan sebagai
 * kolom di tabel `modul_modules` — itu properti tabel
 * `modul_user_module_progress` (per user). Modul tanpa baris progress
 * dianggap "locked", KECUALI modul pertama yang belum ada modul sebelumnya
 * yang belum selesai — itu jadi "active" secara otomatis (unlock linear ala
 * Duolingo). Lihat `computeModuleStatuses()`.
 */

import { createClient } from "@/lib/supabase/browser"
import { getGuestAllowedModulSlugs } from "@/lib/guest-access"
import { saveUserScore } from "@/lib/user-scores"

export type ModulStatus = "locked" | "active" | "completed"

export type ModulLevelSummary = {
  id: string
  code: string
  label: string
  description: string | null
  orderIndex: number
  totalModules: number
  completedModules: number
}

export type ModulModuleSummary = {
  id: string
  slug: string
  title: string
  description: string | null
  orderIndex: number
  partCount: number
  hasQuiz: boolean
  tags: string[]
  level: { code: string; label: string }
  status: ModulStatus
  progressPercent: number
}

export type ModulOverview = {
  levels: ModulLevelSummary[]
  modules: ModulModuleSummary[]
  nextStep: ModulModuleSummary | null
}

export type ModulPart = {
  id: string
  orderIndex: number
  title: string
  content: Record<string, unknown> | null
  vocabParts: { hanzi: string; pinyin: string; translation: string | null; order_index: number }[]
  kalimatParts: { hanzi: string; pinyin: string; translation: string | null; order_index: number }[]
}

export type ModulDetail = {
  id: string
  slug: string
  title: string
  description: string | null
  summary: string | null
  hasQuiz: boolean
  tags: string[]
  level: { code: string; label: string }
  parts: ModulPart[]
  progress: { status: ModulStatus; currentPartId: string | null; progressPercent: number } | null
  isBookmarked: boolean
}

/* ══════════════════════════════════════════
   HELPER: hitung status linear-unlock
══════════════════════════════════════════ */

type RawModuleRow = {
  id: string
  level_id: string
  slug: string
  title: string
  description: string | null
  order_index: number
  part_count: number
  has_quiz: boolean
}

/** Ambil `name` dari hasil embed `modul_tags(name)`. Supabase/PostgREST
 *  kadang mengembalikan relasi to-one ini sebagai objek tunggal, kadang
 *  sebagai array satu elemen (tergantung bagaimana cardinality relasi
 *  terdeteksi oleh type generator) — helper ini aman untuk keduanya. */
function extractTagName(entry: unknown): string | undefined {
  if (!entry) return undefined
  if (Array.isArray(entry)) {
    return (entry[0] as { name?: string } | undefined)?.name
  }
  return (entry as { name?: string }).name
}

function computeModuleStatuses(
  sortedModules: RawModuleRow[],
  progressByModule: Map<string, { status: ModulStatus; progress_percent: number }>,
): Map<string, { status: ModulStatus; progressPercent: number }> {
  const result = new Map<string, { status: ModulStatus; progressPercent: number }>()
  let frontierFound = false

  for (const m of sortedModules) {
    const progress = progressByModule.get(m.id)

    if (progress?.status === "completed") {
      result.set(m.id, { status: "completed", progressPercent: 100 })
      continue
    }

    if (!frontierFound) {
      // Modul pertama yang belum selesai = garis depan yang terbuka.
      frontierFound = true
      result.set(m.id, { status: "active", progressPercent: progress?.progress_percent ?? 0 })
    } else {
      result.set(m.id, { status: "locked", progressPercent: 0 })
    }
  }

  return result
}

/* ══════════════════════════════════════════
   OVERVIEW (list + roadmap)
══════════════════════════════════════════ */

import { SupabaseClient } from "@supabase/supabase-js"

export async function fetchModulOverview(
  client?: SupabaseClient
): Promise<ModulOverview> {
  const supa = client ?? createClient()
  const {
    data: { session },
  } = await supa.auth.getSession()
  const user = session?.user

  const [levelsRes, modulesRes, tagsRes, progressRes] = await Promise.all([
    supa.from("modul_levels").select("id, code, label, description, order_index").order("order_index"),
    supa
      .from("modul_modules")
      .select("id, level_id, slug, title, description, order_index, part_count, has_quiz")
      .eq("is_published", true)
      .order("order_index"),
    supa.from("modul_module_tags").select("module_id, modul_tags(name)"),
    user
      ? supa
        .from("modul_user_module_progress")
        .select("module_id, status, progress_percent")
        .eq("user_id", user.id)
      : Promise.resolve({ data: [] as { module_id: string; status: ModulStatus; progress_percent: number }[] }),
  ])

  if (levelsRes.error) throw new Error(levelsRes.error.message)
  if (modulesRes.error) throw new Error(modulesRes.error.message)

  const levelRows = levelsRes.data ?? []
  const moduleRows = modulesRes.data ?? []
  const levelById = new Map(levelRows.map((l) => [l.id, l]))

  const tagsByModule = new Map<string, string[]>()
    ; (tagsRes.data ?? []).forEach((row) => {
      const name = extractTagName((row as { modul_tags: unknown }).modul_tags)
      if (!name) return
      const list = tagsByModule.get(row.module_id) ?? []
      list.push(name)
      tagsByModule.set(row.module_id, list)
    })

  const progressByModule = new Map<string, { status: ModulStatus; progress_percent: number }>()
    ; (progressRes.data ?? []).forEach((row) => {
      progressByModule.set(row.module_id, { status: row.status as ModulStatus, progress_percent: row.progress_percent })
    })

  // Urutan global: level dulu (order_index level), baru order_index modul di dalamnya.
  const sortedModules = [...moduleRows].sort((a, b) => {
    const la = levelById.get(a.level_id)?.order_index ?? 0
    const lb = levelById.get(b.level_id)?.order_index ?? 0
    if (la !== lb) return la - lb
    return a.order_index - b.order_index
  })

  const statusMap = computeModuleStatuses(sortedModules, progressByModule)
  const guestAllowedSlugs = !user
    ? getGuestAllowedModulSlugs(
        sortedModules.map((m) => ({
          slug: m.slug,
          level: { code: levelById.get(m.level_id)?.code ?? "" },
        })),
      )
    : null

  const modules: ModulModuleSummary[] = sortedModules.map((m) => {
    const level = levelById.get(m.level_id)
    const computed = statusMap.get(m.id)!
    const status: ModulStatus = guestAllowedSlugs
      ? (guestAllowedSlugs.has(m.slug) ? "active" : "locked")
      : computed.status
    const progressPercent = guestAllowedSlugs ? 0 : computed.progressPercent
    return {
      id: m.id,
      slug: m.slug,
      title: m.title,
      description: m.description,
      orderIndex: m.order_index,
      partCount: m.part_count,
      hasQuiz: m.has_quiz,
      tags: tagsByModule.get(m.id) ?? [],
      level: level ? { code: level.code, label: level.label } : { code: "", label: "" },
      status,
      progressPercent,
    }
  })

  const levels: ModulLevelSummary[] = [...levelRows]
    .sort((a, b) => a.order_index - b.order_index)
    .map((l) => {
      const modulesInLevel = modules.filter((m) => m.level.code === l.code)
      return {
        id: l.id,
        code: l.code,
        label: l.label,
        description: l.description,
        orderIndex: l.order_index,
        totalModules: modulesInLevel.length,
        completedModules: modulesInLevel.filter((m) => m.status === "completed").length,
      }
    })

  return {
    levels,
    modules,
    nextStep: modules.find((m) => m.status === "active") ?? null,
  }
}

/* ══════════════════════════════════════════
   DETAIL MODUL (halaman [slug])
══════════════════════════════════════════ */

export async function fetchModuleDetail(slug: string): Promise<ModulDetail | null> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()

  const { data: moduleRow, error } = await supa
    .from("modul_modules")
    .select("id, slug, title, description, summary, has_quiz, level:modul_levels(code, label)")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle()

  if (error || !moduleRow) return null

  const level = moduleRow.level as unknown as { code: string; label: string } | null

  const [tagsRes, partsRes, progressRes, bookmarkRes] = await Promise.all([
    supa.from("modul_module_tags").select("modul_tags(name)").eq("module_id", moduleRow.id),
    supa
      .from("modul_module_parts")
      .select(
        "id, order_index, title, content, vocab_parts, kalimat_parts",
      )
      .eq("module_id", moduleRow.id)
      .order("order_index"),
    user
      ? supa
        .from("modul_user_module_progress")
        .select("status, current_part_id, progress_percent")
        .eq("user_id", user.id)
        .eq("module_id", moduleRow.id)
        .maybeSingle()
      : Promise.resolve({ data: null }),
    user
      ? supa
        .from("modul_bookmarks")
        .select("id")
        .eq("user_id", user.id)
        .eq("module_id", moduleRow.id)
        .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  // Module parts menentukan kosakata apa yang ditampilkan lewat Hanzi saja.
  // Pinyin dan arti selalu diambil dari sumber kosakata utama.
  const rawParts = partsRes.data ?? []
  const vocabHanzi = Array.from(new Set(rawParts.flatMap((part) => {
    const vocabParts = part.vocab_parts as { cards?: unknown } | null
    if (!Array.isArray(vocabParts?.cards)) return []
    return vocabParts.cards.flatMap((card) => {
      if (!card || typeof card !== "object") return []
      const hanzi = (card as { hanzi?: unknown }).hanzi
      return typeof hanzi === "string" && hanzi.trim() ? [hanzi.trim()] : []
    })
  })))

  const vocabRes = vocabHanzi.length > 0
    ? await supa
      .from("flashcard_cards")
      .select("hanzi, pinyin, arti, set_id")
      .in("hanzi", vocabHanzi)
      .order("set_id", { ascending: true })
    : { data: [] }

  // Hanzi bisa muncul di beberapa deck; pilih record pertama secara
  // deterministik setelah diurutkan berdasarkan set_id.
  const vocabByHanzi = new Map<string, { pinyin: string; arti: string }>()
  for (const card of vocabRes.data ?? []) {
    if (!vocabByHanzi.has(card.hanzi)) {
      vocabByHanzi.set(card.hanzi, { pinyin: card.pinyin, arti: card.arti })
    }
  }

  return {
    id: moduleRow.id,
    slug: moduleRow.slug,
    title: moduleRow.title,
    description: moduleRow.description,
    summary: moduleRow.summary,
    hasQuiz: moduleRow.has_quiz,
    tags: (tagsRes.data ?? [])
      .map((t) => extractTagName((t as { modul_tags: unknown }).modul_tags))
      .filter((n): n is string => Boolean(n)),
    level: level ? { code: level.code, label: level.label } : { code: "", label: "" },
    parts: rawParts.map((p) => {
      // Extract vocab from vocab_parts JSON
      const vocabParts = p.vocab_parts as { cards?: unknown } | null
      const vocabCards = Array.isArray(vocabParts?.cards)
        ? (vocabParts.cards as Array<{ hanzi: string; pinyin: string; translation: string | null; order_index: number }>)
          .map((v, i) => {
            const source = vocabByHanzi.get(v.hanzi)
            return {
              hanzi: v.hanzi,  // Hanzi dari parts JSON
              pinyin: source?.pinyin || v.pinyin || "",  // Kamus dulu, fallback parts
              translation: source?.arti || v.translation || null,  // Kamus dulu, fallback parts
              order_index: v.order_index,
              id: `${p.id}-vocab-${i}`,
            }
          })
        : []

      // Extract kalimat from kalimat_parts JSON - use data directly from JSON
      const kalimatParts = p.kalimat_parts as { cards?: unknown } | null
      const kalimatCards = Array.isArray(kalimatParts?.cards)
        ? (kalimatParts.cards as Array<{ hanzi: string; pinyin: string; translation: string | null; order_index: number }>)
          .map((k, i) => ({ ...k, id: `${p.id}-kalimat-${i}` }))
        : []

      return {
        id: p.id,
        orderIndex: p.order_index,
        title: p.title,
        content: p.content as Record<string, unknown> | null,
        vocabParts: vocabCards,
        kalimatParts: kalimatCards,
      }
    }),
    progress: progressRes.data
      ? {
        status: progressRes.data.status as ModulStatus,
        currentPartId: progressRes.data.current_part_id,
        progressPercent: progressRes.data.progress_percent,
      }
      : null,
    isBookmarked: !!bookmarkRes.data,
  }
}

/* ══════════════════════════════════════════
   MUTASI: progress & bookmark
══════════════════════════════════════════ */

/** Panggil sekali saat halaman detail modul dibuka, supaya modul yang
 *  sebelumnya cuma "active" secara virtual (belum ada baris progress)
 *  langsung punya baris nyata dan tidak balik "locked" kalau dibuka ulang. */
export async function ensureModuleStarted(moduleId: string): Promise<void> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return

  const { data: existing } = await supa
    .from("modul_user_module_progress")
    .select("id")
    .eq("user_id", user.id)
    .eq("module_id", moduleId)
    .maybeSingle()

  if (existing) return

  const { error } = await supa.from("modul_user_module_progress").insert({
    user_id: user.id,
    module_id: moduleId,
    status: "active",
    started_at: new Date().toISOString(),
  })
}

/** Simpan posisi bagian yang sedang dibaca. Kalau `isLastPart` true, modul
 *  langsung ditandai selesai (100%). Sengaja tidak menyentuh `started_at`
 *  di sini supaya waktu mulai modul tidak ke-reset tiap pindah bagian. */
export async function saveModulePartProgress(
  moduleId: string,
  partId: string,
  progressPercent: number,
  isLastPart: boolean,
): Promise<void> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return

  // Simpan progress bagian ke modul_user_module_progress
  const { error } = await supa.from("modul_user_module_progress").upsert(
    {
      user_id: user.id,
      module_id: moduleId,
      current_part_id: partId,
      progress_percent: progressPercent,
      status: isLastPart ? "completed" : "active",
      completed_at: isLastPart ? new Date().toISOString() : null,
    },
    { onConflict: "user_id,module_id" },
  )

  // Catat progress ke user_scores (type 'modul') untuk XP tracking & streak.
  // Key = 'module:{moduleId}' → satu baris per modul per user.
  // Score = progressPercent (0–100), sehingga XP bertahap seiring modul dibaca.
  const { error: scoreError } = await saveUserScore("modul", `module:${moduleId}`, Math.round(progressPercent))
}

export async function setModuleBookmark(moduleId: string, bookmarked: boolean): Promise<void> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) return

  if (bookmarked) {
    const { error } = await supa
      .from("modul_bookmarks")
      .upsert({ user_id: user.id, module_id: moduleId }, { onConflict: "user_id,module_id" })
  } else {
    const { error } = await supa
      .from("modul_bookmarks")
      .delete()
      .eq("user_id", user.id)
      .eq("module_id", moduleId)
  }
}

/* ══════════════════════════════════════════
   KUIS MODUL
══════════════════════════════════════════ */

export type ModulQuizOption = {
  id: string
  text: string
  pinyin?: string
  meaning?: string
  arti?: string // Alias untuk meaning
}

export type ModulQuizType = "mcq" | "true_false" | "fill_blank" | "word_order" | "matching" | "speaking" | "audio" | "sentence_choice"

export type ModulQuizPairItem = { id: string; text: string; pinyin?: string }
export type ModulQuizFeedback = {
  hanzi?: string | string[]
  pinyin?: string | string[]
  arti?: string | string[]
}
export type ModulQuizMatching = {
  left: ModulQuizPairItem[]
  right: ModulQuizPairItem[]
  correctPairs: { leftId: string; rightId: string }[]
}
export type ModulQuizSimpleMatching = {
  items: Array<{ hanzi: string; pinyin: string; arti: string }>
  match_type: "hanzi_pinyin" | "hanzi_arti"
}

export type ModulQuizQuestion = {
  id: string
  questionText: string
  questionType: ModulQuizType
  options: ModulQuizOption[]
  correctOptionId: string
  correctOrder?: string[]
  matching?: ModulQuizMatching
  speakingTarget?: string
  minimumAccuracy?: number
  feedback?: ModulQuizFeedback
}

export type ModulQuiz = {
  moduleId: string
  title: string
  levelLabel: string
  passingScore: number
  questions: ModulQuizQuestion[]
}

export type ModulQuizResult = {
  scorePercent: number
  passed: boolean
  correctCount: number
  wrongCount: number
  questionCount: number
}

/** Ambil hasil kuis modul terakhir milik pengguna agar bisa dipulihkan lintas perangkat. */
export async function fetchSavedModuleQuizResult(moduleId: string): Promise<ModulQuizResult | null> {
  const supa = createClient()
  const { data: { user } } = await supa.auth.getUser()
  if (!user) return null

  const { data, error } = await supa
    .from("user_scores")
    .select("score, meta")
    .eq("user_id", user.id)
    .eq("type", "modul_quiz")
    .eq("key", `module:${moduleId}`)
    .maybeSingle()

  if (error) {
    return null
  }

  const meta = data?.meta as Record<string, unknown> | null
  if (!meta || meta.module_quiz !== true) return null

  return {
    scorePercent: Number(meta.latest_score ?? data?.score) || 0,
    passed: meta.passed === true,
    correctCount: Number(meta.correct_count) || 0,
    wrongCount: Number(meta.wrong_count) || 0,
    questionCount: Number(meta.question_count) || 0,
  }
}

/** Ambil soal kuis untuk modul berdasarkan slug.
 *  Tabel: modul_quiz_questions.
 *  JSONB options menyimpan pilihan, bank kata, atau pasangan sesuai question_type. */
export async function fetchModuleQuiz(slug: string): Promise<ModulQuiz | null> {
  const supa = createClient()

  // 1. Ambil info modul
  const { data: moduleRow } = await supa
    .from("modul_modules")
    .select("id, title, has_quiz, level:modul_levels(code, label)")
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle()

  if (!moduleRow || !moduleRow.has_quiz) return null

  const level = moduleRow.level as unknown as { code: string; label: string } | null

  // 2. Ambil soal + pilihan jawaban (JSON)
  const { data: questions, error } = await supa
    .from("modul_quiz_questions")
    .select("id, question_text, question_type, options, correct_option_id, feedback")
    .eq("module_id", moduleRow.id)
    .order("order_index")

  if (error) {
    return null
  }

  if (!questions || questions.length === 0) return null

  // Pinyin quiz words comes from the canonical vocabulary table, matched by Hanzi.
  const quizHanzi = Array.from(new Set(questions.flatMap((question) => {
    const raw = question.options
    const object = raw && typeof raw === "object" && !Array.isArray(raw) ? raw as Record<string, unknown> : null
    const list = Array.isArray(raw) ? raw : Array.isArray(object?.items) ? object.items : Array.isArray(object?.tokens) ? object.tokens : []
    return list.flatMap((item) => {
      if (!item || typeof item !== "object") return []
      // Support both "text" and "hanzi" fields
      const text = (item as { text?: unknown; hanzi?: unknown }).text ?? (item as { hanzi?: unknown }).hanzi
      return typeof text === "string" && /[\u3400-\u9fff]/u.test(text) ? [text.trim()] : []
    })
  })))
  const vocabularyRes = quizHanzi.length
    ? await supa
      .from("flashcard_cards")
      .select("hanzi, pinyin, arti, set_id")
      .in("hanzi", quizHanzi)
      .order("set_id", { ascending: true })
    : { data: [] }
  const vocabularyByHanzi = new Map<string, { pinyin: string; meaning: string }>()
  for (const card of vocabularyRes.data ?? []) {
    if (!vocabularyByHanzi.has(card.hanzi)) {
      vocabularyByHanzi.set(card.hanzi, { pinyin: card.pinyin, meaning: card.arti ?? "" })
    }
  }

  return {
    moduleId: moduleRow.id,
    title: moduleRow.title,
    levelLabel: level?.label ?? "",
    passingScore: 70,
    questions: questions.map((q) => {
      const rawOptions = q.options
      const optionObject = rawOptions && typeof rawOptions === "object" && !Array.isArray(rawOptions)
        ? rawOptions as Record<string, unknown>
        : null
      const optionList = Array.isArray(rawOptions)
        ? rawOptions
        : Array.isArray(optionObject?.items)
          ? optionObject.items
          : Array.isArray(optionObject?.tokens)
            ? optionObject.tokens
            : []
      const opts = optionList.flatMap((option) => {
        if (typeof option !== "object" || option === null || !("id" in option)) return []
        const value = option as { id: unknown; text?: unknown; hanzi?: unknown; pinyin?: unknown; meaning?: unknown; arti?: unknown }
        const text = String(value.text ?? value.hanzi ?? "")
        const vocabulary = vocabularyByHanzi.get(text.trim())
        // Hanzi dari options (text atau hanzi), pinyin dan meaning dari flashcard_cards dulu, fallback ke options
        const pinyin = vocabulary?.pinyin ?? (value.pinyin ? String(value.pinyin) : undefined)
        const meaning = vocabulary?.meaning ?? (value.meaning ? String(value.meaning) : value.arti ? String(value.arti) : undefined)
        return [{ id: String(value.id), text, ...(pinyin ? { pinyin } : {}), ...(meaning ? { meaning } : {}) }]
      })
      const rawOrder = optionObject?.correct_order
      const correctOrder = Array.isArray(rawOrder) ? rawOrder.map(String) : undefined
      const speakingTarget = typeof optionObject?.target_hanzi === "string" ? optionObject.target_hanzi : undefined
      const minimumAccuracyValue = Number(optionObject?.minimum_accuracy)
      const minimumAccuracy = Number.isFinite(minimumAccuracyValue) && minimumAccuracyValue > 0
        ? minimumAccuracyValue
        : undefined

      // Parse matching - support both old format (left/right/correct_pairs) and new simple format (items/match_type)
      const rawMatching: { left: unknown[]; right: unknown[]; correct_pairs?: unknown } | null = optionObject && Array.isArray(optionObject.left) && Array.isArray(optionObject.right)
        ? { left: optionObject.left, right: optionObject.right, correct_pairs: optionObject.correct_pairs }
        : optionObject && Array.isArray(optionObject.left) && Array.isArray(optionObject.right)
          ? { left: optionObject.left, right: optionObject.right, correct_pairs: optionObject.correctPairs }
          : null

      // Convert new simple format to old format
      const simpleMatching: ModulQuizSimpleMatching | null = optionObject && Array.isArray(optionObject.items) && typeof optionObject.match_type === "string"
        ? {
            items: optionObject.items as Array<{ hanzi: string; pinyin: string; arti: string }>,
            match_type: optionObject.match_type as "hanzi_pinyin" | "hanzi_arti",
          }
        : null

      const rawFeedback = q.feedback && typeof q.feedback === "object" && !Array.isArray(q.feedback)
        ? q.feedback as Record<string, unknown>
        : null
      const readFeedbackValue = (value: unknown): string | string[] | undefined => {
        if (typeof value === "string") return value
        if (Array.isArray(value)) return value.map(String)
        return undefined
      }
      const feedback = rawFeedback ? {
        ...(readFeedbackValue(rawFeedback.hanzi) !== undefined ? { hanzi: readFeedbackValue(rawFeedback.hanzi) } : {}),
        ...(readFeedbackValue(rawFeedback.pinyin) !== undefined ? { pinyin: readFeedbackValue(rawFeedback.pinyin) } : {}),
        ...(readFeedbackValue(rawFeedback.arti) !== undefined ? { arti: readFeedbackValue(rawFeedback.arti) } : {}),
      } : simpleMatching ? {
        hanzi: simpleMatching.items.map((i) => i.hanzi),
        pinyin: simpleMatching.items.map((i) => i.pinyin),
        arti: simpleMatching.items.map((i) => i.arti),
      } : undefined

      const matching = rawMatching ? {
        left: rawMatching.left.flatMap((item) => {
          if (typeof item !== "object" || item === null || !("id" in item)) return []
          const value = item as { id?: unknown; text?: unknown }
          const text = String(value.text ?? "")
          const vocabulary = vocabularyByHanzi.get(text.trim())
          return [{ id: String(value.id), text, ...(vocabulary?.pinyin ? { pinyin: vocabulary.pinyin } : {}) }]
        }),
        right: rawMatching.right.flatMap((item) => {
          if (typeof item !== "object" || item === null || !("id" in item)) return []
          const value = item as { id?: unknown; text?: unknown }
          const text = String(value.text ?? "")
          // Check if right text is pinyin (has tone marks) - if so, use it as pinyin
          const hasToneMarks = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/u.test(text)
          return [{ id: String(value.id), text, ...(hasToneMarks ? { pinyin: text } : {}) }]
        }),
        correctPairs: Array.isArray(rawMatching.correct_pairs) ? rawMatching.correct_pairs.flatMap((pair) => {
          if (typeof pair !== "object" || pair === null) return []
          const value = pair as { left_id?: unknown; right_id?: unknown; leftId?: unknown; rightId?: unknown }
          const leftId = value.left_id ?? value.leftId
          const rightId = value.right_id ?? value.rightId
          if (leftId === undefined || rightId === undefined) return []
          return [{ leftId: String(leftId), rightId: String(rightId) }]
        }) : [],
      } : simpleMatching ? (() => {
        const left: ModulQuizPairItem[] = []
        const right: ModulQuizPairItem[] = []
        const correctPairs: { leftId: string; rightId: string }[] = []
        simpleMatching.items.forEach((item, index) => {
          const leftId = `left-${index}`
          const rightId = `right-${index}`
          if (simpleMatching.match_type === "hanzi_pinyin") {
            left.push({ id: leftId, text: item.hanzi })
            right.push({ id: rightId, text: item.pinyin, pinyin: item.pinyin })
          } else {
            left.push({ id: leftId, text: item.hanzi })
            right.push({ id: rightId, text: item.arti })
          }
          correctPairs.push({ leftId, rightId })
        })
        return { left, right, correctPairs }
      })() : undefined
      return {
        id: q.id,
        questionText: q.question_text,
        questionType: q.question_type as ModulQuizQuestion["questionType"],
        correctOptionId: q.correct_option_id,
        options: opts,
        ...(correctOrder ? { correctOrder } : {}),
        ...(matching ? { matching } : {}),
        ...(speakingTarget ? { speakingTarget } : {}),
        ...(minimumAccuracy ? { minimumAccuracy } : {}),
        ...(feedback ? { feedback } : {}),
      }
    }),
  }
}

/** Simpan hasil kuis ke user_scores dan tandai modul selesai jika lulus. */
export async function saveQuizResult(
  moduleId: string,
  scorePercent: number,
  passed: boolean,
  correctCount: number,
  questionCount: number,
): Promise<ModulQuizResult> {
  const supa = createClient()
  const {
    data: { user },
  } = await supa.auth.getUser()
  if (!user) throw new Error("Sesi pengguna tidak ditemukan; hasil kuis tidak dapat disimpan.")

  const wrongCount = Math.max(0, questionCount - correctCount)
  const { error: quizScoreError } = await saveUserScore("modul_quiz", `module:${moduleId}`, scorePercent, {
    module_quiz: true,
    latest_score: scorePercent,
    passed,
    correct_count: correctCount,
    wrong_count: wrongCount,
    question_count: questionCount,
  })
  if (quizScoreError) throw new Error(`Hasil kuis gagal disimpan: ${quizScoreError}`)

  if (passed) {
    // Tandai modul selesai di modul_user_module_progress
    const { error } = await supa.from("modul_user_module_progress").upsert(
      {
        user_id: user.id,
        module_id: moduleId,
        status: "completed",
        progress_percent: 100,
        completed_at: new Date().toISOString(),
      },
      { onConflict: "user_id,module_id" },
    )

    // Update user_scores ke 100 — modul benar-benar selesai (termasuk kuis)
    const { error: scoreError } = await saveUserScore("modul", `module:${moduleId}`, 100)
  }

  return { scorePercent, passed, correctCount, wrongCount, questionCount }
}
