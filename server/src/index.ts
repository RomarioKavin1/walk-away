// HTTP API for the lens client. One device ("lens") until Telegram pairing lands.
// WALKAWAY_FIXTURE=1 runs against an in-memory fake venue (dev only; the lens header says FIXTURE).

import Fastify from 'fastify'
import { Service, type VenuePort } from './service.ts'
import { nullNotifier, startBot, TelegramLink, type Notifier } from './telegram.ts'

let venue: VenuePort
let banner: string
let fixture: import('./venue/fixture.ts').FixtureVenue | null = null
if (process.env.WALKAWAY_FIXTURE === '1') {
  const { FixtureVenue } = await import('./venue/fixture.ts')
  venue = fixture = new FixtureVenue()
  banner = 'FIXTURE venue (in-memory, dev only)'
  if (process.env.HL_AGENT_KEY) console.warn('WARNING: WALKAWAY_FIXTURE=1 overrides HL_AGENT_KEY; nothing goes to Hyperliquid')
} else {
  const { loadConfig } = await import('./config.ts')
  const { Hyperliquid } = await import('./venue/hyperliquid.ts')
  let cfg
  try {
    cfg = loadConfig()
  } catch (e) {
    console.error((e as Error).message) // one clear line, no stack (final review S2)
    process.exit(1)
  }
  const hl = new Hyperliquid(cfg)
  // A venue blip at boot must not crash the server; meta also loads lazily on the first fetch (S2).
  await hl.loadMeta().catch(e => console.warn('[boot] venue meta not loaded yet, will retry:', (e as Error).message))
  venue = hl
  banner = `venue ${cfg.venueUrl} · ${hl.canSign ? 'SIGNING ENABLED' : 'read-only (no agent key)'}`
}

const label = venue.label ?? 'testnet'
let notifier: Notifier = nullNotifier
let stub: TelegramLink | null = null
if (process.env.TELEGRAM_BOT_TOKEN) {
  try {
    const rawOwner = (process.env.TELEGRAM_OWNER_ID ?? '').trim()
    if (rawOwner && !/^\d+$/.test(rawOwner)) {
      console.error('[boot] TELEGRAM_OWNER_ID must be your numeric Telegram user id (ask @userinfobot)')
      process.exit(1)
    }
    const owner = rawOwner ? Number(rawOwner) : null
    // One state file per venue label: a fixture run can never leave a pairing behind for the testnet run (review S8).
    notifier = await startBot(process.env.TELEGRAM_BOT_TOKEN, process.env.TELEGRAM_STATE_FILE ?? `data/telegram-${label}.json`, label, owner)
  } catch (e) {
    console.warn('[telegram] disabled:', (e as Error).message)
  }
} else if (fixture) {
  // Dev only: a Telegram stand-in that logs messages; incoming messages arrive via POST /api/dev/tg.
  const log = (chatId: number, text: string) => console.log(`[telegram:stub → ${chatId}] ${text.replace(/\n/g, ' | ')}`)
  const show = (buttons?: { text: string; data: string }[]) => (buttons ? ` [${buttons.map(b => `${b.text}=${b.data}`).join(', ')}]` : '')
  let msgId = 0
  // Stub owner = chat 42 (the dev endpoints default to it), so the Place -> Confirm flow can be exercised.
  notifier = stub = new TelegramLink(async (chatId, text) => log(chatId, text), '@walkaway_dev_bot', null, label, 42, 1_000, {
    sendButtons: async (chatId, text, buttons) => (log(chatId, text + show(buttons)), ++msgId),
    edit: async (chatId, id, text, buttons) => log(chatId, `(edit #${id}) ${text}${show(buttons)}`),
  })
  console.log('[telegram] STUB (fixture mode)')
} else console.log('[telegram] off (no TELEGRAM_BOT_TOKEN)')

const { Store } = await import('./store.ts')
const svc = new Service(venue, Date.now, notifier, new Store(process.env.WALKAWAY_STATE_FILE ?? `data/state-${label}.json`))
svc.startBackground()

const app = Fastify({ logger: { level: 'info' } })

// CORS + shared-secret auth for the lens API (final review B4/S1). Needed when the packaged app calls the
// server cross-origin (tunnel), and so nobody else on the network can drive prepare/commit.
const token = process.env.WALKAWAY_TOKEN
app.addHook('onRequest', async (req, reply) => {
  reply.header('access-control-allow-origin', '*')
  if (req.method === 'OPTIONS') {
    return reply
      .header('access-control-allow-methods', 'GET, POST, OPTIONS')
      .header('access-control-allow-headers', 'content-type, authorization, x-device')
      .header('access-control-max-age', '86400')
      .code(204)
      .send()
  }
  if (token && req.url.startsWith('/api/') && req.headers.authorization !== `Bearer ${token}`) {
    return reply.code(401).send({ error: 'unauthorized' })
  }
})
if (!token) console.warn('[boot] WALKAWAY_TOKEN not set: the lens API is open to anyone who can reach this port (localhost dev only)')
const deviceOf = (h: Record<string, unknown>) => String(h['x-device'] ?? 'lens')

app.get('/api/view', async () => svc.view())

app.post<{ Body: { action?: string; coin?: string } }>('/api/prepare', async (req, reply) => {
  const { action, coin } = req.body ?? {}
  if (action === 'protect') return svc.prepare(deviceOf(req.headers), { kind: 'protect' })
  if (action === 'move_to_entry' && typeof coin === 'string' && /^[A-Za-z0-9]{1,20}$/.test(coin)) {
    return svc.prepare(deviceOf(req.headers), { kind: 'move_to_entry', coin })
  }
  return reply.code(400).send({ error: 'unknown action' })
})

// Tap on the CARD: leave it. Not an order; nothing goes to the venue.
app.post<{ Body: { coin?: string } }>('/api/dismiss', async req => {
  svc.dismiss(String(req.body?.coin ?? ''))
  return { ok: true }
})

app.post<{ Body: { intentId?: string } }>('/api/commit', async req => svc.commit(deviceOf(req.headers), String(req.body?.intentId ?? '')))

app.post<{ Body: { intentId?: string } }>('/api/abort', async req => {
  svc.abort(String(req.body?.intentId ?? ''))
  return { ok: true }
})

// Dev only: fire the stop on a coin in the fixture venue, to exercise the "stop filled" alert.
if (fixture) {
  const fx = fixture
  app.post<{ Body: { coin?: string } }>('/api/dev/fill', async req => ({ ok: fx.simulateStopFill(String(req.body?.coin ?? '')) }))
  app.post<{ Body: { coin?: string; pct?: number } }>('/api/dev/move', async req => ({ ok: fx.shiftMark(String(req.body?.coin ?? ''), Number(req.body?.pct ?? 0)) }))
  // Only the stub, never a real bot that happens to run in fixture mode (review S8).
  if (stub) {
    const tg = stub
    // Dev: chatId doubles as the Telegram user id (private chats: chat id == user id).
    app.post<{ Body: { chatId?: number; text?: string } }>('/api/dev/tg', async req => {
      const id = Number(req.body?.chatId ?? 42)
      return { reply: await tg.onMessage(id, String(req.body?.text ?? ''), { isPrivate: true, userId: id }) }
    })
    app.post<{ Body: { chatId?: number; data?: string } }>('/api/dev/tgbutton', async req => {
      const id = Number(req.body?.chatId ?? 42)
      return { toast: await tg.onCallback(id, String(req.body?.data ?? ''), id) }
    })
    // Dev: pretend the lens left long ago, so the "left uncovered" question is asked now.
    app.post('/api/dev/left', async () => {
      svc.simulateLeft()
      return { ok: true }
    })
  }
}

const port = Number(process.env.PORT || 8787)
if (!Number.isInteger(port)) {
  console.error('[boot] PORT must be a number')
  process.exit(1)
}
await app.listen({ port, host: '127.0.0.1' })
console.log(`walk-away server on :${port} · ${banner}`)
