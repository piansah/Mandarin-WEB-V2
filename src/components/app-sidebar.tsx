"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import {
  BarChart3,
  LayoutDashboard,
  Languages,
  MessageSquare,
  Settings,
  UserRound,
  LogOut,
  Bug,
  FolderOpen,
  BookText,
  BookMarked,
  Headphones,
  Shield,
  Video,
} from "lucide-react"
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarFooter,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { useRouter } from "next/navigation"
import { useSupabase } from "@/hooks/use-supabase"
import { BugReportDialog } from "@/components/bug-report-dialog"
import { isAdmin } from "@/lib/auth-roles"

const mainItems = [
  {
    title: "Beranda",
    subtitle: "Ringkasan progres belajarmu",
    url: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    title: "Statistik",
    subtitle: "Ringkasan dan detail progres belajar",
    url: "/dashboard/statistik",
    icon: BarChart3,
  },
  {
    title: "Forum",
    subtitle: "Diskusi dan tanya jawab komunitas",
    url: "/dashboard/forum",
    icon: MessageSquare,
  },
  {
    title: "Profil",
    subtitle: "Akun dan pencapaian",
    url: "/dashboard/profile",
    icon: UserRound,
  },
]

const learningItems = [
  {
    title: "Modul",
    subtitle: "Materi belajar terstruktur",
    url: "/dashboard/modul",
    icon: FolderOpen,
  },
  {
    title: "Kosakata",
    subtitle: "Kosakata dan latihan flashcard",
    url: "/dashboard/flashcard",
    icon: Languages,
  },
  {
    title: "Kalimat",
    subtitle: "Latihan kalimat dari deck kumulatif",
    url: "/dashboard/estafet",
    icon: BookText,
  },
  {
    title: "Mendengarkan",
    subtitle: "Pahami percakapan dan jawab pertanyaan",
    url: "/dashboard/latihan-mendengar",
    icon: Headphones,
  },
  {
    title: "Membaca",
    subtitle: "Baca cerita Mandarin interaktif",
    url: "/dashboard/cerita",
    icon: BookMarked,
  },
  {
    title: "Nonton Video",
    subtitle: "Tonton video Mandarin dan ikuti transkrip",
    url: "/dashboard/video",
    icon: Video,
  },
]

const adminItems = [
  {
    title: "Dashboard Admin",
    subtitle: "Kelola sistem dan pengguna",
    url: "/dashboard/admin",
    icon: Shield,
  },
]


export function AppSidebar({
  user,
  defaultIsAdmin,
  isGuest = false,
  ...props
}: React.ComponentProps<typeof Sidebar> & {
  user: { name: string; email: string; avatar: string }
  defaultIsAdmin?: boolean
  isGuest?: boolean
}) {
  const pathname = usePathname()
  const activeRoute = pathname.startsWith("/dashboard/flashcard/cumulative")
    ? "/dashboard/estafet"
    : [...mainItems, ...learningItems, ...adminItems]
        .filter((item) => pathname === item.url || (item.url !== "/dashboard" && pathname.startsWith(`${item.url}/`)))
        .sort((a, b) => b.url.length - a.url.length)[0]?.url
  const isActiveRoute = (url: string) => activeRoute === url
  const router = useRouter()
  const { isMobile, setOpen, setOpenMobile, pinned } = useSidebar()
  const [bugReportOpen, setBugReportOpen] = React.useState(false)
  const [logoutDialogOpen, setLogoutDialogOpen] = React.useState(false)
  const [isAdminUser, setIsAdminUser] = React.useState(defaultIsAdmin ?? false)
  const supabase = useSupabase()
  const closeTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  // Save pinned state to cookie
  React.useEffect(() => {
    if (pinned) {
      document.cookie = "sidebar_pinned=true; path=/; max-age=31536000"
    } else {
      document.cookie = "sidebar_pinned=; path=/; max-age=0"
    }
  }, [pinned])

  // Check if user is admin only when server prop wasn't provided
  React.useEffect(() => {
    if (defaultIsAdmin !== undefined) return
    async function checkAdmin() {
      try {
        const adminStatus = await isAdmin()
        setIsAdminUser(adminStatus)
      } catch (error) {
        console.error("Error checking admin status:", error)
        setIsAdminUser(false)
      }
    }
    checkAdmin()
  }, [defaultIsAdmin])

  const clearCloseTimeout = React.useCallback(() => {
    if (closeTimeoutRef.current) {
      clearTimeout(closeTimeoutRef.current)
      closeTimeoutRef.current = null
    }
  }, [])

  React.useEffect(() => clearCloseTimeout, [clearCloseTimeout])

  const closeMobileSidebar = React.useCallback(() => {
    if (isMobile) setOpenMobile(false)
  }, [isMobile, setOpenMobile])

  React.useEffect(() => {
    closeMobileSidebar()
  }, [pathname, closeMobileSidebar])

  function handleMouseEnter() {
    if (isMobile) return
    clearCloseTimeout()
    setOpen(true)
  }

  function handleMouseLeave() {
    if (isMobile || pinned) return
    clearCloseTimeout()
    // Small delay avoids the sidebar flickering shut when the cursor
    // briefly crosses a gap (e.g. into a dropdown/menu portal).
    closeTimeoutRef.current = setTimeout(() => setOpen(false), 200)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push("/")
    router.refresh()
  }

  async function handleSettingsClick() {
    closeMobileSidebar()
    router.push("/dashboard/settings")
  }

  if (isMobile) return null

  return (
    <Sidebar
      collapsible="offcanvas"
      overlay={!pinned}
      className="border-r border-sidebar-border"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      {...props}
    >
      <SidebarHeader className="pt-6 pb-2 px-3">
        <Link href="/dashboard" aria-label="Journey - Beranda" onClick={closeMobileSidebar} className="px-2 py-1 flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <div className="flex items-center justify-center w-8 h-8 rounded-[20%] bg-primary flex-shrink-0">
            <span className="font-hanzi text-xl font-bold text-white">木</span>
          </div>
          <span className="truncate text-base font-bold">
            <span className="text-black dark:text-white">JOURNEY</span><span className="ml-0.5 text-xl text-primary">.</span>
          </span>
        </Link>
      </SidebarHeader>

      <SidebarContent>
        {/* Menu utama */}
        <div className="px-3">
          <div className="mb-2 px-2 pt-3 text-[11px] font-medium text-muted-foreground group-data-[collapsed=true]/sidebar:hidden">
            Menu utama
          </div>
          <SidebarMenu className="gap-1">
            {mainItems.map((item) => (
              <SidebarMenuItem key={item.title}>
                {(() => {
                  const active = isActiveRoute(item.url)
                  return (
                <SidebarMenuButton
                  tooltip={item.title}
                  isActive={active}
                  data-bottom-accent="off"
                  render={<Link href={item.url} onClick={closeMobileSidebar} />}
                  className={`h-9 rounded-lg px-2.5 transition-colors ${
                    active
                      ? "!bg-primary/15 !text-primary font-semibold"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  }`}
                >
                  <div className="flex w-full min-w-0 items-center gap-2.5">
                    <item.icon className="h-4 w-4 flex-shrink-0" />
                    <span className="truncate text-sm group-data-[collapsed=true]/sidebar:hidden">
                      {item.title}
                    </span>
                  </div>
                </SidebarMenuButton>
                  )
                })()}
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </div>

        {/* Ruang belajarmu */}
        <div className="px-3 mt-5">
          <div className="mb-2 px-2 text-[11px] font-medium text-muted-foreground group-data-[collapsed=true]/sidebar:hidden">
            Ruang belajarmu
          </div>
          <SidebarMenu className="gap-1">
            {learningItems.map((item) => (
              <SidebarMenuItem key={item.title}>
                {(() => {
                  const active = isActiveRoute(item.url)
                  return (
                <SidebarMenuButton
                  tooltip={item.title}
                  isActive={active}
                  data-bottom-accent="off"
                  render={<Link href={item.url} onClick={closeMobileSidebar} />}
                  className={`h-9 rounded-lg px-2.5 transition-colors ${
                    active
                      ? "!bg-primary/15 !text-primary font-semibold"
                      : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                  }`}
                >
                  <div className="flex w-full min-w-0 items-center gap-2.5">
                    <item.icon className="h-4 w-4 flex-shrink-0" />
                    <span className="truncate text-sm group-data-[collapsed=true]/sidebar:hidden">
                      {item.title}
                    </span>
                  </div>
                </SidebarMenuButton>
                  )
                })()}
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </div>

        {/* ADMIN - hanya muncul untuk admin */}
        {isAdminUser && (
          <div className="hidden px-3 mt-5 md:block">
            <div className="mb-2 px-2 text-[11px] font-medium text-muted-foreground group-data-[collapsed=true]/sidebar:hidden">
              Admin
            </div>
            <SidebarMenu className="gap-1">
              {adminItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  {(() => {
                    const active = isActiveRoute(item.url)
                    return (
                  <SidebarMenuButton
                    tooltip={item.title}
                    isActive={active}
                    data-bottom-accent="off"
                    render={<Link href={item.url} onClick={closeMobileSidebar} />}
                    className={`h-9 rounded-lg px-2.5 transition-colors ${
                      active
                        ? "!bg-primary/15 !text-primary font-semibold"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
                    }`}
                  >
                    <div className="flex w-full min-w-0 items-center gap-2.5">
                      <item.icon className="h-4 w-4 shrink-0" />
                      <span className="truncate text-sm group-data-[collapsed=true]/sidebar:hidden">
                        {item.title}
                      </span>
                    </div>
                  </SidebarMenuButton>
                    )
                  })()}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </div>
        )}
      </SidebarContent>

      <SidebarFooter className="px-2.5 pb-3">
        {isGuest ? (
          <Link
            href="/login"
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-primary/50 bg-primary/10 px-4 py-3 text-sm font-medium text-primary hover:bg-primary/20 transition-colors"
          >
            <UserRound className="h-4 w-4" />
            Masuk untuk Simpan Progres
          </Link>
        ) : (
        <div className="rounded-xl border border-sidebar-border bg-sidebar-accent/30 p-1.5">
          <SidebarMenu>
            <SidebarMenuItem>
              <div className="flex w-full min-w-0 items-center gap-2 rounded-lg px-1 py-1">
                <Avatar className="h-9 w-9 shrink-0 border-2 border-primary/30 p-0.5">
                  <AvatarImage src={user.avatar} alt={user.name} />
                  <AvatarFallback className="bg-primary text-xs text-primary-foreground">
                    {user.name.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <span className="flex min-w-0 flex-1 flex-col items-start group-data-[collapsed=true]/sidebar:hidden">
                  <span className="max-w-full truncate text-sm font-medium leading-tight">{user.name}</span>
                  <span className="max-w-full truncate text-[11px] leading-tight text-muted-foreground">{user.email}</span>
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <button
                        type="button"
                        data-bottom-accent="off"
                        aria-label="Buka menu profil"
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring group-data-[collapsed=true]/sidebar:hidden"
                      />
                    }
                  >
                    <Settings className="h-3.5 w-3.5" />
                  </DropdownMenuTrigger>
                <DropdownMenuContent
                  className="w-56 min-w-56 rounded-lg bg-sidebar border-sidebar-border shadow-lg"
                  side="top"
                  align="end"
                  sideOffset={4}
                >
                  <DropdownMenuGroup>
                    <DropdownMenuItem onClick={handleSettingsClick}>
                      <Settings className="h-4 w-4" />
                      Pengaturan
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setBugReportOpen(true)}>
                      <Bug className="h-4 w-4" />
                      Lapor Bug
                    </DropdownMenuItem>
                  </DropdownMenuGroup>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setLogoutDialogOpen(true)} className="text-red-500 focus:text-red-500 focus:bg-red-500/10">
                    <LogOut className="h-4 w-4" />
                    Keluar
                  </DropdownMenuItem>
                </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </SidebarMenuItem>
          </SidebarMenu>
        </div>
        )}
      </SidebarFooter>
      <BugReportDialog open={bugReportOpen} onOpenChange={setBugReportOpen} />

      {/* Logout Confirm Dialog */}
      <Dialog open={logoutDialogOpen} onOpenChange={setLogoutDialogOpen}>
        <DialogContent showCloseButton={false} className="w-[calc(100%-3rem)] max-w-sm">
          <DialogHeader>
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-red-500/10 mb-1">
              <LogOut className="h-5 w-5 text-red-500" />
            </div>
            <DialogTitle className="text-base">Keluar dari akun?</DialogTitle>
            <DialogDescription>
              Kamu akan keluar dari sesi belajar sekarang. Progresmu sudah tersimpan.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <button
              type="button"
              onClick={() => setLogoutDialogOpen(false)}
              data-bottom-accent="off"
              className="flex-1 sm:flex-none rounded-lg border border-border px-4 py-2 text-sm font-medium shadow-[0_3px_0_var(--border)] hover:bg-muted transition-colors"
            >
              Batal
            </button>
            <button
              onClick={handleLogout}
              className="flex-1 sm:flex-none rounded-lg bg-red-500 hover:bg-red-600 text-white px-4 py-2 text-sm font-semibold transition-colors"
            >
              Ya, Keluar
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Sidebar>
  )
}
