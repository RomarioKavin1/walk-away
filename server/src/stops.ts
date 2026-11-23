// Builds the reduce-only stop for one position. Pure, so it can be unit-tested.

import { formatPrice, formatSize } from './rounding.ts'
import type { OpenOrder, Position, WireOrder } from './types.ts'

/** Stop-market worst acceptable price: 10% past the trigger (the venue's stop-market slippage). */
const STOP_SLIPPAGE = 0.1

/**
 * Stop at `stopPct` from mark on the loss side, clamped to half the liquidation distance,
 * so the stop always triggers before liquidation.
 */
export function buildStop(p: Position, stopPct: number): { order: WireOrder; triggerPx: number; pct: number } {
  const long = p.szi > 0
  let pct = stopPct
  if (p.liquidationPx !== null) {
    const liqDist = Math.abs(p.markPx - p.liquidationPx) / p.markPx
    pct = Math.min(pct, liqDist / 2)
  }
  const rawTrigger = long ? p.markPx * (1 - pct) : p.markPx * (1 + pct)
  const triggerStr = formatPrice(rawTrigger, p.szDecimals)
  const limit = long ? Number(triggerStr) * (1 - STOP_SLIPPAGE) : Number(triggerStr) * (1 + STOP_SLIPPAGE)
  return {
    triggerPx: Number(triggerStr),
    pct,
    order: {
      a: p.asset,
      b: !long,
      p: formatPrice(limit, p.szDecimals),
      s: formatSize(Math.abs(p.szi), p.szDecimals),
      r: true,
      t: { trigger: { isMarket: true, triggerPx: triggerStr, tpsl: 'sl' } },
    },
  }
}

export interface Coverage {
  covered: boolean
  /** Nearest qualifying stop to mark (fires first), or null. */
  stopPx: number | null
}

/**
 * A position is covered only when qualifying stops cover its FULL size (review B1).
 * Qualifying = same coin, reduce-only trigger, opposite side to the position, trigger on the loss side of mark
 * and before liquidation. A position TP/SL (isPositionTpsl) covers the whole position whatever its size field says.
 */
export function coverage(p: Position, orders: OpenOrder[]): Coverage {
  const long = p.szi > 0
  const qualifying = orders.filter(
    o =>
      o.coin === p.coin &&
      o.reduceOnly &&
      o.isTrigger &&
      o.triggerPx !== undefined &&
      o.side === (long ? 'A' : 'B') &&
      (long ? o.triggerPx < p.markPx : o.triggerPx > p.markPx) &&
      (p.liquidationPx === null || (long ? o.triggerPx > p.liquidationPx : o.triggerPx < p.liquidationPx)),
  )
  if (qualifying.length === 0) return { covered: false, stopPx: null }
  const size = qualifying.reduce((s, o) => s + o.sz, 0)
  const full = qualifying.some(o => o.isPositionTpsl) || size >= Math.abs(p.szi) - 1e-9
  const pxs = qualifying.map(o => o.triggerPx as number)
  return { covered: full, stopPx: long ? Math.max(...pxs) : Math.min(...pxs) }
}

export function hasStop(p: Position, orders: OpenOrder[]): boolean {
  return coverage(p, orders).covered
}
