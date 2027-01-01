"use client"

import * as React from "react"
import Image from "next/image"
import { Eye, EyeOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { TonePinyin } from "@/components/tone-pinyin"
import type { DialogueLine, Speaker } from "@/lib/listening-session-helpers"

export function ListeningTranscriptCard({
  dialogue,
  speakers,
  transcriptVisible,
  showPinyin,
  showMeaning,
  onToggleVisible,
}: {
  dialogue: DialogueLine[]
  speakers: Map<string, Speaker & { speakerIndex: number }>
  transcriptVisible: boolean
  showPinyin: boolean
  showMeaning: boolean
  onToggleVisible: (visible: boolean) => void
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 p-4 sm:p-6">
        <div className="flex min-h-10 flex-nowrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-semibold">Percakapan</h2>
            <p className="text-xs text-muted-foreground">Buka setelah mencoba memahami audio</p>
          </div>
          {transcriptVisible && (
            <div className="flex shrink-0 items-center gap-1">
              <Button type="button" variant="ghost" size="icon" data-bottom-accent="off" className="rounded-full" aria-label="Sembunyikan percakapan" onClick={() => onToggleVisible(false)}>
                <EyeOff className="size-4" />
              </Button>
            </div>
          )}
        </div>

        <div className={`relative overflow-hidden rounded-xl ${transcriptVisible ? "min-h-0 sm:min-h-[280px]" : "h-36 sm:h-auto sm:min-h-[280px]"}`}>
          <div
            aria-label="Transkrip percakapan"
            aria-hidden={!transcriptVisible}
            className={`flex flex-col gap-3 rounded-xl bg-muted/35 p-3 transition-[filter,opacity] sm:min-h-[280px] sm:p-4 ${transcriptVisible ? "min-h-0" : "h-36 min-h-36 sm:h-auto"} ${transcriptVisible ? "" : "pointer-events-none select-none blur-md opacity-60"}`}
          >
            {dialogue.map((line, lineIndex) => {
              const speaker = speakers.get(line.speaker_id)
              const right = Boolean(speaker && speaker.speakerIndex % 2 === 1)
              return (
                <div key={`${line.speaker_id}-${lineIndex}`} className={`flex items-start gap-2 ${right ? "flex-row-reverse justify-start" : "justify-start"}`}>
                  {speaker?.avatar && (
                    <Image
                      src={speaker.avatar}
                      alt=""
                      aria-hidden="true"
                      width={48}
                      height={48}
                      className="size-9 shrink-0 rounded-full border border-primary object-cover ring-1 ring-background sm:size-12"
                    />
                  )}
                  <div className={`max-w-[calc(92%_-_3.5rem)] rounded-2xl border px-3 py-2.5 sm:max-w-[calc(82%_-_3.5rem)] ${right ? "rounded-tr-sm bg-primary/10" : "rounded-tl-sm bg-card"}`}>
                    <div className="mb-1 flex items-start justify-between gap-2">
                      <span className="inline-flex min-w-0 items-baseline gap-1 whitespace-nowrap">
                        <span className="text-xs font-normal text-primary">{speaker?.label ?? "Pembicara"}</span>
                        {speaker?.pinyin && <><span className="text-xs text-muted-foreground">–</span><TonePinyin text={speaker.pinyin} className="text-xs font-medium" /></>}
                      </span>
                    </div>
                    <p className="text-base leading-relaxed sm:text-xl">{line.hanzi}</p>
                    {showPinyin && line.pinyin && <p className="mt-1 text-xs font-medium sm:text-sm"><TonePinyin text={line.pinyin} /></p>}
                    {showMeaning && line.translation_id && <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{line.translation_id}</p>}
                  </div>
                </div>
              )
            })}
          </div>
          {!transcriptVisible && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl border bg-background/55 p-5 text-center backdrop-blur-sm">
              <EyeOff className="size-6 text-muted-foreground" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold">Percakapan disamarkan</p>
                <p className="mt-1 text-xs text-muted-foreground">Coba dengarkan dulu, lalu tampilkan teks jika dibutuhkan.</p>
              </div>
              <Button type="button" variant="ghost" size="icon" data-bottom-accent="off" className="rounded-full" aria-label="Tampilkan percakapan" title="Tampilkan percakapan" onClick={() => onToggleVisible(true)}>
                <Eye className="size-4" />
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
