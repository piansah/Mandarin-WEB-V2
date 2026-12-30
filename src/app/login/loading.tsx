import { Skeleton } from "@/components/ui/skeleton"

export default function LoginLoading() {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Header skeleton */}
      <div className="border-b border-border/60">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-4 w-24" />
          </div>
          <Skeleton className="h-4 w-28" />
        </div>
      </div>

      {/* Centered login skeleton */}
      <main className="flex flex-1 items-center justify-center px-4 py-12 sm:px-6">
        <div className="flex w-full max-w-sm flex-col gap-6">
          <div className="flex flex-col items-center gap-3 text-center">
            <Skeleton className="h-14 w-14 rounded-xl" />
            <div className="flex flex-col items-center gap-2">
              <Skeleton className="h-7 w-44" />
              <Skeleton className="h-4 w-64 max-w-full" />
            </div>
          </div>

          <div className="flex items-center justify-center gap-2.5">
            {[0, 1, 2].map((idx) => (
              <Skeleton key={idx} className="h-11 w-11 rounded-xl" />
            ))}
          </div>

          <div className="flex flex-col gap-4 rounded-2xl border border-border/70 bg-card p-6">
            <Skeleton className="h-11 w-full rounded-lg" />
            <Skeleton className="mx-auto h-3 w-10" />
            <Skeleton className="h-11 w-full rounded-lg" />
            <Skeleton className="mx-auto h-3 w-40" />
          </div>

          <Skeleton className="mx-auto h-3 w-64 max-w-full" />
        </div>
      </main>
    </div>
  )
}
