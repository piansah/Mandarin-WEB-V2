"use client"

/* (c) 2026 Piansah - Mandarin Journey learning. All rights reserved. */
/*
   announcement-panel.tsx -- Latest announcement feed card & full changelog stream panel */

import * as React from "react"
import Link from "next/link"
import Image from "next/image"
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Megaphone } from "lucide-react"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { ANNOUNCEMENT_TAG_META, type AnnouncementItem } from "@/lib/announcements"

function isFeedbackCta(item: AnnouncementItem): boolean {
  return Boolean(item.cta?.href.includes("tab=saran"))
}

export function AnnouncementFeedCard({
  item,
  olderItems = [],
  defaultShowOlder = false,
  selected = false,
  mobileExpanded = false,
  onSelect,
  onOpenFeedback,
}: {
  item: AnnouncementItem
  olderItems?: ReadonlyArray<AnnouncementItem>
  defaultShowOlder?: boolean
  selected?: boolean
  mobileExpanded?: boolean
  onSelect: () => void
  onOpenFeedback?: () => void
}) {
  const tagMeta = ANNOUNCEMENT_TAG_META[item.tag]
  const [showOlder, setShowOlder] = React.useState(defaultShowOlder)

  React.useEffect(() => {
    if (defaultShowOlder) setShowOlder(true)
  }, [defaultShowOlder])

  return (
    <Card
      role="button"
      tabIndex={0}
      data-bottom-accent="off"
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault()
          onSelect()
        }
      }}
      className={`cursor-pointer bg-card shadow-none transition-colors ${
        selected
          ? "border-border/60 lg:border-primary/60 lg:bg-primary/[0.03]"
          : "border-border/60 hover:border-primary/40"
      }`}
    >
      <CardContent className="flex flex-col gap-3 p-4 sm:p-5">
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Megaphone className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="flex min-w-0 flex-col">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-sm font-medium text-foreground">
                  Tim Journey
                </span>
                <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                  Resmi
                </span>
              </div>
              <span className="truncate text-xs text-muted-foreground">
                {item.dateLabel} · Update Terbaru
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {item.version && (
              <span className="rounded-md border border-border/60 bg-muted/50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                {item.version}
              </span>
            )}
            <span
              className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${tagMeta.className}`}
            >
              {tagMeta.label}
            </span>
          </div>
        </div>

        {/* Title & summary */}
        <div className="flex flex-col gap-1">
          <h2 className="text-base font-semibold leading-snug text-foreground">
            {item.title}
          </h2>
          <p
            className={`text-sm leading-relaxed text-muted-foreground ${
              mobileExpanded ? "" : "line-clamp-2"
            }`}
          >
            {item.summary}
          </p>
        </div>

        {/* Inline expanded content on mobile */}
        {mobileExpanded && (
          <div className="flex flex-col gap-3 lg:hidden">
            {item.image && (
              <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-border/50 bg-muted/30">
                <Image
                  src={item.image}
                  alt={item.title}
                  fill
                  sizes="(max-width: 1023px) 92vw, 40vw"
                  className="object-cover"
                />
              </div>
            )}

            {item.highlights.length > 0 && (
              <div className="rounded-xl border border-border/50 bg-muted/20 p-3.5">
                <p className="mb-2 text-xs font-semibold text-foreground">Apa yang baru</p>
                <ul className="flex flex-col gap-2">
                  {item.highlights.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90"
                    >
                      <CheckCircle2
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {item.cta && (
                <Link
                  href={item.cta.href}
                  onClick={(e) => e.stopPropagation()}
                  className={buttonVariants({ size: "sm", className: "gap-1.5 text-xs" })}
                >
                  {item.cta.label}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              )}
              {onOpenFeedback && !isFeedbackCta(item) && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={(e) => {
                    e.stopPropagation()
                    onOpenFeedback()
                  }}
                  className="text-xs"
                >
                  Beri masukan
                </Button>
              )}
            </div>

            {olderItems.length > 0 && (
              <div className="flex flex-col gap-3 border-t border-border/50 pt-3">
                <button
                  type="button"
                  data-bottom-accent="off"
                  onClick={(e) => {
                    e.stopPropagation()
                    setShowOlder((prev) => !prev)
                  }}
                  className="inline-flex w-fit items-center gap-1 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
                >
                  {showOlder ? (
                    <>
                      Sembunyikan riwayat <ChevronUp className="h-3.5 w-3.5" />
                    </>
                  ) : (
                    <>
                      Lihat riwayat sebelumnya ({olderItems.length}){" "}
                      <ChevronDown className="h-3.5 w-3.5" />
                    </>
                  )}
                </button>

                {showOlder && (
                  <div className="flex flex-col divide-y divide-border/50">
                    {olderItems.map((older) => (
                      <div key={older.id} className="flex flex-col gap-2 py-3 first:pt-1 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>{older.dateLabel}</span>
                          {older.version && (
                            <span className="rounded-md border border-border/60 bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium tabular-nums">
                              {older.version}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold leading-snug text-foreground">
                          {older.title}
                        </p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          {older.summary}
                        </p>
                        {older.highlights.length > 0 && (
                          <ul className="flex flex-col gap-1.5">
                            {older.highlights.map((point) => (
                              <li
                                key={point}
                                className="flex items-start gap-2 text-xs leading-relaxed text-foreground/90"
                              >
                                <CheckCircle2
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary"
                                  aria-hidden="true"
                                />
                                <span>{point}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {older.cta && (
                          <Link
                            href={older.cta.href}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex w-fit items-center gap-1 pt-0.5 text-xs font-medium text-primary hover:underline"
                          >
                            {older.cta.label}
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 border-t border-border/50 pt-3 text-xs">
          <span className="tabular-nums text-muted-foreground">
            {item.highlights.length} pembaruan
            {olderItems.length > 0 && (
              <span className="hidden lg:inline"> · {olderItems.length + 1} rilis</span>
            )}
          </span>
          <span className="inline-flex items-center gap-1 font-medium text-primary">
            <span className="hidden lg:inline">Lihat semua rilis</span>
            <span className="inline-flex items-center gap-1 lg:hidden">
              {mobileExpanded ? (
                <>
                  Tutup <ChevronUp className="h-3.5 w-3.5" />
                </>
              ) : (
                <>
                  Baca selengkapnya <ChevronDown className="h-3.5 w-3.5" />
                </>
              )}
            </span>
          </span>
        </div>
      </CardContent>
    </Card>
  )
}

export function AnnouncementDetailPanel({
  items,
  activeId,
  onOpenFeedback,
}: {
  items: ReadonlyArray<AnnouncementItem>
  activeId?: string | null
  onOpenFeedback?: () => void
}) {
  const itemRefs = React.useRef<Map<string, HTMLElement>>(new Map())

  React.useEffect(() => {
    if (!activeId || items[0]?.id === activeId) return
    const el = itemRefs.current.get(activeId)
    if (el) {
      el.scrollIntoView({ block: "start", behavior: "smooth" })
    }
  }, [activeId, items])

  return (
    <div className="overflow-hidden rounded-2xl border border-border/60 bg-card">
      {/* Header strip matching ThreadDetailPanel */}
      <div className="flex items-center justify-between gap-2 border-b border-border/60 px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
        <span className="font-medium">Update Terbaru dari Journey</span>
        <span className="tabular-nums font-medium">{items.length} rilis</span>
      </div>

      {/* Scrollable stream of all announcements (newest -> oldest) */}
      <div className="divide-y divide-border/60 lg:max-h-[calc(100vh-9.5rem)] lg:overflow-y-auto">
        {items.map((item) => {
          const tagMeta = ANNOUNCEMENT_TAG_META[item.tag]
          const isHighlighted = Boolean(activeId && activeId === item.id && items[0]?.id !== item.id)

          return (
            <article
              key={item.id}
              ref={(node) => {
                if (node) itemRefs.current.set(item.id, node)
                else itemRefs.current.delete(item.id)
              }}
              className={`flex flex-col gap-4 p-5 ${isHighlighted ? "bg-primary/[0.03]" : ""}`}
            >
              {/* Meta row */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Megaphone className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-medium text-foreground">Tim Journey</span>
                      <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                        Resmi
                      </span>
                    </div>
                    <span className="text-xs text-muted-foreground">{item.dateLabel}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {item.version && (
                    <span className="rounded-md border border-border/60 bg-muted/50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                      {item.version}
                    </span>
                  )}
                  <span
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${tagMeta.className}`}
                  >
                    {tagMeta.label}
                  </span>
                </div>
              </div>

              {item.image && (
                <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl border border-border/50 bg-muted/30">
                  <Image
                    src={item.image}
                    alt={item.title}
                    fill
                    sizes="(min-width: 1024px) 38vw, 100vw"
                    className="object-cover"
                  />
                </div>
              )}

              {/* Title & summary */}
              <div className="flex flex-col gap-2">
                <h2 className="text-lg font-semibold leading-snug tracking-tight text-foreground">
                  {item.title}
                </h2>
                <p className="text-sm leading-relaxed text-muted-foreground">{item.summary}</p>
              </div>

              {/* Highlights checklist */}
              {item.highlights.length > 0 && (
                <div className="flex flex-col gap-2.5 rounded-xl border border-border/50 bg-muted/20 p-4">
                  <p className="text-xs font-semibold text-foreground">Apa yang baru</p>
                  <ul className="flex flex-col gap-2">
                    {item.highlights.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-2.5 text-sm leading-relaxed text-foreground/90"
                      >
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span>{point}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center gap-2.5 pt-0.5">
                {item.cta && (
                  <Link
                    href={item.cta.href}
                    className={buttonVariants({ size: "sm", className: "gap-1.5 text-xs" })}
                  >
                    {item.cta.label}
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                )}
                {onOpenFeedback && !isFeedbackCta(item) && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onOpenFeedback}
                    className="text-xs"
                  >
                    Beri masukan
                  </Button>
                )}
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
