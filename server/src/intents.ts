// Hold-to-sign intents (safety rule 8): a commit must follow its prepare by 1.2–10 s, from the same device, once.
// The 1.2 s floor means a tap or a glitch can never commit; only a held press can.

import { randomUUID } from 'node:crypto'
import type { HoldAction } from './view.ts'

export const MIN_HOLD_MS = 1_200
export const MAX_INTENT_MS = 10_000

export interface Intent {
  id: string
  device: string
  action: HoldAction
  createdAt: number
}

export class IntentError extends Error {}

export class Intents {
  private open = new Map<string, Intent>()

  prepare(device: string, action: HoldAction, now: number): Intent {
    // One live intent per device: a new press replaces any stale one.
    for (const [id, i] of this.open) if (i.device === device) this.open.delete(id)
    const intent = { id: randomUUID(), device, action, createdAt: now }
    this.open.set(intent.id, intent)
    return intent
  }

  /** Consumes the intent. Throws unless the timing and device rules hold. */
  take(id: string, device: string, now: number): Intent {
    const i = this.open.get(id)
    this.open.delete(id) // single use, even when refused
    if (!i) throw new IntentError('unknown or already used intent')
    if (i.device !== device) throw new IntentError('intent belongs to another device')
    const age = now - i.createdAt
    if (age < MIN_HOLD_MS) throw new IntentError(`committed after ${age} ms; a hold needs ${MIN_HOLD_MS} ms`)
    if (age > MAX_INTENT_MS) throw new IntentError(`intent expired after ${age} ms`)
    return i
  }

  abort(id: string): void {
    this.open.delete(id)
  }
}
