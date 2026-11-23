// Hyperliquid perp price and size rules (tick-and-lot-size docs):
//  - price: at most 5 significant figures AND at most (6 - szDecimals) decimals.
//    Integer prices are always valid.
//  - size: at most szDecimals decimals.

const MAX_DECIMALS_PERP = 6

/** Strip trailing zeros the way the venue expects the signed string ("1479", not "1479.0"). */
export function toWire(n: number, decimals: number): string {
  const s = n.toFixed(Math.max(0, decimals))
  return s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s
}

/** Round a price to a valid perp tick (port of the official SDK's float_to_wire rounding). */
export function roundPrice(px: number, szDecimals: number): number {
  if (!Number.isFinite(px) || px <= 0) throw new Error(`bad price ${px}`)
  if (Number.isInteger(px)) return px
  const decimals = MAX_DECIMALS_PERP - szDecimals
  const fiveSig = Number(px.toPrecision(5))
  return Number(fiveSig.toFixed(decimals))
}

export function formatPrice(px: number, szDecimals: number): string {
  return toWire(roundPrice(px, szDecimals), MAX_DECIMALS_PERP - szDecimals)
}

/** True when the price is already a valid tick, without rounding. */
export function isValidPrice(px: number, szDecimals: number): boolean {
  if (Number.isInteger(px)) return true
  const decimals = MAX_DECIMALS_PERP - szDecimals
  const s = String(px)
  const frac = s.includes('.') ? s.split('.')[1]!.length : 0
  if (frac > decimals) return false
  const digits = s.replace('-', '').replace('.', '').replace(/^0+/, '')
  return digits.length <= 5
}

/** Round a size DOWN to szDecimals, so a close can never exceed the position. */
export function floorSize(sz: number, szDecimals: number): number {
  const f = 10 ** szDecimals
  // The epsilon absorbs float noise such as 2.4 * 10 = 23.999999999999996.
  return Math.floor(Math.abs(sz) * f + 1e-9) / f
}

export function formatSize(sz: number, szDecimals: number): string {
  return toWire(floorSize(sz, szDecimals), szDecimals)
}
