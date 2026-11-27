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
    expect(auth.pollDevice(pollSecret)).toEqual({ status: 'linked', token: 'TOKEN' }) // idempotent: a lost response can be re-polled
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

describe('review fixes', () => {
  it('wrong-code count follows the account, not the session; a correct code survives a tripped global cap', () => {
    const auth = new Auth(SITE)
    const { code } = auth.startDevice()
    for (let i = 0; i < 5; i++) expect(() => auth.confirmDevice(`s${i}`, '0xabc', 'ZZZZZZ', () => ({ id: 'x', token: 'x' }))).toThrow(/no glasses/)
    expect(() => auth.confirmDevice('fresh-session', '0xabc', code, () => ({ id: 'x', token: 'x' }))).toThrow(/too many/)
    const auth2 = new Auth(SITE)
    const good = auth2.startDevice().code
    for (let i = 0; i < 100; i++) expect(() => auth2.confirmDevice('s', `0x${i}`, 'ZZZZZZ', () => ({ id: 'x', token: 'x' }))).toThrow()
    expect(() => auth2.confirmDevice('s', '0xclean', 'ZZZZZZ', () => ({ id: 'x', token: 'x' }))).toThrow(/right now/)
    expect(auth2.confirmDevice('s', '0xclean', good, () => ({ id: 'ok', token: 't' }))).toEqual({ id: 'ok' })
  })
  it('a confirmed code the lens never collects removes the device again (M2)', () => {
    let now = 0
    const auth = new Auth(SITE, null, () => now)
    const orphans: string[] = []
    auth.onOrphan = (_a, id) => void orphans.push(id)
    const { code } = auth.startDevice()
    auth.confirmDevice('s', '0xabc', code, () => ({ id: 'dev1', token: 't' }))
    now = 11 * 60 * 1000
    auth.startDevice() // sweeps
    expect(orphans).toEqual(['dev1'])
  })
  it('at most 3 glasses per account', () => {
    const s = new UserStore(tmp(), MASTER)
    const a = wallet().address
    for (let i = 0; i < 3; i++) s.addDevice(a, `g${i}`)
    expect(() => s.addDevice(a, 'g4')).toThrow(/at most 3/)
  })
  it('polling stretches with open lenses so the budget holds (H2)', async () => {
    const { tickFor } = await import('../src/tenants.ts')
    expect(tickFor(1)).toBe(2_000)
    for (const n of [1, 3, 6, 10]) expect((n * 360) / (tickFor(n) / 1000)).toBeLessThanOrEqual(600)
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
    }, extra, max, Date.now, 1)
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
  it('invite-only: an address off the allowlist cannot prepare (review M1)', async () => {
    const { flow } = setup()
    const invited = wallet().address
    flow.allowlist = new Set([invited.toLowerCase()])
    expect(() => flow.prepare(wallet().address.toLowerCase(), 1)).toThrow(/invite-only/)
    expect(flow.prepare(invited.toLowerCase(), 1).typedData.message.hyperliquidChain).toBe('Testnet')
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
  it('re-checks capacity at approve time and normalizes v (H4, M3)', async () => {
    const { flow, post } = setup(1)
    const w1 = wallet()
    const w2 = wallet()
    const a1 = w1.address.toLowerCase()
    const a2 = w2.address.toLowerCase()
    const p1 = flow.prepare(a1, 1)
    const p2 = flow.prepare(a2, 1) // both prepared while 0/1 used
    await flow.approve(a1, await w1.signTypedData(p1.typedData as never))
    await expect(flow.approve(a2, await w2.signTypedData(p2.typedData as never))).rejects.toThrow(/full/)
    expect(post).toHaveBeenCalledTimes(1)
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
  it("a chat linked to one account can't be taken by another's link; /unpair first (review M7)", async () => {
    const { r, linkFor, sent } = mk()
    await r.onMessage(500, `/start ${r.startLink('0xa').split('start=')[1]}`, true, 77)
    await r.onMessage(500, `/start ${r.startLink('0xb').split('start=')[1]}`, true, 77)
    expect(linkFor('0xa').pairedChat).toBe(500)
    expect(linkFor('0xb').pairedChat).toBeNull()
    expect(sent.at(-1)![1]).toMatch(/already linked/)
    await r.onMessage(500, '/unpair', true, 77)
    await r.onMessage(500, `/start ${r.startLink('0xb').split('start=')[1]}`, true, 77)
    expect(linkFor('0xb').pairedChat).toBe(500)
    await r.onMessage(-100, `/start ${r.startLink('0xc').split('start=')[1]}`, false, 77)
    expect(linkFor('0xc').pairedChat).toBeNull()
  })
  it('re-linking an account to a new chat warns the old chat (review L1)', async () => {
    const { r, linkFor, sent } = mk()
    await r.onMessage(500, `/start ${r.startLink('0xa').split('start=')[1]}`, true, 77)
    await r.onMessage(600, `/start ${r.startLink('0xa').split('start=')[1]}`, true, 88)
    await new Promise(res => setTimeout(res, 0))
    expect(linkFor('0xa').pairedChat).toBe(600)
    expect(sent.some(([c, t]) => c === 500 && /different Telegram chat/.test(t))).toBe(true)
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
