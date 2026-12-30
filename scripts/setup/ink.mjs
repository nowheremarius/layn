import { deflateSync } from 'node:zlib'

// Sweep individual bristles through three connected cubic curves. The back
// of the brush deposits less paint as it turns through the middle fold.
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
  {
    for (let n = 0; n < 1790; n++) {
      const s = rand(),
        a = s * 2 - 1,
        edge = Math.abs(a)
      const u = s + (rand() - 0.5) * 0.08 + Math.sin(40 * s) * 0.012
      const drift = 2 * Math.sin(u * 48) + 2 * Math.cos(u * 89) + rand() * 5
      const dry = Math.pow(edge, 6) * (rand() - 0.5) * 68
      const points = [
        [
          965,
          57 + 97 * u + dry,
          721 + 75 * u,
          79 + 76 * u + drift + dry,
          511 + 76 * u + dry * 0.48,
          157 + 65 * u + drift,
          608 - 7 * u,
          306 - 27 * u
        ],
        [
          608 - 14 * u,
          305 - 72 * u,
          653,
          340 - 70 * u + drift,
          840 - 27 * u,
          337 - 74 * u + drift,
          789 + 69 * u,
          365 - 63 * u + dry * 0.22
        ],
        [
          789 + 69 * u,
          365 - 63 * u - 14 * Math.sin(Math.PI * u),
          743 + 250 * u + dry,
          406 + 24 * u + drift,
          412 + 228 * u + dry,
          415 + 115 * u + drift + dry,
          302 + 325 * u,
          640
        ]
      ][segment]
      const gap = 0.5 + 0.5 * Math.sin(87 * s + 2 * Math.cos(54 * s))
      const weight = (rand() * 0.84 + 0.16) * (1 - 0.67 * Math.pow(edge, 5)) * (0.55 + 0.45 * gap)
      const radius = 0.62 + rand() * 1.55
      const pigment = (segment === 1 ? 119 : 248) + (rand() - 0.5) * 28 - 10 * gap
      const phase = rand() * 6.28,
        speed = 5 + rand() * 40
      const from = segment === 0 && s < 0.18 ? Math.pow(rand(), 0.35) * 0.48 : 0
      const end = segment === 2 ? 1 : 1 - rand() * 0.038
      for (let t = from; t < end; t += 0.00125) {
        if (rand() > weight * 1.46) continue
        const v = 1 - t,
          noise = Math.sin(phase + t * speed) * 1.95 + rand() * 1.68
        const axis = (k) =>
          2 *
          (v * v * v * points[k] +
            3 * v * v * t * points[k + 2] +
            3 * v * t * t * points[k + 4] +
            t * t * t * points[k + 6])
        const alpha = segment === 1 ? 0.092 : 0.47
        const shade = segment === 1 ? 64 * Math.sin(t * Math.PI) : 0
        dab(axis(0) + noise, axis(1) + noise, radius, pigment + shade, alpha * weight)
      }
    }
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
