import { describe, expect, it } from 'vitest'
import { assess } from '../src/risk.ts'
import { btc, eth, sol, state } from './fixtures.ts'

describe('assess', () => {
  const a = assess(state())
  it('counts uncovered positions and puts them first', () => {
    expect(a.uncovered).toBe(2)
    expect(a.positions.map(r => r.covered)).toEqual([false, false, true])
  })
  it('covered position risk is loss from mark to its stop', () => {
    const b = a.positions.find(r => r.pos.coin === 'BTC')!
    expect(b.stopPx).toBe(60000)
    expect(b.lossNow).toBeCloseTo(0.05 * (61376 - 60000), 6)
    expect(b.lossAfter).toBe(b.lossNow)
  })
  it('uncovered risk now runs to liquidation; after runs to the planned 2% stop', () => {
    const e = a.positions.find(r => r.pos.coin === 'ETH')!
    expect(e.lossNow).toBeCloseTo(2.4 * (1676.8 - 1572.8), 6)
    expect(e.lossAfter).toBeCloseTo(2.4 * (1676.8 - 1643.3), 6)
    expect(e.planned?.order.r).toBe(true)
  })
  it('worst case after one hold is smaller than now', () => {
    expect(a.worstAfter).toBeLessThan(a.worstNow)
  })
  it('caps the worst case at account value', () => {
    expect(assess(state({ accountValue: 100 })).worstNow).toBe(100)
  })
  it('with no liquidation price an uncovered long risks its notional', () => {
    const r = assess(state({ positions: [btc], openOrders: [] })).positions[0]!
    expect(r.lossNow).toBeCloseTo(0.05 * 61376, 6)
  })
  it('a take-profit does not count as cover', () => {
    const r = assess(state({ positions: [eth], openOrders: [{ oid: 1, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1800 }] }))
    expect(r.uncovered).toBe(1)
  })
  it('flat account', () => {
    expect(assess(state({ positions: [] }))).toMatchObject({ uncovered: 0, worstNow: 0, worstAfter: 0 })
  })
  it('a short with no liquidation price is a ceiling', () => {
    const a = assess(state({ positions: [{ ...sol, liquidationPx: null }], openOrders: [] }))
    expect(a.worstNowIsCeiling).toBe(true)
  })
  it('a stop the gate would refuse is never offered (review S5)', () => {
    // Coarse tick: mark 0.16 with 5 size decimals allows 1 price decimal, so a 2% stop rounds to 0.2 (above mark).
    const coarse = { ...eth, coin: 'X', markPx: 0.16, liquidationPx: 0.1, szDecimals: 5 }
    const r = assess(state({ positions: [coarse], openOrders: [] }))
    expect(r.plannable).toBe(0)
    expect(r.positions[0]!.planned).toBeNull()
  })
  it('the account cap also bounds the after number', () => {
    expect(assess(state({ accountValue: 50 })).worstAfter).toBeLessThanOrEqual(50)
  })
})
