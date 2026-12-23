import "server-only"

import { cookies } from "next/headers"
import { createClient } from "@/lib/supabase/server"

const DEVELOPER_MODE_COOKIE = "developer_mode"

export async function isDeveloperModeEnabled(): Promise<boolean> {
  const cookieStore = await cookies()
  if (cookieStore.get(DEVELOPER_MODE_COOKIE)?.value !== "enabled") return false

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false

  const { data: profile } = await supabase
    .from("user_profile")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle()

  return profile?.role === "admin" || profile?.role === "superadmin"
}
