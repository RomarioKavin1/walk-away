import { describe, expect, it } from 'vitest'
import { StopWatch, type StopFilled } from '../src/fills.ts'
import { state } from './fixtures.ts'

const wait = (ms: number) => new Promise(r => setTimeout(r, ms))

describe('StopWatch', () => {
  it('alerts on fills of known stops only, grouping partial fills', async () => {
    const got: StopFilled[] = []
    const w = new StopWatch(s => got.push(s), Date.now, 20)
    w.observe(state()) // knows the BTC stop, oid 7
    w.ingest([{ coin: 'ETH', px: 1700, sz: 1, oid: 99, closedPnl: 5, time: 0 }]) // not a stop
    w.ingest([{ coin: 'BTC', px: 60100, sz: 0.02, oid: 7, closedPnl: -10, time: 0 }])
    w.ingest([{ coin: 'BTC', px: 60000, sz: 0.03, oid: 7, closedPnl: -20, time: 0 }])
    await wait(40)
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ coin: 'BTC', closedPnl: -30, triggerPx: 60000 })
    expect(got[0]!.sz).toBeCloseTo(0.05, 9)
    expect(got[0]!.avgPx).toBeCloseTo((60100 * 0.02 + 60000 * 0.03) / 0.05, 6)
  })
  it('knows a stop it just placed before the next snapshot', async () => {
    const got: StopFilled[] = []
    const w = new StopWatch(s => got.push(s), Date.now, 10)
    w.remember(555, 'ETH', 1643.6)
    w.ingest([{ coin: 'ETH', px: 1640, sz: 2.4, oid: 555, closedPnl: -120, time: 0 }])
    await wait(25)
    expect(got[0]).toMatchObject({ coin: 'ETH', triggerPx: 1643.6 })
  })
  it('ignores non-reduce-only triggers and plain limits', async () => {
    const got: StopFilled[] = []
    const w = new StopWatch(s => got.push(s), Date.now, 10)
    w.observe(state({ openOrders: [
      { oid: 1, coin: 'ETH', side: 'B', sz: 1, reduceOnly: false, isTrigger: true, triggerPx: 1800 },
      { oid: 2, coin: 'ETH', side: 'B', sz: 1, reduceOnly: false, isTrigger: false },
    ] }))
    w.ingest([{ coin: 'ETH', px: 1, sz: 1, oid: 1, closedPnl: 0, time: 0 }, { coin: 'ETH', px: 1, sz: 1, oid: 2, closedPnl: 0, time: 0 }])
    await wait(25)
    expect(got).toHaveLength(0)
  })
})
