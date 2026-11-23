// "Lock it in": when a covered position is in profit but its stops would still lose money vs entry, offer to
// move the losing part of the cover to the entry price. Pure functions + a watcher with hysteresis and cooldown.

import { check } from './gate.ts'
import type { PositionRisk } from './risk.ts'
import { buildStopAt } from './stops.ts'
import type { Position, VenueState, WireOrder } from './types.ts'

/** Ping once profit from entry reaches OFFER; the card stays valid down to RESET (no flapping at 1%: review B1). */
export const OFFER_PROFIT_PCT = 0.01
export const RESET_PROFIT_PCT = 0.005
/** Stops losing less than this vs entry are "already at entry" (no "$0" pings: review S1). */
export const MIN_LOSS_USD = 0.5
/** At most one ping per coin in this window, across restarts (review S2). */
export const PING_COOLDOWN_MS = 30 * 60 * 1000

export interface EntryOffer {
  coin: string
  pos: Position
  /** Unrealised profit from entry at mark (USD, > 0). */
  profitUsd: number
  profitPct: number
  /** Farthest stop that would fill now, and the PnL vs entry if all current stops fill (negative). */
  stopNowPx: number
  pnlAtStopNow: number
  /** Loss from mark (giving back profit) if the current stops fill, and after the move. */
  riskNow: number
  riskAfter: number
  /** PnL vs entry if the stops fill after the move (0 = break-even; > 0 when better stops are kept). */
  pnlAfter: number
  /** The new full-size stop at entry (rounded to the safe side of entry). */
  entryStop: { order: WireOrder; triggerPx: number }
  /** Current stops worse than entry: the ones the move replaces (only Walk-Away's own are cancelled). */
  replacedOids: number[]
}

export const profitPct = (p: Position) => (p.szi > 0 ? p.markPx - p.entryPx : p.entryPx - p.markPx) / p.entryPx

/** True while the stops would still lose money vs entry (stop-by-stop: review B2). */
export const stopsLose = (r: PositionRisk) => r.covered && r.pnlAtStops !== null && r.pnlAtStops < -MIN_LOSS_USD

/**
 * The offer for one assessed position, or null when it does not apply or the gate would refuse the stop.
 * `minPct` is OFFER_PROFIT_PCT for a new ping, RESET_PROFIT_PCT for keeping/acting on an offer already made.
 */
export function entryOffer(r: PositionRisk, state: VenueState, minPct = OFFER_PROFIT_PCT): EntryOffer | null {
  const p = r.pos
  if (!stopsLose(r) || r.stopPx === null) return null
  const pct = profitPct(p)
  if (pct < minPct) return null
  const long = p.szi > 0
  let entryStop
  try {
    entryStop = buildStopAt(p, p.entryPx)
    check({ type: 'order', orders: [entryStop.order], grouping: 'na' }, { state, now: state.fetchedAt, ownCancellable: new Set() })
  } catch {
    return null
  }
  // After the move: stops at/better than the entry stop still fire first; the entry stop covers the rest.
  const better = r.tranches.filter(t => (long ? t.px >= entryStop.triggerPx : t.px <= entryStop.triggerPx))
  const keptSize = better.reduce((s, t) => s + t.sz, 0)
  const rest = Math.max(0, Math.abs(p.szi) - keptSize)
  const riskAfter = better.reduce((s, t) => s + Math.abs(p.markPx - t.px) * t.sz, 0) + rest * Math.abs(p.markPx - entryStop.triggerPx)
  const dir = long ? 1 : -1
  const pnlAfter = better.reduce((s, t) => s + dir * (t.px - p.entryPx) * t.sz, 0) + rest * dir * (entryStop.triggerPx - p.entryPx)
  return {
    coin: p.coin,
    pos: p,
    pnlAfter,
    profitUsd: pct * p.entryPx * Math.abs(p.szi),
    profitPct: pct,
    stopNowPx: r.stopPx,
    pnlAtStopNow: r.pnlAtStops!,
    riskNow: r.lossNow,
    riskAfter,
    entryStop,
    replacedOids: r.tranches.filter(t => !better.includes(t)).map(t => t.oid),
  }
}

/**
 * Tracks offers per coin. A coin is "offered" from its ping until a clear reset (stops no longer lose, profit
 * under RESET, or the position is gone). Pings respect a per-coin cooldown that survives restarts.
 */
export class ProfitWatch {
  private offered = new Map<string, number>() // coin -> when offered
  private dismissed = new Set<string>()

  constructor(
    private readonly lastPing: Map<string, number> = new Map(),
    private readonly onPersist: () => void = () => {},
  ) {}

  /** Returns offers to ping now. */
  update(risks: PositionRisk[], state: VenueState, now: number): EntryOffer[] {
    const ping: EntryOffer[] = []
    for (const r of risks) {
      const coin = r.pos.coin
      if (this.offered.has(coin)) {
        if (!stopsLose(r) || profitPct(r.pos) < RESET_PROFIT_PCT) {
          this.offered.delete(coin)
          this.dismissed.delete(coin)
        }
        continue
      }
      const offer = entryOffer(r, state, OFFER_PROFIT_PCT)
      if (!offer) continue
      this.offered.set(coin, now)
      if (now - (this.lastPing.get(coin) ?? 0) >= PING_COOLDOWN_MS) {
        this.lastPing.set(coin, now)
        this.onPersist()
        ping.push(offer)
      }
    }
    for (const coin of this.offered.keys()) {
      if (!risks.some(r => r.pos.coin === coin)) {
        this.offered.delete(coin)
        this.dismissed.delete(coin)
      }
    }
    return ping
  }

  /** Coins whose card should show, most recent first (offered, not dismissed). */
  cards(): string[] {
    return [...this.offered.entries()].filter(([c]) => !this.dismissed.has(c)).sort((a, b) => b[1] - a[1]).map(([c]) => c)
  }

  /** Tap = leave it: hidden until the offer resets and comes back. */
  dismiss(coin: string): void {
    this.dismissed.add(coin)
  }

  /** The stop was moved: the next update will reset the coin; hide the card now. */
  done(coin: string): void {
    this.offered.delete(coin)
    this.dismissed.delete(coin)
  }

  get pings(): ReadonlyMap<string, number> {
    return this.lastPing
  }
}
