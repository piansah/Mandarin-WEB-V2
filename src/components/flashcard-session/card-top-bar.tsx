import * as React from "react"
import { Badge } from "@/components/ui/badge"
import { formatWordClassLabel } from "@/lib/hanzi-utils"
import { TonePinyinText } from "@/components/tone-pinyin"
import { SwipeFlashcard } from "./types"

type Props = {
  card: SwipeFlashcard
}

export function CardTopBar({ card }: Props) {
  const label = formatWordClassLabel(card.wordClass)
  return (
    <div className="absolute top-4 left-4 right-4 flex justify-between items-start z-10 pointer-events-auto">
      {label ? (
        <Badge variant="outline" className="bg-background/50 backdrop-blur-sm shadow-sm border-border/50 text-[10px] font-medium tracking-wide">
          <TonePinyinText text={label} />
        </Badge>
      ) : <div />}
    </div>
  )
}