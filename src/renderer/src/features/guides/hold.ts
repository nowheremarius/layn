import type { HoldSettings } from '../../../../stroke-engine/hold'
export * from '../../../../stroke-engine/hold'
import type { Pt } from './model'
/** The anchor stays fixed through jitter. A slow drag eventually leaves it. */
export class HoldTimer {
  private timer?: ReturnType<typeof setTimeout>
  private anchor?: Pt
  private stopped = false
  constructor(private config: HoldSettings, private fire: () => void) {}

  move(p: Pt, zoom: number): boolean {
    if (this.stopped || (this.anchor && Math.hypot(this.anchor.x-p.x,this.anchor.y-p.y) * zoom <= this.config.tolerance)) return false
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

