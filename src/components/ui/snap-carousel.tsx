"use client"

import {
  Children,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react"
// 21st-review-disable-next-line no-framer-motion -- Physics-based spring drag, continuous peek scaling, and flick require framer-motion (already installed).
import {
  animate,
  motion,
  useIsomorphicLayoutEffect,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "framer-motion"
import { cn } from "@/lib/utils"

const DOT_SPRING = {
  type: "spring",
  stiffness: 520,
  damping: 34,
  mass: 0.45,
} as const

const GLIDE_SPRING = {
  type: "spring",
  stiffness: 260,
  damping: 34,
  mass: 0.8,
} as const

const WALL_SPRING = {
  type: "spring",
  stiffness: 700,
  damping: 30,
  mass: 0.5,
} as const

const WALL_IMPULSE = 900

const clamp = (n: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, n))

type DragInfo = {
  offset: { x: number; y: number }
  velocity: { x: number; y: number }
}

export function projectCarouselIndex(
  xOffset: number,
  step: number,
  velocityX: number,
  total: number,
  momentum = 0.14,
  maxFlick = 1,
  fallbackIndex = 0,
): number {
  const safeTotal = Math.max(1, Math.floor(total))
  if (step <= 0) return clamp(fallbackIndex, 0, safeTotal - 1)
  const at = -xOffset / step
  const anchor = clamp(Math.round(at), 0, safeTotal - 1)
  const projected = at - (velocityX * momentum) / step
  return clamp(
    clamp(Math.round(projected), anchor - maxFlick, anchor + maxFlick),
    0,
    safeTotal - 1,
  )
}

function CarouselSlide({
  children,
  slot,
  step,
  x,
  reduced,
  inactiveScale,
  inactiveOpacity,
  active,
  inert,
  ariaLabel,
}: {
  children: React.ReactNode
  slot: number
  step: number
  x: MotionValue<number>
  reduced: boolean | null
  inactiveScale: number
  inactiveOpacity: number
  active: boolean
  inert: boolean
  ariaLabel: string
}) {
  const center = -slot * step
  const inputRange = step > 0 ? [center - step, center, center + step] : [-1, 0, 1]
  const scale = useTransform(
    x,
    inputRange,
    reduced || step <= 0 ? [1, 1, 1] : [inactiveScale, 1, inactiveScale],
  )
  const opacity = useTransform(
    x,
    inputRange,
    step > 0 ? [inactiveOpacity, 1, inactiveOpacity] : [1, 1, 1],
  )

  return (
    <motion.div
      role="group"
      aria-roledescription="slide"
      aria-label={ariaLabel}
      data-active={active ? "true" : "false"}
      inert={inert}
      style={{ scale, opacity }}
      className="group/slide w-full shrink-0 select-none"
    >
      {children}
    </motion.div>
  )
}

export type SnapCarouselProps = {
  children: React.ReactNode
  label: string
  gap?: number
  peek?: number
  inactiveScale?: number
  inactiveOpacity?: number
  momentum?: number
  maxFlick?: number
  className?: string
}

/** Physics-based horizontal peek/scale carousel adapted from 21st.dev Snap Carousel. */
export function SnapCarousel({
  children,
  label,
  gap = 12,
  peek = 52,
  inactiveScale = 0.91,
  inactiveOpacity = 0.72,
  momentum = 0.14,
  maxFlick = 1,
  className,
}: SnapCarouselProps) {
  const slides = Children.toArray(children)
  const total = Math.max(1, slides.length)
  const hintId = useId()
  const reduced = useReducedMotion()

  const [index, setIndex] = useState(0)
  const [target, setTarget] = useState(0)
  const [slideWidth, setSlideWidth] = useState(0)
  const [dragging, setDragging] = useState(false)

  const clampedIndex = clamp(index, 0, total - 1)
  const shown = dragging ? clamp(target, 0, total - 1) : clampedIndex
  const step = slideWidth + gap

  const viewportRef = useRef<HTMLDivElement>(null)
  const anim = useRef<{ stop: () => void } | null>(null)
  const desired = useRef<number | null>(null)
  const lastStep = useRef(0)
  const didDragRef = useRef(false)
  const clearDragTimerRef = useRef<number | null>(null)

  const live = useRef(clampedIndex)
  const metrics = useRef({ step, total, momentum, maxFlick })

  useIsomorphicLayoutEffect(() => {
    live.current = clampedIndex
    metrics.current = { step, total, momentum, maxFlick }
  }, [clampedIndex, step, total, momentum, maxFlick])

  const x = useMotionValue(0)

  const glide = useCallback(
    (to: number, velocity = 0) => {
      desired.current = to
      anim.current?.stop()
      anim.current = animate(
        x,
        to,
        reduced ? { duration: 0 } : { ...GLIDE_SPRING, velocity },
      )
    },
    [reduced, x],
  )

  const goTo = useCallback(
    (next: number, velocity = 0) => {
      const shelf = metrics.current
      const to = clamp(Math.round(next), 0, shelf.total - 1)
      setTarget(to)
      if (to !== live.current) {
        live.current = to
        setIndex(to)
      }
      glide(-to * shelf.step, velocity)
    },
    [glide],
  )

  const move = useCallback(
    (dir: 1 | -1) => {
      const shelf = metrics.current
      const to = live.current + dir
      if (to < 0 || to > shelf.total - 1) {
        const anchor = -live.current * shelf.step
        desired.current = anchor
        anim.current?.stop()
        anim.current = animate(
          x,
          anchor,
          reduced ? { duration: 0 } : { ...WALL_SPRING, velocity: -dir * WALL_IMPULSE },
        )
        return
      }
      goTo(to)
    },
    [goTo, reduced, x],
  )

  const pick = useCallback(
    (velocityX: number) => {
      const shelf = metrics.current
      return projectCarouselIndex(
        x.get(),
        shelf.step,
        velocityX,
        shelf.total,
        shelf.momentum,
        shelf.maxFlick,
        live.current,
      )
    },
    [x],
  )

  useIsomorphicLayoutEffect(() => {
    const el = viewportRef.current
    if (!el) return
    const style = window.getComputedStyle(el)
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0)
    const initialWidth = Math.max(0, el.clientWidth - padX)
    if (initialWidth > 0) {
      setSlideWidth((current) => (Math.abs(current - initialWidth) < 0.5 ? current : initialWidth))
    }
    if (typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0
      setSlideWidth((current) => (Math.abs(current - width) < 0.5 ? current : width))
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useIsomorphicLayoutEffect(() => {
    if (step === 0) return
    const to = -clampedIndex * step

    if (lastStep.current !== step) {
      lastStep.current = step
      desired.current = to
      anim.current?.stop()
      x.set(to)
      return
    }
    if (dragging || desired.current === to) return
    glide(to)
  }, [clampedIndex, step, dragging, glide, x])

  useEffect(() => {
    return () => {
      anim.current?.stop()
      if (clearDragTimerRef.current !== null) window.clearTimeout(clearDragTimerRef.current)
    }
  }, [])

  const onDragStart = useCallback(() => {
    anim.current?.stop()
    if (clearDragTimerRef.current !== null) {
      window.clearTimeout(clearDragTimerRef.current)
      clearDragTimerRef.current = null
    }
    didDragRef.current = false
    setDragging(true)
    setTarget(live.current)
  }, [])

  const onDrag = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: DragInfo) => {
      if (Math.abs(info.offset.x) > 6) didDragRef.current = true
      const to = pick(info.velocity.x)
      setTarget((current) => (current === to ? current : to))
    },
    [pick],
  )

  const onDragEnd = useCallback(
    (_event: MouseEvent | TouchEvent | PointerEvent, info: DragInfo) => {
      if (Math.abs(info.offset.x) > 6) didDragRef.current = true
      setDragging(false)
      goTo(pick(info.velocity.x), info.velocity.x)
      clearDragTimerRef.current = window.setTimeout(() => {
        didDragRef.current = false
        clearDragTimerRef.current = null
      }, 80)
    },
    [goTo, pick],
  )

  const onClickCapture = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (!didDragRef.current) return
    event.preventDefault()
    event.stopPropagation()
    didDragRef.current = false
  }, [])

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        event.preventDefault()
        move(1)
      } else if (event.key === "ArrowLeft") {
        event.preventDefault()
        move(-1)
      } else if (event.key === "Home") {
        event.preventDefault()
        goTo(0)
      } else if (event.key === "End") {
        event.preventDefault()
        goTo(metrics.current.total - 1)
      }
    },
    [goTo, move],
  )

  const onScroll = useCallback((event: React.UIEvent<HTMLElement>) => {
    event.currentTarget.scrollLeft = 0
    event.currentTarget.scrollTop = 0
  }, [])

  return (
    <div className={cn("w-full", className)}>
      <div
        ref={viewportRef}
        tabIndex={0}
        role="group"
        aria-roledescription="carousel"
        aria-label={label}
        aria-describedby={hintId}
        onKeyDown={onKeyDown}
        onScroll={onScroll}
        onClickCapture={onClickCapture}
        style={{ paddingLeft: peek, paddingRight: peek }}
        className="relative overflow-hidden py-6 outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-2xl"
      >
        <motion.div
          drag={total < 2 ? false : "x"}
          dragDirectionLock
          dragMomentum={false}
          dragElastic={0.14}
          dragConstraints={{ left: -(total - 1) * step, right: 0 }}
          onDragStart={onDragStart}
          onDrag={onDrag}
          onDragEnd={onDragEnd}
          style={{ x, gap: `${gap}px`, touchAction: "pan-y" }}
          className={cn(
            "flex items-stretch",
            dragging ? "cursor-grabbing" : "cursor-grab",
          )}
        >
          {slides.map((slide, i) => (
            <CarouselSlide
              key={isValidElement(slide) && slide.key ? slide.key : i}
              slot={i}
              step={step}
              x={x}
              reduced={reduced}
              inactiveScale={inactiveScale}
              inactiveOpacity={inactiveOpacity}
              active={i === shown}
              inert={i !== clampedIndex}
              ariaLabel={`Kartu ${i + 1} dari ${slides.length}`}
            >
              {slide}
            </CarouselSlide>
          ))}
        </motion.div>
      </div>

      {slides.length > 1 && (
        <div
          className="mt-0 flex items-center justify-center gap-1"
          role="tablist"
          aria-label={`Navigasi ${label}`}
        >
          {slides.map((slide, i) => {
            const isActive = i === shown
            return (
              <button
                key={isValidElement(slide) && slide.key ? slide.key : i}
                type="button"
                data-bottom-accent="off"
                role="tab"
                aria-selected={i === clampedIndex}
                aria-label={`Lihat aktivitas ${i + 1} dari ${slides.length}`}
                onClick={() => goTo(i)}
                className="flex h-6 items-center justify-center rounded-full px-1 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <motion.span
                  initial={false}
                  animate={{
                    width: isActive ? 24 : 7,
                    opacity: isActive ? 1 : 0.35,
                  }}
                  transition={reduced ? { duration: 0 } : DOT_SPRING}
                  className={cn(
                    "block h-[7px] rounded-full transition-colors duration-150",
                    isActive ? "bg-primary" : "bg-muted-foreground",
                  )}
                />
              </button>
            )
          })}
        </div>
      )}

      <span id={hintId} className="sr-only">
        Geser atau gunakan tombol panah kiri dan kanan untuk berpindah antar {slides.length} kartu.
      </span>
      <span aria-live="polite" aria-atomic className="sr-only">
        Kartu {clampedIndex + 1} dari {slides.length}
      </span>
    </div>
  )
}
