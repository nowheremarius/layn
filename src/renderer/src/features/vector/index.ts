import type { App } from '../../app/app'
import type { Layer } from '../../doc/layer'
import type { Sample } from '../../core/types'
import type { BrushPreset } from '../../core/brush'
import { rgbToHex } from '../../app/state'
import { brushName, listBrushPresets, brushUsed } from '../../brush/presets'
import { resolveStroke } from '../../input/strokeProfiles'
import { prefs } from '../../input/prefs'
import { makePressureCurve } from '../../core/pressure'
import { h } from '../../ui/dom'
import { registerMenuItem, type UIContext } from '../../ui/registry'
import { getLang, onLangChange } from '../../i18n'
import { commit, registerVectors, exportLines, paint, box } from './layer'
import {
  controls,
  trace,
  distance,
  hit,
  cut,
  join,
  closeGaps,
  reduce,
  mix,
  type Line,
  type XY,
  type Tip,
  type Knot
} from './geometry'
import './vector.css'

const tr = (ru: string, en: string) => (getLang() === 'ru' ? ru : en)
const title = () => tr('Новый векторный слой', 'New vector layer')
function nib(b: BrushPreset, pen: boolean) {
  const t = pen ? b.taper.pressure : b.taper.touch
  return {
    brush: b.id,
    roundness: b.roundness,
    angle: b.angle,
    response: Math.max(0, Math.min(1, b.dynamics.pressureSize)),
    start: t.start,
    end: b.taper.linked ? t.start : t.end,
    taper: t.size
  }
}
type Mode = 'draw' | 'nodes' | 'move' | 'cut' | 'join'
export function install(app: App, context: unknown) {
  const ui = context as UIContext
  registerVectors()
  const bar = h('div', { class: 'vector-bar' })
  document.querySelector('#app')!.append(bar)
  const overlay = h('canvas', { class: 'vector-overlay', hidden: true })
  document.querySelector('#stage')!.append(overlay)
  const g = overlay.getContext('2d')!
  let mode: Mode = 'draw',
    selected = -1,
    node = -1,
    tip: Tip | undefined
  let bound: Layer | undefined
  let draft: Line | undefined, origin: Sample | undefined, source: Line | undefined
  let curve = (p: number) => p
  let raf = 0,
    gap = 8
  let raw: Knot[] = []
  let adjusting = false
  let top: Layer | undefined
  const active = () => app.doc.activeLayer
  const lines = () => active()?.vector ?? []
  const zoom = () => app.view.zoom
  const chosen = () => lines()[selected]
  function reset() {
    draft = undefined
    origin = undefined
    source = undefined
    tip = undefined
    node = -1
    raw = []
    adjusting = false
  }
  function change(next: Line[] | undefined, label: string) {
    if (!bound || bound !== active()) return
    if (bound.locked || !app.doc.isEffectivelyVisible(bound)) {
      app.notify(tr('Проверьте блокировку и видимость слоя', 'Check layer lock and visibility'))
      return
    }
    try {
      commit(app.doc, bound, next, label)
    } catch (err) {
      app.notify(String(err))
    }
  }
  function replace(line: Line, label = tr('Правка штриха', 'Edit stroke')) {
    change(
      lines().map((v, i) => (i === selected ? line : v)),
      label
    )
  }
  function add() {
    if (app.input.drawing) return
    try {
      app.state.setTool('brush')
      const layer = app.doc.addLayer({
        name: tr('Вектор ', 'Vector ') + (1 + app.doc.layers.filter((l) => l.vector).length)
      })
      layer.vector = []
      app.doc.events.emit('layers', undefined)
    } catch (e) {
      app.notify(String(e))
    }
  }
  app.events.on('newVector', add)
  registerMenuItem('actions', { id: 'vector-add', label: title, group: 'add', run: add })
  async function save(format: 'svg' | 'pdf') {
    try {
      if (!(await exportLines(app.doc, format)))
        app.notify(tr('Нет видимых векторных штрихов без масок', 'No visible unmasked vector strokes'))
    } catch (e) {
      app.notify(String(e))
    }
  }
  for (const format of ['svg', 'pdf'] as const)
    registerMenuItem('actions', {
      id: 'vector-' + format,
      label: () => tr('Векторные слои · ', 'Vector layers · ') + format.toUpperCase(),
      group: 'share',
      run: () => save(format)
    })

  function invalidate() {
    if (!raf) raf = requestAnimationFrame(draw)
  }
  // A separate viewport surface keeps handles out of saved images. Use the
  // exact same path as SVG and the cached layer pixels when zoomed in.
  const detail = h('canvas', { class: 'vector-overlay vector-detail', hidden: true })
  overlay.before(detail)
  const ink = detail.getContext('2d')!
  function setup(ctx: CanvasRenderingContext2D) {
    const { w, h } = app.cssSize(),
      d = app.canvas.width / w,
      z = zoom(),
      v = app.view
    const cv = ctx.canvas
    if (cv.width !== app.canvas.width || cv.height !== app.canvas.height) {
      cv.width = app.canvas.width
      cv.height = app.canvas.height
    }
    ctx.setTransform(d, 0, 0, d, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.translate(w / 2, h / 2)
    ctx.scale(v.mirror ? -z : z, z)
    ctx.rotate(v.rot)
    ctx.translate(-v.cx, -v.cy)
  }
  app.compositor.vectorDisplay = (layer) => {
    top = layer
    const show = layer?.vector && ((zoom() * app.canvas.width) / app.cssSize().w > 1 || !!draft)
    detail.hidden = !show
    if (!show || !layer?.vector) return false
    setup(ink)
    ink.save()
    ink.beginPath()
    ink.rect(0, 0, app.doc.width, app.doc.height)
    ink.clip()
    detail.style.opacity = String(layer.opacity)
    layer.vector.forEach((l, i) => paint(ink, layer === bound && draft && source && i === selected ? draft : l))
    if (layer === bound && draft && !source) paint(ink, draft)
    ink.restore()
    return true
  }
  function draw() {
    raf = 0
    const z = zoom()
    if (mode === 'draw' && draft && origin && raw.length) draft = { ...draft, points: reduce(raw, 0.95 / z) }
    const preview = draft && top === bound
    if (preview || !detail.hidden) app.requestRender()
    if (
      document.documentElement.dataset.laynTool ||
      !active()?.vector ||
      active().editingMask ||
      !app.doc.isEffectivelyVisible(active()) ||
      ((!draft || preview) && mode === 'draw')
    ) {
      overlay.hidden = true
      return
    }
    overlay.hidden = false
    setup(g)
    if (draft && !preview) paint(g, draft)
    function dot(p: XY, on: boolean, edge: boolean) {
      g.beginPath()
      g.arc(p.x, p.y, (on ? 5.5 : edge ? 4.7 : 3.4) / z, 0, Math.PI * 2)
      g.fillStyle = on ? '#ffb449' : edge ? '#65d9ff' : '#fff'
      g.fill()
      g.strokeStyle = '#152c46'
      g.lineWidth = 1.25 / z
      g.stroke()
    }
    if (mode === 'join') {
      lines().forEach((l, i) =>
        [false, true].forEach((end) =>
          dot(l.points[end ? l.points.length - 1 : 0], tip?.line === i && end === tip.end, true)
        )
      )
    }
    const l = draft ?? chosen()
    if (!l || mode === 'draw' || mode === 'join') return
    g.beginPath()
    for (const p of trace(l)) g.lineTo(p.x, p.y)
    g.strokeStyle = '#157dd9'
    g.lineWidth = 1.6 / z
    g.stroke()
    if (mode === 'nodes') {
      const ps = controls(l)
      ps.forEach((p, i) => {
        if (i !== node) dot(p, false, !i || i === ps.length - 1)
      })
      if (ps[node]) dot(ps[node], true, true)
    }
  }
  app.events.on('resize', invalidate)
  app.events.on('view', invalidate)
  new MutationObserver(invalidate).observe(document.documentElement, { attributeFilter: ['data-layn-tool'] })
  function applyMode(m: Mode) {
    if (app.input.drawing) return
    app.state.setTool('brush')
    reset()
    mode = m
    if (m === 'nodes' && chosen()) node = 0
    render()
  }
  function exportMenu(body: HTMLElement, close: () => void) {
    for (const ext of ['svg', 'pdf'] as const)
      body.append(
        h(
          'button',
          {
            class: 'menu-item',
            onclick: () => {
              close()
              void save(ext)
            }
          },
          ext.toUpperCase()
        )
      )
    body.append(
      h(
        'div',
        { class: 'vec-note' },
        tr(
          'Только видимые векторные слои в обычном режиме без масок и обтравки.',
          'Only visible normal vector layers without masks or clipping.'
        )
      )
    )
  }
  function settings(body: HTMLElement, close: () => void) {
    const layer = bound,
      index = selected
    const tabs = h('div', { class: 'vec-tabs' })
    body.append(tabs)
    let panel!: HTMLElement
    function section(name: string) {
      const page = h('div', { class: 'vec-form' })
      const button = h(
        'button',
        {
          onclick: () => {
            for (const tab of tabs.children) tab.setAttribute('aria-pressed', String(tab === button))
            for (const child of body.querySelectorAll<HTMLElement>('.vec-form')) child.hidden = child !== page
          }
        },
        name
      )
      page.hidden = !!tabs.childElementCount
      button.setAttribute('aria-pressed', String(!page.hidden))
      tabs.append(button)
      body.append(page)
      panel = page
    }
    function line() {
      return layer === active() && index === selected ? chosen() : undefined
    }
    function update(patch: Partial<Line>) {
      const l = line()
      if (!l) return
      if (adjusting) {
        source = l
        draft = { ...l, ...patch }
        invalidate()
      } else replace({ ...l, ...patch })
    }
    function field(name: string, value: number, min: number, max: number, fn: (v: number) => void, step = 1) {
      const slider = h('input', { type: 'range', min, max, step, value })
      const input = h('input', { type: 'number', min, max, step, value })
      const set = (v: number) => {
        if (!Number.isFinite(v)) return
        const n = Math.min(max, Math.max(min, v))
        if (source && !origin) {
          draft = undefined
          source = undefined
          invalidate()
        }
        slider.value = input.value = String(n)
        fn(n)
      }
      slider.oninput = () => {
        input.value = slider.value
        if (!line()) return
        adjusting = true
        try {
          fn(slider.valueAsNumber)
        } finally {
          adjusting = false
        }
      }
      slider.onchange = () => set(slider.valueAsNumber)
      input.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          input.blur()
        }
      }
      input.onchange = () => set(input.valueAsNumber)
      panel.append(h('label', {}, name, slider, input))
    }
    const l = line()
    if (l) {
      const brushes = listBrushPresets('paint')
      const preset = h(
        'select',
        { class: 'vec-brush' },
        ...brushes.map((p) => h('option', { value: p.id }, brushName(p)))
      )
      preset.value = l.brush
      preset.onchange = () => {
        const b = brushes[preset.selectedIndex]
        if (b) {
          update({ ...nib(b, true), size: b.defaultSize, opacity: b.opacity })
          close()
        }
      }
      const color = h('input', { type: 'color', value: l.color })
      color.onchange = () => update({ color: color.value })
      body.append(h('div', { class: 'vec-pair' }, preset, color))
      preset.title = tr(
        'Форма и нажим кисти без растрового зерна',
        'Brush shape and pressure without raster grain'
      )
      if (mode === 'nodes' && l.points[node]) {
        section(tr('Узел ', 'Node ') + String(node + 1))
        const point = (patch: Partial<Knot>) => {
          const v = line()
          if (v) update({ points: v.points.map((p, i) => (i === node ? { ...p, ...patch } : p)) })
        }
        field(tr('Ширина, %', 'Width, %'), Math.round(l.points[node].width * 100), 1, 500, (v) =>
          point({ width: v / 100 })
        )
        field(tr('Нажим, %', 'Pressure, %'), Math.round(l.points[node].pressure * 100), 0, 100, (v) =>
          point({ pressure: v / 100 })
        )
        const remove = h(
          'button',
          {
            disabled: l.points.length <= 2,
            onclick: () => {
              const v = line()
              if (v) {
                update({ points: v.points.filter((_, i) => i !== node) })
                node = -1
                invalidate()
              }
              close()
            }
          },
          tr('Удалить узел', 'Remove node')
        )
        panel.append(remove)
      }
      section(tr('Штрих', 'Stroke'))
      const stroke = panel
      field(tr('Размер, px', 'Size, px'), +l.size.toFixed(1), 0.1, 4096, (v) => update({ size: v }), 0.1)
      for (const [key, name] of [
        ['smooth', 'StreamLine'],
        ['response', tr('Сила нажима', 'Pressure gain')],
        ['opacity', tr('Непрозрачность', 'Opacity')],
        ['start', tr('Начало', 'Start taper')],
        ['end', tr('Конец', 'End taper')],
        ['taper', tr('Сужение', 'Taper depth')],
        ['roundness', tr('Округлость', 'Roundness')]
      ] as const) {
        if (key === 'start') section(tr('Перо', 'Nib'))
        field(name, Math.round(l[key] * 100), key === 'roundness' ? 5 : 0, 100, (v) => update({ [key]: v / 100 }))
      }
      field(tr('Угол, °', 'Angle, °'), Math.round(l.angle), -360, 360, (v) => update({ angle: v }))
      panel = stroke
      field(tr('Масштаб, %', 'Scale, %'), 100, 1, 1000, (v) => {
        const lineNow = line()
        if (!lineNow) return
        const [x, y, r, b] = box(lineNow),
          cx = (x + r) / 2,
          cy = (y + b) / 2,
          k = v / 100
        update({
          size: lineNow.size * k,
          points: lineNow.points.map((p) => ({ ...p, x: cx + (p.x - cx) * k, y: cy + (p.y - cy) * k }))
        })
        if (!adjusting) close()
      })
      panel.append(
        h(
          'button',
          {
            onclick: () => {
              change(
                lines().filter((_, i) => i !== index),
                tr('Удалить штрих', 'Delete stroke')
              )
              close()
            }
          },
          tr('Удалить штрих', 'Delete stroke')
        )
      )
    }
    section(tr('Слой', 'Layer'))
    tabs.hidden = tabs.childElementCount === 1
    field(tr('Зазор, px', 'Gap, px'), gap, 1, 100, (v) => (gap = v))
    panel.append(
      h(
        'button',
        {
          onclick: () => {
            const joined = closeGaps(lines(), gap)
            if (joined === lines()) app.notify(tr('Малых разрывов нет', 'No small gaps'))
            else change(joined, tr('Замкнуть разрывы', 'Close gaps'))
            close()
          }
        },
        tr('Замкнуть разрывы на слое', 'Close gaps on layer')
      )
    )
    panel.append(
      h(
        'button',
        {
          onclick: () => {
            change(undefined, tr('Растрировать', 'Rasterize'))
            close()
          }
        },
        tr('Растрировать слой', 'Rasterize layer')
      )
    )
    return () => {
      if (source && !origin) {
        draft = undefined
        source = undefined
        invalidate()
      }
    }
  }
  function render() {
    invalidate()
    const l = active()
    const show = !!l?.vector && !l.editingMask
    document.documentElement.classList.toggle('has-vector', show)
    bar.hidden = !show
    if (!show) return
    const labels: [Mode, string, string][] = [
      ['draw', tr('Кисть', 'Draw'), tr('Нарисуйте штрих', 'Draw a stroke')],
      [
        'nodes',
        tr('Узлы', 'Nodes'),
        tr('Двигайте узлы или нажмите на линию', 'Drag a node or click the path to insert one')
      ],
      ['move', tr('Сдвиг', 'Move'), tr('Перетащите штрих', 'Drag a stroke')],
      ['cut', tr('Ластик', 'Trim'), tr('Нажмите между пересечениями', 'Click between intersections')],
      [
        'join',
        tr('Связать', 'Join'),
        tr('Выберите два конца. Стиль задаёт первый штрих.', 'Pick two ends. The first stroke sets the style.')
      ]
    ]
    const modes = labels.map(([key, name, title]) =>
      h(
        'button',
        { class: mode === key ? 'active' : '', title, 'data-mode': key, onclick: () => applyMode(key) },
        name
      )
    )
    const props = h(
      'button',
      {
        class: 'vec-properties',
        onclick: () =>
          ui.popovers.toggle('vector-properties', props, settings, {
            width: 350,
            title: tr('Свойства вектора', 'Vector properties')
          })
      },
      tr('Параметры', 'Properties') + ' ⌄'
    )
    const exp = h(
      'button',
      {
        class: 'vec-export',
        onclick: () =>
          ui.popovers.toggle('vector-export', exp, exportMenu, {
            width: 280,
            title: tr('Экспорт вектора', 'Vector export')
          })
      },
      'SVG / PDF'
    )
    bar.replaceChildren(
      h('strong', {}, '◇ ' + tr('Вектор', 'Vector')),
      ...modes,
      props,
      h('span', { class: 'vec-hint', title: labels.find((x) => x[0] === mode)![2] }, labels.find((x) => x[0] === mode)![2]),
      exp
    )
  }
  let off = () => {}
  function sync() {
    if (bound !== active()) {
      reset()
      bound = active()
      mode = 'draw'
      selected = lines().length - 1
      if (ui.popovers.current?.startsWith('vector-')) ui.popovers.close()
    }
    if (selected >= lines().length || selected < 0) selected = lines().length - 1
    if (!chosen()?.points[node]) node = -1
    render()
  }
  function bind() {
    off()
    const layers = app.doc.events.on('layers', sync)
    const commits = app.doc.events.on('commit', (e) => {
      if (e.type === 'undo' || e.type === 'redo') {
        tip = undefined
        if (ui.popovers.current === 'vector-properties') ui.popovers.close()
      }
      if (
        bound === active() &&
        document.documentElement.classList.contains('has-vector') &&
        !bound?.vector &&
        e.type !== 'vector' &&
        e.type !== 'undo' &&
        e.type !== 'redo'
      ) {
        app.notify(tr('Слой растрирован. Ctrl+Z вернёт вектор.', 'Layer rasterized. Ctrl+Z restores the vector.'))
        sync()
      }
    })
    off = () => {
      layers()
      commits()
    }
    sync()
  }
  app.events.on('doc', bind)
  onLangChange(render)
  bind()
  app.state.events.on('tool', () => {
    if (!active()?.vector) return
    reset()
    mode = app.state.effectiveTool === 'eraser' ? 'cut' : 'draw'
    render()
  })

  function nearest(p: XY, ends = false) {
    let best = 12 / zoom(),
      result: { line: number; i: number } | undefined
    lines().forEach((line, j) => {
      const ps = controls(line)
      ps.forEach((q, i) => {
        if (ends && i !== 0 && i !== ps.length - 1) return
        const d = distance(p, q)
        if (d < best) {
          best = d
          result = { line: j, i }
        }
      })
    })
    return result
  }
  function begin(p: Sample) {
    const layer = active(),
      st = app.state
    if (!layer.vector || layer.locked || !app.doc.isEffectivelyVisible(layer)) {
      app.notify(tr('Проверьте блокировку и видимость слоя', 'Check layer lock and visibility'))
      return false
    }
    if (st.effectiveTool === 'smudge') {
      app.notify(tr('Для размытия растрируйте слой', 'Rasterize this layer to smudge'))
      return false
    }
    if (mode === 'draw' && st.effectiveTool !== 'eraser') {
      const b = st.preset
      const profile = resolveStroke(
        prefs.v.stroke,
        b,
        { ...st.smoothing, amount: st.smoothingOverride ?? b.streamline },
        p.pointerType,
        zoom()
      )
      const global = makePressureCurve(st.pressureCurve)
      const local = b.dynamics.pressureCurve
        ? makePressureCurve({ points: b.dynamics.pressureCurve })
        : (x: number) => x
      curve = (v) => local(global(v))
      draft = {
        ...nib(b, p.pointerType === 'pen'),
        points: [{ x: p.x, y: p.y, pressure: curve(p.pressure), width: 1 }],
        color: rgbToHex(st.rgb),
        opacity: st.settings.opacity * b.opacity,
        size: st.settings.size,
        smooth: profile.profile === 'Raw' ? 0 : (profile.finalAmount ?? profile.amount)
      }
      raw = draft.points.slice()
      origin = p
      brushUsed.emit('used', b.id)
      invalidate()
      return true
    }
    if (mode === 'join') {
      const point = nearest(p, true)
      if (!point) {
        tip = undefined
        invalidate()
        return false
      }
      const next = { line: point.line, end: point.i !== 0 }
      if (tip) {
        if (!lines()[tip.line]) {
          tip = next
          invalidate()
          return true
        }
        const old = lines()[tip.line],
          merged = join(lines(), tip, next)
        selected = merged.findIndex(
          (l) => l.points[0] === old.points[0] || l.points[0] === old.points[old.points.length - 1]
        )
        tip = undefined
        change(merged, tr('Соединить штрихи', 'Join strokes'))
      } else tip = next
      invalidate()
      return true
    }
    const found = hit(lines(), p, 8 / zoom())
    if (mode === 'cut' || st.effectiveTool === 'eraser') {
      if (found) change(cut(lines(), found.line, found.at), tr('Стереть сегмент', 'Trim segment'))
      return !!found
    }
    const handle = mode === 'nodes' ? nearest(p) : undefined
    if (!handle && !found) {
      selected = -1
      node = -1
      invalidate()
      return false
    }
    selected = handle?.line ?? found!.line
    source = chosen()
    origin = p
    node = handle?.i ?? -1
    if (mode === 'nodes' && !handle && found) {
      const i = Math.floor(found.at)
      if (i + 1 >= source.points.length) node = i
      else {
        const points = source.points.slice()
        points.splice(i + 1, 0, mix(points[i], points[i + 1], found.at - i))
        node = i + 1
        source = draft = { ...source, points }
      }
    }
    invalidate()
    return true
  }
  function move(samples: Sample[]) {
    if (!origin || !samples.length) return
    if (mode === 'draw' && draft) {
      const points = raw
      for (const p of samples) {
        if (distance(points[points.length - 1], p) > 0.22 / zoom())
          points.push({ x: p.x, y: p.y, width: 1, pressure: curve(p.pressure) })
      }
      // Resample just once per frame, independently of the device polling rate.
    } else if (source) {
      const p = samples[samples.length - 1],
        dx = p.x - origin.x,
        dy = p.y - origin.y
      draft = {
        ...source,
        points: source.points.map((q, i) =>
          mode === 'move' || i === node ? { ...q, x: q.x + dx, y: q.y + dy } : q
        )
      }
    }
    invalidate()
  }
  function finish() {
    const next = draft
    draft = undefined
    origin = undefined
    source = undefined
    if (next && mode === 'draw') {
      selected = lines().length
      change([...lines(), { ...next, points: reduce(raw, 0.95 / zoom()) }], tr('Векторный штрих', 'Vector stroke'))
    } else if (next) replace(next)
    raw = []
    invalidate()
  }
  app.vectorTool = {
    id: 'vector',
    begin,
    move,
    end: finish,
    cancel() {
      reset()
      invalidate()
    }
  }
}
