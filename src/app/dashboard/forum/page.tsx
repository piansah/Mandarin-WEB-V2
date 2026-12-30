import { MessageSquare } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"

export default function ForumPage() {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 p-4 sm:p-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold tracking-tight">Forum</h1>
        <p className="text-sm text-muted-foreground">
          Ruang diskusi sesama pembelajar Mandarin.
        </p>
      </div>

      <Card className="border-border/60 bg-card/60">
        <CardContent className="flex min-h-64 flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <MessageSquare className="size-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base font-semibold">Segera hadir</h2>
            <p className="max-w-sm text-sm text-muted-foreground">
              Fitur forum sedang disiapkan dan akan segera tersedia.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
