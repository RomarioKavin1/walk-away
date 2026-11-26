// Browser wallets via EIP-6963 discovery (MetaMask, Rabby, Coinbase, Brave…), falling back to window.ethereum.
// The wallet only ever signs two things here: the sign-in message and the ApproveAgent typed data.

export interface Eip1193 {
  request(args: { method: string; params?: unknown[] }): Promise<unknown>
}
export interface WalletInfo {
  name: string
  icon: string
  rdns: string
  provider: Eip1193
}

const found = new Map<string, WalletInfo>()
window.addEventListener('eip6963:announceProvider', e => {
  const d = (e as CustomEvent<{ info: { name: string; icon: string; rdns: string }; provider: Eip1193 }>).detail
  if (d?.info?.rdns && d.provider) found.set(d.info.rdns, { ...d.info, provider: d.provider })
})

export async function discover(): Promise<WalletInfo[]> {
  window.dispatchEvent(new Event('eip6963:requestProvider'))
  await new Promise(r => setTimeout(r, 300))
  const list = [...found.values()]
  const legacy = (window as unknown as { ethereum?: Eip1193 }).ethereum
  if (list.length === 0 && legacy) list.push({ name: 'Browser wallet', icon: '', rdns: 'injected', provider: legacy })
  return list
}

let active: WalletInfo | null = null
export const current = () => active

export async function connect(w: WalletInfo): Promise<string> {
  const accounts = (await w.provider.request({ method: 'eth_requestAccounts' })) as string[]
  if (!accounts?.[0]) throw new Error('The wallet did not share an account.')
  active = w
  try {
    localStorage.setItem('wa.wallet', w.rdns)
  } catch {
    /* ignore */
  }
  return accounts[0].toLowerCase()
}

/** Reconnect silently to the wallet used last time (no popup). */
export async function resume(): Promise<string | null> {
  let rdns: string | null = null
  try {
    rdns = localStorage.getItem('wa.wallet')
  } catch {
    /* ignore */
  }
  if (!rdns) return null
  const w = (await discover()).find(x => x.rdns === rdns)
  if (!w) return null
  const accounts = (await w.provider.request({ method: 'eth_accounts' }).catch(() => [])) as string[]
  if (!accounts?.[0]) return null
  active = w
  return accounts[0].toLowerCase()
}

function need(): Eip1193 {
  if (!active) throw new Error('Connect your wallet first.')
  return active.provider
}

export async function chainId(): Promise<number> {
  return parseInt(String(await need().request({ method: 'eth_chainId' })), 16)
}

const toHex = (s: string) => '0x' + [...new TextEncoder().encode(s)].map(b => b.toString(16).padStart(2, '0')).join('')

export async function signMessage(address: string, message: string): Promise<string> {
  return String(await need().request({ method: 'personal_sign', params: [toHex(message), address] }))
}

const DOMAIN_TYPE = [
  { name: 'name', type: 'string' },
  { name: 'version', type: 'string' },
  { name: 'chainId', type: 'uint256' },
  { name: 'verifyingContract', type: 'address' },
]

export async function signTyped(address: string, typedData: { types: Record<string, unknown>; [k: string]: unknown }): Promise<string> {
  const payload = JSON.stringify({ ...typedData, types: { EIP712Domain: DOMAIN_TYPE, ...typedData.types } })
  return String(await need().request({ method: 'eth_signTypedData_v4', params: [address, payload] }))
}

/** Wallet errors → one plain sentence. */
export function walletError(e: unknown): string {
  const err = e as { code?: number; message?: string }
  if (err?.code === 4001) return 'You cancelled the request in your wallet. Nothing was signed.'
  if (err?.code === -32002) return 'Your wallet already has a request open. Check the wallet window.'
  return err?.message ?? String(e)
}
