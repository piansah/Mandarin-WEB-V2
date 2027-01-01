"use client"

import * as React from "react"
import { BookOpen, CheckCircle2, Share2, Zap } from "lucide-react"
import { Button } from "@/components/ui/button"
import type { StoryMetadata } from "@/lib/stories"

export function StoryCompletionOverlay({
  story,
  sentenceCount,
  finishResult,
  onShare,
  onReadAgain,
  onBackToList,
}: {
  story: StoryMetadata
  sentenceCount: number
  finishResult: {
    xpEarned: number
    alreadyCompleted: boolean
    isGuest: boolean
  }
  onShare: () => void
  onReadAgain: () => void
  onBackToList: () => void
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/75 p-4 backdrop-blur-sm">
      <div className="flex w-full max-w-sm flex-col items-center gap-5 rounded-2xl border border-border/60 bg-card p-6 text-center shadow-2xl">
        <div className="flex h-28 w-20 items-center justify-center overflow-hidden rounded-xl bg-muted ring-1 ring-black/10 dark:ring-white/10">
          {story.cover_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={story.cover_url} alt={story.title_id} className="h-full w-full object-cover" />
          ) : (
            <BookOpen className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
          )}
        </div>

        <div className="flex flex-col items-center gap-1">
          <span className="inline-flex items-center gap-1 rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary">
            <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
            Cerita selesai
          </span>
          <h2 className="mt-1 text-lg font-semibold leading-snug text-foreground">{story.title_id}</h2>
          {story.title_zh && (
            <p lang="zh-Hans" className="font-hanzi text-sm text-muted-foreground">{story.title_zh}</p>
          )}
          <p className="text-xs text-muted-foreground">
            HSK {story.hsk_level} · {sentenceCount} kalimat
          </p>
        </div>

        {finishResult.xpEarned > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-sm font-semibold tabular-nums text-emerald-600 dark:text-emerald-400">
            <Zap className="h-4 w-4" aria-hidden="true" />+{finishResult.xpEarned} XP
          </span>
        ) : finishResult.alreadyCompleted ? (
          <p className="text-xs text-muted-foreground">Sudah pernah ditamatkan · XP sudah diklaim</p>
        ) : finishResult.isGuest ? (
          <p className="text-xs text-muted-foreground">Masuk akun untuk menyimpan XP</p>
        ) : null}

        <div className="flex w-full flex-col gap-2.5">
          <Button type="button" onClick={onShare} className="w-full gap-1.5">
            <Share2 className="h-4 w-4" />
            Bagikan ke Forum
          </Button>
          <div className="grid grid-cols-2 gap-2">
            <Button type="button" variant="outline" onClick={onReadAgain}>
              Baca lagi
            </Button>
            <Button type="button" variant="outline" onClick={onBackToList}>
              Daftar cerita
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
