// Renders the server's lens View (the exact screens the G2 shows) and runs the logged-out demo against /demo/*.

import { call } from './api.ts'

export interface Row {
  text: string
  level: number
}
export interface View {
  screen: string
  header: string
  rows: Row[]
  hold?: { action: { kind: string; coin?: string }; barRow: number; summary: string }
  tap?: { kind: 'dismiss'; coin: string }
}
interface ViewResponse {
  view: View | null
  error?: string
}

// Row brightness levels 0–4 are CSS classes (.lv0–.lv4), not inline styles, so the CSP can forbid inline styles.
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export function renderLens(el: HTMLElement, v: View | null, overlay?: { bar?: number; receipt?: string[] }) {
  if (!v) {
    el.innerHTML = `<div class="lens-row lv1">connecting…</div>`
    return
  }
  const rows = v.rows.map(r => ({ ...r }))
  if (overlay?.bar !== undefined && v.hold) {
    const cells = 14
    const n = Math.round(overlay.bar * cells)
    rows[v.hold.barRow] = { text: `HOLD ${'█'.repeat(n)}${'─'.repeat(cells - n)}`, level: 4 }
    if (v.hold.barRow + 1 < rows.length) rows[v.hold.barRow + 1] = { text: v.hold.summary, level: 3 }
  }
  if (overlay?.receipt) {
    overlay.receipt.forEach((t, i) => (rows[rows.length - overlay.receipt!.length + i] = { text: t, level: 4 }))
  }
  el.innerHTML =
    `<div class="lens-row lens-head">${esc(v.header)}</div>` +
    rows.map(r => `<div class="lens-row lv${Math.max(0, Math.min(4, Math.round(r.level) || 0))}">${esc(r.text) || '&nbsp;'}</div>`).join('')
}

/** The interactive demo on the landing page: same server code, in-memory fixture venue, no wallet. */
export function mountDemo(root: HTMLElement) {
  const lensEl = root.querySelector<HTMLElement>('.lens')!
  const holdBtn = root.querySelector<HTMLButtonElement>('[data-hold]')!
  const tapBtn = root.querySelector<HTMLButtonElement>('[data-tap]')!
  const moveBtn = root.querySelector<HTMLButtonElement>('[data-move]')!
  const hint = root.querySelector<HTMLElement>('[data-hint]')!
  const resetBtn = root.querySelector<HTMLButtonElement>('[data-reset]')
  const holdLabel = root.querySelector<HTMLElement>('[data-hold-label]')
  // The push bar fills with the hold (CSSOM custom property: allowed under the CSP, unlike inline style attributes).
  const fill = (p: number) => holdBtn.style.setProperty('--p', String(p))
  let id = ''
  try {
    id = sessionStorage.getItem('wa.demo') ?? ''
  } catch {
    /* ignore */
  }
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(id)) {
    id = 'd' + crypto.randomUUID().replace(/-/g, '')
    try {
      sessionStorage.setItem('wa.demo', id)
    } catch {
      /* ignore */
    }
  }
  const H = { 'x-demo': id }
  let holding: { intent: Promise<string | null>; start: number; raf: number } | null = null
  let cardSeen = false // the "lock it in" card was shown: after it resolves, the loop is complete
  let view: View | null = null
  let receipt: string[] | undefined
  let receiptUntil = 0
  let bar: number | undefined
  const draw = () => renderLens(lensEl, view, { bar, receipt: Date.now() < receiptUntil ? receipt : undefined })
  const refresh = async () => {
    try {
      view = (await call<ViewResponse>('GET', '/demo/view', undefined, H)).view
      if (view?.tap) cardSeen = true
      hint.textContent = view?.tap
        ? 'Hold moves the stop to entry. Tap leaves it.'
        : view?.hold
          ? 'Press and hold the button for 1.5 s.'
          : cardSeen
            ? 'That\'s the whole loop. Press "Reset demo" to start again.'
            : 'All covered. Try "Price moves +2%".'
    } catch (e) {
      hint.textContent = (e as Error).message
    }
    holdBtn.disabled = !view?.hold
    tapBtn.disabled = !view?.tap
    const covered = !!view && !view.hold && !view.tap
    holdBtn.classList.toggle('covered', covered)
    if (!holding) fill(covered ? 1 : 0)
    if (holdLabel && !holding) holdLabel.textContent = view?.tap ? 'Hold · move the stop to entry' : view?.hold ? 'Press and hold · 1.5 s' : 'All covered'
    draw()
  }
  let timer = 0
  const loop = () => {
    if (!document.hidden && root.getBoundingClientRect().top < innerHeight) void refresh()
    timer = window.setTimeout(loop, 1500)
  }
  loop()

  // Hold: prepare → 1.5 s bar → commit; releasing early aborts (nothing sent), exactly like the ring.
  const begin = (ev: Event) => {
    ev.preventDefault()
    if (!view?.hold || holding) return
    const a = view.hold.action
    const intent = call<{ intentId: string }>('POST', '/demo/prepare', { action: a.kind, coin: a.coin }, H)
      .then(r => r.intentId)
      .catch(() => null)
    const h = { intent, start: performance.now(), raf: 0 }
    holding = h
    if (holdLabel) holdLabel.textContent = 'Keep holding…'
    const tick = () => {
      if (holding !== h) return
      bar = Math.min(1, (performance.now() - h.start) / 1500)
      fill(bar)
      draw()
      if (bar >= 1) return void finish(true)
      h.raf = requestAnimationFrame(tick)
    }
    tick()
  }
  const finish = async (complete: boolean) => {
    const h = holding
    if (!h) return
    holding = null
    cancelAnimationFrame(h.raf)
    bar = undefined
    fill(0)
    const intentId = await h.intent
    if (!intentId) return draw()
    if (!complete) {
      await call('POST', '/demo/abort', { intentId }, H).catch(() => {})
      receipt = ['released early · nothing sent']
    } else {
      receipt = (await call<{ lines: string[] }>('POST', '/demo/commit', { intentId }, H).catch(e => ({ lines: [String((e as Error).message)] }))).lines
    }
    receiptUntil = Date.now() + 4000
    await refresh()
  }
  holdBtn.addEventListener('pointerdown', begin)
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) holdBtn.addEventListener(ev, () => void finish(bar !== undefined && bar >= 1))
  holdBtn.addEventListener('keydown', e => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) begin(e)
  })
  holdBtn.addEventListener('keyup', e => {
    if (e.key === ' ' || e.key === 'Enter') void finish(false)
  })
  tapBtn.addEventListener('click', async () => {
    if (!view?.tap) return
    await call('POST', '/demo/dismiss', { coin: view.tap.coin }, H).catch(() => {})
    receipt = ['left it · nothing sent']
    receiptUntil = Date.now() + 3000
    await refresh()
  })
  resetBtn?.addEventListener('click', async () => {
    id = 'd' + crypto.randomUUID().replace(/-/g, '')
    try {
      sessionStorage.setItem('wa.demo', id)
    } catch {
      /* ignore */
    }
    H['x-demo'] = id
    cardSeen = false
    receipt = undefined
    view = null
    draw()
    await refresh()
  })
  moveBtn.addEventListener('click', async () => {
    await call('POST', '/demo/move', { coin: 'ETH', pct: 0.02 }, H).catch(() => {})
    hint.textContent = 'ETH moved up. If a stop would still lose money, the card offers to move it to entry.'
    setTimeout(refresh, 1600)
  })
  return () => clearTimeout(timer)
}
