import { mkdtempSync, readFileSync, readdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { AgentFlow, AGENT_TTL_MS, approveTypedData } from '../src/agent.ts'
import { Auth, AuthError, RateLimiter } from '../src/auth.ts'
import { decryptKey, encryptKey, UserStore } from '../src/users.ts'
import { TelegramRouter, type BotIO } from '../src/tgrouter.ts'
import { TelegramLink } from '../src/telegram.ts'
import { TokenBucket, HlShared } from '../src/venue/hlshared.ts'
import { Tenants } from '../src/tenants.ts'

const MASTER = Buffer.alloc(32, 7)
const tmp = () => mkdtempSync(join(tmpdir(), 'wa-'))
const wallet = () => privateKeyToAccount(generatePrivateKey())
const SITE = { domain: 'walkaway.test', uri: 'https://walkaway.test' }

describe('users: keys at rest', () => {
  it('round-trips and binds the ciphertext to the address', () => {
    const pk = generatePrivateKey()
    const a = wallet().address.toLowerCase()
    const e = encryptKey(MASTER, a, pk)
    expect(decryptKey(MASTER, a, e)).toBe(pk)
    expect(JSON.stringify(e)).not.toContain(pk.slice(2))
    expect(() => decryptKey(MASTER, wallet().address, e)).toThrow() // moved to another user
    expect(() => decryptKey(Buffer.alloc(32, 8), a, e)).toThrow() // wrong master key
  })
  it('stores only token hashes, resolves devices, survives reload, deletes everything', () => {
    const dir = tmp()
    const s = new UserStore(dir, MASTER)
    const a = wallet().address
    const pk = generatePrivateKey()
    s.setPendingAgent(a, pk, wallet().address, 'walkaway valid_until 9', Date.now() + 1e9)
    expect(s.agentKey(a)).toBeNull() // pending is not usable
    s.activateAgent(a)
    expect(s.agentKey(a)).toBe(pk)
    const { token } = s.addDevice(a, 'G2')
    const raw = readFileSync(join(s.dirFor(a), 'user.json'), 'utf8')
    expect(raw).not.toContain(token)
    expect(raw).not.toContain(pk.slice(2))
    const again = new UserStore(dir, MASTER)
    expect(again.deviceFor(token)?.user.address).toBe(a.toLowerCase())
    expect(again.deviceFor('nope')).toBeNull()
    again.delete(a)
    expect(again.deviceFor(token)).toBeNull()
    expect(readdirSync(join(dir, 'users'))).toEqual([])
  })
  it('an expired agent key is never handed out', () => {
    let now = 1_000
    const s = new UserStore(tmp(), MASTER, () => now)
    const a = wallet().address
    s.setPendingAgent(a, generatePrivateKey(), wallet().address, 'x', 2_000)
    s.activateAgent(a)
    expect(s.agentKey(a)).not.toBeNull()
    now = 2_000
    expect(s.agentKey(a)).toBeNull()
  })
})

describe('auth: sign-in with Ethereum', () => {
  it('verifies our own message once and issues a session', async () => {
    const w = wallet()
    const auth = new Auth(SITE)
    const { message } = auth.challenge(w.address, 1)
    expect(message).toContain('walkaway.test wants you to sign in')
    expect(message).toContain('does not authorize any trade')
    const sig = await w.signMessage({ message })
    const s = await auth.verify(message, sig)
    expect(auth.session(s.token)).toBe(w.address.toLowerCase())
    await expect(auth.verify(message, sig)).rejects.toThrow(/expired/) // nonce is single use
  })
  it('rejects a tampered message and another wallet', async () => {
    const w = wallet()
    const auth = new Auth(SITE)
    const { message } = auth.challenge(w.address, 1)
    await expect(auth.verify(message.replace('Walk-Away', 'Walk-Awaz'), await w.signMessage({ message }))).rejects.toThrow(/altered/)
    const m2 = auth.challenge(w.address, 1).message
    await expect(auth.verify(m2, await wallet().signMessage({ message: m2 }))).rejects.toThrow(/does not match/)
  })
  it('sessions expire and can end', async () => {
    let now = 0
    const w = wallet()
    const auth = new Auth(SITE, null, () => now)
    const { message } = auth.challenge(w.address, 1)
    const { token } = await auth.verify(message, await w.signMessage({ message }))
    now = 13 * 3600 * 1000
    expect(() => auth.session(token)).toThrow(AuthError)
  })
})

describe('auth: glasses device-code flow', () => {
  it('links only after a signed-in confirm, hands the token out once', () => {
    const auth = new Auth(SITE)
    const { code, pollSecret } = auth.startDevice()
    expect(auth.pollDevice(pollSecret).status).toBe('pending')
    auth.confirmDevice('session-1', '0xabc', code.slice(0, 3) + ' ' + code.slice(3).toLowerCase(), () => ({ id: 'd1', token: 'TOKEN' }))
    expect(auth.pollDevice(pollSecret)).toEqual({ status: 'linked', token: 'TOKEN' })
    expect(auth.pollDevice(pollSecret).status).toBe('expired')
    expect(() => auth.confirmDevice('session-1', '0xabc', code, () => ({ id: 'd2', token: 'T2' }))).toThrow(/no glasses/) // used
  })
  it('caps wrong codes per session (review M1)', () => {
    const auth = new Auth(SITE)
    const { code } = auth.startDevice()
    for (let i = 0; i < 5; i++) expect(() => auth.confirmDevice('s', '0xabc', 'ZZZZZZ', () => ({ id: 'x', token: 'x' }))).toThrow(/no glasses/)
    expect(() => auth.confirmDevice('s', '0xabc', code, () => ({ id: 'x', token: 'x' }))).toThrow(/too many/)
  })
  it('codes expire after 10 minutes', () => {
    let now = 0
    const auth = new Auth(SITE, null, () => now)
    const { code, pollSecret } = auth.startDevice()
    now = 11 * 60 * 1000
    expect(() => auth.confirmDevice('s', '0xabc', code, () => ({ id: 'x', token: 'x' }))).toThrow(/no glasses/)
    expect(auth.pollDevice(pollSecret).status).toBe('expired')
  })
  it('rate limiter counts per key', () => {
    const rl = new RateLimiter(() => 0)
    expect(rl.hit('a', 2, 1000)).toBe(true)
    expect(rl.hit('a', 2, 1000)).toBe(true)
    expect(rl.hit('a', 2, 1000)).toBe(false)
    expect(rl.hit('b', 2, 1000)).toBe(true)
  })
})

describe('agent: one-signature authorization', () => {
  const setup = (max = 10, post = vi.fn(async (_b: unknown): Promise<{ status: string; response?: unknown }> => ({ status: 'ok' }))) => {
    const users = new UserStore(tmp(), MASTER)
    let listed: string[] = []
    const extra = vi.fn(async () => listed.map(address => ({ address, name: 'walkaway', validUntil: 0 })))
    const flow = new AgentFlow(users, async b => {
      const r = await post(b)
      listed.push((b as { action: { agentAddress: string } }).action.agentAddress)
      return r
    }, extra, max)
    return { users, flow, post, setListed: (l: string[]) => (listed = l) }
  }
  it('Testnet is server-built; signer checked; key activated after HL lists it', async () => {
    const { users, flow, post } = setup()
    const w = wallet()
    const a = w.address.toLowerCase()
    const p = flow.prepare(a, 421614)
    expect(p.typedData.message.hyperliquidChain).toBe('Testnet')
    expect(p.typedData.domain.chainId).toBe(421614)
    expect(p.validUntil - Date.now()).toBeLessThanOrEqual(AGENT_TTL_MS)
    expect(p.typedData.message.agentName).toMatch(/^walkaway valid_until \d+$/)
    const sig = await w.signTypedData(p.typedData as never)
    await flow.approve(a, sig)
    const body = post.mock.calls[0]![0] as unknown as { action: { hyperliquidChain: string; signatureChainId: string }; signature: { v: number } }
    expect(body.action.hyperliquidChain).toBe('Testnet')
    expect(body.action.signatureChainId).toBe('0x66eee')
    expect([27, 28]).toContain(body.signature.v)
    expect(users.get(a)?.agent?.status).toBe('active')
    expect(users.agentKey(a)).toMatch(/^0x[0-9a-f]{64}$/)
  })
  it('refuses a signature from a different wallet', async () => {
    const { flow, post } = setup()
    const a = wallet().address.toLowerCase()
    const p = flow.prepare(a, 1)
    await expect(flow.approve(a, await wallet().signTypedData(p.typedData as never))).rejects.toThrow(/not the signed-in wallet/)
    expect(post).not.toHaveBeenCalled()
  })
  it("shows Hyperliquid's error verbatim and keeps nothing active", async () => {
    const { users, flow } = setup(10, vi.fn(async (_b: unknown): Promise<{ status: string; response?: unknown }> => ({ status: 'err', response: 'User has not deposited' })))
    const w = wallet()
    const a = w.address.toLowerCase()
    const p = flow.prepare(a, 1)
    await expect(flow.approve(a, await w.signTypedData(p.typedData as never))).rejects.toThrow(/Hyperliquid said: User has not deposited/)
    expect(users.agentKey(a)).toBeNull()
  })
  it('enforces the beta capacity for new accounts only', async () => {
    const { flow } = setup(1)
    const w = wallet()
    const a = w.address.toLowerCase()
    await flow.approve(a, await w.signTypedData(flow.prepare(a, 1).typedData as never))
    expect(() => flow.prepare(wallet().address.toLowerCase(), 1)).toThrow(/full/)
    expect(() => flow.prepare(a, 1)).not.toThrow() // re-authorizing an existing account is fine
  })
  it('typed data matches what a wallet signs (recoverable)', async () => {
    const w = wallet()
    const td = approveTypedData(1, { type: 'approveAgent', signatureChainId: '0x1', hyperliquidChain: 'Testnet', agentAddress: wallet().address.toLowerCase(), agentName: 'walkaway', nonce: 1 })
    const { recoverTypedDataAddress } = await import('viem')
    expect(await recoverTypedDataAddress({ ...td, signature: await w.signTypedData(td as never) } as never)).toBe(w.address)
  })
})

describe('telegram router (one bot, many accounts)', () => {
  const mk = () => {
    const sent: [number, string][] = []
    const io: BotIO = {
      username: 'wa_bot',
      send: async (c, t) => void sent.push([c, t]),
      extras: { sendButtons: async () => 1, edit: async () => undefined },
    }
    const links = new Map<string, TelegramLink>()
    const linkFor = (a: string) => {
      if (!links.has(a)) links.set(a, new TelegramLink(io.send, '@wa_bot', null, 'testnet', null, 1, io.extras, Date.now, false))
      return links.get(a)!
    }
    let now = 0
    const r = new TelegramRouter(io, () => links.entries(), linkFor, 'walkaway.test', () => now)
    return { r, sent, links, linkFor, tick: (ms: number) => (now += ms) }
  }
  it('a one-time start link pairs the chat and makes the presser the owner', async () => {
    const { r, linkFor } = mk()
    const url = r.startLink('0xa')
    const token = url.split('start=')[1]!
    await r.onMessage(500, `/start ${token}`, true, 77)
    expect(linkFor('0xa').pairedChat).toBe(500)
    expect(linkFor('0xa').pairing()).toBeNull() // no lens pairing in multi-user mode
    await r.onMessage(600, `/start ${token}`, true, 88) // single use
    expect(linkFor('0xa').pairedChat).toBe(500)
  })
  it('last pairing wins across accounts; groups are ignored', async () => {
    const { r, linkFor } = mk()
    await r.onMessage(500, `/start ${r.startLink('0xa').split('start=')[1]}`, true, 77)
    await r.onMessage(500, `/start ${r.startLink('0xb').split('start=')[1]}`, true, 77)
    expect(linkFor('0xa').pairedChat).toBeNull()
    expect(linkFor('0xb').pairedChat).toBe(500)
    await r.onMessage(-100, `/start ${r.startLink('0xc').split('start=')[1]}`, false, 77)
    expect(linkFor('0xc').pairedChat).toBeNull()
  })
  it('strangers get one pointer per 10 minutes, nothing else', async () => {
    const { r, sent, tick } = mk()
    await r.onMessage(900, 'hello', true, 1)
    await r.onMessage(900, 'hello?', true, 1)
    expect(sent.filter(([c]) => c === 900)).toHaveLength(1)
    tick(11 * 60 * 1000)
    await r.onMessage(900, 'hi', true, 1)
    expect(sent.filter(([c]) => c === 900)).toHaveLength(2)
  })
  it('button taps only reach the paired account, and only from its owner', async () => {
    const { r, linkFor } = mk()
    await r.onMessage(500, `/start ${r.startLink('0xa').split('start=')[1]}`, true, 77)
    const place = vi.fn(async () => ({ ok: true, lines: ['PLACED 1 STOP'] }))
    linkFor('0xa').askUncovered(1, ['ETH'], '-$10', place)
    await new Promise(r => setTimeout(r, 0))
    expect(await r.onCallback(999, 'wa:place:x', 77)).toBe('') // other chat
    const nonce = (linkFor('0xa') as unknown as { ask: { nonce: string } }).ask.nonce
    expect(await r.onCallback(500, `wa:place:${nonce}`, 12)).toBe('') // not the owner
    expect(await r.onCallback(500, `wa:place:${nonce}`, 77)).toMatch(/Confirm/)
  })
})

describe('shared HL budget', () => {
  it('token bucket refills continuously and refuses long waits', async () => {
    let now = 0
    const slept: number[] = []
    const b = new TokenBucket(60, 2_000, () => now, async ms => void slept.push(ms))
    await b.take(60)
    expect(b.available).toBe(0)
    now += 1_000
    expect(Math.round(b.available)).toBe(1)
    await b.take(2) // waits ~1 s for the missing token
    expect(slept[0]).toBeCloseTo(1_000)
    await expect(b.take(10)).rejects.toThrow(/budget/)
  })
})

describe('tenants', () => {
  it('builds per-account services only for active agents, isolated keys, dropped on expiry', () => {
    let now = 1_000
    const users = new UserStore(tmp(), MASTER, () => now)
    const shared = new HlShared()
    const t = new Tenants(users, shared, null, () => now)
    const a = wallet().address.toLowerCase()
    const b = wallet().address.toLowerCase()
    expect(t.get(a)).toBeNull()
    users.setPendingAgent(a, generatePrivateKey(), wallet().address, 'x', 5_000)
    expect(t.get(a)).toBeNull() // pending
    users.activateAgent(a)
    users.setPendingAgent(b, generatePrivateKey(), wallet().address, 'y', 50_000)
    users.activateAgent(b)
    const ta = t.get(a)!
    const tb = t.get(b)!
    expect(ta.venue.masterAddress).toBe(a)
    expect(tb.venue.masterAddress).toBe(b)
    expect(ta.svc).not.toBe(tb.svc)
    expect(ta.venue.agentAddress).not.toBe(tb.venue.agentAddress)
    expect(t.get(a)).toBe(ta) // cached
    now = 6_000
    expect(t.get(a)).toBeNull() // expired → dropped
    expect(t.get(b)).toBe(tb)
    t.stop()
  })
})
