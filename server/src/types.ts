// Venue-neutral shapes the gate and risk code work on. The Hyperliquid adapter maps into these.

export interface Position {
  coin: string
  asset: number
  /** Signed size: positive = long, negative = short. */
  szi: number
  entryPx: number
  markPx: number
  liquidationPx: number | null
  szDecimals: number
  /** Margin locked by this position (USD). */
  marginUsed?: number
  leverage?: { type: 'cross' | 'isolated'; value: number }
}

export interface OpenOrder {
  oid: number
  coin: string
  /** 'B' = buy, 'A' = sell (Hyperliquid convention). */
  side: 'B' | 'A'
  sz: number
  reduceOnly: boolean
  isTrigger: boolean
  triggerPx?: number
  /** Position-level TP/SL: covers the whole position (its size field may read 0). */
  isPositionTpsl?: boolean
  /** From the venue's order type: stop-loss vs take-profit (undefined when unknown). */
  kind?: 'stop' | 'tp' | 'other'
}

export interface VenueState {
  /** Server clock (ms) when this snapshot was fetched from the venue. */
  /** When positions and marks were fetched (the lens's "live Ns"). Orders may be older; `fetchedAt` is the oldest. */
  positionsAt?: number
  fetchedAt: number
  /** Venue's own timestamp (ms) on the snapshot. */
  venueTime: number
  positions: Position[]
  openOrders: OpenOrder[]
  /** Account value (USD). Caps any worst case. */
  accountValue?: number
}

/** Exactly the Hyperliquid order wire shape. */
export interface WireOrder {
  a: number
  b: boolean
  p: string
  s: string
  r: boolean
  t:
    | { limit: { tif: 'Alo' | 'Ioc' | 'Gtc' } }
    | { trigger: { isMarket: boolean; triggerPx: string; tpsl: 'tp' | 'sl' } }
  c?: `0x${string}`
}

export type GateAction =
  | { type: 'order'; orders: WireOrder[]; grouping: 'na' | 'normalTpsl' | 'positionTpsl' }
  | { type: 'cancel'; cancels: { a: number; o: number }[] }
