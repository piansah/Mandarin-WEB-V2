import { notFound } from "next/navigation"
import { videoClient } from "@/lib/video-lessons-server"
import { VideoLessonPlayer } from "@/components/video-lesson-player"

export default async function VideoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound()
  const supabase = await videoClient()
  const { data: lesson, error } = await supabase.from("video_lessons").select("*").eq("id", id).eq("is_published", true).maybeSingle()
  if (error) return <p className="p-6 text-sm text-destructive">Materi video gagal dimuat.</p>
  if (!lesson) notFound()
  const { data: segments, error: segmentError } = await supabase.from("video_segments").select("*").eq("video_id", id).order("segment_index")
  if (segmentError) return <p className="p-6 text-sm text-destructive">Transkrip video gagal dimuat.</p>
  return <VideoLessonPlayer lesson={lesson} segments={segments ?? []} />
}
