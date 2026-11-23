// Risk assessment for the CHECK screen: which positions are covered, worst case now, worst case after one hold.
// Pure, so every number on the lens is unit-tested.

import { buildStop, hasStop } from './stops.ts'
import type { Position, VenueState, WireOrder } from './types.ts'

export const DEFAULT_STOP_PCT = 0.02

export interface PositionRisk {
  pos: Position
  covered: boolean
  /** Existing loss-side stop price, if covered. */
  stopPx: number | null
  /** Distance from mark to liquidation as a fraction, null when the venue reports none. */
  liqDist: number | null
  /** Loss from now if left as is (to the stop if covered, otherwise to liquidation / full notional). */
  lossNow: number
  /** Loss from now after one hold (planned stop for uncovered positions). */
  lossAfter: number
  /** The stop one hold would place, for uncovered positions. */
  planned: { order: WireOrder; triggerPx: number; pct: number } | null
}

export interface Assessment {
  positions: PositionRisk[]
  uncovered: number
  /** Uncovered positions one hold can actually protect. */
  plannable: number
  worstNow: number
  worstAfter: number
}

function existingStopPx(p: Position, state: VenueState): number | null {
  const long = p.szi > 0
  const stops = state.openOrders
    .filter(o => o.coin === p.coin && o.reduceOnly && o.isTrigger && o.triggerPx !== undefined)
    .map(o => o.triggerPx as number)
    .filter(px => (long ? px < p.markPx : px > p.markPx))
  if (stops.length === 0) return null
  // The nearest stop to mark is the one that fires first.
  return long ? Math.max(...stops) : Math.min(...stops)
}

/** Loss from mark if price runs to `px` (never negative). */
const lossTo = (p: Position, px: number) => Math.max(0, Math.abs(p.szi) * (p.szi > 0 ? p.markPx - px : px - p.markPx))

/** Unprotected worst case: to liquidation if the venue reports one, otherwise the whole notional. */
function unprotectedLoss(p: Position): number {
  if (p.liquidationPx !== null) return lossTo(p, p.liquidationPx)
  return Math.abs(p.szi) * p.markPx
}

export function assess(state: VenueState, stopPct = DEFAULT_STOP_PCT): Assessment {
  const positions: PositionRisk[] = state.positions
    .filter(p => p.szi !== 0)
    .map(pos => {
      const covered = hasStop(pos, state.openOrders)
      const stopPx = covered ? existingStopPx(pos, state) : null
      const liqDist = pos.liquidationPx === null ? null : Math.abs(pos.markPx - pos.liquidationPx) / pos.markPx
      if (covered && stopPx !== null) {
        const l = lossTo(pos, stopPx)
        return { pos, covered, stopPx, liqDist, lossNow: l, lossAfter: l, planned: null }
      }
      let planned: PositionRisk['planned'] = null
      try {
        planned = buildStop(pos, stopPct)
      } catch {
        // No valid stop price (e.g. tick rounding hits zero): shown uncovered, the hold skips it.
      }
      const lossNow = unprotectedLoss(pos)
      return { pos, covered: false, stopPx: null, liqDist, lossNow, lossAfter: planned ? lossTo(pos, planned.triggerPx) : lossNow, planned }
    })
    // Riskiest first: uncovered before covered, then by loss.
    .sort((a, b) => Number(a.covered) - Number(b.covered) || b.lossNow - a.lossNow)

  const cap = (x: number) => (state.accountValue !== undefined ? Math.min(x, state.accountValue) : x)
  const sum = (f: (r: PositionRisk) => number) => positions.reduce((s, r) => s + f(r), 0)
  return {
    positions,
    uncovered: positions.filter(r => !r.covered).length,
    plannable: positions.filter(r => !r.covered && r.planned).length,
    worstNow: cap(sum(r => r.lossNow)),
    worstAfter: cap(sum(r => r.lossAfter)),
  }
}
