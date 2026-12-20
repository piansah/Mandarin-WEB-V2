import { notFound } from "next/navigation"
import { videoClient } from "@/lib/video-lessons-server"
import { VideoEditor } from "@/components/video-editor"

export default async function EditVideoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound()
  const supabase = await videoClient()
  const [lesson, segments] = await Promise.all([
    supabase.from("video_lessons").select("*").eq("id", id).maybeSingle(),
    supabase.from("video_segments").select("*").eq("video_id", id).order("segment_index"),
  ])
  if (lesson.error || segments.error) return <p className="p-6 text-sm text-destructive">Materi gagal dimuat.</p>
  if (!lesson.data) notFound()
  return <VideoEditor lesson={lesson.data} segments={segments.data ?? []} />
}
