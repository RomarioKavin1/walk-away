// DEV ONLY: an in-memory venue so the lens flow can be exercised before testnet keys exist.
// The lens header reads "FIXTURE" so it can never be mistaken for real data. Never used in the demo video.

import type { Fill } from '../fills.ts'
import type { Sender } from '../gate.ts'
import type { GateAction, OpenOrder, Position, VenueState } from '../types.ts'

export class FixtureVenue {
  readonly canSign = true
  readonly label: string
  private oid = 1000
  private positions: Position[] = [
    { coin: 'ETH', asset: 4, szi: 2.4, entryPx: 1690, markPx: 1676.8, liquidationPx: 1572.8, szDecimals: 4, marginUsed: 402, leverage: { type: 'cross', value: 10 } },
    { coin: 'SOL', asset: 0, szi: -30, entryPx: 70, markPx: 69.6, liquidationPx: 77.4, szDecimals: 2, marginUsed: 417, leverage: { type: 'cross', value: 5 } },
    { coin: 'BTC', asset: 3, szi: 0.05, entryPx: 60000, markPx: 61376, liquidationPx: 41200, szDecimals: 5, marginUsed: 1023, leverage: { type: 'cross', value: 3 } },
  ]
  private orders: OpenOrder[] = [{ oid: 7, coin: 'BTC', side: 'A', sz: 0.05, reduceOnly: true, isTrigger: true, triggerPx: 60148 }]

  private fillListeners: ((f: Fill[]) => void)[] = []

  async watchFills(cb: (f: Fill[]) => void): Promise<void> {
    this.fillListeners.push(cb)
  }

  /** Dev: move a coin's mark by `pct` (e.g. 0.02 = +2%), to trigger the "lock it in" offer. */
  shiftMark(coin: string, pct: number): boolean {
    const pos = this.positions.find(p => p.coin === coin)
    if (!pos) return false
    pos.markPx = Number((pos.markPx * (1 + pct)).toPrecision(6))
    if (pos.liquidationPx !== null) pos.liquidationPx = Number((pos.liquidationPx * (1 + pct)).toPrecision(6))
    return true
  }

  /** Dev: pretend the stop on `coin` fired and filled at its trigger. Returns false if there is no stop. */
  simulateStopFill(coin: string): boolean {
    const pos = this.positions.find(p => p.coin === coin)
    const stop = this.orders.find(o => o.coin === coin && o.isTrigger && o.reduceOnly)
    if (!pos || !stop) return false
    const px = stop.triggerPx!
    const pnl = (pos.szi > 0 ? px - pos.entryPx : pos.entryPx - px) * Math.abs(pos.szi)
    this.positions = this.positions.filter(p => p !== pos)
    this.orders = this.orders.filter(o => o.coin !== coin)
    const fill: Fill = { coin, px, sz: Math.abs(pos.szi), oid: stop.oid, closedPnl: pnl, time: Date.now() }
    for (const l of this.fillListeners) l([fill])
    return true
  }

  constructor(
    private readonly delayMs = Number(process.env.FIXTURE_DELAY_MS ?? 300),
    label = 'FIXTURE',
  ) {
    this.label = label
  }

  private wait = () => new Promise(r => setTimeout(r, this.delayMs))

  async fetchState(): Promise<VenueState> {
    await this.wait()
    // Small mark drift so the lens visibly updates.
    for (const p of this.positions) p.markPx = Number((p.markPx * (1 + (Math.random() - 0.5) * 0.0004)).toPrecision(6))
    const now = Date.now()
    return { fetchedAt: now, venueTime: now, positions: structuredClone(this.positions), openOrders: structuredClone(this.orders), accountValue: 6_200 }
  }

  readonly sender: Sender = async (action: GateAction) => {
    await this.wait()
    if (action.type === 'cancel') {
      this.orders = this.orders.filter(o => !action.cancels.some(c => c.o === o.oid))
      return { status: 'ok', response: { type: 'cancel', data: { statuses: action.cancels.map(() => 'success') } } }
    }
    const statuses = action.orders.map(o => {
      const pos = this.positions.find(p => p.asset === o.a)!
      if (!('trigger' in o.t)) return { error: 'fixture only rests triggers' }
      const oid = this.oid++
      this.orders.push({ oid, coin: pos.coin, side: o.b ? 'B' : 'A', sz: Number(o.s), reduceOnly: true, isTrigger: true, triggerPx: Number(o.t.trigger.triggerPx) })
      return { resting: { oid } }
    })
    return { status: 'ok', response: { type: 'order', data: { statuses } } }
  }
}
