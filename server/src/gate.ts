// gate.ts: the ONLY code path that signs and sends to the venue.
// Every order and cancel, whether from the lens, voice, Telegram or a bug, passes check() first.
// Spec: research/council/r3-guard-spec.md §3.3 (safety enforcement table), with the R4 change to rule 7.

import type { GateAction, OpenOrder, Position, VenueState, WireOrder } from './types.ts'

export const MAX_STATE_AGE_MS = 3_000
export const MAX_HOLDS_PER_MIN = 6
/** A reduce-only IOC close may not be priced worse than this fraction from mark. */
export const MAX_CLOSE_SLIPPAGE = 0.05

export class GateRefusal extends Error {
  constructor(public readonly rule: string, message: string) {
    super(`[gate:${rule}] ${message}`)
    this.name = 'GateRefusal'
  }
}

export interface GateContext {
  state: VenueState
  /** Server clock now (ms). Injected for tests. */
  now: number
  /** Order ids Walk-Away itself placed and may still cancel (undo window or the second step of a replace). */
  ownCancellable: ReadonlySet<number>
}

const refuse = (rule: string, msg: string): never => {
  throw new GateRefusal(rule, msg)
}

/** Throws GateRefusal unless the action is allowed. Pure: no I/O. */
export function check(action: GateAction, ctx: GateContext): void {
  // Rule 2: only two action types exist.
  const type = (action as { type: string }).type
  if (type !== 'order' && type !== 'cancel') refuse('2-type', `action type "${type}" is never signed`)

  if (ctx.now - ctx.state.fetchedAt > MAX_STATE_AGE_MS) {
    refuse('9-stale', `venue state is ${ctx.now - ctx.state.fetchedAt} ms old (max ${MAX_STATE_AGE_MS})`)
  }

  if (action.type === 'order') checkOrders(action.orders, ctx)
  else checkCancels(action.cancels, ctx)
}

function positionFor(asset: number, state: VenueState): Position | undefined {
  return state.positions.find(p => p.asset === asset && p.szi !== 0)
}

function checkOrders(orders: WireOrder[], ctx: GateContext): void {
  if (orders.length === 0) refuse('shape', 'empty order list')
  const sizeByAsset = new Map<number, number>()

  for (const o of orders) {
    // Rule 3: always reduce-only.
    if (o.r !== true) refuse('3-reduce-only', `order on asset ${o.a} is not reduce-only`)

    // Rule 5: must have an open position.
    const pos = positionFor(o.a, ctx.state)
    if (!pos) refuse('5-no-position', `no open position on asset ${o.a}`)
    const p = pos as Position

    // Rule 4: side opposes the position; total size per asset ≤ |szi|.
    const isLong = p.szi > 0
    if (o.b === isLong) refuse('4-side', `${p.coin}: order side would add to the ${isLong ? 'long' : 'short'}`)
    const sz = Number(o.s)
    if (!(sz > 0)) refuse('4-size', `${p.coin}: size "${o.s}" is not positive`)
    const total = (sizeByAsset.get(o.a) ?? 0) + sz
    sizeByAsset.set(o.a, total)
    if (total > Math.abs(p.szi) + 1e-12) refuse('4-size', `${p.coin}: size ${total} exceeds position ${Math.abs(p.szi)}`)

    if ('trigger' in o.t) checkStop(o, o.t.trigger, p)
    else checkClose(o, o.t.limit.tif, p)
  }
}

// Rule 6: a stop sits on the loss side of mark, between mark and liquidation.
// A stop at breakeven or better is allowed only when the position is in profit (it is still below mark for a long).
function checkStop(o: WireOrder, trig: { isMarket: boolean; triggerPx: string; tpsl: 'tp' | 'sl' }, p: Position): void {
  if (trig.tpsl !== 'sl') refuse('6-stop', `${p.coin}: only stop-losses are placed, got "${trig.tpsl}"`)
  if (!trig.isMarket) refuse('6-stop', `${p.coin}: stops must be stop-market`)
  const tp = Number(trig.triggerPx)
  const long = p.szi > 0
  const lossSide = long ? tp < p.markPx : tp > p.markPx
  if (!lossSide) refuse('6-stop', `${p.coin}: trigger ${tp} is not on the loss side of mark ${p.markPx}`)
  if (p.liquidationPx !== null) {
    const beforeLiq = long ? tp > p.liquidationPx : tp < p.liquidationPx
    if (!beforeLiq) refuse('6-stop', `${p.coin}: trigger ${tp} is beyond liquidation ${p.liquidationPx}`)
  }
}

function checkClose(o: WireOrder, tif: string, p: Position): void {
  if (tif !== 'Ioc') refuse('4-close', `${p.coin}: closes must be IOC, got ${tif}`)
  const px = Number(o.p)
  const long = p.szi > 0
  // Selling to close a long: price must not be absurdly low; buying to close a short: not absurdly high.
  const bound = long ? p.markPx * (1 - MAX_CLOSE_SLIPPAGE) : p.markPx * (1 + MAX_CLOSE_SLIPPAGE)
  if (long ? px < bound : px > bound) refuse('4-close', `${p.coin}: close price ${px} is more than ${MAX_CLOSE_SLIPPAGE * 100}% from mark ${p.markPx}`)
}

// Rule 7 (R4 revision): cancel only (a) resting orders that ADD exposure, or (b) orders Walk-Away itself placed.
// Never a take-profit or a user's own stop: those are reduce-only, so (a) cannot match them.
export function addsExposure(order: OpenOrder, state: VenueState): boolean {
  if (order.reduceOnly) return false
  const pos = state.positions.find(p => p.coin === order.coin && p.szi !== 0)
  if (!pos) return true // opens a new position
  const isLong = pos.szi > 0
  return (order.side === 'B') === isLong // same side as the position
}

function checkCancels(cancels: { a: number; o: number }[], ctx: GateContext): void {
  if (cancels.length === 0) refuse('shape', 'empty cancel list')
  for (const c of cancels) {
    if (ctx.ownCancellable.has(c.o)) continue
    const order = ctx.state.openOrders.find(x => x.oid === c.o)
    if (!order) refuse('7-cancel', `order ${c.o} is not open`)
    if (!addsExposure(order as OpenOrder, ctx.state)) {
      refuse('7-cancel', `order ${c.o} does not add exposure and was not placed by Walk-Away`)
    }
  }
}

/** Rule 12: at most N holds per device per minute (counted per hold, not per order: review S2). */
export class RateLimiter {
  private hits = new Map<string, number[]>()
  constructor(private readonly max = MAX_HOLDS_PER_MIN, private readonly windowMs = 60_000) {}
  take(device: string, now: number): void {
    const recent = (this.hits.get(device) ?? []).filter(t => now - t < this.windowMs)
    if (recent.length >= this.max) refuse('12-rate', `device ${device} hit ${this.max} holds per minute`)
    recent.push(now)
    this.hits.set(device, recent)
  }
}

export type Sender = (action: GateAction) => Promise<unknown>

/** Proof that one hold was counted against the rate limit. Valid for one commit's worth of orders. */
export interface HoldTicket {
  readonly device: string
  readonly issuedAt: number
}

export const TICKET_TTL_MS = 30_000
export const MAX_ORDERS_PER_TICKET = 20

/** The gate: rate-limit per hold, check every action, then send. The Sender is the only thing holding the agent key. */
export class Gate {
  private limiter = new RateLimiter()
  private used = new WeakMap<HoldTicket, number>()
  constructor(private readonly send: Sender) {}

  /** Call once per committed hold. Throws GateRefusal (12-rate) when the device is over budget. */
  hold(device: string, now: number): HoldTicket {
    this.limiter.take(device, now)
    const t = { device, issuedAt: now }
    this.used.set(t, 0)
    return t
  }

  async submit(ticket: HoldTicket, action: GateAction, ctx: GateContext): Promise<unknown> {
    const n = this.used.get(ticket)
    if (n === undefined) refuse('12-ticket', 'ticket was not issued by this gate')
    if (ctx.now - ticket.issuedAt > TICKET_TTL_MS) refuse('12-ticket', 'ticket expired')
    if ((n as number) >= MAX_ORDERS_PER_TICKET) refuse('12-ticket', 'too many actions for one hold')
    check(action, ctx)
    this.used.set(ticket, (n as number) + 1)
    return this.send(action)
  }
}
