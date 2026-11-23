import { describe, expect, it } from 'vitest'
import { check, Gate, GateRefusal, RateLimiter, addsExposure, type GateContext } from '../src/gate.ts'
import type { GateAction, VenueState, WireOrder } from '../src/types.ts'
import { assertTestnetUrl } from '../src/config.ts'

const NOW = 1_800_000_000_000

// ETH long 2.4 @ 1690, mark 1676.8, liq 1572.8. SOL short 30 @ 70, mark 69.6, liq 80.
const state = (over: Partial<VenueState> = {}): VenueState => ({
  fetchedAt: NOW - 500,
  venueTime: NOW - 600,
  positions: [
    { coin: 'ETH', asset: 4, szi: 2.4, entryPx: 1690, markPx: 1676.8, liquidationPx: 1572.8, szDecimals: 4 },
    { coin: 'SOL', asset: 0, szi: -30, entryPx: 70, markPx: 69.6, liquidationPx: 80, szDecimals: 2 },
  ],
  openOrders: [
    { oid: 101, coin: 'ETH', side: 'B', sz: 1, reduceOnly: false, isTrigger: false }, // adds to the long
    { oid: 102, coin: 'ETH', side: 'A', sz: 1.2, reduceOnly: true, isTrigger: true, triggerPx: 1800 }, // user's TP
    { oid: 103, coin: 'SOL', side: 'B', sz: 30, reduceOnly: true, isTrigger: true, triggerPx: 72 }, // user's stop
    { oid: 104, coin: 'BTC', side: 'B', sz: 0.01, reduceOnly: false, isTrigger: false }, // opens new
    { oid: 105, coin: 'ETH', side: 'A', sz: 0.5, reduceOnly: false, isTrigger: false }, // non-RO sell vs long: reduces
  ],
  ...over,
})

const ctx = (over: Partial<GateContext> = {}): GateContext => ({ state: state(), now: NOW, ownCancellable: new Set(), ...over })

const stop = (o: Partial<WireOrder> = {}, triggerPx = '1643.3'): WireOrder => ({
  a: 4, b: false, p: '1479', s: '2.4', r: true,
  t: { trigger: { isMarket: true, triggerPx, tpsl: 'sl' } },
  ...o,
})
const orderAction = (...orders: WireOrder[]): GateAction => ({ type: 'order', orders, grouping: 'na' })

const refusedBy = (rule: string, fn: () => void) => {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(GateRefusal)
    expect((e as GateRefusal).rule).toBe(rule)
    return
  }
  throw new Error(`expected refusal by rule ${rule}`)
}

describe('gate: allowed', () => {
  it('a reduce-only stop on a long, between liq and mark', () => {
    expect(() => check(orderAction(stop()), ctx())).not.toThrow()
  })
  it('a stop on a short above mark, below liq', () => {
    expect(() => check(orderAction(stop({ a: 0, b: true, s: '30', p: '84' }, '71')), ctx())).not.toThrow()
  })
  it('a reduce-only IOC close of half', () => {
    expect(() => check(orderAction({ a: 4, b: false, p: '1643.3', s: '1.2', r: true, t: { limit: { tif: 'Ioc' } } }), ctx())).not.toThrow()
  })
  it('cancelling an order that adds exposure, or opens a new position', () => {
    expect(() => check({ type: 'cancel', cancels: [{ a: 4, o: 101 }, { a: 3, o: 104 }] }, ctx())).not.toThrow()
  })
  it('cancelling a stop Walk-Away placed (undo)', () => {
    expect(() => check({ type: 'cancel', cancels: [{ a: 0, o: 103 }] }, ctx({ ownCancellable: new Set([103]) }))).not.toThrow()
  })
})

describe('gate: refusals', () => {
  it('rule 2: any action type other than order/cancel', () => {
    for (const type of ['withdraw3', 'usdSend', 'updateLeverage', 'approveAgent', 'approveBuilderFee']) {
      refusedBy('2-type', () => check({ type } as unknown as GateAction, ctx()))
    }
  })
  it('rule 3: an order that is not reduce-only', () => {
    refusedBy('3-reduce-only', () => check(orderAction(stop({ r: false })), ctx()))
  })
  it('rule 4: an order on the same side as the position', () => {
    refusedBy('4-side', () => check(orderAction(stop({ b: true }, '1600')), ctx()))
  })
  it('rule 4: a size bigger than the position, also summed across orders', () => {
    refusedBy('4-size', () => check(orderAction(stop({ s: '2.5' })), ctx()))
    refusedBy('4-size', () => check(orderAction(stop({ s: '1.5' }), stop({ s: '1.5' })), ctx()))
  })
  it('rule 4: a close priced more than 5% from mark', () => {
    refusedBy('4-close', () => check(orderAction({ a: 4, b: false, p: '1500', s: '1', r: true, t: { limit: { tif: 'Ioc' } } }), ctx()))
  })
  it('rule 4: a resting (GTC) limit close', () => {
    refusedBy('4-close', () => check(orderAction({ a: 4, b: false, p: '1670', s: '1', r: true, t: { limit: { tif: 'Gtc' } } }), ctx()))
  })
  it('rule 5: an order on a coin with no position', () => {
    refusedBy('5-no-position', () => check(orderAction(stop({ a: 3 })), ctx()))
  })
  it('rule 6: a stop on the profit side of mark (a TP in disguise)', () => {
    refusedBy('6-stop', () => check(orderAction(stop({}, '1700')), ctx()))
  })
  it('rule 6: a stop beyond liquidation', () => {
    refusedBy('6-stop', () => check(orderAction(stop({}, '1500')), ctx()))
  })
  it('rule 6: a take-profit trigger', () => {
    const tp = stop()
    tp.t = { trigger: { isMarket: true, triggerPx: '1643.3', tpsl: 'tp' } }
    refusedBy('6-stop', () => check(orderAction(tp), ctx()))
  })
  it("rule 7: cancelling the user's own stop or take-profit", () => {
    refusedBy('7-cancel', () => check({ type: 'cancel', cancels: [{ a: 0, o: 103 }] }, ctx()))
    refusedBy('7-cancel', () => check({ type: 'cancel', cancels: [{ a: 4, o: 102 }] }, ctx()))
  })
  it('rule 7: cancelling a non-reduce-only order that would reduce the position', () => {
    refusedBy('7-cancel', () => check({ type: 'cancel', cancels: [{ a: 4, o: 105 }] }, ctx()))
  })
  it('rule 7: cancelling an order that is not open', () => {
    refusedBy('7-cancel', () => check({ type: 'cancel', cancels: [{ a: 4, o: 999 }] }, ctx()))
  })
  it('rule 9: state older than 3 s', () => {
    refusedBy('9-stale', () => check(orderAction(stop()), ctx({ state: state({ fetchedAt: NOW - 3_001 }) })))
  })
  it('rule 12: the limiter refuses a seventh hold inside a minute', () => {
    const rl = new RateLimiter()
    for (let i = 0; i < 6; i++) rl.take('dev1', NOW + i)
    refusedBy('12-rate', () => rl.take('dev1', NOW + 10))
    expect(() => rl.take('dev2', NOW + 10)).not.toThrow()
    expect(() => rl.take('dev1', NOW + 60_001)).not.toThrow()
  })
})

describe('gate: sender', () => {
  it('never calls the sender when the check fails', async () => {
    let sent = 0
    const gate = new Gate(async () => { sent++ })
    const t = gate.hold('d', NOW)
    await expect(gate.submit(t, orderAction(stop({ r: false })), ctx())).rejects.toBeInstanceOf(GateRefusal)
    expect(sent).toBe(0)
    await gate.submit(t, orderAction(stop()), ctx())
    expect(sent).toBe(1)
  })
  it('counts holds, not orders: one hold may place many stops', async () => {
    const gate = new Gate(async () => {})
    const t = gate.hold('d', NOW)
    for (let i = 0; i < 8; i++) await gate.submit(t, orderAction(stop({ s: '0.1' })), ctx())
  })
  it('refuses a seventh hold in a minute, forged tickets, and expired tickets', async () => {
    const gate = new Gate(async () => {})
    for (let i = 0; i < 6; i++) gate.hold('d', NOW + i)
    refusedBy('12-rate', () => gate.hold('d', NOW + 10))
    await expect(gate.submit({ device: 'd', issuedAt: NOW }, orderAction(stop()), ctx())).rejects.toMatchObject({ rule: '12-ticket' })
    const t = new Gate(async () => {}).hold('d', NOW - 31_000)
    await expect(new Gate(async () => {}).submit(t, orderAction(stop()), ctx())).rejects.toMatchObject({ rule: '12-ticket' })
  })
})

describe('addsExposure', () => {
  it('classifies resting orders', () => {
    const s = state()
    const byId = (id: number) => s.openOrders.find(o => o.oid === id)!
    expect(addsExposure(byId(101), s)).toBe(true)
    expect(addsExposure(byId(102), s)).toBe(false)
    expect(addsExposure(byId(104), s)).toBe(true)
    expect(addsExposure(byId(105), s)).toBe(false)
  })
})

describe('rule 1: boot refuses non-testnet venues', () => {
  it('accepts the Hyperliquid testnet over https only', () => {
    expect(() => assertTestnetUrl('https://api.hyperliquid-testnet.xyz')).not.toThrow()
    expect(() => assertTestnetUrl('http://api.hyperliquid-testnet.xyz')).toThrow(/https/)
  })
  it('refuses mainnet and lookalikes', () => {
    for (const u of ['https://api.hyperliquid.xyz', 'https://api.hyperliquid-testnet.xyz.evil.com', 'http://localhost:1', 'nonsense']) {
      expect(() => assertTestnetUrl(u)).toThrow()
    }
  })
})
