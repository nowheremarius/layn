import { I18nText, onLangChange, resolveText } from '../i18n'
import { h } from './dom'

type Build = (body: HTMLElement, close: () => void) => (() => void) | void

export interface PopoverOptions {
  align?: 'left' | 'right'
  width?: number
  /** i18n key, `tk()` ref, resolver or literal */
  title?: I18nText
}

/**
 * Single-open popover host. Anchor a popover to any button:
 *   popovers.toggle('layers', buttonEl, (body) => { ...fill body...; return () => cleanup }, {align:'right'})
 * The build function may return a dispose callback that runs when the popover closes.
 */
export class PopoverHost {
  private el: HTMLElement
  private bodyEl: HTMLElement
  private titleEl: HTMLElement
  private openId: string | null = null
  private anchor: HTMLElement | null = null
  private dispose: (() => void) | void = undefined
  private last: { id: string; anchor: HTMLElement; build: Build; opts: PopoverOptions } | null = null

  constructor(root: HTMLElement) {
    this.titleEl = h('div', { class: 'pop-title' })
    this.bodyEl = h('div', { class: 'pop-body' })
    this.el = h('div', { class: 'popover', style: 'display:none' }, this.titleEl, this.bodyEl)
    root.append(this.el)
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.openId) return
        const t = e.target as Node
        if (this.el.contains(t) || this.anchor?.contains(t)) return
        this.close()
      },
      true
    )
    window.addEventListener('resize', () => this.close())
    window.addEventListener('keydown', (e) => e.key === 'Escape' && this.close())
    // language switched while open: rebuild so the content is rendered in the new language
    onLangChange(() => {
      const l = this.last
      if (this.openId && l) this.open(l.id, l.anchor, l.build, l.opts)
    })
  }

  get current(): string | null {
    return this.openId
  }

  toggle(id: string, anchor: HTMLElement, build: (body: HTMLElement, close: () => void) => (() => void) | void, opts: PopoverOptions = {}): void {
    if (this.openId === id) return this.close()
    this.open(id, anchor, build, opts)
  }

  open(id: string, anchor: HTMLElement, build: (body: HTMLElement, close: () => void) => (() => void) | void, opts: PopoverOptions = {}): void {
    this.close()
    this.openId = id
    this.el.dataset.panel=id
    this.anchor = anchor
    this.last = { id, anchor, build, opts }
    this.bodyEl.replaceChildren()
    const title = resolveText(opts.title)
    this.titleEl.textContent = title
    this.titleEl.style.display = title ? 'block' : 'none'
    this.el.style.display = 'block'
    this.el.style.width = (opts.width ?? 280) + 'px'
    this.dispose = build(this.bodyEl, () => this.close())
    const r = anchor.getBoundingClientRect()
    const w = this.el.offsetWidth
    const rail = anchor.closest('.layn-rail,.layn-dock')
    const bounds = rail?.getBoundingClientRect()
    const left = bounds
      ? (bounds.left < innerWidth/2 ? bounds.right + 8 : bounds.left - w - 8)
      : (opts.align === 'right' ? r.right - w : r.left)
    const above = anchor.closest('.layn-foot') && r.top > innerHeight / 2
    const top = bounds ? Math.min(118, innerHeight * 0.16) : Math.min(r.bottom + 8, innerHeight * 0.58)
    this.el.style.left = Math.max(8, Math.min(innerWidth - w - 8, left)) + 'px'
    this.el.style.top = above ? 'auto' : top + 'px'
    this.el.style.bottom = above ? innerHeight - r.top + 8 + 'px' : 'auto'
    const available = above ? Math.min(420, r.top - 20) : innerHeight - top - 12
    this.el.style.maxHeight = Math.max(90, available) + 'px'
    this.el.scrollTop = 0
    anchor.classList.add('active')
  }

  close(): void {
    if (!this.openId) return
    this.openId = null
    delete this.el.dataset.panel
    this.el.style.display = 'none'
    this.anchor?.classList.remove('active')
    this.anchor = null
    const d = this.dispose
    this.dispose = undefined
    d?.()
    this.bodyEl.replaceChildren()
  }
}
