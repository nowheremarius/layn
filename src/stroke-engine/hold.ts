import type { Sample } from './types'
import { lerpSample } from './stroke'
import type { Pt } from './types'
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
    holdMs: num('holdMs', 150, 1500),
    strength: num('strength', 0, 100),
    minLength: num('minLength', 8, 500),
    tolerance: num('tolerance', 1, 16)
  }
}

const distance = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y)

function lengths(points: Pt[]): number[] {
  const out = [0]
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + distance(points[i - 1], points[i]))
  return out
}

/** Arc-distance quadratic fit. A linear average shrinks circles. Signed outer
 * weights preserve quadratic curvature; hard turns split the fitting window. */
export function smoothPath(src: Sample[], strength: number): Sample[] {
  if (!strength || src.length < 3) return src
  const d = lengths(src),
    total = d[d.length - 1]
  if (!total) return src
  const radius = Math.min(84, total * 0.09)
  const corners = [0]
  // Monotone cursors avoid allocating interpolated samples per neighbour.
  let left = 0,
    right = 0
  for (let i = 1; i < src.length - 1; i++) {
    const arm = Math.min(18, radius * 0.55)
    while (left < i - 1 && d[left + 1] <= d[i] - arm) left++
    right = Math.max(i + 1, right)
    while (right < src.length - 1 && d[right] < d[i] + arm) right++
    const a = src[left],
      b = src[i],
      c = src[right]
    const u = distance(a, b),
      v = distance(b, c)
    if (u < 1e-6 || v < 1e-6) continue
    const cos = ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y)) / (u * v)
    if (cos < 0.6 && u > 0.94 * (d[i] - d[left]) && v > 0.94 * (d[right] - d[i])) corners.push(i)
  }
  corners.push(src.length - 1)
  const cursors = new Uint32Array(13)
  let section = 1
  return src.map((p, i) => {
    if (i > corners[section]) section++
    const room = Math.min(d[i] - d[corners[section - 1]], d[corners[section]] - d[i])
    const span = Math.min(radius, room)
    if (span < 0.001 || i === 1 || i === src.length - 2) return p
    let x = 0,
      y = 0
    for (let j = -6; j <= 6; j++) {
      const at = d[i] + (span * j) / 6
      let k = cursors[j + 6]
      while (k > 0 && d[k] > at) k--
      while (k < src.length - 2 && d[k + 1] < at) k++
      cursors[j + 6] = k
      const a = src[k],
        b = src[k + 1]
      const f = (at - d[k]) / (d[k + 1] - d[k] || 1)
      const weight = 25 - j * j
      x += weight * (a.x - p.x + (b.x - a.x) * f)
      y += weight * (a.y - p.y + (b.y - a.y) * f)
    }
    const gain = (Math.min(1, room / Math.min(12, radius)) * strength) / 14300
    return { ...p, x: p.x + x * gain, y: p.y + y * gain }
  })
}

function pointAt(src: Sample[], d: number[], at: number): Sample {
  let lo = 0,
    hi = src.length - 1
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
  s.twist = (twist + (((src[hi].twist - twist + 540) % 360) - 180) * f + 360) % 360
  return s
}

/** Rotate closed outlines to the artist's starting point and match traversal direction. */
export function shapeSamples(shape: Shape, src: Sample[]): Sample[] {
  const pts = shapePoints(shape, Math.max(1, pathLength(src) / 4096))
  const d = lengths(src),
    total = d[d.length - 1]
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
  return pts.map((p, i) => ({ ...pointAt(src, d, (total * dst[i]) / (dst[dst.length - 1] || 1)), x: p.x, y: p.y }))
}

export interface Decision {
  shape: Shape | null
  close?: Shape
}

/** Fit at a common arc length. Reject loose polygon approximations of curves. */
export function decide(src: Pt[], minimum: number): Decision | null {
  const length = pathLength(src)
  if (length < minimum || !length) return null
  const first = src[0]
  if (!src.some((p) => distance(p, first) >= minimum * 0.4)) return null
  const scale = 600 / length
  const pts = resample(
    src.map((p) => ({ x: (p.x - first.x) * scale, y: (p.y - first.y) * scale })),
    2.5
  )
  const end = pts[pts.length - 1]
  const restore = (s: Shape): Shape => {
    // Scale around the origin then translate through each shape's points.
    const out = similarity(s, { x: 0, y: 0 }, 1 / scale, 0)
    const shift = (p: Pt): Pt => ({ x: p.x + first.x, y: p.y + first.y })
    switch (out.kind) {
      case 'line':
        return { ...out, a: shift(out.a), b: shift(out.b) }
      case 'arc':
        return { ...out, p0: shift(out.p0), pm: shift(out.pm), p1: shift(out.p1) }
      case 'ellipse':
      case 'rect':
        return { ...out, c: shift(out.c) }
      default:
        return { ...out, pts: out.pts.map(shift) }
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
      const c = Math.cos(el.rot),
        s = Math.sin(el.rot)
      const u = pts.map((p) => p.x * c + p.y * s)
      const v = pts.map((p) => p.y * c - p.x * s)
      const rx = (Math.max(...u) - Math.min(...u)) / 2
      const ry = (Math.max(...v) - Math.min(...v)) / 2
      const x = Math.min(...u) + rx,
        y = Math.min(...v) + ry
      if (rx > 2 && ry > 2) {
        const rms = Math.sqrt(
          u.reduce((sum, a, i) => sum + (Math.hypot((a - x) / rx, (v[i] - y) / ry) - 1) ** 2, 0) / pts.length
        )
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
    if (pts.some((p) => !outline.some((q) => distance(p, q) < 6))) return soft
  }
  return { shape: restore(shape) }
}
