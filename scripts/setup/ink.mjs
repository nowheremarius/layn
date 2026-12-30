import { deflateSync } from 'node:zlib'

// Render the three animated passes at twice the window resolution.
export function ink(segment) {
  let seed = 89403
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const w = 1840,
    h = 1112,
    stride = w * 4 + 1
  const pixels = Buffer.alloc(h * stride)
  function dab(x, y, r, light, a) {
    for (let j = Math.max(0, Math.floor(y - r)); j <= Math.min(h - 1, y + r); j++)
      for (let i = Math.max(0, Math.floor(x - r)); i <= Math.min(w - 1, x + r); i++) {
        const d = Math.hypot(i - x, j - y)
        if (d > r) continue
        const k = j * stride + i * 4 + 1
        const amount = Math.min(1, r - d) * a
        const old = (pixels[k + 3] / 255) * (1 - amount),
          sum = old + amount
        if (!sum) continue
        const value = Math.min(255, light + 18 * (rand() - 0.5))
        pixels[k] = (pixels[k] * old + value * amount) / sum
        pixels[k + 1] = (pixels[k + 1] * old + (value - 17) * amount) / sum
        pixels[k + 2] = (pixels[k + 2] * old + (value - 40) * amount) / sum
        pixels[k + 3] = Math.round(255 * sum)
      }
  }
  // Bundles share a pressure curve, but each hair skips over the paper
  // independently. The tips fan apart and run out of paint at different times.
  const middle = segment === 1
  const bundles = middle ? 82 : 178
  for (let b = 0; b < bundles; b++) {
    const s = rand()
    const fringe = b % 4 === 0
    const tuft = segment === 0 && b % 5 === 0
    const base = fringe ? (rand() < 0.5 ? -rand() * 0.105 : 1 + rand() * 0.098) : s
    const bend = (rand() - 0.5) * (fringe ? 51 : 23)
    const vshift = (rand() - 0.5) * 16
    const load = fringe ? 0.46 : 0.22 + 0.71 * rand()
    const phase = rand() * 6.28,
      speed = 11 + rand() * 18
    const spread = rand() * 4 + 1
    const tint = 249 - 14 * rand()
    const lift = rand()
    const hairs = fringe ? 5 : 5 + Math.floor(rand() * (segment === 2 ? 14 : 9))
    for (let n = 0; n < hairs; n++) {
      const u = base + (rand() - 0.5) * 0.046
      const dx = (rand() - 0.5) * spread
      const dy = (rand() - 0.5) * spread
      const fan = bend + dx
      const points = tuft
        ? [756 + fan, 65 + u * 54, 687 + fan, 82 + u * 36, 524 + u * 30, 155 + u * 34 + fan, 609 + dx, 301 + dy]
        : [
            [965, 82 + 78 * u + vshift, 738 + fan, 99 + 76 * u, 495 + 78 * u + fan, 151 + 76 * u, 609 + dx, 301 + dy],
            [
              610 - 16 * u + dx,
              301 - 81 * u,
              639 + fan,
              334 - 72 * u,
              822 + fan,
              334 - 69 * u,
              791 + 29 * u,
              366 - 58 * u + dy
            ],
            [
              716 + fan,
              255 + vshift + 6 * u,
              1010 - 65 * u + fan,
              352 - 48 * u,
              436 + 512 * u + fan,
              363 + 96 * u,
              302 + 260 * u,
              642
            ]
          ][segment]
      const radius = 0.78 + rand() * (fringe ? 0.66 : 1.04)
      const pigment = tint + rand() * 17
      const seed = rand() * 6.28
      const start = tuft
        ? lift * 0.49 + rand() * 0.13
        : segment === 2
          ? 0.003 + lift * 0.069
          : fringe
            ? rand() * 0.5
            : 0
      const end = segment === 2 ? 1 : 1 - (fringe ? rand() * 0.3 : lift * 0.06 + rand() * 0.048)
      const axis = (k, t, v) =>
        2 *
        (v * v * v * points[k] +
          3 * v * v * t * points[k + 2] +
          3 * v * t * t * points[k + 4] +
          t * t * t * points[k + 6])
      let wet = rand()
      for (let t = start; t < end; t += segment === 2 ? 0.0008 : 0.0012) {
        if (rand() < 0.028) wet = rand()
        const v = 1 - t
        const grain = Math.sin(t * speed + phase) * 2 + Math.sin(61 * t + seed) * 0.8 + (rand() - 0.5) * 1.5
        const taper = Math.min(1, (t - start) * 20, (end - t) * 28)
        const power = load * (0.12 + 0.88 * wet) * taper
        if (rand() > power * (middle ? 1.1 : 1.4)) continue
        const x = axis(0, t, v) + dx + grain
        const y = axis(1, t, v) + dy + grain
        dab(x, y, radius, pigment, (middle ? 0.166 : 0.88) * Math.sqrt(power))
      }
    }
  }

  // Let the tooth of the paper break through clusters of neighbouring hairs.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const k = stride * y + 1 + 4 * x
      if (!pixels[k + 3]) continue
      const tooth = rand() * rand()
      const cut = 1 - (middle ? 0.74 : 0.35) * tooth * tooth
      pixels[k + 3] *= cut
    }
  const int = (x) => {
    const b = Buffer.alloc(4)
    b.writeUInt32BE(x)
    return b
  }
  function chunk(name, data) {
    const block = Buffer.concat([Buffer.from(name), data])
    let c = -1
    for (const b of block) {
      c ^= b
      for (let i = 0; i < 8; i++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0)
    }
    return Buffer.concat([int(data.length), block, int(~c >>> 0)])
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'),
    chunk('IHDR', Buffer.concat([int(w), int(h), Buffer.from([8, 6, 0, 0, 0])])),
    chunk('IDAT', deflateSync(pixels)),
    chunk('IEND', Buffer.alloc(0))
  ])
}
