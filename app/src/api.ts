// Thin client for the Walk-Away server. The lens holds no keys and talks to nothing else.

export interface Row {
  text: string
  level: number
}

export interface View {
  screen: string
  header: string
  rows: Row[]
  hold?: { action: { kind: string }; barRow: number; summary: string }
}

export interface ViewResponse {
  serverNow: number
  venueTime: number | null
  fetchedAt: number | null
  readOnly: boolean
  view: View | null
  error?: string
}

export interface Receipt {
  ok: boolean
  lines: string[]
}

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''
const TIMEOUT_MS = 4_000

async function call<T>(path: string, body?: unknown): Promise<T> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(BASE + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctl.signal,
    })
    if (!res.ok) throw new Error(`${path} ${res.status}`)
    return (await res.json()) as T
  } finally {
    clearTimeout(t)
  }
}

export const api = {
  view: () => call<ViewResponse>('/api/view'),
  prepare: (action: string) => call<{ intentId: string }>('/api/prepare', { action }),
  // Commit gets a longer budget: it refetches state and places one order per position.
  commit: (intentId: string) => call<Receipt>('/api/commit', { intentId }),
  abort: (intentId: string) => call<{ ok: boolean }>('/api/abort', { intentId }),
}
