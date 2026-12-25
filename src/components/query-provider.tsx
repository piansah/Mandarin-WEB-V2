"use client"

import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { useEffect, useState } from "react"
import { SRS_STATS_CHANGED_EVENT } from "@/lib/srs-stats-cache"
import { PROGRESS_CHANGED_EVENT } from "@/lib/user-scores"

export function ReactQueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            gcTime: 10 * 60 * 1000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  )

  useEffect(() => {
    const invalidate = () => {
      void queryClient.invalidateQueries()
    }
    window.addEventListener(PROGRESS_CHANGED_EVENT, invalidate)
    window.addEventListener(SRS_STATS_CHANGED_EVENT, invalidate)
    return () => {
      window.removeEventListener(PROGRESS_CHANGED_EVENT, invalidate)
      window.removeEventListener(SRS_STATS_CHANGED_EVENT, invalidate)
    }
  }, [queryClient])

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  )
}
