import { instantiate, TYPE_RGB_8, TYPE_CMYK_8 } from 'lcms-wasm'
import uri from 'lcms-wasm/dist/lcms.wasm?url&inline'
import { buildIcc, iccColorSpace } from '../../io/colorProfile'
import { docSpace } from '../profiles/convert'
import { docMeta } from '../animio/docMeta'
import { flatForExport } from '../../io/exporters'
import type { App } from '../../app/app'

let engine: ReturnType<typeof instantiate> | undefined
export async function transform(app: App, output: Uint8Array) {
  const m = docMeta(app.doc)
  const input = m.icc ?? buildIcc(docSpace(app.doc))
  if (
    iccColorSpace(output) !== 'CMYK' ||
    iccColorSpace(input) !== 'RGB ' ||
    Math.max(output.length, input.length) > 12 * 1024 * 1024
  )
    throw Error('ICC')
  const lib = await (engine ??= instantiate({
    wasmBinary: Uint8Array.from(atob(uri.split(',')[1]), (c) => c.charCodeAt(0))
  }))
  // A multi-megabyte press profile must not be copied onto the WASM stack.
  const open = (bytes: Uint8Array) => {
    const p = lib._malloc(bytes.length)
    if (!p) return 0
    try {
      lib.HEAPU8.set(bytes, p)
      return lib._cmsOpenProfileFromMem(p, bytes.length)
    } finally {
      lib._free(p)
    }
  }
  const src = open(input)
  const dst = open(output)
  let forward = 0,
    back = 0
  const dispose = () => {
    if (forward) lib.cmsDeleteTransform(forward)
    if (back) lib.cmsDeleteTransform(back)
    forward = back = 0
  }
  try {
    if (!src || !dst) throw Error('ICC')
    // Relative colorimetric with black point compensation.
    forward = lib.cmsCreateTransform(src, TYPE_RGB_8, dst, TYPE_CMYK_8, 1, 0x2000)
    back = lib.cmsCreateTransform(dst, TYPE_CMYK_8, src, TYPE_RGB_8, 1, 0x2000)
    if (!forward || !back) throw Error('ICC')
    return {
      dispose,
      toInk: (rgb: Uint8Array) => lib.cmsDoTransform(forward, rgb, rgb.length / 3),
      toRgb: (ink: Uint8Array) => lib.cmsDoTransform(back, ink, ink.length / 4)
    }
  } catch (e) {
    dispose()
    throw e
  } finally {
    if (src) lib.cmsCloseProfile(src)
    if (dst) lib.cmsCloseProfile(dst)
  }
}
export type Transform = Awaited<ReturnType<typeof transform>>

// Baseline little-endian TIFF. One chunky strip of separated inks, with the
// exact output profile used for conversion in tag 34675.
export async function printFile(app: App, profile: Uint8Array, tx: Transform) {
  const { px, w, h } = flatForExport(app.doc, app.compositor, true)
  const dpi = Math.round(docMeta(app.doc).dpi)
  const offset = 224 + profile.length + (profile.length & 1)
  const data = new Uint8Array(offset + px.length),
    view = new DataView(data.buffer)
  const u16 = (p: number, v: number) => view.setUint16(p, v, true)
  const u32 = (p: number, v: number) => view.setUint32(p, v, true)
  u16(0, 0x4949)
  u16(2, 42)
  u32(4, 8)
  const tags = [
    [256, 4, 1, w],
    [257, 4, 1, h],
    [258, 3, 4, 200],
    [259, 3, 1, 1],
    [262, 3, 1, 5],
    [273, 4, 1, offset],
    [277, 3, 1, 4],
    [278, 4, 1, h],
    [279, 4, 1, px.length],
    [282, 5, 1, 208],
    [283, 5, 1, 216],
    [284, 3, 1, 1],
    [296, 3, 1, 2],
    [332, 3, 1, 1],
    [34675, 7, profile.length, 224]
  ]
  u16(8, tags.length)
  tags.forEach(([tag, type, count, value], i) => {
    const p = 10 + 12 * i
    u16(p, tag)
    u16(p + 2, type)
    u32(p + 4, count)
    u32(p + 8, value)
  })
  for (let i = 200; i < 208; i += 2) u16(i, 8)
  for (const p of [208, 216]) {
    u32(p, dpi)
    u32(p + 4, 1)
  }
  data.set(profile, 224)
  const buf = new Uint8Array(3 * 65536)
  for (let i = 0; i < w * h; i += 65536) {
    const n = Math.min(w * h - i, 65536)
    for (let j = 0; j < n; j++) {
      const p = (i + j) * 4,
        a = px[p + 3] / 255
      for (let c = 0; c < 3; c++) buf[3 * j + c] = Math.round(255 + (px[p + c] - 255) * a)
    }
    data.set(tx.toInk(buf.subarray(0, n * 3)), offset + i * 4)
  }
  return window.brushwork!.saveFile({
    defaultName: app.doc.name + '.tif',
    filters: [{ name: 'CMYK TIFF', extensions: ['tif', 'tiff'] }],
    data
  })
}
