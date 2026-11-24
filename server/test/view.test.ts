import { describe, expect, it } from 'vitest'
import { assess } from '../src/risk.ts'
import { cardView, checkView, money, pack, pairView, price, type View } from '../src/view.ts'
import { entryOffer } from '../src/profit.ts'
import type { Position } from '../src/types.ts'
import { btc, eth, sol, state } from './fixtures.ts'

const ALLOWED = /^[\x20-\x7E━█─·—≈…]*$/ // ASCII + glyphs proven to render (░ ▸ are blank on G2)
const lint = (v: View) => {
  expect(v.rows).toHaveLength(7)
  for (const r of [{ text: v.header, level: 1 }, ...v.rows]) {
    expect(r.text.length, r.text).toBeLessThanOrEqual(42)
    expect(r.text, r.text).toMatch(ALLOWED)
    expect(r.level).toBeGreaterThanOrEqual(1)
    expect(r.level).toBeLessThanOrEqual(4)
  }
}

describe('checkView', () => {
  it('uncovered: shows the two numbers and the hold', () => {
    const v = checkView(assess(state()))
    lint(v)
    expect(v.screen).toBe('check-uncovered')
    expect(v.rows.map(r => r.text).join('\n')).toMatch(/If you leave now\s+(up to )?-\$[\d,]+\nAfter one hold\s+≈ -\$[\d,]+\nHOLD = place 2 stops/)
    expect(v.hold?.barRow).toBe(5)
    expect(v.rows[5]!.text).toMatch(/^HOLD/)
  })
  it('covered: says safe, no hold offered', () => {
    const v = checkView(assess(state({ positions: [btc] })))
    lint(v)
    expect(v.screen).toBe('check-covered')
    expect(v.rows[0]!.text).toBe('ALL COVERED · safe to walk away')
    expect(v.hold).toBeUndefined()
  })
  it('flat', () => {
    const v = checkView(assess(state({ positions: [] })))
    lint(v)
    expect(v.screen).toBe('flat')
    expect(v.hold).toBeUndefined()
  })
  it('one stop is singular', () => {
    expect(checkView(assess(state({ positions: [eth] }))).rows.some(r => r.text === 'HOLD = place 1 stop')).toBe(true)
  })
  it('many positions collapse into "+N more"', () => {
    const many: Position[] = Array.from({ length: 6 }, (_, i) => ({ ...eth, coin: `C${i}`, asset: 10 + i }))
    const v = checkView(assess(state({ positions: [...many, sol], openOrders: [] })))
    lint(v)
    expect(v.rows[2]!.text).toBe('+5 more · 5 without stop')
  })
  it('long coin names and big numbers still fit', () => {
    const big: Position = { ...btc, coin: 'kPEPE', szDecimals: 0, szi: 9_999_999, markPx: 0.012345, liquidationPx: 0.011, leverage: { type: 'cross', value: 20 } }
    lint(checkView(assess(state({ positions: [big, eth, sol], openOrders: [], accountValue: 12_345_678 }))))
  })
  it('a position with no valid stop price is shown but not offered', () => {
    const bad: Position = { ...eth, coin: 'DUST', markPx: 0.012, liquidationPx: 0.011, szDecimals: 5 }
    const v = checkView(assess(state({ positions: [bad], openOrders: [] })))
    lint(v)
    expect(v.hold).toBeUndefined()
  })
  it('covered rows with 4-digit risk and long coin names still fit (review S7)', () => {
    const fat: Position = { ...eth, coin: 'FARTCOIN', szi: 900, markPx: 1.3, liquidationPx: 0.5, szDecimals: 1 }
    const orders = [
      { oid: 1, coin: 'FARTCOIN', side: 'A' as const, sz: 900, reduceOnly: true, isTrigger: true, triggerPx: 0.03 + 0.5 },
      { oid: 2, coin: 'BTC', side: 'A' as const, sz: 0.05, reduceOnly: true, isTrigger: true, triggerPx: 40000 },
    ]
    const v = checkView(assess(state({ positions: [fat, { ...btc, liquidationPx: 30000 }], openOrders: orders, accountValue: 1e9 })))
    expect(v.screen).toBe('check-covered')
    lint(v)
  })
  it('read-only never offers a hold', () => {
    const v = checkView(assess(state()), { readOnly: true })
    lint(v)
    expect(v.hold).toBeUndefined()
    expect(v.rows.some(r => r.text.startsWith('READ-ONLY'))).toBe(true)
  })
  it('"up to" marks a ceiling; a level has no qualifier', () => {
    expect(checkView(assess(state({ positions: [btc], openOrders: [] }))).rows.find(r => r.text.startsWith('If you leave'))!.text).toMatch(/up to/)
    expect(checkView(assess(state({ positions: [eth], openOrders: [] }))).rows.find(r => r.text.startsWith('If you leave'))!.text).not.toMatch(/up to/)
  })
  it('hold summary fits', () => {
    const v = checkView(assess(state()))
    expect(v.hold!.summary.length).toBeLessThanOrEqual(42)
  })
  it('pack never cuts an item (review S4)', () => {
    const line = pack('PLACED 3 STOPS · ', ['kPEPE 0.01210', 'BTC 60148', 'ETH 1643.3'])
    expect(line.length).toBeLessThanOrEqual(42)
    expect(line).toMatch(/(BTC 60148|\+\d more)$/)
    expect(line).not.toMatch(/6014$/)
    expect(pack('PLACED 1 STOP · ', ['ETH 1643.3'])).toBe('PLACED 1 STOP · ETH 1643.3')
  })
  it('prices have no thousands separator (font: . and , look alike)', () => {
    expect([price(60148.2), price(1643.51), price(71.003), price(0.012345)]).toEqual(['60148', '1643.5', '71', '0.01235'])
  })
  it('pairing screen fits and offers no hold', () => {
    const v = pairView('K7M2QX', '@walkaway_testnet_guard_bot')
    lint(v)
    expect(v.hold).toBeUndefined()
    expect(v.rows.some(r => r.text.includes('/pair K7M2QX'))).toBe(true)
  })
  it('CARD fits, offers move-to-entry, tap = dismiss', () => {
    const pos: Position = { ...eth, entryPx: 1659.9, markPx: 1698, liquidationPx: 1500 }
    const st = state({ positions: [pos], openOrders: [{ oid: 11, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1643.3 }] })
    const v = cardView(entryOffer(assess(st).positions[0]!, st)!)
    lint(v)
    expect(v.rows.map(r => r.text)).toEqual([
      'ETH long 10x · up $91',
      'mark 1698 · entry 1659.9',
      'stops now      risk $131 · net -$40',
      'stop at entry  risk $91 · break-even',
      '',
      'HOLD = move stop to entry',
      'tap = leave it · nothing sent',
    ])
    expect(v.hold?.action).toEqual({ kind: 'move_to_entry', coin: 'ETH' })
    expect(v.tap).toEqual({ kind: 'dismiss', coin: 'ETH' })
  })
  it('CHECK marks break-even stops with BE', () => {
    const pos: Position = { ...eth, entryPx: 1659.9, markPx: 1698, liquidationPx: 1500 }
    const st = state({ positions: [pos], openOrders: [{ oid: 11, coin: 'ETH', side: 'A', sz: 2.4, reduceOnly: true, isTrigger: true, triggerPx: 1659.9 }] })
    const v = checkView(assess(st))
    lint(v)
    expect(v.rows[1]!.text).toMatch(/stop 1659\.9\s+BE risk \$91/)
  })
  it('a small position with a stop just below entry is not BE (testnet 2026-11-25: 0.00169 BTC, stop 59037 < entry 59122)', () => {
    const pos: Position = { ...btc, szi: 0.00169, entryPx: 59122, markPx: 59058, leverage: { type: 'cross', value: 20 } }
    const st = state({ positions: [pos], openOrders: [{ oid: 9, coin: 'BTC', side: 'A', sz: 0.00169, reduceOnly: true, isTrigger: true, triggerPx: 59037 }] })
    const v = checkView(assess(st))
    lint(v)
    expect(v.rows[1]!.text).not.toMatch(/BE/)
    expect(v.rows[1]!.text).toMatch(/risk \$0\.04/)
  })
  it('formats money', () => {
    expect(money(-1240.4)).toBe('-$1,240')
    expect(money(0)).toBe('$0')
    expect(money(-0.14)).toBe('-$0.14')
    expect(money(0.001)).toBe('$0')
    expect(money(9.996)).toBe('$10')
  })
})
