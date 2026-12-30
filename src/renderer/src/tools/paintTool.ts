import type { DabEx } from '../core/dynamics'
import { strokeTrace } from '../input/strokeTrace'
import { StrokeSession } from '../../../stroke-engine'
import { prefs } from '../input/prefs'
import { resolveStroke } from '../input/strokeProfiles'
import { inverseCommand } from '../core/undo'
import type { PipelineOptions } from '../core/pipeline'
import { t } from '../i18n'
import { isBlendingMode, BrushPreset, clampBrushOpacity, clampBrushSize } from '../core/brush'
import { StrokePipeline, DabSink, stabilizedPath } from '../core/pipeline'
import { makePressureCurve } from '../core/pressure'
import type { Sample } from '../core/types'
import type { PaintMode } from '../gl/brushEngine'
import type { Layer } from '../doc/layer'
import { brushUsed } from '../brush/presets'
import type { Tool, ToolHost } from './tool'
import { StrokeAdapter, StrokeApi, StrokeChannel, strokeHooks } from './strokeHooks'

/** One parallel copy of the stroke (symmetry makes several); each has its own stabiliser/path/smudge pickup/dual brush. */
interface Chan {
  def: StrokeChannel | null
  pipe: StrokePipeline
}

/**
 * Brush, Eraser and Smudge all share this pipeline (core/pipeline.ts): stabilisation -> path -> spacing ->
 * dynamics -> GPU stamps. `strokeHooks` adapters (Drawing Assist, symmetry, QuickShape) may filter input samples
 * and fan the stroke out into several channels; with no adapter there is exactly one identity channel.
 */
export class PaintTool implements Tool {
  private preset: BrushPreset | null = null
  private chans: Chan[] = []
  private adapter: StrokeAdapter | null = null
  private layer: Layer | null = null
  private beginParams: Parameters<ToolHost['engine']['begin']>[1] | null = null
  private size = 24
  private active = false
  private host!: ToolHost
  tip: { x: number; y: number } | null = null

  private options!: PipelineOptions
  private defs!: (StrokeChannel | null)[]
  private correction?: { samples: Sample[]; done: Parameters<StrokeApi['correct']>[1] }
  private stamps = 0
  private session?: StrokeSession
  private api: StrokeApi = {
    layerId: '',
    mode: 'paint',
    replace: (samples, raw = true, preview = true) => this.replaceStroke(samples, raw, preview),
    stabilized: (samples) =>
      this.session
        ? {
            path: this.session.path(),
            amount: this.session.options.amount,
            intensive: this.session.path(true)
          }
        : {
            path: stabilizedPath(samples, { ...this.options, raw: this.adapter?.bypassSmoothing }),
            amount: this.options.smoothing.amount
          },
    correct: (samples, done) => {
      this.correction = { samples, done }
    }
  }

  constructor(
    readonly id: string,
    private mode: PaintMode
  ) {}

  begin(s: Sample, host: ToolHost): boolean {
    const { doc, engine, state } = host
    this.host = host
    let layer: Layer
    try {
      layer = doc.writableActive() // a language layer: the cell of the view language is created on the first stroke
    } catch (e) {
      host.notify((e as Error).message || t('core.tool.selectInGroup'))
      return false
    }
    strokeHooks.beforeBegin(layer.id)
    layer = doc.activeLayer
    if (!layer.visible) {
      host.notify(t('core.tool.layerHidden'))
      return false
    }
    if (layer.isGroup) {
      host.notify(t('core.tool.selectInGroup'))
      return false
    }
    if (layer.locked) {
      host.notify(t('core.toast.layerLocked'))
      return false
    }
    const preset = state.preset
    this.preset = preset
    this.layer = layer
    this.size = clampBrushSize(preset, state.settings.size)
    this.adapter = strokeHooks.create({ first: s, layerId: layer.id, mode: this.mode, toolId: this.id })
    ;(this.api as { layerId: string; mode: PaintMode }).layerId = layer.id
    ;(this.api as { layerId: string; mode: PaintMode }).mode = this.mode
    this.tip = null
    this.correction = undefined
    this.prepareChannels()
    const zoom = (host as unknown as { view?: { zoom: number } }).view?.zoom
    const direct =
      this.mode === 'paint' &&
      (isBlendingMode(preset.render.mode) || preset.render.blendMode !== 'normal' || preset.render.luminance)
    this.session =
      !direct && this.mode !== 'smudge' && !this.adapter?.bypassSmoothing
        ? new StrokeSession(resolveStroke(prefs.v.stroke, preset, this.options.smoothing, s.pointerType, zoom))
        : undefined
    this.stamps = 0
    this.makeChans(!!this.session)
    this.beginParams = {
      mode: this.mode,
      preset,
      color: state.rgb,
      opacity: clampBrushOpacity(preset, state.settings.opacity) * preset.opacity
    }
    engine.begin(layer, this.beginParams)
    brushUsed.emit('used', preset.id)
    this.active = true
    this.feed(s, host)
    return true
  }

  move(samples: Sample[], host: ToolHost): void {
    if (!this.active) return
    this.batch(() => {
      for (const s of samples) this.feed(s, host)
    })
  }

  end(host: ToolHost): void {
    if (!this.active) return
    const extra = this.adapter?.end?.(this.api) ?? []
    for (const s of extra) this.accept(s)
    const session = this.session
    const start = strokeTrace.enabled ? performance.now() : 0
    if (session && !this.correction && session.live.length > 1 && session.options.profile !== 'Raw') {
      try {
        const final = session.finish()
        if (final.some((p, i) => p.x !== session.live[i].x || p.y !== session.live[i].y))
          this.replaceStroke(final, true, false)
      } catch (e) {
        console.warn('Stroke correction failed', e)
        this.replaceStroke(session.live, true, false)
        host.notify(t('guides.quickshape.restored'))
      }
    }
    this.session = undefined
    this.active = false
    this.tip = null
    if (!this.correction) this.finishPipes()
    const pushes = this.correction ? host.doc.history.pushes : null
    const res = host.engine.end()
    if (session && strokeTrace.enabled && res)
      strokeTrace.capture(
        session,
        this.correction?.samples ?? session.finish(),
        this.options.seed,
        this.preset!.id,
        performance.now() - start,
        this.stamps
      )
    const original = pushes !== null && host.doc.history.pushes === pushes + 1 ? host.doc.history.top : null
    if (res) {
      const type = res.mode === 'erase' ? 'erase' : res.mode === 'smudge' ? 'smudge' : 'stroke'
      host.doc.emitCommit(
        type,
        res.layerId,
        res.rect,
        type === 'erase' ? 'Erase' : type === 'smudge' ? 'Smudge' : 'Brush stroke'
      )
    }
    const correction = this.correction
    this.adapter = null
    this.correction = undefined
    if (res && original && correction) {
      const { doc, engine } = host
      const layer = this.layer!,
        params = this.beginParams!,
        mask = layer.editingMask
      const repaint = (samples: Sample[]): boolean => {
        if (
          this.active ||
          this.beginParams !== params ||
          host.doc !== doc ||
          doc.history.top !== original ||
          doc.activeLayer !== layer ||
          layer.editingMask !== mask
        )
          return false
        try {
          doc.transaction('QuickShape', 'stroke', layer.id, () => {
            original.undo()
            doc.pushCommand(inverseCommand(original))
            engine.begin(layer, params)
            this.makeChans(true)
            for (const s of samples) this.feedThrough(s)
            this.finishPipes()
            if (!engine.end()) throw Error('Empty correction')
          })
          return true
        } catch (error) {
          engine.cancel()
          console.warn('QuickShape rollback', error)
          host.notify(t('guides.quickshape.restored'))
          return false
        } finally {
          this.tip = null
          host.requestRender()
        }
      }
      correction.done(repaint)
    }
    host.requestRender()
  }

  private finishPipes(): void {
    for (const c of this.chans) c.pipe.finish()
    if (this.chans.some((c) => c.pipe.needsRestamp)) {
      this.host.engine.restart?.()
      for (const c of this.chans) c.pipe.restamp()
    }
  }

  cancel(host: ToolHost): void {
    if (!this.active) return
    this.active = false
    this.tip = null
    this.session?.cancel()
    this.session = undefined
    this.adapter?.cancel?.()
    this.adapter = null
    host.engine.cancel()
    host.requestRender()
  }

  private prepareChannels(): void {
    const preset = this.preset!
    const st = this.host.state
    const view = (this.host as unknown as { view?: { rot: number } }).view
    this.defs = this.adapter?.channels?.length ? this.adapter.channels : [null]
    this.options = {
      preset,
      size: this.size,
      mode: this.mode,
      color: st.rgb,
      secondary: st.secondaryRgb ?? [1, 1, 1],
      curve: makePressureCurve(st.pressureCurve),
      smoothing: {
        amount: st.smoothingOverride ?? preset.streamline,
        mode: st.smoothing.mode,
        lazyRadius: st.smoothing.lazyRadius
      },
      seed: (performance.now() * 1000) | 0,
      orientOffset: view?.rot ?? 0
    }
  }

  // A single GPU submission per output buffer and packet. Direct mixing reads
  // the underlying pixels between dabs, so it always retains the original order.
  private pending: DabEx[][] | null = null
  private batch(draw: () => void): void {
    if (!this.session || this.pending || (this.id !== 'brush' && this.id !== 'eraser')) return draw()
    this.pending = [[], []]
    try {
      draw()
      for (const target of [0, 1] as const) {
        const dabs = this.pending[target]
        if (dabs.length) this.host.engine.stamp(dabs, target)
      }
    } finally {
      this.pending = null
    }
  }

  private makeChans(raw: boolean): void {
    const engine = this.host.engine
    const bypass = raw || !!this.adapter?.bypassSmoothing
    this.chans = this.defs.map((def, i) => {
      const sink: DabSink = {
        stamp: (dabs, target) => {
          if (target === 0 && dabs.length) {
            const d = dabs[dabs.length - 1]
            this.tip = { x: d.x, y: d.y }
          }
          if (strokeTrace.enabled) this.stamps += dabs.length
          if (!this.pending) engine.stamp(dabs, target)
          else {
            const buffer = this.pending[target]
            for (const dab of dabs) {
              buffer.push(dab)
              if (buffer.length === 2048) {
                engine.stamp(buffer, target)
                buffer.length = 0
              }
            }
          }
        },
        restart: () => {}
      }
      const pipe = new StrokePipeline({ ...this.options, seed: this.options.seed + i * 101, raw: bypass }, sink)
      return { def, pipe }
    })
  }

  private feed(s: Sample, host: ToolHost): void {
    this.host = host
    if (!this.adapter) this.accept(s)
    else for (const o of this.adapter.input(s, this.api)) this.accept(o)
    host.requestRender()
  }

  private accept(s: Sample): void {
    const next = this.session ? this.session.append(s) : s
    if (next) this.feedThrough(next)
  }

  /** Feed one (already adapter-filtered) sample to every channel. */
  private feedThrough(o: Sample): void {
    for (const c of this.chans) c.pipe.push(c.def ? c.def.sample(o) : o)
  }

  /** QuickShape: throw away the live stroke and re-stamp it from exact samples. */
  private replaceStroke(samples: Sample[], raw: boolean, preview: boolean): void {
    if (!this.active || this.mode === 'smudge' || !this.layer || !this.beginParams) return
    const engine = this.host.engine
    if (this.session && (this.id === 'brush' || this.id === 'eraser')) engine.restart()
    else {
      engine.cancel()
      engine.begin(this.layer, this.beginParams)
    }
    this.makeChans(raw || !!this.session)
    this.batch(() => {
      for (const s of !raw && this.session ? this.session.live : samples) this.feedThrough(s)
    })
    if (preview) this.finishPipes()
    this.host.requestRender()
  }
}
