import { useEffect, useRef } from 'react'

// Particle rain for the campus sky: short streaks of varied length, brightness and speed at a slight wind angle,
// drawn on a 2D canvas. 'back' is fine, distant rain behind the campus; 'front' is a few larger drops over it.
// Stops (and keeps its last frame) while paused; draws one still frame under reduced motion.

export interface RainCanvasProps { layer: 'back' | 'front'; paused: boolean; low: boolean }

interface Drop { x: number; y: number; len: number; speed: number; alpha: number }

const WIND = 0.16 // horizontal drift per unit of fall: drops lean slightly to the left as they fall

/** Small seeded generator, so the rain looks the same on every load. */
function random(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeDrops(w: number, h: number, layer: 'back' | 'front', low: boolean): Drop[] {
  const rnd = random(layer === 'back' ? 7 : 13)
  const perPx = layer === 'back' ? 1 / 2600 : 1 / 11000
  const n = Math.round(w * h * perPx * (low ? 0.45 : 1))
  return Array.from({ length: n }, () => {
    const depth = rnd()
    return layer === 'back'
      ? { x: rnd() * w, y: rnd() * h, len: 7 + depth * 10, speed: 520 + depth * 380, alpha: 0.12 + depth * 0.22 }
      : { x: rnd() * w, y: rnd() * h, len: 16 + depth * 14, speed: 950 + depth * 500, alpha: 0.18 + depth * 0.2 }
  })
}

export default function RainCanvas({ layer, paused, low }: RainCanvasProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const state = useRef<{ drops: Drop[]; w: number; h: number } | null>(null)
  const pausedRef = useRef(paused)
  const wake = useRef<() => void>(() => {})
  useEffect(() => { pausedRef.current = paused; if (!paused) wake.current() }, [paused])

  useEffect(() => {
    const el = canvas.current
    const ctx = el?.getContext('2d')
    if (!el || !ctx) return undefined
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    let raf = 0
    let last = 0

    const draw = () => {
      const s = state.current
      if (!s) return
      ctx.clearRect(0, 0, s.w, s.h)
      ctx.lineCap = 'round'
      ctx.lineWidth = layer === 'back' ? 1 : 1.5
      for (const d of s.drops) {
        ctx.strokeStyle = `rgba(214, 226, 242, ${d.alpha})`
        ctx.beginPath()
        ctx.moveTo(d.x, d.y)
        ctx.lineTo(d.x - d.len * WIND, d.y + d.len)
        ctx.stroke()
      }
    }
    const resize = () => {
      const w = Math.max(1, el.clientWidth)
      const h = Math.max(1, el.clientHeight)
      el.width = w
      el.height = h
      state.current = { drops: makeDrops(w, h, layer, low), w, h }
      draw()
    }
    const frame = (now: number) => {
      raf = 0
      const s = state.current
      if (!s || pausedRef.current) { last = 0; return }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0
      last = now
      for (const d of s.drops) {
        d.y += d.speed * dt
        d.x -= d.speed * dt * WIND
        if (d.y > s.h) { d.y = -d.len - Math.random() * 40; d.x = Math.random() * (s.w + s.h * WIND) }
        if (d.x < -20) d.x += s.w + 20
      }
      draw()
      raf = requestAnimationFrame(frame)
    }
    wake.current = () => { if (!raf && !reduced) raf = requestAnimationFrame(frame) }

    resize()
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(resize)
    ro?.observe(el)
    if (!pausedRef.current) wake.current()
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); wake.current = () => {} }
  }, [layer, low])

  return <canvas ref={canvas} className={`sky-rain-canvas sky-rain-canvas--${layer}`} aria-hidden="true" />
}
