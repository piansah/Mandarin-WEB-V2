/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/* 
   layout.tsx -- Dashboard Layout - Sidebar, Navigation */

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import type { AuthUser } from "@supabase/supabase-js"
import { createClient } from "@/lib/supabase/server"
import { DashboardLayoutClient } from "@/components/dashboard-layout-client"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  // Proxy validates/refreshes the auth token. The layout only needs the
  // cookie-backed user snapshot for sidebar display, avoiding a second /user
  // request before every dashboard page renders.
  const { data: { session } } = await supabase.auth.getSession()
  const user: AuthUser | null = session?.user ?? null

  // Guest mode: allow unauthenticated access to dashboard
  // sidebarUser will be null for guests, handled by DashboardLayoutClient
  let sidebarUser: { name: string; email: string; avatar: string } | null = null
  let isAdmin = false

  if (user) {
    const { data: profile } = await supabase
      .from("user_profile")
      .select("display_name, custom_avatar_url, role")
      .eq("user_id", user.id)
      .maybeSingle()

    sidebarUser = {
      name:
        profile?.display_name ||
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split("@")[0] ||
        "Pelajar",
      email: user.email ?? "",
      // Prioritas: foto custom upload → Google OAuth avatar
      avatar: profile?.custom_avatar_url || user.user_metadata?.avatar_url || user.user_metadata?.picture || "",
    }
    isAdmin = profile?.role === "admin" || profile?.role === "superadmin"
  }

  const cookieStore = await cookies()
  // The sidebar is pinned open (and stays open) if the user previously
  // toggled it on via the burger menu. Otherwise it starts hidden and only
  // appears on hover near the left edge.
  const defaultPinned = cookieStore.get("sidebar_pinned")?.value === "true"

  return (
    <DashboardLayoutClient sidebarUser={sidebarUser} defaultPinned={defaultPinned} isAdmin={isAdmin}>
      {children}
    </DashboardLayoutClient>
  )
}
