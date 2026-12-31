import { converter, formatHex, inGamut, differenceEuclidean } from 'culori'
import { hsvToHex, hexToHsv, type HSV } from './colorMath'
export const lch = converter('oklch')
const inside = inGamut('rgb')
export function limit(l: number, h: number) {
  if (l <= 0 || l >= 1) return 0
  let lo = 0,
    hi = 0.42
  for (let i = 0; i < 12; i++) {
    const c = (lo + hi) / 2
    if (inside({ mode: 'oklch', l, c, h })) lo = c
    else hi = c
  }
  return lo
}
export const ink = (l: number, c: number, h: number) =>
  formatHex({ mode: 'oklch', l, c: Math.min(c, limit(l, h)), h })
export function harmony(hex: string, scheme: number) {
  const { l, c, h = 0 } = lch(hex)!
  const angles = [
    [0, 180],
    [0, 120, 240],
    [0, 90, 180, 270],
    [-50, -25, 0, 25, 50],
    [0, 150, 210]
  ][scheme]
  if (!angles) return [0.22, 0.36, 0.5, 0.64, 0.78, 0.92].map((v) => ink(v, c, h))
  return angles.map((a) => ink(l, c, h + a))
}
export function snap(colors: string[]) {
  const delta = differenceEuclidean('oklab')
  const candidates = colors.map((hex) => ({ lab: lch(hex)!, value: hexToHsv(hex)! }))
  return (c: HSV) => {
    const sample = lch(hsvToHex(c))!
    let best = c,
      d = Infinity
    for (const p of candidates) {
      const dist = delta(sample, p.lab)
      if (dist < d) {
        best = p.value
        d = dist
      }
    }
    return { ...best }
  }
}
