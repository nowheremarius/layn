export type XY = { x: number; y: number }
export interface Knot extends XY {
  pressure: number
  width: number
}
export interface Line {
  points: Knot[]
  color: string
  opacity: number
  size: number
  response: number
  roundness: number
  angle: number
  start: number
  end: number
  taper: number
  smooth: number
  brush: string
  linear?: boolean
}
export const distance = (a: XY, b: XY) => Math.hypot(a.x - b.x, a.y - b.y)
const lerp = (x: number, y: number, t: number) => x + (y - x) * t
export function mix(a: Knot, b: Knot, t: number): Knot {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    pressure: lerp(a.pressure, b.pressure, t),
    width: lerp(a.width, b.width, t)
  }
}
export function project(p: XY, a: XY, b: XY) {
  const x = b.x - a.x,
    y = b.y - a.y
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x * x + y * y || 1)))
  return { t, d: Math.hypot(p.x - a.x - x * t, p.y - a.y - y * t) }
}
// Reduce redundant input without throwing away pressure peaks or either tip.
export function reduce(points: Knot[], tolerance: number) {
  if (points.length < 3) return points
  const keep = new Set([0, points.length - 1]),
    stack = [[0, points.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    let max = 1,
      index = -1
    for (let j = a + 1; j < b; j++) {
      const p = points[j],
        { d, t } = project(p, points[a], points[b])
      const error = Math.max(
        d / tolerance,
        Math.abs(p.pressure - lerp(points[a].pressure, points[b].pressure, t)) / 0.065
      )
      if (error > max) {
        max = error
        index = j
      }
    }
    if (index > 0) {
      if (b - a > 512) index = (a + b) >> 1
      keep.add(index)
      stack.push([a, index], [index, b])
    }
  }
  return points.filter((_, i) => keep.has(i))
}
export function controls(line: Line) {
  let ps = line.points
  if (!line.smooth) return ps
  for (let j = 0; j < 4; j++)
    ps = ps.map((p, i) => {
      if (!i || i === ps.length - 1) return p
      const a = ps[i - 1],
        b = ps[i + 1],
        da = distance(a, p),
        db = distance(b, p)
      const q = mix(a, b, da / (da + db || 1))
      const gain = 0.56 * line.smooth * Math.min(1, (line.size * 1.5) / (distance(q, p) || 1))
      return { ...p, x: lerp(p.x, q.x, gain), y: lerp(p.y, q.y, gain) }
    })
  return ps
}
export type Vertex = Knot & { at: number; r: number }
const cache = new WeakMap<Line, Vertex[]>()
export function trace(line: Line) {
  const saved = cache.get(line)
  if (saved) return saved
  const ps = controls(line),
    steps: Vertex[] = []
  let length = 0
  function push(p: Knot, at: number) {
    if (steps.length) length += distance(p, steps[steps.length - 1])
    steps.push({ ...p, at, r: length })
  }
  push(ps[0], 0)
  for (let i = 1; i < ps.length; i++) {
    const a = ps[i - 1],
      b = ps[i],
      prev = ps[i - 2] ?? a,
      next = ps[i + 1] ?? b
    const span = distance(a, b)
    const straight = ps.length === 2 && !line.start && !line.end
    const count = line.linear || straight ? 1 : Math.max(3, Math.min(64, Math.ceil(span / 4)))
    const u = span / (span + distance(a, prev) || 1),
      v = span / (span + distance(b, next) || 1)
    for (let j = 1; j <= count; j++) {
      const t = j / count,
        p = mix(a, b, t)
      if (!line.linear)
        for (const k of ['x', 'y'] as const) {
          p[k] =
            lerp(a[k], b[k], t * t * (3 - 2 * t)) +
            t * (1 - t) * ((1 - t) * u * (b[k] - prev[k]) - t * v * (next[k] - a[k]))
        }
      push(p, i - 1 + t)
    }
  }
  for (const p of steps) {
    const f = length ? p.r / length : 0.5
    const fade = Math.min(1, line.start ? f / line.start : 1, line.end ? (1 - f) / line.end : 1)
    p.r = Math.max(
      0.002,
      line.size * 0.5 * p.width * lerp(1, p.pressure, line.response) * lerp(1, fade * fade * (3 - 2 * fade), line.taper)
    )
  }
  cache.set(line, steps)
  return steps
}
const num = (x: number) => String(Math.round(x * 1000) / 1000)
const paths = new WeakMap<Line, string>()
// Sweep an elliptical nib. Consistent winding keeps crossing strokes solid.
export function outline(line: Line) {
  const saved = paths.get(line)
  if (saved) return saved
  const v = trace(line),
    a = (line.angle * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  const xy = (p: Vertex, x: number, y: number) =>
    num(p.x + p.r * (c * x - s * y * line.roundness)) + ' ' + num(p.y + p.r * (s * x + c * y * line.roundness))
  const disk = (p: Vertex) => {
    const k = 0.55228475
    return (
      'M' +
      xy(p, 1, 0) +
      'C' +
      xy(p, 1, k) +
      ' ' +
      xy(p, k, 1) +
      ' ' +
      xy(p, 0, 1) +
      'C' +
      xy(p, -k, 1) +
      ' ' +
      xy(p, -1, k) +
      ' ' +
      xy(p, -1, 0) +
      'C' +
      xy(p, -1, -k) +
      ' ' +
      xy(p, -k, -1) +
      ' ' +
      xy(p, 0, -1) +
      'C' +
      xy(p, k, -1) +
      ' ' +
      xy(p, 1, -k) +
      ' ' +
      xy(p, 1, 0) +
      'Z'
    )
  }
  let d = disk(v[0])
  for (let i = 1; i < v.length; i++) {
    const p = v[i - 1],
      q = v[i],
      dx = q.x - p.x,
      dy = q.y - p.y
    const ang = Math.atan2((dy * c - dx * s) / line.roundness, dx * c + dy * s)
    const x = Math.sin(ang),
      y = -Math.cos(ang)
    d += 'M' + xy(p, x, y) + 'L' + xy(q, x, y) + 'L' + xy(q, -x, -y) + 'L' + xy(p, -x, -y) + 'Z' + disk(q)
  }
  paths.set(line, d)
  return d
}
export function hit(lines: Line[], p: XY, slop: number) {
  let best: { line: number; at: number; d: number } | undefined
  for (let l = lines.length - 1; l >= 0; l--) {
    const v = trace(lines[l])
    for (let i = 0; i < v.length; i++) {
      const a = v[Math.max(0, i - 1)],
        b = v[i],
        { t, d } = project(p, a, b)
      if (d <= slop + lerp(a.r, b.r, t) && (!best || d < best.d)) best = { line: l, at: lerp(a.at, b.at, t), d }
    }
  }
  return best
}
function crossing(a: XY, b: XY, c: XY, d: XY) {
  const x = b.x - a.x,
    y = b.y - a.y,
    u = d.x - c.x,
    v = d.y - c.y
  const det = x * v - y * u
  if (Math.abs(det) < 1e-9) return
  const t = ((c.x - a.x) * v - (c.y - a.y) * u) / det
  const k = ((c.x - a.x) * y - (c.y - a.y) * x) / det
  if (t >= -1e-8 && t <= 1 + 1e-8 && k >= -1e-8 && k <= 1 + 1e-8) return Math.max(0, Math.min(1, t))
}
export function cut(lines: Line[], index: number, at: number) {
  const line = lines[index],
    v = trace(line)
  let lo = 0,
    hi = v.length - 1
  for (let l = 0; l < lines.length; l++) {
    const w = trace(lines[l])
    for (let i = 1; i < v.length; i++) {
      const a = v[i - 1],
        b = v[i]
      for (let j = 1; j < w.length; j++) {
        if (index === l && Math.abs(i - j) <= 1) continue
        const c = w[j - 1],
          d = w[j]
        if (
          Math.min(a.x, b.x) > Math.max(c.x, d.x) ||
          Math.min(c.x, d.x) > Math.max(a.x, b.x) ||
          Math.min(a.y, b.y) > Math.max(c.y, d.y) ||
          Math.min(c.y, d.y) > Math.max(a.y, b.y)
        )
          continue
        const t = crossing(a, b, c, d)
        if (t === undefined) continue
        const u = i - 1 + t
        if (lerp(a.at, b.at, t) < at - 1e-6) lo = Math.max(lo, u)
        else hi = Math.min(hi, u)
      }
    }
  }
  const fragments: Line[] = []
  const knot = (n: number) => {
    const p = v[Math.floor(n)],
      q = v[Math.ceil(n)],
      t = n % 1
    const k = mix(p, q, t)
    k.width = (2 * lerp(p.r, q.r, t)) / line.size / Math.max(0.001, lerp(1, k.pressure, line.response))
    return k
  }
  function piece(start: number, end: number) {
    if (end - start < 0.0001) return
    const points = [knot(start)]
    for (let i = Math.floor(start) + 1; i < end; i++) points.push(knot(i))
    points.push(knot(end))
    fragments.push({ ...line, linear: true, smooth: 0, start: 0, end: 0, points })
  }
  piece(0, lo)
  piece(hi, v.length - 1)
  return [...lines.slice(0, index), ...fragments, ...lines.slice(index + 1)]
}
export type Tip = { line: number; end: boolean }
export function join(lines: Line[], a: Tip, b: Tip) {
  const first = lines[a.line],
    last = lines[b.line]
  if (first === last) {
    if (a.end === b.end || first.points.length < 3) return lines
    return lines.map((l) =>
      l !== first ? l : { ...first, start: 0, end: 0, points: [...first.points, { ...first.points[0] }] }
    )
  }
  const ps = a.end ? first.points : [...first.points].reverse()
  const qs = b.end ? [...last.points].reverse() : last.points
  const points = ps.concat(qs.map((q) => ({ ...q, width: (q.width * last.size) / first.size })))
  return lines
    .map((l) =>
      l !== first ? l : { ...first, points, start: a.end ? first.start : first.end, end: b.end ? last.start : last.end }
    )
    .filter((l) => l !== last)
}
export function closeGaps(lines: Line[], gap: number) {
  const limit = lines.length * 2
  for (let step = 0; step < limit; step++) {
    let pair: [Tip, Tip] | undefined,
      nearest = gap
    const tips = lines.flatMap((l, line) =>
      distance(l.points[0], l.points[l.points.length - 1]) < 1e-6
        ? []
        : [
            { line, end: false, p: l.points[0] },
            { line, end: true, p: l.points[l.points.length - 1] }
          ]
    )
    for (let i = 0; i < tips.length; i++)
      for (let j = i + 1; j < tips.length; j++) {
        const a = tips[i],
          b = tips[j],
          d = distance(a.p, b.p)
        if (
          a.line === b.line &&
          (lines[a.line].points.length < 3 || !lines[a.line].points.some((p) => distance(p, a.p) > d * 2))
        )
          continue
        if (d <= nearest) {
          nearest = d
          pair = [a, b]
        }
      }
    if (!pair) break
    lines = join(lines, ...pair)
  }
  return lines
}
