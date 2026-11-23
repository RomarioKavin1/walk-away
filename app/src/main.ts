// Spike S4: renders the Walk-Away audit screen with static data and logs every gesture with timings.
// Answers: does the layout fit, do glyphs render, do long_press/release reach the app,
// does a 150 ms bar update keep up, and how does tap-then-hold behave?

import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  TextContainerUpgrade,
  OsEventTypeList,
} from '@evenrealities/even_hub_sdk'

const bridge = await waitForEvenAppBridge()

const ROW_H = 36
const rows: { name: string; text: string; level: number; capture?: boolean }[] = [
  { name: 'hdr', text: 'LEAVING?  3 positions  testnet   13:05:12 · live 1s', level: 1 },
  { name: 'row1', text: 'ETH long 10x     NO STOP     liq 6.2%', level: 4 },
  { name: 'row2', text: 'BTC long 3x      NO STOP     liq 28%', level: 4 },
  { name: 'row3', text: 'SOL short 5x     stop ok     risk $40', level: 1 },
  { name: 'sum', text: 'Worst case now  -$1,240 (liq) · after -$180', level: 3 },
  { name: 'glyph', text: 'glyphs: ━━━ ███ ░░░ ▸ · — ≈', level: 2 },
  { name: 'act', text: '> ━PROTECT ALL     AWAY 1h     HUD     SAY…', level: 4, capture: true },
  { name: 'hint', text: 'hold 1.5s: 2 stops · cancel 1 entry order', level: 1 },
]

const containers = rows.map(
  (r, i) =>
    new TextContainerProperty({
      xPosition: 0,
      yPosition: i * ROW_H,
      width: 576,
      height: ROW_H,
      borderWidth: 0,
      paddingLength: 2,
      containerID: i + 1,
      containerName: r.name,
      content: r.text,
      textColor: r.level,
      isEventCapture: r.capture ? 1 : 0,
    }),
)

const created = await bridge.createStartUpPageContainer(
  new CreateStartUpPageContainer({ containerTotalNum: containers.length, textObject: containers }),
)
log(`page created result=${created}`)

const idOf = (name: string) => rows.findIndex(r => r.name === name) + 1
function set(name: string, content: string, level?: number) {
  return bridge.textContainerUpgrade(
    new TextContainerUpgrade({ containerID: idOf(name), containerName: name, content, ...(level === undefined ? {} : { textColor: level }) }),
  )
}

function log(msg: string) {
  console.log(`[s4] t=${Math.round(performance.now())} ${msg}`)
}

function typeOf(envelope?: { eventType?: OsEventTypeList }): OsEventTypeList | null {
  if (!envelope) return null
  return envelope.eventType ?? OsEventTypeList.CLICK_EVENT
}

// Hold-to-sign: bar fills over 1.5 s, early release cancels.
const HOLD_MS = 1500
const BAR_CELLS = 14
let holdStart = 0
let holdTimer: ReturnType<typeof setInterval> | null = null
let lastTap = 0
let updates = 0

function startHold() {
  holdStart = performance.now()
  updates = 0
  set('act', 'PLACE 2 STOPS · CANCEL 1 ORDER', 4)
  holdTimer = setInterval(() => {
    const p = Math.min(1, (performance.now() - holdStart) / HOLD_MS)
    const n = Math.round(p * BAR_CELLS)
    updates++
    set('hint', `HOLD ${'█'.repeat(n)}${'─'.repeat(BAR_CELLS - n)}  release = cancel`, 3)
    if (p >= 1) {
      stopTimer()
      log(`COMMIT after ${Math.round(performance.now() - holdStart)}ms, ${updates} bar updates`)
      set('act', 'PROTECTED · 2 stops placed (spike: nothing sent)', 4)
      set('hint', '> UNDO 5s     HUD', 1)
    }
  }, 150)
}

function stopTimer() {
  if (holdTimer) clearInterval(holdTimer)
  holdTimer = null
}

function releaseHold() {
  const held = Math.round(performance.now() - holdStart)
  if (holdTimer) {
    stopTimer()
    log(`release early after ${held}ms → cancelled`)
    set('act', rows[6]!.text, 4)
    set('hint', 'cancelled · nothing sent', 2)
  } else {
    log(`release after ${held}ms (already committed)`)
  }
}

bridge.onEvenHubEvent(event => {
  const sys = typeOf(event.sysEvent)
  const txt = typeOf(event.textEvent)
  const t = sys ?? txt
  if (t === null) return
  const src = sys !== null ? 'sys' : 'text'

  if (t === OsEventTypeList.DOUBLE_CLICK_EVENT) {
    log(`double_click (${src}) → exit`)
    bridge.shutDownPageContainer(1)
    return
  }
  if (t === OsEventTypeList.IMU_DATA_REPORT) return

  const sinceTap = lastTap ? Math.round(performance.now() - lastTap) : -1
  log(`event ${OsEventTypeList[t] ?? t} (${src}) sinceLastTap=${sinceTap}ms`)

  if (t === OsEventTypeList.CLICK_EVENT) lastTap = performance.now()
  if (t === OsEventTypeList.LONG_PRESS_EVENT) startHold()
  if (t === OsEventTypeList.LONG_PRESS_RELEASE_EVENT) releaseHold()
})
