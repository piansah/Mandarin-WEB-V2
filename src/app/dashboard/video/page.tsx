import { videoCatalogClient } from "@/lib/video-lessons-server"
import { VideoLessonList } from "@/components/video-lesson-list"

export default async function VideoPage() {
  const supabase = await videoCatalogClient()
  const { data, error } = await supabase.from("video_lessons").select("*")
    .eq("is_published", true).order("created_at", { ascending: false })
  return <VideoLessonList lessons={data ?? []} loadError={!!error} />
}
