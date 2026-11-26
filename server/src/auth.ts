// Web sign-in (EIP-4361 "Sign-In with Ethereum"), sessions, the glasses device-code flow, and rate limits.
// Everything is a bearer token: no cookies, so no CSRF surface. Only hashes of tokens are kept.

import { randomBytes, randomInt } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { getAddress, verifyMessage, type Hex } from 'viem'
import { normAddress, randomToken, sha256, writeAtomic } from './users.ts'

// No 0/O/1/I: typed from a green lens onto a phone.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newDeviceCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
export const normCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

const NONCE_TTL_MS = 5 * 60 * 1000
export const SESSION_TTL_MS = 12 * 60 * 60 * 1000
const DEVICE_CODE_TTL_MS = 10 * 60 * 1000
const MAX_PENDING_NONCES = 5_000
const MAX_PENDING_CODES = 500
/** Wrong code entries before a session is locked out of linking, and server-wide per 10 minutes. */
const WRONG_PER_SESSION = 5
const WRONG_GLOBAL = 100
const WRONG_WINDOW_MS = 10 * 60 * 1000

export class AuthError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message)
  }
}

/** Fixed-window-ish sliding counter keyed by any string (client IP, device token hash…). */
export class RateLimiter {
  private hits = new Map<string, number[]>()
  constructor(private readonly clock: () => number = Date.now) {}
  /** True if allowed (and counted). */
  hit(key: string, limit: number, windowMs: number): boolean {
    const now = this.clock()
    const recent = (this.hits.get(key) ?? []).filter(t => now - t < windowMs)
    if (recent.length >= limit) {
      this.hits.set(key, recent)
      return false
    }
    recent.push(now)
    this.hits.set(key, recent)
    if (this.hits.size > 20_000) this.prune(now, windowMs)
    return true
  }
  private prune(now: number, windowMs: number) {
    for (const [k, v] of this.hits) if (v.every(t => now - t >= windowMs)) this.hits.delete(k)
  }
}

export interface SiweParams {
  /** Host shown in the message, e.g. "walkaway.example.com". Wallets compare it with the page origin. */
  domain: string
  uri: string
}

interface PendingNonce {
  address: string
  message: string
  expires: number
}

interface Session {
  address: string
  expires: number
}

interface PendingDevice {
  code: string
  pollHash: string
  expires: number
  /** Set when a signed-in user confirmed this code. The raw device token is handed to the lens ONCE. */
  token?: string
  address?: string
}

export class Auth {
  private nonces = new Map<string, PendingNonce>()
  private sessions = new Map<string, Session>()
  private devices = new Map<string, PendingDevice>() // by code
  private wrongBySession = new Map<string, number>()
  private wrongGlobal: number[] = []

  constructor(
    private readonly siwe: SiweParams,
    private readonly sessionFile: string | null = null,
    private readonly clock: () => number = Date.now,
  ) {
    if (sessionFile) {
      try {
        const saved = JSON.parse(readFileSync(sessionFile, 'utf8')) as [string, Session][]
        const now = clock()
        for (const [h, s] of saved) if (s.expires > now) this.sessions.set(h, s)
      } catch {
        /* first run */
      }
    }
  }

  // ---------------------------------------------------------------- sign-in

  /** Builds the exact EIP-4361 message the wallet will show. The server remembers it; the client only signs it. */
  challenge(address: string, chainId: number): { message: string } {
    const a = normAddress(address)
    if (!Number.isInteger(chainId) || chainId <= 0) throw new AuthError(400, 'bad chain id')
    if (this.nonces.size >= MAX_PENDING_NONCES) this.sweep()
    if (this.nonces.size >= MAX_PENDING_NONCES) throw new AuthError(429, 'busy · try again in a minute')
    const nonce = randomBytes(12).toString('hex')
    const now = this.clock()
    const message = [
      `${this.siwe.domain} wants you to sign in with your Ethereum account:`,
      getAddress(a),
      '',
      'Sign in to Walk-Away. This signature does not authorize any trade or transfer.',
      '',
      `URI: ${this.siwe.uri}`,
      'Version: 1',
      `Chain ID: ${chainId}`,
      `Nonce: ${nonce}`,
      `Issued At: ${new Date(now).toISOString()}`,
      `Expiration Time: ${new Date(now + NONCE_TTL_MS).toISOString()}`,
    ].join('\n')
    this.nonces.set(nonce, { address: a, message, expires: now + NONCE_TTL_MS })
    return { message }
  }

  /** Verifies the signature over the message WE issued (single use). Returns a session token. */
  async verify(message: string, signature: string): Promise<{ token: string; address: string; expires: number }> {
    const nonce = /\nNonce: ([0-9a-f]{24})\n/.exec(message)?.[1]
    const p = nonce ? this.nonces.get(nonce) : undefined
    if (!p || !nonce) throw new AuthError(401, 'sign-in request expired · try again')
    this.nonces.delete(nonce) // single use, even on failure
    if (p.message !== message) throw new AuthError(401, 'message was altered')
    if (p.expires < this.clock()) throw new AuthError(401, 'sign-in request expired · try again')
    if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) throw new AuthError(400, 'bad signature')
    const ok = await verifyMessage({ address: getAddress(p.address), message, signature: signature as Hex }).catch(() => false)
    if (!ok) throw new AuthError(401, 'signature does not match this wallet')
    const token = randomToken()
    const s = { address: p.address, expires: this.clock() + SESSION_TTL_MS }
    this.sessions.set(sha256(token), s)
    this.persist()
    return { token, address: s.address, expires: s.expires }
  }

  /** Address of a valid session, else throws 401. */
  session(token: string | undefined): string {
    const s = token ? this.sessions.get(sha256(token)) : undefined
    if (!s || s.expires < this.clock()) throw new AuthError(401, 'signed out')
    return s.address
  }

  signOut(token: string): void {
    this.sessions.delete(sha256(token))
    this.persist()
  }

  /** Every session of an address (Disconnect). */
  endSessionsOf(address: string): void {
    for (const [h, s] of this.sessions) if (s.address === address) this.sessions.delete(h)
    this.persist()
  }

  private persist() {
    if (!this.sessionFile) return
    const now = this.clock()
    writeAtomic(this.sessionFile, JSON.stringify([...this.sessions].filter(([, s]) => s.expires > now)))
  }

  private sweep() {
    const now = this.clock()
    for (const [k, v] of this.nonces) if (v.expires < now) this.nonces.delete(k)
    for (const [k, v] of this.devices) if (v.expires < now) this.devices.delete(k)
  }

  // ---------------------------------------------------------------- glasses (device-code flow)

  /** The lens asks for a code to show. The poll secret stays on the lens; the code is what the user types. */
  startDevice(): { code: string; pollSecret: string; expiresIn: number } {
    this.sweep()
    if (this.devices.size >= MAX_PENDING_CODES) throw new AuthError(429, 'busy · try again in a minute')
    let code = newDeviceCode()
    while (this.devices.has(code)) code = newDeviceCode()
    const pollSecret = randomToken()
    this.devices.set(code, { code, pollHash: sha256(pollSecret), expires: this.clock() + DEVICE_CODE_TTL_MS })
    return { code, pollSecret, expiresIn: DEVICE_CODE_TTL_MS / 1000 }
  }

  /** Lens polls with its secret. Returns the device token exactly once, after the user confirmed on the web. */
  pollDevice(pollSecret: string): { status: 'pending' | 'linked' | 'expired'; token?: string } {
    const h = sha256(pollSecret)
    for (const [code, d] of this.devices) {
      if (d.pollHash !== h) continue
      if (d.expires < this.clock() && !d.token) {
        this.devices.delete(code)
        return { status: 'expired' }
      }
      if (d.token) {
        this.devices.delete(code)
        return { status: 'linked', token: d.token }
      }
      return { status: 'pending' }
    }
    return { status: 'expired' }
  }

  /**
   * A signed-in user confirms a code shown on THEIR glasses. Wrong codes are capped per session and server-wide
   * (review M1). `issue` creates the device record and returns its raw token.
   */
  confirmDevice(sessionToken: string, address: string, code: string, issue: () => { id: string; token: string }): { id: string } {
    const sh = sha256(sessionToken)
    const now = this.clock()
    this.wrongGlobal = this.wrongGlobal.filter(t => now - t < WRONG_WINDOW_MS)
    if ((this.wrongBySession.get(sh) ?? 0) >= WRONG_PER_SESSION || this.wrongGlobal.length >= WRONG_GLOBAL) {
      throw new AuthError(429, 'too many wrong codes · try again later')
    }
    const d = this.devices.get(normCode(code))
    if (!d || d.expires < now || d.token) {
      this.wrongBySession.set(sh, (this.wrongBySession.get(sh) ?? 0) + 1)
      this.wrongGlobal.push(now)
      throw new AuthError(404, 'no glasses are showing that code right now')
    }
    const dev = issue()
    d.token = dev.token
    d.address = address
    d.expires = now + 60_000 // the lens collects it on its next poll
    return { id: dev.id }
  }
}
