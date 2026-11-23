// HTTP API for the lens client. One device ("lens") until Telegram pairing lands.
// WALKAWAY_FIXTURE=1 runs against an in-memory fake venue (dev only; the lens header says FIXTURE).

import Fastify from 'fastify'
import { Service, type VenuePort } from './service.ts'

let venue: VenuePort
let banner: string
if (process.env.WALKAWAY_FIXTURE === '1') {
  const { FixtureVenue } = await import('./venue/fixture.ts')
  venue = new FixtureVenue()
  banner = 'FIXTURE venue (in-memory, dev only)'
  if (process.env.HL_AGENT_KEY) console.warn('WARNING: WALKAWAY_FIXTURE=1 overrides HL_AGENT_KEY; nothing goes to Hyperliquid')
} else {
  const { loadConfig } = await import('./config.ts')
  const { Hyperliquid } = await import('./venue/hyperliquid.ts')
  const cfg = loadConfig()
  const hl = new Hyperliquid(cfg)
  await hl.loadMeta()
  venue = hl
  banner = `venue ${cfg.venueUrl} · ${hl.canSign ? 'SIGNING ENABLED' : 'read-only (no agent key)'}`
}
const svc = new Service(venue)

const app = Fastify({ logger: { level: 'info' } })
const deviceOf = (h: Record<string, unknown>) => String(h['x-device'] ?? 'lens')

app.get('/api/view', async () => svc.view())

app.post<{ Body: { action?: string } }>('/api/prepare', async (req, reply) => {
  if (req.body?.action !== 'protect') return reply.code(400).send({ error: 'unknown action' })
  return svc.prepare(deviceOf(req.headers), { kind: 'protect' })
})

app.post<{ Body: { intentId?: string } }>('/api/commit', async req => svc.commit(deviceOf(req.headers), String(req.body?.intentId ?? '')))

app.post<{ Body: { intentId?: string } }>('/api/abort', async req => {
  svc.abort(String(req.body?.intentId ?? ''))
  return { ok: true }
})

const port = Number(process.env.PORT ?? 8787)
await app.listen({ port, host: '127.0.0.1' })
console.log(`walk-away server on :${port} · ${banner}`)
