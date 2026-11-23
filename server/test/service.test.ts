import { describe, expect, it } from 'vitest'
import { accepted, Service, shortError, type VenuePort } from '../src/service.ts'
import type { Position } from '../src/types.ts'
import { eth } from './fixtures.ts'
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
    const notifier = {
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
    const notifier = { pairing: () => null, stopsPlaced: (_p: unknown, _f: unknown, a: unknown) => void afters.push(a), stopFilled: () => {} }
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
})
