import { notFound } from "next/navigation"
import { createClient } from "@/lib/supabase/server"
import { isDeveloperModeEnabled } from "@/lib/developer-mode-server"
import { videoClient } from "@/lib/video-lessons-server"
import { VideoLessonPlayer } from "@/components/video-lesson-player"
import { GuestLoginPrompt } from "@/components/guest-login-prompt"

export default async function VideoDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound()

  const authClient = await createClient()
  const { data: { session } } = await authClient.auth.getSession()
  const developerBypass = await isDeveloperModeEnabled()
  if (!session?.user && !developerBypass) {
    return (
      <GuestLoginPrompt
        mode="locked"
        description="Fitur Nonton Video tersedia setelah masuk akun. Masuk gratis untuk menonton seluruh video dengan transkrip sinkron, pinyin bernada, dan terjemahan."
        backHref="/dashboard/video"
      />
    )
  }

  const supabase = await videoClient()
  const { data: lesson, error } = await supabase.from("video_lessons").select("*").eq("id", id).eq("is_published", true).maybeSingle()
  if (error) return <p className="p-6 text-sm text-destructive">Materi video gagal dimuat.</p>
  if (!lesson) notFound()
  const { data: segments, error: segmentError } = await supabase.from("video_segments").select("*").eq("video_id", id).order("segment_index")
  if (segmentError) return <p className="p-6 text-sm text-destructive">Transkrip video gagal dimuat.</p>
  return <VideoLessonPlayer lesson={lesson} segments={segments ?? []} />
}
