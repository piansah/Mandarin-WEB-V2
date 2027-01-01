"use client"

import * as React from "react"
import Image from "next/image"
import { X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { TonePinyin } from "@/components/tone-pinyin"
import { getListeningCharacterProfile, getMentionedListeningCharacters } from "@/lib/listening-characters"
import type { Speaker } from "@/lib/listening-session-helpers"

function renderProfileText(text: string): React.ReactNode {
  const pattern = /([\u4e00-\u9fff]+)\s*[–-]\s*([A-Za-zÀ-ÖØ-öø-ÿāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+(?:\s+[A-Za-zÀ-ÖØ-öø-ÿāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]+)*)/g
  const parts: React.ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index))
    }
    const hanzi = match[1]
    const pinyin = match[2]
    parts.push(
      <React.Fragment key={`${match.index}-${hanzi}`}>
        {hanzi} – <TonePinyin text={pinyin} className="font-medium" />
      </React.Fragment>,
    )
    lastIndex = pattern.lastIndex
  }
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }
  return parts.length > 0 ? parts : text
}

export function ListeningCharacterDialog({
  selectedSpeaker,
  onSelectSpeaker,
  onClose,
}: {
  selectedSpeaker: Speaker | null
  onSelectSpeaker: (speaker: Speaker) => void
  onClose: () => void
}) {
  return (
    <Dialog open={Boolean(selectedSpeaker)} onOpenChange={open => { if (!open) onClose() }}>
      {selectedSpeaker && (() => {
        const profile = getListeningCharacterProfile(selectedSpeaker.label)
        return (
          <DialogContent showCloseButton={false} className="max-h-[85dvh] overflow-y-auto bg-background/50 p-4 backdrop-blur-md sm:max-w-md sm:p-6">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              data-bottom-accent="off"
              aria-label="Tutup profil"
              onClick={onClose}
              className="absolute right-3 top-3 h-8 w-8 rounded-full text-muted-foreground hover:text-foreground"
            >
              <X className="size-4" />
            </Button>
            <DialogHeader>
              <div className="flex flex-col items-center gap-3 text-center">
                <Image
                  src={selectedSpeaker.avatar}
                  alt={selectedSpeaker.label}
                  width={128}
                  height={128}
                  className="size-28 shrink-0 rounded-full object-cover shadow-md sm:size-32"
                />
                <div className="min-w-0 space-y-1.5">
                  <DialogTitle className="flex flex-wrap items-baseline justify-center gap-1.5 text-xl">
                    <span>{selectedSpeaker.label}</span>
                    {(profile?.pinyin || selectedSpeaker.pinyin) && (
                      <>
                        <span aria-hidden="true" className="text-muted-foreground">–</span>
                        <TonePinyin
                          text={profile?.pinyin ?? selectedSpeaker.pinyin}
                          className="text-sm font-medium"
                        />
                      </>
                    )}
                  </DialogTitle>
                  <DialogDescription className="sr-only">
                    Profil tokoh {selectedSpeaker.label}
                  </DialogDescription>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {profile ? (
                      <>
                        <Badge variant="secondary">{profile.roleBadge}</Badge>
                        <Badge variant="outline">{profile.gender}</Badge>
                        <Badge variant="outline">{profile.age} tahun</Badge>
                      </>
                    ) : (
                      <Badge variant="secondary">Pembicara</Badge>
                    )}
                  </div>
                </div>
              </div>
            </DialogHeader>
            {profile ? (
              <div className="space-y-3 text-sm">
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Asal &amp; Keluarga</p>
                  <p className="mt-1 leading-relaxed text-foreground">{renderProfileText(profile.originAndFamily)}</p>
                </div>
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Hubungan dengan yang Lain</p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 leading-relaxed text-foreground">
                    {profile.relationships.map((relation, idx) => (
                      <li key={idx}>{renderProfileText(relation)}</li>
                    ))}
                  </ul>
                </div>
                {(() => {
                  const mentioned = getMentionedListeningCharacters(profile.hanzi)
                  if (mentioned.length === 0) return null
                  return (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Tokoh Terkait</p>
                      <div className="grid grid-cols-2 gap-2">
                        {mentioned.map(char => (
                          <div
                            key={char.label}
                            onClick={() =>
                              onSelectSpeaker({
                                id: char.label,
                                label: char.label,
                                pinyin: char.pinyin,
                                voice_code: "A",
                                avatar: char.avatar,
                              })
                            }
                            className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border/70 bg-muted/30 p-2 transition-colors hover:border-primary/50 hover:bg-muted/50"
                          >
                            <Image
                              src={char.avatar}
                              alt={char.label}
                              width={40}
                              height={40}
                              className="size-10 shrink-0 rounded-full object-cover"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {char.label} – <TonePinyin text={char.pinyin} className="text-xs font-medium" />
                              </p>
                              {char.roleBadge && (
                                <p className="truncate text-xs text-muted-foreground">{char.roleBadge}</p>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )
                })()}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Biodata detail untuk tokoh ini belum tersedia.
              </p>
            )}
          </DialogContent>
        )
      })()}
    </Dialog>
  )
}
