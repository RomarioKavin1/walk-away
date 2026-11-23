// Small persistent state that must survive a restart (review S5/S2 of task 3):
// which stops Walk-Away placed (the only ones it may cancel) and when each coin was last pinged.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

interface Data {
  ownStops: number[]
  lastPing: Record<string, number>
}

export class Store {
  readonly ownStops: Set<number>
  readonly lastPing: Map<string, number>

  constructor(private readonly file: string | null) {
    let d: Data = { ownStops: [], lastPing: {} }
    if (file) {
      try {
        d = { ...d, ...(JSON.parse(readFileSync(file, 'utf8')) as Partial<Data>) }
      } catch {
        /* first run */
      }
    }
    this.ownStops = new Set(d.ownStops)
    this.lastPing = new Map(Object.entries(d.lastPing))
  }

  save(): void {
    if (!this.file) return
    // Keep the newest 500 own stops; older ones have long since filled or been cancelled.
    const own = [...this.ownStops].slice(-500)
    mkdirSync(dirname(this.file), { recursive: true })
    writeFileSync(this.file, JSON.stringify({ ownStops: own, lastPing: Object.fromEntries(this.lastPing) }), { mode: 0o600 })
  }
}
