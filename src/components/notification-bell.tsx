"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   notification-bell.tsx -- 2-tab header notification dropdown (Pencapaian & Update + Forum) */

import * as React from "react"
import { useRouter } from "next/navigation"
import {
  Award,
  Bell,
  CheckCheck,
  CheckCircle2,
  Heart,
  Loader2,
  Megaphone,
  MessageSquare,
  Sparkles,
  Trophy,
  X,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useIsMobile } from "@/hooks/use-mobile"
import {
  fetchNotificationsFeed,
  formatNotificationTime,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  NOTIFICATIONS_CHANGED_EVENT,
  type NotificationItem,
  type NotificationsFeed,
  type NotificationTab,
  type NotificationType,
} from "@/lib/notifications"
import { cn } from "@/lib/utils"

const REFRESH_THROTTLE_MS = 30_000

const EMPTY_FEED: NotificationsFeed = {
  updates: [],
  forum: [],
  unreadUpdates: 0,
  unreadForum: 0,
  totalUnread: 0,
}

const ICON_META: Record<
  NotificationType,
  { icon: React.ComponentType<{ className?: string }>; className: string }
> = {
  badge: {
    icon: Trophy,
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  title: {
    icon: Award,
    className: "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  },
  announcement: {
    icon: Megaphone,
    className: "bg-primary/12 text-primary",
  },
  forum_reply: {
    icon: MessageSquare,
    className: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  forum_mention: {
    icon: MessageSquare,
    className: "bg-sky-500/12 text-sky-700 dark:text-sky-300",
  },
  forum_like: {
    icon: Heart,
    className: "bg-rose-500/12 text-rose-600 dark:text-rose-300",
  },
  forum_solved: {
    icon: CheckCircle2,
    className: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  },
  forum_feedback_status: {
    icon: Sparkles,
    className: "bg-primary/12 text-primary",
  },
}

function applyOptimisticRead(
  feed: NotificationsFeed,
  targetId: string,
): NotificationsFeed {
  const updates = feed.updates.map((item) =>
    item.id === targetId ? { ...item, isRead: true } : item,
  )
  const forum = feed.forum.map((item) =>
    item.id === targetId ? { ...item, isRead: true } : item,
  )
  const unreadUpdates = updates.reduce((sum, item) => sum + (item.isRead ? 0 : 1), 0)
  const unreadForum = forum.reduce((sum, item) => sum + (item.isRead ? 0 : 1), 0)
  return {
    updates,
    forum,
    unreadUpdates,
    unreadForum,
    totalUnread: unreadUpdates + unreadForum,
  }
}

function applyOptimisticReadTab(
  feed: NotificationsFeed,
  tab: NotificationTab,
): NotificationsFeed {
  const updates =
    tab === "updates" ? feed.updates.map((i) => ({ ...i, isRead: true })) : feed.updates
  const forum =
    tab === "forum" ? feed.forum.map((i) => ({ ...i, isRead: true })) : feed.forum
  const unreadUpdates = updates.reduce((sum, item) => sum + (item.isRead ? 0 : 1), 0)
  const unreadForum = forum.reduce((sum, item) => sum + (item.isRead ? 0 : 1), 0)
  return {
    updates,
    forum,
    unreadUpdates,
    unreadForum,
    totalUnread: unreadUpdates + unreadForum,
  }
}

export function NotificationBell({ isGuest = false }: { isGuest?: boolean }) {
  const router = useRouter()
  const isMobile = useIsMobile()
  const [open, setOpen] = React.useState(false)
  const [activeTab, setActiveTab] = React.useState<NotificationTab>("updates")
  const [feed, setFeed] = React.useState<NotificationsFeed>(EMPTY_FEED)
  const [loading, setLoading] = React.useState(false)
  const [markingAll, setMarkingAll] = React.useState(false)
  const lastFetchedRef = React.useRef(0)

  const loadFeed = React.useCallback(
    async (opts?: { force?: boolean; showSpinner?: boolean }) => {
      if (isGuest) return
      const now = Date.now()
      if (!opts?.force && now - lastFetchedRef.current < REFRESH_THROTTLE_MS) {
        return
      }
      lastFetchedRef.current = now
      if (opts?.showSpinner) setLoading(true)
      try {
        const next = await fetchNotificationsFeed()
        setFeed(next)
      } finally {
        if (opts?.showSpinner) setLoading(false)
      }
    },
    [isGuest],
  )

  React.useEffect(() => {
    if (isGuest) return
    void loadFeed({ force: true })

    const handleChanged = () => {
      void loadFeed({ force: true })
    }
    const handleFocus = () => {
      void loadFeed({ force: false })
    }
    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        void loadFeed({ force: false })
      }
    }

    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleChanged)
    window.addEventListener("focus", handleFocus)
    document.addEventListener("visibilitychange", handleVisibility)
    return () => {
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleChanged)
      window.removeEventListener("focus", handleFocus)
      document.removeEventListener("visibilitychange", handleVisibility)
    }
  }, [isGuest, loadFeed])

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen && !isGuest) {
      if (feed.unreadForum > 0 && feed.unreadUpdates === 0) {
        setActiveTab("forum")
      }
      void loadFeed({ force: true, showSpinner: feed.updates.length === 0 && feed.forum.length === 0 })
    }
  }

  const handleItemClick = (item: NotificationItem) => {
    if (!item.isRead) {
      setFeed((prev) => applyOptimisticRead(prev, item.id))
      void markNotificationAsRead(item)
    }
    setOpen(false)
    router.push(item.href)
  }

  const handleMarkTabRead = async () => {
    if (markingAll) return
    setMarkingAll(true)
    setFeed((prev) => applyOptimisticReadTab(prev, activeTab))
    try {
      await markAllNotificationsAsRead(activeTab)
    } finally {
      setMarkingAll(false)
    }
  }

  const items = activeTab === "updates" ? feed.updates : feed.forum
  const activeUnread = activeTab === "updates" ? feed.unreadUpdates : feed.unreadForum
  const unreadLabel = feed.totalUnread > 9 ? "9+" : String(feed.totalUnread)
  const triggerAriaLabel =
    feed.totalUnread > 0
      ? `Notifikasi (${feed.totalUnread} belum dibaca)`
      : "Notifikasi"

  const bellIconAndBadge = (
    <>
      <Bell className="h-4 w-4" />
      {!isGuest && feed.totalUnread > 0 && (
        <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground tabular-nums ring-2 ring-background">
          {unreadLabel}
        </span>
      )}
    </>
  )

  const markReadButton = !isGuest && activeUnread > 0 && (
    <button
      type="button"
      data-bottom-accent="off"
      disabled={markingAll}
      onClick={() => void handleMarkTabRead()}
      className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-primary transition-colors hover:bg-primary/10 disabled:opacity-60"
    >
      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
      Tandai dibaca
    </button>
  )

  const renderBody = (fullScreen: boolean) => {
    if (isGuest) {
      return (
        <div
          className={cn(
            "border-t border-border/60 px-4 text-center text-xs text-muted-foreground",
            fullScreen ? "flex flex-1 items-center justify-center py-12" : "py-8",
          )}
        >
          Masuk untuk melihat notifikasi belajarmu.
        </div>
      )
    }

    return (
      <>
        <div className="flex shrink-0 border-b border-border/60 px-2">
          <button
            type="button"
            data-bottom-accent="off"
            onClick={() => setActiveTab("updates")}
            className={cn(
              "relative inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-medium whitespace-nowrap transition-colors",
              activeTab === "updates"
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Pencapaian &amp; Update
            {feed.unreadUpdates > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary/12 px-1 text-[10px] font-semibold leading-none text-primary tabular-nums">
                {feed.unreadUpdates > 9 ? "9+" : feed.unreadUpdates}
              </span>
            )}
            {activeTab === "updates" && (
              <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary" />
            )}
          </button>

          <button
            type="button"
            data-bottom-accent="off"
            onClick={() => setActiveTab("forum")}
            className={cn(
              "relative inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 px-2 py-2.5 text-xs font-medium whitespace-nowrap transition-colors",
              activeTab === "forum"
                ? "text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            Forum
            {feed.unreadForum > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary/12 px-1 text-[10px] font-semibold leading-none text-primary tabular-nums">
                {feed.unreadForum > 9 ? "9+" : feed.unreadForum}
              </span>
            )}
            {activeTab === "forum" && (
              <span className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-primary" />
            )}
          </button>
        </div>

        {loading ? (
          <div
            className={cn(
              "flex items-center justify-center gap-2 px-4 text-xs text-muted-foreground",
              fullScreen ? "flex-1 py-12" : "py-10",
            )}
          >
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            Memuat notifikasi...
          </div>
        ) : items.length === 0 ? (
          <div
            className={cn(
              "px-4 text-center text-xs text-muted-foreground",
              fullScreen ? "flex flex-1 items-center justify-center py-12" : "py-10",
            )}
          >
            {activeTab === "forum"
              ? "Belum ada aktivitas forum untuk postinganmu."
              : "Belum ada pencapaian atau update baru."}
          </div>
        ) : (
          <div
            className={cn(
              "divide-y divide-border/50 overflow-y-auto",
              fullScreen
                ? "min-h-0 flex-1 pb-[env(safe-area-inset-bottom)]"
                : "max-h-[22rem]",
            )}
          >
            {items.map((item) => {
              const meta = ICON_META[item.type]
              const Icon = meta.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  data-bottom-accent="off"
                  onClick={() => handleItemClick(item)}
                  className={cn(
                    "flex w-full cursor-pointer items-start gap-3 text-left transition-colors hover:bg-muted/60",
                    fullScreen ? "px-4 py-3.5" : "px-3.5 py-3",
                    !item.isRead && "bg-primary/[0.04]",
                  )}
                >
                  <div
                    className={cn(
                      "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                      meta.className,
                    )}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-start justify-between gap-2">
                      <p
                        className={cn(
                          "line-clamp-2 text-xs leading-snug text-foreground",
                          !item.isRead ? "font-semibold" : "font-medium",
                        )}
                      >
                        {item.title}
                      </p>
                      {!item.isRead && (
                        <span
                          className="mt-1 h-2 w-2 shrink-0 rounded-full bg-primary"
                          aria-hidden="true"
                        />
                      )}
                    </div>
                    {item.body && (
                      <p className="line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">
                        {item.body}
                      </p>
                    )}
                    <p className="pt-0.5 text-[10px] text-muted-foreground tabular-nums">
                      {formatNotificationTime(item.createdAt)}
                    </p>
                  </div>
                </button>
              )
            })}
          </div>
        )}
      </>
    )
  }

  if (isMobile) {
    return (
      <>
        <button
          type="button"
          data-bottom-accent="off"
          aria-label={triggerAriaLabel}
          title="Notifikasi"
          onClick={() => handleOpenChange(true)}
          className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          {bellIconAndBadge}
        </button>

        <Dialog open={open} onOpenChange={handleOpenChange}>
          <DialogContent
            showCloseButton={false}
            overlayClassName="bg-transparent backdrop-blur-none duration-0 animate-none data-open:animate-none data-closed:animate-none"
            className="fixed inset-0 top-0 left-0 flex h-dvh w-screen max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none bg-background p-0 ring-0 duration-0 transition-none animate-none sm:max-w-none data-open:animate-none data-closed:animate-none"
            style={{ animation: "none", transition: "none" }}
          >
            <div className="flex shrink-0 items-center justify-between gap-2 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5">
              <DialogTitle className="text-base font-semibold text-foreground">
                Notifikasi
              </DialogTitle>
              <div className="flex items-center gap-1.5">
                {markReadButton}
                <button
                  type="button"
                  data-bottom-accent="off"
                  aria-label="Tutup notifikasi"
                  onClick={() => setOpen(false)}
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            </div>
            {renderBody(true)}
          </DialogContent>
        </Dialog>
      </>
    )
  }

  return (
    <DropdownMenu open={open} onOpenChange={handleOpenChange}>
      <DropdownMenuTrigger
        aria-label={triggerAriaLabel}
        title="Notifikasi"
        data-bottom-accent="off"
        className="relative inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
      >
        {bellIconAndBadge}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        className="w-96 max-w-sm p-0"
        style={{ width: "24rem", maxWidth: "24rem" }}
      >
        <div className="flex items-center justify-between gap-2 px-3.5 pt-3 pb-2">
          <span className="text-sm font-semibold text-foreground">Notifikasi</span>
          {markReadButton}
        </div>
        {renderBody(false)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
