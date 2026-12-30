import { PressureSmoother } from '../../input/penMath'
import type { App } from '../../app/app'
import { getLang } from '../../i18n'
import { h } from '../../ui/dom'
import { prefs } from '../../input/prefs'
import { resolveStroke } from '../../input/strokeProfiles'
import { StrokeSession, modes, type Mode, type Sample } from '../../../../stroke-engine'
import { StrokePipeline } from '../../core/pipeline'
import { makePressureCurve } from '../../core/pressure'
import { PreviewContext } from '../brushes/preview'
import { projectHold } from '../guides/quickshape'

const tr = (ru: string, en: string) => (getLang() === 'ru' ? ru : en)
const names = [
  'Без обработки',
  'Быстрый',
  'Баланс',
  'Адаптивный',
  'Поводок',
  'Точный',
  'Интенсивный',
  'Настройки кисти'
]
export function modeSelect() {
  const el = h('select', { 'aria-label': tr('Режим линии', 'Stroke mode') })
  for (const [i, m] of modes.entries()) el.append(new Option(tr(names[i], m), m))
  el.value = prefs.v.stroke.mode
  el.onchange = () => {
    prefs.v.stroke.mode = el.value as Mode
    prefs.touch('stroke')
  }
  return el
}
const button = (text: string, onclick: () => void) => h('button', { class: 'btn', text, onclick })

export function profileControls(pane: HTMLElement, app: App) {
  const v = prefs.v.stroke
  const wrap = h('div', { class: 'stroke-settings' })
  const row = (name: string, el: HTMLElement) => h('div', { class: 'prow' }, h('label', { text: name }), el)
  const selected = h('select', { 'aria-label': tr('Профиль', 'Profile') })
  const name = h('input', { type: 'text', maxLength: 32, placeholder: tr('Название профиля', 'Profile name') })
  const options = (id: string) => {
    const el = h('select')
    el.append(new Option(tr('Общие настройки', 'Shared settings'), ''))
    for (const p of v.profiles) el.append(new Option(p.name + ' · ' + Math.round(100 * p.amount) + '%', p.id))
    el.value = id
    return el
  }
  const device = h('input', { type: 'checkbox' })
  const assignments = h('div')
  function refresh(id = '') {
    selected.replaceChildren(...Array.from(options(id).options))
    selected.value = id
    name.value = v.profiles.find((p) => p.id === id)?.name ?? ''
    device.checked = v.devices
    assignments.replaceChildren()
    for (const key of ['mouse', 'pen'] as const) {
      const el = options(v[key])
      el.disabled = !v.devices
      el.onchange = () => {
        v[key] = el.value
        prefs.touch('stroke')
      }
      assignments.append(row(key === 'pen' ? tr('Перо', 'Pen') : tr('Мышь', 'Mouse'), el))
    }
  }
  selected.onchange = () => refresh(selected.value)
  device.onchange = () => {
    v.devices = device.checked
    prefs.touch('stroke')
    refresh(selected.value)
  }
  const current = () => v.profiles.find((p) => p.id === selected.value)
  function save(copy: boolean) {
    const src = current()
    const p = {
      id: crypto.randomUUID() as string,
      name: name.value.trim() || tr('Профиль ', 'Profile ') + (v.profiles.length + 1),
      mode: v.mode,
      amount: prefs.v.streamline ?? app.state.preset.streamline,
      radius: app.state.smoothing.lazyRadius
    }
    if (copy && src) Object.assign(p, src, { id: crypto.randomUUID(), name: src.name + ' (2)' })
    else if (src) p.id = src.id
    if (src && !copy) Object.assign(src, p)
    else v.profiles.push(p)
    prefs.touch('stroke')
    refresh(p.id)
  }
  const hold = h('select')
  for (const [i, m] of ['off', 'curve', 'shape', 'both'].entries())
    hold.append(
      new Option(
        tr(['Выкл.', 'Кривая', 'Фигура', 'Кривая и фигура'][i], ['Off', 'Curve', 'Shape', 'Curve and shape'][i]),
        m
      )
    )
  hold.value = v.hold
  hold.onchange = () => {
    v.hold = hold.value as typeof v.hold
    prefs.touch('stroke')
  }
  const mode = modeSelect()
  mode.addEventListener('change', () => refresh(selected.value))
  wrap.append(
    row(tr('Общий режим', 'Shared mode'), mode),
    row(tr('Удержание', 'Hold'), hold),
    h('p', {
      class: 'kbd',
      text: tr('QuickShape и задержка сохраняются с рисунком.', 'QuickShape and hold delay are saved with the artwork.')
    }),
    row(tr('Отдельные профили устройств', 'Device profiles'), device),
    assignments
  )
  const details = h('details')
  details.append(
    h('summary', { text: tr('Управление профилями', 'Manage profiles') }),
    selected,
    name,
    button(tr('Сохранить текущие', 'Save current'), () => save(false)),
    button(tr('Копия', 'Duplicate'), () => save(true)),
    button(tr('Переименовать', 'Rename'), () => {
      const p = current()
      if (p && name.value.trim()) {
        p.name = name.value.trim()
        prefs.touch('stroke')
        refresh(p.id)
      }
    }),
    button(tr('Удалить', 'Delete'), () => {
      const p = current()
      if (!p) return
      v.profiles = v.profiles.filter((q) => q !== p)
      if (v.mouse === p.id) v.mouse = ''
      if (v.pen === p.id) v.pen = ''
      prefs.touch('stroke')
      refresh()
    })
  )
  details.append(
    button(tr('Сбросить режим', 'Reset mode'), () => {
      v.mode = 'Custom'
      v.devices = false
      v.hold = 'both'
      mode.value = v.mode
      hold.value = v.hold
      prefs.touch('stroke')
      refresh()
    })
  )
  wrap.append(details)
  refresh()
  pane.append(wrap)
  return () => {
    if (v.devices) {
      v.devices = false
      refresh(selected.value)
    }
  }
}

export function strokePad(app: App, onPressure: (p: number) => void) {
  const w = 300,
    hgt = 150
  const cv = h('canvas', { width: w, height: hgt, class: 'stroke-pad' })
  const el = h('div', { class: 'stroke-lab' }, cv)
  const ctx = cv.getContext('2d')!
  const pressureFilter = new PressureSmoother()
  const layer = new OffscreenCanvas(w, hgt)
  const gpu = new PreviewContext(app.gpu, w, hgt)
  const history: ImageData[] = []
  let session: StrokeSession | undefined,
    pointer = -1,
    timer = 0,
    frame = 0,
    overlay = false
  let points: Sample[] = [],
    last: Sample[] = [],
    raw: Sample[] = []
  const status = h('div', { class: 'kbd' })
  const repaint = () => {
    ctx.clearRect(0, 0, w, hgt)
    if (history.length) ctx.putImageData(history[history.length - 1], 0, 0)
  }
  const graph = h('canvas', { width: w, height: 54, style: 'width:100%;height:auto' })
  const chart = graph.getContext('2d')!
  let sizes: number[] = []
  function graphPath() {
    chart.clearRect(0, 0, w, 54)
    for (const [series, col] of [
      [raw.map((p) => p.pressure), '#ff9358'],
      [sizes.map((s) => s / Math.max(1, Math.min(55, app.state.settings.size))), '#00bd9a']
    ] as const) {
      chart.beginPath()
      series.forEach((n, i) => chart.lineTo((i * w) / Math.max(1, series.length - 1), 51 - Math.min(1, n) * 48))
      chart.strokeStyle = col
      chart.lineWidth = 1.6
      chart.stroke()
    }
  }
  function draw(path: Sample[]) {
    sizes = []
    repaint()
    if (!path.length) return
    const st = app.state
    const color: [number, number, number] = [0.18, 0.52, 0.89]
    gpu.clear()
    gpu.begin(st.preset, 'paint', color)
    const engine = gpu.engine
    const pipe = new StrokePipeline(
      {
        preset: st.preset,
        mode: 'paint',
        size: Math.min(55, st.settings.size),
        color,
        secondary: st.secondaryRgb ?? [1, 1, 1],
        curve: makePressureCurve({ points: prefs.v.pressureCurve }),
        smoothing: st.smoothing,
        seed: 1234,
        raw: true
      },
      {
        stamp: (d, t) => {
          if (!t) for (const dab of d) sizes.push(dab.size)
          engine.stamp(d, t)
        },
        restart: () => {
          sizes = []
          engine.restart()
        }
      }
    )
    for (const p of path) pipe.push(p)
    pipe.end()
    engine.end()
    const image = gpu.readLayer()
    layer.getContext('2d')!.putImageData(new ImageData(image as Uint8ClampedArray<ArrayBuffer>, w, hgt), 0, 0)
    ctx.drawImage(layer, 0, 0)
  }
  function compare() {
    if (!overlay) return
    for (const [path, color] of [
      [raw, '#ff8247'],
      [last, '#00cdaa']
    ] as const) {
      ctx.beginPath()
      for (const p of path) ctx.lineTo(p.x, p.y)
      ctx.strokeStyle = color
      ctx.stroke()
    }
  }
  const reset = () => {
    clearTimeout(timer)
    cancelAnimationFrame(frame)
    frame = 0
    session?.cancel()
    session = undefined
    pointer = -1
    points = []
  }
  const add = (ev: PointerEvent) => {
    if (!session) return
    const r = cv.getBoundingClientRect()
    const x = ((ev.clientX - r.left) * w) / r.width,
      y = ((ev.clientY - r.top) * hgt) / r.height
    const prev = session.raw.at(-1)
    const speed = prev ? Math.hypot(x - prev.x, y - prev.y) / Math.max(1, ev.timeStamp - prev.t) : 0
    const prevPressure = prev?.pressure ?? 1
    const pressure =
      ev.pointerType === 'pen'
        ? pressureFilter.apply(app.input.calibrator.normalize(ev.pressure), prefs.v.pressureSmoothing)
        : prefs.v.mousePressure === 'velocity'
          ? prevPressure + 0.25 * (Math.max(0.2, Math.min(1, 1.1 - speed * 0.35)) - prevPressure)
          : 1
    onPressure(pressure)
    session.append({
      x,
      y,
      t: ev.timeStamp,
      pressure,
      tiltX: ev.tiltX,
      tiltY: ev.tiltY,
      twist: ev.twist,
      pointerType: ev.pointerType === 'pen' ? 'pen' : 'mouse'
    })
    const hold = projectHold(app.doc)
    if (session.preview !== session.live) return
    const anchor = points[0]
    if (!anchor || Math.hypot(x - anchor.x, y - anchor.y) > hold.tolerance) {
      points = [session.raw.at(-1)!]
      clearTimeout(timer)
      if (hold.enabled)
        timer = window.setTimeout(() => {
          const candidate = session?.advance(ev.timeStamp + hold.holdMs)
          if (session && candidate) draw(session.choose(candidate.shape ?? 'curve'))
        }, hold.holdMs)
    }
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        if (session) draw(session.preview)
      })
  }
  cv.onpointerdown = (e) => {
    if (session || e.button !== 0) return
    pressureFilter.reset()
    pointer = e.pointerId
    cv.setPointerCapture(pointer)
    const st = app.state,
      v = prefs.v,
      hold = projectHold(app.doc)
    const cfg = resolveStroke(
      v.stroke,
      st.preset,
      { ...st.smoothing, amount: v.streamline ?? st.preset.streamline },
      e.pointerType
    )
    session = new StrokeSession({ ...cfg, tolerance: hold.tolerance, delay: hold.holdMs, minimum: hold.minLength })
    status.textContent =
      tr('Режим ', 'Mode ') +
      tr(names[modes.indexOf(cfg.profile!)], cfg.profile!) +
      ' · ' +
      Math.round(session.options.amount * 100) +
      '%'
    add(e)
  }
  cv.onpointermove = (e) => {
    if (pointer !== e.pointerId) return
    const list = e.getCoalescedEvents?.() ?? []
    for (const p of list.length ? list : [e]) add(p)
  }
  cv.onpointerup = (e) => {
    if (!session || pointer !== e.pointerId) return
    const prev = session.raw.at(-1)
    const r = cv.getBoundingClientRect()
    const x = ((e.clientX - r.left) * w) / r.width,
      y = ((e.clientY - r.top) * hgt) / r.height
    if (prev && Math.hypot(x - prev.x, y - prev.y) > 0.01) session.append({ ...prev, x, y, t: e.timeStamp })
    raw = session.raw.slice()
    held = session.preview !== session.live
    last = session.finish().slice()
    draw(last)
    graphPath()
    history.push(ctx.getImageData(0, 0, w, hgt))
    if (history.length > 16) history.shift()
    reset()
    compare()
    onPressure(0)
  }
  cv.onlostpointercapture = cv.onpointercancel = (e) => {
    if (e.pointerId === pointer) {
      reset()
      repaint()
      onPressure(0)
    }
  }
  function clear(undo: boolean) {
    reset()
    raw = []
    last = []
    sizes = []
    graphPath()
    if (undo) history.pop()
    else history.length = 0
    onPressure(0)
    repaint()
  }
  let held = false,
    replayFrame = 0
  function replay() {
    if (session || !raw.length || !history.length) return
    const st = app.state,
      v = prefs.v,
      hold = projectHold(app.doc)
    const cfg = resolveStroke(
      v.stroke,
      st.preset,
      { ...st.smoothing, amount: v.streamline ?? st.preset.streamline },
      raw[0].pointerType
    )
    const s = new StrokeSession({ ...cfg, tolerance: hold.tolerance, delay: hold.holdMs, minimum: hold.minLength })
    s.begin(raw[0])
    s.push(raw.slice(1))
    if (held && hold.enabled) {
      const candidate = s.advance(raw.at(-1)!.t + hold.holdMs)
      if (candidate) s.choose(candidate.shape ?? 'curve')
    }
    last = s.finish().slice()
    history.pop()
    draw(last)
    history.push(ctx.getImageData(0, 0, w, hgt))
    graphPath()
    compare()
    status.textContent = tr('Повтор · ', 'Replay · ') + Math.round(s.options.amount * 100) + '%'
  }
  const stop = prefs.events.on('change', () => {
    cancelAnimationFrame(replayFrame)
    replayFrame = requestAnimationFrame(replay)
  })
  el.append(
    graph,
    h('div', {
      class: 'kbd',
      text: tr('Оранжевый · нажим   /   Зелёный · толщина', 'Orange · pressure   /   Green · width')
    }),
    status,
    button(tr('Повтор', 'Replay'), replay),
    button(tr('Отмена', 'Undo'), () => clear(true)),
    button(tr('Очистить', 'Clear'), () => clear(false)),
    button(tr('Сравнить', 'Compare'), () => {
      overlay = !overlay
      repaint()
      compare()
    }),
    h('div', { class: 'kbd', text: tr('Оранжевый: ввод. Зелёный: результат.', 'Orange: input. Green: result.') })
  )
  return {
    el,
    dispose() {
      reset()
      stop()
      cancelAnimationFrame(replayFrame)
      gpu.dispose()
    }
  }
}
