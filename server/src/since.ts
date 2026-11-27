// "since 13:05 · 2 stops placed · 1 filled": the receipt that stays on CHECK, and the return card.
// Anchored on the last time Walk-Away placed or moved stops (not on lens sessions, which the server can't see
// reliably: task-4 review B1/S2/S6). Says "0 filled", never "nothing changed": manual closes, TPs and
// liquidations are not tracked here, so the line only claims what it knows.

export type EventKind = 'placed' | 'moved' | 'filled'

export interface SinceData {
  last: { t: number; kind: 'placed' | 'moved'; n: number } | null
  fills: number[]
}

/** Placements within this window of each other count as one action (e.g. retries). */
const MERGE_MS = 60_000
const MAX_COLS = 42

export class Since {
  constructor(
    private data: SinceData = { last: null, fills: [] },
    private readonly onChange: () => void = () => {},
  ) {}

  get snapshot(): SinceData {
    return this.data
  }

  record(kind: EventKind, now: number, n = 1): void {
    if (kind === 'filled') {
      if (this.data.last && now >= this.data.last.t) this.data.fills.push(now)
    } else if (this.data.last && this.data.last.kind === kind && now - this.data.last.t < MERGE_MS) {
      this.data.last.n += n
    } else {
      this.data = { last: { t: now, kind, n }, fills: [] }
    }
    this.onChange()
  }

  /** Fills since the last placement (for brightness). */
  get filled(): number {
    return this.data.fills.length
  }

  /** The line for the lens, or '' before Walk-Away has placed anything. `fmt` turns a timestamp into HH:MM. */
  /** `fillsWatched`: without the fills watcher (no Telegram link) a fill count would always read 0, so omit it. */
  line(fmt: (t: number) => string, fillsWatched = true): string {
    const last = this.data.last
    if (!last) return ''
    const f = this.data.fills.length
    const head = `since ${fmt(last.t)} · `
    const tail = fillsWatched ? ` · ${f} filled` : ''
    const what =
      last.kind === 'placed'
        ? [`${last.n} stop${last.n === 1 ? '' : 's'} placed`, `${last.n} placed`]
        : [last.n === 1 ? 'stop moved to entry' : `${last.n} stops moved to entry`, `${last.n} moved`]
    for (const w of what) {
      const line = `${head}${w}${tail}`
      if (line.length <= MAX_COLS) return line
    }
    return `${head}${what[1]}${tail}`.slice(0, MAX_COLS)
  }
}

/** HH:MM in the server's time zone; set TZ (e.g. TZ=Asia/Kolkata) when hosting elsewhere (review S7). */
export const hhmm = (t: number) => new Date(t).toTimeString().slice(0, 5)
