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

// ── --fire: verify that a TRIGGERED stop's fills carry the stop's oid (review S5; the stop-filled alert relies on it).
// Places a stop 0.15% from mark, waits up to 3 minutes for it to fire, then prints the fill oids next to the stop oid.
// WARNING: this closes the position on testnet when the stop fires.
if (args.includes('--fire')) {
  const { SubscriptionClient, WebSocketTransport } = await import('@nktkas/hyperliquid')
  const s2 = await hl.fetchState()
  const pos = s2.positions.find(p => p.coin === target.coin)
  if (!pos) process.exit(0)
  const near = buildStop(pos, 0.0015)
  const ws = new WebSocketTransport({ isTestnet: true })
  const subs = new SubscriptionClient({ transport: ws })
  const fills: { oid: number; tid: number; sz: string; px: string; dir: string }[] = []
  await subs.userFills({ user: cfg.masterAddress }, e => {
    if (!e.isSnapshot) fills.push(...e.fills.filter(f => f.coin === pos.coin).map(f => ({ oid: f.oid, tid: f.tid, sz: f.sz, px: f.px, dir: f.dir })))
  })
  const t2 = gate.hold('spike-fire', Date.now())
  const r2 = (await gate.submit(t2, { type: 'order', orders: [near.order], grouping: 'na' }, { state: s2, now: Date.now(), ownCancellable: new Set() })) as {
    response: { data: { statuses: unknown[] } }
  }
  console.log(`near stop at ${near.triggerPx}:`, JSON.stringify(r2.response.data.statuses[0]))
  const stopOid = (r2.response.data.statuses[0] as { resting?: { oid: number } }).resting?.oid
  const deadline = Date.now() + 180_000
  while (Date.now() < deadline && fills.length === 0) await new Promise(r => setTimeout(r, 2_000))
  await new Promise(r => setTimeout(r, 3_000))
  console.log('stop oid', stopOid, 'fills', JSON.stringify(fills))
  console.log(fills.length === 0 ? 'S5 INCONCLUSIVE: did not fire within 3 min' : fills.every(f => f.oid === stopOid) ? 'S5 PASS: fills carry the stop oid' : 'S5 FAIL: fill oid differs from the stop oid')
  await ws.close()
  process.exit(0)
}
