// Telegram: the doorbell and the receipt. One paired chat per server (one Hyperliquid account).
// The only command a user needs is /pair <code>; the code is shown on the lens.
// Telegram places orders in exactly one place: "Place stops?" -> Place -> Confirm (owner only, 30 s),
// which runs the normal protect flow through the gate.

import { randomBytes, randomInt } from 'node:crypto'
import { mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { StopFilled } from './fills.ts'
import type { EntryOffer } from './profit.ts'
import { money, price } from './view.ts'
import { writeAtomic } from './users.ts'

/** What is still at risk after a hold, from the post-commit snapshot. */
export interface AfterHold {
  worstNow: number
  worstNowIsCeiling: boolean
  uncovered: number
}

export interface Notifier {
  /** Pairing info for the lens while no chat is paired; null when paired or Telegram is off. */
  pairing(): { code: string; bot: string } | null
  stopsPlaced(placed: { coin: string; triggerPx: number }[], failed: string[], after: AfterHold | null): void
  stopFilled(s: StopFilled): void
  /** A covered position is in profit but its stop would still lose: suggest opening the lens. */
  profitOffer(o: EntryOffer): void
  stopMoved(coin: string, triggerPx: number): void
  /**
   * "You left with N without a stop · Place stops?" Two taps in the paired chat (Place, then Confirm within 30 s)
   * call `place`, which runs the normal protect flow through the gate on fresh data.
   */
  askUncovered(n: number, coins: string[], worst: string, place: (coins: string[]) => Promise<{ ok: boolean; lines: string[] }>): void
  /** Close a pending question (the lens is back, or a new question replaces it). */
  withdrawAsk(reason: string): void
}

export const nullNotifier: Notifier = {
  pairing: () => null,
  stopsPlaced: () => {},
  stopFilled: () => {},
  profitOffer: () => {},
  stopMoved: () => {},
  askUncovered: () => {},
  withdrawAsk: () => {},
}

export interface Button {
  text: string
  data: string
}

/** Optional Bot API extras: send with inline buttons (returns the message id) and edit a sent message. */
export interface TelegramExtras {
  sendButtons(chatId: number, text: string, buttons: Button[]): Promise<number>
  edit(chatId: number, messageId: number, text: string, buttons?: Button[]): Promise<unknown>
}

/** The Place → Confirm question: Place is valid for 10 min, Confirm for 30 s after Place; both single use. */
const ASK_TTL_MS = 10 * 60 * 1000
const CONFIRM_TTL_MS = 30_000

interface Ask {
  nonce: string
  stage: 'ask' | 'confirm'
  expires: number
  messageId: number
  n: number
  coins: string[]
  place: (coins: string[]) => Promise<{ ok: boolean; lines: string[] }>
}

interface Stored {
  chatId: number | null
  code: string
  /** Multi-user mode: the Telegram user who paired via the website link becomes the owner. */
  ownerId?: number | null
}

export interface MessageMeta {
  /** Only private chats may pair: a group would send every alert to all its members (review S6). */
  isPrivate: boolean
  /** Telegram user id of the sender. */
  userId?: number
}

// No 0/O/1/I: the code is read off a green lens and typed on a phone.
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('')
const normalise = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')

/** Wrong codes per chat before it is ignored, and in total before the code rotates (review S6). */
const MAX_WRONG_PER_CHAT = 5
const ROTATE_AFTER_WRONG = 20
const SEND_ATTEMPTS = 3

export type Send = (chatId: number, text: string) => Promise<unknown>

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))

export class TelegramLink implements Notifier {
  private stored: Stored
  private wrongByChat = new Map<number, number>()
  private wrongTotal = 0
  private ask: Ask | null = null

  constructor(
    private readonly send: Send,
    private readonly botName: string,
    private readonly file: string | null,
    private readonly venueLabel = 'testnet',
    /** If set, only this Telegram user may pair (review B1). */
    private readonly ownerId: number | null = null,
    private readonly retryDelayMs = 1_000,
    private readonly extras: TelegramExtras | null = null,
    private readonly clock: () => number = Date.now,
    /** False in multi-user mode: pairing happens on the website, never on the lens. */
    private readonly lensPairing = true,
  ) {
    this.stored = this.load()
  }

  /** The fixed owner (single-user env) or the one recorded at pairing (multi-user). */
  private get owner(): number | null {
    return this.ownerId ?? this.stored.ownerId ?? null
  }

  /** Multi-user pairing from a one-time website link: this chat and this Telegram user become the owner. */
  async pairWith(chatId: number, userId: number, account = ''): Promise<void> {
    this.ask = null
    const previous = this.stored.chatId
    // Re-linking moves alerts and Place → Confirm to the new chat: tell the old one (security review L1).
    if (previous !== null && previous !== chatId) {
      void this.send(previous, 'This Walk-Away account was just linked to a different Telegram chat. If that was not you, sign in on the website and press Disconnect.').catch(() => {})
    }
    this.stored = { chatId, code: this.stored.code, ownerId: userId }
    this.save()
    const who = account ? ` account ${account.slice(0, 6)}…${account.slice(-4)}` : ''
    await this.deliver(chatId, `Linked to Walk-Away${who} (${this.venueLabel}). I'll message you when stops are placed or filled, and if you leave positions without a stop. Send /unpair to disconnect.`)
  }

  /** Website "Unlink Telegram", or another account took this chat. */
  unpair(note?: string): void {
    const chat = this.stored.chatId
    this.reset()
    if (chat !== null && note) void this.send(chat, note).catch(() => {})
  }

  /** Free-form notice to the paired chat (e.g. "new glasses linked"). */
  notifyText(text: string): void {
    this.notify(text)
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
    writeAtomic(this.file, JSON.stringify(this.stored))
  }

  private reset() {
    this.ask = null
    this.stored = { chatId: null, code: newCode() }
    this.wrongByChat.clear()
    this.wrongTotal = 0
    this.save()
  }

  get pairedChat(): number | null {
    return this.stored.chatId
  }

  pairing() {
    return this.lensPairing && this.stored.chatId === null ? { code: this.stored.code, bot: this.botName } : null
  }

  /**
   * Handles one incoming text message. Returns the reply, or null when the bot stays silent.
   * Once paired, the bot never answers any other chat (no amplification, no disclosure).
   */
  async onMessage(chatId: number, text: string, meta: MessageMeta = { isPrivate: true }): Promise<string | null> {
    const paired = this.stored.chatId
    if (paired !== null && paired !== chatId) return null
    if (!meta.isPrivate) return null
    if (this.owner !== null && meta.userId !== this.owner) return null
    if ((this.wrongByChat.get(chatId) ?? 0) >= MAX_WRONG_PER_CHAT) return null

    // The lens shows the code spaced ("K7M 2QX"), so the argument is everything after the command.
    const t = text.trim()
    const cut = t.search(/\s/)
    const cmd = (cut === -1 ? t : t.slice(0, cut)).toLowerCase().replace(/@.*$/, '')
    const arg = cut === -1 ? '' : t.slice(cut + 1)

    let reply: string
    if (paired === chatId) {
      if (cmd === '/unpair') {
        this.reset()
        reply = this.lensPairing ? 'Unpaired. A new code is on your glasses.' : 'Unlinked. You can link again from the Walk-Away website.'
      } else reply = 'Walk-Away is watching. Open it on your glasses to check your stops. /unpair to disconnect.'
    } else if (cmd === '/pair' && normalise(arg) === this.stored.code) {
      this.stored.chatId = chatId
      this.save()
      reply = `Paired. I'll message you here when Walk-Away places stops and when a stop fills (${this.venueLabel}).`
    } else if (cmd === '/pair') {
      this.wrongByChat.set(chatId, (this.wrongByChat.get(chatId) ?? 0) + 1)
      if (++this.wrongTotal >= ROTATE_AFTER_WRONG) this.reset()
      reply = 'That code does not match. Check the code on your glasses and try again.'
    } else {
      reply = 'Send /pair followed by the code shown on your Walk-Away glasses screen.'
    }
    await this.deliver(chatId, reply)
    return reply
  }

  /**
   * Sends with retries (429: honours retry_after). A 403 means the user blocked the bot: unpair so the
   * lens shows the pairing screen again instead of silently dropping every alert (review S7).
   */
  private async deliver(chatId: number, text: string): Promise<boolean> {
    for (let attempt = 1; attempt <= SEND_ATTEMPTS; attempt++) {
      try {
        await this.send(chatId, text)
        return true
      } catch (e) {
        const err = e as { error_code?: number; parameters?: { retry_after?: number }; message?: string }
        if (err.error_code === 403) {
          if (this.stored.chatId === chatId) this.reset()
          console.warn('[telegram] bot blocked by the paired chat: unpaired, new code on the lens')
          return false
        }
        console.warn(`[telegram] send failed (attempt ${attempt}):`, err.message)
        if (attempt < SEND_ATTEMPTS) await sleep(err.parameters?.retry_after ? err.parameters.retry_after * 1000 : this.retryDelayMs * attempt)
      }
    }
    return false
  }

  private notify(text: string) {
    if (this.stored.chatId === null) return
    void this.deliver(this.stored.chatId, text)
  }

  stopsPlaced(placed: { coin: string; triggerPx: number }[], failed: string[], after: AfterHold | null) {
    if (placed.length === 0 && failed.length === 0) return
    this.notify(formatPlaced(placed, failed, after, this.venueLabel))
  }

  stopFilled(s: StopFilled) {
    this.notify(formatFilled(s, this.venueLabel))
  }

  profitOffer(o: EntryOffer) {
    this.notify(formatOffer(o, this.venueLabel))
  }

  askUncovered(n: number, coins: string[], worst: string, place: (coins: string[]) => Promise<{ ok: boolean; lines: string[] }>) {
    const chatId = this.stored.chatId
    if (chatId === null || !this.extras || n === 0) return
    this.withdrawAsk('Replaced by a newer question.')
    const stops = `${n} stop${n === 1 ? '' : 's'}`
    const head = `⚠️ You left with ${n} position${n === 1 ? '' : 's'} without a stop (${this.venueLabel})\n${coins.join(', ')} · worst case ${worst}`
    // Answering here places orders, so it needs a known owner (review S8). Without one: inform only.
    if (this.owner === null) {
      void this.deliver(chatId, `${head}\nOpen Walk-Away on your glasses to place stops. (Set TELEGRAM_OWNER_ID to answer here.)`)
      return
    }
    const nonce = randomBytes(6).toString('hex')
    const text = `${head}\nPlace ${stops} now? Reduce-only, 2% from mark (closer if near liquidation).`
    // Register before sending, so a withdraw that races the send still closes it (final review S4).
    const ask: Ask = { nonce, stage: 'ask', expires: this.clock() + ASK_TTL_MS, messageId: 0, n, coins, place }
    this.ask = ask
    const ex = this.extras
    void ex
      .sendButtons(chatId, text, [{ text: `Place ${stops}`, data: `wa:place:${nonce}` }])
      .then(messageId => {
        ask.messageId = messageId
        if (this.ask !== ask) void ex.edit(chatId, messageId, 'Closed · nothing sent.').catch(() => {})
      })
      .catch(e => {
        if (this.ask === ask) this.ask = null
        console.warn('[telegram] question not sent:', (e as Error).message)
      })
  }

  /**
   * Inline button taps. Only the paired chat (and the owner, if set) can act; every nonce is single use.
   * Returns the short toast text for answerCallbackQuery.
   */
  async onCallback(chatId: number, data: string, userId?: number): Promise<string> {
    if (this.stored.chatId === null || chatId !== this.stored.chatId) return ''
    if (this.owner !== null && userId !== this.owner) return ''
    const [, verb, nonce] = data.split(':')
    const a = this.ask
    if (!a || a.nonce !== nonce || !this.extras) return 'This question has expired.'
    const ex = this.extras
    if (this.clock() > a.expires) {
      this.ask = null
      await ex.edit(chatId, a.messageId, 'Expired · nothing sent. Open Walk-Away to check your stops.').catch(() => {})
      return 'Expired · nothing sent'
    }
    if (verb === 'cancel') {
      this.ask = null
      await ex.edit(chatId, a.messageId, 'Cancelled · nothing sent.').catch(() => {})
      return 'Cancelled'
    }
    if (verb === 'place' && a.stage === 'ask') {
      a.stage = 'confirm'
      a.expires = this.clock() + CONFIRM_TTL_MS
      const stops = `${a.n} stop${a.n === 1 ? '' : 's'}`
      await ex
        .edit(chatId, a.messageId, `Place ${stops} on ${a.coins.join(', ')}? Reduce-only, 2% from mark (closer if near liquidation). Confirm within 30 s.`, [
          { text: 'Confirm', data: `wa:confirm:${a.nonce}` },
          { text: 'Cancel', data: `wa:cancel:${a.nonce}` },
        ])
        .catch(() => {})
      return 'Confirm within 30 s'
    }
    if (verb === 'confirm' && a.stage === 'confirm') {
      this.ask = null // single use, even if placing fails
      await ex.edit(chatId, a.messageId, 'Placing stops…').catch(() => {})
      let r: { ok: boolean; lines: string[] }
      try {
        r = await a.place(a.coins) // only the coins the user was shown (review S1)
      } catch (e) {
        r = { ok: false, lines: [`failed: ${(e as Error).message}`] }
      }
      const placed = r.lines[0]?.startsWith('PLACED') ?? false
      const already = r.lines[0]?.startsWith('ALL COVERED') ?? false
      // The detailed receipt arrives as its own message (stopsPlaced); this one just closes the question (S7).
      const closing = already ? 'Already covered · nothing sent.' : placed ? 'Done · receipt below.' : `Not placed:\n${r.lines.join('\n')}`
      await ex.edit(chatId, a.messageId, closing).catch(() => {})
      return already ? 'Already covered' : placed && r.ok ? 'Stops placed' : placed ? 'Some stops not placed' : 'No stops placed'
    }
    return ''
  }

  withdrawAsk(reason: string) {
    const a = this.ask
    const chatId = this.stored.chatId
    this.ask = null
    if (!a || chatId === null || !this.extras || a.messageId === 0) return // not sent yet: the send closes it
    void this.extras.edit(chatId, a.messageId, `${reason} Nothing sent.`).catch(() => {})
  }

  stopMoved(coin: string, triggerPx: number) {
    this.notify(`🛡 ${coin} stop moved to entry ${price(triggerPx)} (${this.venueLabel})\nIf it fills you break even on ${coin}.`)
  }
}

export function formatOffer(o: EntryOffer, venue: string): string {
  const side = o.pos.szi > 0 ? 'long' : 'short'
  return [
    `📈 ${o.coin} ${side} up ${money(o.profitUsd)} · lock it in? (${venue})`,
    `Your stops would still lose ${money(-o.pnlAtStopNow).replace('-', '')} vs entry.`,
    `Open Walk-Away on your glasses and hold to move it to entry (${price(o.entryStop.triggerPx)}).`,
  ].join('\n')
}

/** The receipt states what is TRUE after the hold, from a fresh snapshot (review B2). */
export function formatPlaced(placed: { coin: string; triggerPx: number }[], failed: string[], after: AfterHold | null, venue: string): string {
  const lines = [`🛡 Walk-Away placed ${placed.length} stop${placed.length === 1 ? '' : 's'} (${venue})`]
  for (const p of placed) lines.push(`${p.coin} stop ${price(p.triggerPx)}`)
  for (const f of failed) lines.push(`Not placed: ${f}`)
  if (after) {
    const worst = `${after.worstNowIsCeiling ? 'up to ' : '≈ '}${money(-after.worstNow)}`
    if (after.uncovered > 0) lines.push(`${after.uncovered} still without a stop · worst case ${worst}`)
    else lines.push(`All covered · worst case to stops ${worst}`)
  }
  return lines.join('\n')
}

export function formatFilled(s: StopFilled, venue: string): string {
  const sz = Number(s.sz.toPrecision(6))
  return [`⚠️ ${s.coin} stop filled (${venue})`, `Closed ${sz} @ ${price(s.avgPx)} · stop was ${price(s.triggerPx)}`, `Realised ${money(s.closedPnl)}`].join('\n')
}

/** Wires a TelegramLink to the Bot API with grammY long polling. Polling errors never crash the server (review S3). */
export async function startBot(token: string, file: string, venueLabel: string, ownerId: number | null): Promise<TelegramLink> {
  const { Bot } = await import('grammy')
  const bot = new Bot(token)
  const me = await bot.api.getMe()
  const kb = (buttons: Button[]) => ({ inline_keyboard: [buttons.map(b => ({ text: b.text, callback_data: b.data }))] })
  const extras: TelegramExtras = {
    sendButtons: async (chatId, text, buttons) => (await bot.api.sendMessage(chatId, text, { reply_markup: kb(buttons) })).message_id,
    edit: (chatId, messageId, text, buttons) => bot.api.editMessageText(chatId, messageId, text, buttons ? { reply_markup: kb(buttons) } : {}),
  }
  const link = new TelegramLink((chatId, text) => bot.api.sendMessage(chatId, text), `@${me.username}`, file, venueLabel, ownerId, 1_000, extras)
  bot.on('callback_query:data', async ctx => {
    const toast = ctx.chat ? await link.onCallback(ctx.chat.id, ctx.callbackQuery.data, ctx.from.id) : ''
    await ctx.answerCallbackQuery(toast ? { text: toast } : undefined).catch(() => {})
  })
  bot.on('message:text', ctx =>
    link.onMessage(ctx.chat.id, ctx.message.text, { isPrivate: ctx.chat.type === 'private', userId: ctx.from?.id }).then(() => {}),
  )
  bot.catch(e => console.warn('[telegram]', e.message))
  const poll = () =>
    bot.start({ drop_pending_updates: true }).catch(e => {
      console.warn('[telegram] polling stopped, retrying in 30 s:', (e as Error).message)
      setTimeout(poll, 30_000)
    })
  void poll()
  console.log(
    `[telegram] @${me.username} ${link.pairedChat ? `paired with chat ${link.pairedChat}` : `waiting for /pair ${link.pairing()!.code}`}` +
      (ownerId ? ` · owner-only (${ownerId})` : ' · TELEGRAM_OWNER_ID not set: anyone with the code can pair'),
  )
  return link
}
