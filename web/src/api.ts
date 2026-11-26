// Walk-Away API client. The session token lives in localStorage for 12 h (review M2); nothing else is stored.

export const API = (import.meta.env.VITE_API_BASE as string | undefined)?.replace(/\/$/, '') || 'http://127.0.0.1:8790'
const KEY = 'wa.session'

export interface Session {
  token: string
  address: string
  expires: number
}

export function session(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null
    return s && s.expires > Date.now() ? s : null
  } catch {
    return null
  }
}
export function saveSession(s: Session | null) {
  try {
    if (s) localStorage.setItem(KEY, JSON.stringify(s))
    else localStorage.removeItem(KEY)
  } catch {
    /* private mode: session lasts for this page only */
  }
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message)
  }
}

export async function call<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const s = session()
  let r: Response
  try {
    r = await fetch(API + path, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(s && !path.startsWith('/demo/') ? { authorization: `Bearer ${s.token}` } : {}),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new ApiError(0, "Can't reach Walk-Away right now. Check your connection and try again.")
  }
  const j = (await r.json().catch(() => ({}))) as { error?: string }
  if (!r.ok) {
    if (r.status === 401 && !path.startsWith('/auth/')) saveSession(null)
    throw new ApiError(r.status, j.error ?? `Request failed (${r.status})`)
  }
  return j as T
}

export interface Me {
  address: string
  account: { exists: boolean; accountValue: number; positions: number } | null
  agent: { address: string; validUntil: number } | null
  devices: { id: string; name: string; createdAt: number; lastSeen: number }[]
  telegram: { available: boolean; bot: string | null; linked: boolean }
  capacity: { active: number; max: number }
}

export const me = () => call<Me>('GET', '/me')
