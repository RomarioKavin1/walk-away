// Risk assessment for the CHECK screen: which positions are covered, worst case now, worst case after one hold.
// Pure, so every number on the lens is unit-tested.

import { check } from './gate.ts'
import { buildStop, coverage } from './stops.ts'
import type { Position, VenueState, WireOrder } from './types.ts'

export const DEFAULT_STOP_PCT = 0.02

export interface PositionRisk {
  pos: Position
  covered: boolean
  /** Nearest qualifying stop price (also set for partial cover). */
  stopPx: number | null
  /** Distance from mark to liquidation as a fraction, null when the venue reports none. */
  liqDist: number | null
  /** Loss from now if left as is (to the stop if covered, otherwise to liquidation / full notional). */
  lossNow: number
  /** True when lossNow is a ceiling rather than a level (no liquidation price: price to zero / doubling). */
  lossNowIsCeiling: boolean
  /** Loss from now after one hold, assuming the stop fills at its trigger. */
  lossAfter: number
  /** For covered positions: the stops that would fill (nearest first) and the PnL vs entry if they all do. */
  tranches: { oid: number; px: number; sz: number }[]
  pnlAtStops: number | null
  /** The stop one hold would place: only set when the gate would accept it (review S5). */
  planned: { order: WireOrder; triggerPx: number; pct: number } | null
}

export interface Assessment {
  positions: PositionRisk[]
  uncovered: number
  /** Uncovered positions one hold can actually protect. */
  plannable: number
  worstNow: number
  worstAfter: number
  /** True when "now" is an upper bound (account cap applied, or a position without a liquidation price). */
  worstNowIsCeiling: boolean
}

/** Loss from mark if price runs to `px` (never negative). */
const lossTo = (p: Position, px: number) => Math.max(0, Math.abs(p.szi) * (p.szi > 0 ? p.markPx - px : px - p.markPx))

function plan(pos: Position, state: VenueState, stopPct: number): PositionRisk['planned'] {
  try {
    const planned = buildStop(pos, stopPct)
    // Same rules the gate applies at commit, on this snapshot. A stop the gate would refuse is never offered.
    check({ type: 'order', orders: [planned.order], grouping: 'na' }, { state, now: state.fetchedAt, ownCancellable: new Set() })
    return planned
  } catch {
    return null
  }
}

export function assess(state: VenueState, stopPct = DEFAULT_STOP_PCT): Assessment {
  const positions: PositionRisk[] = state.positions
    .filter(p => p.szi !== 0)
    .map(pos => {
      const cov = coverage(pos, state.openOrders)
      const liqDist = pos.liquidationPx === null ? null : Math.abs(pos.markPx - pos.liquidationPx) / pos.markPx
      if (cov.covered && cov.stopPx !== null) {
        const l = cov.lossToStops
        const long = pos.szi > 0
        const pnlAtStops = cov.tranches.reduce((s, t) => s + (long ? t.px - pos.entryPx : pos.entryPx - t.px) * t.sz, 0)
        return { pos, covered: true, stopPx: cov.stopPx, liqDist, lossNow: l, lossNowIsCeiling: false, lossAfter: l, tranches: cov.tranches, pnlAtStops, planned: null }
      }
      // Uncovered (or only partly covered): risk runs to liquidation, or to the full notional without one.
      const ceiling = pos.liquidationPx === null
      const lossNow = ceiling ? Math.abs(pos.szi) * pos.markPx : lossTo(pos, pos.liquidationPx as number)
      const planned = plan(pos, state, stopPct)
      return {
        pos,
        covered: false,
        stopPx: cov.stopPx,
        liqDist,
        lossNow,
        lossNowIsCeiling: ceiling,
        lossAfter: planned ? lossTo(pos, planned.triggerPx) : lossNow,
        tranches: cov.tranches,
        pnlAtStops: null,
        planned,
      }
    })
    // Riskiest first: uncovered before covered, then by loss.
    .sort((a, b) => Number(a.covered) - Number(b.covered) || b.lossNow - a.lossNow)

  const sum = (f: (r: PositionRisk) => number) => positions.reduce((s, r) => s + f(r), 0)
  const rawNow = sum(r => r.lossNow)
  const acct = state.accountValue
  // Cross margin shares equity, so summed per-position losses double count; the account value bounds them.
  const capped = acct !== undefined && rawNow > acct
  return {
    positions,
    uncovered: positions.filter(r => !r.covered).length,
    plannable: positions.filter(r => !r.covered && r.planned).length,
    worstNow: capped ? acct : rawNow,
    worstAfter: acct !== undefined ? Math.min(sum(r => r.lossAfter), acct) : sum(r => r.lossAfter),
    worstNowIsCeiling: capped || positions.some(r => !r.covered && r.lossNowIsCeiling),
  }
}
