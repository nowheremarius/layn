import type { UIContext } from './registry'
import type { Document } from '../doc/document'
import { galleryRef } from '../features/color/galleryRef'
import { getLang, onLangChange } from '../i18n'
import { h } from './dom'

export function installDocuments({ app, popovers }: UIContext, row: HTMLElement) {
  const docs = app.documents
  const label = (ru: string, en: string) => (getLang() === 'ru' ? ru : en)
  const list = h('div', { class: 'doc-list', role: 'tablist' })
  const move = (delta: number) => change(docs[(docs.indexOf(app.doc) + delta + docs.length) % docs.length])
  async function change(doc: Document, close = false) {
    if (!docs.includes(doc) || !docs.includes(app.doc) || (!close && doc === app.doc)) return
    popovers.close()
    const current = app.doc
    if (galleryRef.store && !(await galleryRef.store.canLeave())) return
    if (current !== app.doc || !docs.includes(doc) || app.input.drawing || app.engine.active) return
    if (close) {
      const last = docs.length === 1
      app.closeDocument(doc)
      if (last) galleryRef.show?.()
    } else app.setDocument(doc)
  }

  function reveal() {
    const active = list.querySelector<HTMLElement>('[aria-selected=true]')
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    row.classList.toggle('scrollable', list.scrollWidth > list.clientWidth + 1)
  }
  function render() {
    const multi = docs.length > 1 && docs.includes(app.doc)
    document.documentElement.classList.toggle('multi-doc', multi)
    list.replaceChildren()
    if (!multi) {
      row.replaceChildren()
      return
    }
    const previous = label('Предыдущий документ', 'Previous document')
    const next = label('Следующий документ', 'Next document')
    row.replaceChildren(
      h('button', { title: previous, onclick: () => move(-1) }, '‹'),
      list,
      h('button', { title: next, onclick: () => move(1) }, '›')
    )
    const counts = new Map<string, number>()
    docs.forEach((doc) => {
      const name = doc.name || label('Без названия', 'Untitled')
      const index = (counts.get(name) ?? 0) + 1
      counts.set(name, index)
      const caption = index > 1 ? index + ' · ' + name : name
      const title = caption + ' · ' + (doc.isInfinite ? '∞' : doc.width + ' × ' + doc.height)
      const tab = h(
        'button',
        { role: 'tab', title, 'aria-selected': String(app.doc === doc), onclick: () => change(doc) },
        caption
      )
      const close = label('Закрыть', 'Close') + ' ' + caption
      const item = h(
        'div',
        { class: 'doc-item' },
        tab,
        h('button', { title: close, 'aria-label': close, onclick: () => change(doc, true) }, '×')
      )
      item.onauxclick = (e) => {
        if (e.button === 1) void change(doc, true)
      }
      list.append(item)
    })
    reveal()
  }
  list.onwheel = (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault()
      list.scrollLeft += e.deltaY
    }
  }
  new ResizeObserver(reveal).observe(list)
  app.events.on('doc', render)
  app.events.on('tabs', render)
  onLangChange(render)
  window.addEventListener(
    'keydown',
    (e) => {
      if (
        !e.ctrlKey ||
        e.altKey ||
        !docs.includes(app.doc) ||
        document.querySelector('.bw-gallery.open,.modal-back,.tle,.prefs,.bs-studio,.an-modal-bg,.bw-modal-bg')
      )
        return
      const close = e.code === 'KeyW' && !e.shiftKey
      if (!close && e.key !== 'Tab') return
      e.preventDefault()
      e.stopImmediatePropagation()
      if (close) {
        if (!e.repeat) void change(app.doc, true)
      } else if (docs.length > 1) void move(e.shiftKey ? -1 : 1)
    },
    true
  )
  render()
}
