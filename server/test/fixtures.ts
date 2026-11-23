import type { Position, VenueState } from '../src/types.ts'

export const NOW = 1_800_000_000_000

export const eth: Position = { coin: 'ETH', asset: 4, szi: 2.4, entryPx: 1690, markPx: 1676.8, liquidationPx: 1572.8, szDecimals: 4, marginUsed: 402, leverage: { type: 'cross', value: 10 } }
export const sol: Position = { coin: 'SOL', asset: 0, szi: -30, entryPx: 70, markPx: 69.6, liquidationPx: 80, szDecimals: 2, marginUsed: 417, leverage: { type: 'cross', value: 5 } }
export const btc: Position = { coin: 'BTC', asset: 3, szi: 0.05, entryPx: 60000, markPx: 61376, liquidationPx: null, szDecimals: 5, marginUsed: 1023, leverage: { type: 'cross', value: 3 } }

export const state = (over: Partial<VenueState> = {}): VenueState => ({
  fetchedAt: NOW - 200,
  venueTime: NOW - 300,
  positions: [eth, sol, btc],
  openOrders: [{ oid: 7, coin: 'BTC', side: 'A', sz: 0.05, reduceOnly: true, isTrigger: true, triggerPx: 60000 }],
  accountValue: 10_000,
  ...over,
})
