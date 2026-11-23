// Spike S1 (kill/go): through the AGENT key, place a reduce-only stop on an open testnet position,
// read it back in frontendOpenOrders, then cancel it. Everything goes through the gate.
//
//   cp .env.example .env   # fill HL_MASTER_ADDRESS and HL_AGENT_KEY
//   npm run spike:s1                # read-only dry run (prints the order, sends nothing)
//   npm run spike:s1 -- --send      # place, read back, cancel
//   add --grouping positionTpsl     # also try position TP/SL grouping

import { loadConfig } from '../src/config.ts'
import { Gate, check } from '../src/gate.ts'
import { buildStop, hasStop } from '../src/stops.ts'
import { Hyperliquid } from '../src/venue/hyperliquid.ts'

const args = process.argv.slice(2)
const SEND = args.includes('--send')
const grouping = (args[args.indexOf('--grouping') + 1] ?? 'na') as 'na' | 'positionTpsl'
const effectiveGrouping = args.includes('--grouping') ? grouping : 'na'

const cfg = loadConfig()
const hl = new Hyperliquid(cfg)
console.log(`venue ${cfg.venueUrl} · master ${cfg.masterAddress} · agent ${hl.agentAddress ?? 'NONE (read-only)'}`)

const rl = await hl.info.userRateLimit({ user: cfg.masterAddress })
console.log('userRateLimit', rl)

const state = await hl.fetchState()
console.log(`venue time ${new Date(state.venueTime).toISOString()} · ${state.positions.length} positions · ${state.openOrders.length} open orders`)
for (const p of state.positions) {
  console.log(`  ${p.coin} szi=${p.szi} entry=${p.entryPx} mark=${p.markPx} liq=${p.liquidationPx} stop=${hasStop(p, state.openOrders) ? 'yes' : 'NO'}`)
}
const target = state.positions[0]
if (!target) {
  console.log('No open position. Open a small one (≥ $10 notional) in the testnet UI, then rerun.')
  process.exit(1)
}

const { order, triggerPx, pct } = buildStop(target, 0.02)
const action = { type: 'order' as const, orders: [order], grouping: effectiveGrouping }
console.log(`stop for ${target.coin}: trigger ${triggerPx} (${(pct * 100).toFixed(2)}%) grouping=${effectiveGrouping}`, JSON.stringify(order))
check(action, { state, now: Date.now(), ownCancellable: new Set() })
console.log('gate: OK')

if (!SEND || !hl.canSign) {
  if (SEND) console.log('No HL_AGENT_KEY in .env: cannot send.')
  console.log('dry run, nothing sent. Rerun with --send.')
  process.exit(0)
}

const gate = new Gate(hl.sender)
const ticket = gate.hold('spike', Date.now())
const res = (await gate.submit(ticket, action, { state, now: Date.now(), ownCancellable: new Set() })) as {
  response: { data: { statuses: ({ resting: { oid: number } } | { filled: unknown } | { error: string })[] } }
}
const status = res.response.data.statuses[0]
console.log('order status', JSON.stringify(status))
if (!status || !('resting' in status)) {
  console.log('S1 FAIL: stop did not rest')
  process.exit(2)
}
const oid = status.resting.oid

const after = await hl.fetchState()
const seen = after.openOrders.find(o => o.oid === oid)
console.log('read back', seen ? JSON.stringify(seen) : 'NOT FOUND')

const cancel = { type: 'cancel' as const, cancels: [{ a: target.asset, o: oid }] }
const cres = await gate.submit(ticket, cancel, { state: after, now: Date.now(), ownCancellable: new Set([oid]) })
console.log('cancel', JSON.stringify(cres))
console.log(seen ? 'S1 PASS' : 'S1 FAIL: order not visible in frontendOpenOrders')
