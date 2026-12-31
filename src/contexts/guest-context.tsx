"use client"

import * as React from "react"

type GuestContextType = {
  isGuest: boolean
  setIsGuest: (isGuest: boolean) => void
  promptLogin: () => void
}

const GuestContext = React.createContext<GuestContextType | undefined>(undefined)

export function GuestProvider({
  children,
  initialIsGuest = false,
}: {
  children: React.ReactNode
  initialIsGuest?: boolean
}) {
  const [isGuest, setIsGuest] = React.useState(initialIsGuest)

  React.useEffect(() => {
    setIsGuest(initialIsGuest)
  }, [initialIsGuest])

  const promptLogin = () => {
    window.location.href = "/login"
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
