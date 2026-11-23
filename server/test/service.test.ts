import { describe, expect, it } from 'vitest'
import { Service, type VenuePort } from '../src/service.ts'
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
})
