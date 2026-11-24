// Spike S5 follow-up: wait for a resting stop (by oid) to trigger, then check its fills carry that oid (REST userFills).
//   npm run spike:watch -- <oid> [minutes]
import { HttpTransport, InfoClient } from '@nktkas/hyperliquid'
import { loadConfig } from '../src/config.ts'

const oid = Number(process.argv[2])
const minutes = Number(process.argv[3] ?? 20)
if (!oid) throw new Error('usage: spike:watch -- <oid> [minutes]')
const cfg = loadConfig()
const info = new InfoClient({ transport: new HttpTransport({ isTestnet: true, apiUrl: cfg.venueUrl }) })
const since = Date.now() - 60 * 60_000
const deadline = Date.now() + minutes * 60_000
while (Date.now() < deadline) {
  const open = await info.frontendOpenOrders({ user: cfg.masterAddress })
  if (!open.some(o => o.oid === oid)) {
    await new Promise(r => setTimeout(r, 3_000))
    const fills = (await info.userFillsByTime({ user: cfg.masterAddress, startTime: since })).filter(f => f.time > since)
    const mine = fills.filter(f => f.oid === oid)
    const recent = fills.slice(-5).map(f => ({ oid: f.oid, tid: f.tid, coin: f.coin, dir: f.dir, sz: f.sz, px: f.px, time: new Date(f.time).toISOString() }))
    console.log('stop', oid, 'left the book. recent fills:', JSON.stringify(recent, null, 1))
    console.log(mine.length ? `S5 PASS: ${mine.length} fill(s) carry the stop oid` : 'S5 FAIL or CANCELLED: no fill with the stop oid')
    process.exit(0)
  }
  await new Promise(r => setTimeout(r, 5_000))
}
console.log('S5 INCONCLUSIVE: still resting after', minutes, 'min')
