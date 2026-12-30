"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   session-snapshot-card.tsx -- Embedded exercise result or story card for Forum threads & composer */

import * as React from "react"
import Link from "next/link"
import { ArrowRight, Award, BookOpen, CheckCircle2, X, Zap } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog"
import type { ForumSessionSnapshot } from "@/lib/forum"
import type { ResultSfxTone } from "@/lib/answer-sfx"

const TONE_DOT: Record<ResultSfxTone, string> = {
  positive: "bg-emerald-500",
  neutral: "bg-blue-500",
  warn: "bg-amber-500",
  negative: "bg-red-500",
}

const TONE_TEXT: Record<ResultSfxTone, string> = {
  positive: "text-emerald-600 dark:text-emerald-400",
  neutral: "text-blue-600 dark:text-blue-400",
  warn: "text-amber-600 dark:text-amber-400",
  negative: "text-red-600 dark:text-red-400",
}

function accuracyColorClass(accuracy: number): string {
  if (accuracy >= 80) return "text-emerald-600 dark:text-emerald-400"
  if (accuracy >= 50) return "text-amber-600 dark:text-amber-400"
  return "text-red-600 dark:text-red-400"
}

export function SessionSnapshotCard({
  snapshot,
  authorName,
  compact = false,
  onRemove,
}: {
  snapshot: ForumSessionSnapshot
  authorName?: string | null
  compact?: boolean
  onRemove?: () => void
}) {
  const [badgePreviewOpen, setBadgePreviewOpen] = React.useState(false)
  const stats = snapshot.stats ?? []
  const achievementKind: "title" | "badge" | null =
    snapshot.achievement_kind === "title" || snapshot.achievement_kind === "badge"
      ? snapshot.achievement_kind
      : snapshot.session_type === "Gelar Baru"
        ? "title"
        : snapshot.session_type === "Badge Baru"
          ? "badge"
          : null
  const isStory =
    !achievementKind &&
    Boolean(
      snapshot.story_slug ||
      snapshot.cover_url ||
      snapshot.session_type === "Membaca Cerita",
    )

  if (achievementKind === "title") {
    return (
      <div
        className={`relative rounded-xl border border-amber-200/90 bg-amber-50 dark:border-amber-400/30 dark:bg-amber-500/15 ${compact ? "p-3" : "p-3.5 sm:p-4"
          }`}
      >
        {onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Hapus lampiran pencapaian"
            onClick={onRemove}
            className="absolute top-2 right-2 h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}

        <div className={`flex flex-col gap-2 ${onRemove ? "pr-8" : ""}`}>
          <span className="text-[11px] font-medium text-muted-foreground">
            {authorName ? (
              <>
                <span className="font-medium text-foreground">{authorName}</span>{" "}
                mendapatkan gelar baru!
              </>
            ) : (
              "Kamu mendapatkan gelar baru!"
            )}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="h-auto w-fit gap-1 border border-amber-600/25 bg-amber-500/15 px-2.5 py-1 text-xs font-semibold text-amber-800 sm:text-sm dark:border-amber-300/25 dark:bg-amber-500/20 dark:text-amber-300"
            >
              <Award className="h-3 w-3 shrink-0" aria-hidden="true" />
              {snapshot.title}
            </Badge>
            {snapshot.subtitle && (
              <span className="text-xs tabular-nums text-muted-foreground">
                {snapshot.subtitle}
              </span>
            )}
          </div>
        </div>
      </div>
    )
  }

  if (achievementKind === "badge") {
    const canPreview = Boolean(snapshot.cover_url)
    const badgeBody = (
      <>
        {snapshot.cover_url ? (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={snapshot.cover_url}
            alt={snapshot.title}
            className="h-16 w-16 shrink-0 object-contain drop-shadow-sm transition-transform duration-200 group-hover:scale-105 sm:h-[72px] sm:w-[72px]"
          />
        ) : (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Award className="h-7 w-7" aria-hidden="true" />
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[11px] font-medium text-muted-foreground">
            {authorName ? (
              <>
                <span className="font-medium text-foreground">{authorName}</span>{" "}
                mendapatkan badge baru!
              </>
            ) : (
              "Kamu mendapatkan badge baru!"
            )}
          </span>
          <p className="truncate text-sm font-semibold leading-snug text-foreground sm:text-base">
            {snapshot.title}
          </p>
          {snapshot.subtitle && (
            <p className="text-xs text-muted-foreground">{snapshot.subtitle}</p>
          )}
        </div>
      </>
    )

    return (
      <>
        <div
          className={`relative rounded-xl border border-emerald-200/90 bg-emerald-50 dark:border-emerald-400/30 dark:bg-emerald-500/15 ${compact ? "p-3" : "p-3.5 sm:p-4"
            }`}
        >
          {onRemove && (
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Hapus lampiran pencapaian"
              onClick={onRemove}
              className="absolute top-2 right-2 z-10 h-7 w-7 text-muted-foreground hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          )}

          {canPreview ? (
            <button
              type="button"
              data-bottom-accent="off"
              aria-label={`Lihat lencana ${snapshot.title}`}
              onClick={(e) => {
                e.stopPropagation()
                setBadgePreviewOpen(true)
              }}
              className={`group flex w-full cursor-pointer items-center gap-3.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${onRemove ? "pr-8" : ""
                }`}
            >
              {badgeBody}
            </button>
          ) : (
            <div className={`flex items-center gap-3.5 ${onRemove ? "pr-8" : ""}`}>
              {badgeBody}
            </div>
          )}
        </div>

        {canPreview && snapshot.cover_url && (
          <Dialog open={badgePreviewOpen} onOpenChange={setBadgePreviewOpen}>
            <DialogContent
              showCloseButton={false}
              overlayClassName="bg-black/60 backdrop-blur-md supports-backdrop-filter:backdrop-blur-md"
              className="max-w-xs border-0 bg-transparent p-6 text-center text-white shadow-none ring-0 sm:max-w-sm"
            >
              <div className="flex flex-col items-center gap-4">
                <div className="relative h-52 w-52 sm:h-56 sm:w-56">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={snapshot.cover_url}
                    alt={snapshot.title}
                    className="h-full w-full object-contain drop-shadow-md"
                  />
                  <span
                    aria-hidden="true"
                    className="badge-coin-shine"
                    style={{
                      maskImage: `url("${snapshot.cover_url}")`,
                      WebkitMaskImage: `url("${snapshot.cover_url}")`,
                    }}
                  />
                </div>

                <div className="flex flex-col items-center gap-1.5">
                  <span className="text-xs font-medium text-emerald-300">
                    {authorName ? `Lencana milik ${authorName}` : "Lencana pencapaian"}
                  </span>
                  <DialogTitle className="text-2xl font-semibold tracking-tight text-white drop-shadow-sm">
                    {snapshot.title}
                  </DialogTitle>
                  {snapshot.subtitle && (
                    <DialogDescription className="max-w-xs text-sm leading-relaxed text-white/80">
                      {snapshot.subtitle}
                    </DialogDescription>
                  )}
                </div>

                <Button
                  type="button"
                  variant="ghost"
                  data-bottom-accent="off"
                  onClick={() => setBadgePreviewOpen(false)}
                  className="mt-1 w-full max-w-xs border border-white/25 bg-white/12 text-white backdrop-blur-sm hover:bg-white/20 hover:text-white"
                >
                  Tutup
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        )}
      </>
    )
  }

  if (isStory) {
    const bookAccent = snapshot.accent_color ?? "#5b3b1e"
    return (
      <div
        className={`relative rounded-xl border ${compact ? "p-3" : "p-3.5 sm:p-4"
          }`}
        style={{
          backgroundColor: `color-mix(in srgb, ${bookAccent} 16%, var(--card) 84%)`,
          borderColor: `color-mix(in srgb, ${bookAccent} 34%, var(--border) 66%)`,
        }}
      >
        {onRemove && (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Hapus lampiran cerita"
            onClick={onRemove}
            className="absolute top-2 right-2 h-7 w-7 text-muted-foreground hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        )}

        <div
          className={`flex flex-col gap-3 sm:flex-row sm:items-center ${onRemove ? "pr-8" : ""
            }`}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {/* Book cover thumbnail */}
            <div className="flex h-[84px] w-[62px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted ring-1 ring-black/10 sm:h-[92px] sm:w-[68px] dark:ring-white/10">
              {snapshot.cover_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={snapshot.cover_url}
                  alt={snapshot.title}
                  className="h-full w-full object-cover"
                />
              ) : (
                <BookOpen className="h-6 w-6 text-muted-foreground/70" aria-hidden="true" />
              )}
            </div>

            {/* Book metadata */}
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex flex-wrap items-center gap-1.5 pb-0.5">
                <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                  Selesai dibaca
                </span>
                {snapshot.hsk_level != null && (
                  <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                    HSK {snapshot.hsk_level}
                  </span>
                )}
                {snapshot.xp_earned != null && snapshot.xp_earned > 0 && (
                  <span className="inline-flex items-center gap-0.5 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-primary">
                    <Zap className="h-2.5 w-2.5" aria-hidden="true" />+{snapshot.xp_earned} XP
                  </span>
                )}
              </div>

              <p className="truncate text-sm font-semibold leading-snug text-foreground sm:text-base">
                {snapshot.title}
              </p>

              {snapshot.title_zh && (
                <p
                  lang="zh-Hans"
                  className="truncate font-hanzi text-xs text-muted-foreground"
                >
                  {snapshot.title_zh}
                </p>
              )}

              {snapshot.subtitle && (
                <p className="truncate text-xs text-muted-foreground">{snapshot.subtitle}</p>
              )}
            </div>
          </div>

          {snapshot.story_slug && !onRemove && (
            <Link
              href={`/dashboard/cerita?story=${encodeURIComponent(snapshot.story_slug)}`}
              onClick={(e) => e.stopPropagation()}
              className="inline-flex shrink-0 items-center gap-1 self-end rounded-lg border border-border/60 bg-card/85 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:border-primary/50 hover:text-primary sm:self-center"
            >
              Baca cerita
              <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>
    )
  }

  return (
    <div
      className={`relative rounded-xl border border-sky-200/90 bg-sky-50 dark:border-sky-400/30 dark:bg-sky-500/15 ${compact ? "p-3.5" : "p-4"
        }`}
    >
      {onRemove && (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Hapus lampiran hasil latihan"
          onClick={onRemove}
          className="absolute top-2 right-2 h-7 w-7 text-muted-foreground hover:text-foreground"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}

      <div className={`flex items-center justify-between gap-3 ${onRemove ? "pr-8" : ""}`}>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              {snapshot.session_type}
            </span>
            {snapshot.hsk_level != null && (
              <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                HSK {snapshot.hsk_level}
              </span>
            )}
            {snapshot.xp_earned != null && snapshot.xp_earned > 0 && (
              <span className="inline-flex items-center gap-0.5 rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-primary">
                <Zap className="h-2.5 w-2.5" aria-hidden="true" />+{snapshot.xp_earned} XP
              </span>
            )}
          </div>
          <p
            className={`mt-0.5 truncate font-semibold text-foreground ${compact ? "text-sm" : "text-base"
              }`}
          >
            {snapshot.title}
          </p>
          {snapshot.subtitle && (
            <p className="truncate text-xs text-muted-foreground">{snapshot.subtitle}</p>
          )}
        </div>

        <div className="shrink-0 text-right">
          <span
            className={`block font-semibold leading-none tabular-nums ${compact ? "text-xl" : "text-2xl"
              } ${accuracyColorClass(snapshot.accuracy)}`}
          >
            {snapshot.accuracy}%
          </span>
          <span className="mt-1 block text-[10px] text-muted-foreground">Akurasi</span>
        </div>
      </div>

      {stats.length > 0 && (
        <div
          className={`grid gap-2 border-t border-sky-200/70 dark:border-sky-400/20 ${compact ? "mt-2.5 pt-2.5" : "mt-3 pt-3"
            } ${stats.length <= 2
              ? "grid-cols-2"
              : stats.length === 3
                ? "grid-cols-3"
                : "grid-cols-4"
            }`}
        >
          {stats.map((item) => (
            <div key={item.label} className="flex flex-col items-center gap-0.5 text-center">
              <span
                className={`text-sm font-semibold leading-none tabular-nums ${TONE_TEXT[item.tone]}`}
              >
                {item.value}
              </span>
              <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${TONE_DOT[item.tone]}`}
                />
                {item.label}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
