import type { App } from '../../app/app'
import { registerMenuItem } from '../../ui/registry'
import { ADJUSTMENTS } from './defs'
import { adjName } from './labels'
import { AdjustmentSession, runAdjustment, setSelectionMaskProvider } from './session'
import { AdjustmentUI } from './ui'

export { runAdjustment, setSelectionMaskProvider, AdjustmentSession }
export { ADJUSTMENTS }
export const adjustmentPanels = new WeakMap<App, AdjustmentUI>()

/** Feature module 'adjustments' — installed once at startup after buildUI(). */
export function install(app: App, ui: unknown): void {
  void ui
  const aui = new AdjustmentUI(app)
  adjustmentPanels.set(app,aui)
  ;(app as unknown as { adjustments: unknown }).adjustments = { ui: aui, open: (id: string) => aui.open(id), run: (id: string, p?: Record<string, number>) => runAdjustment(app, id, p), definitions: ADJUSTMENTS }
  const seps = new Set(['gaussian', 'liquify', 'noise'])
  for (const d of ADJUSTMENTS) registerMenuItem('adjustments', { id: 'adj-' + d.id, label: () => adjName(d), separator: seps.has(d.id), run: () => aui.open(d.id) })


  // While an adjustment is open, Ctrl+Z steps back inside the adjustment instead of the document history (redo is swallowed).
  app.addHistoryInterceptor(
    'adjustments',
    (kind) => {
      const s = aui.session
      if (!s || s.isClosed) return false
      if (kind === 'undo') void s.undo()
      return true
    },
    100
  )
}
