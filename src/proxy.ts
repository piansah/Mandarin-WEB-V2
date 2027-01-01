import { createServerClient } from "@supabase/ssr"
import type { AuthUser } from "@supabase/supabase-js"
import { NextResponse, type NextRequest } from "next/server"
import { isTransientAuthError } from "@/lib/supabase/auth-errors"



export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request })

  // Skip remote auth round-trip on background Link prefetches; real navigations
  // still validate and refresh the session below.
  if (
    request.headers.get("next-router-prefetch") === "1" ||
    request.headers.get("purpose") === "prefetch"
  ) {
    return response
  }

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

  // Guest mode: allow unauthenticated access to /dashboard
  // The dashboard layout will handle guest mode (show login CTA, skip DB operations)
  // No redirect here - let the component handle it

  // Sudah login tapi masih buka / → lempar ke dashboard (atau placement jika onboarding belum selesai).
  if (request.nextUrl.pathname === "/" && user) {
    const { data: profile } = await supabase
      .from("user_profile")
      .select("has_seen_onboarding")
      .eq("user_id", user.id)
      .maybeSingle()

    if (profile && profile.has_seen_onboarding === false) {
      return NextResponse.redirect(new URL("/dashboard/placement", request.url))
    }
    return NextResponse.redirect(new URL("/dashboard", request.url))
  }

  // Placement test (pemicu unlock tier awal) belum dikerjakan → paksa ke
  // /dashboard/placement dulu sebelum bisa akses halaman dashboard lain.
  // Skip for guest users (no user profile).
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
    "/((?!_next/static|_next/image|favicon.ico|sw\\.js|manifest\\.json|robots\\.txt|sitemap\\.xml|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|mp3|wav|woff|woff2|ttf|otf|css|map)$).*)",
  ],
}
