// HTTP API for the lens client. One device ("lens") until Telegram pairing lands.

import Fastify from 'fastify'
import { loadConfig } from './config.ts'
import { Service } from './service.ts'
import { Hyperliquid } from './venue/hyperliquid.ts'

const cfg = loadConfig()
const hl = new Hyperliquid(cfg)
await hl.loadMeta()
const svc = new Service(hl)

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

await app.listen({ port: cfg.port, host: '127.0.0.1' })
console.log(`walk-away server on :${cfg.port} · venue ${cfg.venueUrl} · ${hl.canSign ? 'SIGNING ENABLED' : 'read-only (no agent key)'}`)
