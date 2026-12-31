import { openStudio } from '../features/color/studio'
import { field, geometry, sample, position } from './picker'
import { openPrefs } from '../features/interface/prefsDialog'
import { modeSelect } from '../features/interface/strokeSettings'
import { version } from '../../../../package.json'
import type { UIContext, MenuId } from './registry'
import { menus, panels, menuEvents } from './registry'
import { h, icon } from './dom'
import { getLang, onLangChange } from '../i18n'
import { prefs } from '../input/prefs'
import { galleryRef } from '../features/color/galleryRef'
import { shortcutMap } from '../input/shortcuts'
import { actionLabel, actionCategory, listActions, actionEnv, runAction } from '../input/actions'
import { MAX_BRUSH_SIZE, rgbToHsv, rgbToHex, hexToRgb } from '../app/state'
import { library } from '../features/brushes/library'
import { brushName, getPristineBrush } from '../brush/presets'
import { brushThumbnail } from '../features/brushes/preview'
import { renderLayerPanel } from './layerPanel'
import './workspace.css'
import { managePanels, appearance } from './panels'
import './layout.css'
import { installDocuments } from './documents'

const label = (ru: string, en: string) => (getLang() === 'ru' ? ru : en)
const el = (cls: string) => h('div', { class: cls })
function button(name: string, action: () => void, ...nodes: (Node | string)[]) {
  return h('button', { type: 'button', title: name, 'aria-label': name, onclick: action }, ...nodes)
}
function glyph(d: string) {
  const svg = icon('plus', 18)
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  p.setAttribute('d', d)
  svg.replaceChildren(p)
  return svg
}
const invoke = (id: string) => runAction(id, actionEnv())
const query = (s: string) => document.querySelector<HTMLElement>(s)!

export function installWorkspace(ctx: UIContext) {
  const { app, popovers } = ctx,
    st = app.state,
    root = query('#app')
  appearance()
  const brand = button(label('Галерея', 'Gallery'), () => invoke('gallery.toggle'))
  brand.className = 'layn-brand'
  query('.tb-left').prepend(brand)
  const bar = el('layn-bar'),
    tabs = el('layn-tabs'),
    rail = el('layn-rail'),
    dock = el('layn-dock'),
    foot = el('layn-foot')
  const title = query('.tb-title'),
    tools = query('.tb-right'),
    side = query('.sidebar')
  const toolButtons = [...tools.querySelectorAll<HTMLElement>('.tb-icon:not(.tb-layers,.bw-frame-btn)')]
  const history = [...side.querySelectorAll('.round-btn')]
  const help = query('.tb-help')
  const modify = side.querySelector('.modify-btn')!
  root.append(bar, tabs, rail, dock, foot)
  installDocuments(ctx, tabs)
  const stage = query('#stage')
  const strips = Array.from(document.querySelectorAll<HTMLElement>('.an-strip'))
  function layout() {
    const rect = stage.getBoundingClientRect()
    const style = document.documentElement.style
    const height = Math.max(0, ...strips.map((s) => s.offsetHeight))
    style.setProperty('--strip-height', height ? height + 12 + 'px' : '0px')
    style.setProperty('--stage-left', rect.left + 8 + 'px')
    style.setProperty('--stage-span', Math.max(0, rect.width - 16) + 'px')
    style.setProperty('--ref-height', Math.max(0, stage.clientHeight - 16) + 'px')
  }
  const bounds = new ResizeObserver(layout)
  bounds.observe(stage)
  for (const strip of strips) bounds.observe(strip)
  new MutationObserver(layout).observe(document.body, { attributeFilter: ['class'] })
  layout()
  const call = (group: MenuId, id: string) => {
    const it = menus[group].find((x) => x.id === id)
    if (it?.run && !it.disabled) {
      popovers.close()
      menuEvents.emit('run', { menu: group, id })
      void it.run(ctx)
    }
  }
  const open = (id: string, anchor: HTMLElement) => {
    const p = panels.get(id)
    if (p)
      popovers.toggle(id, anchor, (body) => p.render(body, ctx), {
        title: p.title,
        width: p.width,
        align: anchor.getBoundingClientRect().left < innerWidth / 2 ? 'left' : 'right'
      })
  }
  matchMedia('(max-width:970px)').addEventListener('change', () => root.classList.remove('dock-toggle'))
  const top = el('layn-tools')
  query('.topbar').append(top)
  let dispose: (() => void)[] = []
  function build() {
    popovers.close()
    for (const f of dispose) f()
    dispose = []
    const listen = (f: () => void) => dispose.push(f)
    for (const x of [bar, rail, dock, foot, top]) x.replaceChildren()
    const preset = button(label('Библиотека кистей', 'Brush library'), () => open('lib-' + st.tool, preset))
    const sample = h('canvas', { width: 164, height: 58 }),
      presetName = h('span')
    preset.className = 'layn-preset'
    preset.append(sample, presetName, icon('chevd', 12))
    bar.append(preset)
    const control = (name: string, read: () => number, write: (v: number) => void, max: number, suffix: string) => {
      const value = h('b')
      const trigger = button(
        name,
        () =>
          popovers.toggle(
            name,
            trigger,
            (body) => {
              const field = h('input', { type: 'number', min: suffix === ' px' ? 1 : 0, max, value: read() })
              const slider = h('input', { type: 'range', min: field.min, max, value: read() })
              const apply = (v: number) => {
                if (!Number.isFinite(v)) return
                write(Math.max(+field.min, Math.min(max, v)))
                field.value = slider.value = String(read())
              }
              field.onchange = () => apply(field.valueAsNumber)
              slider.oninput = () => apply(slider.valueAsNumber)
              body.append(h('div', { class: 'layn-adjust' }, slider, field))
              if (suffix === '%' && max === 100 && name === label('Стабилизация', 'StreamLine')) {
                const advanced = label('Настройки линии', 'Stroke settings')
                const source = h('div', { class: 'kbd' })
                const syncSource = () => {
                  const v = prefs.v.stroke
                  const describe = (id: string) => {
                    const p = v.profiles.find((p) => p.id === id)
                    return p ? p.name + ' ' + Math.round(p.amount * 100) + '%' : read() + '%'
                  }
                  source.textContent = v.devices
                    ? label('Мышь ', 'Mouse ') + describe(v.mouse) + ' · ' + label('Перо ', 'Pen ') + describe(v.pen)
                    : prefs.v.streamline === null
                      ? label('Из кисти', 'Brush setting')
                      : label('Для всех кистей', 'All brushes')
                }
                const select = modeSelect()
                const src = h('select', { 'aria-label': label('Источник', 'Source') })
                for (const n of [
                  label('Все кисти', 'All brushes'),
                  label('Из кисти', 'Brush'),
                  label('По устройству', 'Device profiles')
                ])
                  src.add(new Option(n))
                src.selectedIndex = prefs.v.stroke.devices ? 2 : prefs.v.streamline === null ? 1 : 0
                const lock = () => {
                  field.disabled = slider.disabled = src.selectedIndex !== 0
                  select.disabled = src.selectedIndex === 2
                }
                lock()
                src.onchange = () => {
                  prefs.v.stroke.devices = src.selectedIndex === 2
                  if (src.selectedIndex === 2) prefs.touch('stroke')
                  else prefs.set('streamline', src.selectedIndex === 1 ? null : read() / 100)
                  slider.value = field.value = String(read())
                  lock()
                  syncSource()
                }
                body.prepend(src)
                syncSource()
                select.addEventListener('change', syncSource)
                slider.addEventListener('input', syncSource)
                field.addEventListener('change', syncSource)
                body.append(
                  source,
                  select,
                  button(
                    advanced,
                    () => {
                      popovers.close()
                      openPrefs(app, 'pressure')
                    },
                    advanced
                  )
                )
              }
            },
            { width: 242, title: name, align: 'left' }
          ),
        h('span', { text: name }),
        value,
        icon('chevd', 12)
      )
      trigger.className = 'layn-setting'
      let origin = 0,
        initial = 0,
        dragged = false
      trigger.onpointerdown = (e) => {
        if (e.button !== 0 || (name === label('Стабилизация', 'StreamLine') && prefs.v.stroke.devices)) return
        origin = e.clientX
        initial = read()
        dragged = false
        trigger.setPointerCapture(e.pointerId)
      }
      trigger.onpointermove = (e) => {
        if (!trigger.hasPointerCapture(e.pointerId) || (Math.abs(e.clientX - origin) < 4 && !dragged)) return
        dragged = true
        write(
          Math.min(
            max,
            Math.max(suffix === ' px' ? 1 : 0, initial + Math.round((e.clientX - origin) * (e.shiftKey ? 0.2 : 1)))
          )
        )
      }
      trigger.addEventListener(
        'click',
        (e) => {
          if (dragged && e.detail) {
            e.stopImmediatePropagation()
            dragged = false
          }
        },
        true
      )
      const sync = () => {
        const stroke = name === label('Стабилизация', 'StreamLine')
        value.textContent =
          stroke && prefs.v.stroke.devices
            ? ['pen', 'mouse']
                .map((key) => {
                  const p = prefs.v.stroke.profiles.find(
                    (x) => x.id === (key === 'pen' ? prefs.v.stroke.pen : prefs.v.stroke.mouse)
                  )
                  return (
                    (key === 'pen' ? label('Перо ', 'Pen ') : label('Мышь ', 'Mouse ')) +
                    ((p?.mode ?? prefs.v.stroke.mode) === 'Raw'
                      ? 'Raw'
                      : (p ? Math.round(p.amount * 100) : read()) + '%')
                  )
                })
                .join(' / ')
            : stroke && prefs.v.stroke.mode === 'Raw'
              ? 'Raw'
              : read() + suffix
        trigger.title = name + ' ' + value.textContent
      }
      sync()
      listen(st.events.on('toolSettings', sync))
      listen(prefs.events.on('change', sync))
      bar.append(trigger)
    }
    control(
      label('Размер', 'Size'),
      () => Math.round(st.settings.size),
      (n) => st.setSize(n),
      MAX_BRUSH_SIZE,
      ' px'
    )
    control(
      label('Непрозрачность', 'Opacity'),
      () => Math.round(st.settings.opacity * 100),
      (n) => st.setOpacity(n / 100),
      100,
      '%'
    )
    control(
      label('Стабилизация', 'StreamLine'),
      () => Math.round(100 * (st.smoothingOverride ?? st.preset.streamline)),
      (n) => {
        prefs.v.stroke.devices = false
        prefs.set('streamline', n / 100)
      },
      100,
      '%'
    )
    const gear = button(
      label('Настройки', 'Settings'),
      () => call('actions', 'prefs'),
      glyph('M3 6h4m4 0h10M3 18h10m4 0h4M7 4h4v4H7zM13 16h4v4h-4z')
    )
    bar.append(h('span', { class: 'layn-space' }), ...history)
    const toggle = button(
      label('Боковые панели', 'Side panels'),
      () => {
        root.classList.toggle('dock-toggle')
        popovers.close()
      },
      glyph('M3 4h18v16H3zM15 4v16')
    )
    bar.append(toggle)
    const gallery = button(label('Галерея', 'Gallery'), () => invoke('gallery.toggle'), icon('grid', 15))
    top.append(
      gallery,
      title,
      button(label('Новый холст', 'New canvas'), () => ctx.showNewDocumentDialog(), icon('plus', 15)),
      button(
        label('Экспорт', 'Export'),
        () => call('actions', 'share-image'),
        icon('share', 16),
        h('span', { text: label('Экспорт', 'Export') })
      ),
      gear
    )
    const sep = () => h('hr')
    rail.append(
      button(
        label('Трансформировать', 'Transform'),
        () => call('transform', 'tf-free'),
        glyph('M12 2v20M2 12h20M8 6l4-4 4 4M8 18l4 4 4-4M6 8l-4 4 4 4M18 8l4 4-4 4')
      ),
      button(
        label('Прямоугольник', 'Rectangle'),
        () => call('selection', 'sel-rect'),
        glyph('M3 8V3h5m8 0h5v5m0 8v5h-5m-8 0H3v-5M3 11v2M21 11v2M11 3h2m-2 18h2')
      ),
      button(
        label('Лассо', 'Freehand'),
        () => call('selection', 'sel-free'),
        glyph('M6 16C-3 10 5 2 14 4S24 18 10 17C2 15 6 9 10 14Q13 18 8 22')
      ),
      button(
        label('Умное выделение', 'Smart selection'),
        () => invoke('smartselect.open'),
        glyph('M3 19 15 7l2 2L5 21zM18 2v3M20 6h3M10 3v3M8 4h4M18 13v4M16 15h4')
      ),
      sep(),
      toolButtons[0],
      toolButtons[2],
      toolButtons[1],
      modify,
      button(
        label('Добавить текст', 'Add text'),
        () => call('actions', 'add-text'),
        glyph('M4 8V4h16v4M12 4v16M8 20h8')
      ),
      sep(),
      button(
        label('Уместить холст', 'Fit canvas'),
        () => app.fit(),
        glyph('M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 10h6')
      ),
      tools
    )
    const section = (name: string, id: string, openFull: () => void) => {
      const part = el('layn-section ' + id),
        head = el('layn-head'),
        body = el('layn-body')
      const fold = button(
        name,
        () => {
          part.classList.toggle('fold')
          fold.setAttribute('aria-expanded', String(!part.classList.contains('fold')))
        },
        icon('chevd', 14),
        name
      )
      fold.setAttribute('aria-expanded', 'true')
      head.append(fold, button(label('Открыть панель', 'Open panel'), openFull, icon('more', 18)))
      part.append(head, body)
      dock.append(part)
      return body
    }
    const brushes = section(label('Кисти', 'Brushes'), 'dock-brush', () => open('lib-' + st.tool, brushes))
    const grid = el('layn-grid'),
      filters = el('layn-filters')
    let fav = 0,
      pending = 0
    let observer: IntersectionObserver | undefined
    const cancelPreviews = () => {
      observer?.disconnect()
      cancelAnimationFrame(pending)
      pending = 0
    }
    const fill = () => {
      cancelPreviews()
      const b = st.preset
      const original = getPristineBrush(b.id)
      presetName.textContent =
        brushName(b) +
        (original &&
        ['spacing', 'streamline', 'hardness', 'defaultSize'].some(
          (key) => b[key as keyof typeof b] !== original[key as keyof typeof b]
        )
          ? ' •'
          : '')
      grid.replaceChildren()
      const current = library.setsContaining(b.id)[0]
      const list = fav
        ? library.brushesOf(fav === 1 ? 'favorites' : 'recent')
        : current
          ? library.brushesOf(current.id)
          : [b]
      const seen = new Set<string>()
      const queue: (() => void)[] = []
      const preview = (cv: HTMLCanvasElement, p: typeof b) => {
        const c = brushThumbnail(app, p, 164, 58)
        const g = cv.getContext('2d')!
        g.clearRect(0, 0, 164, 58)
        if (c) g.drawImage(c, 0, 0)
      }
      const next = () => {
        pending = 0
        if (!app.engine.active && !app.input.drawing) queue.shift()?.()
        if (queue.length) pending = requestAnimationFrame(next)
      }
      const cells = new Map<Element, () => void>()
      observer = new IntersectionObserver(
        (entries, owner) => {
          if (owner !== observer) return
          for (const e of entries) {
            const draw = cells.get(e.target)
            if (!e.isIntersecting || !draw) continue
            cells.delete(e.target)
            owner.unobserve(e.target)
            queue.push(draw)
          }
          if (!pending && queue.length) pending = requestAnimationFrame(next)
        },
        { root: grid, rootMargin: '60px' }
      )
      queue.push(() => preview(sample, b))
      for (const brush of list) {
        if (seen.has(brush.id)) continue
        seen.add(brush.id)
        const cv = h('canvas', { width: 164, height: 58 })
        const cell = button(
          brushName(brush),
          () => {
            if (brush.id === st.preset.id) open('lib-' + st.tool, cell)
            else st.setPreset(st.tool, brush.id)
          },
          cv
        )
        cell.classList.toggle('active', brush.id === b.id)
        cell.oncontextmenu = (e) => {
          e.preventDefault()
          library.toggleFavorite(brush.id)
        }
        grid.append(cell)
        cells.set(cell, () => preview(cv, brush))
        observer.observe(cell)
      }
      if (!seen.size)
        grid.append(
          h('span', {
            text: label('Правый клик по кисти добавит её в избранное', 'Right-click a brush to add it here')
          })
        )
      pending = requestAnimationFrame(next)
      const selected = grid.querySelector<HTMLElement>('.active')
      if (selected) grid.scrollTop = selected.offsetTop - grid.offsetTop
      filters.querySelectorAll('button').forEach((btn, i) => btn.classList.toggle('active', i === fav))
    }
    for (const [i, name] of [
      label('Набор', 'Set'),
      label('Избранные', 'Favourites'),
      label('Недавние', 'Recent')
    ].entries())
      filters.append(
        button(
          name,
          () => {
            fav = i
            fill()
          },
          name
        )
      )
    brushes.append(filters, grid)
    let last = st.preset
    listen(
      st.events.on('toolSettings', () => {
        if (last !== st.preset) {
          last = st.preset
          fill()
        }
      })
    )
    listen(library.events.on('change', fill))
    listen(
      library.events.on('recent', () => {
        if (fav === 2) fill()
      })
    )
    listen(cancelPreviews)
    fill()
    const layers = section(label('Слои', 'Layers'), 'dock-layers', () => open('layers', layers))
    listen(renderLayerPanel(layers, ctx))
    const colors = section(label('Цвет', 'Colour'), 'dock-color', () => open('color', colors))
    listen(colorWheel(ctx, colors))
    listen(managePanels(dock, bar, toggle, label, (id) => call('actions', id)))
    const dims = h('span'),
      zoom = button(label('Масштаб 100%', 'Actual size'), () => invoke('view.zoom100'))
    const rotation = button(label('Сбросить поворот', 'Reset rotation'), () => invoke('view.resetRotation'))
    const status = () => {
      const d = app.doc
      dims.textContent = d.isInfinite
        ? label('Бесконечный холст', 'Infinite canvas')
        : d.width + ' × ' + d.height + ' px'
      zoom.textContent = Math.round(app.view.zoom * 1000) / 10 + '%'
      rotation.textContent = '↻  ' + Math.round((app.view.rot * 180) / Math.PI) + '°'
    }
    listen(app.events.on('doc', status))
    listen(app.events.on('view', status))
    status()
    const timeline = button(
      label('История', 'History'),
      () => {
        popovers.toggle(
          'history',
          timeline,
          (body) => {
            const doc = app.doc,
              stack = doc.history
            const entries = [label('Начало доступной истории', 'Earliest available state'), ...stack.timeline]
            entries.forEach((text, index) => {
              const row = button(
                text,
                () => {
                  popovers.close()
                  if (app.doc !== doc || app.input.drawing || app.engine.active) return
                  const steps = index - stack.undoCount
                  for (let i = 0; i < Math.abs(steps); i++) {
                    const before = stack.undoCount
                    if (steps > 0) app.redo()
                    else app.undo()
                    if (before === stack.undoCount) break
                  }
                },
                String(index) + '  ' + text
              )
              row.className = 'menu-item' + (index === stack.undoCount ? ' current' : '')
              body.prepend(row)
            })
          },
          { width: 294, title: label('История', 'History') }
        )
      },
      '↶ ' + label('История', 'History')
    )
    const commands = button(
      label('Найти команду', 'Find command'),
      () => {
        popovers.toggle(
          'commands',
          commands,
          (body) => {
            const search = h('input', {
              class: 'layn-search',
              type: 'search',
              placeholder: label('Команда или кисть', 'Command or brush')
            })
            const list = h('div', { class: 'cmd-matches' })
            const items = listActions()
              .filter((a) => a.run)
              .map((a) => ({ id: a.id, name: actionLabel(a), cat: actionCategory(a) }))
            const update = () => {
              const needle = search.value.trim().toLowerCase()
              list.replaceChildren()
              list.scrollTop = 0
              for (const a of items.filter((a) => (a.name + ' ' + a.cat).toLowerCase().includes(needle)).slice(0, 80)) {
                const row = button(
                  a.cat,
                  () => {
                    popovers.close()
                    invoke(a.id)
                  },
                  a.name,
                  h('span', { class: 'kbd', text: shortcutMap.keysFor(a.id)[0] || '' })
                )
                row.className = 'menu-item'
                list.append(row)
              }
            }
            const empty = h('div', { class: 'empty', text: label('Ничего не найдено', 'No commands found') })
            search.oninput = () => {
              update()
              if (!list.childElementCount) list.append(empty)
            }
            search.onkeydown = (e) => {
              if (e.key === 'Enter') list.querySelector('button')?.click()
            }
            body.append(search, list)
            update()
            requestAnimationFrame(() => search.focus())
          },
          { width: 350, title: label('Команды', 'Commands') }
        )
      },
      glyph('M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0')
    )
    foot.append(
      icon('frame', 14),
      dims,
      zoom,
      rotation,
      h('span', { class: 'layn-space' }),
      commands,
      timeline,
      button(
        label('Референсы и навигатор', 'References and navigator'),
        () => call('actions', 'reference-window'),
        icon('frame', 15)
      ),
      button(label('Направляющие', 'Guides'), () => call('actions', 'guide-edit'), icon('grid', 15)),
      button('Layn', () => call('actions', 'about'), 'Layn  ' + version),
      help
    )
  }
  build()
  onLangChange(build)
  window.addEventListener('layn-layout', build)
  requestAnimationFrame(() => app.fit())
}

function colorWheel(ctx: UIContext, body: HTMLElement) {
  const st = ctx.app.state
  const wheel = el('layn-wheel'),
    square = el('layn-sv'),
    dot = el('layn-dot'),
    hue = el('layn-hue')
  const patch = h('canvas', { width: 144, height: 144, style: 'width:100%;height:100%;display:block' })
  let lastHue = -1
  const shape = geometry()
  square.append(patch, dot)
  square.style.backgroundImage = 'none'
  if (shape === 'disc') square.style.inset = '14%'
  wheel.append(square, hue)
  const controls = el('layn-rgb'),
    swatches = el('layn-swatches')
  const pick = h('input', { type: 'color', title: label('Цвет', 'Colour') })
  const secondary = button(label('Поменять цвета (X)', 'Swap colours (X)'), () => st.swapColors())
  controls.append(h('div', { class: 'color-pair' }, pick, secondary))
  const channels = ['R', 'G', 'B'].map((name, i) => {
    const field = h('input', { type: 'number', min: 0, max: 255, 'aria-label': name })
    field.onchange = () => {
      const rgb = st.rgb
      rgb[i] = Math.min(255, Math.max(0, Number(field.value))) / 255
      st.setColor(rgbToHsv(...rgb), true)
    }
    controls.append(h('label', {}, name, field))
    return field
  })
  const hex = h('input', { type: 'text', maxLength: 7, 'aria-label': 'HEX' })
  const copy = button(
    label('Копировать HEX', 'Copy HEX'),
    () => void navigator.clipboard.writeText(hex.value).then(() => ctx.toast(hex.value)),
    icon('copy', 13)
  )
  controls.append(h('div', { class: 'hex-line' }, hex, copy))
  const mini = button(
    label('Показать или скрыть RGB', 'Show or hide RGB'),
    () => {
      body.classList.toggle('no-rgb')
      localStorage.setItem('layn.no-rgb', body.classList.contains('no-rgb') ? '1' : '0')
    },
    'RGB'
  )
  body.classList.toggle('no-rgb', localStorage.getItem('layn.no-rgb') === '1')
  body.previousElementSibling!.insertBefore(mini, body.previousElementSibling!.lastChild)
  const palette = () => 'layn.swatches.' + (galleryRef.store?.idOf(ctx.app.doc) ?? 'default')
  const pin = button(
    label('Закрепить цвет в работе', 'Pin colour for this artwork'),
    () => {
      const key = palette(),
        pins = (localStorage.getItem(key) || '').split(',').filter(Boolean)
      if (!pins.includes(hex.value)) pins.unshift(hex.value)
      localStorage.setItem(key, pins.slice(0, 8).join(','))
      sync()
    },
    '☆'
  )
  const studio = button('Layn Color', () => openStudio(ctx.app), '◉')
  studio.className = 'color-launch'
  body.previousElementSibling!.insertBefore(studio, mini)
  body.previousElementSibling!.insertBefore(pin, mini)
  body.append(wheel, controls, swatches)
  const commit = (str: string) => {
    const rgb = hexToRgb(str)
    if (rgb) st.setColor(rgbToHsv(...rgb), true)
    else sync()
  }
  hex.onchange = () => commit(hex.value)
  pick.oninput = () => commit(pick.value)
  let mode = '',
    last = ''
  const sync = () => {
    const { h, s, v } = st.color
    if (h !== lastHue) {
      lastHue = h
      const g = patch.getContext('2d')!,
        img = g.createImageData(144, 144)
      for (let i = 0; i < 144 * 144; i++) {
        const c = field(((i % 144) + 0.5) / 72 - 1, (Math.floor(i / 144) + 0.5) / 72 - 1, h, shape)
        if (c) {
          img.data[i * 4] = 255 * c[0]
          img.data[i * 4 + 1] = 255 * c[1]
          img.data[i * 4 + 2] = 255 * c[2]
          img.data[i * 4 + 3] = 255
        }
      }
      g.putImageData(img, 0, 0)
    }
    const pt = position(s, v, shape)
    dot.style.left = (pt.x + 1) * 50 + '%'
    dot.style.top = (pt.y + 1) * 50 + '%'
    hue.style.transform = 'rotate(' + h + 'deg)'
    pick.value = hex.value = rgbToHex(st.rgb)
    channels.forEach((f, i) => (f.value = String(Math.round(st.rgb[i] * 255))))
    secondary.style.background = rgbToHex(st.secondaryRgb)
    const pinned = (localStorage.getItem(palette()) || '').split(',').filter(Boolean)
    studio.classList.toggle('active', !!st.lockedColors.length)
    const shades = st.lockedColors.length ? st.lockedColors.slice(0,8) : [
      ...new Set([
        ...pinned,
        ...st.recentColors,
        '#101010',
        '#f5f5f3',
        '#bcbcbc',
        '#626262',
        '#383838',
        '#f4eada',
        '#d5c6b3',
        '#9e8975'
      ])
    ].slice(0, 8)
    if (last !== shades.join() + '|' + pinned.join()) {
      last = shades.join() + '|' + pinned.join()
      swatches.replaceChildren(
        ...shades.map((c) => {
          const b = button(c, () => commit(c))
          b.style.background = c
          if (pinned.includes(c)) {
            b.className = 'pinned-color'
            b.title += ' · ' + label('ПКМ открепляет', 'Right-click to unpin')
            b.oncontextmenu = (e) => {
              e.preventDefault()
              localStorage.setItem(palette(), pinned.filter((x) => x !== c).join(','))
              sync()
            }
          }
          return b
        })
      )
    }
  }
  const move = (e: PointerEvent, end = false) => {
    if (!mode) return
    const box = (mode === 'sv' ? square : wheel).getBoundingClientRect()
    const x = (e.clientX - box.left) / box.width,
      y = (e.clientY - box.top) / box.height
    st.setColor(
      mode === 'sv'
        ? { h: st.color.h, ...sample(x * 2 - 1, y * 2 - 1, shape) }
        : { ...st.color, h: ((Math.atan2(y - 0.5, x - 0.5) * 180) / Math.PI + 360) % 360 },
      end
    )
  }
  wheel.onpointerdown = (e) => {
    if (mode) return
    mode = square.contains(e.target as Node) ? 'sv' : 'h'
    wheel.setPointerCapture(e.pointerId)
    move(e)
  }
  wheel.onpointermove = (e) => {
    if (wheel.hasPointerCapture(e.pointerId)) move(e)
  }
  wheel.onpointerup = (e) => {
    if (wheel.hasPointerCapture(e.pointerId)) {
      move(e, true)
      mode = ''
    }
  }
  wheel.onlostpointercapture = () => {
    mode = ''
  }
  sync()
  body.addEventListener('layn-redraw', () => {
    lastHue = -1
    sync()
  })
  const a = st.events.on('color', sync),
    b = ctx.app.events.on('doc', sync)
  return () => {
    a()
    b()
  }
}
