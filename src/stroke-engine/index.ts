import type { Sample } from './types'
import { InputStabilizer, type StabilizerSettings } from './stabilizer'
import { decide, smoothPath, shapeSamples } from './hold'
import type { Shape } from './shapes'
export type { Sample } from './types'
export { decide, shapeSamples }

export const modes = [
  'Raw',
  'Responsive',
  'Balanced',
  'Adaptive',
  'Stabilized',
  'Precision',
  'Intensive',
  'Custom'
] as const
export type Mode = (typeof modes)[number]
export type HoldMode = 'off' | 'curve' | 'shape' | 'both'
export interface Options extends StabilizerSettings {
  liveEnabled?:boolean
  finalAmount?:number
  profile?: Mode
  zoom?: number
  hold?: HoldMode
  delay?: number
  tolerance?: number
  minimum?: number
}
const scale: Record<Mode, number> = {
  Raw: 0,
  Responsive: 0.38,
  Balanced: 0.78,
  Adaptive: 0.92,
  Stabilized: 1,
  Precision: 0.55,
  Intensive: 1,
  Custom: 1
}
const distance = (a: Sample, b: Sample) => Math.hypot(a.x - b.x, a.y - b.y)
const clamp = (v: number) => Math.min(1, Math.max(0, v))

/** One instance per contact. All times come from the caller. */
export class StrokeSession {
  readonly raw: Sample[] = []
  readonly live: Sample[] = []
  readonly options: Readonly<Options>
  private filter: InputStabilizer
  private anchor?: Sample
  private closed = false
  private selected?: Sample[]
  private result?: Sample[]
  private zoom: number
  private strength: number
  private finalStrength:number
  private profile: Mode

  constructor(options: Options) {
    this.profile = options.profile ?? 'Custom'
    this.zoom = Math.max(0.001, options.zoom || 1)
    const amount = this.profile === 'Raw' ? 0 : clamp(options.amount)
    this.options = Object.freeze({ ...options, amount })
    this.strength = amount * scale[this.profile]
    this.finalStrength=this.profile==='Raw'?0:clamp(options.finalAmount??amount)*scale[this.profile]
    const lazy = this.profile === 'Stabilized' || options.mode === 'lazy'
    this.filter = new InputStabilizer({
      ...options,
      mode: lazy ? 'lazy' : 'exp',
      lazyRadius: options.lazyRadius / this.zoom,
      amount: lazy ? amount : Math.min(0.87, this.strength * 0.87)
    })
  }

  begin(first: Sample) {
    if (this.raw.length || this.closed) throw Error('Stroke already started')
    return this.append(first)
  }
  push(batch: readonly Sample[]) {
    const from = this.live.length
    for (const s of batch) this.append(s)
    return this.live.slice(from)
  }
  append(input: Sample): Sample | undefined {
    if (this.closed || !Number.isFinite(input.x) || !Number.isFinite(input.y)) return
    const last = this.raw.at(-1)
    const s = {
      ...input,
      tiltX: Number.isFinite(input.tiltX) ? Math.max(-90, Math.min(90, input.tiltX)) : (last?.tiltX ?? 0),
      tiltY: Number.isFinite(input.tiltY) ? Math.max(-90, Math.min(90, input.tiltY)) : (last?.tiltY ?? 0),
      twist: Number.isFinite(input.twist) ? input.twist : (last?.twist ?? 0),
      t: Math.max(last?.t ?? 0, Number.isFinite(input.t) ? input.t : (last?.t ?? 0)),
      pressure: Number.isFinite(input.pressure) ? clamp(input.pressure) : (last?.pressure ?? 1)
    }
    if (
      last &&
      s.t === last.t &&
      !distance(s, last) &&
      s.pressure === last.pressure &&
      s.twist === last.twist &&
      s.tiltX === last.tiltX &&
      s.tiltY === last.tiltY
    )
      return
    if (!this.anchor || distance(s, this.anchor) * this.zoom > (this.options.tolerance ?? 3)) {
      this.anchor = s
      this.selected = undefined
    }
    this.raw.push(s)
    const p = this.profile === 'Raw' || this.options.liveEnabled===false ? { ...s } : this.filter.push(s)
    // Bound lag in screen space, even after long coalesced packets.
    const speed = last ? (distance(last, s) * this.zoom) / Math.max(0.01, s.t - last.t) : 0
    const radius =
      this.profile === 'Precision'
        ? 2
        : this.profile === 'Stabilized'
          ? this.options.lazyRadius
          : this.profile === 'Adaptive'
            ? 9 / (1 + speed)
            : 8
    const limit =
      (radius * this.strength + 6 * Math.max(this.options.stabilization, this.options.motionFiltering)) / this.zoom
    const lag = distance(p, s)
    if (lag > limit) {
      p.x = s.x + ((p.x - s.x) * limit) / lag
      p.y = s.y + ((p.y - s.y) * limit) / lag
    }
    if (!this.options.streamlinePressure) p.pressure = s.pressure
    p.tiltX = s.tiltX
    p.tiltY = s.tiltY
    this.live.push(p)
    return p
  }

  get preview() {
    return this.selected ?? this.live
  }

  advance(now: number) {
    if (
      this.closed ||
      !this.anchor ||
      this.profile === 'Raw' ||
      this.options.hold === 'off' ||
      now - this.anchor.t < (this.options.delay ?? 500)
    )
      return null
    const decision = decide(this.path(), this.options.minimum ?? 40)
    if (!decision) return null
    if (this.options.hold === 'curve') return { shape: null }
    if (this.options.hold === 'shape' && !decision.shape && !decision.close) return null
    return decision
  }

  /** Symmetric spatial pass. Preserve the time and dynamics of each source sample.
   * Keep the input order and project the filtered dynamics onto the corrected path. */
  path(intensive = false): Sample[] {
    const n = this.raw.length
    const strength=this.finalStrength
    if (n < 3 || !strength)
      return this.live.map((p, i) => (i === n - 1 ? { ...p, x: this.raw[i].x, y: this.raw[i].y } : p))
    const strong = intensive || this.profile === 'Intensive'
    const target = smoothPath(this.raw, (1 - Math.pow(1 - strength, strong ? 4 : 2)) * 100)
    return target.map((p, i) => {
      const s = this.raw[i],
        l = this.live[i]
      const delta = distance(p, s)
      const cap = ((strong ? 6 : 4) * strength) / this.zoom
      const a = delta > cap ? cap / delta : 1
      return { ...l, x: s.x + (p.x - s.x) * a, y: s.y + (p.y - s.y) * a }
    })
  }

  choose(choice: 'original' | 'curve' | Shape) {
    if (this.closed) return []
    const base = this.path(false)
    if (!base.length) return []
    this.selected =
      choice === 'original'
        ? this.live.map((p, i) => (i === this.live.length - 1 ? base[i] : p))
        : choice === 'curve'
          ? this.path(true)
          : shapeSamples(choice, base)
    return this.selected
  }
  finish() {
    if (!this.closed) this.result = this.selected ?? this.path()
    this.closed = true
    return this.result ?? []
  }
  cancel() {
    this.closed = true
    this.anchor = undefined
    this.selected = this.result = undefined
    this.raw.length = this.live.length = 0
  }
}
