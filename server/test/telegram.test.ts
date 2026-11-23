import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { formatFilled, formatOffer, formatPlaced, newCode, TelegramLink } from '../src/telegram.ts'
import { entryOffer } from '../src/profit.ts'
import { assess } from '../src/risk.ts'
import { eth, state } from './fixtures.ts'

const dirs: string[] = []
afterEach(() => dirs.splice(0).forEach(d => rmSync(d, { recursive: true, force: true })))
const tmpFile = () => {
  const d = mkdtempSync(join(tmpdir(), 'wa-tg-'))
  dirs.push(d)
  return join(d, 'telegram.json')
}

function link(file: string | null = null, owner: number | null = null, send?: (c: number, t: string) => Promise<unknown>) {
  const sent: { chatId: number; text: string }[] = []
  const l = new TelegramLink(send ?? (async (chatId, text) => sent.push({ chatId, text })), '@walkaway_bot', file, 'testnet', owner, 1)
  return { l, sent }
}
const AFTER_OK = { worstNow: 183, worstNowIsCeiling: false, uncovered: 0 }

describe('pairing', () => {
  it('codes avoid look-alike characters', () => {
    for (let i = 0; i < 200; i++) expect(newCode()).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)
  })
  it('pairs with the right code, tolerating spaces and case', async () => {
    const { l } = link()
    const code = l.pairing()!.code
    expect(await l.onMessage(1, '/pair WRONG1')).toMatch(/does not match/)
    expect(l.pairing()).not.toBeNull()
    expect(await l.onMessage(1, `/pair ${code.slice(0, 3).toLowerCase()} ${code.slice(3)}`)).toMatch(/^Paired/)
    expect(l.pairing()).toBeNull()
    expect(l.pairedChat).toBe(1)
  })
  it('a second chat cannot take over a paired server', async () => {
    const { l } = link()
    const code = l.pairing()!.code
    await l.onMessage(1, `/pair ${code}`)
    expect(await l.onMessage(2, `/pair ${code}`)).toBeNull() // strangers get no reply at all once paired
    expect(l.pairedChat).toBe(1)
  })
  it('/unpair from the paired chat issues a new code', async () => {
    const { l } = link()
    const code = l.pairing()!.code
    await l.onMessage(1, `/pair ${code}`)
    await l.onMessage(2, '/unpair') // not the paired chat: ignored
    expect(l.pairedChat).toBe(1)
    await l.onMessage(1, '/unpair')
    expect(l.pairedChat).toBeNull()
    expect(l.pairing()!.code).not.toBe(code)
  })
  it('pairing survives a restart', async () => {
    const f = tmpFile()
    const a = link(f).l
    await a.onMessage(42, `/pair ${a.pairing()!.code}`)
    expect(link(f).l.pairedChat).toBe(42)
  })
  it('handles /pair@botname', async () => {
    const { l } = link()
    expect(await l.onMessage(1, `/pair@walkaway_bot ${l.pairing()!.code}`)).toMatch(/^Paired/)
  })
})

describe('notifications', () => {
  it('only the paired chat gets alerts, and nothing before pairing', async () => {
    const { l, sent } = link()
    l.stopsPlaced([{ coin: 'ETH', triggerPx: 1643.6 }], [], AFTER_OK)
    expect(sent).toHaveLength(0)
    await l.onMessage(7, `/pair ${l.pairing()!.code}`)
    sent.length = 0
    l.stopsPlaced([{ coin: 'ETH', triggerPx: 1643.6 }], [], AFTER_OK)
    l.stopFilled({ coin: 'SOL', sz: 30, avgPx: 71.04, closedPnl: -31.2, triggerPx: 71.04 })
    await new Promise(r => setTimeout(r, 0))
    expect(sent.map(s => s.chatId)).toEqual([7, 7])
  })
  it('formats', () => {
    expect(formatPlaced([{ coin: 'ETH', triggerPx: 1643.6 }, { coin: 'SOL', triggerPx: 71.04 }], [], AFTER_OK, 'testnet')).toBe(
      '🛡 Walk-Away placed 2 stops (testnet)\nETH stop 1643.6\nSOL stop 71.04\nAll covered · worst case to stops ≈ -$183',
    )
    expect(formatPlaced([{ coin: 'ETH', triggerPx: 1643.6 }], ['SOL boom'], { worstNow: 630, worstNowIsCeiling: true, uncovered: 1 }, 'testnet')).toBe(
      '🛡 Walk-Away placed 1 stop (testnet)\nETH stop 1643.6\nNot placed: SOL boom\n1 still without a stop · worst case up to -$630',
    )
    expect(formatPlaced([{ coin: 'ETH', triggerPx: 1643.6 }], [], null, 'testnet')).not.toMatch(/worst case/)
    expect(formatFilled({ coin: 'SOL', sz: 30, avgPx: 71.04, closedPnl: -31.2, triggerPx: 71.04 }, 'testnet')).toBe(
      '⚠️ SOL stop filled (testnet)\nClosed 30 @ 71.04 · stop was 71.04\nRealised -$31',
    )
  })
})

describe('hardening (review B1, S6, S7)', () => {
  it('with an owner id, nobody else can pair', async () => {
    const { l } = link(null, 111)
    const code = l.pairing()!.code
    expect(await l.onMessage(5, `/pair ${code}`, { isPrivate: true, userId: 222 })).toBeNull()
    expect(l.pairedChat).toBeNull()
    expect(await l.onMessage(5, `/pair ${code}`, { isPrivate: true, userId: 111 })).toMatch(/^Paired/)
  })
  it('groups cannot pair', async () => {
    const { l } = link()
    expect(await l.onMessage(-100, `/pair ${l.pairing()!.code}`, { isPrivate: false })).toBeNull()
    expect(l.pairedChat).toBeNull()
  })
  it('a chat is ignored after 5 wrong codes; 20 wrong in total rotates the code', async () => {
    const { l } = link()
    const code = l.pairing()!.code
    for (let i = 0; i < 5; i++) await l.onMessage(9, '/pair AAAAAA')
    expect(await l.onMessage(9, `/pair ${code}`)).toBeNull()
    for (let c = 10; c < 25; c++) await l.onMessage(c, '/pair AAAAAA')
    expect(l.pairing()!.code).not.toBe(code)
  })
  it('a blocked bot (403) unpairs so the lens shows pairing again', async () => {
    let block = false
    const { l } = link(null, null, async () => {
      if (block) throw Object.assign(new Error('Forbidden: bot was blocked by the user'), { error_code: 403 })
    })
    await l.onMessage(1, `/pair ${l.pairing()!.code}`)
    expect(l.pairedChat).toBe(1)
    block = true
    l.stopFilled({ coin: 'SOL', sz: 1, avgPx: 1, closedPnl: 0, triggerPx: 1 })
    await new Promise(r => setTimeout(r, 10))
    expect(l.pairedChat).toBeNull()
    expect(l.pairing()).not.toBeNull()
  })
  it('a transient send failure is retried', async () => {
    let fails = 2
    const got: string[] = []
    const { l } = link(null, null, async (_c, t) => {
      if (fails-- > 0) throw new Error('network')
      got.push(t)
    })
    await l.onMessage(1, `/pair ${l.pairing()!.code}`) // consumes the two failures, then succeeds
    expect(got[0]).toMatch(/^Paired/)
  })
})

describe('profit offer message', () => {
  it('says what the stop would lose and what a hold does', () => {
    const st = state({ positions: [{ ...eth, entryPx: 1659.9, markPx: 1698, liquidationPx: 1500 }], openOrders: [{ oid: 1, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1643.3 }] })
    const o = entryOffer(assess(st).positions[0]!, st)!
    expect(formatOffer(o, 'testnet')).toBe(
      '📈 ETH long up $91 · lock it in? (testnet)\nYour stop at 1643.3 would still lose $40.\nOpen Walk-Away on your glasses and hold to move it to entry (1659.9).',
    )
  })
})
