import { describe, expect, it } from 'vitest'
import { accepted, Service, shortError, type VenuePort } from '../src/service.ts'
import { nullNotifier } from '../src/telegram.ts'
import { Store } from '../src/store.ts'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Position } from '../src/types.ts'
import { eth, sol } from './fixtures.ts'
import type { GateAction, VenueState } from '../src/types.ts'
import { NOW, state } from './fixtures.ts'

function fakeVenue(s: () => VenueState, canSign = true) {
  const sent: GateAction[] = []
  let oid = 100
  const venue: VenuePort = {
    canSign,
    fetchState: async () => ({ ...s(), fetchedAt: clock.now }),
    sender: async a => {
      sent.push(a)
      return { response: { data: { statuses: [{ resting: { oid: oid++ } }] } } }
    },
  }
  return { venue, sent }
}
const clock = { now: NOW }

describe('service: hold → stops', () => {
  it('places one reduce-only stop per uncovered position, one action each', async () => {
    const { venue, sent } = fakeVenue(() => state())
    const svc = new Service(venue, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    const r = await svc.commit('lens', intentId)
    expect(r.ok).toBe(true)
    expect(r.lines[0]).toMatch(/^PLACED 2 STOPS/)
    expect(sent).toHaveLength(2)
    for (const a of sent) {
      expect(a.type).toBe('order')
      if (a.type === 'order') expect(a.orders.every(o => o.r === true)).toBe(true)
    }
  })
  it('a tap-speed commit sends nothing', async () => {
    const { venue, sent } = fakeVenue(() => state())
    const svc = new Service(venue, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 200
    const r = await svc.commit('lens', intentId)
    expect(r.ok).toBe(false)
    expect(sent).toHaveLength(0)
  })
  it('read-only mode sends nothing', async () => {
    const { venue, sent } = fakeVenue(() => state(), false)
    const svc = new Service(venue, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    expect((await svc.commit('lens', intentId)).lines[0]).toMatch(/READ-ONLY/)
    expect(sent).toHaveLength(0)
  })
  it('exchange unreachable at commit sends nothing', async () => {
    const { venue, sent } = fakeVenue(() => { throw new Error('down') })
    const svc = new Service(venue, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    expect((await svc.commit('lens', intentId)).lines[0]).toMatch(/can't reach/)
    expect(sent).toHaveLength(0)
  })
  it('a venue error on one stop is reported and does not block the others', async () => {
    const { venue, sent } = fakeVenue(() => state())
    let n = 0
    const v2: VenuePort = { ...venue, sender: async a => (n++ === 0 ? { response: { data: { statuses: [{ error: 'Invalid TP/SL price' }] } } } : venue.sender(a)) }
    const svc = new Service(v2, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    const r = await svc.commit('lens', intentId)
    expect(r.ok).toBe(false)
    expect(r.lines[0]).toMatch(/PLACED 1 STOP /)
    expect(r.lines[1]).toMatch(/^FAILED/)
    expect(sent).toHaveLength(1)
  })
  it('counts documented accepted statuses only (review B3)', () => {
    expect(accepted('waitingForTrigger')).toBe(true)
    expect(accepted({ resting: { oid: 1 } })).toBe(true)
    expect(accepted({ filled: { oid: 1, totalSz: '1', avgPx: '1' } })).toBe(true)
    expect(accepted({ error: 'x' })).toBe(false)
    expect(accepted(undefined)).toBe(false)
    expect(accepted('somethingNew')).toBe(false)
    expect(shortError(new Error('Order 0: Invalid TP/SL price'))).toBe('Invalid TP/SL price')
  })
  it('a "waitingForTrigger" status is reported as placed', async () => {
    const { venue } = fakeVenue(() => state())
    const v2: VenuePort = { ...venue, sender: async () => ({ response: { data: { statuses: ['waitingForTrigger'] } } }) }
    const svc = new Service(v2, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    expect((await svc.commit('lens', intentId)).lines[0]).toMatch(/^PLACED 2 STOPS/)
  })
  it('an unknown response shape is NOT reported as placed', async () => {
    const { venue } = fakeVenue(() => state())
    const v2: VenuePort = { ...venue, sender: async () => ({ weird: true }) }
    const svc = new Service(v2, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    const r = await svc.commit('lens', intentId)
    expect(r.ok).toBe(false)
    expect(r.lines[0]).toBe('NO STOPS PLACED')
  })
  it('a slow venue with many positions still places every stop (review S1)', async () => {
    const many: Position[] = Array.from({ length: 6 }, (_, i) => ({ ...eth, coin: `C${i}`, asset: 20 + i }))
    const { venue, sent } = fakeVenue(() => state({ positions: many, openOrders: [] }))
    // Each order takes 1.1 s of server clock.
    const v2: VenuePort = { ...venue, sender: async a => { clock.now += 1100; return venue.sender(a) } }
    const svc = new Service(v2, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    const r = await svc.commit('lens', intentId)
    expect(r.ok).toBe(true)
    expect(sent).toHaveLength(6)
  })
  it('one hold may place more than six stops, and repeat holds work (review S2)', async () => {
    const many: Position[] = Array.from({ length: 8 }, (_, i) => ({ ...eth, coin: `C${i}`, asset: 20 + i }))
    const { venue, sent } = fakeVenue(() => state({ positions: many, openOrders: [] }))
    const svc = new Service(venue, () => clock.now)
    for (let k = 0; k < 3; k++) {
      const { intentId } = svc.prepare('lens', { kind: 'protect' })
      clock.now += 1500
      expect((await svc.commit('lens', intentId)).ok).toBe(true)
    }
    expect(sent).toHaveLength(24)
  })
  it("never says ALL COVERED while a position is still uncovered (correctness review #1)", async () => {
    // Telegram asked about SOL; by Confirm only ETH is open and uncovered.
    const { venue, sent } = fakeVenue(() => state({ positions: [eth], openOrders: [] }))
    const svc = new Service(venue, () => clock.now)
    const r = await svc.protectRemote('telegram', ['SOL'])
    expect(r.ok).toBe(false)
    expect(r.lines[0]).not.toMatch(/ALL COVERED/)
    expect(r.lines.join(' ')).toMatch(/nothing sent/)
    expect(sent).toHaveLength(0)
  })
  it('a seventh hold inside a minute sends nothing', async () => {
    const { venue, sent } = fakeVenue(() => state({ positions: [eth], openOrders: [] }))
    const svc = new Service(venue, () => clock.now)
    let last
    for (let k = 0; k < 7; k++) {
      const { intentId } = svc.prepare('lens', { kind: 'protect' })
      clock.now += 1300
      last = await svc.commit('lens', intentId)
    }
    expect(last!.lines[0]).toMatch(/too many holds/)
    expect(sent).toHaveLength(6)
  })
  it('adapter-style timestamps: a slow venue still places every stop (review N2)', async () => {
    const many: Position[] = Array.from({ length: 5 }, (_, i) => ({ ...eth, coin: `C${i}`, asset: 20 + i }))
    let ordersAt = clock.now
    const sent: unknown[] = []
    const venue: VenuePort = {
      canSign: true,
      // Like the real adapter: fetchedAt is the older of positions (now) and orders (only refreshed when asked).
      fetchState: async (opts = {}) => {
        if (opts.orders !== false) ordersAt = clock.now
        return { ...state({ positions: many, openOrders: [] }), fetchedAt: Math.min(clock.now, ordersAt) }
      },
      sender: async a => {
        clock.now += 1100
        sent.push(a)
        return { response: { data: { statuses: [{ resting: { oid: 1 } }] } } }
      },
    }
    const svc = new Service(venue, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    const r = await svc.commit('lens', intentId)
    expect(r.lines[0]).toMatch(/^PLACED 5 STOPS/)
    expect(sent).toHaveLength(5)
  })
  it('tells the notifier what was placed, and shows pairing until paired', async () => {
    const calls: unknown[] = []
    let paired = false
    const notifier = { ...nullNotifier,
      pairing: () => (paired ? null : { code: 'K7M2QX', bot: '@b' }),
      stopsPlaced: (p: unknown, f: unknown, w: unknown) => void calls.push({ p, f, w }),
      stopFilled: () => {},
    }
    const { venue } = fakeVenue(() => state())
    const svc = new Service(venue, () => clock.now, notifier)
    expect((await svc.view()).pair?.screen).toBe('pair')
    paired = true
    expect((await svc.view()).pair).toBeUndefined()
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    await svc.commit('lens', intentId)
    expect(calls).toHaveLength(1)
    expect((calls[0] as { p: { coin: string }[] }).p.map(x => x.coin).sort()).toEqual(['ETH', 'SOL'])
  })
  it('the receipt reports what is still uncovered when a stop fails (review B2)', async () => {
    const afters: unknown[] = []
    const notifier = { ...nullNotifier, pairing: () => null, stopsPlaced: (_p: unknown, _f: unknown, a: unknown) => void afters.push(a), stopFilled: () => {} }
    const { venue } = fakeVenue(() => state())
    let n = 0
    const v2: VenuePort = { ...venue, sender: async a => (n++ === 0 ? { response: { data: { statuses: [{ error: 'boom' }] } } } : venue.sender(a)) }
    const svc = new Service(v2, () => clock.now, notifier)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    await svc.commit('lens', intentId)
    // The fake venue does not add stops, so the fresh snapshot still has 2 uncovered positions: the receipt must say so.
    expect(afters[0]).toMatchObject({ uncovered: 2 })
    expect((afters[0] as { worstNow: number }).worstNow).toBeGreaterThan(400)
  })
  it('profit offer: ping + CARD; hold moves the stop to entry, then cancels only Walk-Away\'s old stop', async () => {
    const offers: string[] = []
    const moved: string[] = []
    const notifier = { ...nullNotifier, profitOffer: (o: { coin: string }) => void offers.push(o.coin), stopMoved: (c: string) => void moved.push(c) }
    const pos = { ...eth, entryPx: 1659.9, markPx: 1676.8, liquidationPx: 1500 }
    let orders = [{ oid: 500, coin: 'ETH', side: 'A' as const, sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1643.3 }]
    let mark = 1670 // +0.6%: below the 1% offer line
    const sent: GateAction[] = []
    const venue: VenuePort = {
      canSign: true,
      fetchState: async () => ({ ...state({ positions: [{ ...pos, markPx: mark }], openOrders: orders }), fetchedAt: clock.now }),
      sender: async a => {
        sent.push(a)
        if (a.type === 'order') {
          orders = [...orders, { oid: 900, coin: 'ETH', side: 'A' as const, sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1659.9 }]
          return { response: { data: { statuses: [{ resting: { oid: 900 } }] } } }
        }
        orders = orders.filter(o => !a.cancels.some(c => c.o === o.oid))
        return { response: { data: { statuses: ['success'] } } }
      },
    }
    const svc = new Service(venue, () => clock.now, notifier)
    // Pretend Walk-Away placed stop 500 earlier (protect flow).
    ;(svc as unknown as { ownStops: Set<number> }).ownStops.add(500)
    await svc.refresh(true)
    expect(offers).toEqual([]) // +1.0% not reached yet
    mark = 1698
    await svc.refresh(true)
    expect(offers).toEqual(['ETH'])
    expect((await svc.view()).view?.screen).toBe('card')
    const { intentId } = svc.prepare('lens', { kind: 'move_to_entry', coin: 'ETH' })
    clock.now += 1500
    const r = await svc.commit('lens', intentId)
    expect(r.lines[0]).toBe('STOP MOVED · ETH 1659.9')
    expect(sent[0]).toMatchObject({ type: 'order' })
    expect(sent[1]).toEqual({ type: 'cancel', cancels: [{ a: 4, o: 500 }] }) // stop first, then cancel the old one
    expect(r.lines[1]).toBe('break-even if it fills')
    expect(moved).toEqual(['ETH'])
    expect(orders.map(o => o.oid)).toEqual([900])
    expect((await svc.view()).view?.screen).toBe('check-covered')
  })
  it('a user\'s own stop is never cancelled when moving to entry', async () => {
    const pos = { ...eth, entryPx: 1659.9, markPx: 1698, liquidationPx: 1500 }
    const sent: GateAction[] = []
    const venue: VenuePort = {
      canSign: true,
      fetchState: async () => ({ ...state({ positions: [pos], openOrders: [{ oid: 77, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1643.3 }] }), fetchedAt: clock.now }),
      sender: async a => (sent.push(a), { response: { data: { statuses: [{ resting: { oid: 901 } }] } } }),
    }
    const svc = new Service(venue, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'move_to_entry', coin: 'ETH' })
    clock.now += 1500
    const r = await svc.commit('lens', intentId)
    expect(r.ok).toBe(true)
    expect(r.lines[1]).toBe('old stop stays · entry fires first') // honest: the user's stop is still on the book
    expect(sent.map(a => a.type)).toEqual(['order']) // no cancel of oid 77
  })
  it('uncovered risk beats a pending card; dismiss hides the card', async () => {
    const pos = { ...eth, entryPx: 1659.9, markPx: 1698, liquidationPx: 1500 }
    let positions = [pos, sol]
    const venue: VenuePort = {
      canSign: true,
      fetchState: async () => ({ ...state({ positions, openOrders: [{ oid: 77, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1643.3 }] }), fetchedAt: clock.now }),
      sender: async () => ({}),
    }
    const svc = new Service(venue, () => clock.now)
    await svc.refresh(true)
    expect((await svc.view()).view?.screen).toBe('check-uncovered') // SOL has no stop
    positions = [pos]
    await svc.refresh(true)
    expect((await svc.view()).view?.screen).toBe('card')
    svc.dismiss('ETH')
    expect((await svc.view()).view?.screen).toBe('check-covered')
  })
  it('read-only mode never pings a profit offer (review S6)', async () => {
    const offers: string[] = []
    const pos = { ...eth, entryPx: 1659.9, markPx: 1698, liquidationPx: 1500 }
    const venue: VenuePort = {
      canSign: false,
      fetchState: async () => ({ ...state({ positions: [pos], openOrders: [{ oid: 77, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1643.3 }] }), fetchedAt: clock.now }),
      sender: async () => ({}),
    }
    const svc = new Service(venue, () => clock.now, { ...nullNotifier, profitOffer: (o: { coin: string }) => void offers.push(o.coin) })
    await svc.refresh(true)
    expect(offers).toEqual([])
  })
  it('own stops survive a restart, so a later move still cancels them (review S5)', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'wa-store-')), 'state.json')
    const pos = { ...eth, entryPx: 1680, markPx: 1698, liquidationPx: 1500 } // 2% stop (1664) is below entry
    let orders = [] as { oid: number; coin: string; side: 'A'; sz: number; reduceOnly: boolean; isTrigger: boolean; triggerPx: number }[]
    const sent: GateAction[] = []
    const venue: VenuePort = {
      canSign: true,
      fetchState: async () => ({ ...state({ positions: [pos], openOrders: orders }), fetchedAt: clock.now }),
      sender: async a => {
        sent.push(a)
        if (a.type === 'order') {
          const oid = 600 + sent.length
          const tp = 'trigger' in a.orders[0]!.t ? Number(a.orders[0]!.t.trigger.triggerPx) : 0
          orders = [...orders, { oid, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: tp }]
          return { response: { data: { statuses: [{ resting: { oid } }] } } }
        }
        orders = orders.filter(o => !a.cancels.some(c => c.o === o.oid))
        return { response: { data: { statuses: ['success'] } } }
      },
    }
    // Run 1: protect places a 2% stop (below entry), recorded as Walk-Away's own.
    const a = new Service(venue, () => clock.now, nullNotifier, new Store(file))
    let { intentId } = a.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    await a.commit('lens', intentId)
    const first = orders[0]!.oid
    // Run 2 (restart): the move to entry still knows that stop is ours and cancels it.
    const b = new Service(venue, () => clock.now, nullNotifier, new Store(file))
    ;({ intentId } = b.prepare('lens', { kind: 'move_to_entry', coin: 'ETH' }))
    clock.now += 1500
    const r = await b.commit('lens', intentId)
    expect(r.lines[1]).toBe('break-even if it fills')
    expect(orders.map(o => o.oid)).not.toContain(first)
  })
  it('after a hold, covered CHECK shows the since line as a receipt (review S2)', async () => {
    let orders: { oid: number; coin: string; side: 'A' | 'B'; sz: number; reduceOnly: boolean; isTrigger: boolean; triggerPx: number }[] = []
    const venue: VenuePort = {
      canSign: true,
      fetchState: async () => ({ ...state({ positions: [eth], openOrders: orders }), fetchedAt: clock.now }),
      sender: async a => {
        if (a.type === 'order') orders = [...orders, { oid: 1, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1643.3 }]
        return { response: { data: { statuses: [{ resting: { oid: 1 } }] } } }
      },
    }
    const svc = new Service(venue, () => clock.now)
    const { intentId } = svc.prepare('lens', { kind: 'protect' })
    clock.now += 1500
    await svc.commit('lens', intentId)
    const v = (await svc.view()).view!
    expect(v.screen).toBe('check-covered')
    expect(v.rows.some(r => /^since \d\d:\d\d · 1 stop placed$/.test(r.text))).toBe(true) // no fill count: fills are not watched without Telegram
  })
})
