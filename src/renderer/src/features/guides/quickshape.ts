import { isBlendingMode } from '../../core/brush'
import { resolveStroke } from '../../input/strokeProfiles'
import type { App } from '../../app/app'
import type { Sample } from '../../core/types'
import { strokeHooks } from '../../tools/strokeHooks'
import type { StrokeAdapter, StrokeApi } from '../../tools/strokeHooks'
import { t, tk } from '../../i18n'
import { h } from '../../ui/dom'
import type { GuideManager } from './guideManager'
import { assistCandidates, Pt } from './model'
import type { DragHandler, Overlay } from './overlay'
import { Handle, Shape, dragHandle, perfectShape, shapeHandles } from './shapes'
import { floatPanel, FloatPanel, segRow, sliderRow, toggleRow } from './widgets'

import { registerBwkExtension } from '../../io/bwk'
import { prefs } from '../../input/prefs'
import { galleryRef } from '../color/galleryRef'
import { decide, HoldTimer, settings, shapeSamples, smoothPath, type HoldSettings, type Decision } from './hold'

const projects = new WeakMap<App['doc'], HoldSettings>()
export function projectHold(doc: App['doc']): HoldSettings {
  if (!projects.has(doc)) projects.set(doc, settings(null))
  return projects.get(doc)!
}

interface ActiveShape {
  shape: Shape
  layerId: string
  samples: Sample[]
  repaint(path: Sample[]): boolean
  perfect: boolean
  seq: number
}

const RAD = Math.PI / 180

/** Snap a recognised line to the direction lines of the active guide (Snap to Drawing Guides). */
function snapLineToGuide(shape: Shape, mgr: GuideManager, layerId: string): Shape {
  const g = mgr.state
  if (shape.kind !== 'line' || !g.enabled || !mgr.assistOn(layerId)) return shape
  const cands = assistCandidates(g, shape.a)
  const ang = Math.atan2(shape.b.y - shape.a.y, shape.b.x - shape.a.x)
  let best: { d: number; dir: Pt } | null = null
  for (const c of cands) {
    for (const s of [1, -1]) {
      const a = Math.atan2(c.dir.y * s, c.dir.x * s)
      let d = Math.abs(a - ang)
      if (d > Math.PI) d = 2 * Math.PI - d
      if (!best || d < best.d) best = { d, dir: { x: c.dir.x * s, y: c.dir.y * s } }
    }
  }
  if (!best || best.d > 8 * RAD) return shape
  const l = Math.hypot(shape.b.x - shape.a.x, shape.b.y - shape.a.y)
  return { kind: 'line', a: shape.a, b: { x: shape.a.x + best.dir.x * l, y: shape.a.y + best.dir.y * l } }
}

/** One timer per live stroke. Only the released shape gets edit handles. */
export class QuickShape {
  active: ActiveShape | null = null
  private choices = h('div', { class: 'bw-qs-pill' })
  private current: { setPerfect(v: boolean): void; key(k: string): boolean; abort(): void; valid(): boolean } | null = null
  private shiftDown = false
  private touches = new Set<number>()
  private internal = false
  private pill: HTMLElement
  private pillLabel: HTMLElement
  private perfectBtn: HTMLElement

  constructor(
    readonly app: App,
    readonly overlay: Overlay,
    readonly mgr: GuideManager
  ) {
    registerBwkExtension({
      id: 'smartHold',
      save: doc => ({ extra: { ...projectHold(doc) } }),
      load: (doc, extra) => { projects.set(doc, settings(extra)) }
    })
    strokeHooks.register('quickshape', (ctx) => this.makeAdapter(ctx), 10)
    overlay.addPainter((c) => this.paint(c), 30)
    overlay.addInteractor({ pick: (x, y) => this.pick(x, y) }, 0)
    let unbind: (() => void) | undefined
    const hook = (): void => {
      unbind?.()
      this.active = null
      this.updatePill()
      const doc = app.doc
      const commit = doc.events.on('commit', () => {
        if (app.doc === doc && !this.internal && this.active) this.finish()
      })
      const layers = doc.events.on('layers', () => {
        if (doc !== app.doc) return
        if (this.current && !this.current.valid()) this.current.abort()
        if (this.active && app.doc.activeId !== this.active.layerId) this.finish()
      })
      unbind = () => { layers(); commit() }
    }
    hook()
    app.events.on('doc', hook)
    window.addEventListener('blur', () => {
      this.shiftDown = false
      this.touches.clear()
      this.current?.abort()
    }, true)
    window.addEventListener('pointercancel', () => this.current?.abort(), true)
    window.addEventListener('lostpointercapture', e => { if (!e.buttons) this.current?.abort() }, true)
    window.addEventListener('keydown', e => {
      if (!e.ctrlKey && !e.metaKey && !e.altKey && this.current?.key(e.key)) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    }, true)
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Shift') this.setConstrain(true, 'key')
    })
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') this.setConstrain(false, 'key')
    })
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') {
          this.touches.add(e.pointerId)
          if (this.touches.size >= 2 && this.current) this.current.setPerfect(true)
        }
      },
      true
    )
    const rel = (e: PointerEvent): void => void this.touches.delete(e.pointerId)
    window.addEventListener('pointerup', rel, true)
    window.addEventListener('pointercancel', rel, true)

    this.perfectBtn = h('button', { class: 'bwf-btn', text: tk('guides.quickshape.perfect'), onclick: () => this.togglePerfect() })
    this.pillLabel = h('span')
    this.pill = h('div', { class: 'bw-qs-pill' }, this.pillLabel, this.perfectBtn, h('button', { class: 'bwf-btn primary', text: tk('core.common.done'), onclick: () => this.finish() }))
    this.pill.style.cssText = 'position:absolute;top:12px;left:50%;transform:translateX(-50%);display:none;align-items:center;gap:8px;padding:6px 10px;background:var(--panel,#2a2a2d);border:1px solid var(--line,#3d3d42);border-radius:999px;box-shadow:0 6px 24px #0008;z-index:5;color:var(--text,#e8e8ea)'
    this.choices.style.cssText = this.pill.style.cssText
    this.choices.style.whiteSpace = 'nowrap'
    overlay.stage.append(this.pill, this.choices)
  }

  private setConstrain(on: boolean, _src: string): void {
    this.shiftDown = on
    if (this.current) this.current.setPerfect(on)
  }

  // ------------------------------------------------------------------ stroke adapter
  private makeAdapter(ctx: { first: Sample; layerId: string; mode: string; toolId: string }): StrokeAdapter | null {
    this.finish()
    const { app } = this
    const doc = app.doc, layer = doc.activeLayer, mask = layer.editingMask
    const config = { ...projectHold(doc) }
    const resolved=resolveStroke(prefs.v.stroke,app.state.preset,app.state.smoothing,ctx.first.pointerType)
    const render=app.state.preset.render
    if(isBlendingMode(render.mode)||render.luminance||render.blendMode!=='normal')return null
    const hold=resolved.hold
    if (resolved.profile==='Raw'||hold==='off'||!config.enabled || ctx.mode !== 'paint' || ctx.layerId !== layer.id) return null
    const valid = (): boolean => app.doc === doc && doc.activeLayer === layer && layer.editingMask === mask
    const pts: Sample[] = []
    let api: StrokeApi
    let preview: Decision | null = null
    let base: Sample[] = []
    let amount = 0
    let intensive: Sample[] | undefined
    let selected: Sample[] | null = null
    let shape: Shape | null = null
    let perfect = false
    let choice = ''
    const reset = (): void => {
      preview = selected = shape = null
      base = []
      this.choices.style.display = 'none'
      this.choices.replaceChildren()
    }
    const restore = (): void => {
      reset()
      if (app.doc === doc) api.replace(pts, false, false)
    }
    const abort = (): void => {
      timer.stop()
      if (preview) restore()
      this.current = null
    }
    const choose = (key: string): boolean => {
      if (!preview) return false
      if (key === 'Escape') { abort(); return true }
      const candidate = key === '3' ? preview.shape : key === '4' ? preview.close : null
      if(key==='2' && hold==='shape') return false
      if (!candidate && key !== '1' && key !== '2') return false
      choice = key
      try {
        shape = candidate ? snapLineToGuide(candidate, this.mgr, ctx.layerId) : null
        if (shape && perfect) shape = perfectShape(shape)
        // Process the same stabilized path on each choice. Never run it
        // through StreamLine a second time or soften exact shape geometry.
        selected = shape ? shapeSamples(shape, base)
          : key === '2' && amount > 0 ? (intensive ?? smoothPath(base, amount * 100)) : pts
        api.replace(selected, selected !== pts)
        for (const child of this.choices.children) child.classList.toggle('primary', child.id === 'qs-' + key)
      } catch (error) {
        console.warn('QuickShape preview', error)
        abort()
        app.notify(t('guides.quickshape.restored'))
      }
      return true
    }
    const timer = new HoldTimer(config, () => {
      if (!valid() || !app.engine.live) return
      const stabilized = api.stabilized(pts)
      base = stabilized.path
      amount = resolved.finalAmount??stabilized.amount
      intensive=stabilized.intensive
      preview = decide(base, config.minLength)
      if (!preview) return
      if (hold==='curve') preview={shape:null}
      if (hold==='shape' && !preview.shape && !preview.close) { preview=null; return }
      perfect = this.shiftDown || this.touches.size >= 2
      const add = (k: string, label: string): void => {
        this.choices.append(h('button', { id: 'qs-' + k, class: 'bwf-btn', text: k + ' · ' + label, onclick: () => choose(k) }))
      }
      add('1', t('guides.quickshape.original'))
      if(hold!=='shape') add('2', t('guides.quickshape.smooth') + ' ' + Math.round(amount * 100) + '%')
      if (preview.shape) add('3', this.label(preview.shape))
      if (preview.close) add('4', t('guides.quickshape.close'))
      this.choices.style.display = 'flex'
      choose(preview.shape ? '3' : hold==='shape' ? '1' : '2')
    })
    this.current = {
      key: choose, abort, valid,
      setPerfect: v => {
        if (perfect === v) return
        perfect = v
        if (shape) choose(choice)
      }
    }
    return {
      input: (s, a) => {
        api = a
        const moved = timer.move(s, app.view.zoom)
        if (preview) {
          if (!moved) return []
          restore()
        }
        pts.push(s)
        return [s]
      },
      end: () => {
        timer.stop()
        this.current = null
        if (preview) {
          const output = selected, finalShape = shape, samples = base
          reset()
          if (valid() && output) api.correct(output, repaint => {
            if (!finalShape || !valid()) return
            this.edited = false
            this.active = { shape: finalShape, perfect, layerId: ctx.layerId, samples, repaint, seq: doc.commitSeq }
            this.updatePill()
            this.overlay.redraw()
          })
        }
        return []
      },
      cancel: () => {
        timer.stop()
        reset()
        this.current = null
      }
    }
  }

  private label(s: Shape): string {
    switch (s.kind) {
      case 'ellipse':
        return Math.abs(s.rx - s.ry) < 0.5 ? t('guides.quickshape.circle') : t('guides.quickshape.ellipse')
      case 'rect':
        return Math.abs(s.w - s.h) < 0.5 ? t('guides.quickshape.square') : t('guides.quickshape.rectangle')
      case 'polygon':
        return s.pts.length === 3 ? t('guides.quickshape.triangle') : t('guides.quickshape.polygon', { n: s.pts.length })
      case 'line':
        return t('guides.quickshape.line')
      case 'arc':
        return t('guides.quickshape.arc')
      case 'polyline':
        return t('guides.quickshape.polyline')
    }
  }

  // ------------------------------------------------------------------ after release: edit handles
  private updatePill(): void {
    if (!this.pill) return
    const a = this.active
    this.pill.style.display = a ? 'flex' : 'none'
    if (a) {
      this.pillLabel.textContent = t('guides.quickshape.editShape', { shape: this.label(a.shape) })
      this.perfectBtn.classList.toggle('on', a.perfect)
    }
  }

  finish(): void {
    if (!this.active) return
    this.active = null
    this.updatePill()
    this.overlay.redraw()
  }

  private togglePerfect(): void {
    const a = this.active
    if (!a) return
    a.perfect = !a.perfect
    this.restamp(a.perfect ? perfectShape(a.shape) : a.shape)
    if (a.perfect) a.shape = perfectShape(a.shape)
    this.updatePill()
  }

  /** Undo the shape stroke and re-stamp it with a new shape through the normal paint pipeline. */
  private edited=false
  private restamp(shape: Shape): void {
    const a = this.active
    if (!a) return
    const app = this.app
    const doc = app.doc
    if (a.seq !== doc.commitSeq || doc.activeId !== a.layerId) return this.finish()
    this.internal = true
    try {
      if(this.edited)doc.undo()
      if (!a.repaint(shapeSamples(shape, a.samples))) {
        if(this.edited)doc.redo()
        return this.finish()
      }
      this.edited=true
      a.shape = shape
      a.seq = doc.commitSeq
    } finally {
      this.internal = false
    }
    this.overlay.redraw()
  }

  private handles(): Handle[] {
    const a = this.active
    if (!a) return []
    return shapeHandles(a.shape, 40 / Math.max(0.05, this.app.view.zoom))
  }

  private pick(sx: number, sy: number): DragHandler | null {
    const a = this.active
    if (!a) return null
    const ov = this.overlay
    for (const hd of this.handles()) {
      const p = ov.toScreen(hd.p)
      if (Math.hypot(p.x - sx, p.y - sy) > 16) continue
      let raf = 0
      let target: Pt | null = null
      const apply = (): void => {
        raf = 0
        if (!target || !this.active) return
        const cur = this.active
        const next = dragHandle(cur.shape, hd.id, target, cur.perfect || this.shiftDown)
        this.restamp(next)
        // keep dragging the same logical handle even though the shape changed
      }
      return {
        move: (x, y) => {
          target = ov.toDoc(x, y)
          if (!raf) raf = requestAnimationFrame(apply)
        },
        up: () => {
          if (raf) cancelAnimationFrame(raf)
          apply()
          this.updatePill()
        }
      }
    }
    return null
  }

  private paint(c: CanvasRenderingContext2D): void {
    const a = this.active
    if (!a) return
    const ov = this.overlay
    const hs = this.handles()
    // dashed guide line to the rotate handle
    const cen = hs.find((q) => q.id === 'c')
    const rot = hs.find((q) => q.id === 'rot')
    if (cen && rot) {
      const p = ov.toScreen(cen.p)
      const q = ov.toScreen(rot.p)
      c.beginPath()
      c.moveTo(p.x, p.y)
      c.lineTo(q.x, q.y)
      c.strokeStyle = 'rgba(255,255,255,.8)'
      c.setLineDash([4, 4])
      c.stroke()
      c.setLineDash([])
    }
    for (const hd of hs) {
      const p = ov.toScreen(hd.p)
      c.beginPath()
      if (hd.id === 'rot' || hd.id === 'c') c.arc(p.x, p.y, hd.id === 'c' ? 6 : 8, 0, Math.PI * 2)
      else c.rect(p.x - 6, p.y - 6, 12, 12)
      c.fillStyle = hd.id === 'rot' ? '#3b82f6' : '#fff'
      c.fill()
      c.lineWidth = 2
      c.strokeStyle = hd.id === 'rot' ? '#fff' : '#3b82f6'
      c.stroke()
    }
  }
}

export function buildQuickShapePanel(app: App): FloatPanel {
  const panel = floatPanel(tk('guides.quickshape.quickshapeAndStreamline'), 290, { right: 16, top: 60 })
  const b = panel.body
  const get = (): HoldSettings => projectHold(app.doc)
  const set = (change: Partial<HoldSettings>): void => {
    Object.assign(get(), change)
    galleryRef.store?.touchDoc(app.doc)
  }
  const rows = [
    toggleRow(tk('guides.quickshape.quickshapeHoldAtEnd'), () => get().enabled, enabled => set({ enabled })),
    sliderRow(tk('guides.quickshape.holdDelay'), 150, 1500, 10, () => get().holdMs, holdMs => set({ holdMs }), n => t('guides.quickshape.ms', { n })),
    sliderRow(tk('guides.quickshape.minimum'), 8, 500, 1, () => get().minLength, minLength => set({ minLength }), n => n + ' px'),
    sliderRow(tk('guides.quickshape.tolerance'), 1, 16, 1, () => get().tolerance, tolerance => set({ tolerance }), n => n + ' px')
  ]
  for (const row of rows) b.append(row.el)
  const refresh = (): void => rows.forEach(row => row.update())
  app.events.on('doc', refresh)
  b.append(h('div', { class: 'bwf-note', text: tk('guides.quickshape.keepHoldingAfterThe') }))
  b.append(h('div', { class: 'bwf-sec', text: tk('guides.quickshape.streamline') }))
  const st = app.state
  const useBrush = segRow<string>(
    [
      ['brush', tk('guides.quickshape.perBrush')],
      ['custom', tk('guides.quickshape.override')]
    ],
    () => (st.smoothingOverride === null ? 'brush' : 'custom'),
    (v) => {
      prefs.v.stroke.devices=false
      prefs.set('streamline', v === 'brush' ? null : (st.smoothingOverride ?? st.preset.streamline))
      sl.update()
    }
  )
  b.append(useBrush.el)
  const sl = sliderRow(
    tk('guides.quickshape.amount'),
    0,
    100,
    1,
    () => Math.round((st.smoothingOverride ?? st.preset.streamline) * 100),
    (v) => {
      prefs.v.stroke.devices=false
      prefs.set('streamline', v / 100)
      useBrush.update()
    },
    (v) => Math.round(v) + '%'
  )
  b.append(sl.el)
  prefs.events.on('change', key => {
    if (key === 'streamline' || key === '*') {
      useBrush.update()
      sl.update()
    }
  })
  const open = panel.open
  panel.open = (): void => {
    open()
    refresh()
    useBrush.update()
    sl.update()
  }
  return panel
}
