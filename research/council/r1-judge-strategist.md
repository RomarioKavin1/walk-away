# R1 — Judge Strategist: 6 ideas ranked for expected prize value

## How I'm reading the judges

- **Prizes don't add up.** Each project wins at most one cash prize, so "stacking" only buys more tickets: a 2-track entry with Telegram in it can win Grand, either track, or Best Telegram. More tickets is still the right play.
- **Best Telegram ($1,000) is the crowded pool.** Telegram is the headline integration and the catalogue already has five viewers. A plain viewer with reply will lose. Telegram has to be the input to something else.
- **Tracks 2 and 3 are probably the thin fields.** They need funded testnet accounts, API keys and signing. Most of the 311 registrants will go to Messaging and AI. This is my guess, not data.
- **The sponsors lean TON.** TVM Ventures and "Gram Wallet" listed first in Track 2 point that way. The judges are VCs who live in Telegram.
- **Read & write is 20% and most catalogue apps are read-only.** Every idea below has a one-tap write that is safe to demo on real accounts.
- **Safety sits inside a 20% criterion.** "This app can only reduce risk" or "this app can only request money" is an easy line for a judge to score.

Catalogue comparisons below are based on names and taglines only. The description field in `catalogue.txt` is empty for every app I checked.

## What I checked

| Question | Finding | Status |
|---|---|---|
| Telegram Bot API vs user account | A bot sees only chats it is in. A "connected business bot" can read and reply in the user's private chats, not groups or channels. Reading channels and groups as the user needs MTProto (GramJS or TDLib) with `api_id`. | Confirmed from Telegram docs. Whether the business connection needs Premium is disputed between sources. |
| Polymarket testnet | Third-party guides describe Amoy (chain 80002) and a "NEX sandbox" preprod URL. I could not open the official page. Orders are geoblocked by IP. India reportedly blocked Polymarket under Section 69A in May 2026. | Partly confirmed. Plan on read-only real data plus a paper ledger, and host the backend outside India. |
| Hyperliquid testnet | Works, with agent wallets that can trade but cannot withdraw. The faucet (1,000 mock USDC) needs a mainnet deposit from the same address; one guide says about $5 USDC on Arbitrum. | Confirmed from official docs. Do the deposit on day 0. |
| Exchange paper trading | Bybit has a demo domain, `api-demo.bybit.com` (official docs). OKX demo uses the header `x-simulated-trading: 1` (third-party source). Binance spot testnet `testnet.binance.vision` (third-party source). | Bybit confirmed. OKX and Binance need a check. |
| Gram Wallet | Telegram's native non-custodial wallet, announced July 2026. The TON token was reportedly renamed Gram. I found no public Gram Wallet API, only general TON tooling (TON Connect, WalletKit, TON Pay). | Unclear. Ask at kickoff what counts as a Gram Wallet integration. |
| Alerts while the app is closed | Even Hub apps are foreground-only. A Telegram bot message becomes a phone notification, which the Even app may mirror to the glasses. | Untested on hardware. Do not rely on it in the video. |

## Ranking

| # | Idea | Tracks | Score | Tickets |
|---|---|---|---|---|
| 1 | Flatten | 2 (+3 stretch) | 82 | Grand, Track 2, Track 3 |
| 2 | Dealflow | 1 + 4 | 81 | Grand, Track 1, Track 4, Best Telegram |
| 3 | Odds-On | 1 + 2 | 78 | Grand, Track 1, Track 2, Best Telegram |
| 4 | Ticket | 3 | 78 | Grand, Track 3 |
| 5 | Thumb | 1 | 76 | Grand, Track 1, Best Telegram |
| 6 | Gram Ping | 1 + 2 | 72 | Grand, Track 1, Track 2, Best Telegram |

Scores are my estimates against the rubric: Usefulness 25, Read & write 20, Technical 20, UX 15, Business & safety 20.

---

## 1. Flatten — a reduce-only risk guard for Hyperliquid

**Pitch:** Your perp positions and distance to liquidation at a glance, with one tap that can only ever cut risk.

- **Glance moment:** You are away from the desk and the market moves. One screen shows `ETH 5x long · PnL -$212 · liq 3.8% away`, with a block-character bar for the liquidation distance.
- **Read → write:** Tap opens three actions: close half, close all, move stop to breakeven. A ring long-press flattens everything after a 2-second hold-to-confirm. Voice works too: "close half ETH".
- **Tracks and APIs:** Track 2. Hyperliquid testnet: `POST api.hyperliquid-testnet.xyz/info` (`clearinghouseState`, `openOrders`, `allMids`), `/exchange` (`order` with `reduceOnly`, `cancel`), the WebSocket user streams, signed by an agent wallet through `@nktkas/hyperliquid`. Mainnet is read-only by address.
- **Stretch for Track 3:** Add Bybit demo (`/v5/position/list`, `/v5/order/create` with `reduceOnly`) and show net exposure across both venues. One flatten action then spans both tracks.
- **Not a clone:** The 8+ tickers and Baykaldi ("Live market HUD & AI copilot") show markets. None is tied to your own positions, and no Hyperliquid app exists.
- **Safety line for judges:** The agent key cannot withdraw, and the backend refuses any order that is not reduce-only.
- **7-day risk: medium-low.** The faucet gate is the main blocker. Testnet prices move slowly, so script the price move for the video by opening a high-leverage position.

| Usefulness | Read & write | Technical | UX | Business & safety | Total |
|---|---|---|---|---|---|
| 20 | 18 | 17 | 12 | 15 | **82** |

## 2. Dealflow — Telegram inbound, triaged by Claude, logged to Notion

**Pitch:** For founders, BD people and VCs whose pipeline lives in Telegram DMs: each inbound message becomes one card with a summary, a drafted reply and a Notion row.

- **Glance moment:** Between meetings you see `Priya (Acme) · wants intro call re: seed · 2nd contact, last spoke 14 Oct`. That is 40 messages reduced to the three that need you.
- **Read → write:** Tap sends Claude's drafted reply as you and adds or updates the Notion pipeline row. Swipe skips. Long-press dictates a different reply. Voice: "pass politely".
- **Tracks and APIs:** Tracks 1 + 4, plus Best Telegram. Telegram MTProto through GramJS (QR login on a separate page, `messages.getDialogs`, `messages.sendMessage`). Claude API for classify, summarise and draft. Notion API (`POST /v1/databases/{id}/query`, `POST /v1/pages`). Deepgram or Whisper for dictation.
- **Not a clone:** G2Telegram, TeleGlance, Talks, G2 Telegram Viewer and Messages are chat lists you scroll. This has no chat list. The four Notion apps browse Notion; none writes to it from a message.
- **Why judges like it:** The VC judges are the user. That helps the 25% usefulness score directly.
- **7-day risk: medium.** A GramJS session string is a full-account credential, so encrypt it at rest and say so in the README. The bigger risk is perception: a weak video makes it look like "Telegram viewer plus AI".

| Usefulness | Read & write | Technical | UX | Business & safety | Total |
|---|---|---|---|---|---|
| 21 | 18 | 16 | 12 | 14 | **81** |

## 3. Odds-On — Telegram headlines with Polymarket odds attached

**Pitch:** Every headline from your Telegram news channels arrives with the matching Polymarket price, and one tap takes a paper position.

- **Glance moment:** `Fed signals December cut — "Fed cuts in Dec?" YES 63¢ (+9¢ in 1h)`. You get the news and what the market thinks of it in one line.
- **Read → write:** Tap paper-buys $10 of YES at the live best ask. Swipe moves to the next headline. Voice: "odds on Fed December" searches any market. Long-press forwards the headline and odds to a Telegram chat.
- **Tracks and APIs:** Tracks 1 + 2, plus Best Telegram. Telegram MTProto (GramJS) for channel posts. Polymarket Gamma API for market search, CLOB public endpoints for `/book`, `/price` and the market WebSocket, and the Data API for real positions by address (read-only). Claude or embeddings to match a headline to a market.
- **Not a clone:** No Polymarket app exists. Market News and Edgeflare show news or signals without tradable odds, and the Telegram viewers don't enrich anything.
- **7-day risk: medium-high.**
  - Matching headlines to markets is the hard part. A wrong match in the video is fatal, so use a confidence threshold and show nothing below it.
  - Writes are paper only, which may score below a real testnet order. Say plainly that fills are simulated against the real order book.
  - Polymarket is blocked in India, so the backend must run elsewhere, and "business potential" needs a careful answer.

| Usefulness | Read & write | Technical | UX | Business & safety | Total |
|---|---|---|---|---|---|
| 20 | 15 | 16 | 13 | 14 | **78** |

## 4. Ticket — a voice order ticket for exchange paper accounts

**Pitch:** Say the order, read it back on the lens, tap to send. It also watches working orders so you can chase or cancel them.

- **Glance moment:** `BUY 0.01 BTC limit 94,200 · 0.4% from fill`, with a fills line that updates as orders complete.
- **Read → write:** Say "buy point zero one BTC two hundred below". The parsed ticket appears, and a tap confirms it. On a working order, tap moves it to top of book and double-press cancels it.
- **Tracks and APIs:** Track 3. Bybit demo v5 (`/v5/order/create`, `/v5/order/amend`, `/v5/order/cancel`, the private WebSocket). OKX demo as a second venue if time allows. STT plus Claude to turn speech into a structured order.
- **Not a clone:** Stock Tracker Pro, ER Market, Market Dashboard and Baykaldi are read-only. No Binance, OKX, Bybit, Coinbase or IBKR app exists.
- **7-day risk: medium.** Number recognition in speech is error-prone, which is why the read-back step is the product. Skip IBKR: its gateway and account approval won't fit in a week.
- **Merge option:** This and Flatten share a backend. Combined, they make a credible Tracks 2 + 3 entry.

| Usefulness | Read & write | Technical | UX | Business & safety | Total |
|---|---|---|---|---|---|
| 18 | 18 | 17 | 12 | 13 | **78** |

## 5. Thumb — press any Telegram bot's buttons from your glasses

**Pitch:** Telegram bots already run deploy approvals, alerts and on-call. Thumb shows only messages that carry buttons and lets you press one with a tap.

- **Glance moment:** `DeployBot: release v2.4 to prod? [Approve] [Hold]`.
- **Read → write:** Scroll to a button and tap. That fires the bot's callback as you. No typing or dictation.
- **Tracks and APIs:** Track 1, plus Best Telegram. Telegram MTProto (`messages.getBotCallbackAnswer` for inline keyboards) and a demo bot built on the Bot API.
- **Not a clone:** The viewers show message text. No tagline mentions inline keyboards, which is the part of Telegram that already is a one-tap write surface.
- **7-day risk: low on build, high on positioning.** It is the smallest build here. Judges may still file it under "another Telegram client". Do not demo against real-money trading bots; that breaks the testnet-only rule.

| Usefulness | Read & write | Technical | UX | Business & safety | Total |
|---|---|---|---|---|---|
| 18 | 19 | 15 | 12 | 12 | **76** |

## 6. Gram Ping — request and confirm TON payments inside Telegram chats

**Pitch:** Ask for money by voice in a Telegram chat and see "paid" on your lens when it lands. The app never holds a key.

- **Glance moment:** `Arjun paid 5 GRAM · 12s ago`, plus your balance.
- **Read → write:** Say "request five from Arjun". The app sends a `ton://transfer` payment link into that chat. Tap resends a reminder.
- **Tracks and APIs:** Tracks 1 + 2, plus Best Telegram. Telegram Bot API or MTProto to send the link. TON testnet through tonapi or toncenter for balance and incoming transfers. TON Connect only if a signing step is added on the phone.
- **Not a clone:** Fone Protocol is a balance tracker for its own protocol. Nothing in the catalogue touches TON or Gram Wallet.
- **7-day risk: high.** I found no Gram Wallet API. If judges want the wallet itself and not the chain, this does not qualify for Track 2. It is the best sponsor fit and the weakest on usefulness. Only pick it if the kickoff briefing confirms what counts.

| Usefulness | Read & write | Technical | UX | Business & safety | Total |
|---|---|---|---|---|---|
| 15 | 16 | 14 | 12 | 15 | **72** |

---

## Recommendation

1. **Build Flatten, with Bybit demo as the day-5 stretch.** It targets the thinner tracks, has the cleanest safety story and the write action is real on testnet.
2. **Pick Dealflow instead if the team wants the Best Telegram ticket.** It has four ways to win but the most competition.
3. **Odds-On is the most novel** and the riskiest of the top three, because of matching quality and paper-only writes.

Before kickoff: fund a Hyperliquid mainnet address so the testnet faucet opens, create Bybit demo keys, get a Telegram `api_id`, and prepare the Gram Wallet question for the briefing. Write no code before Nov 23, 13:30 IST.

## Sources

- https://core.telegram.org/api/bots/connected-business-bots
- https://docs.polymarket.com/api-reference/geoblock
- https://www.cobo.com/agentic-wallet/recipes/polymarket-trading-polygon
- https://www.yogonet.com/international/news/2026/05/22/121400-india-blocks-access-to-polymarket-amid-prediction-markets-crackdown
- https://hyperliquid.gitbook.io/hyperliquid-docs/onboarding/testnet-faucet
- https://docs.privy.io/recipes/hyperliquid-guide
- https://docs.chainstack.com/reference/hyperliquid-exchange-approve-agent
- https://bybit-exchange.github.io/docs/v5/demo
- https://github.com/vipfhe39/okx-demo-trading-api
- https://cointelegraph.com/news/telegram-launch-native-self-custody-gram-wallet-for-over-1-billion-users-durov
