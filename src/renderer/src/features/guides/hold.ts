import type { Sample } from '../../core/types'
import { lerpSample } from '../../core/stroke'
import type { Pt } from './model'
import { fitEllipse, pathLength, recognizeShape, resample, shapePoints, similarity, type Shape } from './shapes'

// strength is retained for round-tripping older 0.5.0 BWK files only.
export const defaults = { enabled: true, holdMs: 500, strength: 60, minLength: 40, tolerance: 3 }
export type HoldSettings = typeof defaults
export function settings(raw: unknown): HoldSettings {
  const v = (raw ?? {}) as Partial<HoldSettings>
  const num = (key: Exclude<keyof HoldSettings, 'enabled'>, lo: number, hi: number): number => {
    const n = v[key]
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n!))) : defaults[key]
  }
  return {
    enabled: typeof v.enabled === 'boolean' ? v.enabled : defaults.enabled,
    holdMs: num('holdMs', 150, 1500), strength: num('strength', 0, 100),
    minLength: num('minLength', 8, 500), tolerance: num('tolerance', 1, 16)
  }
}

const distance = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y)

/** The anchor stays fixed through jitter. A slow drag eventually leaves it. */
export class HoldTimer {
  private timer?: ReturnType<typeof setTimeout>
  private anchor?: Pt
  private stopped = false
  constructor(private config: HoldSettings, private fire: () => void) {}

  move(p: Pt, zoom: number): boolean {
    if (this.stopped || (this.anchor && distance(this.anchor, p) * zoom <= this.config.tolerance)) return false
    this.anchor = p
    clearTimeout(this.timer)
    this.timer = setTimeout(this.fire, this.config.holdMs)
    return true
  }
  stop(): void {
    this.stopped = true
    clearTimeout(this.timer)
  }
}

function lengths(points: Pt[]): number[] {
  const out = [0]
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + distance(points[i - 1], points[i]))
  return out
}

/** Average locally in document space. Preserve corners with two straight arms. */
export function smoothPath(src: Sample[], strength: number): Sample[] {
  if (!strength || src.length < 3) return src
  const d = lengths(src)
  const total = d[d.length - 1]
  if (!total) return src
  const radius = Math.max(4, Math.min(36, total * 0.055))
  const tip = Math.min(12, total * 0.05)
  let a = 0, b = 0
  return src.map((p, i) => {
    while (d[a] < d[i] - radius) a++
    while (b + 1 < d.length && d[b + 1] <= d[i] + radius) b++
    if (a === i || b === i) return p
    const l = d[i] - d[a], r = d[b] - d[i]
    if (!l || !r) return p
    const sharp = distance(src[a], src[b]) < 0.9 * (l + r)
    if (sharp && distance(src[a], p) > l * 0.96 && distance(p, src[b]) > r * 0.96) return p
    // Multiple symmetric distances avoid amplifying periodic tablet jitter
    // when a single pair happens to land at the opposite phase.
    const span = Math.min(l, r)
    let dx = 0, dy = 0
    for (let j = 1; j <= 6; j++) {
      const delta = span * j / 6
      const left = pointAt(src, d, d[i] - delta)
      const right = pointAt(src, d, d[i] + delta)
      const weight = 7 - j
      dx += weight * (left.x + right.x - 2 * p.x)
      dy += weight * (left.y + right.y - 2 * p.y)
    }
    // Leave the pen's approach and departure tangent intact. Fade in
    // gradually so size/opacity taper and light pressure tips stay natural.
    const u = Math.min(1, Math.max(0, Math.min(d[i], total - d[i]) / tip - 1))
    const k = u * u * (3 - 2 * u) * strength / (100 * 42)
    return { ...p, x: p.x + k * dx, y: p.y + k * dy }
  })
}

function pointAt(src: Sample[], d: number[], at: number): Sample {
  let lo = 0, hi = src.length - 1
  if (at <= 0) return src[0]
  if (at >= d[hi]) return src[hi]
  while (hi > lo + 1) {
    const mid = (lo + hi) >> 1
    if (d[mid] <= at) lo = mid
    else hi = mid
  }
  const f = (at - d[lo]) / (d[hi] - d[lo])
  const s = lerpSample(src[lo], src[hi], f)
  const twist = src[lo].twist
  s.twist = (twist + ((src[hi].twist - twist + 540) % 360 - 180) * f + 360) % 360
  return s
}

/** Rotate closed outlines to the artist's starting point and match traversal direction. */
export function shapeSamples(shape: Shape, src: Sample[]): Sample[] {
  const pts = shapePoints(shape, Math.max(1, pathLength(src) / 4096))
  const d = lengths(src), total = d[d.length - 1]
  if (shape.kind === 'ellipse' || shape.kind === 'rect' || shape.kind === 'polygon') {
    pts.pop()
    let start = 0
    for (let i = 1; i < pts.length; i++) if (distance(pts[i], src[0]) < distance(pts[start], src[0])) start = i
    pts.push(...pts.splice(0, start))
    pts.push(pts[0])
    const next = pointAt(src, d, total * 0.06)
    const j = Math.max(1, Math.round(pts.length * 0.06))
    if (distance(pts[j], next) > distance(pts[pts.length - 1 - j], next)) pts.reverse()
  }
  const dst = lengths(pts)
  return pts.map((p, i) => ({ ...pointAt(src, d, total * dst[i] / (dst[dst.length - 1] || 1)), x: p.x, y: p.y }))
}

export interface Decision { shape: Shape | null; close?: Shape }

/** Fit at a common arc length. Reject loose polygon approximations of curves. */
export function decide(src: Pt[], minimum: number): Decision | null {
  const length = pathLength(src)
  if (length < minimum || !length) return null
  const first = src[0]
  if (!src.some(p => distance(p, first) >= minimum * 0.4)) return null
  const scale = 600 / length
  const pts = resample(src.map(p => ({ x: (p.x - first.x) * scale, y: (p.y - first.y) * scale })), 2.5)
  const end = pts[pts.length - 1]
  const restore = (s: Shape): Shape => {
    // Scale around the origin then translate through each shape's points.
    const out = similarity(s, { x: 0, y: 0 }, 1 / scale, 0)
    const shift = (p: Pt): Pt => ({ x: p.x + first.x, y: p.y + first.y })
    switch (out.kind) {
      case 'line': return { ...out, a: shift(out.a), b: shift(out.b) }
      case 'arc': return { ...out, p0: shift(out.p0), pm: shift(out.pm), p1: shift(out.p1) }
      case 'ellipse': case 'rect': return { ...out, c: shift(out.c) }
      default: return { ...out, pts: out.pts.map(shift) }
    }
  }
  const gap = distance(pts[0], end)
  const shape = recognizeShape(pts)
  const soft = { shape: null }
  if (gap < 95) {
    const el = fitEllipse(pts)
    // Uniform arc-length sampling overweights the flat sides of thin ellipses.
    // Keep the principal axes but also test radii from their projected spans.
    if (el && el.rms >= 0.085) {
      const c = Math.cos(el.rot), s = Math.sin(el.rot)
      const u = pts.map(p => p.x * c + p.y * s)
      const v = pts.map(p => p.y * c - p.x * s)
      const rx = (Math.max(...u) - Math.min(...u)) / 2
      const ry = (Math.max(...v) - Math.min(...v)) / 2
      const x = Math.min(...u) + rx, y = Math.min(...v) + ry
      if (rx > 2 && ry > 2) {
        const rms = Math.sqrt(u.reduce((sum, a, i) =>
          sum + (Math.hypot((a - x) / rx, (v[i] - y) / ry) - 1) ** 2, 0) / pts.length)
        if (rms < el.rms) Object.assign(el, { rx, ry, rms, c: { x: x * c - y * s, y: y * c + x * s } })
      }
    }
    if (el && el.rms < 0.085 && el.ry > 2) {
      let sweep = 0
      for (let i = 1; i < pts.length; i++) {
        const angle = (p: Pt): number => Math.atan2(p.y - el.c.y, p.x - el.c.x)
        const a = angle(pts[i]) - angle(pts[i - 1])
        sweep += Math.atan2(Math.sin(a), Math.cos(a))
      }
      const ellipse = restore({ kind: 'ellipse', ...el })
      if (Math.abs(sweep) > Math.PI * 2.25) return soft
      if (Math.abs(sweep) >= Math.PI * 1.94 && gap < 45) return { shape: ellipse }
      return { shape: shape?.kind === 'arc' ? restore(shape) : null, close: ellipse }
    }
    if (gap > 22 || shape?.kind === 'ellipse') return soft
  }
  if (!shape) return soft
  if (shape.kind === 'line' && gap < 560) return soft
  if (shape.kind === 'arc' && gap < 95) return soft
  if (shape.kind === 'polyline' || shape.kind === 'polygon') {
    const outline = shapePoints(shape, 2)
    if (pts.some(p => !outline.some(q => distance(p, q) < 6))) return soft
  }
  return { shape: restore(shape) }
}
