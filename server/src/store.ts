// Small persistent state that must survive a restart (review S5/S2 of task 3):
// which stops Walk-Away placed (the only ones it may cancel) and when each coin was last pinged.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'

import type { SinceData } from './since.ts'

interface Data {
  ownStops: number[]
  lastPing: Record<string, number>
  since: SinceData
}

export class Store {
  readonly ownStops: Set<number>
  readonly lastPing: Map<string, number>
  since: SinceData

  constructor(private readonly file: string | null) {
    let d: Data = { ownStops: [], lastPing: {}, since: { last: null, fills: [] } }
    if (file) {
      try {
        d = { ...d, ...(JSON.parse(readFileSync(file, 'utf8')) as Partial<Data>) }
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== 'ENOENT') console.warn(`[store] ${file} unreadable, starting fresh:`, (e as Error).message)
      }
    }
    this.ownStops = new Set(d.ownStops)
    this.lastPing = new Map(Object.entries(d.lastPing))
    this.since = d.since
  }

  save(): void {
    if (!this.file) return
    // Keep the newest 500 own stops; older ones have long since filled or been cancelled.
    const own = [...this.ownStops].slice(-500)
    mkdirSync(dirname(this.file), { recursive: true })
    writeFileSync(this.file, JSON.stringify({ ownStops: own, lastPing: Object.fromEntries(this.lastPing), since: this.since }), { mode: 0o600 })
  }
}
