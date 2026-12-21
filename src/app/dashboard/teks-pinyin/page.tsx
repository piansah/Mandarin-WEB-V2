"use client"

import * as React from "react"
import { Copy, Type, Volume2, Eye, EyeOff, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { TonePinyin } from "@/components/tone-pinyin"
import { speakParagraph } from "@/lib/tts"

type Token = { text: string; pinyin: string }

export default function TextPinyinPage() {
  const [text, setText] = React.useState("")
  const [tokens, setTokens] = React.useState<Token[]>([])
  const [hidden, setHidden] = React.useState(false)
  const [loading, setLoading] = React.useState(false)
  const [message, setMessage] = React.useState("")
  const [loadingExample, setLoadingExample] = React.useState(false)
  React.useEffect(() => {
    setTokens([])
    setMessage("")
    if (!text.trim()) { setLoading(false); return }
    setLoading(true)
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/teks-pinyin", {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }), signal: controller.signal,
        })
        const result = await response.json() as { tokens?: Token[]; error?: string }
        if (!response.ok) throw new Error(result.error ?? "Konversi gagal.")
        if (!controller.signal.aborted) setTokens(result.tokens ?? [])
      } catch (error) {
        if (!controller.signal.aborted) setMessage(error instanceof Error ? error.message : "Konversi gagal.")
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }, 350)
    return () => { clearTimeout(timer); controller.abort() }
  }, [text])

  async function copyPinyin() {
    const result = tokens.map(token => token.pinyin ? token.pinyin + " " : token.text).join("").trim()
    try { await navigator.clipboard.writeText(result); setMessage("Pinyin disalin.") }
    catch { setMessage("Clipboard tidak tersedia.") }
  }
  async function loadExample() {
    setLoadingExample(true)
    setMessage("")
    try {
      const response = await fetch("/api/teks-pinyin", { cache: "no-store" })
      const result = await response.json() as { text?: string; error?: string }
      if (!response.ok || !result.text) throw new Error(result.error ?? "Contoh tidak dapat dimuat.")
      setText(result.text)
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Contoh tidak dapat dimuat.")
    } finally {
      setLoadingExample(false)
    }
  }
  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      <header className="space-y-2">
        <h1 className="flex items-center gap-2 text-2xl font-bold sm:text-3xl"><Type className="size-6 text-primary" /> Hanzi ke Pinyin</h1>
        <p className="text-sm text-muted-foreground">Masukkan teks Mandarin untuk melihat pinyin dengan warna sesuai nada.</p>
        <div className="flex flex-wrap gap-3 text-xs font-medium">
          {[1, 2, 3, 4, 5].map(tone => <span key={tone} className={`tone${tone === 5 ? 0 : tone}`}>● Nada {tone}</span>)}
        </div>
      </header>
      <section className="space-y-3 rounded-2xl border border-border bg-card p-5 sm:p-7">
        <h2 className="text-lg font-semibold">Belajar membaca dengan pinyin</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">Pinyin membantu kamu membaca bunyi hanzi melalui huruf Latin dan tanda nada. Perhatikan warna setiap suku kata, lalu dengarkan audio untuk berlatih pelafalan.</p>
        <p className="text-sm leading-relaxed text-muted-foreground">Coba sembunyikan pinyin dan baca teks sendiri. Beberapa hanzi memiliki lebih dari satu cara baca, jadi periksa konteks kata jika hasilnya terasa berbeda.</p>
      </section>
      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="mandarin-input" className="text-sm font-semibold">Teks Mandarin</label>
          <Button variant="outline" size="sm" disabled={loadingExample} onClick={() => void loadExample()}>{loadingExample ? "Memuat…" : "Coba contoh"}</Button>
        </div>
        <textarea id="mandarin-input" value={text} maxLength={2000} spellCheck={false} autoCorrect="off" lang="zh-CN" onChange={event => setText(event.target.value)}
          placeholder="Tempel atau ketik teks Mandarin di sini…"
          className="min-h-32 w-full resize-y rounded-2xl border border-border bg-card p-4 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <Button type="button" variant="outline" size="sm" data-bottom-accent="off" disabled={!text}
            onClick={() => setText("")}
            className="gap-1.5 rounded-lg text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive">
            <Trash2 className="size-3.5" /> Hapus teks
          </Button>
          <span>{text.length}/2000</span>
        </div>
      </section>
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-semibold">Hasil</h2>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" aria-label={hidden ? "Tampilkan pinyin" : "Sembunyikan pinyin"}
              title={hidden ? "Tampilkan pinyin" : "Sembunyikan pinyin"} onClick={() => setHidden(value => !value)}
              className="px-2.5 sm:px-3">
              {hidden ? <Eye className="size-4" /> : <EyeOff className="size-4" />}
              <span className="hidden sm:inline">{hidden ? "Tampilkan pinyin" : "Sembunyikan pinyin"}</span>
            </Button>
            <Button variant="outline" size="sm" data-bottom-accent="on" disabled={!text.trim()} onClick={() => void speakParagraph(text)}><Volume2 className="size-4" /> Putar audio</Button>
            <Button size="sm" disabled={!tokens.length || hidden} onClick={() => void copyPinyin()}><Copy className="size-4" /> Salin pinyin</Button>
          </div>
        </div>
        <div aria-live="polite" className="min-h-24 whitespace-pre-wrap break-words rounded-2xl border border-border bg-card p-4 sm:p-6">
          {loading ? <span className="text-sm text-muted-foreground">Memuat pinyin…</span> : tokens.length ? tokens.map((token, index) =>
            token.pinyin ? <span key={index} className="inline-flex min-w-8 flex-col items-center gap-1 py-2 align-middle">
              {!hidden && <TonePinyin text={token.pinyin} className="text-xs" />}
              <span className="font-hanzi text-2xl leading-none">{token.text}</span>
            </span> : <span key={index}>{token.text}</span>
          ) : <span className="text-sm text-muted-foreground">Hasil pinyin akan muncul di sini.</span>}
        </div>
        {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      </section>

    </main>
  )
}
