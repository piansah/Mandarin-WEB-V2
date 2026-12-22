"use client"

import * as React from "react"
import { usePathname } from "next/navigation"

const MIN_LOADING_DURATION_MS = 5000

function removeNeutralBackgroundFromEdges(frame: ImageData, width: number, height: number) {
  const pixels = frame.data
  const histogram = new Uint32Array(32)
  const borderX = Math.max(2, Math.round(width * 0.07))
  const borderY = Math.max(2, Math.round(height * 0.08))
  const stride = Math.max(1, Math.floor(Math.min(width, height) / 260))

  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      if (x >= borderX && x < width - borderX && y >= borderY && y < height - borderY) continue
      const offset = (y * width + x) * 4
      const red = pixels[offset]
      const green = pixels[offset + 1]
      const blue = pixels[offset + 2]
      if (Math.max(red, green, blue) - Math.min(red, green, blue) > 30) continue
      const brightness = Math.round((red + green + blue) / 3)
      if (brightness <= 245) histogram[Math.min(31, brightness >> 3)] += 1
    }
  }

  const firstPeak = histogram.reduce((best, count, bin) => count > histogram[best] ? bin : best, 0)
  let secondPeak = -1
  for (let bin = 0; bin < histogram.length; bin += 1) {
    if (Math.abs(bin - firstPeak) < 2) continue
    if (secondPeak < 0 || histogram[bin] > histogram[secondPeak]) secondPeak = bin
  }
  const backgroundTones = [firstPeak, secondPeak]
    .filter(bin => bin >= 0 && histogram[bin] > 0)
    .map(bin => bin * 8 + 4)
  if (!backgroundTones.length) return

  const pixelCount = width * height
  const connectedToEdge = new Uint8Array(pixelCount)
  const queue = new Uint32Array(pixelCount)
  let queueStart = 0
  let queueEnd = 0

  const addIfBackground = (index: number) => {
    if (connectedToEdge[index]) return
    const offset = index * 4
    const red = pixels[offset]
    const green = pixels[offset + 1]
    const blue = pixels[offset + 2]
    if (Math.max(red, green, blue) - Math.min(red, green, blue) > 34) return
    const brightness = (red + green + blue) / 3
    if (!backgroundTones.some(tone => Math.abs(tone - brightness) <= 24)) return
    connectedToEdge[index] = 1
    queue[queueEnd++] = index
  }

  for (let x = 0; x < width; x += 1) {
    addIfBackground(x)
    addIfBackground((height - 1) * width + x)
  }
  for (let y = 1; y < height - 1; y += 1) {
    addIfBackground(y * width)
    addIfBackground(y * width + width - 1)
  }

  while (queueStart < queueEnd) {
    const index = queue[queueStart++]
    if (index % width > 0) addIfBackground(index - 1)
    if (index % width < width - 1) addIfBackground(index + 1)
    if (index >= width) addIfBackground(index - width)
    if (index < pixelCount - width) addIfBackground(index + width)
  }

  for (let index = 0; index < pixelCount; index += 1) {
    if (connectedToEdge[index]) pixels[index * 4 + 3] = 0
  }
}

export function NavigationProgress() {
  const pathname = usePathname()
  const [progress, setProgress] = React.useState(0)
  const [visible, setVisible] = React.useState(true)
  const videoRef = React.useRef<HTMLVideoElement | null>(null)
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null)
  const startedAtRef = React.useRef<number | null>(null)
  const intervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null)
  const hideTimeoutRef = React.useRef<ReturnType<typeof setTimeout> | null>(null)

  React.useEffect(() => {
    const clearTimers = () => {
      if (intervalRef.current) clearInterval(intervalRef.current)
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current)
    }

    const startLoading = () => {
      clearTimers()
      startedAtRef.current = Date.now()
      setVisible(true)
      setProgress(12)
      intervalRef.current = setInterval(() => {
        setProgress((current) => Math.min(current + Math.max(2, (90 - current) * 0.12), 90))
      }, 120)
      hideTimeoutRef.current = setTimeout(() => {
        setVisible(false)
        setProgress(0)
        startedAtRef.current = null
      }, 12000)
    }

    const handleClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      if (!(event.target instanceof Element)) return

      const link = event.target.closest<HTMLAnchorElement>("a[href]")
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return

      const destination = new URL(link.href, window.location.href)
      if (destination.origin !== window.location.origin || destination.pathname === window.location.pathname) return

      startLoading()
    }

    document.addEventListener("click", handleClick, true)
    window.addEventListener("journey:navigation-loading", startLoading)
    startLoading()
    return () => {
      document.removeEventListener("click", handleClick, true)
      window.removeEventListener("journey:navigation-loading", startLoading)
      clearTimers()
    }
  }, [])

  React.useEffect(() => {
    if (!visible) return
    if (intervalRef.current) clearInterval(intervalRef.current)
    if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current)
    setProgress(100)
    const elapsed = startedAtRef.current === null ? MIN_LOADING_DURATION_MS : Date.now() - startedAtRef.current
    const remaining = Math.max(0, MIN_LOADING_DURATION_MS - elapsed)
    hideTimeoutRef.current = setTimeout(() => {
      setVisible(false)
      setProgress(0)
      startedAtRef.current = null
    }, remaining + 180)
  }, [pathname])

  React.useEffect(() => {
    const video = videoRef.current
    const canvas = canvasRef.current
    if (!video || !canvas || !visible) {
      video?.pause()
      return
    }

    const context = canvas.getContext("2d", { willReadFrequently: true })
    if (!context) return
    let animationFrame = 0
    let lastRenderedAt = 0
    const renderFrame = (timestamp: number) => {
      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && video.videoWidth > 0 && timestamp - lastRenderedAt >= 40) {
        const width = Math.min(video.videoWidth, 640)
        const height = Math.round(video.videoHeight * width / video.videoWidth)
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width
          canvas.height = height
        }
        context.drawImage(video, 0, 0, width, height)
        const frame = context.getImageData(0, 0, width, height)
        removeNeutralBackgroundFromEdges(frame, width, height)
        context.putImageData(frame, 0, 0)
        lastRenderedAt = timestamp
      }
      animationFrame = window.requestAnimationFrame(renderFrame)
    }

    video.playbackRate = 1.5
    void video.play().catch(() => undefined)
    animationFrame = window.requestAnimationFrame(renderFrame)
    return () => {
      window.cancelAnimationFrame(animationFrame)
      video.pause()
    }
  }, [visible])

  return (
    <>
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[100] h-0.5" aria-hidden="true">
        <div
          className={`h-full bg-primary shadow-[0_0_8px_hsl(var(--primary)/0.7)] transition-[width,opacity] duration-200 ${visible ? "opacity-100" : "opacity-0"}`}
          style={{ width: `${progress}%` }}
        />
      </div>
      <div
        className={`fixed inset-0 z-[110] grid place-items-center bg-background p-5 transition-opacity duration-150 ${visible ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`}
        aria-hidden={!visible}
      >
        <div role="status" aria-label="Memuat halaman" className="pointer-events-none flex w-full max-w-sm flex-col items-center gap-2">
          <canvas ref={canvasRef} aria-hidden="true" className="aspect-video w-full object-contain" />
          <video
            ref={videoRef}
            src="/loading-animasi.mp4"
            muted
            loop
            playsInline
            preload="auto"
            aria-hidden="true"
            className="pointer-events-none fixed left-[-10000px] top-0 h-px w-px opacity-0"
          />
          <p className="sr-only">Memuat halaman…</p>
        </div>
      </div>
    </>
  )
}
