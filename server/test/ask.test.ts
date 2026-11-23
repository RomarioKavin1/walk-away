import { describe, expect, it } from 'vitest'
import { LEFT_AFTER_MS, Service, type VenuePort } from '../src/service.ts'
import { nullNotifier, TelegramLink, type Button } from '../src/telegram.ts'
import { eth, NOW, sol, state } from './fixtures.ts'

function linkWithButtons(clock: { now: number }) {
  const sent: { text: string; buttons?: Button[] }[] = []
  const edits: { id: number; text: string; buttons?: Button[] }[] = []
  const l = new TelegramLink(async () => {}, '@b', null, 'testnet', null, 1, {
    sendButtons: async (_c, text, buttons) => (sent.push({ text, buttons }), 7),
    edit: async (_c, id, text, buttons) => void edits.push({ id, text, buttons }),
  }, () => clock.now)
  return { l, sent, edits }
}
const tick = () => new Promise(r => setTimeout(r, 0))

async function paired(clock: { now: number }) {
  const t = linkWithButtons(clock)
  await t.l.onMessage(1, `/pair ${t.l.pairing()!.code}`)
  return t
}

describe('Place → Confirm in Telegram', () => {
  it('needs two taps from the paired chat; places once', async () => {
    const clock = { now: 1e12 }
    const { l, sent, edits } = await paired(clock)
    let placed = 0
    l.askUncovered(2, ['ETH', 'SOL'], 'up to -$546', async () => (placed++, { ok: true, lines: ['PLACED 2 STOPS · ETH 1643.3 · SOL 71'] }))
    await tick()
    expect(sent[0]!.text).toMatch(/You left with 2 positions without a stop/)
    const nonce = sent[0]!.buttons![0]!.data.split(':')[2]
    expect(await l.onCallback(1, `wa:confirm:${nonce}`)).toBe('') // confirm before place: ignored
    expect(placed).toBe(0)
    expect(await l.onCallback(2, `wa:place:${nonce}`)).toBe('') // another chat: ignored
    expect(await l.onCallback(1, `wa:place:${nonce}`)).toBe('Confirm within 30 s')
    expect(edits.at(-1)!.buttons!.map(b => b.text)).toEqual(['Confirm', 'Cancel'])
    expect(await l.onCallback(1, `wa:confirm:${nonce}`)).toBe('Stops placed')
    expect(placed).toBe(1)
    expect(edits.at(-1)!.text).toMatch(/^PLACED 2 STOPS/)
    expect(await l.onCallback(1, `wa:confirm:${nonce}`)).toBe('This question has expired.') // single use
    expect(placed).toBe(1)
  })
  it('Confirm expires 30 s after Place; nothing is sent', async () => {
    const clock = { now: 1e12 }
    const { l, sent } = await paired(clock)
    let placed = 0
    l.askUncovered(1, ['ETH'], '-$249', async () => (placed++, { ok: true, lines: [] }))
    await tick()
    const nonce = sent[0]!.buttons![0]!.data.split(':')[2]
    await l.onCallback(1, `wa:place:${nonce}`)
    clock.now += 31_000
    expect(await l.onCallback(1, `wa:confirm:${nonce}`)).toBe('Expired · nothing sent')
    expect(placed).toBe(0)
  })
  it('Cancel sends nothing; not asked when unpaired', async () => {
    const clock = { now: 1e12 }
    const { l, sent, edits } = await paired(clock)
    let placed = 0
    l.askUncovered(1, ['ETH'], '-$249', async () => (placed++, { ok: true, lines: [] }))
    await tick()
    const nonce = sent[0]!.buttons![0]!.data.split(':')[2]
    await l.onCallback(1, `wa:place:${nonce}`)
    expect(await l.onCallback(1, `wa:cancel:${nonce}`)).toBe('Cancelled')
    expect(edits.at(-1)!.text).toMatch(/nothing sent/)
    expect(placed).toBe(0)
    const fresh = linkWithButtons(clock)
    fresh.l.askUncovered(1, ['ETH'], '-$1', async () => ({ ok: true, lines: [] }))
    await tick()
    expect(fresh.sent).toHaveLength(0)
  })
})

describe('left uncovered (service)', () => {
  const clock = { now: NOW }
  function setup(opts: { canSign?: boolean; positions?: typeof eth[]; orders?: [] } = {}) {
    const asks: { n: number; coins: string[] }[] = []
    let place: (() => Promise<unknown>) | null = null
    const sent: unknown[] = []
    const venue: VenuePort = {
      canSign: opts.canSign ?? true,
      fetchState: async () => ({ ...state({ positions: opts.positions ?? [eth, sol], openOrders: [] }), fetchedAt: clock.now }),
      sender: async a => (sent.push(a), { response: { data: { statuses: [{ resting: { oid: 1 } }] } } }),
    }
    const notifier = { ...nullNotifier, askUncovered: (n: number, coins: string[], _w: string, p: () => Promise<unknown>) => void (asks.push({ n, coins }), (place = p)) }
    const svc = new Service(venue, () => clock.now, notifier)
    return { svc, asks, sent, place: () => place!() }
  }
  it('asks once per absence, after the lens has been away 2 minutes', async () => {
    const { svc, asks, sent, place } = setup()
    await svc.view() // lens session
    svc.stopBackground()
    svc.checkLeftUncovered()
    expect(asks).toHaveLength(0) // still here
    clock.now += LEFT_AFTER_MS + 1
    svc.checkLeftUncovered()
    svc.checkLeftUncovered()
    expect(asks.map(a => ({ n: a.n, coins: [...a.coins].sort() }))).toEqual([{ n: 2, coins: ['ETH', 'SOL'] }])
    await place() // Confirm
    expect(sent).toHaveLength(2)
    await svc.view() // back on the lens: a new absence may ask again
    clock.now += LEFT_AFTER_MS + 1
    svc.checkLeftUncovered()
    expect(asks).toHaveLength(2)
  })
  it('never asks when read-only or when nothing is uncovered', async () => {
    const ro = setup({ canSign: false })
    await ro.svc.view()
    clock.now += LEFT_AFTER_MS + 1
    ro.svc.checkLeftUncovered()
    expect(ro.asks).toHaveLength(0)
    const flat = setup({ positions: [] })
    await flat.svc.view()
    clock.now += LEFT_AFTER_MS + 1
    flat.svc.checkLeftUncovered()
    expect(flat.asks).toHaveLength(0)
  })
})
