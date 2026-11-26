// Accounts for multi-user mode. One directory per wallet: data/users/<address>/{user.json, state.json, telegram.json}.
// Agent private keys are encrypted at rest with AES-256-GCM (WALKAWAY_MASTER_KEY, 32 bytes), the wallet address
// bound as associated data so a record can't be moved to another user. Keys are never logged or returned by any API.
// Device tokens are stored as sha256 only.

import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type Hex = `0x${string}`

export interface Enc {
  iv: string
  tag: string
  ct: string
}

export interface AgentRec {
  address: string
  enc: Enc
  /** On-chain agent name, e.g. "walkaway valid_until 1810000000000". */
  name: string
  validUntil: number
  /** pending: typed data handed out, not yet approved on-chain. active: approved and verified. */
  status: 'pending' | 'active'
  createdAt: number
}

export interface DeviceRec {
  id: string
  name: string
  tokenHash: string
  createdAt: number
  lastSeen: number
}

export interface UserRec {
  address: string
  createdAt: number
  agent: AgentRec | null
  devices: DeviceRec[]
}

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex')
export const randomToken = () => randomBytes(32).toString('base64url')
const ADDRESS = /^0x[0-9a-f]{40}$/

export function normAddress(a: string): string {
  const x = a.toLowerCase()
  if (!ADDRESS.test(x)) throw Object.assign(new Error('bad address'), { statusCode: 400 })
  return x
}

export function parseMasterKey(raw: string | undefined): Buffer {
  const k = raw ? Buffer.from(raw.trim(), raw.trim().length === 64 ? 'hex' : 'base64') : Buffer.alloc(0)
  if (k.length !== 32) throw new Error('[boot] WALKAWAY_MASTER_KEY must be 32 bytes (64 hex chars or base64)')
  return k
}

export function encryptKey(master: Buffer, address: string, pk: Hex): Enc {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', master, iv)
  c.setAAD(Buffer.from(normAddress(address)))
  const ct = Buffer.concat([c.update(pk.slice(2), 'hex'), c.final()])
  return { iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), ct: ct.toString('base64') }
}

export function decryptKey(master: Buffer, address: string, e: Enc): Hex {
  const d = createDecipheriv('aes-256-gcm', master, Buffer.from(e.iv, 'base64'), { authTagLength: 16 })
  d.setAAD(Buffer.from(normAddress(address)))
  d.setAuthTag(Buffer.from(e.tag, 'base64'))
  const pk = Buffer.concat([d.update(Buffer.from(e.ct, 'base64')), d.final()])
  return `0x${pk.toString('hex')}`
}

/** Write to a temp file then rename: a crash never leaves a half-written record. */
export function writeAtomic(file: string, data: string): void {
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, data, { mode: 0o600 })
  renameSync(tmp, file)
}

const LAST_SEEN_SAVE_MS = 10 * 60 * 1000
export const MAX_DEVICES = 3

export class UserStore {
  private users = new Map<string, UserRec>()
  private byDeviceHash = new Map<string, { address: string; id: string }>()

  constructor(
    private readonly dir: string,
    private readonly master: Buffer,
    private readonly clock: () => number = Date.now,
  ) {
    mkdirSync(join(dir, 'users'), { recursive: true, mode: 0o700 })
    for (const name of readdirSync(join(dir, 'users'))) {
      if (!ADDRESS.test(name)) continue
      try {
        const rec = JSON.parse(readFileSync(join(dir, 'users', name, 'user.json'), 'utf8')) as UserRec
        if (rec.address !== name) continue
        this.users.set(name, rec)
        for (const d of rec.devices) this.byDeviceHash.set(d.tokenHash, { address: name, id: d.id })
      } catch (e) {
        console.warn(`[users] ${name} unreadable, skipped:`, (e as Error).message)
      }
    }
  }

  dirFor(address: string): string {
    return join(this.dir, 'users', normAddress(address))
  }

  get(address: string): UserRec | null {
    return this.users.get(normAddress(address)) ?? null
  }

  all(): UserRec[] {
    return [...this.users.values()]
  }

  /** Users holding an approved, unexpired agent (what the capacity cap counts; review H4). */
  activeCount(): number {
    const now = this.clock()
    return this.all().filter(u => u.agent?.status === 'active' && u.agent.validUntil > now).length
  }

  getOrCreate(address: string): UserRec {
    const a = normAddress(address)
    let u = this.users.get(a)
    if (!u) {
      u = { address: a, createdAt: this.clock(), agent: null, devices: [] }
      this.users.set(a, u)
      this.save(u)
    }
    return u
  }

  save(u: UserRec): void {
    const d = this.dirFor(u.address)
    mkdirSync(d, { recursive: true, mode: 0o700 })
    writeAtomic(join(d, 'user.json'), JSON.stringify(u))
  }

  // ---- agent key

  setPendingAgent(address: string, pk: Hex, agentAddress: string, name: string, validUntil: number): void {
    const u = this.getOrCreate(address)
    u.agent = { address: agentAddress.toLowerCase(), enc: encryptKey(this.master, u.address, pk), name, validUntil, status: 'pending', createdAt: this.clock() }
    this.save(u)
  }

  activateAgent(address: string): void {
    const u = this.get(address)
    if (!u?.agent) throw new Error('no pending agent')
    u.agent.status = 'active'
    this.save(u)
  }

  /** Decrypted key of an ACTIVE, unexpired agent; null otherwise. Callers must never log it. */
  agentKey(address: string): Hex | null {
    const u = this.get(address)
    if (!u?.agent || u.agent.status !== 'active' || u.agent.validUntil <= this.clock()) return null
    return decryptKey(this.master, u.address, u.agent.enc)
  }

  clearAgent(address: string): void {
    const u = this.get(address)
    if (!u) return
    u.agent = null
    this.save(u)
  }

  // ---- devices (glasses)

  /** Returns the raw token ONCE; only its hash is stored. At most MAX_DEVICES per account (review H2). */
  addDevice(address: string, name: string): { id: string; token: string } {
    const u = this.getOrCreate(address)
    if (u.devices.length >= MAX_DEVICES) throw Object.assign(new Error(`at most ${MAX_DEVICES} glasses per account · remove one on the dashboard first`), { statusCode: 409 })
    const token = randomToken()
    const id = randomBytes(6).toString('hex')
    const rec: DeviceRec = { id, name: name.slice(0, 40) || 'Even G2', tokenHash: sha256(token), createdAt: this.clock(), lastSeen: this.clock() }
    u.devices.push(rec)
    this.byDeviceHash.set(rec.tokenHash, { address: u.address, id })
    this.save(u)
    return { id, token }
  }

  removeDevice(address: string, id: string): boolean {
    const u = this.get(address)
    const d = u?.devices.find(x => x.id === id)
    if (!u || !d) return false
    u.devices = u.devices.filter(x => x !== d)
    this.byDeviceHash.delete(d.tokenHash)
    this.save(u)
    return true
  }

  /** Resolve a lens bearer token. The tenant comes ONLY from here, never from a request parameter. */
  deviceFor(token: string): { user: UserRec; device: DeviceRec } | null {
    const hit = this.byDeviceHash.get(sha256(token))
    const user = hit ? this.users.get(hit.address) : undefined
    const device = user?.devices.find(d => d.id === hit!.id)
    if (!user || !device) return null
    const now = this.clock()
    if (now - device.lastSeen > LAST_SEEN_SAVE_MS) {
      device.lastSeen = now
      this.save(user)
    }
    return { user, device }
  }

  /** Disconnect: forget the key, every device and all state. */
  delete(address: string): void {
    const u = this.get(address)
    if (!u) return
    for (const d of u.devices) this.byDeviceHash.delete(d.tokenHash)
    this.users.delete(u.address)
    rmSync(this.dirFor(u.address), { recursive: true, force: true })
  }
}
