import { videoClient } from "@/lib/video-lessons-server"
import { VideoAdmin } from "@/components/video-admin"

export default async function VideoAdminPage() {
  const supabase = await videoClient()
  const { data, error } = await supabase.from("video_lessons").select("*").order("created_at", { ascending: false })
  return <VideoAdmin lessons={data ?? []} loadError={error?.message} />
}
