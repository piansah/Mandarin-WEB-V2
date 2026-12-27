import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { formatWordClassLabel, getWordClassLabels, getWordClassLabelsWithLevel } from "@/lib/hanzi-utils"
import { TonePinyinText } from "@/components/tone-pinyin"
import { SwipeFlashcard } from "./types"

type Props = {
  card: SwipeFlashcard
}

export function CardTopBar({ card }: Props) {
  const [expanded, setExpanded] = React.useState(false)
  // Hanya reset saat card.id berubah (kartu baru), bukan saat flip
  React.useEffect(() => { setExpanded(false) }, [card.id])

  const labels = getWordClassLabelsWithLevel(card.wordClass, true)
  const hasMany = labels.length > 1

  return (
    <div className="absolute top-4 left-4 right-4 flex justify-between items-start z-10 pointer-events-auto">
      {labels.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {(expanded ? labels : [labels[0]]).map(label => (
            <Badge key={label} variant="outline" className="bg-background/50 backdrop-blur-sm shadow-sm border-border/50 text-[10px] font-medium tracking-wide">
              <TonePinyinText text={label} />
            </Badge>
          ))}
          {hasMany && (
            <button
              type="button"
              onPointerDown={e => e.stopPropagation()}
              onClick={e => { e.stopPropagation(); setExpanded(v => !v) }}
              aria-label={expanded ? "Sembunyikan kelas kata lainnya" : "Tampilkan kelas kata lainnya"}
              className="inline-flex items-center appearance-none rounded-full !border-0 !shadow-none !outline-none !ring-0 bg-background/50 px-2.5 py-0.5 text-[10px] font-medium tracking-wide text-foreground shadow-sm backdrop-blur-sm cursor-pointer hover:text-primary focus-visible:bg-primary/15 [-webkit-tap-highlight-color:transparent]"
            >
              {expanded ? "Tutup" : `+${labels.length - 1}`}
            </button>
          )}
        </div>
      ) : <div />}
    </div>
  )
}