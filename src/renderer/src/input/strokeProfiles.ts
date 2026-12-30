import { modes, type Mode, type Options, type HoldMode } from '../../../stroke-engine'
import type { BrushPreset } from '../core/brush'
import type { SmoothingSettings } from '../core/smoothing'

export type Profile = { id: string; name: string; mode: Mode; amount: number; radius: number }
export interface StrokePrefs {
  mode: Mode
  hold: HoldMode
  profiles: Profile[]
  mouse: string
  pen: string
  liveEnabled?: boolean
  finalAmount?: number
  devices: boolean
}
export function defaults(): StrokePrefs {
  return { mode: 'Custom', hold: 'both', profiles: [], mouse: '', pen: '', devices: false }
}
export function sanitize(v: StrokePrefs): StrokePrefs {
  const clean = defaults()
  if (!v) return clean
  if (modes.includes(v.mode)) clean.mode = v.mode
  if (['off', 'both', 'curve', 'shape'].includes(v.hold)) clean.hold = v.hold
  if (Array.isArray(v.profiles))
    clean.profiles = v.profiles.filter(
      (p) =>
        p &&
        typeof p.id === 'string' &&
        typeof p.name === 'string' &&
        modes.includes(p.mode) &&
        Number.isFinite(p.amount) &&
        p.amount >= 0 &&
        p.amount <= 1 &&
        Number.isFinite(p.radius) &&
        p.radius >= 1 &&
        p.radius <= 100
    )
  for (const key of ['mouse', 'pen'] as const) if (clean.profiles.some((p) => p.id === v[key])) clean[key] = v[key]
  if (v.liveEnabled === false) clean.liveEnabled = false
  if (typeof v.finalAmount === 'number' && v.finalAmount >= 0 && v.finalAmount <= 1) clean.finalAmount = v.finalAmount
  clean.devices = v.devices === true
  return clean
}
export function resolveStroke(
  v: StrokePrefs,
  brush: BrushPreset,
  s: SmoothingSettings,
  type?: string,
  zoom = 1
): Options {
  const profile =
    v.devices && (type === 'mouse' || type === 'pen') ? v.profiles.find((p) => p.id === v[type]) : undefined
  return {
    ...s,
    ...brush.stab,
    profile: profile?.mode ?? v.mode,
    amount: profile?.amount ?? s.amount,
    lazyRadius: profile?.radius ?? s.lazyRadius,
    liveEnabled: v.liveEnabled,
    finalAmount: v.finalAmount,
    hold: v.hold,
    zoom
  }
}
