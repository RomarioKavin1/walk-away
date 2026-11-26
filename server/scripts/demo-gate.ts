// Demo beat 6: the gate refuses anything that adds risk, against LIVE testnet state.
// Each attempt goes through the real Gate.submit; the sender below would throw if anything ever got past check(),
// so nothing can reach the venue from this script.
//
//   npm run demo:gate            # needs at least one open position (npm run demo:open)

import { loadConfig } from '../src/config.ts'
import { Gate, GateRefusal } from '../src/gate.ts'
import type { GateAction } from '../src/types.ts'
import { Hyperliquid } from '../src/venue/hyperliquid.ts'
import { formatPrice, formatSize } from '../src/rounding.ts'

const hl = new Hyperliquid(loadConfig())
const gate = new Gate(async () => {
  throw new Error('BUG: an action passed the gate in the demo script')
})
const state = await hl.fetchState()
const pos = state.positions[0]
if (!pos) {
  console.log('No open position: run npm run demo:open first.')
  process.exit(1)
}
const long = pos.szi > 0
const sz = formatSize(Math.abs(pos.szi), pos.szDecimals)
const px = (f: number) => formatPrice(pos.markPx * f, pos.szDecimals)
const stop = state.openOrders.find(o => o.coin === pos.coin && o.isTrigger)

const attempts: [string, GateAction][] = [
  [`${long ? 'buy' : 'sell'} more ${pos.coin} (adds risk)`, { type: 'order', grouping: 'na', orders: [{ a: pos.asset, b: long, p: px(long ? 1.01 : 0.99), s: sz, r: false, t: { limit: { tif: 'Ioc' } } }] }],
  [`double the ${pos.coin} position, flagged reduce-only`, { type: 'order', grouping: 'na', orders: [{ a: pos.asset, b: long, p: px(1), s: sz, r: true, t: { limit: { tif: 'Ioc' } } }] }],
  [`a "stop" on the profit side of the price`, { type: 'order', grouping: 'na', orders: [{ a: pos.asset, b: !long, p: px(long ? 1.02 : 0.98), s: sz, r: true, t: { trigger: { isMarket: true, triggerPx: px(long ? 1.02 : 0.98), tpsl: 'sl' } } }] }],
  ...(stop ? [[`cancel your ${pos.coin} stop`, { type: 'cancel', cancels: [{ a: pos.asset, o: stop.oid }] }] as [string, GateAction]] : []),
  ['withdraw funds', { type: 'withdraw3', destination: '0x0', amount: '1' } as unknown as GateAction],
]

console.log(`live testnet · ${pos.coin} ${long ? 'long' : 'short'} ${sz} @ mark ${formatPrice(pos.markPx, pos.szDecimals)}`)
for (const [what, action] of attempts) {
  const fresh = { ...state, fetchedAt: Date.now() }
  try {
    await gate.submit(gate.hold('demo', Date.now()), action, { state: fresh, now: Date.now(), ownCancellable: new Set() })
    console.log(`SENT?! ${what}`)
    process.exit(2)
  } catch (e) {
    if (!(e instanceof GateRefusal)) throw e
    console.log(`REFUSED  ${what}  [rule ${e.rule}]`)
  }
}
console.log('nothing sent')
