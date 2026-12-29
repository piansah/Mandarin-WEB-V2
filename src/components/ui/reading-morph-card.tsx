"use client"

import * as React from "react"

/**
 * Reading Morph Card — adapted from 21st.dev (@kedhareswer/reading-morph-card, id 49105)
 * to use project design tokens and support disabled CTA + single-cover mode.
 */

export interface ReadingStat {
  value: string
  label: string
  /** Shown only on the dark face (the morphed face keeps the remaining stats beside the button). */
  restOnly?: boolean
}

export interface ReadingScene {
  src: string
  alt: string
}

export interface ReadingMorphCardProps {
  title?: string
  author?: string
  synopsis?: string
  stats?: ReadingStat[]
  /** The first scene is the cover painting; additional items enable the carousel. */
  scenes?: ReadingScene[]
  /** Fallback background color when scenes is empty. */
  accentColor?: string
  resumeLabel?: string
  resumeDisabled?: boolean
  onResume?: () => void
  /** Force a face: true = morphed, false = resting cover. Leave undefined for hover/focus/tap. */
  open?: boolean
  /** Card width; it never grows past its container. */
  width?: string
  /** Card height. Must be a definite length. */
  height?: string
  /** Optional external font stylesheet; defaults to null to inherit the app font. */
  fontHref?: string | null
  className?: string
}

// #region motion
export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x)
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
/** Progress of x through [a, b], eased in and out. */
export function seg(x: number, a: number, b: number) {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
/** One exact step of a critically damped spring: no overshoot, reversible mid-flight. */
export function springStep(x: number, v: number, target: number, omega: number, dt: number) {
  const d = x - target
  const c = v + omega * d
  const e = Math.exp(-omega * dt)
  return [target + (d + c * dt) * e, (c - omega * (d + c * dt)) * e]
}
/** Offset, in slide widths, of slide j from the carousel position s on a ring of n slides. */
export function ringOffset(j: number, s: number, n: number) {
  const k = j + n * Math.round((s - j) / n)
  return k - s
}
/** Leading curve: reaches its end before p does (power 2 or 3). */
export const lead = (p: number, k: number) => 1 - Math.pow(1 - clamp01(p), k)
/** Clip insets for a box (top y, height h) split at the frame edge fb: [light ink bottom inset, dark ink top inset]. */
export function inkCut(y: number, h: number, fb: number) {
  const cut = Math.min(Math.max(fb - y, 0), h)
  return [h - cut, cut]
}
// #endregion motion

type Box = { x: number; y: number; w: number; h: number }
type Geo = {
  frame: [Box, Box]
  title: [Box, Box]
  author: [Box, Box]
  btn: [Box, Box]
  stats: [Box, Box][]
  dividers: Box[]
  synopsis: Box
}

const R_OUT = 22
const OMEGA = 6

const css =
  ".rmc-card{position:relative;flex:none;max-width:100%;overflow:hidden;border-radius:22px;contain:layout paint;isolation:isolate;background:var(--card);font-family:inherit;-webkit-tap-highlight-color:transparent;outline:none;box-shadow:0 24px 56px -20px rgba(0,0,0,.55),0 0 0 1px color-mix(in srgb,var(--border) 80%,transparent)}" +
  ".rmc-card *,.rmc-card *::before,.rmc-card *::after{box-sizing:border-box}" +
  ".rmc-card img{max-width:none}" +
  ".rmc-card:focus-visible{box-shadow:0 24px 56px -20px rgba(0,0,0,.55),0 0 0 2px var(--ring)}" +
  ".rmc-ghost{position:absolute;inset:0;visibility:hidden;pointer-events:none;display:flex;flex-direction:column}" +
  ".rmc-ghost-a{padding:20px 20px 20px;container-type:inline-size}" +
  ".rmc-ghost-a .rmc-head{display:flex;align-items:center;gap:12px}" +
  ".rmc-ghost-a .rmc-headtxt{flex:1;min-width:0}" +
  ".rmc-ghost-a .rmc-gstats{margin-top:auto;display:grid;grid-template-columns:repeat(4,minmax(0,1fr))}" +
  ".rmc-ghost-a .rmc-gstat{padding:0 8px 0 12px}" +
  ".rmc-ghost-a .rmc-gstat:first-child{padding-left:0}" +
  ".rmc-ghost-b{padding:18px 12px 8px;container-type:inline-size}" +
  ".rmc-ghost-b .rmc-gframe{flex:1 1 auto;min-height:110px;aspect-ratio:3 / 4;width:auto;max-width:calc(100% - 36px);align-self:center;margin:4px auto 6px}" +
  ".rmc-ghost-b .rmc-body{flex:none;padding:14px 12px 10px 12px}" +
  ".rmc-ghost-b .rmc-foot{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;margin-top:14px}" +
  ".rmc-ghost-b .rmc-gstats{display:flex;gap:14px}" +
  ".rmc-ghost-b .rmc-gbtn{margin-left:auto}" +
  ".rmc-t{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600;letter-spacing:-.02em;line-height:1.18}" +
  ".rmc-a{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12.5px;line-height:1.3;margin-top:3px}" +
  ".rmc-ghost-b .rmc-a{margin-top:4px}" +
  ".rmc-syn{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden;font-size:12.5px;line-height:1.5;margin:12px 0 0;color:var(--muted-foreground);font-weight:400}" +
  ".rmc-gs{display:inline-block;vertical-align:top}" +
  ".rmc-sv{display:block;font-size:15.5px;font-weight:600;line-height:1.2;letter-spacing:-.01em;white-space:nowrap}" +
  ".rmc-sl{display:block;font-size:11px;line-height:1.3;margin-top:2px;white-space:nowrap}" +
  ".rmc-gbtn{flex:none;display:inline-flex;align-items:center;justify-content:center;border-radius:999px;font-size:12.5px;font-weight:600;line-height:1;white-space:nowrap}" +
  ".rmc-ghost-a .rmc-gbtn{height:36px;padding:0 16px}" +
  ".rmc-ghost-b .rmc-gbtn{height:40px;padding:0 18px}" +
  ".rmc-live{position:absolute;left:0;top:0;will-change:transform}" +
  ".rmc-ink>span{display:block}" +
  ".rmc-ink>.rmc-inkd{position:absolute;left:0;top:0;width:100%}" +
  ".rmc-inkl .rmc-t,.rmc-inkl .rmc-sv{color:#f6f4f0}.rmc-inkd .rmc-t,.rmc-inkd .rmc-sv{color:var(--foreground)}" +
  ".rmc-inkl .rmc-a{color:rgba(246,244,240,.78)}.rmc-inkd .rmc-a{color:var(--muted-foreground)}" +
  ".rmc-inkl .rmc-sl{color:rgba(246,244,240,.72)}.rmc-inkd .rmc-sl{color:var(--muted-foreground)}" +
  ".rmc-div{background:rgba(255,255,255,.28)}" +
  ".rmc-frame{position:absolute;left:0;top:0;perspective:1100px;background:transparent;overflow:visible;z-index:0}" +
  ".rmc-book-cover{position:absolute;inset:0;overflow:hidden;transform-origin:left center;background:#1a1c1f;will-change:transform}" +
  ".rmc-spine{position:absolute;inset:0 auto 0 0;width:16px;pointer-events:none;z-index:1;background:linear-gradient(90deg,rgba(255,255,255,.22) 0%,rgba(0,0,0,.28) 30%,rgba(255,255,255,.16) 52%,rgba(0,0,0,.1) 72%,transparent 100%)}" +
  ".rmc-pages{position:absolute;top:6px;bottom:6px;right:0;width:16px;border-radius:0 3px 3px 0;pointer-events:none;background:repeating-linear-gradient(90deg,#f5f0e6 0px,#f5f0e6 1.5px,#d6cec0 1.5px,#d6cec0 3px);box-shadow:3px 6px 14px rgba(0,0,0,.45);opacity:0;will-change:transform,opacity}" +
  ".rmc-slide{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:50% 50%;display:block;user-select:none;-webkit-user-drag:none}" +
  ".rmc-scrim{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(8,10,14,.72) 0%,rgba(8,10,14,.25) 26%,rgba(8,10,14,.05) 50%,rgba(8,10,14,.82) 100%)}" +
  ".rmc-ctl{position:absolute;inset:0;pointer-events:none}" +
  ".rmc-arrow{position:absolute;top:50%;width:30px;height:30px;margin-top:-15px;border-radius:999px;border:1px solid rgba(255,255,255,.34);background:rgba(20,20,24,.32);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);color:#fff;display:grid;place-items:center;cursor:pointer;padding:0;transition:background-color .2s}" +
  ".rmc-arrow:hover{background:rgba(20,20,24,.55)}" +
  ".rmc-arrow svg{width:14px;height:14px;display:block}" +
  ".rmc-dots{position:absolute;left:50%;bottom:10px;transform:translateX(-50%);display:flex;gap:2px}" +
  ".rmc-dot{width:16px;height:16px;padding:0;border:0;background:none;cursor:pointer;display:grid;place-items:center}" +
  ".rmc-dot::before{content:'';width:6px;height:6px;border-radius:999px;background:rgba(255,255,255,.45);transition:background-color .3s}" +
  ".rmc-dot[aria-current=true]::before{background:#fff}" +
  ".rmc-btn{position:absolute;left:0;top:0;border:0;padding:0;border-radius:999px;cursor:pointer;font:inherit;font-size:12.5px;font-weight:600;line-height:1;white-space:nowrap;display:grid;place-items:center;overflow:hidden;background:none;z-index:3}" +
  ".rmc-btn:disabled{opacity:.6;cursor:not-allowed}" +
  ".rmc-btn>.rmc-glass{position:absolute;inset:0;border-radius:inherit;background:rgba(255,255,255,.16);box-shadow:inset 0 0 0 1px rgba(255,255,255,.34),inset 0 1px 0 rgba(255,255,255,.28);-webkit-backdrop-filter:blur(12px) saturate(1.2);backdrop-filter:blur(12px) saturate(1.2)}" +
  ".rmc-btn>.rmc-solid{position:absolute;inset:0;border-radius:inherit;background:var(--primary);box-shadow:inset 0 1px 0 rgba(255,255,255,.22)}" +
  ".rmc-btn>.rmc-bl{position:absolute;inset:0;display:grid;place-items:center}.rmc-btn>.rmc-bl-l{color:#fbfaf8}.rmc-btn>.rmc-bl-d{color:var(--primary-foreground);font-weight:600}" +
  ".rmc-btn:focus-visible,.rmc-arrow:focus-visible,.rmc-dot:focus-visible{outline:2px solid var(--ring);outline-offset:2px}" +
  ".rmc-btnshadow{position:absolute;left:0;top:0;border-radius:999px;pointer-events:none;box-shadow:0 10px 22px -8px rgba(0,0,0,.45);z-index:2}" +
  "@container (max-width:340px){.rmc-ghost-a .rmc-gstats{grid-template-columns:repeat(4,auto);justify-content:space-between}.rmc-ghost-a .rmc-gstat{padding:0 0 0 8px}}" +
  "@container (max-width:380px){.rmc-ghost-b .rmc-gbtn{flex:1 1 100%;margin-left:0}}"

type Live = {
  frame: HTMLDivElement | null
  cover: HTMLDivElement | null
  pages: HTMLDivElement | null
  scrim: HTMLDivElement | null
  ctl: HTMLDivElement | null
  title: HTMLDivElement | null
  author: HTMLDivElement | null
  btn: HTMLButtonElement | null
  btnShadow: HTMLDivElement | null
  glass: HTMLSpanElement | null
  solid: HTMLSpanElement | null
  labelL: HTMLSpanElement | null
  labelD: HTMLSpanElement | null
  syn: HTMLParagraphElement | null
  slides: (HTMLImageElement | null)[]
  stats: (HTMLDivElement | null)[]
  dividers: (HTMLDivElement | null)[]
}

export default function ReadingMorphCard({
  title = "",
  author = "",
  synopsis = "",
  stats = [],
  scenes = [],
  accentColor = "#1a1c1f",
  resumeLabel = "Mulai membaca",
  resumeDisabled = false,
  onResume,
  open,
  width = "100%",
  height = "100%",
  fontHref = null,
  className,
}: ReadingMorphCardProps) {
  const cardRef = React.useRef<HTMLDivElement>(null)
  const ghostA = React.useRef<HTMLDivElement>(null)
  const ghostB = React.useRef<HTMLDivElement>(null)
  const live = React.useRef<Live>({
    frame: null,
    cover: null,
    pages: null,
    scrim: null,
    ctl: null,
    title: null,
    author: null,
    btn: null,
    btnShadow: null,
    glass: null,
    solid: null,
    labelL: null,
    labelD: null,
    syn: null,
    slides: [],
    stats: [],
    dividers: [],
  })
  const geo = React.useRef<Geo | null>(null)
  const anim = React.useRef({ m: 0, mv: 0, s: 0, sv: 0, raf: 0, last: 0, reduced: false })
  const target = React.useRef({ m: 0, s: 0 })

  const [hovered, setHovered] = React.useState(false)
  const [focusOpen, setFocusOpen] = React.useState(false)
  const [tapped, setTapped] = React.useState(false)
  const [index, setIndex] = React.useState(0)
  const isOpen = open ?? (hovered || focusOpen || tapped)
  const n = Math.max(scenes.length, 1)
  const shownStats = stats.filter((s) => !s.restOnly)

  const draw = React.useCallback(() => {
    const g = geo.current
    const L = live.current
    const card = cardRef.current
    if (!g || !card) return
    const { s } = anim.current
    const m = seg(anim.current.m, 0, 1)
    const mf = lead(m, 1.5)
    const mt = lead(m, 2.4)
    const mb = lead(m, 3)
    const at = (p: [Box, Box], k: number) => ({
      x: lerp(p[0].x, p[1].x, k),
      y: lerp(p[0].y, p[1].y, k),
      w: lerp(p[0].w, p[1].w, k),
      h: lerp(p[0].h, p[1].h, k),
    })
    const place = (el: HTMLElement, b: Box) => {
      el.style.transform = `translate3d(${b.x}px,${b.y}px,0)`
    }
    const ink = (el: HTMLElement, b: Box, fb: number) => {
      const c = inkCut(b.y, b.h, fb)
      const l = el.children[0] as HTMLElement
      const d = el.children[1] as HTMLElement
      if (l) l.style.clipPath = `inset(0 -40px ${c[0]}px -40px)`
      if (d) d.style.clipPath = `inset(${c[1]}px -40px 0 -40px)`
    }

    const f = at(g.frame, mf)
    const fb = f.y + f.h
    if (L.frame) {
      place(L.frame, f)
      L.frame.style.width = `${f.w}px`
      L.frame.style.height = `${f.h}px`
    }
    const bookOpen = seg(m, 0.15, 1)
    const angleDeg = lerp(0, -12, bookOpen)
    const rad = (Math.abs(angleDeg) * Math.PI) / 180
    const persp = 1100
    const zEdge = f.w * Math.sin(rad)
    const xProj = (f.w * Math.cos(rad) * persp) / Math.max(persp - zEdge, 1)
    const coverRightOverhang = Math.max(0, xProj - f.w)
    if (L.cover) {
      const rLeft = lerp(R_OUT + 1, 2, mf)
      const rRight = lerp(R_OUT + 1, 6, mf)
      L.cover.style.borderRadius = `${rLeft}px ${rRight}px ${rRight}px ${rLeft}px`
      L.cover.style.transform = `rotateY(${angleDeg}deg)`
      L.cover.style.boxShadow =
        bookOpen > 0.01 ? "8px 14px 26px rgba(0,0,0,0.52), inset 0 0 0 1px rgba(255,255,255,0.14)" : "none"
    }
    const pagesVis = seg(m, 0.35, 0.95)
    if (L.pages) {
      L.pages.style.opacity = String(pagesVis)
      L.pages.style.transform = `translate3d(${lerp(0, coverRightOverhang + 11, pagesVis)}px,0,0)`
    }
    if (L.scrim) L.scrim.style.opacity = String(1 - seg(m, 0, 0.5))
    const ctl = seg(m, 0.9, 1)
    if (L.ctl) {
      L.ctl.style.opacity = String(ctl)
      L.ctl.style.pointerEvents = ctl > 0.6 ? "auto" : "none"
    }
    L.slides.forEach((img, j) => {
      if (!img) return
      const o = ringOffset(j, s, n)
      const near = Math.abs(o) < 0.999
      img.style.transform = `translate3d(${near ? o * f.w : 2 * f.w}px,0,0)`
      img.style.visibility = near ? "visible" : "hidden"
    })

    const t = at(g.title, mt)
    if (L.title) {
      place(L.title, t)
      L.title.style.width = `${t.w + 1}px`
      L.title.style.fontSize = `${lerp(20, 23, mt)}px`
      ink(L.title, t, fb)
    }
    const a = at(g.author, mt)
    if (L.author) {
      place(L.author, a)
      L.author.style.width = `${a.w + 1}px`
      ink(L.author, a, fb)
    }
    const b = at(g.btn, mb)
    const cut = inkCut(b.y, b.h, fb)
    if (L.btn) {
      place(L.btn, b)
      L.btn.style.width = `${b.w}px`
      L.btn.style.height = `${b.h}px`
    }
    if (L.btnShadow) {
      place(L.btnShadow, b)
      L.btnShadow.style.width = `${b.w}px`
      L.btnShadow.style.height = `${b.h}px`
      L.btnShadow.style.opacity = String(cut[1] / Math.max(b.h, 1))
    }
    const top = `inset(0 0 ${cut[0]}px 0)`
    const bottom = `inset(${cut[1]}px 0 0 0)`
    if (L.glass) L.glass.style.clipPath = top
    if (L.labelL) L.labelL.style.clipPath = top
    if (L.solid) L.solid.style.clipPath = bottom
    if (L.labelD) L.labelD.style.clipPath = bottom

    g.stats.forEach((p, i) => {
      const el = L.stats[i]
      if (!el) return
      const r = at(p, m)
      place(el, r)
      el.style.opacity = String(stats[i]?.restOnly ? 1 - seg(m, 0, 0.25) : 1)
      ink(el, r, fb)
    })
    g.dividers.forEach((d, i) => {
      const el = L.dividers[i]
      if (!el) return
      place(el, d)
      el.style.height = `${d.h}px`
      el.style.opacity = String(1 - seg(m, 0, 0.2))
    })
    const syn = seg(m, 0.84, 1)
    if (L.syn) {
      L.syn.style.transform = `translate3d(${g.synopsis.x}px,${g.synopsis.y + (1 - syn) * 8}px,0)`
      L.syn.style.width = `${g.synopsis.w}px`
      L.syn.style.opacity = String(syn)
    }
  }, [n, stats])

  const measure = React.useCallback(() => {
    const card = cardRef.current
    const A = ghostA.current
    const B = ghostB.current
    if (!card || !A || !B) return
    const cr = card.getBoundingClientRect()
    const r = (el: Element | null): Box => {
      if (!el) return { x: 0, y: 0, w: 0, h: 0 }
      const q = el.getBoundingClientRect()
      return { x: q.left - cr.left, y: q.top - cr.top, w: q.width, h: q.height }
    }
    const q = (root: HTMLElement, sel: string) => root.querySelector(sel)
    const qa = (root: HTMLElement, sel: string) => Array.from(root.querySelectorAll(sel))
    const statsA = qa(A, ".rmc-gs").map(r)
    const statsBEls = qa(B, ".rmc-gs").map(r)
    let bi = 0
    const pairs: [Box, Box][] = statsA.map((sa, i) => {
      if (stats[i]?.restOnly) {
        const prev = statsBEls[Math.max(bi - 1, 0)] || sa
        const prevA = statsA[Math.max(i - 1, 0)]
        return [sa, { x: prev.x + (sa.x - prevA.x), y: prev.y, w: sa.w, h: sa.h }]
      }
      const sb = statsBEls[bi++] || sa
      return [sa, sb]
    })
    const dividers = qa(A, ".rmc-gdiv").map(r)
    geo.current = {
      frame: [{ x: -1, y: -1, w: cr.width + 2, h: cr.height + 2 }, r(q(B, ".rmc-gframe"))],
      title: [r(q(A, ".rmc-t")), r(q(B, ".rmc-t"))],
      author: [r(q(A, ".rmc-a")), r(q(B, ".rmc-a"))],
      btn: [r(q(A, ".rmc-gbtn")), r(q(B, ".rmc-gbtn"))],
      stats: pairs,
      dividers,
      synopsis: r(q(B, ".rmc-syn")),
    }
    draw()
  }, [draw, stats])

  const kick = React.useCallback(() => {
    const st = anim.current
    if (st.raf) return
    st.last = 0
    const step = (now: number) => {
      const dt = st.last ? Math.min((now - st.last) / 1000, 1 / 30) : 1 / 60
      st.last = now
      const tg = target.current
      if (st.reduced) {
        st.m = tg.m
        st.mv = 0
        st.s = tg.s
        st.sv = 0
      } else {
        const mm = springStep(st.m, st.mv, tg.m, OMEGA, dt)
        st.m = mm[0]
        st.mv = mm[1]
        const ss = springStep(st.s, st.sv, tg.s, 7.5, dt)
        st.s = ss[0]
        st.sv = ss[1]
      }
      const settled =
        Math.abs(st.m - tg.m) < 5e-4 &&
        Math.abs(st.mv) < 5e-3 &&
        Math.abs(st.s - tg.s) < 5e-4 &&
        Math.abs(st.sv) < 5e-3
      if (settled) {
        st.m = tg.m
        st.mv = 0
        st.s = tg.s
        st.sv = 0
      }
      draw()
      st.raf = settled ? 0 : requestAnimationFrame(step)
    }
    st.raf = requestAnimationFrame(step)
  }, [draw])

  React.useEffect(() => {
    target.current.m = isOpen ? 1 : 0
    kick()
  }, [isOpen, kick])

  React.useEffect(() => {
    target.current.s = index
    kick()
  }, [index, kick])

  React.useLayoutEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    const onMq = () => {
      anim.current.reduced = mq.matches
    }
    onMq()
    mq.addEventListener("change", onMq)
    if (open) {
      anim.current.m = 1
      target.current.m = 1
    }
    measure()
    const ro = new ResizeObserver(() => measure())
    if (cardRef.current) ro.observe(cardRef.current)
    for (const gh of [ghostA.current, ghostB.current]) {
      if (gh) gh.querySelectorAll(".rmc-t,.rmc-a,.rmc-gbtn,.rmc-gs,.rmc-syn,.rmc-gframe").forEach((el) => ro.observe(el))
    }
    let alive = true
    const onFonts = () => {
      if (alive) measure()
    }
    if (document.fonts?.ready) document.fonts.ready.then(onFonts)
    document.fonts?.addEventListener("loadingdone", onFonts)
    const st = anim.current
    return () => {
      alive = false
      ro.disconnect()
      document.fonts?.removeEventListener("loadingdone", onFonts)
      mq.removeEventListener("change", onMq)
      if (st.raf) cancelAnimationFrame(st.raf)
      st.raf = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [measure])

  React.useEffect(() => {
    if (!tapped) return
    const onDown = (e: PointerEvent) => {
      if (cardRef.current && !cardRef.current.contains(e.target as Node)) setTapped(false)
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [tapped])

  const go = (d: number) => setIndex((i) => i + d)
  const goTo = (j: number) =>
    setIndex((i) => {
      const cur = ((i % n) + n) % n
      let d = j - cur
      if (d > n / 2) d -= n
      if (d < -n / 2) d += n
      return i + d
    })
  const current = ((index % n) + n) % n
  const stop = (e: React.SyntheticEvent) => e.stopPropagation()

  const statBlock = (s: ReadingStat) => (
    <>
      <span className="rmc-sv">{s.value}</span>
      <span className="rmc-sl">{s.label}</span>
    </>
  )

  return (
    <div
      ref={cardRef}
      className={"rmc-card" + (className ? " " + className : "")}
      style={{ width, height }}
      tabIndex={0}
      role="group"
      aria-roledescription="book card"
      aria-label={author ? `${title}, ${author}` : title}
      data-open={isOpen ? "true" : "false"}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true)
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === "mouse") setHovered(false)
      }}
      onPointerUp={(e) => {
        if (e.pointerType === "mouse") return
        if ((e.target as Element).closest("button")) return
        setTapped((v) => !v)
      }}
      onFocus={(e) => {
        let visible = false
        try {
          visible = (e.target as Element).matches(":focus-visible")
        } catch {
          visible = true
        }
        if (visible) setFocusOpen(true)
      }}
      onBlur={(e) => {
        if (!cardRef.current?.contains(e.relatedTarget as Node)) setFocusOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setFocusOpen(false)
          setTapped(false)
          return
        }
        if (!isOpen || scenes.length <= 1) return
        if (e.key === "ArrowRight") {
          e.preventDefault()
          go(1)
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault()
          go(-1)
        }
      }}
    >
      <style>{css}</style>
      {fontHref ? <link rel="stylesheet" href={fontHref} /> : null}

      {/* Ghost faces: laid out for real, never shown, measured for the morph. */}
      <div ref={ghostA} className="rmc-ghost rmc-ghost-a" aria-hidden="true">
        <div className="rmc-head">
          <div className="rmc-headtxt">
            <span className="rmc-t" style={{ fontSize: 20 }}>
              {title}
            </span>
            <span className="rmc-a">{author}</span>
          </div>
          <span className="rmc-gbtn">{resumeLabel}</span>
        </div>
        <div className="rmc-gstats">
          {stats.map((s, i) => (
            <div key={i} style={{ position: "relative" }}>
              {i > 0 ? (
                <span className="rmc-gdiv" style={{ position: "absolute", left: 0, top: 2, bottom: 2, width: 1 }} />
              ) : null}
              <div className="rmc-gstat">
                <span className="rmc-gs">{statBlock(s)}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
      <div ref={ghostB} className="rmc-ghost rmc-ghost-b" aria-hidden="true">
        <div className="rmc-gframe" />
        <div className="rmc-body">
          <span className="rmc-t" style={{ fontSize: 23 }}>
            {title}
          </span>
          <span className="rmc-a">{author}</span>
          {synopsis ? <p className="rmc-syn">{synopsis}</p> : null}
          <div className="rmc-foot">
            <div className="rmc-gstats">
              {shownStats.map((s, i) => (
                <div key={i} className="rmc-gstat">
                  <span className="rmc-gs">{statBlock(s)}</span>
                </div>
              ))}
            </div>
            <span className="rmc-gbtn">{resumeLabel}</span>
          </div>
        </div>
      </div>

      {/* Live layers. */}
      <div
        className="rmc-frame"
        ref={(el) => {
          live.current.frame = el
        }}
      >
        <div
          className="rmc-pages"
          aria-hidden="true"
          ref={(el) => {
            live.current.pages = el
          }}
        />
        <div
          className="rmc-book-cover"
          ref={(el) => {
            live.current.cover = el
          }}
          style={
            scenes.length === 0
              ? { background: `linear-gradient(160deg, ${accentColor} 0%, color-mix(in srgb, ${accentColor} 45%, #0b1117 55%) 100%)` }
              : undefined
          }
        >
          {scenes.map((sc, j) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={sc.src + j}
              ref={(el) => {
                live.current.slides[j] = el
              }}
              className="rmc-slide"
              src={sc.src}
              alt={j === current ? sc.alt : ""}
              aria-hidden={j === current ? undefined : true}
              width={600}
              height={800}
              loading="eager"
              decoding="async"
              draggable={false}
            />
          ))}
          <div
            className="rmc-scrim"
            ref={(el) => {
              live.current.scrim = el
            }}
          />
          <div className="rmc-spine" aria-hidden="true" />
          {scenes.length > 1 ? (
            <div
              className="rmc-ctl"
              ref={(el) => {
                live.current.ctl = el
              }}
              style={{ opacity: 0 }}
            >
              <button
                type="button"
                data-bottom-accent="off"
                className="rmc-arrow"
                style={{ left: 10 }}
                aria-label="Sebelumnya"
                onClick={() => go(-1)}
                onPointerUp={stop}
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 3.5 5.5 8l4.5 4.5" />
                </svg>
              </button>
              <button
                type="button"
                data-bottom-accent="off"
                className="rmc-arrow"
                style={{ right: 10 }}
                aria-label="Berikutnya"
                onClick={() => go(1)}
                onPointerUp={stop}
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 3.5 10.5 8 6 12.5" />
                </svg>
              </button>
              <div className="rmc-dots">
                {scenes.map((_, j) => (
                  <button
                    key={j}
                    type="button"
                    data-bottom-accent="off"
                    className="rmc-dot"
                    aria-label={`Tampilkan gambar ${j + 1} dari ${n}`}
                    aria-current={j === current ? "true" : "false"}
                    onClick={() => goTo(j)}
                    onPointerUp={stop}
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>

      <div
        className="rmc-live rmc-ink"
        ref={(el) => {
          live.current.title = el
        }}
        style={{ zIndex: 2 }}
      >
        <span className="rmc-inkl">
          <span className="rmc-t" style={{ fontSize: "inherit" }}>
            {title}
          </span>
        </span>
        <span className="rmc-inkd" aria-hidden="true">
          <span className="rmc-t" style={{ fontSize: "inherit" }}>
            {title}
          </span>
        </span>
      </div>
      <div
        className="rmc-live rmc-ink"
        ref={(el) => {
          live.current.author = el
        }}
        style={{ zIndex: 2 }}
      >
        <span className="rmc-inkl">
          <span className="rmc-a" style={{ marginTop: 0 }}>
            {author}
          </span>
        </span>
        <span className="rmc-inkd" aria-hidden="true">
          <span className="rmc-a" style={{ marginTop: 0 }}>
            {author}
          </span>
        </span>
      </div>
      <p
        className="rmc-live rmc-syn"
        ref={(el) => {
          live.current.syn = el
        }}
        style={{ margin: 0, opacity: 0, zIndex: 1 }}
      >
        {synopsis}
      </p>
      {stats.map((s, i) => (
        <div
          key={i}
          className="rmc-live rmc-ink"
          ref={(el) => {
            live.current.stats[i] = el
          }}
          style={{ zIndex: 2 }}
        >
          <span className="rmc-inkl">{statBlock(s)}</span>
          <span className="rmc-inkd" aria-hidden="true">
            {statBlock(s)}
          </span>
        </div>
      ))}
      {stats.slice(1).map((_, i) => (
        <div
          key={i}
          className="rmc-live rmc-div"
          ref={(el) => {
            live.current.dividers[i] = el
          }}
          style={{ width: 1, zIndex: 2 }}
          aria-hidden="true"
        />
      ))}
      <div
        className="rmc-btnshadow"
        ref={(el) => {
          live.current.btnShadow = el
        }}
        aria-hidden="true"
      />
      <button
        type="button"
        data-bottom-accent="off"
        className="rmc-btn"
        disabled={resumeDisabled}
        ref={(el) => {
          live.current.btn = el
        }}
        onClick={() => {
          if (!resumeDisabled && onResume) onResume()
        }}
        onPointerUp={stop}
      >
        <span
          className="rmc-glass"
          ref={(el) => {
            live.current.glass = el
          }}
        />
        <span
          className="rmc-solid"
          ref={(el) => {
            live.current.solid = el
          }}
        />
        <span
          className="rmc-bl rmc-bl-l"
          ref={(el) => {
            live.current.labelL = el
          }}
        >
          {resumeLabel}
        </span>
        <span
          className="rmc-bl rmc-bl-d"
          ref={(el) => {
            live.current.labelD = el
          }}
          aria-hidden="true"
        >
          {resumeLabel}
        </span>
      </button>
    </div>
  )
}
