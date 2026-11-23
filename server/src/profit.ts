// "Lock it in": when a covered position is in profit but its stop would still lose money, offer to move the
// stop to the entry price. Pure functions + a small watcher with hysteresis so the ping fires once.

import { check } from './gate.ts'
import type { PositionRisk } from './risk.ts'
import { buildStopAt } from './stops.ts'
import type { Position, VenueState, WireOrder } from './types.ts'

/** Offer once profit from entry reaches this; forget the offer again only below RESET (no flapping at 1%). */
export const OFFER_PROFIT_PCT = 0.01
export const RESET_PROFIT_PCT = 0.005

export interface EntryOffer {
  coin: string
  pos: Position
  /** Unrealised profit from entry at mark (USD, > 0). */
  profitUsd: number
  profitPct: number
  /** Current nearest stop, and the PnL from entry if it fills there (negative: a loss). */
  stopNowPx: number
  pnlAtStopNow: number
  /** The order that puts the stop at entry. */
  entryStop: { order: WireOrder; triggerPx: number }
}

export const profitPct = (p: Position) => (p.szi > 0 ? p.markPx - p.entryPx : p.entryPx - p.markPx) / p.entryPx

/** The offer for one assessed position, or null when it does not apply or the gate would refuse the stop. */
export function entryOffer(r: PositionRisk, state: VenueState): EntryOffer | null {
  const p = r.pos
  if (!r.covered || r.stopPx === null) return null
  const long = p.szi > 0
  const pct = profitPct(p)
  if (pct < OFFER_PROFIT_PCT) return null
  // Only when the current stop would still lose money (stop worse than entry).
  if (long ? r.stopPx >= p.entryPx : r.stopPx <= p.entryPx) return null
  let entryStop
  try {
    entryStop = buildStopAt(p, p.entryPx)
    check({ type: 'order', orders: [entryStop.order], grouping: 'na' }, { state, now: state.fetchedAt, ownCancellable: new Set() })
  } catch {
    return null
  }
  const size = Math.abs(p.szi)
  return {
    coin: p.coin,
    pos: p,
    profitUsd: pct * p.entryPx * size,
    profitPct: pct,
    stopNowPx: r.stopPx,
    pnlAtStopNow: (long ? r.stopPx - p.entryPx : p.entryPx - r.stopPx) * size,
    entryStop,
  }
}

/** Tracks which coins have been offered, so each offer is pinged once until it resets. */
export class ProfitWatch {
  private offered = new Set<string>()

  /** Returns offers that are new since the last call. Coins whose offer no longer applies are reset. */
  update(risks: PositionRisk[], state: VenueState): EntryOffer[] {
    const fresh: EntryOffer[] = []
    for (const r of risks) {
      const offer = entryOffer(r, state)
      if (offer) {
        if (!this.offered.has(r.pos.coin)) {
          this.offered.add(r.pos.coin)
          fresh.push(offer)
        }
      } else if (this.offered.has(r.pos.coin)) {
        // Reset only when clearly done: stop already at/past entry, position gone, or profit well below the line.
        const stillWorse = r.stopPx !== null && (r.pos.szi > 0 ? r.stopPx < r.pos.entryPx : r.stopPx > r.pos.entryPx)
        if (!stillWorse || profitPct(r.pos) < RESET_PROFIT_PCT) this.offered.delete(r.pos.coin)
      }
    }
    for (const coin of this.offered) if (!risks.some(r => r.pos.coin === coin)) this.offered.delete(coin)
    return fresh
  }
}
