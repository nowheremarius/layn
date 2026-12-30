import { hsvToRgb } from '../app/state'
const clamp = (v: number) => Math.min(1, Math.max(0, v))
export function geometry() {
  const pref = localStorage.getItem('layn.picker')
  return pref === 'disc' || pref === 'triangle' ? pref : 'square'
}
export function position(s: number, v: number, shape = geometry()) {
  let x = s * 2 - 1,
    y = 1 - 2 * v
  if (shape === 'triangle') x *= v
  if (shape === 'disc') {
    const k = Math.max(Math.abs(x), Math.abs(y)) / (Math.hypot(x, y) || 1)
    x *= k
    y *= k
  }
  return { x, y }
}
export function sample(x: number, y: number, shape = geometry()) {
  if (shape === 'disc') {
    const k = Math.min(1, Math.hypot(x, y)) / (Math.max(Math.abs(x), Math.abs(y)) || 1)
    x *= k
    y *= k
  }
  const v = clamp((1 - y) * 0.5)
  if (shape === 'triangle') x /= Math.max(0.00001, v)
  return { s: clamp(0.5 + x * 0.5), v }
}
export function field(x: number, y: number, h: number, shape: ReturnType<typeof geometry>) {
  if (Math.max(Math.abs(x), Math.abs(y)) > 1) return null
  if (shape === 'disc' && x * x + y * y > 1) return null
  if (shape === 'triangle' && Math.abs(x) > (1 - y) * 0.5) return null
  return hsvToRgb({ h, ...sample(x, y, shape) })
}
