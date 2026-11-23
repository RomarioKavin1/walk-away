import { describe, expect, it } from 'vitest'
import { LEFT_AFTER_MS, Service, type VenuePort } from '../src/service.ts'
import { nullNotifier, TelegramLink, type Button } from '../src/telegram.ts'
import type { Position } from '../src/types.ts'
import { btc, eth, NOW, sol, state } from './fixtures.ts'

const OWNER = 1
function linkWithButtons(clock: { now: number }, owner: number | null = OWNER) {
  const sent: { text: string; buttons?: Button[] }[] = []
  const plain: string[] = []
  const edits: { id: number; text: string; buttons?: Button[] }[] = []
  const l = new TelegramLink(async (_c, t) => void plain.push(t), '@b', null, 'testnet', owner, 1, {
    sendButtons: async (_c, text, buttons) => (sent.push({ text, buttons }), 7),
    edit: async (_c, id, text, buttons) => void edits.push({ id, text, buttons }),
  }, () => clock.now)
  return { l, sent, edits, plain }
}
const tick = () => new Promise(r => setTimeout(r, 0))
const meta = { isPrivate: true, userId: OWNER }
async function paired(clock: { now: number }, owner: number | null = OWNER) {
  const t = linkWithButtons(clock, owner)
  await t.l.onMessage(1, `/pair ${t.l.pairing()!.code}`, meta)
  return t
}
const nonceOf = (b?: Button[]) => b![0]!.data.split(':')[2]!

describe('Place → Confirm in Telegram', () => {
  it('needs two taps from the paired owner; places once, only the coins shown (S1)', async () => {
    const clock = { now: 1e12 }
    const { l, sent, edits } = await paired(clock)
    const calls: string[][] = []
    l.askUncovered(2, ['ETH', 'SOL'], 'up to -$546', async coins => (calls.push(coins), { ok: true, lines: ['PLACED 2 STOPS · ETH 1643.3 · SOL 71'] }))
    await tick()
    expect(sent[0]!.text).toMatch(/You left with 2 positions without a stop/)
    const nonce = nonceOf(sent[0]!.buttons)
    expect(await l.onCallback(1, `wa:confirm:${nonce}`, OWNER)).toBe('') // confirm before place
    expect(await l.onCallback(2, `wa:place:${nonce}`, 2)).toBe('') // another chat
    expect(await l.onCallback(1, `wa:place:${nonce}`, 3)).toBe('') // paired chat, not the owner
    expect(await l.onCallback(1, `wa:place:${nonce}`, OWNER)).toBe('Confirm within 30 s')
    expect(edits.at(-1)!.buttons!.map(b => b.text)).toEqual(['Confirm', 'Cancel'])
    expect(await l.onCallback(1, `wa:confirm:${nonce}`, OWNER)).toBe('Stops placed')
    expect(calls).toEqual([['ETH', 'SOL']])
    expect(edits.at(-1)!.text).toBe('Done · receipt below.')
    expect(await l.onCallback(1, `wa:confirm:${nonce}`, OWNER)).toBe('This question has expired.')
    expect(calls).toHaveLength(1)
  })
  it('honest toast when nothing needed placing (S3)', async () => {
    const clock = { now: 1e12 }
    const { l, sent } = await paired(clock)
    l.askUncovered(1, ['ETH'], '-$249', async () => ({ ok: true, lines: ['ALL COVERED · nothing to do'] }))
    await tick()
    const n = nonceOf(sent[0]!.buttons)
    await l.onCallback(1, `wa:place:${n}`, OWNER)
    expect(await l.onCallback(1, `wa:confirm:${n}`, OWNER)).toBe('Already covered')
  })
  it('Confirm expires 30 s after Place', async () => {
    const clock = { now: 1e12 }
    const { l, sent } = await paired(clock)
    let placed = 0
    l.askUncovered(1, ['ETH'], '-$249', async () => (placed++, { ok: true, lines: [] }))
    await tick()
    const n = nonceOf(sent[0]!.buttons)
    await l.onCallback(1, `wa:place:${n}`, OWNER)
    clock.now += 31_000
    expect(await l.onCallback(1, `wa:confirm:${n}`, OWNER)).toBe('Expired · nothing sent')
    expect(placed).toBe(0)
  })
  it('a newer question or the lens coming back withdraws the old one (S4)', async () => {
    const clock = { now: 1e12 }
    const { l, sent, edits } = await paired(clock)
    let placed = 0
    l.askUncovered(1, ['ETH'], '-$249', async () => (placed++, { ok: true, lines: [] }))
    await tick()
    const first = nonceOf(sent[0]!.buttons)
    l.withdrawAsk("You're back on the glasses.")
    expect(edits.at(-1)!.text).toMatch(/back on the glasses\. Nothing sent/)
    expect(await l.onCallback(1, `wa:place:${first}`, OWNER)).toBe('This question has expired.')
    expect(placed).toBe(0)
  })
  it('without TELEGRAM_OWNER_ID the message has no buttons (S8)', async () => {
    const clock = { now: 1e12 }
    const { l, sent, plain } = await paired(clock, null)
    l.askUncovered(1, ['ETH'], '-$249', async () => ({ ok: true, lines: [] }))
    await tick()
    expect(sent).toHaveLength(0)
    expect(plain.at(-1)).toMatch(/Open Walk-Away on your glasses to place stops/)
  })
})

describe('left uncovered (service)', () => {
  const clock = { now: NOW }
  function setup(opts: { canSign?: boolean; positions?: () => Position[]; fail?: () => boolean } = {}) {
    const asks: { n: number; coins: string[] }[] = []
    const withdrawn: string[] = []
    let place: ((c: string[]) => Promise<unknown>) | null = null
    const sent: { type: string; orders?: { a: number }[] }[] = []
    const venue: VenuePort = {
      canSign: opts.canSign ?? true,
      fetchState: async () => {
        if (opts.fail?.()) throw new Error('down')
        return { ...state({ positions: opts.positions?.() ?? [eth, sol], openOrders: [] }), fetchedAt: clock.now }
      },
      sender: async a => (sent.push(a as never), { response: { data: { statuses: [{ resting: { oid: 1 } }] } } }),
    }
    const notifier = {
      ...nullNotifier,
      askUncovered: (n: number, coins: string[], _w: string, p: (c: string[]) => Promise<unknown>) => void (asks.push({ n, coins: [...coins].sort() }), (place = p)),
      withdrawAsk: (r: string) => void withdrawn.push(r),
    }
    const svc = new Service(venue, () => clock.now, notifier)
    return { svc, asks, sent, withdrawn, place: (c: string[]) => place!(c) }
  }
  it('asks once per absence; Confirm places only the coins shown (S1); return withdraws (S4)', async () => {
    let positions = [eth, sol]
    const { svc, asks, sent, withdrawn, place } = setup({ positions: () => positions })
    await svc.view()
    svc.stopBackground()
    svc.checkLeftUncovered()
    expect(asks).toHaveLength(0)
    clock.now += LEFT_AFTER_MS + 1
    await svc.refresh(true)
    svc.checkLeftUncovered()
    svc.checkLeftUncovered()
    expect(asks).toEqual([{ n: 2, coins: ['ETH', 'SOL'] }])
    positions = [eth, sol, { ...btc, liquidationPx: 30000 }] // a new position opened after the question
    await place(['ETH', 'SOL'])
    expect(sent.map(a => a.orders![0]!.a).sort()).toEqual([0, 4]) // SOL + ETH, never BTC (asset 3)
    await svc.view()
    expect(withdrawn).toEqual(["You're back on the glasses."])
  })
  it('stale or missing data does not use up the question (S2)', async () => {
    let down = true
    const { svc, asks } = setup({ fail: () => down })
    await svc.view().catch(() => {})
    clock.now += LEFT_AFTER_MS + 1
    svc.checkLeftUncovered()
    expect(asks).toHaveLength(0)
    down = false
    await svc.refresh(true)
    svc.checkLeftUncovered()
    expect(asks).toHaveLength(1)
  })
  it('never asks when read-only or when nothing is uncovered', async () => {
    const ro = setup({ canSign: false })
    await ro.svc.view()
    clock.now += LEFT_AFTER_MS + 1
    await ro.svc.refresh(true)
    ro.svc.checkLeftUncovered()
    expect(ro.asks).toHaveLength(0)
    const flat = setup({ positions: () => [] })
    await flat.svc.view()
    clock.now += LEFT_AFTER_MS + 1
    await flat.svc.refresh(true)
    flat.svc.checkLeftUncovered()
    expect(flat.asks).toHaveLength(0)
  })
})
