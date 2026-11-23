// Walk-Away service: live state cache, CHECK view, and the hold → stops flow.
// Venue-agnostic: takes anything that can fetch state and send through the gate.

import { StopWatch, type Fill } from './fills.ts'
import { Gate, GateRefusal, type HoldTicket, type Sender } from './gate.ts'
import { IntentError, Intents } from './intents.ts'
import { assess } from './risk.ts'
import type { VenueState } from './types.ts'
import { nullNotifier, type Notifier } from './telegram.ts'
import { checkView, pack, pairView, price, type HoldAction, type View } from './view.ts'

export interface VenuePort {
  fetchState(opts?: { orders?: boolean }): Promise<VenueState>
  readonly sender: Sender
  readonly canSign: boolean
  /** Header label: "testnet", or "FIXTURE" for the dev fixture. */
  readonly label?: string
  /** Live fills (never the initial snapshot). Used to detect stop fills while the lens is closed. */
  watchFills?(cb: (fills: Fill[]) => void): Promise<void>
}

export interface ViewResponse {
  serverNow: number
  /** Venue's own timestamp on the data shown (ms). */
  venueTime: number | null
  /** Server clock when the OLDEST part of the data was fetched (ms). */
  fetchedAt: number | null
  readOnly: boolean
  view: View | null
  /** Telegram pairing screen, shown before `view` until a chat is paired (tap skips it). */
  pair?: View
  error?: string
}

export interface Receipt {
  ok: boolean
  /** Up to 2 lens lines, each ≤ 42 chars. */
  lines: string[]
}

/** Clearinghouse every tick (weight 2), open orders every 2nd tick (weight 20): ~480 weight/min of 1,200. */
const TICK_MS = 1_500
const ORDERS_EVERY = 2
const IDLE_STOP_MS = 30_000
/** Refetch between orders when the snapshot is older than this; the gate refuses at 3 s (review S1). */
const REFETCH_BETWEEN_ORDERS_MS = 2_000
/** With the lens closed, refresh open orders this often so new stops are known before they fill. */
const BACKGROUND_MS = 20_000

/** A stop counts as placed only on a status the venue documents as accepted (review B3). */
export function accepted(status: unknown): boolean {
  if (status === 'waitingForTrigger' || status === 'waitingForFill') return true
  return typeof status === 'object' && status !== null && ('resting' in status || 'filled' in status)
}

/** SDK errors read "Order 0: Invalid TP/SL price…"; keep the useful part. */
export const shortError = (e: unknown) => String(e instanceof Error ? e.message : e).replace(/^Order \d+:\s*/, '')

export class Service {
  private state: VenueState | null = null
  private lastError: string | undefined
  private tick = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private lastViewRequest = 0
  /** Monotonic refresh ids: a slow fetch that started earlier never overwrites a newer one (review S10). */
  private refreshSeq = 0
  private appliedSeq = 0
  private committing = false
  private readonly gate: Gate
  readonly intents = new Intents()
  readonly stopWatch: StopWatch
  private background: ReturnType<typeof setInterval> | null = null

  constructor(
    private readonly venue: VenuePort,
    private readonly clock: () => number = Date.now,
    private readonly notifier: Notifier = nullNotifier,
  ) {
    this.gate = new Gate(venue.sender)
    this.stopWatch = new StopWatch(s => notifier.stopFilled(s), clock)
  }

  /**
   * Runs with the lens closed: watches fills and keeps the list of resting stops current.
   * Never blocks boot: a WebSocket outage must not take CHECK and hold-to-protect down with it (review S2).
   */
  startBackground(): void {
    this.venue.watchFills?.(fills => this.stopWatch.ingest(fills)).catch(e => console.warn('[fills] watcher not started:', (e as Error).message))
    void this.refresh(true)
    this.background = setInterval(() => {
      if (!this.timer && !this.committing) void this.refresh(true)
    }, BACKGROUND_MS)
  }

  stopBackground(): void {
    if (this.background) clearInterval(this.background)
    this.background = null
  }

  /** Polls only while a lens is asking for views, so an idle server costs nothing. */
  private ensurePolling() {
    this.lastViewRequest = this.clock()
    if (this.timer) return
    const loop = async () => {
      if (this.clock() - this.lastViewRequest > IDLE_STOP_MS) {
        this.timer = null
        return
      }
      // Never race the commit's own refreshes (review N3).
      if (!this.committing) await this.refresh(this.tick++ % ORDERS_EVERY === 0)
      this.timer = setTimeout(loop, TICK_MS)
    }
    this.timer = setTimeout(loop, 0)
  }

  async refresh(orders = true): Promise<VenueState | null> {
    const seq = ++this.refreshSeq
    try {
      const s = await this.venue.fetchState({ orders })
      if (seq > this.appliedSeq) {
        this.appliedSeq = seq
        this.state = s
        this.lastError = undefined
      }
      this.stopWatch.observe(s)
      return s
    } catch (e) {
      if (seq > this.appliedSeq) this.lastError = shortError(e)
      return null
    }
  }

  async view(): Promise<ViewResponse> {
    this.ensurePolling()
    if (!this.state) await this.refresh(true)
    const s = this.state
    const readOnly = !this.venue.canSign
    const pairing = this.notifier.pairing()
    return {
      serverNow: this.clock(),
      venueTime: s?.venueTime ?? null,
      fetchedAt: s?.fetchedAt ?? null,
      readOnly,
      view: s ? checkView(assess(s), { venue: this.venue.label ?? 'testnet', readOnly }) : null,
      ...(pairing ? { pair: pairView(pairing.code, pairing.bot, this.venue.label ?? 'testnet') } : {}),
      ...(this.lastError ? { error: this.lastError } : {}),
    }
  }

  prepare(device: string, action: HoldAction): { intentId: string } {
    return { intentId: this.intents.prepare(device, action, this.clock()).id }
  }

  abort(intentId: string): void {
    this.intents.abort(intentId)
  }

  /** Commit a hold. Refetches venue state first (rule 9): nothing is sent on stale or missing data. */
  async commit(device: string, intentId: string): Promise<Receipt> {
    let intent
    try {
      intent = this.intents.take(intentId, device, this.clock())
    } catch (e) {
      if (e instanceof IntentError) return { ok: false, lines: ['not sent · hold again'] }
      throw e
    }
    if (!this.venue.canSign) return { ok: false, lines: ['READ-ONLY · no agent key', 'nothing sent'] }
    if (intent.action.kind !== 'protect') return { ok: false, lines: ['unknown action · nothing sent'] }
    if (this.committing) return { ok: false, lines: ['already placing stops', 'nothing extra sent'] }
    let ticket: HoldTicket
    try {
      ticket = this.gate.hold(device, this.clock())
    } catch (e) {
      if (e instanceof GateRefusal) return { ok: false, lines: ['too many holds · wait a minute', 'nothing sent'] }
      throw e
    }
    this.committing = true
    try {
      return await this.protect(ticket)
    } finally {
      this.committing = false
    }
  }

  private async protect(ticket: HoldTicket): Promise<Receipt> {
    let fresh = await this.refresh(true)
    if (!fresh) return { ok: false, lines: ["can't reach the exchange", 'nothing sent'] }
    const todo = assess(fresh).positions.filter(r => !r.covered && r.planned)
    if (todo.length === 0) return { ok: true, lines: ['ALL COVERED · nothing to do'] }

    // One action per position: one bad price can't block the other stops (pre-validation fails a whole batch).
    const placed: string[] = []
    const placedStops: { coin: string; triggerPx: number }[] = []
    const failed: string[] = []
    for (const r of todo) {
      if (this.clock() - fresh.fetchedAt > REFETCH_BETWEEN_ORDERS_MS) {
        // Orders too: the snapshot's age is the older of positions and orders (review N2).
        const again = await this.refresh(true)
        if (!again) {
          failed.push(`${r.pos.coin} no data`)
          continue
        }
        fresh = again
      }
      try {
        const res = (await this.gate.submit(ticket, { type: 'order', orders: [r.planned!.order], grouping: 'na' }, {
          state: fresh,
          now: this.clock(),
          ownCancellable: new Set(),
        })) as { response?: { data?: { statuses?: unknown[] } } }
        const st = res?.response?.data?.statuses?.[0]
        if (accepted(st)) {
          placed.push(`${r.pos.coin} ${price(r.planned!.triggerPx)}`)
          placedStops.push({ coin: r.pos.coin, triggerPx: r.planned!.triggerPx })
          const oid = typeof st === 'object' && st && 'resting' in st ? (st as { resting: { oid: number } }).resting.oid : null
          if (oid !== null) this.stopWatch.remember(oid, r.pos.coin, r.planned!.triggerPx)
        }
        else failed.push(`${r.pos.coin} ${typeof st === 'object' && st && 'error' in st ? shortError((st as { error: string }).error) : 'unconfirmed'}`.slice(0, 30))
      } catch (e) {
        failed.push(`${r.pos.coin} ${e instanceof GateRefusal ? `refused ${e.rule}` : shortError(e)}`.slice(0, 30))
      }
    }
    const after = await this.refresh(true)
    const a = after ? assess(after) : null
    // The receipt states what is true NOW (worstNow of the fresh snapshot), not the "after one more hold" figure (review B2).
    this.notifier.stopsPlaced(placedStops, failed, a ? { worstNow: a.worstNow, worstNowIsCeiling: a.worstNowIsCeiling, uncovered: a.uncovered } : null)
    const n = placed.length
    const lines = [n ? pack(`PLACED ${n} STOP${n === 1 ? '' : 'S'} · `, placed) : 'NO STOPS PLACED']
    if (failed.length) lines.push(pack('FAILED ', failed))
    return { ok: failed.length === 0, lines }
  }
}
