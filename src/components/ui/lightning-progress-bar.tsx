"use client"

import * as React from "react"
import { Zap, ZapOff } from "lucide-react"

export type LightningProgressBarProps = {
  /** Persentase langsung 0–100 (opsional, dipakai jika tidak kirim current/total) */
  progress?: number
  current?: number
  total?: number
  streak: number
  lastAnswerResult?: "correct" | "wrong" | null
  /** Teks custom di badge kanan (override default current/total) */
  badgeContent?: React.ReactNode
  /** Angka/trigger untuk memutar ulang animasi pop/shake saat jawaban masuk */
  animKey?: number
  className?: string
}

export function LightningProgressBar({
  progress,
  current = 0,
  total = 0,
  streak,
  lastAnswerResult = null,
  badgeContent,
  animKey = 0,
  className = "",
}: LightningProgressBarProps) {
  const isWrong = lastAnswerResult === "wrong"
  const level = isWrong ? 0 : Math.min(Math.max(streak, 0), 5)

  const pct =
    progress !== undefined
      ? Math.max(0, Math.min(100, progress))
      : total > 0
        ? Math.max(0, Math.min(100, (current / total) * 100))
        : 0

  const showTipBolt = pct > 0 && (isWrong || streak >= 2)
  const displayBadge = badgeContent ?? (total > 0 ? `${current}/${total}` : null)

  const boltGlowStyle: React.CSSProperties | undefined = isWrong
    ? { filter: "drop-shadow(0 0 6px rgba(239, 68, 68, 0.7))" }
    : level === 0
      ? undefined
      : level === 1
        ? { filter: "drop-shadow(0 0 4px rgba(253, 224, 71, 0.55))" }
        : level === 2
          ? { filter: "drop-shadow(0 0 7px rgba(253, 224, 71, 0.75))" }
          : level === 3
            ? { filter: "drop-shadow(0 0 9px rgba(251, 191, 36, 0.85))" }
            : level === 4
              ? { filter: "drop-shadow(0 0 11px rgba(251, 191, 36, 0.95))" }
              : { filter: "drop-shadow(0 0 14px rgba(253, 224, 71, 1))" }

  const barShadow = isWrong
    ? "0 0 10px rgba(239, 68, 68, 0.45)"
    : level === 0
      ? "none"
      : level === 1
        ? "0 0 8px rgba(245, 158, 11, 0.25)"
        : level === 2
          ? "0 0 10px rgba(245, 158, 11, 0.35)"
          : level === 3
            ? "0 0 12px rgba(251, 191, 36, 0.45)"
            : level === 4
              ? "0 0 14px rgba(251, 191, 36, 0.55)"
              : "0 0 18px rgba(253, 224, 71, 0.65)"

  const boltScaleClass =
    level === 5
      ? "scale-125"
      : level === 4
        ? "scale-110"
        : "scale-100"

  const badgeToneClass = isWrong
    ? "bg-destructive/15 text-destructive border border-destructive/30"
    : level === 5
      ? "bg-muted text-foreground border border-amber-400/70 shadow-[0_0_12px_rgba(245,158,11,0.28)] dark:bg-slate-900 dark:text-yellow-200 dark:border-yellow-400/50 dark:shadow-[0_0_12px_rgba(253,224,71,0.35)]"
      : level >= 3
        ? "bg-muted text-foreground border border-amber-400/50 shadow-[0_0_8px_rgba(245,158,11,0.18)] dark:bg-slate-900 dark:text-amber-300 dark:border-amber-400/35 dark:shadow-[0_0_8px_rgba(251,191,36,0.2)]"
        : "bg-muted text-foreground border border-border dark:bg-slate-900 dark:text-amber-300 dark:border-amber-400/20"

  return (
    <div className={`flex w-full items-center gap-3 ${className}`}>
      {/* Track (tanpa key agar transisi width tetap mulus) */}
      <div
        className={`relative h-2.5 flex-1 rounded-full bg-muted border border-border dark:bg-slate-900 dark:border-white/5 ${animKey > 0 && isWrong ? "animate-[lpb-shake_380ms_ease-in-out]" : ""
          }`}
        role="progressbar"
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Progress kuis"
      >
        {/* Fill bar */}
        <div
          className={`relative h-full overflow-hidden rounded-full transition-[width,box-shadow,background] duration-300 ease-out ${isWrong
              ? "bg-destructive"
              : "bg-gradient-to-r from-[#f59e0b] to-[#fde047]"
            }`}
          style={{ width: `${pct}%`, boxShadow: barShadow }}
        >
          {/* Pulse flash saat jawaban benar */}
          {animKey > 0 && !isWrong && (
            <div
              key={`flash-${animKey}`}
              className="pointer-events-none absolute inset-0 bg-white/35 animate-[lpb-flash_400ms_ease-out_forwards]"
            />
          )}

          {/* Level 2+: subtle shimmer sweep */}
          {!isWrong && level >= 2 && pct > 0 && (
            <div
              className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-transparent via-white/60 to-transparent animate-[lpb-shimmer_1.8s_linear_infinite]"
              style={{
                animationDuration:
                  level >= 5 ? "2.2s" : level >= 4 ? "2.6s" : "3.2s",
              }}
            />
          )}

          {/* Level 3+: thin SVG electric arcs along fill bar */}
          {!isWrong && level >= 3 && pct > 0 && (
            <svg
              viewBox="0 0 200 10"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full opacity-80"
              aria-hidden="true"
            >
              <path
                d="M0 5 L22 3 L38 7 L64 4 L88 6 L118 2 L146 7 L176 4 L200 5"
                fill="none"
                stroke="#fffbeb"
                strokeWidth="0.9"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={
                  level >= 4
                    ? "animate-[lpb-arc_0.75s_ease-in-out_infinite]"
                    : "animate-[lpb-arc_1.2s_ease-in-out_infinite]"
                }
              />
              {level >= 4 && (
                <path
                  d="M0 6 L28 8 L54 3 L90 6 L124 3 L160 8 L200 4"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="0.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="animate-[lpb-arc_0.9s_ease-in-out_infinite_reverse]"
                />
              )}
            </svg>
          )}
        </div>

        {/* Tip lightning bolt + sparks */}
        {showTipBolt && (
          <div
            className="pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 transition-[left] duration-300 ease-out"
            style={{ left: `${Math.max(1.5, Math.min(98.5, pct))}%` }}
          >
            {/* Level 4+: sambaran arc petir kecil di sekitar ujung bar */}
            {!isWrong && level >= 4 && (
              <svg
                viewBox="0 0 40 28"
                className="pointer-events-none absolute -inset-x-3 -inset-y-1.5 h-7 w-10 overflow-visible"
                aria-hidden="true"
              >
                <path
                  d="M8 7 L13 4 L11 10 L16 8"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="animate-[lpb-arc_0.65s_ease-in-out_infinite]"
                />
                <path
                  d="M32 21 L27 24 L29 18 L24 20"
                  fill="none"
                  stroke="#fde047"
                  strokeWidth="1.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="animate-[lpb-arc_0.75s_ease-in-out_infinite_0.2s]"
                />
                {level === 5 && (
                  <>
                    <path
                      d="M31 6 L26 9 L28 12"
                      fill="none"
                      stroke="#fffbeb"
                      strokeWidth="1.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="animate-[lpb-arc_0.5s_ease-in-out_infinite_0.1s]"
                    />
                    <path
                      d="M9 22 L14 19 L12 15"
                      fill="none"
                      stroke="#fffbeb"
                      strokeWidth="1.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="animate-[lpb-arc_0.55s_ease-in-out_infinite_0.3s]"
                    />
                  </>
                )}
              </svg>
            )}

            {/* Bolt icon dengan pop terisolasi */}
            <div
              key={animKey}
              className={`relative transition-[transform,filter,opacity] duration-300 ease-out ${isWrong ? "text-destructive" : boltScaleClass
                } ${animKey > 0 && !isWrong ? "animate-[lpb-bolt-pop_360ms_ease-out]" : ""}`}
              style={boltGlowStyle}
            >
              {isWrong ? (
                <Zap
                  className="h-4 w-4 fill-red-400/35 text-red-400 animate-[lpb-bolt-break_480ms_ease-in-out]"
                  aria-hidden="true"
                />
              ) : (
                <Zap
                  className="h-4 w-4 fill-[#fde047] text-[#f59e0b]"
                  aria-hidden="true"
                />
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right counter badge */}
      {displayBadge && (
        <div
          key={`badge-${animKey}`}
          className={`flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums transition-all duration-300 ${badgeToneClass} ${animKey > 0
              ? isWrong
                ? "animate-[lpb-shake_380ms_ease-in-out]"
                : "animate-[lpb-badge-pop_360ms_cubic-bezier(0.34,1.56,0.64,1)]"
              : ""
            }`}
        >
          {isWrong ? (
            <ZapOff className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <Zap className="h-3.5 w-3.5 fill-[#fde047] text-[#f59e0b]" aria-hidden="true" />
          )}
          <span>{displayBadge}</span>
        </div>
      )}

      <style>{`
        @keyframes lpb-shimmer {
          0% { left: -64px; }
          100% { left: 100%; }
        }
        @keyframes lpb-arc {
          0%, 100% { opacity: 0.25; }
          50% { opacity: 0.95; }
        }
        @keyframes lpb-spark {
          0%, 100% { opacity: 0.15; transform: scale(0.7); }
          50% { opacity: 1; transform: scale(1.25); }
        }
        @keyframes lpb-ring-pulse {
          0%, 100% { opacity: 0.35; transform: scale(0.92); }
          50% { opacity: 0.95; transform: scale(1.08); }
        }
        @keyframes lpb-bolt-break {
          0% { transform: scale(1.1) rotate(0deg); opacity: 1; }
          20% { transform: scale(1.05) rotate(-14deg); opacity: 0.9; }
          40% { transform: scale(0.95) rotate(12deg); opacity: 0.45; }
          65% { transform: scale(0.9) rotate(-8deg); opacity: 0.85; }
          100% { transform: scale(0.9) rotate(0deg); opacity: 0.7; }
        }
        @keyframes lpb-bolt-pulse {
          0%, 100% { transform: scale(1.2); }
          50% { transform: scale(1.32); }
        }
        @keyframes lpb-bolt-pop {
          0% { transform: scale(0.75) rotate(-12deg); }
          50% { transform: scale(1.35) rotate(8deg); }
          100% { transform: scale(1) rotate(0deg); }
        }
        @keyframes lpb-badge-pop {
          0% { transform: scale(0.9); }
          50% { transform: scale(1.12); }
          100% { transform: scale(1); }
        }
        @keyframes lpb-flash {
          0% { opacity: 0.85; }
          100% { opacity: 0; }
        }
        @keyframes lpb-shake {
          0%, 100% { transform: translateX(0); }
          20% { transform: translateX(-4px); }
          40% { transform: translateX(4px); }
          60% { transform: translateX(-3px); }
          80% { transform: translateX(3px); }
        }
      `}</style>
    </div>
  )
}