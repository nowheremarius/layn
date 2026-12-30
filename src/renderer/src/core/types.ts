export type { Sample } from '../../../stroke-engine/types'
export interface Rect {
  x: number
  y: number
  w: number
  h: number
}

/** One stamp of the brush. All positions are sub-pixel floats in document space. */
export interface Dab {
  x: number
  y: number
  /** diameter in px */
  size: number
  /** radians */
  angle: number
  /** 0..1 per-dab flow alpha */
  alpha: number
  /** minor/major axis ratio 0..1 */
  roundness: number
  /** smudge pickup position (previous/lagged point) */
  px: number
  py: number
}
