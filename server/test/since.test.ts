import { describe, expect, it } from 'vitest'
import { Since } from '../src/since.ts'

const at = () => '13:05'

describe('Since (anchored on the last placement)', () => {
  it('is empty before Walk-Away has placed anything; fills alone do not start it', () => {
    const s = new Since()
    s.record('filled', 5)
    expect(s.line(at)).toBe('')
  })
  it('is the receipt right after a hold, in the same session', () => {
    const s = new Since()
    s.record('placed', 1000, 2)
    expect(s.line(at)).toBe('since 13:05 · 2 stops placed · 0 filled')
  })
  it('counts fills after the placement, never "nothing changed" (review B1)', () => {
    const s = new Since()
    s.record('placed', 1000, 2)
    s.record('filled', 2000)
    expect(s.line(at)).toBe('since 13:05 · 2 stops placed · 1 filled')
    expect(s.filled).toBe(1)
  })
  it('a new placement starts over; placements within a minute merge', () => {
    const s = new Since()
    s.record('placed', 1000, 2)
    s.record('filled', 2000)
    s.record('placed', 200_000, 1)
    expect(s.line(at)).toBe('since 13:05 · 1 stop placed · 0 filled')
    s.record('placed', 210_000, 1)
    expect(s.line(at)).toBe('since 13:05 · 2 stops placed · 0 filled')
  })
  it('a move to entry reads naturally and fits', () => {
    const s = new Since()
    s.record('moved', 1000)
    expect(s.line(at)).toBe('since 13:05 · stop moved to entry · 0 filled'.length <= 42 ? 'since 13:05 · stop moved to entry · 0 filled' : 'since 13:05 · 1 moved · 0 filled')
    expect(s.line(at).length).toBeLessThanOrEqual(42)
  })
  it('survives a restart through its data', () => {
    const a = new Since()
    a.record('placed', 1000, 3)
    a.record('filled', 2000)
    expect(new Since(structuredClone(a.snapshot)).line(at)).toBe('since 13:05 · 3 stops placed · 1 filled')
  })
  it('always fits 42 columns', () => {
    const s = new Since()
    s.record('placed', 1, 120)
    for (let i = 0; i < 99; i++) s.record('filled', 2 + i)
    expect(s.line(at).length).toBeLessThanOrEqual(42)
  })
})
