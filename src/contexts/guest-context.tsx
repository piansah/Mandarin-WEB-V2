"use client"

import * as React from "react"

type GuestContextType = {
  isGuest: boolean
  setIsGuest: (isGuest: boolean) => void
  promptLogin: () => void
}

const GuestContext = React.createContext<GuestContextType | undefined>(undefined)

export function GuestProvider({ children }: { children: React.ReactNode }) {
  const [isGuest, setIsGuest] = React.useState(false)

  const promptLogin = () => {
    window.location.href = "/auth/callback"
  }

  return (
    <GuestContext.Provider value={{ isGuest, setIsGuest, promptLogin }}>
      {children}
    </GuestContext.Provider>
  )
}

export function useGuest() {
  const context = React.useContext(GuestContext)
  if (context === undefined) {
    throw new Error("useGuest must be used within a GuestProvider")
  }
  return context
}
