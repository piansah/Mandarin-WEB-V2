import type { CSSProperties } from "react"

type ResultWatermarkProps = {
  pattern?: string[]
  className?: string
}

const DEFAULT_PATTERN = ["完", "学", "習", "語", "字"]
const MOBILE_WATERMARK_COUNT = 12
const DESKTOP_WATERMARK_COUNT = 24
const DESKTOP_OFFSETS = [
  "lg:-translate-x-4 lg:-translate-y-3",
  "lg:translate-x-5 lg:translate-y-4",
  "lg:-translate-x-3 lg:translate-y-5",
  "lg:translate-x-4 lg:-translate-y-4",
  "lg:translate-x-2 lg:-translate-y-5",
  "lg:-translate-x-5 lg:translate-y-2",
]

export function ResultWatermark({ pattern = DEFAULT_PATTERN, className = "" }: ResultWatermarkProps) {
  const safePattern = pattern.length > 0 ? pattern : DEFAULT_PATTERN

  return (
    <div
      aria-hidden="true"
      data-result-watermark
      className={`absolute inset-0 grid grid-cols-3 grid-rows-4 lg:grid-cols-6 lg:grid-rows-4 place-items-center overflow-hidden select-none pointer-events-none font-hanzi text-foreground/[0.055] dark:text-foreground/[0.075] ${className}`}
    >
      {Array.from({ length: DESKTOP_WATERMARK_COUNT }, (_, index) => (
        <span
          key={index}
          className={`result-watermark-hanzi font-black leading-none ${
            index >= MOBILE_WATERMARK_COUNT ? "hidden lg:inline-block " : ""
          }${DESKTOP_OFFSETS[(index * 5 + Math.floor(index / 6)) % DESKTOP_OFFSETS.length]} ${
            index % 3 === 0 ? "text-7xl" : index % 3 === 1 ? "text-6xl" : "text-8xl"
          }`}
          style={{
            "--watermark-rotation": `${index % 3 === 0 ? -16 : index % 3 === 1 ? 14 : -6}deg`,
            "--watermark-delay": `${index * -0.37}s`,
          } as CSSProperties}
        >
          {safePattern[index % safePattern.length]}
        </span>
      ))}
    </div>
  )
}
