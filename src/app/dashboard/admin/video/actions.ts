"use server"

import { revalidatePath } from "next/cache"
import { requireAdmin } from "@/lib/admin-middleware"
import { parseVideoImport, splitDialogueSegments, type VideoImport, type VideoLesson, type VideoSegment } from "@/lib/video-lessons"
import { videoClient } from "@/lib/video-lessons-server"

function refresh() {
  revalidatePath("/dashboard/admin/video")
  revalidatePath("/dashboard/video")
  revalidatePath("/dashboard/video/[id]", "page")
}

export async function importVideo(raw: string): Promise<{ error?: string; id?: string }> {
  await requireAdmin()
  let data
  try { data = parseVideoImport(raw) } catch (error) {
    return { error: error instanceof Error ? error.message : "JSON tidak valid." }
  }
  const supabase = await videoClient()
  const { segments, ...lesson } = data
  const { data: saved, error } = await supabase.from("video_lessons")
    .insert({ ...lesson, is_published: false }).select("id").single()
  if (error || !saved) return { error: error?.message ?? "Materi gagal disimpan." }
  const result = await supabase.from("video_segments").insert(segments.map(segment => ({ ...segment, video_id: saved.id })))
  if (result.error) {
    const cleanup = await supabase.from("video_lessons").delete().eq("id", saved.id)
    refresh()
    return { error: cleanup.error ? "Segmen gagal disimpan. Hapus draf yang tersisa sebelum mencoba lagi." : result.error.message }
  }
  refresh()
  return { id: saved.id }
}

export async function setVideoPublished(id: string, published: boolean): Promise<{ error?: string }> {
  await requireAdmin()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id) || typeof published !== "boolean") return { error: "ID tidak valid." }
  const supabase = await videoClient()
  if (published) {
    const { count, error } = await supabase.from("video_segments").select("id", { count: "exact", head: true }).eq("video_id", id)
    if (error || !count) return { error: "Materi harus memiliki segmen sebelum diterbitkan." }
  }
  const { error } = await supabase.from("video_lessons").update({ is_published: published }).eq("id", id)
  if (error) return { error: error.message }
  refresh()
  return {}
}

export async function deleteVideo(id: string): Promise<{ error?: string }> {
  await requireAdmin()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return { error: "ID tidak valid." }
  const supabase = await videoClient()
  const { error } = await supabase.from("video_lessons").delete().eq("id", id)
  if (error) return { error: error.message }
  refresh()
  return {}
}

export async function exportVideo(id: string): Promise<{ error?: string; data?: VideoImport & { is_published: boolean } }> {
  await requireAdmin()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return { error: "ID tidak valid." }
  const supabase = await videoClient()
  const lesson = await supabase.from("video_lessons").select("*").eq("id", id).maybeSingle()
  if (lesson.error) return { error: "Materi gagal diekspor." }
  if (!lesson.data) return { error: "Materi tidak ditemukan." }
  const allSegments: VideoSegment[] = []
  let total = Infinity
  while (allSegments.length < total) {
    const offset = allSegments.length
    const page = await supabase.from("video_segments").select("*", { count: "exact" })
      .eq("video_id", id).order("segment_index").range(offset, offset + 499)
    if (page.error || page.count === null) return { error: "Transkrip gagal diekspor." }
    total = page.count
    if (!page.data.length && offset < total) return { error: "Transkrip belum terambil lengkap. Coba lagi." }
    allSegments.push(...page.data)
  }
  const { title, title_zh, series_name, youtube_url, youtube_video_id, source_name, description, duration_seconds, is_published } = lesson.data
  return { data: {
    title, title_zh, series_name, youtube_url, youtube_video_id, source_name, description, duration_seconds, is_published,
    segments: allSegments.map(({ segment_index, start_seconds, end_seconds, hanzi, pinyin, translation_id }) =>
      ({ segment_index, start_seconds, end_seconds, hanzi, pinyin, translation_id })),
  } }
}

export async function updateVideo(id: string, raw: string): Promise<{ error?: string }> {
  await requireAdmin()
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return { error: "ID tidak valid." }
  let data
  try { data = parseVideoImport(raw) } catch (error) {
    return { error: error instanceof Error ? error.message : "Materi tidak valid." }
  }
  const { segments, ...lesson } = data
  const supabase = await videoClient()
  const { error } = await supabase.rpc("update_video_lesson", { p_id: id, p_lesson: lesson, p_segments: segments })
  if (error) return { error: error.message }
  refresh()
  return {}
}

export async function splitAllExistingVideoSegments(): Promise<{ error?: string; updatedCount?: number }> {
  await requireAdmin()
  const supabase = await videoClient()
  const { data: lessons, error: lessonsError } = await supabase.from("video_lessons").select("*")
  if (lessonsError) return { error: lessonsError.message }

  let updatedCount = 0
  for (const lesson of (lessons ?? []) as VideoLesson[]) {
    const { data: rawSegments, error: segError } = await supabase
      .from("video_segments")
      .select("*")
      .eq("video_id", lesson.id)
      .order("segment_index")
    if (segError) return { error: segError.message }
    if (!rawSegments?.length) continue

    const splitSegments = splitDialogueSegments(rawSegments)
    if (splitSegments.length <= rawSegments.length || splitSegments.length > 500) continue

    const { title, title_zh, series_name, youtube_url, youtube_video_id, source_name, description, duration_seconds } = lesson
    const { error: updateError } = await supabase.rpc("update_video_lesson", {
      p_id: lesson.id,
      p_lesson: { title, title_zh, series_name, youtube_url, youtube_video_id, source_name, description, duration_seconds },
      p_segments: splitSegments,
    })
    if (updateError) return { error: updateError.message }
    updatedCount += 1
  }

  if (updatedCount > 0) refresh()
  return { updatedCount }
}
