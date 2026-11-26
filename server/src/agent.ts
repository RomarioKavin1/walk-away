// "Authorize Walk-Away" with ONE wallet signature (spike S6). The server generates the agent key and keeps it
// encrypted; the browser only signs EIP-712 ApproveAgent typed data that the SERVER built (Testnet hard-coded,
// review M6). Before submitting, the recovered signer must equal the signed-in address.

import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { recoverTypedDataAddress, type Hex } from 'viem'
import type { HlShared } from './venue/hlshared.ts'
import type { UserStore } from './users.ts'
import { AuthError } from './auth.ts'

export const AGENT_BASE_NAME = 'walkaway'
/** HL caps valid_until at 180 days; stay clear of clock skew (review M4). */
export const AGENT_TTL_MS = 170 * 24 * 60 * 60 * 1000
const PENDING_TTL_MS = 5 * 60 * 1000

export const APPROVE_TYPES = {
  'HyperliquidTransaction:ApproveAgent': [
    { name: 'hyperliquidChain', type: 'string' },
    { name: 'agentAddress', type: 'address' },
    { name: 'agentName', type: 'string' },
    { name: 'nonce', type: 'uint64' },
  ],
} as const

export interface ApproveAction {
  type: 'approveAgent'
  signatureChainId: string
  hyperliquidChain: 'Testnet'
  agentAddress: string
  agentName: string
  nonce: number
}

export function approveTypedData(chainId: number, a: ApproveAction) {
  return {
    domain: { name: 'HyperliquidSignTransaction', version: '1', chainId, verifyingContract: '0x0000000000000000000000000000000000000000' as const },
    types: APPROVE_TYPES,
    primaryType: 'HyperliquidTransaction:ApproveAgent' as const,
    message: { hyperliquidChain: a.hyperliquidChain, agentAddress: a.agentAddress, agentName: a.agentName, nonce: a.nonce },
  }
}

/** Posts to /exchange. Injected so tests never touch the network. */
export type ExchangePost = (body: unknown) => Promise<{ status: string; response?: unknown }>
export type ExtraAgents = (user: string) => Promise<{ address: string; name: string; validUntil: number }[]>

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class AgentFlow {
  /** Typed data handed out and the fresh key behind it: MEMORY ONLY, swept after 5 min (review H4). */
  private pending = new Map<string, { action: ApproveAction; chainId: number; pk: Hex; expires: number }>()

  constructor(
    private readonly users: UserStore,
    private readonly post: ExchangePost,
    private readonly extraAgents: ExtraAgents,
    private readonly maxUsers: number,
    private readonly clock: () => number = Date.now,
    private readonly retryDelayMs = 1_500,
  ) {}

  private sweep() {
    const now = this.clock()
    for (const [k, v] of this.pending) if (v.expires < now) this.pending.delete(k)
  }

  /** Invite-only beta: when set, only these (lowercased) addresses may authorize (security review M1). */
  allowlist: Set<string> | null = null

  private checkCapacity(address: string) {
    if (this.allowlist && !this.allowlist.has(address.toLowerCase())) {
      throw new AuthError(403, 'Walk-Away is invite-only during the beta. Ask us for an invite with this wallet address.')
    }
    const u = this.users.get(address)
    const alreadyActive = u?.agent?.status === 'active' && u.agent.validUntil > this.clock()
    if (!alreadyActive && this.users.activeCount() >= this.maxUsers) {
      throw new AuthError(503, `Walk-Away is full during the beta (${this.maxUsers} accounts). Try again later.`)
    }
  }

  /** Generates a fresh agent (never reused: review M4) and returns the typed data to sign. Nothing is written to disk. */
  prepare(address: string, chainId: number) {
    if (!Number.isInteger(chainId) || chainId <= 0) throw new AuthError(400, 'bad chain id')
    this.sweep()
    this.checkCapacity(address)
    if (this.pending.size >= 1_000) throw new AuthError(429, 'busy · try again in a minute')
    const pk = generatePrivateKey()
    const agentAddress = privateKeyToAccount(pk).address.toLowerCase()
    const now = this.clock()
    const validUntil = now + AGENT_TTL_MS
    const action: ApproveAction = {
      type: 'approveAgent',
      signatureChainId: `0x${chainId.toString(16)}`,
      hyperliquidChain: 'Testnet',
      agentAddress,
      agentName: `${AGENT_BASE_NAME} valid_until ${validUntil}`,
      nonce: now,
    }
    this.pending.set(address, { action, chainId, pk, expires: now + PENDING_TTL_MS })
    return { typedData: approveTypedData(chainId, action), agentAddress, chain: 'Testnet', validUntil }
  }

  /** Verifies the signer, submits to HL, then activates the key. HL's "ok" is authoritative; extraAgents confirms. */
  async approve(address: string, signature: string): Promise<{ agentAddress: string; validUntil: number }> {
    const p = this.pending.get(address)
    if (!p || p.expires < this.clock()) {
      this.pending.delete(address)
      throw new AuthError(410, 'this authorization request expired · start again')
    }
    if (!/^0x[0-9a-fA-F]{130}$/.test(signature)) throw new AuthError(400, 'bad signature')
    const sig = signature as Hex
    const signer = (await recoverTypedDataAddress({ ...approveTypedData(p.chainId, p.action), signature: sig } as never)).toLowerCase()
    if (signer !== address) throw new AuthError(403, `that signature came from ${signer}, not the signed-in wallet`)
    this.checkCapacity(address) // again: concurrent approvals must not exceed the cap (review H4)
    let v = parseInt(sig.slice(130, 132), 16)
    if (v < 27) v += 27 // some wallets return 0/1 (review M3)
    this.pending.delete(address) // the signature is single use from here on
    const res = await this.post({ action: p.action, nonce: p.action.nonce, signature: { r: sig.slice(0, 66), s: `0x${sig.slice(66, 130)}`, v } })
    if (res.status !== 'ok') {
      // HL's own words (e.g. "Must deposit before performing actions", too many agents): shown verbatim (review M4).
      throw new AuthError(400, `Hyperliquid said: ${typeof res.response === 'string' ? res.response : JSON.stringify(res.response)}`)
    }
    const validUntil = Number(p.action.agentName.split(' ').pop())
    // HL accepted it: keep the key now, so a lagging confirmation can't lose an approved agent (review M3).
    this.users.setPendingAgent(address, p.pk, p.action.agentAddress, p.action.agentName, validUntil)
    this.users.activateAgent(address)
    let listed = false
    for (let i = 0; i < 4 && !listed; i++) {
      if (i) await sleep(this.retryDelayMs * i)
      listed = await this.extraAgents(address)
        .then(list => list.some(a => a.address.toLowerCase() === p.action.agentAddress))
        .catch(() => false)
    }
    if (!listed) console.warn(`[agent] ${address}: HL said ok but extraAgents does not list ${p.action.agentAddress} yet`)
    return { agentAddress: p.action.agentAddress, validUntil }
  }
}

/** Real HL wiring: both calls charge the shared per-IP budget. */
export function hlAgentIo(shared: HlShared): { post: ExchangePost; extraAgents: ExtraAgents } {
  const base = shared.apiUrl
  return {
    post: async body => {
      const r = await fetch(`${base}/exchange`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      return (await r.json()) as { status: string; response?: unknown }
    },
    extraAgents: async user => {
      await shared.limit(20)
      const r = await fetch(`${base}/info`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'extraAgents', user }) })
      return (await r.json()) as { address: string; name: string; validUntil: number }[]
    },
  }
}
