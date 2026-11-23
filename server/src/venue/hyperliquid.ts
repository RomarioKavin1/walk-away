// Hyperliquid testnet adapter: REST state snapshot and the gate's Sender.
// WebSocket live state comes later; REST is also the fallback and the pre-commit refetch.

import { ExchangeClient, HttpTransport, InfoClient, SubscriptionClient, WebSocketTransport } from '@nktkas/hyperliquid'
import type { Fill } from '../fills.ts'
import { privateKeyToAccount } from 'viem/accounts'
import type { Config } from '../config.ts'
import { assertTestnetUrl } from '../config.ts'
import type { Sender } from '../gate.ts'
import type { GateAction, OpenOrder, Position, VenueState } from '../types.ts'

export interface AssetMeta {
  asset: number
  coin: string
  szDecimals: number
  maxLeverage: number
}

export class Hyperliquid {
  readonly info: InfoClient
  private readonly exchange: ExchangeClient | null
  private metaByCoin = new Map<string, AssetMeta>()
  private lastOrders: OpenOrder[] | null = null
  /** When the cached open orders were fetched, and when that fetch started (stale-response guard). */
  private ordersFetchedAt = 0
  private ordersStartedAt = 0
  readonly label = 'testnet'

  constructor(private readonly cfg: Config) {
    assertTestnetUrl(cfg.venueUrl)
    const transport = new HttpTransport({ isTestnet: true, apiUrl: cfg.venueUrl })
    this.info = new InfoClient({ transport })
    this.exchange = cfg.agentKey ? new ExchangeClient({ transport, wallet: privateKeyToAccount(cfg.agentKey) }) : null
  }

  /** False when no agent key is configured: read-only mode, nothing can be signed. */
  get canSign(): boolean {
    return this.exchange !== null
  }

  get agentAddress(): string | null {
    return this.cfg.agentKey ? privateKeyToAccount(this.cfg.agentKey).address : null
  }

  meta(coin: string): AssetMeta {
    const m = this.metaByCoin.get(coin)
    if (!m) throw new Error(`unknown coin ${coin} (meta not loaded?)`)
    return m
  }

  /** Load asset indices once at boot. Never hardcode them. */
  async loadMeta(): Promise<void> {
    const meta = await this.info.meta()
    meta.universe.forEach((u, asset) => {
      this.metaByCoin.set(u.name, { asset, coin: u.name, szDecimals: u.szDecimals, maxLeverage: u.maxLeverage })
    })
  }

  /**
   * One consistent snapshot. Info queries use the MASTER address.
   * Mark = positionValue / |szi| (checked against metaAndAssetCtxs on 2026-11-24), so no asset-ctx call is needed.
   * Pass `orders: false` to reuse cached open orders (frontendOpenOrders weighs 20; clearinghouseState weighs 2).
   */
  async fetchState(opts: { orders?: boolean } = {}): Promise<VenueState> {
    if (this.metaByCoin.size === 0) await this.loadMeta()
    const user = this.cfg.masterAddress
    const wantOrders = opts.orders !== false || this.lastOrders === null
    const startedAt = Date.now()
    const [ch, orders] = await Promise.all([
      this.info.clearinghouseState({ user }),
      wantOrders ? this.info.frontendOpenOrders({ user }) : Promise.resolve(null),
    ])
    const fetchedAt = Date.now()

    // A market listed after boot: reload meta once instead of failing every fetch.
    if (ch.assetPositions.some(({ position }) => !this.metaByCoin.has(position.coin))) await this.loadMeta()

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
      venueTime: ch.time,
      positions,
      openOrders: this.lastOrders ?? [],
      accountValue: Number(ch.marginSummary.accountValue),
    }
  }

  /**
   * Fills for the master account over the WebSocket (push, no rate-limit weight). The SDK reconnects and
   * resubscribes by itself; snapshots are passed through so fills during a disconnect are not lost (review S1).
   * If the subscription itself dies, it is re-created with backoff (review S2).
   */
  async watchFills(cb: (fills: Fill[]) => void): Promise<void> {
    const ws = new WebSocketTransport({ isTestnet: true })
    const subs = new SubscriptionClient({ transport: ws })
    const subscribe = async (attempt = 0): Promise<void> => {
      try {
        await subs.userFills(
          { user: this.cfg.masterAddress },
          e => cb(e.fills.map(f => ({ coin: f.coin, px: Number(f.px), sz: Number(f.sz), oid: f.oid, tid: f.tid, closedPnl: Number(f.closedPnl), time: f.time }))),
          {
            onError: (err: unknown) => {
              console.warn('[fills] subscription failed, resubscribing:', (err as Error)?.message)
              void subscribe(1)
            },
          },
        )
        if (attempt > 0) console.log('[fills] resubscribed')
      } catch (err) {
        const delay = Math.min(60_000, 2_000 * 2 ** attempt)
        console.warn(`[fills] subscribe failed, retrying in ${delay / 1000}s:`, (err as Error).message)
        setTimeout(() => void subscribe(attempt + 1), delay)
      }
    }
    await subscribe()
  }

  /** The only function holding the agent key. Only reachable through Gate.submit. */
  readonly sender: Sender = async (action: GateAction) => {
    if (!this.exchange) throw new Error('read-only mode: no agent key configured')
    if (action.type === 'order') return this.exchange.order({ orders: action.orders, grouping: action.grouping })
    if (action.type === 'cancel') return this.exchange.cancel({ cancels: action.cancels })
    throw new Error('unreachable: gate allows only order and cancel')
  }
}
