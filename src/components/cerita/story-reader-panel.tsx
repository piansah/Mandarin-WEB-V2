"use client"

import * as React from "react"
import { ChevronDown } from "lucide-react"
import { TonePinyin } from "@/components/tone-pinyin"
import { Badge } from "@/components/ui/badge"
import type { FontSizeKey, PanelTab } from "@/lib/story-reader-helpers"
import type { StoryGrammarNote } from "@/lib/stories"

type StoryVocabItem = {
  hanzi: string
  pinyin?: string | null
  arti?: string | null
  hsk_level?: number | null
}

type StoryVocabData = {
  hskLevel: number
  sameLevel: StoryVocabItem[]
  aboveLevel: StoryVocabItem[]
}

export function StoryReaderPanel({
  mobilePanelOpen,
  desktopPanelOpen,
  panelClosing,
  panelEntered,
  panelDragging,
  panelDragY,
  onCloseMobilePanel,
  onPointerStart,
  onPointerMove,
  onPointerEnd,
  activeTab,
  onTabChange,
  vocab,
  vocabLoading,
  onSpeakVocab,
  grammarNotes,
  openGrammarIdx,
  onToggleGrammar,
  fontSize,
  onFontSizeChange,
  showPinyin,
  onTogglePinyin,
  showMeaning,
  onToggleMeaning,
}: {
  mobilePanelOpen: boolean
  desktopPanelOpen: boolean
  panelClosing: boolean
  panelEntered: boolean
  panelDragging: boolean
  panelDragY: number
  onCloseMobilePanel: () => void
  onPointerStart: (e: React.PointerEvent) => void
  onPointerMove: (e: React.PointerEvent) => void
  onPointerEnd: () => void
  activeTab: PanelTab
  onTabChange: (tab: PanelTab) => void
  vocab: StoryVocabData | null
  vocabLoading: boolean
  onSpeakVocab: (hanzi: string) => void
  grammarNotes: StoryGrammarNote[]
  openGrammarIdx: number | null
  onToggleGrammar: (idx: number | null) => void
  fontSize: FontSizeKey
  onFontSizeChange: (size: FontSizeKey) => void
  showPinyin: boolean
  onTogglePinyin: () => void
  showMeaning: boolean
  onToggleMeaning: () => void
}) {
  return (
    <aside
      onClick={onCloseMobilePanel}
      style={
        mobilePanelOpen
          ? { opacity: panelClosing ? 0 : panelEntered ? Math.max(0.2, 1 - panelDragY / 420) : 0 }
          : undefined
      }
      className={
        mobilePanelOpen
          ? `fixed inset-0 z-40 flex items-end bg-black/55 backdrop-blur-xs transition-opacity duration-250 lg:sticky lg:inset-auto lg:top-24 lg:z-10 lg:self-start lg:bg-transparent lg:!opacity-100 lg:backdrop-blur-none ${
              desktopPanelOpen ? "lg:block" : "lg:hidden"
            }`
          : `hidden lg:sticky lg:top-24 lg:z-10 lg:self-start lg:!opacity-100 ${
              desktopPanelOpen ? "lg:block" : "lg:hidden"
            }`
      }
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={
          mobilePanelOpen
            ? {
                transform: !panelEntered ? "translate3d(0,100%,0)" : `translate3d(0,${panelDragY}px,0)`,
                transition: panelDragging
                  ? "none"
                  : panelClosing
                    ? "transform 260ms cubic-bezier(0.32, 0.72, 0, 1)"
                    : "transform 340ms cubic-bezier(0.22, 1, 0.36, 1)",
                willChange: "transform",
              }
            : undefined
        }
        className="flex max-h-[75dvh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-[var(--reader-border)] bg-[var(--reader-surface)] p-4 pb-6 pt-2 shadow-xl backdrop-blur-xl transition-colors duration-700 lg:!transform-none lg:max-h-[calc(100svh-12rem)] lg:rounded-2xl lg:border lg:p-4 lg:pb-4 lg:shadow-[0_8px_30px_-14px_rgba(0,0,0,0.12)] dark:lg:shadow-[0_12px_32px_-14px_rgba(0,0,0,0.4)]"
      >
        <div
          className="mb-2 flex h-7 w-full cursor-grab touch-none select-none items-center justify-center active:cursor-grabbing lg:hidden"
          onPointerDown={onPointerStart}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerEnd}
          onPointerCancel={onPointerEnd}
        >
          <span className="h-1.5 w-12 rounded-full bg-foreground/25 dark:bg-white/40" />
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-xl bg-[var(--reader-subtle)] p-1 transition-colors duration-700">
          {([
            { key: "kosakata", label: "Kosakata" },
            { key: "tata_bahasa", label: "Tata bahasa" },
            { key: "tampilan", label: "Tampilan" },
          ] as const).map((tab) => {
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                type="button"
                data-bottom-accent="off"
                onClick={() => onTabChange(tab.key)}
                className={`cursor-pointer rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors duration-300 ${
                  active
                    ? "bg-[var(--reader-tab-active)] text-foreground shadow-xs"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="mt-4 flex-1 overflow-y-auto pr-1">
          {activeTab === "kosakata" && (
            <div className="space-y-4">
              {vocabLoading ? (
                <p className="py-6 text-center text-xs text-muted-foreground">Memuat kosakata...</p>
              ) : !vocab || (vocab.sameLevel.length === 0 && vocab.aboveLevel.length === 0) ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Kosakata belum tersedia untuk cerita ini.
                </p>
              ) : (
                <>
                  {vocab.sameLevel.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground/90">
                        <span>{vocab.hskLevel > 1 ? `Kosakata HSK 1–${vocab.hskLevel}` : "Kosakata HSK 1"}</span>
                        <span className="tabular-nums text-muted-foreground">{vocab.sameLevel.length} kata</span>
                      </div>
                      <div className="space-y-1.5">
                        {vocab.sameLevel.map((item) => (
                          <button
                            key={`same-${item.hanzi}`}
                            type="button"
                            data-bottom-accent="off"
                            onClick={() => onSpeakVocab(item.hanzi)}
                            aria-label={`Putar ${item.hanzi}`}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-transparent bg-[var(--reader-subtle)] px-3 py-2 text-left transition-colors duration-300 hover:border-[var(--reader-border)] hover:bg-[var(--reader-subtle-hover)] active:scale-[0.99]"
                          >
                            <span lang="zh-Hans" className="w-12 shrink-0 font-hanzi text-base font-semibold text-foreground">
                              {item.hanzi}
                            </span>
                            <div className="min-w-0 flex-1">
                              {item.pinyin && <p className="truncate text-xs"><TonePinyin text={item.pinyin} /></p>}
                              {item.arti && <p className="truncate text-xs text-muted-foreground">{item.arti}</p>}
                            </div>
                            <Badge
                              variant="outline"
                              className={`shrink-0 px-1.5 py-0 text-[10px] font-semibold ${
                                (item.hsk_level ?? vocab.hskLevel) === vocab.hskLevel
                                  ? "border-primary/30 bg-primary/10 text-primary"
                                  : "border-border/70 bg-muted/60 text-muted-foreground"
                              }`}
                            >
                              HSK {item.hsk_level ?? vocab.hskLevel}
                            </Badge>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {vocab.aboveLevel.length > 0 && (
                    <div className="space-y-2 pt-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-foreground/90">
                        <span>Di atas HSK {vocab.hskLevel}</span>
                        <span className="tabular-nums text-muted-foreground">{vocab.aboveLevel.length} kata</span>
                      </div>
                      <div className="space-y-1.5">
                        {vocab.aboveLevel.map((item) => (
                          <button
                            key={`above-${item.hanzi}`}
                            type="button"
                            data-bottom-accent="off"
                            onClick={() => onSpeakVocab(item.hanzi)}
                            aria-label={`Putar ${item.hanzi}`}
                            className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-transparent bg-[var(--reader-subtle)] px-3 py-2 text-left transition-colors duration-300 hover:border-[var(--reader-border)] hover:bg-[var(--reader-subtle-hover)] active:scale-[0.99]"
                          >
                            <span lang="zh-Hans" className="w-12 shrink-0 font-hanzi text-base font-semibold text-foreground">
                              {item.hanzi}
                            </span>
                            <div className="min-w-0 flex-1">
                              {item.pinyin && <p className="truncate text-xs"><TonePinyin text={item.pinyin} /></p>}
                              {item.arti && <p className="truncate text-xs text-muted-foreground">{item.arti}</p>}
                            </div>
                            {item.hsk_level && (
                              <Badge variant="outline" className="shrink-0 border-amber-500/30 bg-amber-500/10 px-1.5 py-0 text-[10px] font-semibold text-amber-400">
                                HSK {item.hsk_level}
                              </Badge>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {activeTab === "tata_bahasa" && (
            <div className="space-y-2">
              {grammarNotes.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">
                  Belum ada catatan tata bahasa untuk cerita ini.
                </p>
              ) : (
                grammarNotes.map((note, idx) => {
                  const isOpen = openGrammarIdx === idx
                  return (
                    <div
                      key={`${note.pattern}-${idx}`}
                      className="overflow-hidden rounded-xl border border-[var(--reader-border)] bg-[var(--reader-subtle)] transition-colors duration-300"
                    >
                      <button
                        type="button"
                        data-bottom-accent="off"
                        onClick={() => onToggleGrammar(isOpen ? null : idx)}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-[var(--reader-subtle-hover)]"
                      >
                        <div className="min-w-0">
                          <span lang="zh-Hans" className="font-hanzi text-sm font-semibold text-foreground">
                            {note.pattern}
                          </span>
                          <p className="mt-0.5 text-[11px] text-muted-foreground">{note.meaning_id}</p>
                        </div>
                        <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                      </button>
                      {isOpen && (note.explanation_id || note.story_example || note.example) && (
                        <div className="space-y-2 border-t border-[var(--reader-border)] px-3 py-2.5 text-xs">
                          {note.explanation_id && (
                            <p className="leading-relaxed text-muted-foreground">{note.explanation_id}</p>
                          )}
                          {note.story_example ? (
                            <div className="space-y-0.5 rounded-lg bg-[var(--reader-subtle)] p-2.5">
                              <p lang="zh-Hans" className="font-hanzi text-sm text-foreground">{note.story_example.zh}</p>
                              <p className="text-[11px] text-muted-foreground">{note.story_example.id}</p>
                            </div>
                          ) : note.example ? (
                            <p lang="zh-Hans" className="rounded-lg bg-[var(--reader-subtle)] p-2.5 font-hanzi text-sm text-foreground">
                              {note.example}
                            </p>
                          ) : null}
                        </div>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          )}

          {activeTab === "tampilan" && (
            <div className="space-y-4 py-1 text-xs">
              <div className="space-y-2">
                <p className="font-semibold text-foreground/90">Ukuran teks</p>
                <div className="grid grid-cols-3 gap-2">
                  {([
                    { key: "sm", ariaLabel: "Ukuran teks kecil", sizeClass: "text-sm" },
                    { key: "md", ariaLabel: "Ukuran teks sedang", sizeClass: "text-lg" },
                    { key: "lg", ariaLabel: "Ukuran teks besar", sizeClass: "text-2xl" },
                  ] as const).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      data-bottom-accent="off"
                      aria-label={opt.ariaLabel}
                      aria-pressed={fontSize === opt.key}
                      onClick={() => onFontSizeChange(opt.key)}
                      className={`flex h-11 cursor-pointer items-center justify-center rounded-xl border font-hanzi font-semibold transition-colors duration-300 ${opt.sizeClass} ${
                        fontSize === opt.key
                          ? "border-primary bg-primary/15 text-primary"
                          : "border-[var(--reader-border)] bg-[var(--reader-subtle)] text-muted-foreground hover:bg-[var(--reader-subtle-hover)] hover:text-foreground"
                      }`}
                    >
                      好
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5 border-t border-[var(--reader-border)] pt-3">
                <button
                  type="button"
                  role="switch"
                  aria-checked={showPinyin}
                  data-bottom-accent="off"
                  onClick={onTogglePinyin}
                  className="flex w-full cursor-pointer items-center justify-between py-1.5 text-left"
                >
                  <span className="text-foreground/85">Pinyin</span>
                  <span className={`flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${showPinyin ? "bg-primary" : "bg-[var(--reader-subtle-hover)]"}`}>
                    <span className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${showPinyin ? "translate-x-4" : "translate-x-0"}`} />
                  </span>
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showMeaning}
                  data-bottom-accent="off"
                  onClick={onToggleMeaning}
                  className="flex w-full cursor-pointer items-center justify-between py-1.5 text-left"
                >
                  <span className="text-foreground/85">Arti</span>
                  <span className={`flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors ${showMeaning ? "bg-primary" : "bg-[var(--reader-subtle-hover)]"}`}>
                    <span className={`block h-5 w-5 rounded-full bg-white shadow-sm transition-transform ${showMeaning ? "translate-x-4" : "translate-x-0"}`} />
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </aside>
  )
}
