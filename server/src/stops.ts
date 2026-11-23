// Builds the reduce-only stop for one position. Pure, so it can be unit-tested.

import { formatPrice, formatSize, roundPrice, toWire } from './rounding.ts'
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

/** One valid price tick at this price (5 significant figures and 6 − szDecimals decimals; integers always valid). */
export function tickAt(px: number, szDecimals: number): number {
  if (px >= 100_000) return 1
  return Math.max(10 ** (Math.floor(Math.log10(px)) - 4), 10 ** -(6 - szDecimals))
}

/**
 * Round a stop trigger to a valid tick on the SAFE side: never below `px` for a long's stop, never above for a
 * short's, so "stop at entry" can never round to a small loss (review S1).
 */
export function roundStopSafe(px: number, szDecimals: number, long: boolean): number {
  let r = roundPrice(px, szDecimals)
  const tick = tickAt(px, szDecimals)
  if (long && r < px - 1e-12) r = roundPrice(r + tick, szDecimals)
  if (!long && r > px + 1e-12) r = roundPrice(r - tick, szDecimals)
  // Last resort (e.g. non-integer prices >= 100,000, where 5 significant figures would round to tens):
  // integers are always valid prices, so take the integer on the safe side (task-4 review S1).
  if (long && r < px - 1e-12) r = Math.ceil(px)
  if (!long && r > px + 1e-12) r = Math.floor(px)
  return r
}

/** A full-size reduce-only stop-market at a trigger price, rounded to the safe side (e.g. the entry price). */
export function buildStopAt(p: Position, triggerPx: number): { order: WireOrder; triggerPx: number } {
  const long = p.szi > 0
  const triggerStr = toWire(roundStopSafe(triggerPx, p.szDecimals, long), 6 - p.szDecimals)
  const limit = long ? Number(triggerStr) * (1 - STOP_SLIPPAGE) : Number(triggerStr) * (1 + STOP_SLIPPAGE)
  return {
    triggerPx: Number(triggerStr),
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
  /** Price of the last stop needed to cover the full size (nearest-first), or the farthest one if partial. */
  stopPx: number | null
  /** Loss from mark if every needed stop fills at its trigger, filling nearest-first up to the position size. */
  lossToStops: number
  /** The stops that would fill, nearest first, with the size each one takes (sums to the covered size). */
  tranches: { oid: number; px: number; sz: number }[]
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
  if (qualifying.length === 0) return { covered: false, stopPx: null, lossToStops: 0, tranches: [] }
  // Nearest to mark fires first. A position TP/SL counts as the full size (review N1: split-price cover).
  const nearestFirst = [...qualifying].sort((a, b) => (long ? b.triggerPx! - a.triggerPx! : a.triggerPx! - b.triggerPx!))
  const total = Math.abs(p.szi)
  let filled = 0
  let loss = 0
  let lastPx: number | null = null
  const tranches: Coverage['tranches'] = []
  for (const o of nearestFirst) {
    if (filled >= total - 1e-9) break
    const take = o.isPositionTpsl ? total - filled : Math.min(o.sz, total - filled)
    loss += take * Math.abs(p.markPx - o.triggerPx!)
    filled += take
    lastPx = o.triggerPx!
    tranches.push({ oid: o.oid, px: o.triggerPx!, sz: take })
  }
  return { covered: filled >= total - 1e-9, stopPx: lastPx, lossToStops: loss, tranches }
}

export function hasStop(p: Position, orders: OpenOrder[]): boolean {
  return coverage(p, orders).covered
}
