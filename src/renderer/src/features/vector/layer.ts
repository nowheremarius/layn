import { PDFDocument, rgb } from 'pdf-lib'
import type { Document } from '../../doc/document'
import type { Layer } from '../../doc/layer'
import { putRegionPixels } from '../../doc/regionPut'
import { registerBwkExtension } from '../../io/bwk'
import { trace, outline, type Line } from './geometry'
import { docMeta } from '../animio/docMeta'
import { hexToRgb } from '../../app/state'

const paths = new WeakMap<Line, Path2D>()
export function paint(ctx: CanvasRenderingContext2D, l: Line) {
  let path = paths.get(l)
  if (!path) {
    path = new Path2D(outline(l))
    paths.set(l, path)
  }
  ctx.fillStyle = l.color
  ctx.globalAlpha = l.opacity
  ctx.fill(path)
  ctx.globalAlpha = 1
}
const bounds = new WeakMap<Line, number[]>()
export function box(l: Line) {
  const saved = bounds.get(l)
  if (saved) return saved
  let x = Infinity,
    y = Infinity,
    r = -Infinity,
    b = -Infinity
  for (const p of trace(l)) {
    x = Math.min(x, p.x - p.r - 2)
    y = Math.min(y, p.y - p.r - 2)
    r = Math.max(r, p.x + p.r + 2)
    b = Math.max(b, p.y + p.r + 2)
  }
  const rect = [Math.floor(x), Math.floor(y), Math.ceil(r), Math.ceil(b)]
  bounds.set(l, rect)
  return rect
}

function redraw(doc: Document, layer: Layer, from: Line[], to: Line[]) {
  const was = new Set(from),
    now = new Set(to)
  const changes = from.filter((s) => !now.has(s)).concat(to.filter((s) => !was.has(s)))
  const tiles = new Map<string, [number, number]>()
  const side = 512
  for (const line of changes) {
    const [x, y, r, b] = box(line)
    for (let i = Math.floor(x / side) * side; i < r; i += side) {
      if (!layer.tiles && (i < 0 || i >= doc.width)) continue
      for (let j = Math.floor(y / side) * side; j < b; j += side) {
        if (!layer.tiles && (j < 0 || j >= doc.height)) continue
        tiles.set(i + ',' + j, [i, j])
        if (tiles.size > 2048) throw Error('Vector bounds exceed the tile budget')
      }
    }
  }
  const cv = document.createElement('canvas')
  cv.width = cv.height = side
  const ctx = cv.getContext('2d', { willReadFrequently: true })!
  for (const [x, y] of tiles.values()) {
    const w = layer.tiles ? side : Math.min(side, doc.width - x),
      h = layer.tiles ? side : Math.min(side, doc.height - y)
    ctx.setTransform(1, 0, 0, 1, -x, -y)
    ctx.clearRect(x, y, side, side)
    for (const l of to) {
      const [left, top, right, bottom] = box(l)
      if (right > x && bottom > y && left < x + w && top < y + h) paint(ctx, l)
    }
    const rgba = ctx.getImageData(0, 0, w, h).data
    if (layer.tiles) putRegionPixels(doc, layer, { x, y, w, h }, rgba)
    else doc.gpu.uploadRGBA8(layer.pixels, x, y, w, h, rgba)
  }
}
export function commit(doc: Document, layer: Layer, next: Line[] | undefined, label: string) {
  const before = layer.vector
  if (next && !next.every(valid)) throw new Error('Vector values out of range')
  if (!before || before === next || layer.locked || layer.editingMask || !doc.isEffectivelyVisible(layer)) return
  const apply = (lines: Line[] | undefined) => {
    if (layer.vector && lines) redraw(doc, layer, layer.vector, lines)
    layer.vector = lines
  }
  apply(next)
  const same = new Set(next)
  doc.pushCommand({
    label,
    layerId: layer.id,
    bytes: before.length * 8 + before.reduce((n, l) => n + (same.has(l) ? 0 : l.points.length * 64 + 256), 0),
    undo: () => apply(before),
    redo: () => apply(next)
  })
  doc.emitCommit('vector', layer.id, null, label)
  doc.events.emit('layers', undefined)
}
const between = (v: number, a: number, b: number) => Number.isFinite(v) && v >= a && v <= b
function valid(l: Line) {
  return (
    l &&
    typeof l.brush === 'string' &&
    typeof l.color === 'string' &&
    /^#[0-9a-f]{6}$/i.test(l.color) &&
    between(l.size, 0.001, 100000) &&
    between(l.angle, -3600, 3600) &&
    between(l.roundness, 0.01, 1) &&
    [l.opacity, l.start, l.end, l.response, l.taper, l.smooth].every((v) => between(v, 0, 1)) &&
    Array.isArray(l.points) &&
    l.points.length > 0 &&
    l.points.every(
      (p) =>
        p && between(p.x, -1e8, 1e8) && between(p.y, -1e8, 1e8) && between(p.pressure, 0, 1) && between(p.width, 0, 1e6)
    )
  )
}
export function registerVectors() {
  registerBwkExtension({
    id: 'layn-vector',
    save: (doc) => {
      const layers = doc.layers.filter((l) => l.vector).map((l) => ({ id: l.id, lines: l.vector }))
      if (layers.length) return { extra: { version: 1, layers } }
    },
    load(doc, data) {
      const raw = data as { version: number; layers: { id: string; lines: Line[] }[] } | undefined
      if (raw?.version !== 1 || !Array.isArray(raw.layers)) return
      for (const item of raw.layers) {
        const l = doc.getLayer(item?.id)
        if (l && !l.isGroup && Array.isArray(item.lines) && item.lines.every(valid)) l.vector = item.lines
      }
    }
  })
}
// Export just visible, unmasked vector paths. Raster layers remain in the project.
export async function exportLines(doc: Document, format: 'svg' | 'pdf') {
  const lines = doc.layers.flatMap((l) => {
    if (!l.vector || !doc.isEffectivelyVisible(l)) return []
    let opacity = 1
    for (let p: Layer | undefined = l; p; p = p.parentId ? doc.getLayer(p.parentId) : undefined) {
      if (p.clipping || (p.mask && p.maskEnabled) || p.blendMode !== 'normal') return []
      opacity *= p.opacity
    }
    return l.vector.map((line) => ({ line, opacity: opacity * line.opacity }))
  })
  if (!lines.length) return false
  let x = 0,
    y = 0,
    w = doc.width,
    h = doc.height
  if (doc.isInfinite) {
    let r = -Infinity,
      b = -Infinity
    x = y = Infinity
    for (const { line } of lines) {
      const rect = box(line)
      x = Math.min(x, rect[0])
      y = Math.min(y, rect[1])
      r = Math.max(r, rect[2])
      b = Math.max(b, rect[3])
    }
    w = r - x
    h = b - y
  }
  let data: Uint8Array
  const scale = 72 / docMeta(doc).dpi
  if (format === 'svg') {
    const paths = lines.map(
      ({ line, opacity }) =>
        '<path fill="' + line.color + '" fill-opacity="' + opacity + '" d="' + outline(line) + '"/>'
    )
    data = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" width="' +
        w * scale +
        'pt" height="' +
        h * scale +
        'pt" viewBox="' +
        [x, y, w, h].join(' ') +
        '">' +
        paths.join('') +
        '</svg>'
    )
  } else {
    const pdf = await PDFDocument.create(),
      page = pdf.addPage([w * scale, h * scale])
    for (const { line, opacity } of lines)
      page.drawSvgPath(outline(line), {
        x: -x * scale,
        y: (y + h) * scale,
        scale,
        color: rgb(...hexToRgb(line.color)!),
        opacity
      })
    data = await pdf.save()
  }
  await window.brushwork!.saveFile({
    defaultName: doc.name + '.' + format,
    filters: [{ name: format.toUpperCase(), extensions: [format] }],
    data
  })
  return true
}
