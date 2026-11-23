import { describe, expect, it } from 'vitest'
import { entryOffer, ProfitWatch } from '../src/profit.ts'
import { assess } from '../src/risk.ts'
import type { OpenOrder, Position, VenueState } from '../src/types.ts'
import { state } from './fixtures.ts'

// ETH long 2.4 from 1659.9, now 1698 (+2.3%), Walk-Away stop at 1643.3 (below entry).
const ethUp: Position = { coin: 'ETH', asset: 4, szi: 2.4, entryPx: 1659.9, markPx: 1698, liquidationPx: 1500, szDecimals: 4, leverage: { type: 'cross', value: 10 } }
const stopAt = (px: number, over: Partial<OpenOrder> = {}): OpenOrder => ({ oid: 11, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: px, ...over })
const s = (positions: Position[], orders: OpenOrder[]): VenueState => state({ positions, openOrders: orders })
const offerFor = (st: VenueState) => entryOffer(assess(st).positions[0]!, st)

describe('entryOffer', () => {
  it('offers to move a losing stop to entry when in profit', () => {
    const o = offerFor(s([ethUp], [stopAt(1643.3)]))!
    expect(o.entryStop.triggerPx).toBe(1659.9)
    expect(o.entryStop.order).toMatchObject({ a: 4, b: false, s: '2.4', r: true })
    expect(o.profitUsd).toBeCloseTo((1698 - 1659.9) * 2.4, 6)
    expect(o.pnlAtStopNow).toBeCloseTo((1643.3 - 1659.9) * 2.4, 6)
  })
  it('no offer when uncovered, under 1% profit, or the stop is already at/after entry', () => {
    expect(offerFor(s([ethUp], []))).toBeNull()
    expect(offerFor(s([{ ...ethUp, markPx: 1670 }], [stopAt(1643.3)]))).toBeNull() // +0.6%
    expect(offerFor(s([ethUp], [stopAt(1659.9)]))).toBeNull()
    expect(offerFor(s([ethUp], [stopAt(1670)]))).toBeNull()
  })
  it('works for shorts', () => {
    const short: Position = { coin: 'SOL', asset: 0, szi: -30, entryPx: 72, markPx: 70, liquidationPx: 85, szDecimals: 2 }
    const o = offerFor(s([short], [{ oid: 3, coin: 'SOL', side: 'B', sz: 30, reduceOnly: true, isTrigger: true, triggerPx: 73.5 }]))!
    expect(o.entryStop.triggerPx).toBe(72)
    expect(o.entryStop.order.b).toBe(true)
  })
})

describe('ProfitWatch', () => {
  it('pings once, and again only after a clear reset (hysteresis)', () => {
    const w = new ProfitWatch()
    const up = s([ethUp], [stopAt(1643.3)])
    expect(w.update(assess(up).positions, up)).toHaveLength(1)
    expect(w.update(assess(up).positions, up)).toHaveLength(0)
    // Dips to +0.8%: offer no longer applies, but no reset yet (above 0.5%).
    const dip = s([{ ...ethUp, markPx: 1673 }], [stopAt(1643.3)])
    expect(w.update(assess(dip).positions, dip)).toHaveLength(0)
    expect(w.update(assess(up).positions, up)).toHaveLength(0)
    // Falls below +0.5%: reset; the next rise pings again.
    const low = s([{ ...ethUp, markPx: 1662 }], [stopAt(1643.3)])
    w.update(assess(low).positions, low)
    expect(w.update(assess(up).positions, up)).toHaveLength(1)
  })
  it('resets when the stop has been moved to entry', () => {
    const w = new ProfitWatch()
    const up = s([ethUp], [stopAt(1643.3)])
    w.update(assess(up).positions, up)
    const moved = s([ethUp], [stopAt(1659.9)])
    w.update(assess(moved).positions, moved)
    expect(w.update(assess(up).positions, up)).toHaveLength(1)
  })
})
