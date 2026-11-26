// Runtime registry for multi-user mode: one {Hyperliquid adapter, Service, Store, TelegramLink} per account with
// an ACTIVE agent. Every tenant has its own Gate (inside Service) signing with its own key; all share the per-IP
// HL layer. Background watching (fills, "left uncovered", profit pings) runs only for Telegram-linked accounts,
// because that is the only place those alerts can go (plan B1).

import { join } from 'node:path'
import { Hyperliquid } from './venue/hyperliquid.ts'
import type { HlShared } from './venue/hlshared.ts'
import { Service, type ServiceOptions } from './service.ts'
import { Store } from './store.ts'
import { nullNotifier, TelegramLink } from './telegram.ts'
import type { BotIO } from './tgrouter.ts'
import type { UserStore } from './users.ts'

/** Lens open: positions every 2 s (weight 2), orders every 10 s (weight 20) ≈ 180 weight/min per lens. */
export const MULTI_CADENCE: ServiceOptions = { tickMs: 2_000, ordersEvery: 5, backgroundMs: 60_000 }

export interface Tenant {
  address: string
  agentAddress: string
  venue: Hyperliquid
  svc: Service
  tg: TelegramLink | null
}

export class Tenants {
  private map = new Map<string, Tenant>()
  private syncTimer: ReturnType<typeof setInterval> | null = null

  constructor(
    private readonly users: UserStore,
    private readonly shared: HlShared,
    private readonly bot: BotIO | null,
    private readonly clock: () => number = Date.now,
    private readonly cadence: ServiceOptions = MULTI_CADENCE,
  ) {}

  /** The tenant of an account with an active, unexpired agent; built on first use. Null otherwise. */
  get(address: string): Tenant | null {
    const u = this.users.get(address)
    const agent = u?.agent
    if (!u || !agent || agent.status !== 'active' || agent.validUntil <= this.clock()) {
      if (this.map.has(address)) this.drop(address)
      return null
    }
    const existing = this.map.get(u.address)
    if (existing && existing.agentAddress === agent.address) return existing
    if (existing) this.drop(u.address) // re-authorized with a new key
    const key = this.users.agentKey(u.address)
    if (!key) return null
    const dir = this.users.dirFor(u.address)
    const venue = new Hyperliquid({ venueUrl: this.shared.apiUrl, masterAddress: u.address as `0x${string}`, agentKey: key, port: 0 }, this.shared)
    const tg = this.bot
      ? new TelegramLink(this.bot.send, `@${this.bot.username}`, join(dir, 'telegram.json'), 'testnet', null, 1_000, this.bot.extras, this.clock, false)
      : null
    const svc = new Service(venue, this.clock, tg ?? nullNotifier, new Store(join(dir, 'state.json')), this.cadence)
    const t: Tenant = { address: u.address, agentAddress: agent.address, venue, svc, tg }
    this.map.set(u.address, t)
    this.syncOne(t)
    return t
  }

  /** Stop every timer and free the WebSocket slot (Disconnect, key change, expiry). */
  drop(address: string): void {
    const t = this.map.get(address)
    if (!t) return
    t.svc.dispose()
    this.map.delete(address)
  }

  /** [address, link] of every live tenant with Telegram, for the router. */
  *links(): Iterable<[string, TelegramLink]> {
    for (const t of this.map.values()) if (t.tg) yield [t.address, t.tg]
  }

  linkFor(address: string): TelegramLink | null {
    return this.get(address)?.tg ?? null
  }

  /** Background runs exactly while Telegram is paired. */
  private syncOne(t: Tenant): void {
    const want = !!t.tg?.pairedChat
    if (want && !t.svc.backgroundRunning) t.svc.startBackground()
    if (!want && t.svc.backgroundRunning) t.svc.stopBackground()
  }

  /** Boot: build every active tenant (so Telegram-linked ones resume watching), then keep background in sync. */
  start(syncEveryMs = 15_000): void {
    for (const u of this.users.all()) this.get(u.address)
    this.syncTimer = setInterval(() => {
      for (const u of this.users.all()) {
        const t = this.get(u.address) // also drops expired agents
        if (t) this.syncOne(t)
      }
    }, syncEveryMs)
  }

  stop(): void {
    if (this.syncTimer) clearInterval(this.syncTimer)
    for (const a of [...this.map.keys()]) this.drop(a)
  }

  get size(): number {
    return this.map.size
  }
}
