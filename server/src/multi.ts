// Walk-Away multi-user server (the consumer product). Production entry: bundled to dist/walkaway.mjs, run under
// systemd on 127.0.0.1 behind a Cloudflare tunnel. Single-user/dev mode stays in index.ts.
//
// Route families:
//   /auth/*, /me, /agent/*, /devices/*, /telegram/*, /account/*  website (session bearer, CORS = website origins)
//   /api/link/*                                                 lens linking (no auth, rate-limited)
//   /api/view|prepare|commit|abort|dismiss                      lens (device bearer, CORS *)
//   /demo/*                                                     logged-out demo on the fixture venue
//   /healthz

import { readFile } from 'node:fs/promises'
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify'
import { AgentFlow, hlAgentIo } from './agent.ts'
import { Auth, AuthError, RateLimiter } from './auth.ts'
import { TESTNET_API } from './config.ts'
import { Service } from './service.ts'
import { Store } from './store.ts'
import { Tenants } from './tenants.ts'
import { startGrammy, TelegramRouter, type BotIO } from './tgrouter.ts'
import { parseMasterKey, UserStore } from './users.ts'
import { HlShared, TokenBucket } from './venue/hlshared.ts'
import { linkView, setupView } from './view.ts'
import { FixtureVenue } from './venue/fixture.ts'

const env = process.env
const fail = (msg: string): never => {
  console.error(msg)
  process.exit(1)
}

process.on('unhandledRejection', e => console.warn('[unhandled]', (e as Error)?.message ?? e))

// The master key comes from systemd LoadCredential (not the environment, which /proc exposes: review M9),
// or WALKAWAY_MASTER_KEY in dev.
let master: Buffer
try {
  const fromCred = env.CREDENTIALS_DIRECTORY ? await readFile(`${env.CREDENTIALS_DIRECTORY}/master`, 'utf8').catch(() => '') : ''
  master = parseMasterKey(fromCred.trim() || env.WALKAWAY_MASTER_KEY)
} catch (e) {
  fail((e as Error).message)
}
const DATA = env.WALKAWAY_DATA_DIR ?? 'data-multi'
const SITE = (env.WALKAWAY_SITE ?? 'http://localhost:5174').replace(/\/$/, '') // website origin, e.g. https://walkaway.vercel.app
const SITE_HOST = new URL(SITE).host
const ORIGINS = new Set([SITE, ...(env.WALKAWAY_EXTRA_ORIGINS ?? '').split(',').map(s => s.trim()).filter(Boolean)])
const MAX_USERS = Number(env.MAX_USERS ?? 10)
const PORT = Number(env.PORT ?? 8790)
const HOST = env.HOST ?? '127.0.0.1'
if (!Number.isInteger(PORT) || !Number.isInteger(MAX_USERS)) fail('[boot] PORT and MAX_USERS must be integers')

const shared = new HlShared(env.HL_API_URL ?? TESTNET_API)
await shared.loadMeta().catch(e => console.warn('[boot] meta not loaded yet, will retry:', (e as Error).message))
const users = new UserStore(DATA, master!)
const auth = new Auth({ domain: SITE_HOST, uri: SITE }, `${DATA}/sessions.json`)
auth.onOrphan = (address, id) => void users.removeDevice(address, id)
const io = hlAgentIo(shared)
const agents = new AgentFlow(users, io.post, io.extraAgents, MAX_USERS)
const ALLOW = (env.WALKAWAY_ALLOWLIST ?? '').split(/[\s,]+/).filter(Boolean).map(x => x.toLowerCase())
if (ALLOW.some(x => !/^0x[0-9a-f]{40}$/.test(x))) fail('[boot] WALKAWAY_ALLOWLIST must be comma-separated 0x addresses')
if (ALLOW.length) agents.allowlist = new Set(ALLOW)

// Telegram is optional; the router is created after tenants exist (it needs their links).
let router: TelegramRouter | null = null
let bot: BotIO | null = null
// systemd LoadCredential puts the token at $CREDENTIALS_DIRECTORY/telegram (never in the environment or argv).
const credDir = env.CREDENTIALS_DIRECTORY
const tgToken = env.TELEGRAM_BOT_TOKEN || (credDir ? await readFile(`${credDir}/telegram`, 'utf8').then(s => s.trim(), () => '') : '')
if (tgToken) {
  try {
    // A Telegram blip at boot must not leave the bot off until the next restart (ops review #5).
    for (let attempt = 1; ; attempt++) {
      try {
        bot = await startGrammy(tgToken, () => router!)
        break
      } catch (e) {
        if (attempt >= 4) throw e
        console.warn(`[telegram] start attempt ${attempt} failed: ${(e as Error).message}; retrying`)
        await new Promise(r => setTimeout(r, 1_000 * 2 ** (attempt - 1)))
      }
    }
  } catch (e) {
    const err = e as Error & { error?: unknown }
    const cause = err.error instanceof Error ? (err.error as Error & { cause?: unknown }).cause ?? err.error : err.error
    console.warn('[telegram] disabled:', err.message, cause instanceof Error ? `(${cause.message})` : cause ?? '')
  }
} else console.log('[telegram] off (no TELEGRAM_BOT_TOKEN)')
const tenants = new Tenants(users, shared, bot)
if (bot) router = new TelegramRouter(bot, () => tenants.links(), a => tenants.linkFor(a), SITE_HOST)
tenants.start()

// ------------------------------------------------------------------ demo (fixture, per visitor, in memory)
const demos = new Map<string, { svc: Service; venue: FixtureVenue; expires: number; ip: string }>()
const DEMO_TTL_MS = 15 * 60 * 1000
const DEMO_MAX = 200
const DEMO_PER_IP = 30 // a venue's shared WiFi is one IP: room for a table of judges (ops review)
let demoIp = ''
function demoFor(id: string): Service {
  return demoEntry(id).svc
}
function demoEntry(id: string) {
  const now = Date.now()
  for (const [k, d] of demos) if (d.expires < now) (d.svc.dispose(), demos.delete(k))
  let d = demos.get(id)
  if (!d) {
    // Per visitor: at most 3 demos per IP, oldest replaced; globally the least recently used goes (review H3).
    const mine = [...demos].filter(([, x]) => x.ip === demoIp)
    if (mine.length >= DEMO_PER_IP) evictDemo(mine[0]![0])
    if (demos.size >= DEMO_MAX) evictDemo(demos.keys().next().value!)
    const venue = new FixtureVenue(150, 'demo')
    d = { svc: new Service(venue, Date.now, undefined, new Store(null)), venue, expires: now + DEMO_TTL_MS, ip: demoIp }
  }
  demos.delete(id)
  demos.set(id, d) // re-insert: Map order = least recently used first
  d.expires = now + DEMO_TTL_MS
  return d
}
function evictDemo(id: string) {
  demos.get(id)?.svc.dispose()
  demos.delete(id)
}

// ------------------------------------------------------------------ http
const app = Fastify({ logger: { level: 'warn' }, bodyLimit: 8 * 1024 })
const limiter = new RateLimiter()

/** Behind cloudflared every request is from loopback; only then is CF-Connecting-IP trusted (review B3). */
function clientIp(req: FastifyRequest): string {
  const remote = req.socket.remoteAddress ?? ''
  const loop = remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1'
  const cf = req.headers['cf-connecting-ip']
  const ip = loop && typeof cf === 'string' && cf ? cf : remote
  // IPv6 users get a whole /64: key limits on it, not on one address (review M6).
  return ip.includes(':') ? ip.split(':').slice(0, 4).join(':') + '::/64' : ip
}
const bearer = (req: FastifyRequest) => {
  const h = req.headers.authorization
  return typeof h === 'string' && h.startsWith('Bearer ') ? h.slice(7) : undefined
}
function limit(key: string, n: number, windowMs = 60_000) {
  if (!limiter.hit(key, n, windowMs)) throw new AuthError(429, 'too many requests · slow down')
}

app.addHook('onRequest', async (req, reply) => {
  const url = req.url
  const lens = url.startsWith('/api/') || url.startsWith('/demo/') || url === '/healthz'
  const origin = req.headers.origin
  if (lens) reply.header('access-control-allow-origin', '*')
  else if (typeof origin === 'string' && ORIGINS.has(origin)) reply.header('access-control-allow-origin', origin).header('vary', 'origin')
  if (req.method === 'OPTIONS') {
    return reply
      .header('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS')
      .header('access-control-allow-headers', 'content-type, authorization, x-demo')
      .header('access-control-max-age', '86400')
      .code(204)
      .send()
  }
  reply.header('cache-control', 'no-store')
})

app.setErrorHandler((err, _req, reply) => {
  const e = err as Error & { statusCode?: number }
  if (e instanceof AuthError) return reply.code(e.code).send({ error: e.message })
  const status = e.statusCode
  if (status && status < 500) return reply.code(status).send({ error: e.message })
  console.warn('[http]', e.message)
  return reply.code(500).send({ error: 'something went wrong · try again' })
})

const str = (v: unknown, max = 600) => (typeof v === 'string' && v.length <= max ? v : '')

app.get('/healthz', async req => {
  // Details only on the box itself (no Cloudflare header); the public sees ok (review LOW).
  if (req.headers['cf-connecting-ip']) return { ok: true }
  return healthDetails()
})
const healthDetails = () => ({
  ok: true,
  users: users.activeCount(),
  maxUsers: MAX_USERS,
  tenants: tenants.size,
  wsUsers: shared.wsUsers,
  budget: Math.round(shared.bucket.available),
  telegram: bot ? `@${bot.username}` : null,
  openLenses: tenants.openLenses(),
  demos: demos.size,
})

// ---- website: sign-in
app.post<{ Body: { address?: string; chainId?: number } }>('/auth/challenge', async req => {
  limit(`auth:${clientIp(req)}`, 60)
  return auth.challenge(str(req.body?.address, 42), Number(req.body?.chainId))
})
app.post<{ Body: { message?: string; signature?: string } }>('/auth/verify', async req => {
  limit(`auth:${clientIp(req)}`, 60)
  return auth.verify(str(req.body?.message, 2000), str(req.body?.signature, 200))
})
app.post('/auth/signout', async req => {
  limit(`auth:${clientIp(req)}`, 60)
  const t = bearer(req)
  if (t) auth.signOut(t)
  return { ok: true }
})

/** Resolves the signed-in address from the session token; nothing else identifies the user. */
function web(req: FastifyRequest): { address: string; token: string } {
  const token = bearer(req)
  const address = auth.session(token)
  limit(`web:${address}`, 90)
  return { address, token: token! }
}

// Website reads have their OWN small budget, so page loads can never starve the lenses' reads (review H1).
const webBucket = new TokenBucket(120, 2_000)
type Account = { exists: boolean; accountValue: number; positions: number }
const accountCache = new Map<string, { at: number; v: Promise<Account | null> }>()
function accountOf(address: string): Promise<Account | null> {
  const c = accountCache.get(address)
  if (c && Date.now() - c.at < 15_000) return c.v // single-flight + 15 s cache
  if (accountCache.size > 2_000) accountCache.clear()
  const v = (async () => {
    await webBucket.take(2)
    const ch = await shared.info.clearinghouseState({ user: address as `0x${string}` })
    return { exists: true, accountValue: Number(ch.marginSummary.accountValue), positions: ch.assetPositions.filter(p => Number(p.position.szi) !== 0).length }
  })().catch(() => {
    accountCache.delete(address) // a failed read is "unknown", not "empty": retry on the next request (correctness review #6)
    return null
  })
  accountCache.set(address, { at: Date.now(), v })
  return v
}

app.get('/me', async req => {
  const { address } = web(req)
  const u = users.get(address)
  const t = tenants.get(address)
  const tg = t?.tg
  return {
    address,
    account: await accountOf(address),
    agent: u?.agent?.status === 'active' ? { address: u.agent.address, validUntil: u.agent.validUntil } : null,
    devices: (u?.devices ?? []).map(d => ({ id: d.id, name: d.name, createdAt: d.createdAt, lastSeen: d.lastSeen })),
    telegram: { available: !!bot, bot: bot ? `@${bot.username}` : null, linked: !!tg?.pairedChat },
    capacity: { active: users.activeCount(), max: MAX_USERS },
  }
})

// ---- website: authorize (one signature)
app.post<{ Body: { chainId?: number } }>('/agent/prepare', async req => {
  const { address } = web(req)
  return agents.prepare(address, Number(req.body?.chainId))
})
app.post<{ Body: { signature?: string } }>('/agent/approve', async req => {
  const { address } = web(req)
  const r = await agents.approve(address, str(req.body?.signature, 200))
  tenants.get(address) // build it now so the lens works immediately
  return r
})

// ---- website: glasses
app.post<{ Body: { code?: string; name?: string } }>('/devices/link', async req => {
  const { address, token } = web(req)
  if (!tenants.get(address)) throw new AuthError(409, 'authorize Walk-Away first')
  const name = str(req.body?.name, 40) || 'Even G2'
  const r = auth.confirmDevice(token, address, str(req.body?.code, 20), () => users.addDevice(address, name))
  // Every new device is announced where the owner will see it (review M1).
  tenants.get(address)?.tg?.notifyText(`🕶 New glasses linked to Walk-Away: "${name}". If this wasn't you, remove it on ${SITE_HOST} now.`)
  return r
})
app.delete<{ Params: { id: string } }>('/devices/:id', async req => {
  const { address } = web(req)
  return { ok: users.removeDevice(address, str(req.params.id, 20)) }
})

// ---- website: Telegram
app.post('/telegram/start', async req => {
  const { address } = web(req)
  if (!router) throw new AuthError(503, 'Telegram is not available on this server')
  if (!tenants.get(address)) throw new AuthError(409, 'authorize Walk-Away first')
  return { url: router.startLink(address) }
})
app.post('/telegram/unlink', async req => {
  const { address } = web(req)
  tenants.get(address)?.tg?.unpair('Unlinked from Walk-Away on the website.')
  return { ok: true }
})

// ---- website: disconnect = forget the key, devices, Telegram and state (review: folded "delete my data")
app.post('/account/disconnect', async req => {
  const { address } = web(req)
  const u = users.get(address)
  tenants.get(address)?.tg?.unpair('This Walk-Away account was disconnected. Nothing more will be sent.')
  tenants.drop(address)
  users.delete(address)
  auth.endSessionsOf(address)
  return {
    ok: true,
    agentName: u?.agent ? 'walkaway' : null,
    validUntil: u?.agent?.validUntil ?? null,
  }
})

// ---- lens: linking
app.post('/api/link/start', async req => {
  limit(`link:${clientIp(req)}`, 30)
  const r = auth.startDevice()
  return { ...r, view: linkView(r.code, `${SITE_HOST}/link`) }
})
app.post<{ Body: { pollSecret?: string } }>('/api/link/poll', async req => {
  limit(`poll:${clientIp(req)}`, 60)
  return auth.pollDevice(str(req.body?.pollSecret, 100))
})

// ---- lens: the product (device bearer)
function lens(req: FastifyRequest, reply: FastifyReply) {
  const token = bearer(req)
  const hit = token ? users.deviceFor(token) : null
  if (!hit) {
    void reply.code(401).send({ error: 'unlinked' })
    return null
  }
  limit(`lens:${hit.device.id}`, 150)
  return { address: hit.user.address, device: 'lens', t: tenants.get(hit.user.address) }
}
const notReady = () => ({
  serverNow: Date.now(),
  venueTime: null,
  fetchedAt: Date.now(),
  readOnly: true,
  view: setupView(`${SITE_HOST}`, 'Walk-Away is not authorized'),
})

app.get('/api/view', async (req, reply) => {
  const l = lens(req, reply)
  if (!l) return reply
  return l.t ? l.t.svc.view() : notReady()
})
app.post<{ Body: { action?: string; coin?: string } }>('/api/prepare', async (req, reply) => {
  const l = lens(req, reply)
  if (!l) return reply
  if (!l.t) throw new AuthError(409, 'not authorized')
  const { action, coin } = req.body ?? {}
  if (action === 'protect') return l.t.svc.prepare(l.device, { kind: 'protect' })
  if (action === 'move_to_entry' && typeof coin === 'string' && /^[A-Za-z0-9]{1,20}$/.test(coin)) return l.t.svc.prepare(l.device, { kind: 'move_to_entry', coin })
  throw new AuthError(400, 'unknown action')
})
app.post<{ Body: { intentId?: string } }>('/api/commit', async (req, reply) => {
  const l = lens(req, reply)
  if (!l) return reply
  if (!l.t) return { ok: false, lines: ['NOT AUTHORIZED · nothing sent'] }
  return l.t.svc.commit(l.device, str(req.body?.intentId, 100))
})
app.post<{ Body: { intentId?: string } }>('/api/abort', async (req, reply) => {
  const l = lens(req, reply)
  if (!l) return reply
  l.t?.svc.abort(str(req.body?.intentId, 100))
  return { ok: true }
})
app.post<{ Body: { coin?: string } }>('/api/dismiss', async (req, reply) => {
  const l = lens(req, reply)
  if (!l) return reply
  l.t?.svc.dismiss(str(req.body?.coin, 20))
  return { ok: true }
})

// ---- demo: the same lens screens on the in-memory fixture, no wallet needed
const demoId = (req: FastifyRequest) => {
  const id = req.headers['x-demo']
  if (typeof id !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(id)) throw new AuthError(400, 'missing demo id')
  demoIp = clientIp(req)
  limit(`demo:${demoIp}`, 1_500)
  return id
}
app.get('/demo/view', async req => demoFor(demoId(req)).view())
app.post<{ Body: { action?: string; coin?: string } }>('/demo/prepare', async req => {
  const svc = demoFor(demoId(req))
  const { action, coin } = req.body ?? {}
  if (action === 'protect') return svc.prepare('demo', { kind: 'protect' })
  if (action === 'move_to_entry' && typeof coin === 'string' && /^[A-Za-z0-9]{1,20}$/.test(coin)) return svc.prepare('demo', { kind: 'move_to_entry', coin })
  throw new AuthError(400, 'unknown action')
})
app.post<{ Body: { intentId?: string } }>('/demo/commit', async req => demoFor(demoId(req)).commit('demo', str(req.body?.intentId, 100)))
app.post<{ Body: { intentId?: string } }>('/demo/abort', async req => {
  demoFor(demoId(req)).abort(str(req.body?.intentId, 100))
  return { ok: true }
})
// Demo only: nudge a fixture price (±5% max) so visitors can see the "lock in profit" card.
app.post<{ Body: { coin?: string; pct?: number } }>('/demo/move', async req => {
  const d = demoEntry(demoId(req))
  const pct = Math.max(-0.05, Math.min(0.05, Number(req.body?.pct) || 0))
  return { ok: d.venue.shiftMark(str(req.body?.coin, 10), pct) }
})
app.post<{ Body: { coin?: string } }>('/demo/dismiss', async req => {
  demoFor(demoId(req)).dismiss(str(req.body?.coin, 20))
  return { ok: true }
})

await app.listen({ port: PORT, host: HOST })
console.log(`walk-away multi-user on ${HOST}:${PORT} · site ${SITE} · max ${MAX_USERS} users${ALLOW.length ? ` · invite-only (${ALLOW.length})` : ''} · ${users.activeCount()} active · telegram ${bot ? '@' + bot.username : 'off'}`)

const shutdown = () => {
  tenants.stop()
  void app.close().then(() => process.exit(0))
}
process.on('SIGTERM', shutdown)
process.on('SIGINT', shutdown)
