// Walk-Away lens client. Server picks the screen; the client draws it, shows data age, and runs the hold.
// Gestures: hold 1.5 s = the one safer thing on screen · tap = nothing is ever sent · double-tap = exit.
//
// Drawing model: every frame = server rows + "pinned" overlay rows (hold bar, receipt). Polling never stops,
// so the body stays live under a receipt (review S9).

import { OsEventTypeList, waitForEvenAppBridge } from '@evenrealities/even_hub_sdk'
import { api, device, Unlinked, type Receipt, type ViewResponse } from './api.ts'
import { Lens, ROWS, type LensRow } from './lens.ts'

const POLL_MS = 1_000
/** Orders refresh every 3 s, so normal age runs to ~4 s; STALE means something is actually wrong (review N4). */
const STALE_MS = 8_000
const HOLD_MS = 1_500
/** The server refuses a commit sooner than 1.2 s after prepare; keep a margin from the prepare ack. */
const MIN_SINCE_PREPARE_MS = 1_300
const BAR_CELLS = 14
const RECEIPT_MS = 4_000
const REPAINT_MS = 10_000

const log = (m: string) => {
  if (import.meta.env.DEV) console.log(`[wa] ${m}`)
}

const bridge = await waitForEvenAppBridge()
const lens = new Lens(bridge)
await lens.init([{ text: 'WALK-AWAY', level: 1 }, { text: 'checking your positions…', level: 2 }])

let last: { res: ViewResponse; receivedAt: number } | null = null
/** Tap on the pairing screen skips it; remembered on this phone (review S9). */
const SKIP_KEY = 'walkaway.skipPair'
let skipPair = (() => {
  try {
    return localStorage.getItem(SKIP_KEY) === '1'
  } catch {
    return false
  }
})()

/**
 * The screen to show. Uncovered risk always comes first (the lift story): pairing is offered only when nothing
 * needs a hold, and only until paired or skipped.
 */
let pairEligible: boolean | null = null // decided once, on the first view of this session
const current = () => {
  const v = last?.res.view ?? null
  // Decide at open only: never swap a CHECK the user is reading (e.g. right after a hold) for the pairing screen.
  if (pairEligible === null && v) pairEligible = !!last?.res.pair && v.screen !== 'check-uncovered'
  if (pairEligible && last?.res.pair && !skipPair) return last.res.pair
  return v
}
let offlineSince: number | null = null
const pinned = new Map<number, LensRow>()
let pinTimer: ReturnType<typeof setTimeout> | null = null

// ── data age ────────────────────────────────────────────────────────────────
function ageMs(): number | null {
  if (!last?.res.fetchedAt) return null
  return last.res.serverNow - last.res.fetchedAt + (Date.now() - last.receivedAt)
}

const clock = (ms: number) => new Date(ms).toTimeString().slice(0, 8)
const mmss = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`

function header(): LensRow {
  const base = current()?.header ?? 'WALK-AWAY'
  if (offlineSince !== null) return { text: `WALK-AWAY · OFFLINE ${mmss(Date.now() - offlineSince)}`, level: 4 }
  const age = ageMs()
  if (age === null) return { text: base, level: 1 }
  const t = last?.res.venueTime ? clock(last.res.venueTime) : '--:--:--'
  // No clock when stale, so the header fits at any age (review N7).
  if (age > STALE_MS) return { text: `${base} · STALE ${Math.min(999, Math.round(age / 1000))}s`, level: 4 }
  return { text: `${base} · ${t} · live ${Math.max(1, Math.round(age / 1000))}s`, level: 1 }
}

// ── frames ──────────────────────────────────────────────────────────────────
function body(): LensRow[] {
  if (offlineSince !== null) {
    return [
      { text: "Can't reach the Walk-Away server.", level: 2 },
      { text: last?.res.venueTime ? `Last data ${clock(last.res.venueTime)}. Not live.` : 'No data yet.', level: 1 },
      { text: 'Stops already on the exchange still work.', level: 2 },
    ]
  }
  const v = current()
  if (!v) return [{ text: last?.res.error ? 'exchange error · retrying' : 'checking your positions…', level: 2 }]
  // Stale numbers are dimmed so they can't be read as live.
  return (ageMs() ?? 0) > STALE_MS ? v.rows.map(r => ({ ...r, level: 1 })) : v.rows
}

function redraw() {
  const rows = [header(), ...body()]
  const frame = Array.from({ length: ROWS }, (_, i) => pinned.get(i) ?? rows[i] ?? { text: '', level: 1 })
  lens.draw(frame)
}

// ── linking (multi-user server) ─────────────────────────────────────────────
/** While set, the lens shows "Link these glasses · code" and waits for the user to confirm it on the website. */
let linking: { pollSecret: string; expiresAt: number; lastPoll: number } | null = null
const LINK_POLL_MS = 3_000

async function startLink() {
  const r = await api.linkStart()
  linking = { pollSecret: r.pollSecret, expiresAt: Date.now() + r.expiresIn * 1000, lastPoll: Date.now() }
  last = { res: { serverNow: Date.now(), venueTime: null, fetchedAt: null, readOnly: true, view: r.view }, receivedAt: Date.now() }
  log(`linking: code ${r.code}`)
}

async function pollLink() {
  const l = linking!
  if (Date.now() > l.expiresAt) {
    linking = null
    return startLink() // codes last 10 min; show a fresh one
  }
  if (Date.now() - l.lastPoll < LINK_POLL_MS) return
  l.lastPoll = Date.now()
  const r = await api.linkPoll(l.pollSecret)
  if (r.status === 'linked' && r.token) {
    device.set(r.token)
    linking = null
    last = null
    log('linked')
    const res = await api.view()
    last = { res, receivedAt: Date.now() }
  } else if (r.status === 'expired') {
    linking = null
    await startLink()
  }
}

async function poll() {
  try {
    if (linking) await pollLink()
    else {
      const res = await api.view()
      last = { res, receivedAt: Date.now() }
    }
    offlineSince = null
  } catch (e) {
    if (e instanceof Unlinked) {
      // Never linked, or removed on the website: forget the token and show a linking code.
      device.clear()
      try {
        await startLink()
        offlineSince = null
      } catch {
        offlineSince ??= Date.now()
      }
    } else offlineSince ??= Date.now()
  }
  redraw()
}

/** Chained, never overlapping: a late response can't replace a newer one. */
/** False after a real exit: the server then sees the lens as away (task-5 review S5). */
let foreground = true
let pollTimer: ReturnType<typeof setTimeout> | null = null
const pause = () => {
  foreground = false
  if (pollTimer) clearTimeout(pollTimer)
  pollTimer = null
}
/** Any later event proves the page is alive (the exit dialog was declined, or the OS menu closed). */
const resume = () => {
  if (foreground) return
  foreground = true
  if (!pollTimer) void pollLoop()
}

async function pollLoop() {
  pollTimer = null
  if (!foreground) return
  try {
    await poll()
  } finally {
    if (foreground && !pollTimer) pollTimer = setTimeout(() => void pollLoop(), POLL_MS) // a draw error must not stop polling (N10)
  }
}

// ── hold to sign ────────────────────────────────────────────────────────────
interface Hold {
  start: number
  barRow: number
  timer: ReturnType<typeof setInterval>
  intent: Promise<{ id: string; ackAt: number } | null>
}
let hold: Hold | null = null
let committing = false

const bar = (p: number) => {
  const n = Math.round(p * BAR_CELLS)
  return `HOLD ${'█'.repeat(n)}${'─'.repeat(BAR_CELLS - n)}`
}

function pin(rows: Record<number, LensRow>, ms?: number) {
  if (pinTimer) clearTimeout(pinTimer)
  pinTimer = null
  pinned.clear()
  for (const [k, v] of Object.entries(rows)) pinned.set(Number(k), v)
  if (ms) pinTimer = setTimeout(() => (pinned.clear(), redraw()), ms)
  redraw()
}

function startHold() {
  const offer = current()?.hold
  if (hold || committing || !offer || offlineSince !== null) return
  const barRow = offer.barRow + 1 // +1: view rows start under the header
  const start = Date.now()
  const intent = api
    .prepare(offer.action)
    .then(r => ({ id: r.intentId, ackAt: Date.now() }))
    .catch(() => null)
  pin({ [barRow]: { text: bar(0), level: 4 }, [barRow + 1]: { text: offer.summary, level: 3 } })
  const timer = setInterval(() => {
    const elapsed = Date.now() - start
    // Timer starved past the hold and no release seen: we can't know the finger is still down (review N5).
    if (elapsed > HOLD_MS + 1_000) return cancelHold('stalled timer')
    const p = Math.min(1, elapsed / HOLD_MS)
    pin({ [barRow]: { text: bar(p), level: 4 }, [barRow + 1]: { text: offer.summary, level: 3 } })
    if (p >= 1) void complete()
  }, 150)
  hold = { start, barRow, timer, intent }
  log('hold start')
}

async function complete() {
  if (!hold) return
  const h = hold
  clearInterval(h.timer)
  hold = null
  committing = true
  log(`hold complete after ${Date.now() - h.start}ms`)
  pin({ [h.barRow]: { text: 'sending to the exchange…', level: 4 }, [h.barRow + 1]: { text: '', level: 1 } })
  const intent = await h.intent
  let r: Receipt
  if (!intent) r = { ok: false, lines: ["can't reach the server", 'nothing sent'] }
  else {
    const wait = MIN_SINCE_PREPARE_MS - (Date.now() - intent.ackAt)
    if (wait > 0) await new Promise(res => setTimeout(res, wait))
    try {
      r = await api.commit(intent.id)
    } catch {
      r = { ok: false, lines: ['no answer from the server', 'check the exchange before retrying'] }
    }
  }
  committing = false
  pin({ [h.barRow]: { text: r.lines[0] ?? '', level: r.ok ? 4 : 3 }, [h.barRow + 1]: { text: r.lines[1] ?? '', level: 2 } }, RECEIPT_MS)
  void poll() // the body updates under the receipt at once
}

/** Any interruption cancels: only a held press can commit (review S3). */
function cancelHold(reason: string) {
  if (!hold) return
  const h = hold
  log(`hold cancel (${reason}) after ${Date.now() - h.start}ms`)
  clearInterval(h.timer)
  hold = null
  void h.intent.then(i => {
    if (i) api.abort(i.id).catch(() => {})
  })
  pin({ [h.barRow]: { text: 'cancelled · nothing sent', level: 3 } }, 1_500)
}

// ── events ──────────────────────────────────────────────────────────────────
function typeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  // CLICK_EVENT is 0 and protobuf omits zero values, so a missing eventType inside an envelope is a tap.
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

bridge.onEvenHubEvent(event => {
  const t = typeOf(event.sysEvent) ?? typeOf(event.textEvent)
  if (t === null || t === OsEventTypeList.IMU_DATA_REPORT) return
  if (t === OsEventTypeList.LONG_PRESS_EVENT) return startHold()
  // A release after the full hold time completes it, even if the bar timer was starved (seen in the simulator:
  // timer ticks can stall mid-hold while events still arrive).
  if (hold && t === OsEventTypeList.LONG_PRESS_RELEASE_EVENT && Date.now() - hold.start >= HOLD_MS) return void complete()
  // While holding, every other event (early release, tap, scroll, exit, background) cancels the hold, and
  // only that: a tap that cancels a hold must not also dismiss the card (review S4). Double-tap still exits.
  if (hold) {
    cancelHold(OsEventTypeList[t] ?? String(t))
    if (t !== OsEventTypeList.DOUBLE_CLICK_EVENT) return
  }
  // Only a real exit pauses polling. FOREGROUND_EXIT also fires when the OS tap-then-hold menu closes while the
  // page stays mounted (Even docs), so it must not pause (final review B3).
  if (t === OsEventTypeList.SYSTEM_EXIT_EVENT || t === OsEventTypeList.ABNORMAL_EXIT_EVENT) return pause()
  if (t !== OsEventTypeList.DOUBLE_CLICK_EVENT) resume()
  if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    // Exit: stop polling too. The WebView can outlive the lens page (seen in the simulator), and a lens that
    // keeps polling would never count as "away" for the left-uncovered question.
    pause()
    bridge.shutDownPageContainer(1)
  }
  else if (t === OsEventTypeList.FOREGROUND_ENTER_EVENT) void poll()
  else if (t === OsEventTypeList.CLICK_EVENT && current()?.tap && !committing) {
    // CARD: tap = leave it. A dismissal, never an order.
    const coin = current()!.tap!.coin
    pin({ 7: { text: 'left as is · nothing sent', level: 2 } }, 1_500)
    void api.dismiss(coin).catch(() => {}).then(() => poll())
  } else if (t === OsEventTypeList.CLICK_EVENT && current()?.screen === 'pair') {
    skipPair = true // tap = skip; never sends anything
    try {
      localStorage.setItem(SKIP_KEY, '1')
    } catch {
      /* storage unavailable: skip for this session only */
    }
    redraw()
  }
  // Any other CLICK: deliberately nothing. A tap never sends an order.
})

setInterval(() => {
  if (hold || committing) return // no extra BLE writes mid-hold (review N9)
  lens.invalidate()
  redraw()
}, REPAINT_MS)
void pollLoop()
