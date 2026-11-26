// Spike S6: authorize a server-generated agent key with ONE wallet signature (the consumer onboarding path).
// Serves a tiny page on http://127.0.0.1:8795. The page asks the browser wallet to sign the EIP-712
// ApproveAgent typed data the server built; the server checks the signer, submits to Hyperliquid TESTNET,
// then confirms the agent via info.extraAgents. The spike key is discarded and expires on-chain after 1 day.
//
//   npm run spike:approve
import { createServer } from 'node:http'
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts'
import { recoverTypedDataAddress, type Hex } from 'viem'

const HL = 'https://api.hyperliquid-testnet.xyz'
const TYPES = {
  'HyperliquidTransaction:ApproveAgent': [
    { name: 'hyperliquidChain', type: 'string' },
    { name: 'agentAddress', type: 'address' },
    { name: 'agentName', type: 'string' },
    { name: 'nonce', type: 'uint64' },
  ],
} as const

let pending: { address: string; action: Record<string, unknown>; chainId: number } | null = null

function typedData(chainId: number, action: Record<string, unknown>) {
  return {
    domain: { name: 'HyperliquidSignTransaction', version: '1', chainId, verifyingContract: '0x0000000000000000000000000000000000000000' },
    types: TYPES,
    primaryType: 'HyperliquidTransaction:ApproveAgent',
    message: { hyperliquidChain: action.hyperliquidChain, agentAddress: action.agentAddress, agentName: action.agentName, nonce: action.nonce },
  }
}

const PAGE = `<!doctype html><meta charset=utf-8><title>Walk-Away · approve spike</title>
<style>body{background:#000;color:#4f4;font:16px ui-monospace,monospace;max-width:640px;margin:40px auto;padding:0 16px}button{font:inherit;padding:10px 16px;margin:8px 0;background:#4f4;color:#000;border:0;border-radius:8px;cursor:pointer}pre{white-space:pre-wrap;color:#cfc}</style>
<h2>Walk-Away · authorize spike (TESTNET)</h2>
<p>1. Connect the wallet that holds your testnet account.<br>2. Sign once. This authorizes a new Walk-Away trading key for 1 day. It can trade on testnet; it can never withdraw.</p>
<button id=go>Connect &amp; sign</button><pre id=out></pre>
<script>
const out = document.getElementById('out'); const log = m => out.textContent += m + '\\n'
document.getElementById('go').onclick = async () => {
  try {
    if (!window.ethereum) return log('No browser wallet found.')
    const [address] = await ethereum.request({ method: 'eth_requestAccounts' })
    const chainId = parseInt(await ethereum.request({ method: 'eth_chainId' }), 16)
    log('wallet ' + address + ' · chain ' + chainId)
    const t = await (await fetch('/typed?address=' + address + '&chainId=' + chainId)).json()
    log('agent to authorize: ' + t.message.agentAddress + ' · name "' + t.message.agentName + '" · chain ' + t.message.hyperliquidChain)
    const sig = await ethereum.request({ method: 'eth_signTypedData_v4', params: [address, JSON.stringify({ ...t, types: { EIP712Domain: [{name:'name',type:'string'},{name:'version',type:'string'},{name:'chainId',type:'uint256'},{name:'verifyingContract',type:'address'}], ...t.types } })] })
    log('signed. submitting to Hyperliquid testnet…')
    const r = await (await fetch('/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ signature: sig }) })).json()
    log(JSON.stringify(r, null, 1))
  } catch (e) { log('error: ' + (e.message || e)) }
}
</script>`

createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://x')
  const json = (code: number, body: unknown) => {
    res.writeHead(code, { 'content-type': 'application/json' })
    res.end(JSON.stringify(body))
  }
  try {
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html' })
      return res.end(PAGE)
    }
    if (url.pathname === '/typed') {
      const address = String(url.searchParams.get('address') ?? '').toLowerCase()
      const chainId = Number(url.searchParams.get('chainId'))
      if (!/^0x[0-9a-f]{40}$/.test(address) || !Number.isInteger(chainId) || chainId <= 0) return json(400, { error: 'bad params' })
      const agent = privateKeyToAccount(generatePrivateKey()) // discarded: spike only
      const nonce = Date.now()
      const action = {
        type: 'approveAgent',
        signatureChainId: `0x${chainId.toString(16)}`,
        hyperliquidChain: 'Testnet', // built here, never taken from the browser (review M6)
        agentAddress: agent.address.toLowerCase(),
        agentName: `wa-spike valid_until ${nonce + 24 * 3600 * 1000}`,
        nonce,
      }
      pending = { address, action, chainId }
      console.log('typed data for', address, 'agent', agent.address)
      return json(200, typedData(chainId, action))
    }
    if (url.pathname === '/submit' && req.method === 'POST') {
      let body = ''
      for await (const c of req) body += c
      const sig = String(JSON.parse(body).signature ?? '') as Hex
      if (!pending || !/^0x[0-9a-fA-F]{130}$/.test(sig)) return json(400, { error: 'no pending request or bad signature' })
      const p = pending
      pending = null
      const signer = (await recoverTypedDataAddress({ ...typedData(p.chainId, p.action), signature: sig } as never)).toLowerCase()
      if (signer !== p.address) return json(400, { error: `signature is from ${signer}, not ${p.address}` })
      const signature = { r: sig.slice(0, 66), s: `0x${sig.slice(66, 130)}`, v: parseInt(sig.slice(130, 132), 16) }
      const ex = await fetch(`${HL}/exchange`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: p.action, nonce: p.action.nonce, signature }) })
      const exBody = await ex.json()
      console.log('exchange →', JSON.stringify(exBody))
      const agents = await (await fetch(`${HL}/info`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'extraAgents', user: p.address }) })).json()
      const found = (agents as { address: string; name: string; validUntil: number }[]).find(a => a.address.toLowerCase() === p.action.agentAddress)
      const result = { signerOk: true, exchange: exBody, agentListed: !!found, agent: found ?? null, S6: exBody.status === 'ok' && found ? 'PASS' : 'FAIL' }
      console.log('S6', result.S6, JSON.stringify(found))
      return json(200, result)
    }
    json(404, { error: 'not found' })
  } catch (e) {
    console.error(e)
    json(500, { error: (e as Error).message })
  }
}).listen(8795, '127.0.0.1', () => console.log('spike page on http://127.0.0.1:8795'))
