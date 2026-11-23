// Detects stop fills while the lens is closed: remembers every resting stop seen in open orders, then matches
// live fills by order id. Partial fills of one stop are grouped into one alert.

import type { VenueState } from './types.ts'

export interface Fill {
  coin: string
  px: number
  sz: number
  oid: number
  /** Realised PnL of this fill (USD). */
  closedPnl: number
  time: number
}

export interface StopFilled {
  coin: string
  sz: number
  avgPx: number
  closedPnl: number
  triggerPx: number
}

/** Group partial fills of one stop for this long before alerting. */
const GROUP_MS = 2_000
/** Forget a stop this long after it was last seen resting (it fired, was cancelled, or expired). */
const FORGET_MS = 6 * 60 * 60 * 1000

export class StopWatch {
  private known = new Map<number, { coin: string; triggerPx: number; lastSeen: number }>()
  private pending = new Map<number, { fills: Fill[]; timer: ReturnType<typeof setTimeout> }>()

  constructor(
    private readonly onFilled: (s: StopFilled) => void,
    private readonly clock: () => number = Date.now,
    private readonly groupMs = GROUP_MS,
  ) {}

  /** Call with every fresh venue snapshot. */
  observe(state: VenueState): void {
    const now = this.clock()
    for (const o of state.openOrders) {
      if (o.reduceOnly && o.isTrigger && o.triggerPx !== undefined) this.known.set(o.oid, { coin: o.coin, triggerPx: o.triggerPx, lastSeen: now })
    }
    for (const [oid, k] of this.known) if (now - k.lastSeen > FORGET_MS) this.known.delete(oid)
  }

  /** Remember a stop the moment Walk-Away places it, before the next snapshot. */
  remember(oid: number, coin: string, triggerPx: number): void {
    this.known.set(oid, { coin, triggerPx, lastSeen: this.clock() })
  }

  /** Live fills from the venue (never the subscription's initial snapshot). */
  ingest(fills: Fill[]): void {
    for (const f of fills) {
      if (!this.known.has(f.oid)) continue
      const p = this.pending.get(f.oid)
      if (p) {
        p.fills.push(f)
        continue
      }
      const entry = { fills: [f], timer: setTimeout(() => this.flush(f.oid), this.groupMs) }
      this.pending.set(f.oid, entry)
    }
  }

  private flush(oid: number): void {
    const p = this.pending.get(oid)
    const k = this.known.get(oid)
    this.pending.delete(oid)
    if (!p || !k) return
    const sz = p.fills.reduce((s, f) => s + f.sz, 0)
    const avgPx = p.fills.reduce((s, f) => s + f.px * f.sz, 0) / sz
    const closedPnl = p.fills.reduce((s, f) => s + f.closedPnl, 0)
    this.onFilled({ coin: k.coin, sz, avgPx, closedPnl, triggerPx: k.triggerPx })
  }
}
