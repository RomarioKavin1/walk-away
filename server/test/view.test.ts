import { describe, expect, it } from 'vitest'
import { assess } from '../src/risk.ts'
import { checkView, money, type View } from '../src/view.ts'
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
    expect(v.rows.map(r => r.text).join('\n')).toMatch(/If you leave now\s+-\$[\d,]+\nAfter one hold\s+-\$[\d,]+\nHOLD = place 2 stops/)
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
  it('formats money', () => {
    expect(money(-1240.4)).toBe('-$1,240')
    expect(money(0)).toBe('$0')
  })
})
