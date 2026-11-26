// Server-rendered lens screens. The client draws rows verbatim; all wording lives here.
// Canvas: 8 rows × ≤42 chars. Row 0 is the header; the client appends the data age to it.
// Glyphs: only ━ █ ─ · — ≈ … (░ and ▸ render blank on G2).

import type { EntryOffer } from './profit.ts'
import type { Assessment, PositionRisk } from './risk.ts'

export const MAX_COLS = 42

export interface Row {
  text: string
  /** Text brightness 1–4 (0 is never used). */
  level: number
}

export type HoldAction = { kind: 'protect' } | { kind: 'move_to_entry'; coin: string }

export interface View {
  screen: 'check-uncovered' | 'check-covered' | 'flat' | 'pair' | 'card' | 'link' | 'setup'
  /** Header text; the client appends `· HH:MM:SS · live Ns`. */
  header: string
  /** Rows 1..7. */
  rows: Row[]
  /** What a hold does on this screen, if anything. `barRow` indexes `rows`; the row after it shows `summary`. */
  hold?: { action: HoldAction; barRow: number; summary: string }
  /** What a tap does on this screen (never an order). */
  tap?: { kind: 'dismiss'; coin: string }
}

export interface ViewOptions {
  /** Venue label in the header: "testnet", or "FIXTURE" in dev mode. */
  venue?: string
  /** No agent key: never offer a hold. */
  readOnly?: boolean
  since?: string
  /** A stop filled since the last placement: the since line is brighter (the return card). */
  sinceFilled?: boolean
}

const MAX_POSITION_ROWS = 3
const LABEL_COLS = 14

export function money(x: number): string {
  const a = Math.abs(x)
  // Under $10, show cents so a small but real amount never reads as "$0".
  const body = a > 0.005 && a < 9.995 ? a.toFixed(2) : Math.round(a).toLocaleString('en-US')
  return `${x < 0 && body !== '0' ? '-' : ''}$${body}`
}

/**
 * Prices never use thousands separators: in the G2 font "." and "," look nearly identical,
 * so "71.003" read as "71,003". With no grouping, any mark in a price is the decimal point.
 */
export function price(x: number): string {
  const trim = (s: string) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s)
  if (x >= 10_000) return String(Math.round(x))
  if (x >= 100) return trim(x.toFixed(1))
  if (x >= 1) return trim(x.toFixed(2))
  return trim(x.toPrecision(4))
}

const pct = (f: number) => `${f < 0.1 ? (f * 100).toFixed(1) : Math.round(f * 100)}%`

/** `prefix` + as many whole items as fit, then "+N more". Never cuts a number in half (review S4). */
export function pack(prefix: string, items: string[], max = MAX_COLS): string {
  for (let k = items.length; k >= 0; k--) {
    const rest = items.length - k
    const shown = items.slice(0, k).join(' · ')
    const line = prefix + shown + (rest ? `${k ? ' · ' : ''}+${rest} more` : '')
    if (line.length <= max) return line
  }
  return prefix.slice(0, max)
}

function label(r: Pick<PositionRisk, 'pos'>): string {
  const side = r.pos.szi > 0 ? 'long' : 'short'
  const lev = r.pos.leverage ? ` ${r.pos.leverage.value}x` : ''
  const full = `${r.pos.coin} ${side}${lev}`
  if (full.length <= LABEL_COLS) return full.padEnd(LABEL_COLS)
  const short = `${r.pos.coin} ${side}`
  if (short.length <= LABEL_COLS) return short.padEnd(LABEL_COLS)
  return `${r.pos.coin.slice(0, LABEL_COLS - side.length - 2)}… ${side}`
}

function positionRow(r: PositionRisk): Row {
  if (!r.covered) {
    const liq = r.liqDist === null ? 'no liq price' : r.liqDist >= 1 ? 'liq far' : `liq ${pct(r.liqDist)}`
    const what = r.stopPx !== null ? 'PART STOP' : 'NO STOP'
    // Brightness = urgency: within 10% of liquidation is brightest.
    const level = r.liqDist !== null && r.liqDist < 0.1 ? 4 : 3
    return { text: `${label(r)} ${what.padEnd(9)} ${liq}`, level }
  }
  const base = `${label(r)} stop ${price(r.stopPx!).padEnd(7)}`
  // "BE": these stops lose nothing vs entry (risk is still profit given back from now).
  // Tolerance: rounding only (0.02% of notional, capped at $0.50), so a small position's real loss is never called BE.
  const tol = Math.min(0.5, 0.0002 * Math.abs(r.pos.szi) * r.pos.entryPx)
  const be = r.pnlAtStops !== null && r.pnlAtStops >= -tol
  const withBe = `${base} BE risk ${money(r.lossNow)}`
  return { text: be && withBe.length <= MAX_COLS ? withBe : `${base} risk ${money(r.lossNow)}`, level: 1 }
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

export function checkView(a: Assessment, opts: ViewOptions = {}): View {
  const header = `WALK-AWAY · ${opts.venue ?? 'testnet'}`
  if (a.positions.length === 0) {
    return {
      screen: 'flat',
      header,
      rows: pad([{ text: 'FLAT · nothing to cover', level: 2 }, { text: opts.since ?? '', level: opts.sinceFilled ? 3 : 1 }, { text: 'double-tap exits', level: 1 }], 7),
    }
  }

  const posRows = positionRows(a)

  if (a.uncovered === 0) {
    return {
      screen: 'check-covered',
      header,
      rows: pad(
        [
          { text: 'ALL COVERED · safe to walk away', level: 3 },
          ...posRows,
          { text: `Worst case to stops   ≈ ${money(-a.worstNow)}`, level: 2 },
          // Brighter when a stop filled (the return card).
          { text: opts.since ?? '', level: opts.sinceFilled ? 3 : 1 },
          { text: 'nothing to do · double-tap exits', level: 1 },
        ].slice(0, 7),
        7,
      ),
    }
  }

  const n = a.plannable
  const stops = `${n} stop${n === 1 ? '' : 's'}`
  // "up to" when the number is a ceiling (account cap, or no liquidation price) rather than a level (review S6).
  const now = `${a.worstNowIsCeiling ? 'up to ' : ''}${money(-a.worstNow)}`
  const rows: Row[] = [
    ...posRows,
    ...Array.from({ length: MAX_POSITION_ROWS - posRows.length }, () => ({ text: '', level: 1 })),
    { text: `If you leave now      ${now}`, level: 4 },
    // "≈": a stop-market can fill past its trigger (up to the 10% limit) on a thin book.
    { text: `After one hold        ≈ ${money(-a.worstAfter)}`, level: 3 },
  ]
  if (opts.readOnly) {
    rows.push({ text: 'READ-ONLY · no key to place stops', level: 3 }, { text: 'add stops on the exchange', level: 1 })
    return { screen: 'check-uncovered', header, rows }
  }
  if (n === 0) {
    rows.push({ text: "can't size a stop · use the exchange", level: 3 }, { text: '', level: 1 })
    return { screen: 'check-uncovered', header, rows }
  }
  rows.push({ text: `HOLD = place ${stops}`, level: 4 }, { text: 'release early = nothing sent', level: 1 })
  return { screen: 'check-uncovered', header, rows, hold: { action: { kind: 'protect' }, barRow: 5, summary: `keep holding · ${stops} · release = cancel` } }
}

/** Shown before CHECK while Telegram is enabled but no chat is paired. Tap skips it for this session. */
export function pairView(code: string, bot: string, venue = 'testnet'): View {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`
  return {
    screen: 'pair',
    header: `WALK-AWAY · ${venue}`,
    rows: pad(
      [
        { text: 'Link Telegram for receipts and alerts', level: 2 },
        { text: '', level: 1 },
        { text: `Code   ${spaced}`, level: 4 },
        { text: `Send  /pair ${code}`.slice(0, MAX_COLS), level: 3 },
        { text: `to ${bot}`.slice(0, MAX_COLS), level: 3 },
        { text: '', level: 1 },
        { text: 'waiting… · tap = skip for now', level: 1 },
      ],
      7,
    ),
  }
}

/** Multi-user: glasses not linked yet. `site` is the short web address, e.g. "walkaway.app/link". */
export function linkView(code: string, site: string): View {
  const spaced = `${code.slice(0, 3)} ${code.slice(3)}`
  return {
    screen: 'link',
    header: 'WALK-AWAY · setup',
    rows: pad(
      [
        { text: 'Link these glasses to your account', level: 2 },
        { text: '', level: 1 },
        { text: `Go to  ${site}`.slice(0, MAX_COLS), level: 3 },
        { text: `Code   ${spaced}`, level: 4 },
        { text: '', level: 1 },
        { text: 'waiting… · code changes every 10 min', level: 1 },
        { text: 'double-tap exits', level: 1 },
      ],
      7,
    ),
  }
}

/** Multi-user: linked glasses, but the account has no active Walk-Away key (expired, disconnected). */
export function setupView(site: string, why: string): View {
  return {
    screen: 'setup',
    header: 'WALK-AWAY · setup',
    rows: pad(
      [
        { text: why.slice(0, MAX_COLS), level: 3 },
        { text: '', level: 1 },
        { text: 'Finish setup on the website:', level: 2 },
        { text: site.slice(0, MAX_COLS), level: 4 },
        { text: '', level: 1 },
        { text: 'nothing can be sent until then', level: 1 },
        { text: 'double-tap exits', level: 1 },
      ],
      7,
    ),
  }
}

/** Net result vs entry: "break-even" within 50 cents, else "net +$48" / "net -$113". */
export function net(pnl: number): string {
  if (Math.abs(pnl) < 0.5) return 'break-even'
  return `net ${pnl > 0 ? '+' : ''}${money(pnl)}`
}

/**
 * CARD: one position, one offer. Hold = move the stop to entry; tap = leave it (nothing sent).
 * "risk" always means loss from now (as on CHECK); "net" is the result vs entry (review S3).
 */
export function cardView(o: EntryOffer, venue = 'testnet'): View {
  const col = 15
  return {
    screen: 'card',
    header: `WALK-AWAY · ${venue}`,
    rows: [
      { text: `${label({ pos: o.pos }).trim()} · up ${money(o.profitUsd)}`, level: 3 },
      { text: `mark ${price(o.pos.markPx)} · entry ${price(o.pos.entryPx)}`, level: 2 },
      { text: `${'stops now'.padEnd(col)}risk ${money(o.riskNow)} · ${net(o.pnlAtStopNow)}`.slice(0, MAX_COLS), level: 2 },
      { text: `${'stop at entry'.padEnd(col)}risk ${money(o.riskAfter)} · ${net(o.pnlAfter)}`.slice(0, MAX_COLS), level: 3 },
      { text: '', level: 1 },
      { text: 'HOLD = move stop to entry', level: 4 },
      { text: 'tap = leave it · nothing sent', level: 1 },
    ],
    hold: { action: { kind: 'move_to_entry', coin: o.coin }, barRow: 5, summary: 'keep holding · release = cancel' },
    tap: { kind: 'dismiss', coin: o.coin },
  }
}
