import { converter } from 'culori'
import type { App } from '../../app/app'
import { h } from '../../ui/dom'
import { getLang, onLangChange } from '../../i18n'
import { hsvToHex, hexToHsv, rgbToHex } from './colorMath'
import { ink, lch, limit, harmony, snap } from './hues'
import { paletteStore } from './paletteStore'
import { paletteName, makePalette, extractPalette } from './palettes'
import { openProfileDialog } from '../profiles/dialog'
import { docMeta, profileListeners } from '../animio/docMeta'
import { adjustmentPanels } from '../adjustments'
import { Color, mix } from 'spectral.js'
import './studio.css'

const tr = (ru: string, en: string) => (getLang() === 'ru' ? ru : en)
const row = (...children: HTMLElement[]) => h('div', { class: 'lc-row' }, ...children)
const btn = (name: string, run: () => void, cls = '') => h('button', { class: cls, onclick: run }, name)
function select(labels: string[], at: number, change: (i: number) => void) {
  const s = h('select', {}, ...labels.map((name) => h('option', {}, name)))
  s.selectedIndex = at
  s.onchange = () => change(s.selectedIndex)
  return s
}
function range(name: string, max: number, value: number, change: (n: number) => void) {
  const slider = h('input', { type: 'range', min: 0, max, value, 'aria-label': name })
  const input = h('input', { type: 'number', min: 0, max, value, 'aria-label': name })
  const set = (n: number) => (slider.value = input.value = String(Math.round(n)))
  slider.oninput = () => {
    set(slider.valueAsNumber)
    change(+slider.value)
  }
  input.onchange = () => {
    set(Math.min(max, Math.max(0, Number(input.value) || 0)))
    change(+slider.value)
  }
  return { el: h('label', { class: 'lc-range' }, name, slider, input), set }
}
function chips(colors: string[], pick: (hex: string) => void) {
  return h(
    'div',
    { class: 'lc-chips' },
    ...colors.map((c) =>
      h('button', { style: 'background:' + c, title: c, 'aria-label': c, onclick: () => pick(c) })
    )
  )
}
let closePanel: (() => void) | undefined
let page = 0,
  scheme = 1
let pigments = ['#1244b5', '#ffcf19', '#da3942']
let parts = [50, 50, 0]
let profile: Uint8Array | null = null,
  profileName = 'Windows SWOP'
export function openStudio(app: App) {
  if (closePanel) {
    closePanel()
    return
  }
  const st = app.state,
    store = paletteStore()
  const current = () => hsvToHex(st.color)
  const pick = (hex: string) => st.setColor(hexToHsv(hex)!, true)
  const panel = h('section', { class: 'layn-color-studio' })
  const tabs = row(),
    body = h('div', { class: 'lc-page' }),
    patch = h('span', { class: 'lc-patch' })
  const heading = h('header', {}, h('strong', {}, 'Layn Color'), patch, btn('×', close))
  panel.append(heading, tabs, body)
  document.body.append(panel)
  let update = () => {},
    dispose = () => {}
  const onColor = () => {
    patch.textContent = current()
    patch.style.borderLeftColor = current()
    update()
  }
  const off = st.events.on('color', onColor),
    offDoc = app.events.on('doc', close),
    offLang = onLangChange(close)
  const onProfile = (doc: App['doc']) => {
    if (doc === app.doc && page === 3) show(3)
  }
  profileListeners.add(onProfile)
  function escape(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      close()
    }
  }
  function close() {
    dispose()
    off()
    offDoc()
    offLang()
    profileListeners.delete(onProfile)
    panel.remove()
    closePanel = undefined
    window.removeEventListener('keydown', escape, true)
    window.removeEventListener('resize', align)
  }
  closePanel = close
  window.addEventListener('keydown', escape, true)
  let x = Math.max(8, innerWidth - panel.offsetWidth - (innerWidth > 950 ? 340 : 18)),
    y = 100
  function align() {
    x = Math.max(6, Math.min(innerWidth - panel.offsetWidth - 6, x))
    y = Math.max(6, Math.min(innerHeight - panel.offsetHeight - 6, y))
    panel.style.left = x + 'px'
    panel.style.top = y + 'px'
  }
  window.addEventListener('resize', align)
  heading.onpointerdown = (e) => {
    if ((e.target as Element).closest('button')) return
    const dx = e.clientX - x,
      dy = e.clientY - y
    heading.setPointerCapture(e.pointerId)
    heading.onpointermove = (p) => {
      x = p.clientX - dx
      y = p.clientY - dy
      align()
    }
    heading.onlostpointercapture = () => (heading.onpointermove = null)
  }
  const use = (colors: string[], name: string) => {
    const list = [...new Set(colors)]
    if (!list.length) return app.notify(tr('Нет видимых цветов', 'No visible colours'))
    store.add(makePalette(name, list))
    if (st.matchColor) lock(list)
    show(1)
  }
  function lock(colors: string[]) {
    st.lockedColors = colors
    st.matchColor = colors.length ? snap(colors) : undefined
    st.setColor(st.color)
  }
  function wheel() {
    const cv = h('canvas', { width: 218, height: 218 }),
      dot = h('i', {}),
      disc = h('div', { class: 'lc-disc' }, cv, dot)
    const ctx = cv.getContext('2d')!
    let light = -1,
      hue = 0,
      chroma = 0
    const put = () => pick(ink(light, chroma, hue))
    const L = range('L %', 100, 50, (n) => {
      light = n / 100
      repaint()
      put()
    })
    const C = range('C × 1000', 330, 0, (n) => {
      chroma = n / 1000
      put()
    })
    const H = range('H °', 360, 0, (n) => {
      hue = n
      put()
    })
    const srgb = converter('rgb')
    let frame = 0
    dispose = () => cancelAnimationFrame(frame)
    function repaint() {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(drawDisc)
    }
    function drawDisc() {
      const image = ctx.createImageData(218, 218)
      const rays = Array.from({ length: 360 }, (_, i) => {
        const c = limit(light, i)
        return Array.from({ length: 110 }, (_, j) => srgb({ mode: 'oklch', l: light, c: (c * j) / 109, h: i }))
      })
      for (let y = 0; y < 218; y++)
        for (let x = 0; x < 218; x++) {
          const dx = x - 108.5,
            dy = y - 108.5,
            r = Math.round(Math.hypot(dx, dy))
          if (r > 109) continue
          const rgb = rays[(Math.round((Math.atan2(dy, dx) * 180) / Math.PI) + 360) % 360][r]
          const k = 4 * (y * 218 + x)
          image.data[k] = rgb.r * 255
          image.data[k + 1] = rgb.g * 255
          image.data[k + 2] = rgb.b * 255
          image.data[k + 3] = 255
        }
      ctx.putImageData(image, 0, 0)
    }
    const move = (e: PointerEvent) => {
      const b = cv.getBoundingClientRect(),
        dx = (e.clientX - b.left) / b.width - 0.5,
        dy = (e.clientY - b.top) / b.height - 0.5
      hue = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360
      if (light <= 0 || light === 1) {
        light = 0.65
        repaint()
      }
      chroma = Math.min(1, 2 * Math.hypot(dx, dy)) * limit(light, hue)
      put()
    }
    cv.onpointerdown = (e) => {
      cv.setPointerCapture(e.pointerId)
      move(e)
    }
    cv.onpointermove = (e) => {
      if (cv.hasPointerCapture(e.pointerId)) move(e)
    }
    const preview = h('div', {})
    const names = tr(
      'Дополнительные|Триада|Квадрат|Соседние|Раздельные|Один тон',
      'Complementary|Triad|Square|Analogous|Split|Monochrome'
    ).split('|')
    const combo = select(names, scheme, (i) => {
      scheme = i
      update()
    })
    update = () => {
      const c = lch(current())!
      const next = Math.round(c.l * 100) / 100
      if (light !== next) {
        light = next
        repaint()
      }
      chroma = c.c
      hue = c.h ?? hue
      L.set(light * 100)
      C.set(chroma * 1000)
      H.set(hue)
      const radius = Math.min(1, chroma / Math.max(0.0001, limit(light, hue))) * 50
      dot.style.left = 50 + radius * Math.cos((hue * Math.PI) / 180) + '%'
      dot.style.top = 50 + radius * Math.sin((hue * Math.PI) / 180) + '%'
      dot.style.background = current()
      preview.replaceChildren(chips(harmony(current(), scheme), pick))
    }
    body.append(
      disc,
      L.el,
      C.el,
      H.el,
      row(
        combo,
        btn(tr('В палитры', 'Save palette'), () => use(harmony(current(), scheme), names[scheme]), 'primary')
      ),
      preview
    )
  }
  function palettes() {
    const list = store.palettes,
      colors = store.current.colors.filter((c): c is string => !!c)
    const choose = select(list.map(paletteName), list.indexOf(store.current), (i) => {
      store.select(list[i].id)
      if (st.matchColor) lock(store.current.colors.filter((c): c is string => !!c))
      show(1)
    })
    const restricted = h('input', { type: 'checkbox', checked: !!st.matchColor, disabled: !colors.length })
    restricted.onchange = () => lock(restricted.checked ? colors : [])
    const count = select(['4', '6', '8', '12', '16', '24'], 2, () => {})
    async function extract() {
      try {
        const file = await window.brushwork!.openFile({
          filters: [
            { name: tr('Изображение', 'Image'), extensions: ['png', 'jpeg', 'jpg', 'webp', 'bmp', 'avif'] }
          ]
        })
        if (!file || !panel.isConnected) return
        const im = await createImageBitmap(new Blob([new Uint8Array(file.data)]))
        const scale = Math.min(1, 512 / Math.max(im.width, im.height))
        const canvas = h('canvas', {
          width: Math.max(1, Math.round(im.width * scale)),
          height: Math.max(1, Math.round(im.height * scale))
        })
        const ctx = canvas.getContext('2d')!
        ctx.drawImage(im, 0, 0, canvas.width, canvas.height)
        im.close()
        const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        if (panel.isConnected) use(extractPalette(px, +count.value), file.path.split(/[\\/]/).pop()!)
      } catch {
        app.notify(tr('Не удалось прочитать изображение', 'Cannot decode image'))
      }
    }
    const gradient = btn(tr('Карта градиента', 'Gradient map'), () => {
      close()
      adjustmentPanels.get(app)?.open('gradientMap', colors)
    })
    gradient.disabled = colors.length < 2
    const add = btn(tr('Добавить цвет', 'Add colour'), () => {
      if (!colors.includes(current())) store.addColor(store.currentId, current())
      show(1)
    })
    add.disabled = colors.includes(current())
    update = () => { add.disabled = colors.includes(current()) }
    const name = h('input', {
      type: 'text',
      maxLength: 65,
      placeholder: tr('Название палитры', 'Palette name'),
      style: 'flex:2'
    })
    const create = btn(tr('Создать', 'Create'), () => use([current()], name.value.trim() || current()))
    body.append(
      row(name, create),
      choose,
      chips(colors, pick),
      h(
        'label',
        { class: 'lc-row' },
        restricted,
        tr('Рисовать только этими цветами', 'Restrict brush to palette')
      ),
      row(btn(tr('Из изображения', 'From image'), extract, 'primary'), count),
      row(add, gradient)
    )
  }
  function mixer() {
    const result = btn('', () => pick(result.textContent!), 'lc-result')
    const trail = h('div', {})
    function paint() {
      const paints = pigments.map((hex) => new Color(hex))
      const color = (weights: number[]) =>
        mix(...paints.map((c, i): [Color, number] => [c, weights[i]]).filter((pair) => pair[1] > 0)).toString({
          format: 'hex'
        })
      result.disabled = !parts.some(Boolean)
      result.textContent = result.disabled ? tr('Добавьте краску', 'Add paint') : color(parts)
      result.style.borderLeftColor = result.disabled ? 'transparent' : result.textContent
      trail.replaceChildren(
        chips(
          Array.from({ length: 9 }, (_, i) => color([8 - i, i, 0])),
          pick
        )
      )
    }
    pigments.forEach((hex, i) => {
      const p = h('input', { type: 'color', value: hex })
      p.oninput = () => {
        pigments[i] = p.value
        paint()
      }
      const ratio = range(String(i + 1), 100, parts[i], (n) => {
        parts[i] = n
        paint()
      })
      body.append(
        row(
          p,
          btn(tr('Взять текущий', 'Use current'), () => {
            p.value = pigments[i] = current()
            paint()
          })
        ),
        ratio.el
      )
    })
    body.append(
      h('small', {}, tr('Пропорции красок 1 и 2', 'Blends of paints 1 and 2')),
      trail,
      result,
      h('small', {}, tr('Нажмите на смесь, чтобы рисовать ей.', 'Click the mixture to paint with it.'))
    )
    paint()
  }
  function print() {
    let tx: import('./print').Transform | undefined
    let ticket = 0
    const status = h('small', {}),
      output = btn('CMYK TIFF', save, 'primary')
    const fields = ['C', 'M', 'Y', 'K'].map((label, i) =>
      range(label + ' %', 100, 0, (n) => {
        if (!tx) return
        values[i] = Math.round(n * 2.55)
        const rgb = tx.toRgb(values)
        changing = true
        try {
          pick(rgbToHex([rgb[0] / 255, rgb[1] / 255, rgb[2] / 255]))
        } finally {
          changing = false
        }
        if (st.matchColor) update()
      })
    )
    let changing = false,
      values = new Uint8Array(4)
    update = () => {
      if (!tx || changing) return
      values.set(tx.toInk(Uint8Array.from(st.rgb, (v) => Math.round(v * 255))))
      fields.forEach((f, i) => f.set(values[i] / 2.55))
    }
    dispose = () => {
      ticket++
      tx?.dispose()
      tx = undefined
    }
    const enableFields = () => {
      for (const field of fields) for (const input of field.el.querySelectorAll('input')) input.disabled = !tx
    }
    enableFields()
    const error = tr(
      'Выберите действующий профиль CMYK (.icc или .icm)',
      'Select a valid CMYK profile (.icc or .icm)'
    )
    async function load(bytes?: Uint8Array, name?: string) {
      const request = ++ticket
      status.textContent = '…'
      output.disabled = true
      try {
        const data = bytes ?? profile ?? (await window.brushwork!.swop())
        if (!data) throw Error()
        const lib = await import('./print')
        const next = await lib.transform(app, data)
        if (ticket !== request) {
          next.dispose()
          return
        }
        tx?.dispose()
        tx = next
        enableFields()
        profile = data
        profileName = name ?? profileName
        status.textContent = profileName
        update()
      } catch {
        if (ticket === request) status.textContent = error + (tx ? ' · ' + profileName : '')
      } finally {
        if (ticket === request) output.disabled = !tx
      }
    }
    async function save() {
      if (!tx || !profile) return
      output.disabled = true
      try {
        const { printFile } = await import('./print')
        if (tx && (await printFile(app, profile, tx))) app.notify(tr('TIFF сохранён', 'TIFF saved'))
      } catch {
        app.notify(tr('Не удалось сохранить TIFF', 'Cannot save TIFF'))
      } finally {
        output.disabled = !tx
      }
    }
    body.append(
      h('small', {}, tr('Холст · ', 'Canvas · ') + docMeta(app.doc).profile),
      btn(tr('Профиль холста', 'Canvas profile'), () => {
        close()
        openProfileDialog(app)
      }),
      ...fields.map((f) => f.el),
      status,
      row(
        btn('ICC / ICM', async () => {
          const file = await window.brushwork!.openFile({
            filters: [{ name: 'CMYK', extensions: ['icc', 'icm'] }]
          })
          if (file && status.isConnected) void load(file.data, file.path.split(/[\\/]/).pop())
        }),
        btn('SWOP', async () => {
          const data = await window.brushwork!.swop()
          if (!status.isConnected) return
          if (data) void load(data, 'Windows SWOP')
          else status.textContent = error
        })
      ),
      output,
      h(
        'small',
        {},
        tr(
          'Для печати слои сводятся. Прозрачные области станут белыми.',
          'Print export flattens layers and fills transparency with white.'
        )
      )
    )
    void load()
  }
  function show(i: number) {
    dispose()
    dispose = () => {}
    update = () => {}
    page = i
    tabs.replaceChildren(
      ...['OKLCH', tr('Палитры', 'Palettes'), tr('Краски', 'Mix'), 'CMYK'].map((name, j) =>
        btn(name, () => show(j), j === page ? 'active' : '')
      )
    )
    body.replaceChildren()
    ;[wheel, palettes, mixer, print][page]()
    onColor()
    align()
  }
  show(page)
}
