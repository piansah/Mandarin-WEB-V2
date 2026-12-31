import { Skeleton } from "@/components/ui/skeleton"

export default function LandingLoading() {
  return (
    <div className="min-h-screen bg-background">
      {/* Header skeleton */}
      <div className="border-b border-border/60">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between px-4 sm:h-16 sm:px-6">
          <div className="flex items-center gap-2">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-4 w-24" />
          </div>
          <div className="flex items-center gap-3">
            <Skeleton className="h-4 w-12" />
            <Skeleton className="h-8 w-28 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Hero skeleton */}
      <section className="border-b border-border/60">
        <div className="mx-auto flex max-w-3xl flex-col items-center gap-4 px-4 py-10 text-center sm:px-6 sm:py-20 lg:py-28">
          <Skeleton className="h-6 w-60 rounded-full" />
          <Skeleton className="h-10 w-full max-w-xl sm:h-14" />
          <Skeleton className="h-10 w-4/5 max-w-md sm:h-14" />
          <Skeleton className="mt-1 h-4 w-full max-w-lg" />
          <Skeleton className="h-4 w-2/3 max-w-sm" />
          <div className="mt-3 grid w-full max-w-sm grid-cols-2 gap-2.5 sm:flex sm:w-auto sm:gap-3">
            <Skeleton className="h-10 w-full rounded-lg sm:h-11 sm:w-44" />
            <Skeleton className="h-10 w-full rounded-lg sm:h-11 sm:w-40" />
          </div>
        </div>
      </section>

      {/* Stats strip skeleton */}
      <section className="border-b border-border/60 bg-card">
        <div className="mx-auto grid w-full max-w-6xl grid-cols-2 gap-2.5 px-4 py-6 sm:px-6 md:grid-cols-4 md:gap-6 md:py-10">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="space-y-2 rounded-xl border border-border/60 p-3 md:border-0 md:p-0">
              <Skeleton className="h-8 w-20" />
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-3 w-24" />
            </div>
          ))}
        </div>
      </section>

      {/* Learning spaces skeleton */}
      <section className="mx-auto w-full max-w-6xl px-4 py-10 sm:px-6 sm:py-16">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="mt-2 h-8 w-72 max-w-full" />
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-3">
          {[0, 1].map((idx) => (
            <div key={idx} className="overflow-hidden rounded-xl border border-border/70 bg-card">
              <Skeleton className="aspect-square w-full rounded-none" />
              <div className="space-y-2 p-3">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-3 w-28" />
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
