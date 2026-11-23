// Walk-Away service: live state cache, CHECK view, and the hold → stops flow.
// Venue-agnostic: takes anything that can fetch state and send through the gate.

import { Gate, GateRefusal, type Sender } from './gate.ts'
import { IntentError, Intents } from './intents.ts'
import { assess } from './risk.ts'
import { price } from './view.ts'
import { checkView, type HoldAction, type View } from './view.ts'
import type { VenueState } from './types.ts'

export interface VenuePort {
  fetchState(opts?: { orders?: boolean }): Promise<VenueState>
  readonly sender: Sender
  readonly canSign: boolean
}

export interface ViewResponse {
  serverNow: number
  /** Venue's own timestamp on the data shown (ms). */
  venueTime: number | null
  /** Server clock when the data was fetched (ms). */
  fetchedAt: number | null
  readOnly: boolean
  view: View | null
  error?: string
}

export interface Receipt {
  ok: boolean
  /** Up to 2 lens lines, each ≤ 42 chars. */
  lines: string[]
}

/** Clearinghouse every tick (weight 2), open orders every ORDERS_EVERY ticks (weight 20): ~320 weight/min. */
const TICK_MS = 1_500
const ORDERS_EVERY = 4
const IDLE_STOP_MS = 30_000

export class Service {
  private state: VenueState | null = null
  private lastError: string | undefined
  private tick = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private lastViewRequest = 0
  private readonly gate: Gate
  readonly intents = new Intents()

  constructor(private readonly venue: VenuePort, private readonly clock: () => number = Date.now) {
    this.gate = new Gate(venue.sender)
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
      await this.refresh(this.tick++ % ORDERS_EVERY === 0)
      this.timer = setTimeout(loop, TICK_MS)
    }
    this.timer = setTimeout(loop, 0)
  }

  async refresh(orders = true): Promise<void> {
    try {
      this.state = await this.venue.fetchState({ orders })
      this.lastError = undefined
    } catch (e) {
      this.lastError = (e as Error).message
    }
  }

  async view(): Promise<ViewResponse> {
    this.ensurePolling()
    if (!this.state) await this.refresh(true)
    const s = this.state
    return {
      serverNow: this.clock(),
      venueTime: s?.venueTime ?? null,
      fetchedAt: s?.fetchedAt ?? null,
      readOnly: !this.venue.canSign,
      view: s ? checkView(assess(s)) : null,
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
    try {
      const intent = this.intents.take(intentId, device, this.clock())
      if (!this.venue.canSign) return { ok: false, lines: ['READ-ONLY · no agent key', 'nothing sent'] }
      if (intent.action.kind !== 'protect') return { ok: false, lines: ['unknown action · nothing sent'] }
      return await this.protect(device)
    } catch (e) {
      if (e instanceof IntentError) return { ok: false, lines: ['not sent · ' + e.message.slice(0, 32)] }
      throw e
    }
  }

  private async protect(device: string): Promise<Receipt> {
    let fresh: VenueState
    try {
      fresh = await this.venue.fetchState({ orders: true })
    } catch {
      return { ok: false, lines: ["can't reach the exchange", 'nothing sent'] }
    }
    this.state = fresh
    const todo = assess(fresh).positions.filter(r => !r.covered && r.planned)
    if (todo.length === 0) return { ok: true, lines: ['ALL COVERED · nothing to do'] }

    // One action per position: one bad price can't block the other stops (pre-validation fails a whole batch).
    const placed: string[] = []
    const failed: string[] = []
    for (const r of todo) {
      try {
        const res = (await this.gate.submit(device, { type: 'order', orders: [r.planned!.order], grouping: 'na' }, {
          state: fresh,
          now: this.clock(),
          ownCancellable: new Set(),
        })) as { response?: { data?: { statuses?: unknown[] } } }
        const st = res?.response?.data?.statuses?.[0] as Record<string, unknown> | undefined
        if (st && 'error' in st) failed.push(`${r.pos.coin}: ${String(st.error).slice(0, 24)}`)
        else placed.push(`${r.pos.coin} ${price(r.planned!.triggerPx)}`)
      } catch (e) {
        const msg = e instanceof GateRefusal ? `refused (${e.rule})` : (e as Error).message.slice(0, 24)
        failed.push(`${r.pos.coin}: ${msg}`)
      }
    }
    await this.refresh(true)
    const n = placed.length
    const lines = [n ? `PLACED ${n} STOP${n === 1 ? '' : 'S'} · ${placed.join(' · ')}`.slice(0, 42) : 'NO STOPS PLACED']
    if (failed.length) lines.push(`FAILED ${failed.join(' · ')}`.slice(0, 42))
    return { ok: failed.length === 0, lines }
  }
}
