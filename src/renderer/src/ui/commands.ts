import { getLang } from '../i18n'
import { h, icon } from './dom'
import { menuEvents, menuItemParts, type MenuId, type MenuItem, type UIContext } from './registry'
import './commands.css'

type Section = [string, string, string, RegExp]
const sections: Partial<Record<MenuId, Section[]>> = {
  actions: [
    ['Добавить', 'Insert', 'plus', /^(add-|insert-|vector-add|text-)/],
    ['Правка', 'Edit', 'copy', /^(cp-|layer-)/],
    ['Холст', 'Canvas', 'frame', /^(canvas-(?!anim|page)|frame-)/],
    ['Вид', 'View', 'eye', /^(fit|reset-|inf-|project-|reference-)/],
    ['Рисование', 'Drawing', 'brush', /^(guide-|brush-|quickshape)/],
    ['Цвет', 'Colour', 'pipette', /^(color-|layn-color)/],
    ['Анимация', 'Animation', 'layers', /^(video-|canvas-anim|canvas-page)/],
    ['Экспорт', 'Export', 'share', /^(export-|share-(image|psd|copy)|vector-)/],
    ['Слои и страницы', 'Layers & pages', 'grid', /^share-/],
    ['Настройки', 'Settings', 'list', /^prefs/],
    ['Помощь', 'Help', 'info', /^(help|tutorial|about|cheatsheet|whatsnew)/]
  ],
  selection: [
    ['Инструменты', 'Tools', 'crosshair', /^sel-(smart$|rect|ellipse|free|wand)/],
    ['Область', 'Area', 'frame', /^sel-(all|layer|none|invert|feather|saveload)/],
    ['Правка', 'Edit', 'copy', /^(color-|sel-(add|remove|copy|cut|clear))/],
    ['Объект', 'Object', 'layers', /^sel-smart-/]
  ],
  adjustments: [
    ['Цвет и тон', 'Colour & tone', 'pipette', /^adj-(hsb|colorBalance|curves|gradientMap|recolor)/],
    ['Быстрая коррекция', 'Quick edits', 'list', /^filter:/],
    ['Размытие и резкость', 'Blur & sharpen', 'eye', /^adj-(gaussian|motion|perspective|sharpen)/],
    ['Эффекты и ретушь', 'Effects & retouch', 'brush', /^adj-/]
  ],
  transform: [
    ['Форма', 'Shape', 'frame', /^tf-(free|uniform|distort|warp|bend|mesh)/],
    ['Применение', 'Apply', 'check', /^tf-(reset|done|cancel)/],
    ['Положение', 'Position', 'crosshair', /^tf-(flip|rot|fit|magnetics)/],
    ['Интерполяция', 'Interpolation', 'grid', /^tf-interp-/]
  ]
}

const compact: Record<string, [string, string]> = {
  'gallery-import': ['Импорт в галерею', 'Import to gallery'],
  'import-file': ['Открыть изображение или PSD', 'Open image or PSD'],
  'brush-import': ['Импортировать кисти', 'Import brushes'],
  'brush-studio': ['Студия кистей', 'Brush Studio'],
  'share-image': ['Экспорт изображения', 'Export image'],
  'share-layers-anim': ['Слои как анимация', 'Layers as animation'],
  'add-camera': ['Сделать снимок', 'Take a photo'],
  'color-fill-last': ['Повторить заливку', 'Repeat fill'],
  'sel-add': ['Добавить к выделению', 'Add to selection'],
  'sel-remove': ['Вычесть из выделения', 'Subtract from selection'],
  'adj-hsb': ['Тон, насыщенность, яркость', 'Hue, saturation, brightness'],
  'tf-bend': ['Изгиб по кривой', 'Bend along curve']
}

export function commandMenu(
  body: HTMLElement,
  close: () => void,
  ctx: UIContext,
  id: MenuId,
  items: MenuItem[],
  shortcut: (it: MenuItem) => string
) {
  const lang = getLang() === 'ru' ? 0 : 1
  const configs = sections[id] ?? []
  const groups = configs.map(([ru, en, glyph]) => ({
    name: lang ? en : ru,
    glyph,
    rows: [] as HTMLButtonElement[]
  }))
  const extra = { name: lang ? 'Other' : 'Другие', glyph: 'more', rows: [] as HTMLButtonElement[] }
  const all = items.map((it) => {
    const i = configs.findIndex((spec) => spec[3].test(it.id))
    const group = groups[i] ?? extra
    const full = menuItemParts(it).text
    const name = compact[it.id]?.[lang] ?? full.replace(/\s*\((?:нажмите|click to)[^)]*\)/i, '')
    const key = shortcut(it)
    const row = h(
      'button',
      {
        class: 'menu-item',
        title: full === name ? undefined : full,
        'data-command': it.id,
        disabled: !!it.disabled || !it.run,
        onclick: () => {
          close()
          menuEvents.emit('run', { menu: id, id: it.id })
          void it.run?.(ctx)
        }
      },
      h('span', {}, name),
      key ? h('span', { class: 'kbd' }, key) : null
    )
    group.rows.push(row)
    return { row, terms: (name + ' ' + full + ' ' + key + ' ' + group.name).toLowerCase() }
  })
  const root = h('div', { class: 'cmd-root' })
  body.append(root)
  if (!configs.length) {
    root.append(...extra.rows)
    return
  }
  if (extra.rows.length) groups.push(extra)
  const active = groups.filter((g) => g.rows.length)
  const content = h('div', { class: 'cmd-content' })
  const results = h('div', { class: 'cmd-results', hidden: true })
  const placeholder = lang ? 'Find a command' : 'Найти команду'
  const search = h('input', { class: 'layn-search', type: 'search', placeholder, ariaLabel: placeholder })
  const glass = icon('search', 16)
  root.append(h('div', { class: 'cmd-search' }, glass, search), content, results)
  const home = new Map<HTMLButtonElement, HTMLElement>()
  function section(g: typeof extra) {
    const box = h('section', {}, ...g.rows)
    for (const row of g.rows) home.set(row, box)
    return box
  }
  if (id === 'actions') {
    const nav = h('nav', {}),
      list = h('div', { class: 'cmd-list' })
    content.append(nav, list)
    active.forEach((g, i) => {
      const box = section(g)
      const tab = h('button', {}, icon(g.glyph, 16), g.name)
      tab.onclick = () => {
        for (const b of nav.children) b.setAttribute('aria-pressed', String(b === tab))
        for (const item of list.children) (item as HTMLElement).hidden = item !== box
        list.scrollTop = 0
      }
      nav.append(tab)
      list.append(box)
      box.hidden = i !== 0
      tab.setAttribute('aria-pressed', String(!i))
    })
  } else {
    const columns = [h('div', {}), h('div', {})]
    content.append(...columns)
    active.forEach((g, i) => {
      const box = section(g)
      box.prepend(h('strong', {}, icon(g.glyph, 15), g.name))
      columns[Number(i >= 2)].append(box)
    })
  }
  search.oninput = () => {
    const q = search.value.trim().toLowerCase()
    content.hidden = !!q
    results.hidden = !q
    results.replaceChildren()
    if (!q) {
      for (const { row } of all) home.get(row)!.append(row)
      return
    }
    for (const { row, terms } of all) if (terms.includes(q)) results.append(row)
    if (!results.childElementCount)
      results.append(h('div', { class: 'empty' }, lang ? 'No matches' : 'Ничего не найдено'))
    results.scrollTop = 0
  }
  root.onkeydown = (e) => {
    if (!['ArrowDown', 'ArrowUp', 'Enter', 'Escape'].includes(e.key)) return
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')).filter(
      (b) => b.offsetHeight
    )
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
      return
    }
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'Enter' && e.target === search) buttons.find((b) => b.classList.contains('menu-item'))?.click()
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      buttons[i + (e.key === 'ArrowDown' ? 1 : -1)]?.focus()
      if (i === 0 && e.key === 'ArrowUp') search.focus()
    }
  }
}
