import type { StrokeSession, Sample } from '../../../stroke-engine'

// Opt-in, memory only. At most one trace survives between strokes.
export const strokeTrace = {
  enabled: false,
  last: null as null | {
    raw: Sample[]
    live: Sample[]
    result: Sample[]
    options: StrokeSession['options']
    seed: number
    brush: string
    finishMs: number
    stamps: number
  },
  capture(session: StrokeSession, result: Sample[], seed: number, brush: string, finishMs: number, stamps: number) {
    this.last = {
      raw: session.raw,
      live: session.live,
      result,
      options: session.options,
      seed,
      brush,
      finishMs,
      stamps
    }
  }
}
