"use client"

import * as React from "react"
import { fetchUserSettings } from "@/lib/user-settings"

type HanziFont = "noto-sans-sc" | "ma-shan-zheng" | "noto-serif-sc" | "long-cang"

const FONT_FAMILY_VALUES: Record<HanziFont, string> = {
  "noto-sans-sc": "var(--font-noto-sans-sc), 'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif",
  "ma-shan-zheng": "var(--font-ma-shan-zheng), 'Ma Shan Zheng', 'Noto Sans SC', sans-serif",
  "noto-serif-sc": "var(--font-noto-serif-sc), 'Noto Serif SC', 'Noto Sans SC', sans-serif",
  "long-cang": "var(--font-long-cang), 'Long Cang', 'Noto Sans SC', sans-serif",
}

const HANZI_FONT_CACHE_KEY = "mandarin:hanzi-font"
const HanziFontContext = React.createContext<string | null>(null)

export function HanziFontProvider({ children }: { children: React.ReactNode }) {
  const [userFont, setUserFont] = React.useState<HanziFont | null>(() => {
    if (typeof window === "undefined") return null
    const cached = window.localStorage.getItem(HANZI_FONT_CACHE_KEY)
    return cached && cached in FONT_FAMILY_VALUES ? (cached as HanziFont) : null
  })

  React.useEffect(() => {
    let active = true
    void fetchUserSettings().then((settings) => {
      if (!active || !settings?.hanziFont) return
      const font = settings.hanziFont as HanziFont
      if (font in FONT_FAMILY_VALUES) {
        setUserFont(font)
        window.localStorage.setItem(HANZI_FONT_CACHE_KEY, font)
      }
    })
    return () => { active = false }
  }, [])

  React.useEffect(() => {
    const fontToUse = userFont || "noto-sans-sc"
    const fontFamily = FONT_FAMILY_VALUES[fontToUse]
    document.documentElement.style.setProperty("--font-hanzi", fontFamily)
  }, [userFont])

  const currentFont = userFont ? FONT_FAMILY_VALUES[userFont] : null

  return (
    <HanziFontContext.Provider value={currentFont}>
      {children}
    </HanziFontContext.Provider>
  )
}

export function useHanziFont() {
  return React.useContext(HanziFontContext)
}
