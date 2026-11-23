import { describe, expect, it } from 'vitest'
import { floorSize, formatPrice, formatSize, isValidPrice, roundPrice } from '../src/rounding.ts'

describe('price validity (tick-and-lot-size docs examples, szDecimals 0)', () => {
  it.each([
    [1234.5, true],
    [1234.56, false],
    [0.001234, true],
    [0.0012345, false],
    [123456, true], // integers always valid
  ])('%s → %s', (px, ok) => expect(isValidPrice(px, 0)).toBe(ok))
})

describe('roundPrice', () => {
  it('rounds to 5 significant figures', () => {
    expect(roundPrice(1676.789, 4)).toBe(1676.8)
    expect(roundPrice(62193.37, 5)).toBe(62193)
  })
  it('respects 6 - szDecimals decimals', () => {
    expect(roundPrice(69.60437, 2)).toBe(69.604) // 4 decimals allowed, 5 sig figs wins
    expect(roundPrice(0.123456, 4)).toBe(0.12) // only 2 decimals allowed
  })
  it('produces valid prices', () => {
    for (const [px, d] of [[1643.2911, 4], [70.97333, 2], [58634.77, 5], [0.0012345, 0]] as const) {
      expect(isValidPrice(roundPrice(px, d), d)).toBe(true)
    }
  })
  it('formats without trailing zeros', () => {
    expect(formatPrice(1479.0, 4)).toBe('1479')
    expect(formatPrice(1643.30001, 4)).toBe('1643.3')
  })
})

describe('sizes round down', () => {
  it('never exceeds the input', () => {
    expect(floorSize(2.4, 4)).toBe(2.4)
    expect(floorSize(1.23456, 2)).toBe(1.23)
    expect(floorSize(-0.019999, 2)).toBe(0.01)
    expect(formatSize(1.2, 4)).toBe('1.2')
    expect(formatSize(3, 2)).toBe('3')
  })
})
