/** A raw or smoothed pointer sample in DOCUMENT coordinates (pixels, y down). */
export interface Sample {
  x: number
  y: number
  /** 0..1 */
  pressure: number
  /** degrees -90..90 */
  tiltX: number
  tiltY: number
  /** degrees 0..359 */
  twist: number
  /** ms (performance.now timebase) */
  t: number
  /** input device (optional; brushes use it to pick pen vs touch taper) */
  pointerType?: 'pen' | 'mouse' | 'touch'
  /** stroke speed in px/ms (filled in by the brush pipeline) */
  speed?: number
}

export interface Pt { x: number; y: number }
