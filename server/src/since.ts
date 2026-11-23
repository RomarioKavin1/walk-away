// "since 13:05 · 2 stops placed · 1 filled": what happened while the lens was away. Doubles as the return card.

export type EventKind = 'placed' | 'filled' | 'moved'

/** A gap this long between lens requests starts a new session. */
export const SESSION_GAP_MS = 2 * 60 * 1000
const KEEP_MS = 24 * 60 * 60 * 1000

export class Since {
  private events: { t: number; kind: EventKind; n: number }[] = []
  private lastSeen = 0
  /** Start of "since": when the previous lens session ended. Null on the first session. */
  private anchor: number | null = null

  /** Call on every lens request. */
  seen(now: number): void {
    if (this.lastSeen && now - this.lastSeen > SESSION_GAP_MS) this.anchor = this.lastSeen
    this.lastSeen = now
  }

  record(kind: EventKind, now: number, n = 1): void {
    this.events.push({ t: now, kind, n })
    this.events = this.events.filter(e => now - e.t < KEEP_MS)
  }

  /** The line for the lens, or '' on the first session. `fmt` turns a timestamp into HH:MM. */
  line(fmt: (t: number) => string): string {
    if (this.anchor === null) return ''
    const after = this.events.filter(e => e.t > this.anchor!)
    const count = (k: EventKind) => after.filter(e => e.kind === k).reduce((s, e) => s + e.n, 0)
    const placed = count('placed')
    const moved = count('moved')
    const filled = count('filled')
    const head = `since ${fmt(this.anchor)} · `
    if (!placed && !moved && !filled) return head + 'nothing changed'
    const long = [placed && `${placed} stop${placed === 1 ? '' : 's'} placed`, moved && `${moved} moved to entry`, filled && `${filled} filled`]
    const short = [placed && `${placed} placed`, moved && `${moved} moved`, filled && `${filled} filled`]
    // Longest readable form that fits 42 columns; last resort folds "moved" into "placed" (a move places a stop).
    const forms = [long, short, [(placed || moved) && `${placed + moved} placed`, filled && `${filled} filled`]]
    for (const f of forms) {
      const line = head + f.filter(Boolean).join(' · ')
      if (line.length <= 42) return line
    }
    return (head + short.filter(Boolean).join(' · ')).slice(0, 42)
  }
}

export const hhmm = (t: number) => new Date(t).toTimeString().slice(0, 5)
