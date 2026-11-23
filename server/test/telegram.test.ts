import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { formatFilled, formatPlaced, newCode, TelegramLink } from '../src/telegram.ts'

const dirs: string[] = []
afterEach(() => dirs.splice(0).forEach(d => rmSync(d, { recursive: true, force: true })))
const tmpFile = () => {
  const d = mkdtempSync(join(tmpdir(), 'wa-tg-'))
  dirs.push(d)
  return join(d, 'telegram.json')
}

function link(file: string | null = null) {
  const sent: { chatId: number; text: string }[] = []
  const l = new TelegramLink(async (chatId, text) => sent.push({ chatId, text }), '@walkaway_bot', file)
  return { l, sent }
}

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
    expect(await l.onMessage(2, `/pair ${code}`)).toMatch(/already paired/)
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
    l.stopsPlaced([{ coin: 'ETH', triggerPx: 1643.6 }], [], 183)
    expect(sent).toHaveLength(0)
    await l.onMessage(7, `/pair ${l.pairing()!.code}`)
    sent.length = 0
    l.stopsPlaced([{ coin: 'ETH', triggerPx: 1643.6 }], [], 183)
    l.stopFilled({ coin: 'SOL', sz: 30, avgPx: 71.04, closedPnl: -31.2, triggerPx: 71.04 })
    await new Promise(r => setTimeout(r, 0))
    expect(sent.map(s => s.chatId)).toEqual([7, 7])
  })
  it('formats', () => {
    expect(formatPlaced([{ coin: 'ETH', triggerPx: 1643.6 }, { coin: 'SOL', triggerPx: 71.04 }], ['BTC unconfirmed'], 183.4, 'testnet')).toBe(
      '🛡 Walk-Away placed 2 stops (testnet)\nETH stop 1643.6\nSOL stop 71.04\nNot placed: BTC unconfirmed\nWorst case to stops ≈ -$183',
    )
    expect(formatFilled({ coin: 'SOL', sz: 30, avgPx: 71.04, closedPnl: -31.2, triggerPx: 71.04 }, 'testnet')).toBe(
      '⚠️ SOL stop filled (testnet)\nClosed 30 @ 71.04 · stop was 71.04\nRealised -$31',
    )
  })
})
