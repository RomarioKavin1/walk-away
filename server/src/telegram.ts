// Telegram: the doorbell and the receipt. One paired chat per server (one Hyperliquid account).
// The only command a user needs is /pair <code>; the code is shown on the lens.
// Telegram never places orders in this task: it only reports.

import { randomInt } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { StopFilled } from './fills.ts'
import { money, price } from './view.ts'

export interface Notifier {
  /** Pairing info for the lens while no chat is paired; null when paired or Telegram is off. */
  pairing(): { code: string; bot: string } | null
  stopsPlaced(placed: { coin: string; triggerPx: number }[], failed: string[], worstAfter: number): void
  stopFilled(s: StopFilled): void
}

export const nullNotifier: Notifier = { pairing: () => null, stopsPlaced: () => {}, stopFilled: () => {} }

interface Stored {
  chatId: number | null
  code: string
}

// No 0/O/1/I: the code is read off a green lens and typed on a phone.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
const normalise = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

export type Send = (chatId: number, text: string) => Promise<unknown>

export class TelegramLink implements Notifier {
  private stored: Stored

  constructor(
    private readonly send: Send,
    private readonly botName: string,
    private readonly file: string | null,
    private readonly venueLabel = 'testnet',
  ) {
    this.stored = this.load()
  }

  private load(): Stored {
    if (this.file) {
      try {
        const s = JSON.parse(readFileSync(this.file, 'utf8')) as Stored
        if (typeof s.code === 'string') return s
      } catch {
        /* first run */
      }
    }
    return { chatId: null, code: newCode() }
  }

  private save() {
    if (!this.file) return
    mkdirSync(dirname(this.file), { recursive: true })
    writeFileSync(this.file, JSON.stringify(this.stored))
  }

  get pairedChat(): number | null {
    return this.stored.chatId
  }

  pairing() {
    return this.stored.chatId === null ? { code: this.stored.code, bot: this.botName } : null
  }

  /** Handles one incoming text message. Returns the reply (also sent). Exposed for tests. */
  async onMessage(chatId: number, text: string): Promise<string> {
    // The lens shows the code spaced ("K7M 2QX"), so the argument is everything after the command.
    const t = text.trim()
    const cut = t.search(/\s/)
    const cmd = cut === -1 ? t : t.slice(0, cut)
    const arg = cut === -1 ? '' : t.slice(cut + 1)
    const c = cmd.toLowerCase().replace(/@.*$/, '')
    const paired = this.stored.chatId
    let reply: string
    if (c === '/pair') {
      if (paired !== null && paired !== chatId) reply = 'This Walk-Away server is already paired with another chat.'
      else if (normalise(arg) !== this.stored.code) reply = 'That code does not match. Check the code on your glasses and try again.'
      else {
        this.stored.chatId = chatId
        this.save()
        reply = `Paired. I'll message you here when Walk-Away places stops and when a stop fills (${this.venueLabel}).`
      }
    } else if (c === '/unpair' && paired === chatId) {
      this.stored = { chatId: null, code: newCode() }
      this.save()
      reply = 'Unpaired. A new code is on your glasses.'
    } else if (paired === chatId) {
      reply = 'Walk-Away is watching. Open it on your glasses to check your stops. /unpair to disconnect.'
    } else {
      reply = 'Send /pair followed by the code shown on your Walk-Away glasses screen.'
    }
    await this.send(chatId, reply).catch(() => {})
    return reply
  }

  private notify(text: string) {
    if (this.stored.chatId === null) return
    void this.send(this.stored.chatId, text).catch(e => console.warn('[telegram] send failed', (e as Error).message))
  }

  stopsPlaced(placed: { coin: string; triggerPx: number }[], failed: string[], worstAfter: number) {
    if (placed.length === 0 && failed.length === 0) return
    this.notify(formatPlaced(placed, failed, worstAfter, this.venueLabel))
  }

  stopFilled(s: StopFilled) {
    this.notify(formatFilled(s, this.venueLabel))
  }
}

export function formatPlaced(placed: { coin: string; triggerPx: number }[], failed: string[], worstAfter: number, venue: string): string {
  const lines = [`🛡 Walk-Away placed ${placed.length} stop${placed.length === 1 ? '' : 's'} (${venue})`]
  for (const p of placed) lines.push(`${p.coin} stop ${price(p.triggerPx)}`)
  for (const f of failed) lines.push(`Not placed: ${f}`)
  lines.push(`Worst case to stops ≈ ${money(-worstAfter)}`)
  return lines.join('\n')
}

export function formatFilled(s: StopFilled, venue: string): string {
  const sz = Number(s.sz.toPrecision(6))
  return [`⚠️ ${s.coin} stop filled (${venue})`, `Closed ${sz} @ ${price(s.avgPx)} · stop was ${price(s.triggerPx)}`, `Realised ${money(s.closedPnl)}`].join('\n')
}

/** Wires a TelegramLink to the Bot API with grammY long polling. */
export async function startBot(token: string, file: string, venueLabel: string): Promise<TelegramLink> {
  const { Bot } = await import('grammy')
  const bot = new Bot(token)
  const me = await bot.api.getMe()
  const link = new TelegramLink((chatId, text) => bot.api.sendMessage(chatId, text), `@${me.username}`, file, venueLabel)
  bot.on('message:text', ctx => link.onMessage(ctx.chat.id, ctx.message.text).then(() => {}))
  bot.catch(e => console.warn('[telegram]', e.message))
  void bot.start({ drop_pending_updates: true })
  console.log(`[telegram] @${me.username} ${link.pairedChat ? 'paired' : `waiting for /pair ${link.pairing()!.code}`}`)
  return link
}
