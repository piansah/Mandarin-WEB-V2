"use client"

import * as React from "react"
import Image from "next/image"
import { Pause, Play, SkipBack, SkipForward, SlidersHorizontal } from "lucide-react"
import { SPEED_OPTIONS } from "@/lib/story-reader-helpers"
import type { StoryMetadata } from "@/lib/stories"

export function StoryPlayerDock({
  story,
  index,
  total,
  progressPct,
  speedIdx,
  isPlaying,
  panelExpanded,
  onCycleSpeed,
  onStep,
  onTogglePlay,
  onTogglePanel,
}: {
  story: StoryMetadata
  index: number
  total: number
  progressPct: number
  speedIdx: number
  isPlaying: boolean
  panelExpanded: boolean
  onCycleSpeed: () => void
  onStep: (delta: number) => void
  onTogglePlay: () => void
  onTogglePanel: () => void
}) {
  return (
    <footer className="pointer-events-none fixed inset-x-0 bottom-3 z-30 px-3 sm:bottom-5 sm:px-6 lg:left-[var(--sidebar-width,0px)]">
      <div className="pointer-events-auto mx-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-[var(--reader-border)] bg-[var(--reader-dock)] shadow-[0_12px_36px_-10px_rgba(0,0,0,0.22)] backdrop-blur-xl transition-colors duration-700 dark:shadow-[0_16px_44px_-10px_rgba(0,0,0,0.55)]">
        <div className="h-[3px] w-full bg-[var(--reader-subtle-hover)]">
          <div className="h-full bg-primary transition-[width] duration-300 ease-out" style={{ width: `${progressPct}%` }} />
        </div>

        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {story.cover_url && (
              <Image
                src={story.cover_url}
                alt={story.title_id}
                width={28}
                height={36}
                unoptimized
                className="hidden h-9 w-7 rounded-[3px] object-cover ring-1 ring-black/10 sm:block dark:ring-white/10"
              />
            )}
            <span className="hidden truncate text-xs font-medium tabular-nums text-foreground/90 sm:inline">
              Kalimat {index + 1} / {total}
            </span>
            <button
              type="button"
              data-bottom-accent="off"
              onClick={onCycleSpeed}
              className="cursor-pointer rounded-lg bg-[var(--reader-subtle)] px-2 py-1 text-[11px] font-semibold tabular-nums text-muted-foreground transition-colors hover:bg-[var(--reader-subtle-hover)] hover:text-foreground"
              title="Ubah kecepatan suara"
            >
              {SPEED_OPTIONS[speedIdx]}x
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-bottom-accent="off"
              disabled={index === 0}
              onClick={() => onStep(-1)}
              aria-label="Kalimat sebelumnya"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--reader-subtle-hover)] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
            >
              <SkipBack className="h-4 w-4 fill-current" />
            </button>
            <button
              type="button"
              data-bottom-accent="off"
              onClick={onTogglePlay}
              aria-label={isPlaying ? "Hentikan audio" : "Putar audio kalimat"}
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm transition-transform hover:scale-105 active:scale-95"
            >
              {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
            </button>
            <button
              type="button"
              data-bottom-accent="off"
              disabled={index >= total - 1}
              onClick={() => onStep(1)}
              aria-label="Kalimat berikutnya"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-[var(--reader-subtle-hover)] hover:text-foreground disabled:cursor-not-allowed disabled:opacity-35"
            >
              <SkipForward className="h-4 w-4 fill-current" />
            </button>
          </div>

          <div className="flex items-center justify-end">
            <button
              type="button"
              data-bottom-accent="off"
              onClick={onTogglePanel}
              aria-expanded={panelExpanded}
              aria-label="Panel baca"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[var(--reader-subtle)] px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-colors hover:bg-[var(--reader-subtle-hover)] hover:text-foreground"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>Panel</span>
            </button>
          </div>
        </div>
      </div>
    </footer>
  )
}
