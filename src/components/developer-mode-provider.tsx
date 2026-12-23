"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

type DeveloperModeContextValue = {
  isAdmin: boolean
  enabled: boolean
  loading: boolean
  busy: boolean
  toggle: () => Promise<void>
}

const DeveloperModeContext = React.createContext<DeveloperModeContextValue>({
  isAdmin: false,
  enabled: false,
  loading: true,
  busy: false,
  toggle: async () => undefined,
})

export function DeveloperModeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const [isAdmin, setIsAdmin] = React.useState(false)
  const [enabled, setEnabled] = React.useState(false)
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState(false)

  React.useEffect(() => {
    let active = true
    fetch("/api/developer-mode", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return null
        return await response.json() as { isAdmin?: boolean; enabled?: boolean }
      })
      .then((result) => {
        if (!active || !result) return
        setIsAdmin(result.isAdmin === true)
        setEnabled(result.enabled === true)
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const toggle = React.useCallback(async () => {
    if (!isAdmin || busy) return
    setBusy(true)
    try {
      const response = await fetch("/api/developer-mode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: !enabled }),
      })
      const result = await response.json().catch(() => null) as { enabled?: boolean; error?: string } | null
      if (!response.ok || typeof result?.enabled !== "boolean") {
        toast.error(result?.error ?? "Mode developer gagal diperbarui.")
        return
      }
      setEnabled(result.enabled)
      toast.success(result.enabled ? "Mode developer aktif · kunci progres dilewati." : "Mode developer dimatikan.")
      router.refresh()
    } catch {
      toast.error("Mode developer gagal diperbarui.")
    } finally {
      setBusy(false)
    }
  }, [busy, enabled, isAdmin, router])

  const value = React.useMemo(() => ({ isAdmin, enabled, loading, busy, toggle }), [isAdmin, enabled, loading, busy, toggle])
  return <DeveloperModeContext.Provider value={value}>{children}</DeveloperModeContext.Provider>
}

export function useDeveloperMode() {
  return React.useContext(DeveloperModeContext)
}
