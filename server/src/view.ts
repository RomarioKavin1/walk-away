// Server-rendered lens screens. The client draws rows verbatim; all wording lives here.
// Canvas: 8 rows × ~42 chars. Row 0 is the header; the client appends the data age to it.
// Glyphs: only ━ █ ─ · — ≈ … (░ and ▸ render blank on G2).

import type { Assessment, PositionRisk } from './risk.ts'

export interface Row {
  text: string
  /** Text brightness 1–4 (0 is never used). */
  level: number
}

export type HoldAction = { kind: 'protect' }

export interface View {
  screen: 'check-uncovered' | 'check-covered' | 'flat'
  /** Header text; the client appends `· HH:MM:SS · live Ns`. */
  header: string
  /** Rows 1..7. */
  rows: Row[]
  /** What a hold does on this screen, if anything. Index of the row that becomes the hold bar. */
  hold?: { action: HoldAction; barRow: number; summary: string }
}

const MAX_POSITION_ROWS = 3

export function money(x: number): string {
  const r = Math.round(Math.abs(x))
  return `${x < 0 ? '-' : ''}$${r.toLocaleString('en-US')}`
}

export function price(x: number): string {
  if (x >= 10_000) return Math.round(x).toLocaleString('en-US')
  if (x >= 100) return x.toLocaleString('en-US', { maximumFractionDigits: 1 })
  if (x >= 1) return x.toLocaleString('en-US', { maximumFractionDigits: 3 })
  return x.toPrecision(4)
}

const pct = (f: number) => `${f < 0.1 ? (f * 100).toFixed(1) : Math.round(f * 100)}%`

function label(r: PositionRisk): string {
  const side = r.pos.szi > 0 ? 'long' : 'short'
  const lev = r.pos.leverage ? ` ${r.pos.leverage.value}x` : ''
  return `${r.pos.coin} ${side}${lev}`
}

function positionRow(r: PositionRisk): Row {
  if (!r.covered) {
    const liq = r.liqDist === null ? 'no liq' : r.liqDist >= 1 ? 'liq far' : `liq ${pct(r.liqDist)}`
    // Brightness = urgency: closer to liquidation is brighter. NO STOP is never dimmer than 3.
    const level = r.liqDist !== null && r.liqDist < 0.1 ? 4 : 3
    return { text: `${label(r).padEnd(16)} NO STOP   ${liq}`, level }
  }
  return { text: `${label(r).padEnd(16)} stop ${price(r.stopPx!).padEnd(9)} risk ${money(r.lossNow)}`, level: 1 }
}

/** Up to 3 rows. With more positions: the 2 riskiest, then "+N more · U without stop". */
function positionRows(a: Assessment): Row[] {
  if (a.positions.length <= MAX_POSITION_ROWS) return a.positions.map(positionRow)
  const head = a.positions.slice(0, MAX_POSITION_ROWS - 1)
  const rest = a.positions.slice(MAX_POSITION_ROWS - 1)
  const u = rest.filter(r => !r.covered).length
  return [
    ...head.map(positionRow),
    { text: `+${rest.length} more${u ? ` · ${u} without stop` : ' · all covered'}`, level: u ? 3 : 1 },
  ]
}

const pad = (rows: Row[], n: number) => [...rows, ...Array.from({ length: Math.max(0, n - rows.length) }, () => ({ text: '', level: 1 }))]

export function checkView(a: Assessment, since?: string): View {
  if (a.positions.length === 0) {
    return {
      screen: 'flat',
      header: 'WALK-AWAY · testnet',
      rows: pad([{ text: 'FLAT · nothing to cover', level: 2 }, { text: '', level: 1 }, { text: 'double-tap exits', level: 1 }], 7),
    }
  }

  const posRows = positionRows(a)

  if (a.uncovered === 0) {
    return {
      screen: 'check-covered',
      header: 'WALK-AWAY · testnet',
      rows: pad(
        [
          { text: 'ALL COVERED · safe to walk away', level: 3 },
          ...posRows,
          { text: `Worst case to stops   ${money(-a.worstNow)}`, level: 2 },
          { text: since ?? '', level: 1 },
          { text: 'nothing to do · double-tap exits', level: 1 },
        ].slice(0, 7),
        7,
      ),
    }
  }

  const n = a.plannable
  const stops = `${n} stop${n === 1 ? '' : 's'}`
  const rows: Row[] = [
    ...posRows,
    ...Array.from({ length: MAX_POSITION_ROWS - posRows.length }, () => ({ text: '', level: 1 })),
    { text: `If you leave now      ${money(-a.worstNow)}`, level: 4 },
    { text: `After one hold        ${money(-a.worstAfter)}`, level: 3 },
    n > 0 ? { text: `HOLD = place ${stops}`, level: 4 } : { text: "can't size a stop · use the exchange", level: 3 },
    { text: n > 0 ? 'release early = nothing sent' : '', level: 1 },
  ]
  if (n === 0) return { screen: 'check-uncovered', header: 'WALK-AWAY · testnet', rows }
  return {
    screen: 'check-uncovered',
    header: 'WALK-AWAY · testnet',
    rows,
    hold: { action: { kind: 'protect' }, barRow: 5, summary: `PLACING ${stops.toUpperCase()}` },
  }
}
