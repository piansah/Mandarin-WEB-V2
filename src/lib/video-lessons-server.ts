import "server-only"
import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import type { VideoLesson, VideoSegment } from "@/lib/video-lessons"

type Table<Row, Insert> = { Row: Row; Insert: Insert; Update: Partial<Insert>; Relationships: [] }
type VideoDatabase = {
  public: {
    Tables: {
      video_lessons: Table<VideoLesson, Omit<VideoLesson, "id" | "created_at">>
      video_segments: Table<VideoSegment, Omit<VideoSegment, "id" | "created_at">>
    }
    Views: Record<never, never>
    Functions: {
      update_video_lesson: { Args: { p_id: string; p_lesson: import("@/lib/database.types").Json; p_segments: import("@/lib/database.types").Json }; Returns: undefined }
    }
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}

// The generated database types can be refreshed after the migration is applied.
export async function videoClient() {
  return await createClient() as unknown as SupabaseClient<VideoDatabase>
}

// Read-only catalog client so guests can preview locked video metadata on /dashboard/video
// without opening RLS on video_lessons or video_segments.
export async function videoCatalogClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  if (url && secret) {
    return createSupabaseClient<VideoDatabase>(url, secret, {
      auth: { autoRefreshToken: false, persistSession: false },
    }) as unknown as SupabaseClient<VideoDatabase>
  }
  return await videoClient()
}
