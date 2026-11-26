// DEV ONLY, offline: seed a LOCAL multi-user data dir with the single-user account from server/.env
// (HL_MASTER_ADDRESS + an already-approved HL_AGENT_KEY) and one linked device, then print the device token.
// Lets the lens be tested end-to-end locally without a browser wallet. Never run against production data.
//
//   WALKAWAY_MASTER_KEY=<hex> WALKAWAY_DATA_DIR=<dir> node --env-file=.env --import tsx scripts/dev-seed-user.ts
import { privateKeyToAccount } from 'viem/accounts'
import { parseMasterKey, UserStore } from '../src/users.ts'

const dir = process.env.WALKAWAY_DATA_DIR
if (!dir || dir.startsWith('/var/lib')) throw new Error('set WALKAWAY_DATA_DIR to a LOCAL dev directory')
const master = process.env.HL_MASTER_ADDRESS!
const key = process.env.HL_AGENT_KEY as `0x${string}`
if (!master || !key) throw new Error('needs HL_MASTER_ADDRESS and HL_AGENT_KEY in .env')
const agent = privateKeyToAccount(key).address
const r = await fetch('https://api.hyperliquid-testnet.xyz/info', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'extraAgents', user: master }) })
const listed = ((await r.json()) as { address: string; name: string; validUntil: number }[]).find(a => a.address.toLowerCase() === agent.toLowerCase())
if (!listed) throw new Error('that agent key is not approved for this account on testnet')
const users = new UserStore(dir, parseMasterKey(process.env.WALKAWAY_MASTER_KEY))
users.setPendingAgent(master, key, agent, listed.name, listed.validUntil)
users.activateAgent(master)
const { token } = users.addDevice(master, 'Simulator')
console.log(`seeded ${master} (agent "${listed.name}", valid until ${new Date(listed.validUntil).toISOString()})`)
console.log(`DEVICE_TOKEN=${token}`)
