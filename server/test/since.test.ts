import { describe, expect, it } from 'vitest'
import { SESSION_GAP_MS, Since } from '../src/since.ts'

const fmt = (t: number) => `T${t}`

describe('Since', () => {
  it('is empty during the first session', () => {
    const s = new Since()
    s.seen(1000)
    s.record('placed', 1500, 2)
    expect(s.line(fmt)).toBe('')
  })
  it('after a gap, reports what happened since the last session ended', () => {
    const s = new Since()
    s.seen(1000)
    s.seen(2000) // last request of session 1
    s.record('placed', 1900, 2) // during session 1: not counted
    s.record('filled', 5000)
    s.seen(2000 + SESSION_GAP_MS + 1)
    expect(s.line(fmt)).toBe('since T2000 · 1 filled')
  })
  it('says nothing changed when nothing did', () => {
    const s = new Since()
    s.seen(1)
    s.seen(2 + SESSION_GAP_MS)
    expect(s.line(fmt)).toBe('since T1 · nothing changed')
  })
  it('long form when it fits, short form otherwise', () => {
    const s = new Since()
    s.seen(1)
    s.record('placed', 10, 2)
    s.record('filled', 11)
    s.seen(20 + SESSION_GAP_MS)
    expect(s.line(() => '13:05')).toBe('since 13:05 · 2 stops placed · 1 filled')
    s.record('moved', 30 + SESSION_GAP_MS)
    s.seen(40 + 2 * SESSION_GAP_MS + 100)
    // A new session: anchor moved, so only the 'moved' event remains.
    expect(s.line(() => '13:05')).toBe('since 13:05 · 1 moved to entry')
  })
  it('falls back to short words when all three happened', () => {
    const s = new Since()
    s.seen(1)
    s.record('placed', 10, 12)
    s.record('moved', 11, 3)
    s.record('filled', 12, 10)
    s.seen(20 + SESSION_GAP_MS)
    const line = s.line(() => '13:05')
    expect(line.length).toBeLessThanOrEqual(42)
    expect(line).toBe('since 13:05 · 15 placed · 10 filled')
  })
})
