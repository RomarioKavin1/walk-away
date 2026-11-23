// Hyperliquid testnet adapter: REST state snapshot and the gate's Sender.
// WebSocket live state comes later; REST is also the fallback and the pre-commit refetch.

import { ExchangeClient, HttpTransport, InfoClient } from '@nktkas/hyperliquid'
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
  private readonly exchange: ExchangeClient
  private metaByCoin = new Map<string, AssetMeta>()

  constructor(private readonly cfg: Config) {
    assertTestnetUrl(cfg.venueUrl)
    const transport = new HttpTransport({ isTestnet: true, apiUrl: cfg.venueUrl })
    this.info = new InfoClient({ transport })
    this.exchange = new ExchangeClient({ transport, wallet: privateKeyToAccount(cfg.agentKey) })
  }

  get agentAddress(): string {
    return privateKeyToAccount(this.cfg.agentKey).address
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

  /** One consistent snapshot for the gate and the resolver. Info queries use the MASTER address. */
  async fetchState(): Promise<VenueState> {
    if (this.metaByCoin.size === 0) await this.loadMeta()
    const user = this.cfg.masterAddress
    const [ch, orders, [, ctxs]] = await Promise.all([
      this.info.clearinghouseState({ user }),
      this.info.frontendOpenOrders({ user }),
      this.info.metaAndAssetCtxs(),
    ])
    const fetchedAt = Date.now()

    const positions: Position[] = ch.assetPositions
      .map(({ position: p }) => {
        const m = this.meta(p.coin)
        const markPx = Number(ctxs[m.asset]?.markPx)
        return {
          coin: p.coin,
          asset: m.asset,
          szi: Number(p.szi),
          entryPx: Number(p.entryPx),
          markPx,
          liquidationPx: p.liquidationPx === null ? null : Number(p.liquidationPx),
          szDecimals: m.szDecimals,
        }
      })
      .filter(p => p.szi !== 0)

    const openOrders: OpenOrder[] = orders.map(o => ({
      oid: o.oid,
      coin: o.coin,
      side: o.side,
      sz: Number(o.sz),
      reduceOnly: o.reduceOnly,
      isTrigger: o.isTrigger,
      triggerPx: o.isTrigger ? Number(o.triggerPx) : undefined,
    }))

    return { fetchedAt, venueTime: ch.time, positions, openOrders }
  }

  /** The only function holding the agent key. Only reachable through Gate.submit. */
  readonly sender: Sender = async (action: GateAction) => {
    if (action.type === 'order') return this.exchange.order({ orders: action.orders, grouping: action.grouping })
    if (action.type === 'cancel') return this.exchange.cancel({ cancels: action.cancels })
    throw new Error('unreachable: gate allows only order and cancel')
  }
}
