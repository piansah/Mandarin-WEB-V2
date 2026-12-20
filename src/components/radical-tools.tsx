"use client"

import * as React from "react"
import { Volume2, PenLine, X } from "lucide-react"
import { speakMandarin } from "@/lib/tts"
import { Button } from "@/components/ui/button"

export function WordSpeaker({ text, compact = false }: { text: string; compact?: boolean }) {
  return <Button variant="outline" size="icon" data-bottom-accent="off" className={compact ? "size-8 min-h-0 min-w-0 rounded-full p-0" : "rounded-full"} aria-label={`Dengarkan ${text}`} onClick={() => void speakMandarin(text)}><Volume2 className={compact ? "size-4" : "size-4"}/></Button>
}

export function RadicalTools({ character }: { character: string }) {
  const target = React.useRef<HTMLDivElement>(null)
  const practice = React.useRef<HTMLDivElement>(null)
  const [open, setOpen] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  React.useEffect(() => {
    let cancelled = false
    const el = target.current
    if (!el) return
    el.replaceChildren()
    import("hanzi-writer").then(({ default: Writer }) => {
      if (cancelled || !target.current) return
      const writer = Writer.create(target.current, character, { width: 144, height: 144, padding: 12, strokeColor: "#22b89a", outlineColor: "#8495a5" })
      void writer.animateCharacter()
    }).catch(() => { if (!cancelled) setFailed(true) })
    return () => { cancelled = true; el.replaceChildren() }
  }, [character])
  React.useEffect(() => {
    if (!open || !practice.current) return
    let cancelled = false
    const el = practice.current
    import("hanzi-writer").then(({ default: Writer }) => {
      if (cancelled) return
      const writer = Writer.create(el, character, { width: 240, height: 240, padding: 20, showCharacter: false, strokeColor: "#22b89a" })
      void writer.quiz()
    }).catch(() => {})
    return () => { cancelled = true; el.replaceChildren() }
  }, [open, character])
  return <section className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-card p-5">
    <div className="rounded-2xl border border-border" ref={target}/>
    {failed && <span className="text-xs text-muted-foreground">Animasi tidak tersedia</span>}
    <Button variant="outline" onClick={() => setOpen(true)}><PenLine className="size-4"/> Latihan menulis radikal ini</Button>
    {open && <div role="dialog" aria-modal="true" aria-label="Latihan menulis" className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setOpen(false)}>
      <div className="space-y-4 rounded-2xl border border-border bg-card p-5" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-4"><strong>Latihan menulis</strong><Button size="icon" variant="outline" aria-label="Tutup" onClick={() => setOpen(false)}><X className="size-4"/></Button></div>
        <div ref={practice}/>
      </div>
    </div>}
  </section>
}




export function RadicalStrokePill({ character }: { character: string }) {
  const [count, setCount] = React.useState<number | null>(null)
  React.useEffect(() => {
    let cancelled = false
    setCount(null)
    import("hanzi-writer").then(({ default: Writer }) => Writer.loadCharacterData(character))
      .then(data => { if (!cancelled && data) setCount(data.strokes.length) })
      .catch(() => {})
    return () => { cancelled = true }
  }, [character])
  return count === null ? null : <span className="inline-flex rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{count} goresan</span>
}
