import { cookies } from "next/headers"
import { createClient } from "@/lib/supabase/server"

const DEVELOPER_MODE_COOKIE = "developer_mode"

async function getAdminUser() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { supabase, user: null, isAdmin: false }

  const { data: profile } = await supabase
    .from("user_profile")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle()

  return {
    supabase,
    user,
    isAdmin: profile?.role === "admin" || profile?.role === "superadmin",
  }
}

export async function GET() {
  const { user, isAdmin } = await getAdminUser()
  if (!user) return Response.json({ isAdmin: false, enabled: false }, { status: 401 })

  const cookieStore = await cookies()
  return Response.json({
    isAdmin,
    enabled: isAdmin && cookieStore.get(DEVELOPER_MODE_COOKIE)?.value === "enabled",
  }, { headers: { "Cache-Control": "no-store" } })
}

export async function POST(request: Request) {
  const { user, isAdmin } = await getAdminUser()
  if (!user) return Response.json({ error: "Silakan masuk kembali." }, { status: 401 })
  if (!isAdmin) return Response.json({ error: "Mode developer hanya tersedia untuk admin." }, { status: 403 })

  const body = await request.json().catch(() => null) as { enabled?: unknown } | null
  if (typeof body?.enabled !== "boolean") {
    return Response.json({ error: "Status mode developer tidak valid." }, { status: 400 })
  }

  const cookieStore = await cookies()
  if (body.enabled) {
    cookieStore.set(DEVELOPER_MODE_COOKIE, "enabled", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 12,
    })
  } else {
    cookieStore.delete(DEVELOPER_MODE_COOKIE)
  }

  return Response.json({ isAdmin: true, enabled: body.enabled }, { headers: { "Cache-Control": "no-store" } })
}
