"use client"

import * as React from "react"
import Link from "next/link"
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  BookText,
  CheckCircle2,
  ChevronRight,
  Headphones,
  Languages,
  Lock,
  PlayCircle,
} from "lucide-react"
import { buttonVariants } from "@/components/ui/button"
import { GuestLimitBanner, GuestLoginPrompt } from "@/components/guest-login-prompt"
import { cn } from "@/lib/utils"
import type { PathPillarKey, PathStep } from "@/lib/path"

const PILLAR_ICON: Record<PathPillarKey, React.ComponentType<{ className?: string }>> = {
  modul: BookOpen,
  kosakata: Languages,
  kalimat: BookText,
  mendengarkan: Headphones,
  membaca: BookMarked,
}

const STATUS_LABEL: Record<PathStep["status"], string> = {
  completed: "Selesai",
  active: "Terbuka",
  locked: "Terkunci",
}

const STATUS_BADGE_CLASS: Record<PathStep["status"], string> = {
  completed: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-400",
  active: "bg-primary/12 text-primary",
  locked: "bg-muted text-muted-foreground",
}

function ProgressRing({ progress, size = 96 }: { progress: number; size?: number }) {
  const strokeWidth = 7
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const clamped = Math.max(0, Math.min(100, progress))
  const offset = circumference * (1 - clamped / 100)

  return (
    <div className="relative flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-muted"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="stroke-primary transition-[stroke-dashoffset] duration-500 ease-out"
        />
      </svg>
      <span className="absolute text-lg font-semibold tracking-tight text-foreground tabular-nums">
        {clamped}%
      </span>
    </div>
  )
}

export function LearningPathView({
  steps,
  isGuest,
  developerModeEnabled,
}: {
  steps: PathStep[]
  isGuest: boolean
  developerModeEnabled: boolean
}) {
  const guestModeActive = isGuest && !developerModeEnabled
  const [guestPromptOpen, setGuestPromptOpen] = React.useState(false)

  const spotlightStep = React.useMemo(() => {
    const activeWithWork = steps.find((step) => step.status === "active")
    return activeWithWork ?? steps[steps.length - 1]
  }, [steps])

  const [selectedHsk, setSelectedHsk] = React.useState<number>(spotlightStep?.hskLevel ?? 1)
  const selectedStep = React.useMemo(
    () => steps.find((step) => step.hskLevel === selectedHsk) ?? spotlightStep,
    [steps, selectedHsk, spotlightStep],
  )

  const totalCompleted = steps.reduce((sum, step) => sum + step.progressCompleted, 0)
  const totalActivities = steps.reduce((sum, step) => sum + step.progressTotal, 0)
  const overallPct = totalActivities > 0 ? Math.round((totalCompleted / totalActivities) * 100) : 0

  if (!spotlightStep || !selectedStep) {
    return (
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 px-4 py-12 text-center sm:px-6">
        <p className="text-sm text-muted-foreground">Data jalur belajar belum tersedia.</p>
      </div>
    )
  }

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 py-6 sm:px-6">
      {/* Header & overall progress */}
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">Peta Belajar</h1>
          <p className="text-sm text-muted-foreground">
            Jalur belajar Mandarin bertahap dari HSK 1 hingga HSK 6
          </p>
        </div>

        <div className="flex w-full flex-col gap-1.5 sm:w-56">
          <div className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground tabular-nums">
            <span>Progres keseluruhan</span>
            <span className="font-medium text-foreground">
              {totalCompleted}/{totalActivities} · {overallPct}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>
      </header>

      {guestModeActive && (
        <GuestLimitBanner message="Mode tamu: 3 sesi pertama HSK 1 terbuka di tiap ruang belajar. Masuk gratis untuk membuka seluruh jalur HSK 1–6" />
      )}

      {/* Spotlight: current active step */}
      <section
        aria-labelledby="spotlight-heading"
        className="rounded-2xl border border-border/60 bg-card p-5 sm:p-6"
      >
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 flex-1 flex-col gap-4">
            <div className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={spotlightStep.tierImage}
                alt={spotlightStep.tierLabel}
                className="size-12 shrink-0 object-contain"
              />
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">
                  Langkahmu sekarang · Tahap {spotlightStep.hskLevel} · {spotlightStep.tierLabel}
                </p>
                <h2
                  id="spotlight-heading"
                  className="truncate text-xl font-semibold tracking-tight text-foreground sm:text-2xl"
                >
                  {spotlightStep.title}
                </h2>
              </div>
            </div>

            <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
              {spotlightStep.description}
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              {spotlightStep.nextAction ? (
                <Link
                  href={spotlightStep.nextAction.href}
                  className={cn(buttonVariants({ className: "rounded-xl" }), "max-w-full")}
                >
                  <span className="truncate">
                    Lanjut: {spotlightStep.nextAction.title}
                  </span>
                  <ArrowRight className="ml-1.5 size-4 shrink-0" aria-hidden="true" />
                </Link>
              ) : (
                <Link
                  href="/dashboard/modul"
                  className={buttonVariants({ className: "rounded-xl" })}
                >
                  Ulangi materi
                  <ArrowRight className="ml-1.5 size-4" aria-hidden="true" />
                </Link>
              )}
              <Link
                href="/dashboard/modul"
                data-bottom-accent="off"
                className={buttonVariants({ variant: "outline", className: "rounded-xl" })}
              >
                Semua modul
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-4 border-t border-border/60 pt-4 sm:flex-col sm:gap-2 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">
            <ProgressRing progress={spotlightStep.progress} />
            <div className="space-y-0.5 sm:text-center">
              <p className="text-xs font-medium text-foreground tabular-nums">
                {spotlightStep.progressCompleted} dari {spotlightStep.progressTotal} aktivitas
              </p>
              <p className="text-xs text-muted-foreground">
                {spotlightStep.vocabCount.toLocaleString("id-ID")} kosakata
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive horizontal journey stepper */}
      <section aria-label="Pilih tahap HSK" className="relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 top-9 hidden h-px bg-border/80 md:block"
        />
        <div
          role="tablist"
          aria-label="Tahap belajar HSK 1 hingga HSK 6"
          className="grid grid-flow-col auto-cols-[minmax(120px,1fr)] gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden md:grid-flow-row md:auto-cols-auto md:grid-cols-6 md:gap-2.5"
        >
          {steps.map((step) => {
            const selected = step.hskLevel === selectedStep.hskLevel
            const isCompleted = step.status === "completed"
            const isLocked = step.status === "locked"

            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={selected}
                data-bottom-accent="off"
                onClick={() => setSelectedHsk(step.hskLevel)}
                className={cn(
                  "relative flex cursor-pointer flex-col items-center gap-2 rounded-2xl border px-3 py-3 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  selected
                    ? "border-primary/60 bg-card text-foreground"
                    : "border-border/50 bg-card/50 text-muted-foreground hover:border-border hover:bg-card",
                )}
              >
                <span
                  className={cn(
                    "relative z-10 flex size-10 items-center justify-center rounded-full border bg-background transition-colors",
                    isCompleted
                      ? "border-emerald-500/60 text-emerald-600 dark:text-emerald-400"
                      : selected
                        ? "border-primary text-primary"
                        : isLocked
                          ? "border-border/70 text-muted-foreground/70"
                          : "border-border text-foreground",
                  )}
                >
                  {isCompleted ? (
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  ) : isLocked ? (
                    <Lock className="size-4" aria-hidden="true" />
                  ) : (
                    <span lang="zh-Hans" className="font-hanzi text-base font-medium leading-none">
                      {step.hanziNumeral}
                    </span>
                  )}
                </span>
                <div className="space-y-0.5">
                  <p className={cn("text-xs font-medium", selected ? "text-foreground" : "text-foreground/85")}>
                    HSK {step.hskLevel}
                  </p>
                  <p className="text-[11px] text-muted-foreground">{step.shortLabel}</p>
                </div>
                <span className="text-[11px] text-muted-foreground tabular-nums">{step.progress}%</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Master-detail breakdown for selected stage */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:gap-5">
        {/* Left: 5 learning pillars */}
        <section
          aria-labelledby="stage-pillars-heading"
          className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5"
        >
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="stage-pillars-heading" className="text-base font-semibold text-foreground">
                {selectedStep.title}
              </h2>
              <span
                className={cn(
                  "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium",
                  STATUS_BADGE_CLASS[selectedStep.status],
                )}
              >
                {STATUS_LABEL[selectedStep.status]}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{selectedStep.tierLabel}</p>
          </div>

          {selectedStep.status === "locked" && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-border/60 bg-muted/40 px-3.5 py-2.5 text-xs text-muted-foreground">
              {guestModeActive ? (
                <>
                  <span>Tahap ini tersedia setelah masuk akun</span>
                  <button
                    type="button"
                    data-bottom-accent="off"
                    onClick={() => setGuestPromptOpen(true)}
                    className="shrink-0 cursor-pointer border-0 bg-transparent p-0 font-medium text-primary shadow-none hover:underline"
                  >
                    Masuk
                  </button>
                </>
              ) : (
                <>
                  <span>Selesaikan tahap sebelumnya atau tes penempatan</span>
                  <Link href="/dashboard/placement" className="shrink-0 font-medium text-primary hover:underline">
                    Tes level
                  </Link>
                </>
              )}
            </div>
          )}

          <div className="divide-y divide-border/50">
            {selectedStep.pillars.map((pillar) => {
              const Icon = PILLAR_ICON[pillar.key]
              const pct = pillar.total > 0 ? Math.round((pillar.completed / pillar.total) * 100) : 0
              const unavailable = pillar.total === 0
              const stageLocked = selectedStep.status === "locked"

              const rowBody = (
                <>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted/70 text-muted-foreground">
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-foreground">{pillar.label}</span>
                      {unavailable ? (
                        <span className="shrink-0 text-xs text-muted-foreground">Segera hadir</span>
                      ) : (
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                          {pillar.completed}/{pillar.total} {pillar.unit}
                          {pillar.extraLabel ? ` · ${pillar.extraLabel}` : ""}
                        </span>
                      )}
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full transition-[width] duration-500 ease-out",
                          pct >= 100 ? "bg-emerald-500" : "bg-primary",
                        )}
                        style={{ width: `${unavailable ? 0 : pct}%` }}
                      />
                    </div>
                  </div>
                  {stageLocked && !unavailable ? (
                    <Lock className="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                  ) : !unavailable ? (
                    <ChevronRight className="size-4 shrink-0 text-muted-foreground/60 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" aria-hidden="true" />
                  ) : (
                    <span className="size-4 shrink-0" aria-hidden="true" />
                  )}
                </>
              )

              if (unavailable) {
                return (
                  <div
                    key={pillar.key}
                    className="flex items-center gap-3 py-3 opacity-60 first:pt-1 last:pb-0"
                  >
                    {rowBody}
                  </div>
                )
              }

              if (stageLocked) {
                if (guestModeActive) {
                  return (
                    <button
                      key={pillar.key}
                      type="button"
                      data-bottom-accent="off"
                      onClick={() => setGuestPromptOpen(true)}
                      className="group flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent py-3 text-left opacity-70 shadow-none transition-opacity hover:opacity-100 first:pt-1 last:pb-0"
                    >
                      {rowBody}
                    </button>
                  )
                }
                return (
                  <div
                    key={pillar.key}
                    aria-disabled="true"
                    className="flex items-center gap-3 py-3 opacity-60 first:pt-1 last:pb-0"
                  >
                    {rowBody}
                  </div>
                )
              }

              return (
                <Link
                  key={pillar.key}
                  href={pillar.href}
                  className="group flex items-center gap-3 py-3 transition-colors first:pt-1 last:pb-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {rowBody}
                </Link>
              )
            })}
          </div>
        </section>

        {/* Right: module syllabus */}
        <section
          aria-labelledby="stage-syllabus-heading"
          className="flex flex-col gap-4 rounded-2xl border border-border/60 bg-card p-5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-baseline gap-2">
              <h2 id="stage-syllabus-heading" className="text-base font-semibold text-foreground">
                Daftar modul
              </h2>
              <span className="text-xs text-muted-foreground tabular-nums">
                {selectedStep.modules.filter((m) => m.status === "completed").length}/{selectedStep.modules.length}
              </span>
            </div>
            <Link href="/dashboard/modul" className="text-xs font-medium text-primary hover:underline">
              Lihat semua
            </Link>
          </div>

          {selectedStep.modules.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border/70 px-4 py-10 text-center text-sm text-muted-foreground">
              Modul untuk tahap ini sedang disiapkan
            </div>
          ) : (
            <div className="max-h-[420px] divide-y divide-border/50 overflow-y-auto pr-1">
              {selectedStep.modules.map((mod) => {
                const isCompleted = mod.status === "completed"
                const isLocked = mod.status === "locked"

                const content = (
                  <>
                    <span className="w-7 shrink-0 text-xs font-medium text-muted-foreground tabular-nums">
                      {String(mod.orderIndex).padStart(2, "0")}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">{mod.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {mod.hasQuiz ? "Materi dan kuis" : "Materi bacaan"}
                        {!isCompleted && !isLocked && mod.progressPercent > 0
                          ? ` · ${Math.round(mod.progressPercent)}%`
                          : ""}
                      </p>
                    </div>
                    {isCompleted ? (
                      <CheckCircle2 className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    ) : isLocked ? (
                      <Lock className="size-4 shrink-0 text-muted-foreground/60" aria-hidden="true" />
                    ) : (
                      <PlayCircle className="size-4 shrink-0 text-primary" aria-hidden="true" />
                    )}
                  </>
                )

                if (isLocked) {
                  if (guestModeActive) {
                    return (
                      <button
                        key={mod.slug}
                        type="button"
                        data-bottom-accent="off"
                        onClick={() => setGuestPromptOpen(true)}
                        className="flex w-full cursor-pointer items-center gap-3 border-0 bg-transparent py-2.5 text-left opacity-70 shadow-none transition-opacity hover:opacity-100 first:pt-0.5 last:pb-0.5"
                      >
                        {content}
                      </button>
                    )
                  }
                  return (
                    <div
                      key={mod.slug}
                      aria-disabled="true"
                      className="flex items-center gap-3 py-2.5 opacity-60 first:pt-0.5 last:pb-0.5"
                    >
                      {content}
                    </div>
                  )
                }

                return (
                  <Link
                    key={mod.slug}
                    href={`/dashboard/modul/${mod.slug}`}
                    className="flex items-center gap-3 rounded-lg px-1 py-2.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring first:pt-0.5 last:pb-0.5"
                  >
                    {content}
                  </Link>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {guestPromptOpen && (
        <GuestLoginPrompt
          mode="locked"
          description="Tanpa akun, kamu bisa mencoba 3 sesi pertama HSK 1 di tiap ruang belajar. Masuk gratis untuk membuka seluruh jalur HSK 1–6 dan menyimpan progresmu."
          onBack={() => setGuestPromptOpen(false)}
        />
      )}
    </div>
  )
}
