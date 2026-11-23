import { describe, expect, it } from 'vitest'
import { buildStop, coverage, hasStop } from '../src/stops.ts'
import { check } from '../src/gate.ts'
import type { OpenOrder, Position } from '../src/types.ts'

const eth: Position = { coin: 'ETH', asset: 4, szi: 2.4, entryPx: 1690, markPx: 1676.8, liquidationPx: 1572.8, szDecimals: 4 }
const sol: Position = { coin: 'SOL', asset: 0, szi: -30, entryPx: 70, markPx: 69.6, liquidationPx: 80, szDecimals: 2 }
const state = (positions: Position[]) => ({ fetchedAt: 0, venueTime: 0, positions, openOrders: [] })

describe('buildStop', () => {
  it('places a 2% stop below mark for a long and passes the gate', () => {
    const { order, triggerPx } = buildStop(eth, 0.02)
    expect(triggerPx).toBe(1643.3)
    expect(order).toMatchObject({ a: 4, b: false, s: '2.4', r: true })
    expect(() => check({ type: 'order', orders: [order], grouping: 'na' }, { state: state([eth]), now: 0, ownCancellable: new Set() })).not.toThrow()
  })
  it('places a stop above mark for a short', () => {
    const { order, triggerPx } = buildStop(sol, 0.02)
    expect(triggerPx).toBeGreaterThan(69.6)
    expect(order.b).toBe(true)
    expect(() => check({ type: 'order', orders: [order], grouping: 'na' }, { state: state([sol]), now: 0, ownCancellable: new Set() })).not.toThrow()
  })
  it('clamps to half the liquidation distance when the stop would not fit', () => {
    const tight = { ...eth, liquidationPx: 1650 } // 1.6% away
    const { pct, order } = buildStop(tight, 0.02)
    expect(pct).toBeCloseTo((1676.8 - 1650) / 1676.8 / 2, 6)
    expect(() => check({ type: 'order', orders: [order], grouping: 'na' }, { state: state([tight]), now: 0, ownCancellable: new Set() })).not.toThrow()
  })
})

describe('coverage (review B1)', () => {
  const o = (over: Partial<OpenOrder>): OpenOrder => ({ oid: 1, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1600, ...over })
  it('a full-size reduce-only sell stop between liq and mark covers a long', () => {
    expect(coverage(eth, [o({})])).toMatchObject({ covered: true, stopPx: 1600 })
  })
  it('a take-profit is not cover', () => expect(hasStop(eth, [o({ triggerPx: 1800 })])).toBe(false))
  it('a non-reduce-only trigger is not cover', () => expect(hasStop(eth, [o({ reduceOnly: false })])).toBe(false))
  it('a partial stop is not cover, but its price is reported', () => {
    expect(coverage(eth, [o({ sz: 0.1, triggerPx: 1660 })])).toMatchObject({ covered: false, stopPx: 1660 })
  })
  it('partial stops that add up to the full size do cover', () => {
    expect(hasStop(eth, [o({ sz: 1.2 }), o({ oid: 2, sz: 1.2, triggerPx: 1620 })])).toBe(true)
  })
  it('a wrong-side (buy) trigger on a long is not cover', () => expect(hasStop(eth, [o({ side: 'B', triggerPx: 1500 })])).toBe(false))
  it('split-price cover is valued tranche by tranche, nearest first (review N1)', () => {
    const c = coverage(eth, [o({ sz: 0.1, triggerPx: 1660 }), o({ oid: 2, sz: 2.4, triggerPx: 1600 })])
    expect(c.covered).toBe(true)
    expect(c.stopPx).toBe(1600)
    expect(c.lossToStops).toBeCloseTo(0.1 * (1676.8 - 1660) + 2.3 * (1676.8 - 1600), 6)
  })
  it('a stop beyond liquidation is not cover', () => expect(hasStop(eth, [o({ triggerPx: 1400 })])).toBe(false))
  it('a position TP/SL covers whatever its size field says', () => expect(hasStop(eth, [o({ sz: 0, isPositionTpsl: true })])).toBe(true))
  it('shorts need a buy stop above mark', () => {
    expect(hasStop(sol, [o({ coin: 'SOL', side: 'B', sz: 30, triggerPx: 72 })])).toBe(true)
    expect(hasStop(sol, [o({ coin: 'SOL', side: 'A', sz: 30, triggerPx: 72 })])).toBe(false)
  })
})
