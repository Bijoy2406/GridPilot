import * as THREE from 'three'
import type { Frame } from './geometry'
import type { ScenePalette } from './palette'

// Small canvas textures drawn at runtime (no image files): facade window bands, a window mask for glow,
// football-pitch and court markings. Browser only (needs a 2D canvas).

/** Width (m) of one facade bay; one window per bay. Floor height comes from the data (3.5 m). */
export const BAY_M = 3.2

function canvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  const ctx = el.getContext('2d')
  if (!ctx) throw new Error('2D canvas is not available')
  return [el, ctx]
}

function finish(el: HTMLCanvasElement, srgb: boolean, repeat: boolean): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(el)
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  if (repeat) tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

export type FacadeStyle = 'band' | 'glass'

/** Window rectangle of one bay, in a 64 x 64 canvas (x0, y0, x1, y1). */
function windowRect(style: FacadeStyle): [number, number, number, number] {
  return style === 'glass' ? [3, 10, 61, 56] : [7, 20, 57, 50]
}

/**
 * One facade bay (repeats every BAY_M across and every floor up). Drawn as wall = white and glass = a grey-blue
 * so the material colour (cream walls) tints both. Side-wall UVs of ExtrudeGeometry are in metres, so the caller
 * sets repeat = (1 / BAY_M, 1 / floorHeight).
 */
export function facadeTexture(palette: ScenePalette, style: FacadeStyle): THREE.CanvasTexture {
  const [el, ctx] = canvas(64, 64)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, 64, 64)
  const [x0, y0, x1, y1] = windowRect(style)
  ctx.fillStyle = palette.glass
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
  // Mullion and a lighter sill line give the glass some depth when seen up close.
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.fillRect(31, y0, 2, y1 - y0)
  ctx.fillStyle = 'rgba(0,0,0,0.12)'
  ctx.fillRect(x0, y1 - 3, x1 - x0, 3)
  return finish(el, true, true)
}

/** White where the windows are, black elsewhere: used as an emissive map so only windows glow. */
export function windowMaskTexture(style: FacadeStyle): THREE.CanvasTexture {
  const [el, ctx] = canvas(64, 64)
  ctx.fillStyle = '#000000'
  ctx.fillRect(0, 0, 64, 64)
  const [x0, y0, x1, y1] = windowRect(style)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
  return finish(el, false, true)
}

/** Sets the repeat so a shared facade texture shows one bay per BAY_M and one band per floor. */
export function facadeRepeat(tex: THREE.Texture, floorHeightM: number): THREE.Texture {
  const t = tex.clone()
  t.repeat.set(1 / BAY_M, 1 / floorHeightM)
  // ExtrudeGeometry side UV v = 1 - depth; shift so bands line up with floor slabs from the ground.
  t.offset.set(0, -1 / floorHeightM)
  t.needsUpdate = true
  return t
}

const PX_PER_M = 6

/** Football pitch with mowing stripes and standard markings, scaled to fit the field frame. */
export function pitchTexture(frame: Frame, palette: ScenePalette): THREE.CanvasTexture {
  const w = Math.round(frame.width * PX_PER_M)
  const h = Math.round(frame.length * PX_PER_M)
  const [el, ctx] = canvas(w, h)
  const stripes = 14
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? palette.field : palette.fieldStripe
    ctx.fillRect(0, (i * h) / stripes, w, h / stripes + 1)
  }
  // Markings in metres: a pitch inset 6% from the grass edge, proportions of a 105 x 68 m pitch.
  ctx.save()
  ctx.scale(PX_PER_M, PX_PER_M)
  const len = frame.length * 0.9
  const wid = Math.min(frame.width * 0.9, len * 0.66)
  const ox = (frame.width - wid) / 2
  const oy = (frame.length - len) / 2
  const k = len / 105
  ctx.strokeStyle = palette.fieldLine
  ctx.lineWidth = Math.max(0.35, 0.12 * len / 20)
  ctx.globalAlpha = 0.9
  ctx.strokeRect(ox, oy, wid, len)
  ctx.beginPath()
  ctx.moveTo(ox, oy + len / 2)
  ctx.lineTo(ox + wid, oy + len / 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(ox + wid / 2, oy + len / 2, 9.15 * k, 0, Math.PI * 2)
  ctx.stroke()
  for (const end of [0, 1]) {
    const box = (bw: number, bd: number) => {
      const y = end === 0 ? oy : oy + len - bd * k
      ctx.strokeRect(ox + (wid - bw * k) / 2, y, bw * k, bd * k)
    }
    box(40.3, 16.5)
    box(18.3, 5.5)
    ctx.beginPath()
    const spotY = end === 0 ? oy + 11 * k : oy + len - 11 * k
    ctx.arc(ox + wid / 2, spotY, 0.4, 0, Math.PI * 2)
    ctx.fillStyle = palette.fieldLine
    ctx.fill()
  }
  ctx.restore()
  return finish(el, true, false)
}

/** Hard court with basketball markings (court frame length along the canvas height). */
export function courtTexture(frame: Frame, surface: string, palette: ScenePalette): THREE.CanvasTexture {
  const w = Math.max(16, Math.round(frame.width * PX_PER_M))
  const h = Math.max(16, Math.round(frame.length * PX_PER_M))
  const [el, ctx] = canvas(w, h)
  ctx.fillStyle = surface
  ctx.fillRect(0, 0, w, h)
  ctx.save()
  ctx.scale(PX_PER_M, PX_PER_M)
  const m = 1
  const wid = frame.width - 2 * m
  const len = frame.length - 2 * m
  ctx.strokeStyle = palette.courtLine
  ctx.lineWidth = 0.18
  ctx.strokeRect(m, m, wid, len)
  ctx.beginPath()
  ctx.moveTo(m, m + len / 2)
  ctx.lineTo(m + wid, m + len / 2)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(m + wid / 2, m + len / 2, Math.min(1.8, wid / 6), 0, Math.PI * 2)
  ctx.stroke()
  const key = Math.min(4.9, wid * 0.33)
  for (const end of [0, 1]) {
    const depth = Math.min(5.8, len * 0.2)
    const y = end === 0 ? m : m + len - depth
    ctx.strokeRect(m + (wid - key) / 2, y, key, depth)
    ctx.beginPath()
    const cy = end === 0 ? m + 1.6 : m + len - 1.6
    const r = Math.min(6.75, wid / 2 - 0.4)
    if (end === 0) ctx.arc(m + wid / 2, cy, r, 0, Math.PI)
    else ctx.arc(m + wid / 2, cy, r, Math.PI, Math.PI * 2)
    ctx.stroke()
  }
  ctx.restore()
  return finish(el, true, false)
}
