// Walk-Away service: live state cache, CHECK view, and the hold → stops flow.
// Venue-agnostic: takes anything that can fetch state and send through the gate.

import { StopWatch, type Fill } from './fills.ts'
import { Gate, GateRefusal, type HoldTicket, type Sender } from './gate.ts'
import { IntentError, Intents } from './intents.ts'
import { assess } from './risk.ts'
import type { VenueState } from './types.ts'
import { nullNotifier, type Notifier } from './telegram.ts'
import { entryOffer, ProfitWatch, RESET_PROFIT_PCT, type EntryOffer } from './profit.ts'
import { hhmm, Since } from './since.ts'
import { Store } from './store.ts'
import { cardView, checkView, pack, pairView, price, type HoldAction, type View } from './view.ts'

export interface VenuePort {
  fetchState(opts?: { orders?: boolean }): Promise<VenueState>
  readonly sender: Sender
  readonly canSign: boolean
  /** Header label: "testnet", or "FIXTURE" for the dev fixture. */
  readonly label?: string
  /** Live fills (never the initial snapshot). Used to detect stop fills while the lens is closed. */
  watchFills?(cb: (fills: Fill[]) => void): Promise<boolean | void>
  unwatchFills?(): Promise<void>
}

/** Polling cadence. Single-user defaults are the original ones; multi-user mode passes cheaper ones (plan B1). */
export interface ServiceOptions {
  /** A function lets multi-user mode stretch the tick as more lenses are open (review H2). */
  tickMs?: number | (() => number)
  /** Refetch open orders (weight 20) every Nth tick. */
  ordersEvery?: number
  backgroundMs?: number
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
/** The lens counts as "left" after this long without a view request. */
export const LEFT_AFTER_MS = 2 * 60 * 1000
const STALE_FOR_QUESTION_MS = 60_000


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
  private readonly profitWatch: ProfitWatch
  /** Stops Walk-Away itself placed: the only stops it may ever cancel (gate rule 7). Persisted. */
  private readonly ownStops: Set<number>
  readonly stopWatch: StopWatch
  readonly since: Since
  private background: ReturnType<typeof setInterval> | null = null
  /** Whether the "left uncovered" question was already considered for the current absence. */
  private leftChecked = true

  private disposed = false
  private readonly tickMs: number | (() => number)
  private lastFailedRefresh = 0
  private readonly ordersEvery: number
  private readonly backgroundMs: number

  constructor(
    private readonly venue: VenuePort,
    private readonly clock: () => number = Date.now,
    private readonly notifier: Notifier = nullNotifier,
    private readonly store: Store = new Store(null),
    opts: ServiceOptions = {},
  ) {
    this.tickMs = opts.tickMs ?? TICK_MS
    this.ordersEvery = opts.ordersEvery ?? ORDERS_EVERY
    this.backgroundMs = opts.backgroundMs ?? BACKGROUND_MS
    this.gate = new Gate(venue.sender)
    this.stopWatch = new StopWatch(s => {
      this.since.record('filled', clock())
      notifier.stopFilled(s)
    }, clock)
    this.ownStops = store.ownStops
    this.since = new Since(store.since, () => {
      store.since = this.since.snapshot
      store.save()
    })
    this.profitWatch = new ProfitWatch(store.lastPing, () => store.save())
  }

  /**
   * Runs with the lens closed: watches fills and keeps the list of resting stops current.
   * Never blocks boot: a WebSocket outage must not take CHECK and hold-to-protect down with it (review S2).
   */
  startBackground(): void {
    if (this.background) return
    this.venue
      .watchFills?.(fills => this.stopWatch.ingest(fills))
      .then(ok => {
        if (ok === false) console.warn('[fills] WebSocket user cap reached: no fill alerts for this account')
      })
      .catch(e => console.warn('[fills] watcher not started:', (e as Error).message))
    void this.refresh(true)
    this.background = setInterval(() => {
      if (!this.timer && !this.committing) {
        void this.refresh(true)
          .then(() => this.checkLeftUncovered())
          .catch(e => console.warn('[background]', (e as Error).message))
      }
    }, this.backgroundMs)
  }

  stopBackground(): void {
    if (this.background) clearInterval(this.background)
    this.background = null
    void this.venue.unwatchFills?.().catch(() => {})
  }

  /** A lens asked for a view in the last 30 s. */
  get lensActive(): boolean {
    return this.lastViewRequest > 0 && this.clock() - this.lastViewRequest < IDLE_STOP_MS
  }

  get backgroundRunning(): boolean {
    return this.background !== null
  }

  /** Stops every timer (tenant torn down). */
  dispose(): void {
    this.disposed = true
    this.stopBackground()
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  /** Polls only while a lens is asking for views, so an idle server costs nothing. */
  private ensurePolling() {
    if (this.leftChecked && this.lastViewRequest && this.clock() - this.lastViewRequest >= LEFT_AFTER_MS) {
      this.notifier.withdrawAsk("You're back on the glasses.")
    }
    this.leftChecked = false // a new lens session: the next absence gets one question
    this.lastViewRequest = this.clock()
    if (this.timer) return
    const loop = async () => {
      if (this.clock() - this.lastViewRequest > IDLE_STOP_MS) {
        this.timer = null
        return
      }
      // Never race the commit's own refreshes (review N3).
      if (!this.committing) await this.refresh(this.tick++ % this.ordersEvery === 0)
      const tick = typeof this.tickMs === 'function' ? this.tickMs() : this.tickMs
      this.timer = this.disposed ? null : setTimeout(loop, tick)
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
      if (seq === this.appliedSeq) this.updateOffers(s)
      return s
    } catch (e) {
      if (seq > this.appliedSeq) this.lastError = shortError(e)
      this.lastFailedRefresh = this.clock()
      return null
    }
  }

  /** New profit offers become a Telegram ping and a CARD. Read-only mode never offers (it can't act: review S6). */
  private updateOffers(s: VenueState): void {
    if (!this.venue.canSign) return
    for (const o of this.profitWatch.update(assess(s).positions, s, this.clock())) this.notifier.profitOffer(o)
  }

  /** The card to show, if any (most recent first). Valid down to RESET_PROFIT_PCT, so a dip doesn't drop it (B1). */
  private pendingOffer(s: VenueState): EntryOffer | null {
    const risks = assess(s).positions
    for (const coin of this.profitWatch.cards()) {
      const r = risks.find(x => x.pos.coin === coin)
      const o = r ? entryOffer(r, s, RESET_PROFIT_PCT) : null
      if (o) return o
    }
    return null
  }

  /**
   * Once per absence: if the lens went away with positions that one hold could protect, ask in Telegram.
   * The answer (Place, then Confirm) runs the same protect flow through the gate, on fresh data.
   */
  checkLeftUncovered(): void {
    if (this.leftChecked || !this.lastViewRequest || this.clock() - this.lastViewRequest < LEFT_AFTER_MS) return
    if (!this.venue.canSign) {
      this.leftChecked = true
      return
    }
    // Only decide on fresh data; otherwise try again on the next background tick (review S2).
    if (!this.state || this.clock() - this.state.fetchedAt > STALE_FOR_QUESTION_MS) return
    this.leftChecked = true
    const a = assess(this.state)
    if (a.plannable === 0) return
    const coins = a.positions.filter(r => !r.covered && r.planned).map(r => r.pos.coin)
    const worst = `${a.worstNowIsCeiling ? 'up to ' : ''}-$${Math.round(a.worstNow).toLocaleString('en-US')}`
    this.notifier.askUncovered(a.plannable, coins, worst, confirmed => this.protectRemote('telegram', confirmed))
  }

  /** Dev/fixture only: act as if the lens left LEFT_AFTER_MS ago, then check. */
  simulateLeft(): void {
    this.lastViewRequest = this.clock() - LEFT_AFTER_MS - 1
    this.leftChecked = false
    this.checkLeftUncovered()
  }

  /** Protect on behalf of a confirmed Telegram answer. Same gate, same rate limit (its own device id). */
  async protectRemote(device: string, coins?: string[]): Promise<Receipt> {
    if (!this.venue.canSign) return { ok: false, lines: ['READ-ONLY · nothing sent'] }
    if (this.committing) return { ok: false, lines: ['already placing stops', 'nothing extra sent'] }
    let ticket: HoldTicket
    try {
      ticket = this.gate.hold(device, this.clock())
    } catch {
      return { ok: false, lines: ['too many requests · wait a minute', 'nothing sent'] }
    }
    this.committing = true
    try {
      return await this.protect(ticket, coins)
    } finally {
      this.committing = false
    }
  }

  /** Tap on the CARD: leave it. Nothing is sent to the venue. */
  dismiss(coin: string): void {
    this.profitWatch.dismiss(coin)
  }

  private rememberOwn(oid: number): void {
    this.ownStops.add(oid)
    this.store.save()
  }

  async view(): Promise<ViewResponse> {
    this.ensurePolling()
    // Without data, fetch inline, but not again within 5 s of a failure: no 22-weight retry per request (review H2).
    if (!this.state && this.clock() - this.lastFailedRefresh > 5_000) await this.refresh(true)
    const s = this.state
    const readOnly = !this.venue.canSign
    const pairing = this.notifier.pairing()
    return {
      serverNow: this.clock(),
      venueTime: s?.venueTime ?? null,
      // The lens shows the age of the prices. Orders refresh less often in multi-user mode; every hold refetches
      // both before sending (gate rule 9 uses the oldest), so a stale order list can never cause a wrong order.
      fetchedAt: s ? (s.positionsAt ?? s.fetchedAt) : null,
      readOnly,
      view: s ? this.screenFor(s, readOnly) : null,
      ...(pairing ? { pair: pairView(pairing.code, pairing.bot, this.venue.label ?? 'testnet') } : {}),
      ...(this.lastError ? { error: this.lastError } : {}),
    }
  }

  /** Uncovered risk first; then a pending CARD (if signing is possible); then CHECK. */
  private screenFor(s: VenueState, readOnly: boolean): View {
    const venue = this.venue.label ?? 'testnet'
    const check = checkView(assess(s), { venue, readOnly, since: this.since.line(hhmm, this.backgroundRunning), sinceFilled: this.since.filled > 0 })
    if (check.screen === 'check-uncovered' || readOnly) return check
    const offer = this.pendingOffer(s)
    return offer ? cardView(offer, venue) : check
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
      const a = intent.action
      if (a.kind === 'protect') return await this.protect(ticket)
      if (a.kind === 'move_to_entry') return await this.moveToEntry(ticket, a.coin)
      return { ok: false, lines: ['unknown action · nothing sent'] }
    } finally {
      this.committing = false
    }
  }

  /** `onlyCoins`: restrict to these coins (a Telegram confirmation covers only what it showed: review S1). */
  private async protect(ticket: HoldTicket, onlyCoins?: string[]): Promise<Receipt> {
    let fresh = await this.refresh(true)
    if (!fresh) return { ok: false, lines: ["can't reach the exchange", 'nothing sent'] }
    const rows = assess(fresh).positions
    const todo = rows.filter(r => !r.covered && r.planned && (!onlyCoins || onlyCoins.includes(r.pos.coin)))
    if (todo.length === 0) {
      // Nothing to send. Say ALL COVERED only when it is true (correctness review #1).
      const uncovered = rows.filter(r => !r.covered)
      if (uncovered.length === 0) return { ok: true, lines: ['ALL COVERED · nothing to do'] }
      const unsized = uncovered.filter(r => !r.planned)
      if (unsized.length) return { ok: false, lines: [`${unsized.map(r => r.pos.coin).join(' ')} can't be sized · use the exchange`, 'nothing sent'] }
      return { ok: false, lines: [`positions changed · ${uncovered.length} without a stop`, 'nothing sent · open the lens'] }
    }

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
          if (oid !== null) {
            this.stopWatch.remember(oid, r.pos.coin, r.planned!.triggerPx)
            this.rememberOwn(oid)
          }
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
    if (n) this.since.record('placed', this.clock(), n)
    const lines = [n ? pack(`PLACED ${n} STOP${n === 1 ? '' : 'S'} · `, placed) : 'NO STOPS PLACED']
    if (failed.length) lines.push(pack('FAILED ', failed))
    return { ok: failed.length === 0, lines }
  }

  /**
   * Places a full-size stop at entry FIRST, then cancels only the replaced stops (worse than entry) that
   * Walk-Away placed, so the position is never without a stop. Better stops and the user's own stops stay.
   */
  private async moveToEntry(ticket: HoldTicket, coin: string): Promise<Receipt> {
    const fresh = await this.refresh(true)
    if (!fresh) return { ok: false, lines: ["can't reach the exchange", 'nothing sent'] }
    const r = assess(fresh).positions.find(x => x.pos.coin === coin)
    const offer = r ? entryOffer(r, fresh, RESET_PROFIT_PCT) : null
    if (!r || !offer) {
      this.profitWatch.done(coin)
      const why = !r ? 'position is closed' : r.covered && (r.pnlAtStops ?? -1) >= 0 ? 'stop already at entry or better' : 'profit too small right now'
      return { ok: true, lines: [`${coin} · nothing moved`, why] }
    }
    let st: unknown
    try {
      const res = (await this.gate.submit(ticket, { type: 'order', orders: [offer.entryStop.order], grouping: 'na' }, {
        state: fresh,
        now: this.clock(),
        ownCancellable: new Set(),
      })) as { response?: { data?: { statuses?: unknown[] } } }
      st = res?.response?.data?.statuses?.[0]
    } catch (e) {
      return { ok: false, lines: [`NOT MOVED · ${coin}`, (e instanceof GateRefusal ? `refused ${e.rule}` : shortError(e)).slice(0, 42)] }
    }
    if (!accepted(st)) return { ok: false, lines: [`NOT MOVED · ${coin}`, 'unconfirmed · check the exchange'] }
    const newOid = typeof st === 'object' && st && 'resting' in st ? (st as { resting: { oid: number } }).resting.oid : null
    if (newOid !== null) {
      this.rememberOwn(newOid)
      this.stopWatch.remember(newOid, coin, offer.entryStop.triggerPx)
    }
    // Second step: cancel the replaced stops that are Walk-Away's own and still resting (fresh orders; a stop that
    // already fired is not "left over"). A failure here is harmless: the entry stop fires first.
    const now = (await this.refresh(true)) ?? fresh
    const resting = new Set(now.openOrders.map(o => o.oid))
    const stillThere = offer.replacedOids.filter(o => resting.has(o))
    const mine = stillThere.filter(o => this.ownStops.has(o))
    let leftOver = stillThere.length - mine.length
    if (mine.length) {
      try {
        await this.gate.submit(ticket, { type: 'cancel', cancels: mine.map(o => ({ a: r.pos.asset, o })) }, {
          state: now,
          now: this.clock(),
          ownCancellable: this.ownStops,
        })
        for (const o of mine) this.ownStops.delete(o)
        this.store.save()
      } catch (e) {
        leftOver += mine.length
        console.warn('[move] replaced stop not cancelled (harmless, the entry stop fires first):', shortError(e))
      }
    }
    this.profitWatch.done(coin)
    this.since.record('moved', this.clock())
    await this.refresh(true)
    this.notifier.stopMoved(coin, offer.entryStop.triggerPx)
    // A user's own (or uncancelled) old stop stays on the book; say so instead of implying it was replaced (S5).
    return {
      ok: true,
      lines: [`STOP MOVED · ${coin} ${price(offer.entryStop.triggerPx)}`, leftOver ? 'old stop stays · entry fires first' : 'break-even if it fills'],
    }
  }

}
