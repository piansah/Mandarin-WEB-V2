import { cn } from "@/lib/utils"

function SkeletonBlock({ className }: { className: string }) {
  return <div aria-hidden="true" className={cn("rounded-xl bg-muted/50", className)} />
}

export function PageLoader({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("w-full min-h-[calc(100dvh-4rem)] p-4 md:p-6", className)}>
      <div className="mx-auto w-full max-w-6xl space-y-5">
        <div className="space-y-2">
          <SkeletonBlock className="h-7 w-52 max-w-full" />
          <SkeletonBlock className="h-4 w-80 max-w-full" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <SkeletonBlock className="h-52 rounded-2xl" />
          <SkeletonBlock className="h-52 rounded-2xl" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <SkeletonBlock key={index} className="h-28 rounded-2xl" />
          ))}
        </div>
      </div>
    </div>
  )
}

export function FullscreenLoader() {
  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-background">
      <PageLoader className="min-h-screen" />
    </div>
  )
}
