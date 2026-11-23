// Builds the reduce-only stop for one position. Pure, so it can be unit-tested.

import { formatPrice, formatSize } from './rounding.ts'
import type { Position, WireOrder } from './types.ts'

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

/** True when a reduce-only stop on the loss side already covers this position. */
export function hasStop(p: Position, orders: { coin: string; reduceOnly: boolean; isTrigger: boolean; triggerPx?: number }[]): boolean {
  const long = p.szi > 0
  return orders.some(
    o => o.coin === p.coin && o.reduceOnly && o.isTrigger && o.triggerPx !== undefined && (long ? o.triggerPx < p.markPx : o.triggerPx > p.markPx),
  )
}
