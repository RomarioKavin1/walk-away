// Walk-Away lens client. Server picks the screen; the client draws it, shows data age, and runs the hold.
// Gestures: hold 1.5 s = the one safer thing on screen · tap = nothing is ever sent · double-tap = exit.

import { OsEventTypeList, waitForEvenAppBridge } from '@evenrealities/even_hub_sdk'
import { api, type Receipt, type ViewResponse } from './api.ts'
import { Lens, type LensRow } from './lens.ts'

const POLL_MS = 1_000
const STALE_MS = 5_000
const HOLD_MS = 1_500
const BAR_CELLS = 14
const RECEIPT_MS = 4_000

const bridge = await waitForEvenAppBridge()
const lens = new Lens(bridge)
await lens.init([{ text: 'WALK-AWAY · testnet', level: 1 }, { text: 'checking your positions…', level: 2 }])

let last: { res: ViewResponse; receivedAt: number } | null = null
let offlineSince: number | null = null
/** While holding or showing a receipt, polling keeps data fresh but does not redraw. */
let busy: 'idle' | 'holding' | 'receipt' = 'idle'

// ── data age ────────────────────────────────────────────────────────────────
function ageMs(): number | null {
  if (!last?.res.fetchedAt) return null
  return last.res.serverNow - last.res.fetchedAt + (Date.now() - last.receivedAt)
}

const clock = (ms: number) => new Date(ms).toTimeString().slice(0, 8)
const mmss = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

function header(): LensRow {
  if (offlineSince !== null) return { text: `WALK-AWAY · OFFLINE ${mmss(Date.now() - offlineSince)}`, level: 4 }
  const age = ageMs()
  const t = last?.res.venueTime ? clock(last.res.venueTime) : '--:--:--'
  if (age === null) return { text: 'WALK-AWAY · testnet', level: 1 }
  if (age > STALE_MS) return { text: `WALK-AWAY · ${t} · STALE ${Math.round(age / 1000)}s`, level: 4 }
  return { text: `WALK-AWAY · ${t} · live ${Math.max(1, Math.round(age / 1000))}s`, level: 1 }
}

// ── frames ──────────────────────────────────────────────────────────────────
function frame(): LensRow[] {
  if (offlineSince !== null) {
    return [
      header(),
      { text: "Can't reach the Walk-Away server.", level: 2 },
      { text: last?.res.venueTime ? `Last data ${clock(last.res.venueTime)}. Not live.` : 'No data yet.', level: 1 },
      { text: 'Stops already on the exchange still work.', level: 2 },
    ]
  }
  const v = last?.res.view
  if (!v) return [header(), { text: last?.res.error ? 'exchange error · retrying' : 'checking your positions…', level: 2 }]
  const stale = (ageMs() ?? 0) > STALE_MS
  // Stale numbers are dimmed so they can't be read as live.
  return [header(), ...v.rows.map(r => (stale ? { ...r, level: 1 } : r))]
}

function redraw() {
  if (busy === 'idle') lens.draw(frame())
  else lens.set(0, header())
}

async function poll() {
  try {
    const res = await api.view()
    last = { res, receivedAt: Date.now() }
    offlineSince = null
  } catch {
    offlineSince ??= Date.now()
  }
  redraw()
}

// ── hold to sign ────────────────────────────────────────────────────────────
let hold: { start: number; timer: ReturnType<typeof setInterval>; intent: Promise<string | null>; barRow: number } | null = null

function bar(p: number): string {
  const n = Math.round(p * BAR_CELLS)
  return `HOLD ${'█'.repeat(n)}${'─'.repeat(BAR_CELLS - n)}  release = cancel`
}

function startHold() {
  const offer = last?.res.view?.hold
  if (busy !== 'idle' || !offer || offlineSince !== null) return
  busy = 'holding'
  const start = Date.now()
  const barRow = offer.barRow + 1 // +1: view rows start under the header
  const intent = api.prepare(offer.action.kind).then(r => r.intentId).catch(() => null)
  lens.set(barRow, { text: bar(0), level: 4 })
  lens.set(barRow + 1, { text: offer.summary, level: 3 })
  const timer = setInterval(() => {
    const p = Math.min(1, (Date.now() - start) / HOLD_MS)
    lens.set(barRow, { text: bar(p), level: 4 })
    if (p >= 1) void complete()
  }, 150)
  hold = { start, timer, intent, barRow }
}

async function complete() {
  if (!hold) return
  const h = hold
  clearInterval(h.timer)
  hold = null
  busy = 'receipt'
  lens.set(h.barRow, { text: 'sending to the exchange…', level: 4 })
  lens.set(h.barRow + 1, { text: '', level: 1 })
  const id = await h.intent
  let r: Receipt
  if (!id) r = { ok: false, lines: ["can't reach the server", 'nothing sent'] }
  else {
    try {
      r = await api.commit(id)
    } catch {
      r = { ok: false, lines: ['no answer from the server', 'check the exchange before retrying'] }
    }
  }
  showReceipt(h.barRow, r)
}

function releaseHold() {
  if (!hold) return
  const h = hold
  clearInterval(h.timer)
  hold = null
  void h.intent.then(id => {
    if (id) api.abort(id).catch(() => {})
  })
  busy = 'receipt'
  showReceipt(h.barRow, { ok: false, lines: ['cancelled · nothing sent'] }, 1_500)
}

function showReceipt(row: number, r: Receipt, ms = RECEIPT_MS) {
  lens.set(row, { text: r.lines[0] ?? '', level: r.ok ? 4 : 3 })
  lens.set(row + 1, { text: r.lines[1] ?? '', level: 2 })
  setTimeout(() => {
    busy = 'idle'
    void poll()
  }, ms)
}

// ── events ──────────────────────────────────────────────────────────────────
function typeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  // CLICK_EVENT is 0 and protobuf omits zero values, so a missing eventType inside an envelope is a tap.
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

bridge.onEvenHubEvent(event => {
  const t = typeOf(event.sysEvent) ?? typeOf(event.textEvent)
  if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    bridge.shutDownPageContainer(1)
    return
  }
  if (t === OsEventTypeList.LONG_PRESS_EVENT) startHold()
  else if (t === OsEventTypeList.LONG_PRESS_RELEASE_EVENT) releaseHold()
  else if (t === OsEventTypeList.FOREGROUND_ENTER_EVENT) void poll()
  // CLICK: deliberately nothing. A tap never sends an order.
})

await poll()
setInterval(() => void poll(), POLL_MS)
