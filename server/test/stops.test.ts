import { describe, expect, it } from 'vitest'
import { buildStop, hasStop } from '../src/stops.ts'
import { check } from '../src/gate.ts'
import type { Position } from '../src/types.ts'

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

describe('hasStop', () => {
  it('only counts reduce-only triggers on the loss side', () => {
    expect(hasStop(eth, [{ coin: 'ETH', reduceOnly: true, isTrigger: true, triggerPx: 1600 }])).toBe(true)
    expect(hasStop(eth, [{ coin: 'ETH', reduceOnly: true, isTrigger: true, triggerPx: 1800 }])).toBe(false) // a TP
    expect(hasStop(eth, [{ coin: 'ETH', reduceOnly: false, isTrigger: true, triggerPx: 1600 }])).toBe(false)
  })
})
