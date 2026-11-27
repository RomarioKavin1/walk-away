// Everything about Hyperliquid that is per server IP, shared by all tenants (product plan B1):
// one HTTP transport + InfoClient, one meta cache, one WebSocket for fills, and one weight budget.
// HL limits per IP: 1,200 info weight/min (we budget 1,000), at most 10 unique users across user-specific WS subscriptions.

import { HttpTransport, InfoClient, SubscriptionClient, WebSocketTransport } from '@nktkas/hyperliquid'
import { assertTestnetUrl, TESTNET_API } from '../config.ts'
import type { Fill } from '../fills.ts'

export interface AssetMeta {
  asset: number
  coin: string
  szDecimals: number
  maxLeverage: number
}

/** Continuous-refill token bucket. `take` waits for budget; past `maxWaitMs` it throws instead of piling up. */
export class TokenBucket {
  private tokens: number
  private last: number
  constructor(
    readonly perMinute: number,
    private readonly maxWaitMs = 8_000,
    private readonly clock: () => number = Date.now,
    private readonly sleep: (ms: number) => Promise<void> = ms => new Promise(r => setTimeout(r, ms)),
  ) {
    this.tokens = perMinute
    this.last = clock()
  }
  private refill() {
    const now = this.clock()
    this.tokens = Math.min(this.perMinute, this.tokens + ((now - this.last) * this.perMinute) / 60_000)
    this.last = now
  }
  /** Remaining budget right now (for tests and /healthz). */
  get available(): number {
    this.refill()
    return this.tokens
  }
  async take(weight: number): Promise<void> {
    this.refill()
    if (this.tokens >= weight) {
      this.tokens -= weight
      return
    }
    const waitMs = ((weight - this.tokens) * 60_000) / this.perMinute
    if (waitMs > this.maxWaitMs) throw new Error('exchange read budget exhausted · try again shortly')
    this.tokens -= weight // reserve now so concurrent callers queue behind this one
    await this.sleep(waitMs)
  }
}

/** HL's documented cap on unique users across user-specific WebSocket subscriptions, per IP. */
export const MAX_WS_USERS = 10

export class HlShared {
  readonly transport: HttpTransport
  readonly info: InfoClient
  private metaByCoin = new Map<string, AssetMeta>()
  private metaLoading: Promise<void> | null = null
  private subs: SubscriptionClient | null = null
  private readonly fillUsers = new Map<string, { unsubscribe(): Promise<void> } | null>()

  constructor(
    readonly apiUrl = TESTNET_API,
    readonly bucket = new TokenBucket(1_000),
  ) {
    assertTestnetUrl(apiUrl)
    this.transport = new HttpTransport({ isTestnet: true, apiUrl })
    this.info = new InfoClient({ transport: this.transport })
  }

  /** Charge the shared budget before any info call (meta/frontendOpenOrders 20, clearinghouseState 2, exchange 1). */
  limit(weight: number): Promise<void> {
    return this.bucket.take(weight)
  }

  /** Single-flight: concurrent tenants share one meta load. */
  loadMeta(): Promise<void> {
    if (!this.metaLoading) {
      this.metaLoading = (async () => {
        await this.limit(20)
        const meta = await this.info.meta()
        meta.universe.forEach((u, asset) => {
          this.metaByCoin.set(u.name, { asset, coin: u.name, szDecimals: u.szDecimals, maxLeverage: u.maxLeverage })
        })
      })().finally(() => {
        this.metaLoading = null
      })
    }
    return this.metaLoading
  }

  get metaLoaded(): boolean {
    return this.metaByCoin.size > 0
  }

  hasMeta(coin: string): boolean {
    return this.metaByCoin.has(coin)
  }

  meta(coin: string): AssetMeta {
    const m = this.metaByCoin.get(coin)
    if (!m) throw new Error(`unknown coin ${coin} (meta not loaded?)`)
    return m
  }

  get wsUsers(): number {
    return this.fillUsers.size
  }

  /**
   * Fills for `user` on the ONE shared WebSocket. Returns false when HL's 10-user cap is reached (the caller
   * then simply has no fill alerts). The SDK reconnects and resubscribes; snapshots pass through (review S1).
   */
  async watchFills(user: string, cb: (fills: Fill[]) => void): Promise<boolean> {
    const key = user.toLowerCase()
    if (this.fillUsers.has(key)) return true
    if (this.fillUsers.size >= MAX_WS_USERS) return false
    this.fillUsers.set(key, null)
    this.subs ??= new SubscriptionClient({ transport: new WebSocketTransport({ isTestnet: true }) })
    const subs = this.subs
    const subscribe = async (attempt = 0): Promise<void> => {
      try {
        if (!this.fillUsers.has(key)) return // unwatched meanwhile
        const sub = await subs.userFills(
          { user: key as `0x${string}` },
          e => cb(e.fills.map(f => ({ coin: f.coin, px: Number(f.px), sz: Number(f.sz), oid: f.oid, tid: f.tid, closedPnl: Number(f.closedPnl), time: f.time }))),
          {
            onError: (err: unknown) => {
              console.warn('[fills] subscription failed, resubscribing:', (err as Error)?.message)
              void subscribe(1)
            },
          },
        )
        // Unwatched while subscribing: release the slot instead of feeding a disposed tenant (review M8).
        if (!this.fillUsers.has(key)) return void sub.unsubscribe().catch(() => {})
        this.fillUsers.set(key, sub)
        if (attempt > 0) console.log('[fills] resubscribed')
      } catch (err) {
        if (!this.fillUsers.has(key)) return
        const delay = Math.min(60_000, 2_000 * 2 ** attempt)
        console.warn(`[fills] subscribe failed, retrying in ${delay / 1000}s:`, (err as Error).message)
        setTimeout(() => void subscribe(attempt + 1), delay)
      }
    }
    await subscribe()
    return true
  }

  /** Frees the user's WebSocket slot (tenant disconnected or Telegram unlinked). */
  async unwatchFills(user: string): Promise<void> {
    const key = user.toLowerCase()
    const sub = this.fillUsers.get(key)
    this.fillUsers.delete(key)
    await sub?.unsubscribe().catch(() => {})
  }
}
