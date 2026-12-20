"use client"
import { ChevronDown, Check } from "lucide-react"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"

export function RadicalLevelFilter({ levels, level, counts, onChange }: {
  levels: number[]
  level: number | null
  counts: Record<number, number>
  onChange: (level: number | null) => void
}) {
  const options = [null, ...levels]
  const label = (value: number | null) => value === null ? "Semua" : value === 10 ? "Tanpa HSK" : "HSK " + value
  const count = (value: number | null) => value === null ? Object.values(counts).reduce((a,b) => a+b, 0) : counts[value] ?? 0
  return <>
    <div className="sm:hidden">
      <DropdownMenu>
        <DropdownMenuTrigger className="flex h-8 items-center gap-1.5 rounded-lg border border-primary/40 bg-primary/10 px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary/15" aria-label="Filter HSK">
          {label(level)} <ChevronDown className="h-4 w-4"/>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-36">
          {options.map(value => <DropdownMenuItem key={value ?? "all"} onClick={() => onChange(value)} className="justify-between">
            {label(value)} · {count(value)} {level === value && <Check className="size-3.5"/>}
          </DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
    <div className="hidden flex-wrap gap-2 sm:flex">
      {options.map(value => <button key={value ?? "all"} type="button" data-bottom-accent="off" aria-pressed={level === value} onClick={() => onChange(value)}
        className={`rounded-full border px-3 py-1.5 text-sm ${level === value ? "border-primary bg-primary/10 text-primary" : "border-border"}`}>
        {label(value)} · {count(value)}
      </button>)}
    </div>
  </>
}

