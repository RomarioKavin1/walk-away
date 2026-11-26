// HTTP smoke test of the multi-user server with a throwaway wallet (no funds, so HL refuses the approve:
// that refusal must come back verbatim). Usage: BASE=http://127.0.0.1:8790 npm run smoke:multi
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'

const BASE = process.env.BASE ?? 'http://127.0.0.1:8790'
const w = privateKeyToAccount(generatePrivateKey())
let token = ''
async function call(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const r = await fetch(BASE + path, {
    method,
    headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
    body: body ? JSON.stringify(body) : undefined,
  })
  const j = (await r.json().catch(() => ({}))) as Record<string, unknown>
  return { status: r.status, j }
}
const ok = (name: string, cond: boolean, extra: unknown = '') => console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}`, cond ? '' : JSON.stringify(extra))

const h = await call('GET', '/healthz')
ok('healthz', h.status === 200 && h.j.ok === true, h)
ok('me without session → 401', (await call('GET', '/me')).status === 401)

const ch = await call('POST', '/auth/challenge', { address: w.address, chainId: 1 })
const message = String(ch.j.message)
ok('challenge', ch.status === 200 && message.includes(w.address), ch)
const v = await call('POST', '/auth/verify', { message, signature: await w.signMessage({ message }) })
ok('verify', v.status === 200 && typeof v.j.token === 'string', v)
token = String(v.j.token)
const me = await call('GET', '/me')
ok('me', me.status === 200 && me.j.address === w.address.toLowerCase() && me.j.agent === null, me)

const prep = await call('POST', '/agent/prepare', { chainId: 421614 })
ok('agent/prepare: Testnet typed data', prep.status === 200 && (prep.j.typedData as { message: { hyperliquidChain: string } }).message.hyperliquidChain === 'Testnet', prep)
const td = prep.j.typedData as never
const appr = await call('POST', '/agent/approve', { signature: await w.signTypedData(td) })
ok("agent/approve on an unfunded wallet → HL's words", appr.status === 400 && String(appr.j.error).startsWith('Hyperliquid said:'), appr)
console.log('      ', appr.j.error)

const link = await call('POST', '/devices/link', { code: 'ABCDEF' })
ok('devices/link before authorizing → 409', link.status === 409, link)
const tg = await call('POST', '/telegram/start')
ok('telegram/start before authorizing → 409 or 503', tg.status === 409 || tg.status === 503, tg)

const saved = token
token = ''
const ls = await call('POST', '/api/link/start')
ok('lens link/start shows a code', ls.status === 200 && /^[A-Z2-9]{6}$/.test(String(ls.j.code)), ls)
const lp = await call('POST', '/api/link/poll', { pollSecret: ls.j.pollSecret })
ok('lens link/poll pending', lp.j.status === 'pending', lp)
ok('lens view without device → 401', (await call('GET', '/api/view')).status === 401)
token = 'not-a-real-token'
ok('lens view with a bogus token → 401', (await call('GET', '/api/view')).status === 401)

token = ''
const demo = { 'x-demo': 'smoke-' + crypto.randomUUID() }
const dv = await call('GET', '/demo/view', undefined, demo)
ok('demo view renders the lens on the fixture', dv.status === 200 && String((dv.j.view as { header: string }).header).includes('FIXTURE'), dv)
const dp = await call('POST', '/demo/prepare', { action: 'protect' }, demo)
await new Promise(r => setTimeout(r, 1300))
const dc = await call('POST', '/demo/commit', { intentId: dp.j.intentId }, demo)
ok('demo hold places stops on the fixture', dc.status === 200 && String((dc.j.lines as string[])[0]).startsWith('PLACED'), dc)

token = saved
const dis = await call('POST', '/account/disconnect')
ok('disconnect', dis.status === 200 && dis.j.ok === true, dis)
ok('session ended by disconnect', (await call('GET', '/me')).status === 401)
