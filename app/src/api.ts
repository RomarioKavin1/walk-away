// Thin client for the Walk-Away server. The lens holds no keys and talks to nothing else.

export interface Row {
  text: string
  level: number
}

export interface View {
  screen: string
  header: string
  rows: Row[]
  hold?: { action: { kind: string; coin?: string }; barRow: number; summary: string }
  tap?: { kind: 'dismiss'; coin: string }
}

export interface ViewResponse {
  serverNow: number
  venueTime: number | null
  fetchedAt: number | null
  readOnly: boolean
  view: View | null
  /** Telegram pairing screen, shown before `view` until paired. */
  pair?: View
  error?: string
}

export interface Receipt {
  ok: boolean
  lines: string[]
}

const BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? ''
/** Shared secret for your own Walk-Away server (not a venue key). Set in app/.env.production for a packaged build. */
const TOKEN = import.meta.env.VITE_API_TOKEN as string | undefined
const TIMEOUT_MS = 4_000
/** Commit refetches state and places one order per position in sequence: give it room (review B2). */
const COMMIT_TIMEOUT_MS = 20_000

/** Multi-user: this glasses' device token, issued once by the linking flow. localStorage survives in the Even WebView. */
const DEVICE_KEY = 'walkaway.device'
export const device = {
  get(): string | null {
    try {
      return localStorage.getItem(DEVICE_KEY)
    } catch {
      return null
    }
  },
  set(t: string) {
    try {
      localStorage.setItem(DEVICE_KEY, t)
    } catch {
      /* ignore */
    }
  },
  clear() {
    try {
      localStorage.removeItem(DEVICE_KEY)
    } catch {
      /* ignore */
    }
  },
}

/** The server doesn't know these glasses (never linked, or removed on the website). */
export class Unlinked extends Error {}

async function call<T>(path: string, body?: unknown, timeoutMs = TIMEOUT_MS): Promise<T> {
  const ctl = new AbortController()
  const t = setTimeout(() => ctl.abort(), timeoutMs)
  try {
    const res = await fetch(BASE + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(device.get() || TOKEN ? { authorization: `Bearer ${device.get() || TOKEN}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: ctl.signal,
    })
    if (res.status === 401) throw new Unlinked(path)
    if (!res.ok) throw new Error(`${path} ${res.status}`)
    return (await res.json()) as T
  } finally {
    clearTimeout(t)
  }
}

export const api = {
  view: () => call<ViewResponse>('/api/view'),
  prepare: (action: { kind: string; coin?: string }) => call<{ intentId: string }>('/api/prepare', { action: action.kind, coin: action.coin }),
  dismiss: (coin: string) => call<{ ok: boolean }>('/api/dismiss', { coin }),
  commit: (intentId: string) => call<Receipt>('/api/commit', { intentId }, COMMIT_TIMEOUT_MS),
  abort: (intentId: string) => call<{ ok: boolean }>('/api/abort', { intentId }),
  linkStart: () => call<{ code: string; pollSecret: string; expiresIn: number; view: View }>('/api/link/start', {}),
  linkPoll: (pollSecret: string) => call<{ status: 'pending' | 'linked' | 'expired'; token?: string }>('/api/link/poll', { pollSecret }),
}
