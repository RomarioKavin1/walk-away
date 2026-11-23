// Detects stop fills while the lens is closed: remembers every resting stop seen in open orders, then matches
// live fills by order id. Partial fills of one stop are grouped into one alert.

import type { OpenOrder, VenueState } from './types.ts'

/** A stop-loss, not a take-profit: by the venue's order type when known, else by side of mark. */
export function isStopLoss(o: OpenOrder, state: VenueState): boolean {
  if (o.kind) return o.kind === 'stop'
  const pos = state.positions.find(p => p.coin === o.coin && p.szi !== 0)
  if (!pos || o.triggerPx === undefined) return false
  return pos.szi > 0 ? o.triggerPx < pos.markPx : o.triggerPx > pos.markPx
}

export interface Fill {
  coin: string
  px: number
  sz: number
  oid: number
  /** Unique trade id: dedupes a fill seen live and again in a reconnect snapshot. */
  tid?: number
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

const SEEN_TIDS_MAX = 5_000

export class StopWatch {
  private known = new Map<number, { coin: string; triggerPx: number; lastSeen: number }>()
  private pending = new Map<number, { fills: Fill[]; timer: ReturnType<typeof setTimeout> }>()
  private seenTids = new Set<number>()
  /** Fills older than this were before the server started watching: never alerted (no stale alerts on boot). */
  private readonly watermark: number

  constructor(
    private readonly onFilled: (s: StopFilled) => void,
    private readonly clock: () => number = Date.now,
    private readonly groupMs = GROUP_MS,
  ) {
    this.watermark = clock()
  }

  /** Call with every fresh venue snapshot. Only stop-losses are tracked, never take-profits (review S4). */
  observe(state: VenueState): void {
    const now = this.clock()
    for (const o of state.openOrders) {
      if (!(o.reduceOnly && o.isTrigger && o.triggerPx !== undefined)) continue
      if (!isStopLoss(o, state)) continue
      this.known.set(o.oid, { coin: o.coin, triggerPx: o.triggerPx, lastSeen: now })
    }
    for (const [oid, k] of this.known) if (now - k.lastSeen > FORGET_MS) this.known.delete(oid)
  }

  /** Remember a stop the moment Walk-Away places it, before the next snapshot. */
  remember(oid: number, coin: string, triggerPx: number): void {
    this.known.set(oid, { coin, triggerPx, lastSeen: this.clock() })
  }

  /**
   * Fills from the venue, live or from a (re)subscribe snapshot. Snapshot fills that happened while the socket
   * was down are still alerted (review S1); anything before the server started, or already seen, is skipped.
   */
  ingest(fills: Fill[]): void {
    for (const f of fills) {
      if (f.time < this.watermark) continue
      if (f.tid !== undefined) {
        if (this.seenTids.has(f.tid)) continue
        this.seenTids.add(f.tid)
        if (this.seenTids.size > SEEN_TIDS_MAX) this.seenTids.delete(this.seenTids.values().next().value as number)
      }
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
