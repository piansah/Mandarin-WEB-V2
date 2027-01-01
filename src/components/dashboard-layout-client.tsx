"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar"
import { SidebarHoverTrigger } from "@/components/sidebar-hover-trigger"
import { AppSidebar } from "@/components/app-sidebar"
import { isMobileBottomNavHidden, MobileBottomNav } from "@/components/mobile-bottom-nav"
import { DashboardHeader } from "@/components/dashboard-header"
import { PWAInstall } from "@/components/pwa-install"
import { ActiveStudyTimeTracker } from "@/components/active-study-time-tracker"
import { StreakCelebration } from "@/components/streak-celebration"
import { AchievementCelebration } from "@/components/achievement-celebration"
import { DeveloperModeProvider } from "@/components/developer-mode-provider"
import { GuestProvider, useGuest } from "@/contexts/guest-context"
// Registrasi window.openBugReportModal — HARUS di-import dari sini (Client
// Component), bukan dari dashboard/layout.tsx (Server Component), supaya
// beneran jalan di browser. Lihat komentar di lib/global-bug-report.ts.
import "@/lib/global-bug-report"

type DashboardLayoutClientProps = {
  children: React.ReactNode
  sidebarUser: { name: string; email: string; avatar: string } | null
  defaultPinned: boolean
  isAdmin?: boolean
}

// Rute yang menjalankan pengalaman "chrome-less"nya sendiri — tanpa
// sidebar, tanpa header utama, konten diposisikan di tengah layar. Saat
// ini cuma onboarding/placement: user baru belum sempat kenal navigasi
// apa pun, jadi sidebar & header cuma jadi gangguan visual di step
// pertama mereka.
const CHROME_LESS_ROUTES = ["/dashboard/placement"]

// Catatan: dulu ada logic `isFullscreen` di sini yang melewati sidebar +
// DashboardHeader untuk /dashboard/cerita/[key]/* dan
// /dashboard/flashcard/cumulative/[key]/* (rute "baca" dan "flashcard
// kumulatif"). Itu sisa dari desain lama saat semua halaman sesi memang
// fullscreen tanpa sidebar (lihat komentar di practice/layout.tsx). Sejak
// /practice dan flashcard biasa (swipe-flashcard-session.tsx) sengaja
// dipertahankan tetap punya sidebar + header, dua rute itu ketinggalan dan
// jadi tidak konsisten. Sekarang semua halaman dashboard biasa, termasuk
// keduanya, lewat jalur layout yang sama di bawah ini — kecuali
// CHROME_LESS_ROUTES di atas, yang memang sengaja tidak pakai sidebar
// + header sama sekali (bukan sisa desain lama, ini keputusan baru).
export function DashboardLayoutClient({
  children,
  sidebarUser,
  defaultPinned,
  isAdmin = false,
}: DashboardLayoutClientProps) {
  const pathname = usePathname()
  const { setIsGuest, promptLogin } = useGuest()
  const isGuest = !sidebarUser

  // Set guest mode based on authentication state
  React.useEffect(() => {
    setIsGuest(isGuest)
  }, [isGuest, setIsGuest])

  const isChromeLess = CHROME_LESS_ROUTES.some((route) => pathname?.startsWith(route))
  const hideMobileBottomNav = isMobileBottomNavHidden(pathname)
  const hideDashboardHeader = Boolean(pathname && (
    pathname.startsWith("/dashboard/modul/") ||
    pathname.startsWith("/dashboard/practice/") ||
    pathname.startsWith("/dashboard/cerita/") ||
    pathname.startsWith("/dashboard/video/") ||
    pathname.startsWith("/dashboard/latihan-mendengar/") ||
    (pathname.startsWith("/dashboard/flashcard/") && pathname !== "/dashboard/flashcard/cumulative") ||
    pathname.startsWith("/dashboard/personal-cards/latihan/sesi") ||
    pathname.startsWith("/dashboard/quiz/") ||
    pathname === "/dashboard/review" ||
    pathname.startsWith("/dashboard/review/") ||
    pathname.startsWith("/dashboard/games/")
  ))
  const dashboardDesktopGutter = pathname === "/dashboard" ? "lg:px-[5%]" : ""

  if (isChromeLess) {
    return (
      <GuestProvider initialIsGuest={isGuest}>
        <div className="flex min-h-svh w-full items-center justify-center overflow-y-auto bg-background">
          {children}
        </div>
      </GuestProvider>
    )
  }

  // Guest user fallback sidebar data
  const guestSidebarUser = sidebarUser || {
    name: "Tamu",
    email: "",
    avatar: "",
  }

  return (
    <GuestProvider initialIsGuest={isGuest}>
      <DeveloperModeProvider>
        <SidebarProvider defaultOpen={true} defaultPinned={defaultPinned}>
          {/* Disable these trackers for guest users */}
          {!isGuest && <ActiveStudyTimeTracker pathname={pathname} />}
          {!isGuest && <StreakCelebration />}
          {!isGuest && <AchievementCelebration />}
          <SidebarHoverTrigger />
          <AppSidebar user={guestSidebarUser} defaultIsAdmin={isAdmin} isGuest={isGuest} />
          <SidebarInset className="flex h-svh flex-col overflow-hidden">
            {!hideDashboardHeader && <DashboardHeader isGuest={isGuest} />}

            <div className={`flex-1 min-h-0 overflow-y-auto overflow-x-hidden ${dashboardDesktopGutter} ${hideMobileBottomNav
              ? ""
              : "pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0"}`}>
              {children}
            </div>
          </SidebarInset>
          <MobileBottomNav />
          <PWAInstall />
        </SidebarProvider>
      </DeveloperModeProvider>
    </GuestProvider>
  )
}
