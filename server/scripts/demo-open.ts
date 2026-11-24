// Demo helper (testnet only, NOT part of the product): open a small position with no stop, so Walk-Away
// has something to protect. Deliberately outside the gate: the product itself can never open or add exposure.
//
//   npm run demo:open                      # long ~$100 of BTC
//   npm run demo:open -- ETH 50 short      # coin, USD notional, long|short

import { ExchangeClient, HttpTransport, InfoClient } from '@nktkas/hyperliquid'
import { privateKeyToAccount } from 'viem/accounts'
import { loadConfig } from '../src/config.ts'
import { floorSize, formatPrice, formatSize, roundPrice } from '../src/rounding.ts'

const [coin = 'BTC', usdArg = '100', sideArg = 'long'] = process.argv.slice(2)
const usd = Number(usdArg)
const isBuy = sideArg !== 'short'
if (!(usd >= 11 && usd <= 1000)) throw new Error('notional must be between $11 and $1000')

const cfg = loadConfig() // refuses anything but the testnet URL
if (!cfg.agentKey) throw new Error('HL_AGENT_KEY missing in .env')
const transport = new HttpTransport({ isTestnet: true, apiUrl: cfg.venueUrl })
const info = new InfoClient({ transport })
const exchange = new ExchangeClient({ transport, wallet: privateKeyToAccount(cfg.agentKey) })

const [meta, ctxs] = await info.metaAndAssetCtxs()
const asset = meta.universe.findIndex(u => u.name === coin)
if (asset < 0) throw new Error(`unknown coin ${coin}`)
const { szDecimals } = meta.universe[asset]!
const mark = Number(ctxs[asset]!.markPx)
const sz = floorSize(usd / mark, szDecimals)
if (sz <= 0) throw new Error('size rounds to 0: raise the notional')
// Marketable IOC limit, 1% through the mark.
const px = roundPrice(mark * (isBuy ? 1.01 : 0.99), szDecimals)

console.log(`${isBuy ? 'LONG' : 'SHORT'} ${formatSize(sz, szDecimals)} ${coin} @ mark ${mark} (IOC limit ${formatPrice(px, szDecimals)})`)
const res = await exchange.order({
  orders: [{ a: asset, b: isBuy, p: formatPrice(px, szDecimals), s: formatSize(sz, szDecimals), r: false, t: { limit: { tif: 'Ioc' } } }],
  grouping: 'na',
})
console.log(JSON.stringify(res.response.data.statuses[0]))
