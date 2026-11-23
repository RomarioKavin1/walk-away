// Boot configuration. Rule 1: refuse to start against anything but a testnet/demo venue.

export const TESTNET_API = 'https://api.hyperliquid-testnet.xyz'
const ALLOWED_HOSTS = new Set(['api.hyperliquid-testnet.xyz'])

export function assertTestnetUrl(url: string): void {
  let host: string
  try {
    host = new URL(url).host
  } catch {
    throw new Error(`[boot] venue URL is not a URL: ${url}`)
  }
  if (!ALLOWED_HOSTS.has(host)) throw new Error(`[boot] refusing to start: ${host} is not a testnet/demo venue`)
  if (!url.startsWith('https://')) throw new Error('[boot] refusing to start: the venue URL must be https')
}

export interface Config {
  venueUrl: string
  /** Master account address: info queries must use this, not the agent address. */
  masterAddress: `0x${string}`
  /** Agent wallet private key. Never logged. Absent = read-only mode. */
  agentKey: `0x${string}` | null
  port: number
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const venueUrl = env.HL_API_URL ?? TESTNET_API
  assertTestnetUrl(venueUrl)
  const masterAddress = env.HL_MASTER_ADDRESS
  const agentKey = env.HL_AGENT_KEY
  if (!masterAddress || !/^0x[0-9a-fA-F]{40}$/.test(masterAddress)) throw new Error('[boot] HL_MASTER_ADDRESS missing or malformed')
  if (agentKey && !/^0x[0-9a-fA-F]{64}$/.test(agentKey)) throw new Error('[boot] HL_AGENT_KEY malformed')
  return {
    venueUrl,
    masterAddress: masterAddress as `0x${string}`,
    agentKey: agentKey ? (agentKey as `0x${string}`) : null,
    port: Number(env.PORT ?? 8787),
  }
}
