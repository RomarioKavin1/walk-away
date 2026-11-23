# Council R1: Crypto & Markets Native

Author: the council's crypto and markets seat. Date: 2026-11-22 (day before kickoff).
Scope: tracks 02 (Gram Wallet, Polymarket, Hyperliquid, Trust Wallet) and 03 (Binance, OKX, Bybit, Coinbase, IBKR), plus the Telegram combo.

## Bottom line

Build **one product on Hyperliquid testnet with Telegram as the input**: a Telegram alpha message becomes an AI-parsed order card, one tap places it on testnet, and the home screen is a liquidation-distance HUD with a voice "flatten". That is ideas 1 and 2 below, shipped as one app entered in tracks 01 + 02.

- Hyperliquid is the only listed venue with a public testnet and a trade-only key that cannot withdraw. That is the whole safety story in one sentence.
- Nothing exists on Even Hub for any track 02 or 03 app. The ten existing market apps are all price displays.
- If the team wants track 03 instead, Bybit demo trading is the best venue (idea 4 or 5). Avoid Coinbase and IBKR.

## What already exists (catalogue check)

The catalogue holds only names and taglines, so this is what they claim, not a teardown.

| App | Tagline | What it is |
|---|---|---|
| Candles | Live crypto charts and prices | Chart viewer |
| Crypto HUD | Crypto | Price display |
| Crypto Ticker | Crypto in your eye | Price display |
| Nexcore Markets | Live cryptocurrency and stocks ticker | Price display |
| My Markets | Track crypto and stock prices | Watchlist |
| Market Dashboard | Crypto, Futures, Stocks | Watchlist |
| MarketGlimpse | Displays market information on a timer | Rotating watchlist |
| BTC Maxi | BTC spot prices across currencies & exchanges | Price display |
| ER Market, Stock Tracker Pro | Live stocks & charts | Stock watchlist |
| Market News | Live market news | Headlines |
| Edgeflare.app | Live crypto signals, entries & news | Signal feed, read-only; the closest competitor to idea 2 |
| Baykaldi Trading App | Live market HUD & AI copilot for day traders | HUD plus chat; no venue named |
| BTC Market Simulator | Experience Bitcoin, risk-free | Toy paper trading, not a real account |
| Fone Protocol | Live stats and wallet balance details tracker | Balance display for one protocol |

Gaps that matter:
- None reads the user's **own positions** on a real venue.
- None **writes** to a venue (order, cancel, close).
- None names Polymarket, Hyperliquid, Trust Wallet, Gram Wallet, Binance, OKX, Bybit, Coinbase or IBKR.
- Four Telegram readers exist (G2 Telegram Viewer, G2Telegram, Talks, TeleGlance). A plain Telegram reader will not win; Telegram has to feed an action.

## API facts I verified

| Venue | Test environment | Verdict |
|---|---|---|
| **Hyperliquid** | Testnet at `https://api.hyperliquid-testnet.xyz`. Agent (API) wallets "can place and cancel orders but cannot withdraw funds". | **Best option.** See the faucet caveat below. |
| **Polymarket** | Gamma API, Data API and CLOB read endpoints need no auth. I found no public testnet for orders. | **Read-only.** Any write must happen elsewhere. |
| **Bybit** | Demo trading at `https://api-demo.bybit.com`, private stream `wss://stream-demo.bybit.com`. Orders, positions, wallet all supported. `POST /v5/account/demo-apply-money` tops up funds. | **Best track 03 option.** |
| **Binance** | USDS-M futures test REST `https://demo-fapi.binance.com`, WS `wss://demo-fstream.binance.com`. Spot demo at `demo-api.binance.com`. | Good. |
| **OKX** | Demo trading uses the header `x-simulated-trading: 1` with a key created in Demo Trading. | Good; official docs page would not load, so confirm on day 1. |
| **Coinbase** | Advanced Trade sandbox returns static, pre-defined responses. | **Fails "not mocks".** Read-only on a real account is the only honest use. |
| **IBKR** | Individuals must use the Client Portal Gateway: a local Java process with a browser login on the same machine, using a separate paper username. | **Too fragile for 7 days** and for a judge to reproduce. |
| **Trust Wallet** | Developer portal has a read-only API (asset search, prices, token risk) and the Trust Wallet Agent Kit (agent wallets, WalletConnect mode, MCP). | Usable for reads. Testnet support for agent wallets is not confirmed. |
| **Gram Wallet** | Telegram's wallet for TON; Toncoin was renamed Gram in June 2026. A standalone Android app exists; the native in-Telegram wallet was announced July 2026. No public Gram Wallet API found. | Reach it through TON Connect and read the chain through toncenter (`https://testnet.toncenter.com`). |
| **Telegram** | Bot API: bots receive posts only from channels they are a member of (in practice, added as admin). Bots never see other bots' messages. | Reading third-party alpha channels needs a user session (MTProto, e.g. GramJS). See idea 2. |

Details and caveats:

- **Hyperliquid faucet.** The official faucet gives 1,000 mock USDC only to an address that has deposited on mainnet. Fund the demo address before kickoff. Third-party sources differ on the cooldown.
- **Hyperliquid reads.** Query account data with the master address, not the agent address; the agent address returns empty results.
- **Hyperliquid agent lifecycle.** Agents can expire or be pruned, and the docs advise against reusing agent addresses. Generate a new agent per pairing.
- **Polymarket geoblock.** Orders from blocked regions are rejected, and `GET https://polymarket.com/api/geoblock` reports status. This is one more reason to stay read-only.
- **Polymarket preprod.** Search results mention a credentialed Amoy preprod host (`gamma-api-preprod.polymarket.dev`) in a separate integration path. I could not confirm that it is open to hackathon builders. Treat it as unavailable.
- **Bybit demo.** Keys come from the mainnet site switched to Demo Trading, not from the testnet site. Public market data uses the mainnet stream, so prices are real. Orders are kept 7 days.
- **Binance.** Demo mode tracks live prices; the older testnet has its own independent order book.
- **Telegram rate limits.** About 1 message per second per chat and 20 per minute in a group.

Not verified (the pages failed to load): the Polymarket WebSocket URL, the OKX demo WebSocket host, IBKR OAuth availability, and Telegram's terms on automated user sessions.

## Platform facts that shape every idea

- 576×288, monochrome green, text plus borders only. No fills, no text alignment, no font control.
- At most 8 text or list containers and 4 image containers per page. An image container is at most 288×144.
- Inputs: press, double press, swipe up, swipe down, long press and release, from the temple or the R1 ring. Ring and temple events are distinguishable.
- Tap then long press belongs to the OS menu. Do not use that sequence.
- No speaker and no background alerts. The app is a session tool: the trader opens it at the start of a session and leaves it on.
- Android may suspend the WebView. All state lives on the backend; the client reconnects and redraws.
- Update with `textContainerUpgrade`, debounced to about 120 ms. Push at most 1–2 updates per second, not every tick.

A shared safety design applies to all six ideas:

- The backend holds a trade-only or demo-only key. It never holds a withdrawal-capable key or a seed.
- The backend hard-codes the testnet or demo base URL and refuses to start if pointed at mainnet.
- Every write shows a preview and needs a distinct confirm gesture. Voice never executes by itself.
- Server-side caps on size, leverage and orders per minute.
- A "TESTNET" or "DEMO" tag is always on screen.

---

## Idea 1: LiqLine (Hyperliquid risk HUD with voice flatten)

**Track 02.**

**Pitch.** The one number a perps trader checks compulsively is how far price is from liquidation. LiqLine keeps that number, plus account risk, in view all session, and closes everything on a spoken "flatten" plus a ring confirm.

**Glance screen.**

```
+--------------------------------------------------------+
| HL TESTNET        EQ 1,042.10   uPnL +38.20   MARG 41% |
+--------------------------------------------------------+
| ETH  LONG 5x   0.80     3,412.5    +21.40              |
|   LIQ 2,980.1   -12.7%  [##########------]             |
| BTC  SHORT 3x  0.02    97,210      +16.80              |
|   LIQ 118,400   +21.8%  [##############--]             |
+--------------------------------------------------------+
| tap: orders   hold: voice   swipe: next position       |
+--------------------------------------------------------+
```

- Top container: equity, unrealised PnL, margin used.
- Middle container: one block per position, sorted by smallest liquidation distance. The bar is drawn with text characters.
- When any position is within a set distance (say 5%), the header changes to `!! ETH 4.1% TO LIQ` at full brightness.
- Bottom container: gesture hints.

**Read → write.**
- Hold and say "flatten" (or "close ETH", "cancel all", "halve BTC").
- The screen shows the exact orders: `CLOSE 2 POSITIONS, CANCEL 3 ORDERS, EST PnL +38.20`.
- Double press on the ring confirms. Any other input cancels. It times out after 8 seconds.

**APIs.**
- `POST /info` with `clearinghouseState` (positions, liquidation price, margin), `openOrders`, `allMids`.
- `POST /exchange` for reduce-only market orders and cancels, signed by the agent key.
- WebSocket `webData2` or `userEvents` for pushes. From memory, the testnet stream is `wss://api.hyperliquid-testnet.xyz/ws`; confirm on day 1.
- STT: Deepgram or Whisper on the backend. The command grammar is tiny, so match keywords first and use an LLM only as a fallback.

**Safety.**
- Pairing happens on a web page: the user connects their wallet and signs `approveAgent` once. The backend keeps only the agent key.
- The agent cannot withdraw, verified above.
- Flatten only sends reduce-only orders, so it cannot open exposure.

**Why it beats the tickers.** They show the market's price. This shows the user's own risk and lets them act on it.

**7-day risks.**
- Faucet gating: fund before kickoff.
- Testnet prices and liquidity differ from mainnet, so market closes may slip oddly. Use IOC limit orders with a slippage cap.
- STT latency: target under 2 seconds from end of speech to preview.
- Scope is small. This is a 3-day build, which leaves room to merge it with idea 2.

---

## Idea 2: AlphaTap (Telegram signal to one-tap testnet order)

**Tracks 01 + 02. Eligible for Best Telegram integration.**

**Pitch.** Alpha lives in Telegram, and by the time a trader has read the call, opened the exchange and typed the order, the entry is gone. AlphaTap reads the call, parses it into a structured order, and puts it one tap from execution.

**Glance screen.**

```
+--------------------------------------------------------+
| SIGNAL  @perp_alpha   14s ago              HL TESTNET  |
+--------------------------------------------------------+
| "ETH long here 3410-3420, sl 3360, tp 3520/3600 5x"    |
+--------------------------------------------------------+
| LONG ETH  5x   LIMIT 3,415   SIZE 0.58 (1% risk)       |
| SL 3,360 (-1.6%)   TP 3,520 / 3,600    R:R 1.9         |
| NOW 3,418.2  in entry zone       PARSE CONF high       |
+--------------------------------------------------------+
| tap: place   swipe: next signal   hold: edit by voice  |
+--------------------------------------------------------+
```

- Line 2 is the raw message, so the trader can check the parse against the source.
- Size is computed from the user's risk setting and the stop distance, not taken from the message.
- If price has left the entry zone, the card says `STALE: 1.2% past entry` and tap is disabled.

**Read → write.**
- Tap, then a 2-second `PLACING… press to cancel` window, then the order goes out with stop and take-profit attached.
- Hold and say "half size" or "stop 3340" to edit before placing.
- After the fill, a second tap posts a receipt to the user's Telegram group through the bot. That is a write on both tracks.

**APIs.**
- Hyperliquid testnet as in idea 1, with trigger orders for stop and take-profit.
- An LLM with a strict JSON schema (side, asset, entry range, stop, targets, leverage) and a rule to return null when a field is absent.
- Telegram ingestion, two paths:
  - **Bot API (default, low risk).** The user forwards messages to the bot, or adds the bot as admin to a channel they control. Verified: bots only receive posts from channels they belong to. A demo channel that the team owns works cleanly.
  - **MTProto user session (GramJS, opt-in).** Reads any channel the user already follows. It needs the user's `api_id`, `api_hash` and a login code, and the session string is as sensitive as a password. I could not verify Telegram's terms on this; treat it as a stretch feature and encrypt the session at rest.
- Note: bots cannot see messages from other bots, so signal channels that are fed by a bot into a group will not reach a Bot API listener in that group. Channel posts are fine.

**Safety.**
- The LLM proposes; it never executes. Every order needs a tap.
- Server-side validation: asset must exist, stop must be on the correct side, leverage capped, size capped, entry within a band of the current price.
- Low parse confidence shows the card as read-only.
- Treat channel text as untrusted input. It is only ever parsed into the schema; it cannot change settings or trigger actions.

**Why it beats the tickers.** Edgeflare shows signals. This closes the loop from signal to position in one tap, on a real venue, with risk-based sizing.

**7-day risks.**
- Parse quality on messy calls (images, slang, multi-message calls). Scope to text and show the raw message.
- The MTProto path can eat two days. Ship the Bot API path first.
- Demo credibility: use a real channel with real historical-style calls, not a scripted one that only posts perfect messages.

---

## Idea 3: Tripwire (Polymarket odds moves with a one-tap hedge)

**Track 02 (Polymarket + Hyperliquid in one flow).**

**Pitch.** Prediction-market odds reprice on news before most traders see the headline. Tripwire watches a handful of markets, flags a sharp move, and offers a pre-set hedge on Hyperliquid testnet.

**Glance screen.**

```
+--------------------------------------------------------+
| TRIPWIRE                          3 markets   12:41:07 |
+--------------------------------------------------------+
| !! Fed cuts in Dec?        YES 71c   +9c in 4 min      |
|    vol 5m $182k   spread 1c                            |
|    Fed holds rates Jan?    YES 38c   -1c               |
|    BTC above 100k Dec 31?  YES 44c   +0c               |
+--------------------------------------------------------+
| PLAYBOOK: Fed cut odds up -> LONG BTC 0.01 @ 3x        |
+--------------------------------------------------------+
| tap: arm hedge   swipe: markets   hold: "watch ..."    |
+--------------------------------------------------------+
```

- The moving market jumps to the top with the size and speed of the move.
- The playbook line is a rule the user set up beforehand on the phone: market, direction, threshold, and the hedge order.

**Read → write.**
- Tap arms the hedge and shows the order preview; double press places it on Hyperliquid testnet.
- Hold and say "watch Fed December" to add a market by voice search.
- Optional: tap posts the odds move to a Telegram group.

**APIs.**
- Polymarket Gamma API (`https://gamma-api.polymarket.com`) for market search and metadata, and CLOB read endpoints for prices and books. Verified as no-auth.
- Polymarket's market WebSocket for live prices if it works on day 1; otherwise poll every few seconds for a short watchlist.
- Hyperliquid testnet for the hedge, as in idea 1.

**Safety.**
- Polymarket is read-only: no keys, no orders, no geoblock exposure.
- The hedge leg uses the same trade-only testnet agent as idea 1.
- Playbooks are fixed-size orders set in advance, so nothing is improvised under pressure.

**Why it beats the tickers.** It shows a different kind of information (probabilities reacting to events) and attaches an action to it. No existing app touches Polymarket.

**7-day risks.**
- The write happens on Hyperliquid, not Polymarket. A judge could read that as a read-only Polymarket app. Say plainly in the README why: no public testnet was found.
- Linking the move to "the news" is hard to do honestly. Show the move and its speed; do not claim a cause unless a headline source is wired in.
- Nothing may move during a 3-minute demo. Add a replay mode that uses recorded real data, and label it as a replay.

---

## Idea 4: Kill Switch (cross-exchange risk deck)

**Track 03 (Bybit + Binance + OKX).**

**Pitch.** Traders split positions across venues and lose track of their net exposure. Kill Switch shows one net figure across three exchanges and cancels or closes everything in one confirmed action.

**Glance screen.**

```
+--------------------------------------------------------+
| NET  BTC +0.31   ETH -2.4      DEMO      uPnL +412     |
+--------------------------------------------------------+
| BYBIT    EQ 10,240   BTC +0.20  ETH -1.0   LIQ 18%     |
| BINANCE  EQ  3,005   BTC +0.11             LIQ 31%     |
| OKX      EQ  5,110             ETH -1.4    LIQ  9% !!  |
+--------------------------------------------------------+
| OPEN ORDERS 7    WORST: OKX ETH 9% to liq              |
+--------------------------------------------------------+
| tap: venue detail   hold: voice   2x ring: kill menu   |
+--------------------------------------------------------+
```

**Read → write.**
- "Cancel all" removes open orders on every venue.
- "Flatten OKX" or "flatten everything" sends reduce-only market closes.
- Preview lists the count per venue; double press on the ring confirms.

**APIs.**
- Bybit demo: `https://api-demo.bybit.com`, v5 position, order and wallet endpoints, private stream on `wss://stream-demo.bybit.com`. Verified.
- Binance USDS-M futures: `https://demo-fapi.binance.com`. Verified.
- OKX demo: live REST host plus `x-simulated-trading: 1` and a demo key. Confirm on day 1.
- CCXT covers all three and saves normalisation work.

**Safety.**
- Demo keys only. Each exchange's demo environment is a separate account with fake funds.
- Keys are created without withdrawal permission and stored encrypted on the backend.
- All closes are reduce-only.

**Why it beats the tickers.** Net exposure across venues is something no exchange's own app shows, and no Even Hub app reads positions at all.

**7-day risks.**
- Three integrations with three auth schemes and three symbol formats. Budget a day each, or cut to two venues.
- Partial failure: one venue closes and another errors. The result screen must show per-venue status.
- It is a defensive tool, so the demo is less exciting than idea 2.

---

## Idea 5: RiskFirst (voice bracket orders on Bybit demo)

**Track 03.**

**Pitch.** Good traders size by risk: "risk 1% with the stop here". Exchange order forms ask for quantity instead, so people guess. RiskFirst takes a spoken thesis, computes the size, and places a full bracket order.

**Glance screen.**

```
+--------------------------------------------------------+
| BYBIT DEMO        EQ 10,240        RISK/TRADE 1.0%     |
+--------------------------------------------------------+
| heard: "long sol, stop one forty two, target one sixty"|
+--------------------------------------------------------+
| LONG SOLUSDT  MKT ~148.30                              |
| STOP 142.00 (-4.2%)   TP 160.00 (+7.9%)   R:R 1.9      |
| RISK $102   ->  QTY 16.2 SOL   LEV 2.4x eff            |
+--------------------------------------------------------+
| tap: place   hold: re-speak   swipe: adjust risk       |
+--------------------------------------------------------+
```

**Read → write.**
- Hold, speak, release. The card appears with the computed quantity.
- Swipe changes risk per trade in steps (0.5%, 1%, 2%).
- Tap places the market order with stop and take-profit attached.
- Afterwards the home screen is the open trade: distance to stop, distance to target, current R multiple.

**APIs.**
- Bybit demo `POST /v5/order/create` with `takeProfit` and `stopLoss` fields; `/v5/position/list`; `/v5/account/wallet-balance`.
- Public mainnet ticker stream for prices.
- STT plus an LLM with a strict schema. Number parsing is the hard part ("one forty two" vs "1.42").

**Safety.**
- Demo account only.
- The size formula is deterministic code, not the LLM.
- A daily loss limit locks new entries; only closes work after it trips.

**Why it beats the tickers.** It replaces the order form, which is the slowest part of trading, and enforces risk discipline as a side effect.

**7-day risks.**
- Spoken numbers and tickers are error-prone. Always echo what was heard, and restrict symbols to a watchlist.
- Single venue, so it reads as narrower than idea 4.
- Overlaps with idea 2's sizing logic; the two share most of the code if the venue is swapped.

---

## Idea 6: GramGlance (TON payments heads-up)

**Track 02 (Gram Wallet), optional Telegram combo.**

**Pitch.** Telegram is shipping a native Gram wallet to its whole user base. GramGlance shows incoming payments and balances for the user's TON address, and drafts a transfer by voice that the user approves in their own wallet.

**Glance screen.**

```
+--------------------------------------------------------+
| GRAM  TESTNET      UQB4…x9Qa        BAL 412.50 GRAM    |
+--------------------------------------------------------+
| IN   +25.00 GRAM   from UQCk…3f   2 min   "invoice 14" |
| IN   +120 USDT     from UQAa…9c   1 h                  |
| OUT  -3.20 GRAM    to   UQDd…71   3 h                  |
+--------------------------------------------------------+
| DRAFT: send 10 GRAM to "Arun"  -> approve on phone     |
+--------------------------------------------------------+
| tap: details   hold: "send ..."   swipe: history       |
+--------------------------------------------------------+
```

**Read → write.**
- Hold and say "send ten gram to Arun". The app resolves the name from a saved address book and shows the draft.
- Tap sends a TON Connect transaction request. The user approves it in the wallet on their phone.
- With the Telegram combo: a bot message "pay me 10" in a chat becomes a draft on the glasses.

**APIs.**
- toncenter (`https://testnet.toncenter.com`) or TonAPI for balance and transaction history by address. Read-only, no wallet key.
- TON Connect for the write. TON docs list a testnet chain id of `-3` and a public bridge at `https://connect.ton.org/bridge`.
- No public Gram Wallet API was found. The integration is "any TON Connect wallet, demonstrated with Gram Wallet".

**Safety.**
- Strongest non-custodial story of the six: the app never holds a key, and every transfer is signed in the user's wallet.
- Recipients come only from the saved address book, so a misheard name cannot produce a new address.

**Why it beats the tickers.** It is wallet activity, not prices, and it targets the sponsor's home ecosystem: TVM Ventures is named after the TON Virtual Machine.

**7-day risks.**
- Whether Gram Wallet supports testnet and TON Connect from an embedded WebView is **unverified**. Test in the first hour; if it fails, this idea is read-only.
- The final approval happens on the phone, which weakens the "act in seconds on the glasses" score.
- Payments are less of a glance-and-act need than trading risk.

---

## Ranking

| # | Idea | Tracks | Read & write | Build risk | Prize fit |
|---|---|---|---|---|---|
| 2 | AlphaTap | 01 + 02 | Strong | Medium | Track 02, Telegram $1,000, Grand |
| 1 | LiqLine | 02 | Strong | Low | Track 02 |
| 3 | Tripwire | 02 | Medium (write is on Hyperliquid) | Medium | Track 02 |
| 5 | RiskFirst | 03 | Strong | Low–medium | Track 03 |
| 4 | Kill Switch | 03 | Strong | Medium–high | Track 03 |
| 6 | GramGlance | 02 (+01) | Weak–medium | High (unverified wallet support) | Sponsor affinity |

Recommended build: ideas 1 and 2 as one app. LiqLine is the home screen and the safety net; AlphaTap is the entry flow. They share the Hyperliquid client, the pairing flow, the STT pipeline and the confirm pattern. Tripwire's Polymarket watch can be added as a second signal source on day 6 if time allows.

Ideas I would drop:
- Anything on **Coinbase** that writes: the sandbox is static mocks.
- Anything on **IBKR**: the local gateway and browser login will not survive a judge's setup attempt.
- A **Polymarket order** flow: no public testnet found, and real orders break the rules.

## Day-1 checks

1. Claim Hyperliquid testnet USDC with an address that has a mainnet deposit.
2. Sign `approveAgent` on testnet and place one order from the backend.
3. Confirm the Hyperliquid testnet and Polymarket WebSocket URLs.
4. Add a bot as admin to a test channel and confirm `channel_post` updates arrive.
5. If doing idea 6: test TON Connect with Gram Wallet on testnet from inside the Even app WebView.

## Sources

- Hyperliquid API base URLs: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api
- Hyperliquid nonces and API wallets: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/nonces-and-api-wallets
- Hyperliquid testnet faucet: https://hyperliquid.gitbook.io/hyperliquid-docs/onboarding/testnet-faucet
- approveAgent reference (agents cannot withdraw): https://docs.chainstack.com/reference/hyperliquid-exchange-approve-agent
- Polymarket API introduction: https://docs.polymarket.com/api-reference/introduction
- Polymarket geoblock: https://docs.polymarket.com/api-reference/geoblock
- Bybit demo trading: https://bybit-exchange.github.io/docs/v5/demo
- Binance USDS-M futures general info: https://developers.binance.com/docs/derivatives/usds-margined-futures/general-info
- Binance spot demo mode: https://developers.binance.com/docs/binance-spot-api-docs/demo-mode/general-info
- OKX API FAQ (demo keys and header): https://www.okx.com/es-la/help/api-faq-eea
- Coinbase Advanced Trade sandbox: https://docs.cdp.coinbase.com/coinbase-app/advanced-trade-apis/sandbox
- IBKR paper account and gateway: https://www.interactivebrokers.com/docs/web-api/authentication/paper
- Trust Wallet Agent Kit: https://trustwallet.com/blog/announcements/introducing-the-trust-wallet-agent-kit-twak-your-ai-agent-can-now-act-on-crypto
- Gram Wallet announcement coverage: https://cointelegraph.com/news/telegram-launch-native-self-custody-gram-wallet-for-over-1-billion-users-durov
- TON Connect docs: https://docs.ton.org/applications/ton-connect/faq
- Telegram bots FAQ: https://core.telegram.org/bots/faq
