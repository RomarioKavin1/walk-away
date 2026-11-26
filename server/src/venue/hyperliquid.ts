// Hyperliquid testnet adapter: REST state snapshot and the gate's Sender.
// WebSocket live state comes later; REST is also the fallback and the pre-commit refetch.

import { ExchangeClient, type InfoClient } from '@nktkas/hyperliquid'
import type { Fill } from '../fills.ts'
import { privateKeyToAccount } from 'viem/accounts'
import type { Config } from '../config.ts'
import type { Sender } from '../gate.ts'
import type { GateAction, OpenOrder, Position, VenueState } from '../types.ts'
import { HlShared, type AssetMeta } from './hlshared.ts'

export type { AssetMeta }

export class Hyperliquid {
  readonly info: InfoClient
  private readonly exchange: ExchangeClient | null
  private lastOrders: OpenOrder[] | null = null
  /** When the cached open orders were fetched, and when that fetch started (stale-response guard). */
  private ordersFetchedAt = 0
  private ordersStartedAt = 0
  readonly label = 'testnet'

  /** `shared`: the per-IP layer (transport, meta, WebSocket, weight budget). One per server in multi-user mode. */
  constructor(
    private readonly cfg: Config,
    readonly shared: HlShared = new HlShared(cfg.venueUrl),
  ) {
    this.info = shared.info
    this.exchange = cfg.agentKey ? new ExchangeClient({ transport: shared.transport, wallet: privateKeyToAccount(cfg.agentKey) }) : null
  }

  /** False when no agent key is configured: read-only mode, nothing can be signed. */
  get canSign(): boolean {
    return this.exchange !== null
  }

  get agentAddress(): string | null {
    return this.cfg.agentKey ? privateKeyToAccount(this.cfg.agentKey).address : null
  }

  get masterAddress(): string {
    return this.cfg.masterAddress
  }

  meta(coin: string): AssetMeta {
    return this.shared.meta(coin)
  }

  /** Load asset indices (shared, single-flight). Never hardcode them. */
  loadMeta(): Promise<void> {
    return this.shared.loadMeta()
  }

  /**
   * One consistent snapshot. Info queries use the MASTER address.
   * Mark = positionValue / |szi| (checked against metaAndAssetCtxs on 2026-11-24), so no asset-ctx call is needed.
   * Pass `orders: false` to reuse cached open orders (frontendOpenOrders weighs 20; clearinghouseState weighs 2).
   */
  async fetchState(opts: { orders?: boolean } = {}): Promise<VenueState> {
    if (!this.shared.metaLoaded) await this.loadMeta()
    const user = this.cfg.masterAddress
    const wantOrders = opts.orders !== false || this.lastOrders === null
    await this.shared.limit(wantOrders ? 22 : 2)
    const startedAt = Date.now()
    const [ch, orders] = await Promise.all([
      this.info.clearinghouseState({ user }),
      wantOrders ? this.info.frontendOpenOrders({ user }) : Promise.resolve(null),
    ])
    const fetchedAt = Date.now()

    // A market listed after boot: reload meta once instead of failing every fetch.
    if (ch.assetPositions.some(({ position }) => !this.shared.hasMeta(position.coin))) await this.loadMeta()

    const positions: Position[] = ch.assetPositions
      .map(({ position: p }) => {
        const m = this.meta(p.coin)
        const szi = Number(p.szi)
        return {
          coin: p.coin,
          asset: m.asset,
          szi,
          entryPx: Number(p.entryPx),
          markPx: szi === 0 ? 0 : Number(p.positionValue) / Math.abs(szi),
          liquidationPx: p.liquidationPx === null ? null : Number(p.liquidationPx),
          szDecimals: m.szDecimals,
          marginUsed: Number(p.marginUsed),
          leverage: { type: p.leverage.type, value: p.leverage.value },
        }
      })
      .filter(p => p.szi !== 0)

    // Only apply orders from a fetch that started after the one we hold (review S10).
    if (orders && startedAt >= this.ordersStartedAt) {
      this.ordersStartedAt = startedAt
      this.ordersFetchedAt = fetchedAt
      this.lastOrders = orders.map(o => ({
        oid: o.oid,
        coin: o.coin,
        side: o.side,
        sz: Number(o.sz),
        reduceOnly: o.reduceOnly,
        isTrigger: o.isTrigger,
        triggerPx: o.isTrigger ? Number(o.triggerPx) : undefined,
        isPositionTpsl: o.isPositionTpsl,
        kind: o.orderType.startsWith('Stop') ? ('stop' as const) : o.orderType.startsWith('Take Profit') ? ('tp' as const) : ('other' as const),
      }))
    }

    return {
      // Age of the oldest data shown: coverage comes from the orders, so their age counts too.
      fetchedAt: Math.min(fetchedAt, this.ordersFetchedAt || fetchedAt),
      positionsAt: fetchedAt,
      venueTime: ch.time,
      positions,
      openOrders: this.lastOrders ?? [],
      accountValue: Number(ch.marginSummary.accountValue),
    }
  }

  /** Fills for the master account on the shared WebSocket. False when HL's per-IP 10-user cap is reached. */
  watchFills(cb: (fills: Fill[]) => void): Promise<boolean> {
    return this.shared.watchFills(this.cfg.masterAddress, cb)
  }

  unwatchFills(): Promise<void> {
    return this.shared.unwatchFills(this.cfg.masterAddress)
  }

  /** The only function holding the agent key. Only reachable through Gate.submit. */
  readonly sender: Sender = async (action: GateAction) => {
    if (!this.exchange) throw new Error('read-only mode: no agent key configured')
    // No budget wait here: sends are rare (gate rate limit), weight 1, and must never queue behind reads (review H1).
    if (action.type === 'order') return this.exchange.order({ orders: action.orders, grouping: action.grouping })
    if (action.type === 'cancel') return this.exchange.cancel({ cancels: action.cancels })
    throw new Error('unreachable: gate allows only order and cancel')
  }
}
