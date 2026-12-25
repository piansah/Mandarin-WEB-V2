import { createServerClient } from "@supabase/ssr"
import type { AuthUser } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"
import { isTransientAuthError } from "@/lib/supabase/auth-errors"



export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  // WAJIB dipanggil supaya token direfresh — jangan hapus / taruh logic
  // antara createServerClient dan getUser().
  let user: AuthUser | null = null
  let authError: unknown = null
  try {
    const authResult = await supabase.auth.getUser()
    user = authResult.data.user
    authError = authResult.error
  } catch (error) {
    authError = error
  }

  const isApiRoute = request.nextUrl.pathname.startsWith("/api")
  const isDashboard = request.nextUrl.pathname.startsWith("/dashboard")

  // API route: token sudah di-refresh di atas — cukup, tidak perlu redirect.
  if (isApiRoute) return response

  // A temporary Auth outage must not look like a signed-out session. Keep the
  // request on its route; the dashboard layout will show a retry state.
  if (isDashboard && !user && isTransientAuthError(authError)) return response

  if (isDashboard && !user) {
    const loginUrl = new URL("/login", request.url)
    loginUrl.searchParams.set("next", request.nextUrl.pathname)
    return NextResponse.redirect(loginUrl)
  }

  // Sudah login tapi masih buka /login → lempar ke dashboard.
  if (request.nextUrl.pathname === "/login" && user) {
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  // Placement test (pemicu unlock tier awal) belum dikerjakan → paksa ke
  // /dashboard/placement dulu sebelum bisa akses halaman dashboard lain.
  // `has_seen_onboarding` dipakai sebagai penanda "setup awal selesai",
  // sama seperti di project lama.
  const isPlacementRoute = request.nextUrl.pathname.startsWith("/dashboard/placement")
  if (isDashboard && user && !isPlacementRoute) {
    const onboardingCookie = request.cookies.get("mandarin_onboarding_seen")?.value
    if (onboardingCookie !== user.id) {
      const { data: profile } = await supabase
        .from("user_profile")
        .select("has_seen_onboarding")
        .eq("user_id", user.id)
        .maybeSingle()

      if (profile && profile.has_seen_onboarding === false) {
        const redirectResponse = NextResponse.redirect(new URL("/dashboard/placement", request.url))
        if (onboardingCookie) redirectResponse.cookies.delete("mandarin_onboarding_seen")
        return redirectResponse
      }

      if (profile?.has_seen_onboarding === true) {
        response.cookies.set("mandarin_onboarding_seen", user.id, {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          maxAge: 60 * 60 * 24 * 30,
        })
      }
    }
  }

  return response
}

export const config = {
  matcher: [
    /*
     * Jalan di semua route KECUALI:
     * - static assets Next.js (_next/static, _next/image)
     * - favicon, gambar umum
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
}
