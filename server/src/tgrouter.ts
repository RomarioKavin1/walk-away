// Multi-user Telegram: ONE bot, one TelegramLink per account. Inbound messages and button taps are routed by
// chat id to the account that chat is paired with. Pairing uses a one-time deep link from the website
// (t.me/<bot>?start=<token>): whoever presses Start becomes that account's owner. Last pairing wins.

import { createHash, randomBytes } from 'node:crypto'
import type { Send, TelegramExtras, TelegramLink, Button } from './telegram.ts'

const START_TTL_MS = 10 * 60 * 1000
const STRANGER_REPLY_EVERY_MS = 10 * 60 * 1000
const hash = (s: string) => createHash('sha256').update(s).digest('hex')

export interface BotIO {
  username: string
  send: Send
  extras: TelegramExtras
}

export class TelegramRouter {
  private startTokens = new Map<string, { address: string; expires: number }>()
  private strangerLastReply = new Map<number, number>()

  constructor(
    private readonly io: BotIO,
    /** The current Telegram links by account address. */
    private readonly links: () => Iterable<[string, TelegramLink]>,
    private readonly linkFor: (address: string) => TelegramLink | null,
    private readonly website: string,
    private readonly clock: () => number = Date.now,
  ) {}

  get username(): string {
    return this.io.username
  }

  /** One-time link for the website's "Link Telegram" button. */
  startLink(address: string): string {
    const now = this.clock()
    for (const [k, v] of this.startTokens) if (v.expires < now) this.startTokens.delete(k)
    const token = randomBytes(18).toString('base64url') // 24 chars, within Telegram's 64-char [A-Za-z0-9_-] limit
    this.startTokens.set(hash(token), { address, expires: now + START_TTL_MS })
    return `https://t.me/${this.io.username}?start=${token}`
  }

  private ownerOf(chatId: number): [string, TelegramLink] | null {
    for (const [address, link] of this.links()) if (link.pairedChat === chatId) return [address, link]
    return null
  }

  async onMessage(chatId: number, text: string, isPrivate: boolean, userId: number | undefined): Promise<void> {
    if (!isPrivate) return // groups never pair and never get replies
    const m = /^\/start(?:@\w+)?\s+([A-Za-z0-9_-]{8,64})\s*$/.exec(text.trim())
    if (m) {
      const key = hash(m[1]!)
      const t = this.startTokens.get(key)
      this.startTokens.delete(key) // single use
      if (t && t.expires >= this.clock() && userId !== undefined) {
        const target = this.linkFor(t.address)
        const other = this.ownerOf(chatId)
        if (other && other[0] !== t.address) {
          // Never move a chat away from another account on one tap: someone could send you their link (review M7).
          await this.io
            .send(chatId, `This chat is already linked to Walk-Away account ${other[0].slice(0, 6)}…${other[0].slice(-4)}. Send /unpair here first, then press the link again.`)
            .catch(() => {})
          return
        }
        if (target) {
          await target.pairWith(chatId, userId, t.address)
          return
        }
      }
      if (this.throttled(chatId)) return
      await this.io.send(chatId, `That link has expired. Open ${this.website} and press "Link Telegram" again.`).catch(() => {})
      return
    }
    const owner = this.ownerOf(chatId)
    if (owner) {
      await owner[1].onMessage(chatId, text, { isPrivate, userId })
      return
    }
    // Strangers: one static pointer, at most every 10 minutes per chat (no amplification).
    if (this.throttled(chatId)) return
    await this.io.send(chatId, `This is the Walk-Away bot. Set up at ${this.website}, then press "Link Telegram" there.`).catch(() => {})
  }

  /** True if this chat already got a static reply in the last 10 minutes (then stay silent). */
  private throttled(chatId: number): boolean {
    const last = this.strangerLastReply.get(chatId)
    if (last !== undefined && this.clock() - last < STRANGER_REPLY_EVERY_MS) return true
    this.strangerLastReply.set(chatId, this.clock())
    if (this.strangerLastReply.size > 10_000) this.strangerLastReply.clear()
    return false
  }

  async onCallback(chatId: number, data: string, userId: number): Promise<string> {
    const owner = this.ownerOf(chatId)
    return owner ? owner[1].onCallback(chatId, data, userId) : ''
  }
}

/** grammY wiring. drop_pending_updates is false so Start taps sent during a deploy are not lost (review minor). */
export async function startGrammy(
  token: string,
  handlers: { onMessage: TelegramRouter['onMessage']; onCallback: TelegramRouter['onCallback'] } | (() => TelegramRouter),
): Promise<BotIO> {
  const { Bot } = await import('grammy')
  const bot = new Bot(token)
  const me = await bot.api.getMe()
  const kb = (buttons: Button[]) => ({ inline_keyboard: [buttons.map(b => ({ text: b.text, callback_data: b.data }))] })
  const io: BotIO = {
    username: me.username,
    send: (chatId, text) => bot.api.sendMessage(chatId, text),
    extras: {
      sendButtons: async (chatId, text, buttons) => (await bot.api.sendMessage(chatId, text, { reply_markup: kb(buttons) })).message_id,
      edit: (chatId, messageId, text, buttons) => bot.api.editMessageText(chatId, messageId, text, buttons ? { reply_markup: kb(buttons) } : {}),
    },
  }
  const h = () => (typeof handlers === 'function' ? handlers() : handlers)
  // Handlers return at once: grammY processes updates one by one, and a Confirm that places stops (or a retried
  // send) must not delay other users' updates past their 30 s windows (review M7).
  bot.on('callback_query:data', ctx => {
    void (async () => {
      const toast = ctx.chat ? await h().onCallback(ctx.chat.id, ctx.callbackQuery.data, ctx.from.id) : ''
      await ctx.answerCallbackQuery(toast ? { text: toast } : undefined).catch(() => {})
    })().catch(e => console.warn('[telegram] callback failed:', (e as Error).message))
  })
  bot.on('message:text', ctx => {
    void h()
      .onMessage(ctx.chat.id, ctx.message.text, ctx.chat.type === 'private', ctx.from?.id)
      .catch(e => console.warn('[telegram] message failed:', (e as Error).message))
  })
  bot.catch(e => console.warn('[telegram]', e.message))
  const poll = () =>
    bot.start({ drop_pending_updates: false }).catch(e => {
      console.warn('[telegram] polling stopped, retrying in 30 s:', (e as Error).message)
      setTimeout(poll, 30_000)
    })
  void poll()
  console.log(`[telegram] @${me.username} (multi-user)`)
  return io
}
