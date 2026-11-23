import { describe, expect, it } from 'vitest'
import { IntentError, Intents } from '../src/intents.ts'

const A = { kind: 'protect' as const }
describe('intents (rule 8)', () => {
  it('commits between 1.2 s and 10 s, once', () => {
    const i = new Intents()
    const { id } = i.prepare('lens', A, 0)
    expect(i.take(id, 'lens', 1500).action).toEqual(A)
    expect(() => i.take(id, 'lens', 1600)).toThrow(IntentError)
  })
  it('refuses a commit faster than a hold (a tap)', () => {
    const i = new Intents()
    const { id } = i.prepare('lens', A, 0)
    expect(() => i.take(id, 'lens', 300)).toThrow(/hold needs/)
    expect(() => i.take(id, 'lens', 1500)).toThrow(/unknown/) // consumed by the refused attempt
  })
  it('refuses expired, foreign-device and aborted intents', () => {
    const i = new Intents()
    const a = i.prepare('lens', A, 0)
    expect(() => i.take(a.id, 'lens', 10_001)).toThrow(/expired/)
    const b = i.prepare('lens', A, 0)
    expect(() => i.take(b.id, 'other', 1500)).toThrow(/another device/)
    const c = i.prepare('lens', A, 0)
    i.abort(c.id)
    expect(() => i.take(c.id, 'lens', 1500)).toThrow(/unknown/)
  })
  it('a new press replaces the old intent of the same device', () => {
    const i = new Intents()
    const a = i.prepare('lens', A, 0)
    i.prepare('lens', A, 100)
    expect(() => i.take(a.id, 'lens', 1500)).toThrow(/unknown/)
  })
})
