import "server-only"

import { createClient as createSupabaseClient } from "@supabase/supabase-js"
import type { Json } from "@/lib/database.types"

export type ListeningSetRow = {
  id: string
  title: string
  description: string | null
  level: string | null
  hsk_level: number | null
  sort_order: number
  created_at: string
  updated_at: string
}

export type ListeningQuestionRow = {
  id: string
  set_id: string
  question_index: number
  question_json: Json
  answers_json: Json
  created_at: string
  updated_at: string
}

type Table<Row, Insert> = {
  Row: Row
  Insert: Insert
  Update: Partial<Insert>
  Relationships: []
}

type ListeningDatabase = {
  __InternalSupabase: { PostgrestVersion: "14.5" }
  public: {
    Tables: {
      listening_sets: Table<ListeningSetRow, Omit<ListeningSetRow, "id" | "created_at" | "updated_at">>
      listening_questions: Table<ListeningQuestionRow, Omit<ListeningQuestionRow, "id" | "created_at" | "updated_at">>
    }
    Views: Record<never, never>
    Functions: Record<never, never>
    Enums: Record<never, never>
    CompositeTypes: Record<never, never>
  }
}

export function createListeningAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const secret = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !secret) return null

  return createSupabaseClient<ListeningDatabase>(url, secret, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}

export function isRecord(value: Json | unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}
