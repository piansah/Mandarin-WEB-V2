import { videoClient } from "@/lib/video-lessons-server"
import { VideoAdmin } from "@/components/video-admin"
import { VideoEditor } from "@/components/video-editor"

export default async function VideoAdminPage({ searchParams }: {
  searchParams: Promise<{ edit?: string | string[] }>
}) {
  const { edit } = await searchParams
  const supabase = await videoClient()
  if (typeof edit === "string") {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(edit)) {
      return <p className="p-6 text-sm text-destructive">ID materi tidak valid.</p>
    }
    const [lesson, segments] = await Promise.all([
      supabase.from("video_lessons").select("*").eq("id", edit).maybeSingle(),
      supabase.from("video_segments").select("*").eq("video_id", edit).order("segment_index"),
    ])
    if (lesson.error || segments.error) return <p className="p-6 text-sm text-destructive">Materi gagal dimuat.</p>
    if (!lesson.data) return <p className="p-6 text-sm text-destructive">Materi tidak ditemukan.</p>
    return <VideoEditor lesson={lesson.data} segments={segments.data ?? []} />
  }

  const { data, error } = await supabase.from("video_lessons").select("*").order("created_at", { ascending: false })
  return <VideoAdmin lessons={data ?? []} loadError={error?.message} />
}
