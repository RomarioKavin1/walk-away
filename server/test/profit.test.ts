import { describe, expect, it } from 'vitest'
import { entryOffer, PING_COOLDOWN_MS, ProfitWatch, RESET_PROFIT_PCT } from '../src/profit.ts'
import { assess } from '../src/risk.ts'
import { roundStopSafe } from '../src/stops.ts'
import type { OpenOrder, Position, VenueState } from '../src/types.ts'
import { state } from './fixtures.ts'

// ETH long 2.4 from 1659.9, now 1698 (+2.3%), stop at 1643.3 (below entry).
const ethUp: Position = { coin: 'ETH', asset: 4, szi: 2.4, entryPx: 1659.9, markPx: 1698, liquidationPx: 1500, szDecimals: 4, leverage: { type: 'cross', value: 10 } }
const stopAt = (px: number, over: Partial<OpenOrder> = {}): OpenOrder => ({ oid: 11, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: px, ...over })
const s = (positions: Position[], orders: OpenOrder[]): VenueState => state({ positions, openOrders: orders })
const offerFor = (st: VenueState, min?: number) => entryOffer(assess(st).positions[0]!, st, min)
const risks = (st: VenueState) => assess(st).positions

describe('entryOffer', () => {
  it('offers to move a losing stop to entry when in profit', () => {
    const o = offerFor(s([ethUp], [stopAt(1643.3)]))!
    expect(o.entryStop.triggerPx).toBe(1659.9)
    expect(o.entryStop.order).toMatchObject({ a: 4, b: false, s: '2.4', r: true })
    expect(o.pnlAtStopNow).toBeCloseTo((1643.3 - 1659.9) * 2.4, 6)
    expect(o.riskAfter).toBeCloseTo((1698 - 1659.9) * 2.4, 6)
    expect(o.pnlAfter).toBeCloseTo(0, 6)
    expect(o.replacedOids).toEqual([11])
  })
  it('no offer when uncovered, under 1% profit, or the stop is already at/after entry', () => {
    expect(offerFor(s([ethUp], []))).toBeNull()
    expect(offerFor(s([{ ...ethUp, markPx: 1670 }], [stopAt(1643.3)]))).toBeNull() // +0.6%
    expect(offerFor(s([ethUp], [stopAt(1659.9)]))).toBeNull()
    expect(offerFor(s([ethUp], [stopAt(1670)]))).toBeNull()
  })
  it('an existing offer stays valid down to 0.5% (review B1)', () => {
    const dip = s([{ ...ethUp, markPx: 1673 }], [stopAt(1643.3)]) // +0.8%
    expect(offerFor(dip)).toBeNull()
    expect(offerFor(dip, RESET_PROFIT_PCT)).not.toBeNull()
  })
  it('staggered stops are valued stop by stop; better stops are kept (review B2)', () => {
    // Long 7.2 from 1725, mark 1800: 2.4 @ 1750 (+$60 vs entry), 4.8 @ 1720 (-$24): net +$36 → no offer.
    const big: Position = { ...ethUp, szi: 7.2, entryPx: 1725, markPx: 1800, liquidationPx: 1500 }
    expect(offerFor(s([big], [stopAt(1750, { oid: 1, sz: 2.4 }), stopAt(1720, { oid: 2, sz: 4.8 })]))).toBeNull()
    // 2.4 @ 1750 (+$60), 4.8 @ 1700 (-$120): net -$60 → offer; only stop 2 is replaced; after = +$60.
    const o = offerFor(s([big], [stopAt(1750, { oid: 1, sz: 2.4 }), stopAt(1700, { oid: 2, sz: 4.8 })]))!
    expect(o.pnlAtStopNow).toBeCloseTo(60 - 120, 6)
    expect(o.replacedOids).toEqual([2])
    expect(o.pnlAfter).toBeCloseTo(60, 6)
  })
  it('an off-tick entry rounds to the safe side, so "stop at entry" never loses (review S1)', () => {
    expect(roundStopSafe(1690.33, 4, true)).toBe(1690.4)
    expect(roundStopSafe(1690.33, 4, false)).toBe(1690.3)
    // >= 100,000: integers are valid, 5 significant figures round to tens; never round to the losing side.
    expect(roundStopSafe(104532.7, 5, true)).toBeGreaterThanOrEqual(104532.7)
    expect(roundStopSafe(104532.7, 5, false)).toBeLessThanOrEqual(104532.7)
    for (const px of [0.0123456, 1.23456, 99.9999, 9999.99, 99999.5, 100000.5, 123456.78]) {
      for (const d of [0, 2, 4, 5]) {
        expect(roundStopSafe(px, d, true)).toBeGreaterThanOrEqual(px - 1e-12)
        expect(roundStopSafe(px, d, false)).toBeLessThanOrEqual(px + 1e-12)
      }
    }
    const off: Position = { ...ethUp, entryPx: 1690.33, markPx: 1720 }
    const o = offerFor(s([off], [stopAt(1650)]))!
    expect(o.entryStop.triggerPx).toBeGreaterThanOrEqual(1690.33)
    // Once a stop sits at the rounded entry, there is no offer any more.
    expect(offerFor(s([off], [stopAt(o.entryStop.triggerPx)]))).toBeNull()
  })
  it('works for shorts', () => {
    const short: Position = { coin: 'SOL', asset: 0, szi: -30, entryPx: 72, markPx: 70, liquidationPx: 85, szDecimals: 2 }
    const o = offerFor(s([short], [{ oid: 3, coin: 'SOL', side: 'B', sz: 30, reduceOnly: true, isTrigger: true, triggerPx: 73.5 }]))!
    expect(o.entryStop.triggerPx).toBe(72)
    expect(o.entryStop.order.b).toBe(true)
  })
})

describe('ProfitWatch', () => {
  const up = s([ethUp], [stopAt(1643.3)])
  it('pings once; the card survives a dip; resets below 0.5%; re-pings only after the cooldown (review S2)', () => {
    const w = new ProfitWatch()
    let t = 1e12
    expect(w.update(risks(up), up, t)).toHaveLength(1)
    expect(w.cards()).toEqual(['ETH'])
    const dip = s([{ ...ethUp, markPx: 1673 }], [stopAt(1643.3)])
    w.update(risks(dip), dip, (t += 1000))
    expect(w.cards()).toEqual(['ETH']) // B1: still offered at +0.8%
    const low = s([{ ...ethUp, markPx: 1662 }], [stopAt(1643.3)])
    w.update(risks(low), low, (t += 1000))
    expect(w.cards()).toEqual([])
    expect(w.update(risks(up), up, (t += 1000))).toHaveLength(0) // offered again, but cooldown: no ping
    expect(w.cards()).toEqual(['ETH'])
    w.update(risks(low), low, (t += 1000))
    expect(w.update(risks(up), up, t + PING_COOLDOWN_MS)).toHaveLength(1)
  })
  it('the cooldown survives a restart (shared lastPing map)', () => {
    const pings = new Map<string, number>()
    new ProfitWatch(pings).update(risks(up), up, 1e12)
    expect(new ProfitWatch(pings).update(risks(up), up, 1e12 + 1000)).toHaveLength(0)
  })
  it('dismiss hides the card until the offer resets', () => {
    const w = new ProfitWatch()
    w.update(risks(up), up, 1e12)
    w.dismiss('ETH')
    expect(w.cards()).toEqual([])
    const moved = s([ethUp], [stopAt(1659.9)])
    w.update(risks(moved), moved, 1e12 + 1)
    w.update(risks(up), up, 1e12 + 2 + PING_COOLDOWN_MS)
    expect(w.cards()).toEqual(['ETH'])
  })
})
