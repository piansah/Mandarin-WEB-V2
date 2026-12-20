import "server-only"
import type { SupabaseClient } from "@supabase/supabase-js"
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
