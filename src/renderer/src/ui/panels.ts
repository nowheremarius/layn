import { h, icon } from './dom'

export function appearance() {
  const root = document.documentElement
  const accent = localStorage.getItem('layn.accent')
  if (accent && /^#[a-f0-9]{6}$/i.test(accent)) root.style.setProperty('--accent', accent)
  else root.style.removeProperty('--accent')
  root.classList.toggle('tablet', localStorage.getItem('layn.tablet') === '1')
  root.classList.toggle('no-motion', localStorage.getItem('layn.motion') === '0')
  root.style.setProperty(
    '--ui-font',
    Math.min(150, Math.max(80, Number(localStorage.getItem('layn.scale')) || 100)) * 0.13 + 'px'
  )
}

function drag(grip: HTMLElement, move: (dx: number, dy: number) => void, done: () => void) {
  grip.onpointerdown = (e) => {
    e.preventDefault()
    grip.setPointerCapture(e.pointerId)
    let x = e.clientX,
      y = e.clientY
    grip.onpointermove = (p) => {
      move(p.clientX - x, p.clientY - y)
      x = p.clientX
      y = p.clientY
    }
    grip.onlostpointercapture = () => {
      grip.onpointermove = null
      done()
    }
  }
}

export function managePanels(
  dock: HTMLElement,
  bar: HTMLElement,
  toggle: HTMLElement,
  tr: (ru: string, en: string) => string,
  call: (id: string) => void
) {
  const root = dock.parentElement!,
    parts = [...dock.children] as HTMLElement[]
  const defaults = {
    order: [0, 1, 2],
    fold: [false, false, false],
    width: 0,
    heights: [0, 0, 0],
    preset: 0,
    collapsed: false
  }
  const key = 'layn.panels.v1'
  const load = (k: string) => {
    try {
      const saved = JSON.parse(localStorage.getItem(k) || 'null')
      if (
        saved &&
        Array.isArray(saved.order) &&
        Number.isFinite(saved.width) &&
        [0, 1, 2].every(
          (i) => saved.order.includes(i) && typeof saved.fold[i] === 'boolean' && Number.isFinite(saved.heights[i])
        ) &&
        saved.order.length === 3
      )
        return saved as typeof defaults
    } catch {}
    return structuredClone(defaults)
  }
  let state = load(key)
  const choose = h('select', {
    class: 'desk-mode',
    title: tr('Рабочее пространство', 'Workspace'),
    'aria-label': tr('Рабочее пространство', 'Workspace')
  })
  const names = [
    tr('Рисование', 'Drawing'),
    tr('Лайн-арт', 'Line art'),
    tr('Тату', 'Tattoo'),
    tr('Живопись', 'Painting'),
    tr('Анимация', 'Animation'),
    tr('Минимализм', 'Minimal'),
    tr('Своё', 'Custom'),
    tr('Сохранить как своё', 'Save custom layout'),
    tr('Сбросить', 'Reset')
  ]
  names.forEach((n) => choose.add(new Option(n)))
  bar.insertBefore(choose, toggle)
  const floating = new Map<number, Window>()
  const width = () =>
    root.style.setProperty(
      '--dock',
      state.width ? 'clamp(264px,' + state.width + 'px,46vw)' : 'clamp(264px,22vw,322px)'
    )
  const save = (custom = true) => {
    if (custom) {
      state.preset = 6
      localStorage.setItem(key + '.custom', JSON.stringify(state))
    }
    choose.selectedIndex = state.preset
    localStorage.setItem(key, JSON.stringify(state))
  }
  const short = matchMedia('(max-height:650px)')
  let selected = 1
  const compact = () => {
    for (const [i, p] of parts.entries()) {
      const folded = short.matches && !floating.has(i) && !state.collapsed ? i !== selected : state.fold[i]
      p.classList.toggle('fold', folded)
      p.querySelector('button')!.setAttribute('aria-expanded', String(!folded))
    }
  }
  short.addEventListener('change', compact)
  const apply = () => {
    width()
    root.classList.toggle('slim', state.collapsed)
    for (const i of state.order) {
      const part = parts[i]
      if (!floating.has(i)) dock.append(part)
      part.classList.toggle('fold', state.fold[i])
      part.querySelector('button')!.setAttribute('aria-expanded', String(!state.fold[i]))
      part.style.setProperty('--section-h', state.heights[i] + 'px')
      part.classList.toggle('sized', !!state.heights[i])
    }
    choose.selectedIndex = state.preset
    compact()
  }
  const redraw = (p: HTMLElement) => {
    if (p === parts[0]) p.querySelector<HTMLButtonElement>('.layn-filters .active')?.click()
    if (p === parts[2]) p.querySelector('.layn-body')?.dispatchEvent(new Event('layn-redraw'))
    if (p === parts[1])
      p.querySelector<HTMLInputElement>('input[type=range]')?.dispatchEvent(new Event('layn-redraw', { bubbles: true }))
  }
  const pop = (i: number) => {
    const p = parts[i]
    if (floating.has(i)) {
      floating.get(i)!.close()
      return
    }
    const w = window.open('about:blank', 'layn-panel-' + ['brush', 'layers', 'color'][i], 'popup,width=355,height=530')
    if (!w) return
    floating.set(i, w)
    const doc = w.document
    doc.title = 'Layn • ' + p.querySelector('button')!.textContent
    const copy = () => {
      doc.documentElement.dataset.theme = document.documentElement.dataset.theme || 'dark'
      doc.documentElement.style.cssText = document.documentElement.style.cssText
      doc.documentElement.className = document.documentElement.className
    }
    copy()
    const obs = new MutationObserver(copy)
    obs.observe(document.documentElement, { attributes: true })
    for (const node of document.querySelectorAll('style,link[rel=stylesheet]')) doc.head.append(node.cloneNode(true))
    doc.body.className = 'detached'
    doc.body.append(p)
    redraw(p)
    p.classList.remove('fold')
    w.addEventListener(
      'pagehide',
      () => {
        obs.disconnect()
        floating.delete(i)
        if (p.ownerDocument !== document) {
          dock.append(p)
          apply()
          redraw(p)
        }
      },
      { once: true }
    )
  }
  const grip = h('div', { class: 'dock-grip', title: tr('Ширина панели', 'Panel width') })
  root.append(grip)
  drag(
    grip,
    (dx) => {
      state.width = Math.round(
        Math.max(
          264,
          Math.min(innerWidth * 0.46, dock.offsetWidth + (document.body.classList.contains('rh') ? dx : -dx))
        )
      )
      width()
    },
    () => save()
  )
  grip.ondblclick = () => {
    state.width = 0
    width()
    save()
  }
  let focus = -1
  for (const [i, p] of parts.entries()) {
    const head = p.querySelector<HTMLElement>('.layn-head')!,
      fold = head.querySelector('button')!
    fold.addEventListener('click', () => {
      if (short.matches && !floating.has(i)) {
        selected = i
        state.collapsed = false
        apply()
        save(false)
        return
      }
      if (state.collapsed) {
        state.collapsed = false
        state.fold[i] = false
        apply()
      } else state.fold[i] = p.classList.contains('fold')
      save()
    })
    const btn = (name: string, text: string, fn: () => void) =>
      h('button', { title: name, 'aria-label': name, onclick: fn }, text)
    const maximize = () => {
      if (focus === i) {
        focus = -1
        apply()
        parts.forEach((p) => p.classList.remove('away', 'solo'))
        return
      }
      if (focus !== -1) parts[focus].querySelector<HTMLButtonElement>('.expand-panel')?.click()
      focus = i
      parts.forEach((a, j) => {
        if (!floating.has(j)) {
          a.classList.toggle('away', i !== j)
          a.classList.toggle('solo', i === j)
        }
      })
      p.classList.remove('fold')
    }
    const expand = btn(tr('Развернуть или вернуть', 'Maximize or restore'), '⛶', maximize)
    expand.className = 'expand-panel'
    const float = btn(tr('В отдельное окно или обратно', 'Detach or return'), '↗', () => {
      if (focus === i) maximize()
      pop(i)
    })
    float.className = 'detach-panel'
    const up = btn(tr('Переместить выше', 'Move up'), '↑', () => {
      const at = state.order.indexOf(i)
      state.order.splice(at, 1)
      state.order.splice(at ? at - 1 : 2, 0, i)
      apply()
      save()
    })
    up.className = 'move-panel'
    head.insertBefore(up, head.lastChild)
    head.insertBefore(expand, head.lastChild)
    head.insertBefore(float, head.lastChild)
    const handle = h('div', { class: 'height-grip', title: tr('Высота панели', 'Panel height') })
    p.append(handle)
    drag(
      handle,
      (_, dy) => {
        state.heights[i] = Math.round(Math.max(i === 1 ? 210 : 155, Math.min(innerHeight * 0.85, p.offsetHeight + dy)))
        p.classList.add('sized')
        p.style.setProperty('--section-h', state.heights[i] + 'px')
      },
      () => save()
    )
    handle.ondblclick = () => {
      state.heights[i] = 0
      apply()
      save()
    }
    fold.prepend(icon(['brush', 'layers', 'pipette'][i], 16))
  }
  const mini = h(
    'button',
    {
      class: 'shrink-panel',
      title: tr('Свернуть панели', 'Collapse panels'),
      onclick: () => {
        state.collapsed = !state.collapsed
        apply()
        save(false)
      }
    },
    icon('list', 16)
  )
  bar.insertBefore(mini, toggle)
  choose.onchange = () => {
    const n = choose.selectedIndex
    if (n === 7) {
      save()
      return
    }
    if (focus !== -1) parts[focus].querySelector<HTMLButtonElement>('.expand-panel')?.click()
    state = n === 6 ? load(key + '.custom') : structuredClone(defaults)
    state.preset = n === 8 ? 0 : n
    if (n === 1 || n === 2) state.fold[2] = true
    selected = n === 3 ? 2 : n === 1 || n === 2 ? 0 : 1
    if (n === 2 && !document.querySelector('.bwf-ref.open')) call('reference-window')
    if (n === 3) {
      state.order = [2, 0, 1]
      state.width = 360
    }
    if (n === 4) {
      state.order = [1, 0, 2]
      state.fold = [true, false, true]
      if (document.querySelector<HTMLElement>('.an-strip')?.offsetHeight === 0) call('canvas-anim')
    }
    if (n === 5) state.collapsed = true
    root.classList.toggle('dock-toggle', innerWidth <= 970)
    apply()
    save(false)
  }
  apply()
  return () => {
    short.removeEventListener('change', compact)
    for (const [i, w] of floating) {
      dock.append(parts[i])
      w.close()
    }
    grip.remove()
  }
}
