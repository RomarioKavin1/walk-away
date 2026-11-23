# R1: Contrarian Interaction & AI Systems Engineer

Council round 1, written 2026-11-22. Sources: `HACKATHON.md`, `research/catalogue.txt` (441 apps), `research/evenhub-docs.md`, plus web checks listed at the end.

Labels used throughout:
- **Docs-confirmed**: I read it in `evenhub-docs.md`.
- **Web-checked**: I read it on the vendor's page or a search summary this session.
- **From memory**: I did not verify it this session. Check before relying on it.

## 0. Position

The obvious build is "voice agent on glasses" or "Telegram viewer with a reply button". The catalogue already has about 15 agent clients (OcuClaw, IRIS, Agent Home, three OpenClaw variants, three Hermes apps, AI Chat, Voice Bridge, AISVI) and 4 Telegram clients (G2 Telegram Viewer, G2Telegram, Talks, TeleGlance), plus Chesly, Discord Lens, two Slack readers, and SlyOS ("Send the reply with your ring").

Three things the catalogue does **not** have:
- Any Polymarket or Hyperliquid app. Crypto entries are all tickers and charts (Candles, Crypto HUD, Crypto Ticker, Nexcore, Edgeflare signals).
- Any exchange app that places an order. BTC Market Simulator is a toy; the rest are read-only.
- Any app where the unit on screen is a **decision** the AI has already prepared, instead of a feed the user must read.

My argument: the 20% "Read and write" weight is won by moving all the thinking before the glance. The glasses should show a finished proposal and take one gesture. Dictation is the failure mode, and so is browsing.

## 1. Platform facts that unlock or kill ideas

| Fact | Status | Consequence |
|---|---|---|
| Plugins are foreground-only. No push, no network while backgrounded, no haptics, no audio out. | Docs-confirmed (FAQ) | "Alert me when X" only works while the app is on screen. Every idea must be either a HUD worth leaving open or a 5-second open-act-close visit. Do not pitch background alerts. |
| The simulator returns `imuData: null` and hardcodes `eventSource` to the right temple. | Docs-confirmed (simulator 0.6.1 changelog; no later entry reverses it) | Nod/shake and ring-vs-temple routing cannot be shown in a simulator demo video. They need a real G2 and R1. Treat both as enhancements, never the only path. |
| IMU units are "TBD" and `ImuReportPace` values are "protocol pacing codes, not literal Hz". | Docs-confirmed | A nod classifier must be calibrated empirically on hardware. Budget half a day, and only if hardware is in hand. |
| Contextual menu items change only on `createStartUpPageContainer` / `rebuildPageContainer`, max 10 items, 32 UTF-8 bytes each. | Docs-confirmed | AI-suggested replies fit as menu labels only if they are under about 16 characters. Each new suggestion set costs a full page rebuild. |
| Opening the menu is tap then long press, then scroll, then click. | Docs-confirmed | The menu is 3+ gestures. It is a secondary palette, not the "one tap" path. |
| Long press arrives as a start and a release event on `sysEvent`, regardless of capture container. Scriptable in simulator 0.9.1+. | Docs-confirmed | Hold-to-talk and hold-to-confirm are both demoable in the simulator. This is the strongest novel primitive available without hardware. |
| `textColor` 0–4 is per text container and can change through `textContainerUpgrade` without a rebuild. | Docs-confirmed | Brightness can animate cheaply. Level 0 "may render effectively invisible"; simulator brightness is not photometrically matched. |
| `AudioEvent` carries `direction` and `speakerRole` (`self` / `other` / `unknown`) since SDK 0.0.14. | Docs-confirmed (changelog only) | Wearer speech can be separated from other people's. It is "an app-side algorithm" with "no firmware identity guarantee", and the phone mic returns `unknown`. |
| Text limits: 1,000 chars on create/rebuild, 2,000 on upgrade, about 400–500 visible per full screen. Lists: 20 items × 64 chars, no in-place update. | Docs-confirmed | One decision card fits comfortably. Thread reading does not. |
| Network needs the `app.json` whitelist **and** CORS. WebSockets are allowed but drop on Android suspend. | Docs-confirmed | One whitelisted origin: our backend. All third-party APIs are called server-side. |

## 2. Eight underused interaction primitives

| # | Primitive | Docs status | Notes |
|---|---|---|---|
| 1 | **Hold-to-talk**: long press starts mic, release commits the utterance | Confirmed. `LONG_PRESS_EVENT` (9) and `LONG_PRESS_RELEASE_EVENT` (10), SDK 0.0.14+ | Release gives an exact end-of-speech marker, so no VAD or wake word is needed. Removes the endpointing delay that makes voice feel slow. |
| 2 | **Hold-to-sign**: press duration as a consent gradient | Confirmed. The docs' own example measures `Date.now() - pressStartedAt` and calls `showChargingIndicator()` | Tap for low-stakes actions, a 1.5 s hold with a filling bar for money. Releasing early cancels. Nothing in the catalogue advertises this. |
| 3 | **Ring vs temple routing**: R1 = approve, temple = navigate | Confirmed in the Device API ("distinguishable by source"). Not testable in the simulator | Gives a pocket-level silent approve. Must degrade to temple-only. |
| 4 | **IMU nod / shake** as yes / no | Partly. Raw x/y/z stream is confirmed; units undocumented; simulator sends null | "Nod Runner" in the catalogue shows it is feasible on hardware. No productivity app uses it. |
| 5 | **Contextual menu as an AI-generated action palette** | Confirmed, with the rebuild and 32-byte limits above | The OS renders it "without waking your WebView". Best for verbs the page cannot reach: "Close all", "Mute chat 1h", "Snooze". |
| 6 | **Brightness as a data channel**: 5 `textColor` levels | Confirmed, per container, updatable in place | Uses: urgency, AI confidence, distance to liquidation, and **decay-to-decline** (a proposal dims 4→1 over 20 s and then expires, so ignoring it is the "no"). |
| 7 | **Self-speech gating** with `speakerRole` | Confirmed in the changelog only; reliability unknown | Act only on the wearer's words. This is also a privacy argument for the 20% safety criterion. |
| 8 | **Zero-input triggers**: wearing detection, launch source (`appMenu` vs `glassesMenu`), location | Confirmed (FAQ: "Wearing-detection events fire on put-on / take-off"; SDK 0.0.8 launch source; Location API) | Put-on can start a briefing. Launching from the glasses menu can skip straight to the top card. |

Two smaller ones worth knowing:
- **Swipe as a verb.** Swipes reach a text container as `SCROLL_TOP_EVENT` / `SCROLL_BOTTOM_EVENT`, described as "swipe up / scroll reaches top boundary". If the capture container overflows, the firmware scrolls it first. Keep the capture container short so every swipe is an app event.
- **`zOrderIndex` overlays.** A confirm sheet can float over the card without tearing the page down. It is all-or-nothing per page.

## 3. Six ideas

### Idea 1: Clutch — Telegram as a deck of decisions

**Tracks:** Messaging (Telegram). Eligible for Best Telegram integration.

**Pitch.** You do not read Telegram on glasses. A server-side session watches your account, keeps only the messages where someone is waiting on you, and pre-writes the reply in your voice. The glasses show one card: who, the gist in one line, and the draft. You send it with one tap.

**Loop.**
1. Backend receives a new DM or mention. A classifier drops anything that does not need you.
2. The LLM writes a gist of at most 60 characters and three drafts (yes / no / defer), using your last 200 sent messages as style reference. This happens before you look.
3. Glasses card: `Priya · 4m` / gist / the top draft. Card brightness is 4 for "blocking someone", 2 for "can wait".
4. **Tap** sends the draft. **Swipe up** cycles to the next draft. **Swipe down** skips the card.
5. **Hold** and say a steer of a few words ("no, next week instead"). Release. The draft is rewritten in about 1.5 s and the tap sends it.
6. Contextual menu: `React 👍` is not possible as a label glyph if the font lacks it, so use `React: thumbs up`, `Mute 1h`, `Mark read`. A reaction is the cheapest possible write and is a real MTProto action.

**Architecture.**
- Phone WebView (Vite + TS): renders cards, forwards events, streams PCM during hold over one WebSocket to the backend.
- Backend (Node): a long-lived MTProto user session per user; streaming STT; LLM calls; a card queue persisted in Postgres or SQLite.
- Telegram: user account through MTProto. GramJS is **archived** and its docs recommend the fork `teleproto` (web-checked). Login is phone number → code → optional 2FA password, done on the phone-side page of the app; the resulting `StringSession` is stored encrypted server-side.
- Alternative path: Telegram **connected business bots** on the Bot API. The bot receives the user's private-chat messages and can send as the user. Telegram's MTProto page says "Connecting a business bot does not require Telegram Premium", but `account.updateConnectedBot` lists a `PREMIUM_ACCOUNT_REQUIRED` error (web-checked; the two conflict). This path avoids holding a user session at all, which is a much better safety story.

**Hardest risk.** Holding a full Telegram user session on a server. It is both a ban risk (new `api_id`, datacenter IP) and a judging risk on "safety".
**Day-1 derisk.** In the first two hours, connect a business bot to your own account and confirm whether Premium is required and whether group mentions are covered (I believe business connections cover private chats only; from memory). If it works, use it for DMs and drop MTProto. If not, log in with `teleproto` from a residential IP and keep the session to one account.

**Why it is not a clone.** The four Telegram apps are viewers with a compose step. SlyOS sends with the ring but its listing says nothing about pre-drafting. Here the reading step is deleted, and the steer is three spoken words, not a dictated message.

**Honest weakness.** It is the most crowded category. It wins only if time-to-send is visibly under 3 seconds in the video.

### Idea 2: Hold-to-Sign — a spoken Hyperliquid order ticket

**Tracks:** Crypto & DeFi (Hyperliquid).

**Pitch.** Say the trade, read the ticket, hold to sign. The glasses show what the order will do to you (margin used, liquidation price, distance to liquidation) before you commit, and the confirmation gesture scales with the size of the risk.

**Loop.**
1. **Hold** and say "long ETH two x, five hundred dollars, stop three percent". Release.
2. Backend STT → LLM with a strict JSON schema → order object. Anything ambiguous comes back as a one-line question, not a guess.
3. Glasses ticket, four lines: `LONG ETH 2x · $500` / `entry ~3,412 · stop 3,310` / `liq 1,790 (-47%)` / `HOLD 1.5s TO SIGN`.
4. **Hold**: a bar made of block characters fills through `textContainerUpgrade`. Release early cancels. Full hold submits.
5. The fill comes back on the user WebSocket: `FILLED 0.146 ETH @ 3,412.5`.
6. Resting state is a position HUD. Each position line's brightness tracks distance to liquidation (far = 1, near = 4).
7. Contextual menu on the HUD: `Close all`, `Halve position`, `Stop to breakeven`. Each opens the same hold-to-sign sheet.

**Architecture.**
- WebView: ticket and HUD rendering, hold timer, PCM streaming.
- Backend: STT, intent parser, order builder, Hyperliquid client (`@nktkas/hyperliquid` or the official SDK), one WebSocket to Hyperliquid per user for fills and positions.
- Signing: the user approves an **API (agent) wallet** once from their own wallet on a companion web page. Hyperliquid's docs say "API wallets are only used to sign" (web-checked). Third-party docs (Chainstack) state agents cannot withdraw (web-checked, not from Hyperliquid's own page). The agent key is generated in the user's browser and sent to the backend only for testnet in this build; the README should say so plainly.
- Network: Hyperliquid testnet only, which satisfies the "testnet" rule.

**Hardest risk.** Numbers through STT. "Fifteen" and "fifty" are one phoneme apart, and that is the difference between a trade and an incident.
**Day-1 derisk.** Record 30 spoken orders through the simulator mic path that already works. Run them through the STT → schema pipeline and count field-level errors. Then add the two guards regardless of the result: the ticket always shows notional in dollars, and any order above a user-set cap needs a second hold. Also on day 1: fund a testnet account. I recall the testnet faucet requires a prior mainnet deposit from the same address (from memory); find out before Monday afternoon.

**Why it is not a clone.** Zero Hyperliquid apps exist in the catalogue. Every crypto entry is a price display. This is the first one where the glasses change a position, and the confirmation gesture is designed for money.

### Idea 3: Tape → Ticket — Telegram alpha mapped to a market, one hold to act

**Tracks:** Messaging (Telegram) + Crypto & DeFi (Polymarket, Hyperliquid). One flow connects them. Eligible for Best Telegram integration.

**Pitch.** Crypto traders already get their news from Telegram channels. The gap between reading a headline and finding the right market is where the edge dies. This app reads your channels, finds the market that prices the claim, and shows both on one card with the current odds and the move since the post.

**Loop.**
1. Backend watches the Telegram channels you chose.
2. For each post, the LLM extracts a claim ("Fed signals December cut") or returns nothing. Most posts return nothing.
3. A matcher searches Polymarket's public market data for the closest market and checks Hyperliquid for a directly affected perp.
4. Glasses card: `@macro_wire · 40s ago` / claim / `PM "Fed cut in Dec" YES 62¢ (+8¢ since post)` / `ETH-PERP +0.9%`.
5. **Tap** adds it to the watch strip at the bottom of the HUD. **Swipe down** dismisses it. **Hold to sign** opens a pre-sized ticket: a Polymarket paper position filled against the live order book, or a Hyperliquid testnet order through Idea 2's signer.
6. **Hold-to-talk** on a card: "forward to desk chat". The post plus the market line is sent to a Telegram group you named. That is the Telegram write.

**Architecture.**
- WebView: card renderer, watch strip (a second text container), hold timer.
- Backend: Telegram ingest (user session through `teleproto`, read-only on channels plus send to one chat), claim extractor, market matcher (embeddings over open Polymarket markets, refreshed every few minutes), paper ledger, Hyperliquid testnet client.
- Polymarket: read-only. I found no Polymarket testnet (web-checked: search returned nothing). The hackathon rules allow "paper trading or read-only", so fills are simulated by walking the real order book. A third-party document gives the public market WebSocket as `wss://ws-subscriptions-clob.polymarket.com/ws/market` with no auth (web-checked, not from the official page). Real order placement is also geoblocked by country, with a public check at `polymarket.com/api/geoblock` (web-checked), which is a second reason to stay read-only.

**Hardest risk.** Match precision. If one card in three pairs a headline with the wrong market, the product is noise.
**Day-1 derisk.** Before writing any glasses code: export 200 real posts from three channels, run the extractor and matcher offline, and hand-grade the pairs. Ship only if precision is at or above about 80% at a confidence threshold that still yields a few cards per hour. If it is lower, narrow to one domain (macro or elections) where markets are few and well named.

**Why it is not a clone.** No catalogue app joins two services. Edgeflare pushes its own signals; the Telegram apps show messages. Nothing takes the user's own sources and attaches a tradeable price. The paper ledger uses real books, so it meets "real data, not mocks".

**Scope warning.** This is the largest build of the six. It shares the signer, ticket and hold gesture with Idea 2, so build Idea 2 first and add this on top from day 4.

### Idea 4: Promise Catcher — your own spoken commitments become Workspace drafts

**Tracks:** AI Assistants & Work (Google Workspace, with Claude or OpenRouter as the model).

**Pitch.** In a conversation you say "I'll send you the deck by Friday". Ten minutes later you have forgotten. The glasses catch commitments made in **your** voice only, draft the calendar hold or follow-up email, and show a dim one-line chip. One tap keeps it. Ignoring it lets it fade.

**Loop.**
1. The app runs as a quiet HUD during a meeting. The mic streams continuously.
2. Frames tagged `speakerRole: self` go to STT. Frames tagged `other` are dropped on the phone and never leave it.
3. The LLM watches the rolling transcript for commitments with an object and a time.
4. A chip appears at brightness 4: `→ Email Priya: deck by Fri`. It dims one level every 5 seconds.
5. **Tap** keeps it: a Gmail draft and a Calendar hold are created. **No action** for 20 seconds means declined; the chip disappears.
6. **Hold-to-talk** corrects it: "Thursday, not Friday".
7. After the meeting, the phone page lists what was kept, with links to the drafts.

**Architecture.**
- WebView: chip HUD with two or three text containers, brightness timer, PCM streaming with the `speakerRole` filter applied client-side.
- Backend: streaming STT, commitment detector, Google API client.
- Google auth: sign-in does not work inside the WebView (per `HACKATHON.md`), so use a pairing code and a separate login page. Keep the OAuth client in Testing status: up to 100 test users, and authorisations expire after 7 days (web-checked), which is fine for a hackathon. Request the narrowest scopes: creating drafts and creating events, not reading mail.

**Hardest risk.** `speakerRole` is documented in one changelog entry, comes from "an app-side algorithm", and is probably `unknown` in the simulator. If it is unreliable, the privacy claim and the whole filter collapse.
**Day-1 derisk.** On real hardware, log `speakerRole` and `direction` for five minutes of two-person conversation and compute accuracy. Without hardware, or if accuracy is poor, fall back to explicit capture: hold-to-talk and say the promise. That fallback still works and still demos, but it is a much more ordinary app.

**Why it is not a clone.** AI Second Brain and Meeting Map capture whole meetings. Meeting Notes transcribes everything. This transcribes only the wearer, extracts only obligations, and writes to Workspace with one tap. Decay-to-decline is an interaction none of them use.

**Honest weakness.** It depends on hardware nobody on the team may have, and continuous STT costs money per meeting hour.

### Idea 5: Chat-to-Pay — a payment request in Telegram becomes a hold-to-sign transfer

**Tracks:** Messaging (Telegram) + Crypto & DeFi (Gram Wallet). Eligible for Best Telegram integration.

**Pitch.** A friend messages "can you send me the 12 for dinner?". The glasses show `Pay Arjun 12 USDT? HOLD TO SIGN`. You hold, it sends on testnet, and a receipt is posted back into the chat.

**Loop.**
1. Backend detects a payment request in a DM and resolves the payee's address from a saved contact map or an address in the chat.
2. Glasses card: payee, amount, asset, network (`TESTNET`), and your balance after the payment.
3. **Hold to sign.** Release early cancels.
4. The transfer is broadcast. The transaction link is sent to the chat as a reply.
5. **Hold-to-talk** edits before signing: "make it fifteen".

**Architecture.**
- WebView, backend, STT and LLM as in Idea 1.
- Chain: TON testnet. Context: Toncoin was renamed Gram in June 2026, and Telegram announced a native non-custodial Gram wallet in July 2026; a standalone Gram Wallet app exists (web-checked from news coverage). I found no developer documentation for a Gram Wallet API this session.
- Signing: the standard route is TON Connect, which hands the signature to the wallet app on the phone. That breaks the "never touch the phone" promise. The alternative is a capped testnet-only key held in the WebView's local storage.

**Hardest risk.** "Gram Wallet integration" has no defined meaning yet. If the judges expect the Gram Wallet app itself in the loop, a TON testnet transfer may not count for the track.
**Day-1 derisk.** Ask at the kickoff briefing what qualifies as a Gram Wallet integration and whether a developer API exists. Decide go or no-go on the answer. Do not write code for this idea before then.

**Why it is not a clone.** The only wallet-like catalogue entry is Fone Protocol's balance tracker. Nothing initiates a transfer, and nothing links a chat message to a payment.

**Strategic note (inference).** TVM Ventures co-organises, and "TVM" matches the TON Virtual Machine. A Telegram-plus-Gram flow is probably the closest fit to what the sponsors want to see. That is my guess from the name, not something stated in the brief.

### Idea 6: Armed Stops — mental stop-losses that fire on one press

**Tracks:** Exchanges & Stocks (Bybit or Binance testnet).

**Pitch.** Traders avoid resting stop orders because they get swept, and then fail to act on mental stops. This is the middle path: you arm an intent by voice, the server watches the price, and when the level breaks the glasses show the pre-built order. One hold fires it. No hold, no order.

**Loop.**
1. **Hold-to-talk**: "if BTC loses sixty thousand, sell half". Release.
2. Glasses read back the rule: `ARMED: BTC < 60,000 → SELL 50% (0.21 BTC)`. **Tap** confirms the arming.
3. HUD shows armed rules. Brightness rises as price approaches the trigger.
4. On trigger, the card takes the whole screen at brightness 4 with a 30-second countdown: `BTC 59,940 · SELL 0.21 MKT · HOLD TO FIRE`.
5. **Hold** fires the market order on testnet. Letting the countdown run out stands down and logs "not taken".
6. A weekly review on the phone page shows what each skipped stop would have saved or cost.

**Architecture.**
- WebView: rule list, trigger card, hold timer.
- Backend: rule store, exchange WebSocket price feed, order client with API keys kept server-side (trade permission only, no withdrawal permission).
- Exchange: Binance Spot testnet or Bybit testnet (both from memory; I did not re-check endpoints or key issuance this session). IBKR is a poor choice for a week: its Client Portal API needs a locally running gateway with an interactive login (from memory).

**Hardest risk.** The foreground-only rule. The trigger card appears only if the app is on screen at that moment. A stop that fails silently when you switch to another app is worse than no stop.
**Day-1 derisk.** Decide the product honestly on day 1: it is a "session guard" you leave open while you are away from the desk. Show an explicit `WATCHING` / `NOT WATCHING` state from the foreground enter and exit events, and send a Telegram bot message as the fallback alert when the app is not in the foreground. Then confirm on the simulator that foreground events fire as documented.

**Why it is not a clone.** The exchange-related catalogue entries are tickers. None place orders, and none use a human-in-the-loop conditional.

## 4. Ranking

Scored against the judging weights and a one-developer week.

| Rank | Idea | Why |
|---|---|---|
| 1 | **Hold-to-Sign (2)** | Empty catalogue category, testnet-clean, fully demoable in the simulator (long press and mic both work there), and the builder is crypto-native. The hold gesture gives a concrete answer to the "safety" criterion. |
| 2 | **Tape → Ticket (3)** | Most novel and reaches two tracks plus the Telegram prize. It reuses Idea 2's signer and ticket. Go only if the day-1 precision test passes. |
| 3 | **Clutch (1)** | Highest everyday usefulness and the cleanest read-and-write story, but the category is crowded. Depends on the business-bot check to have a defensible safety story. |
| 4 | Armed Stops (6) | Good idea weakened by the foreground-only rule. |
| 5 | Chat-to-Pay (5) | Possibly the best sponsor fit, blocked on an undefined integration target. |
| 6 | Promise Catcher (4) | The most original interaction, but it rests on an undocumented field and on hardware. |

**Recommended plan.** Build Idea 2 on days 1–3. On day 1 also run Idea 3's offline precision test. If it passes, days 4–6 add the Telegram ingest and Polymarket matching on top, and the submission is Idea 3 entered in two tracks. If it fails, polish Idea 2 and submit it alone.

## 5. Things to settle before or at kickoff

1. Does anyone on the team have a G2 and an R1? Without them, drop nod, ring routing and `speakerRole` from the plan.
2. What counts as a "Gram Wallet" integration, and is there an API?
3. Is a Telegram user session held on our server acceptable to the judges under "no custody / safety", or should we use a connected business bot?
4. Hyperliquid testnet funding: confirm the faucet conditions.
5. Account setup (Telegram `api_id`, Google Cloud project, testnet keys) is not build work, but list it under "what existed before Nov 23" in the README anyway.

## 6. API feature requests this work surfaced

Candidates for the submission's five requests:
1. In-place contextual menu update without `rebuildPageContainer`.
2. A background wake or notification hook, even a rate-limited one.
3. A documented IMU units table and a built-in nod/shake event.
4. Simulator support for IMU data, event source selection and `speakerRole`.
5. Per-item brightness in list containers.

## Sources

- [Telegram: Connected business bots](https://core.telegram.org/api/bots/connected-business-bots)
- [Telegram: account.updateConnectedBot](https://core.telegram.org/method/account.updateConnectedBot)
- [Telegram.Bot book: Business bot features](https://telegrambots.github.io/book/4/business.html)
- [GramJS: Authorization](https://gram.js.org/getting-started/authorization)
- [Hyperliquid docs: Nonces and API wallets](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/nonces-and-api-wallets)
- [Chainstack: Hyperliquid user-signed actions](https://docs.chainstack.com/docs/hyperliquid-user-signed-actions)
- [Dynamic: Hyperliquid agent wallets](https://www.dynamic.xyz/docs/recipes/integrations/hyperliquid-agent-wallets)
- [Polymarket: Geoblock](https://docs.polymarket.com/api-reference/geoblock)
- [Polymarket: Rate limits](https://docs.polymarket.com/api-reference/rate-limits)
- [Google: Gmail push notifications](https://developers.google.com/gmail/api/guides/push)
- [Google Cloud: Manage app audience](https://support.google.com/cloud/answer/15549945)
- [Slack: Rate limit changes for non-Marketplace apps](https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps)
- [Cointelegraph: Telegram to launch native Gram wallet](https://cointelegraph.com/news/telegram-launch-native-self-custody-gram-wallet-for-over-1-billion-users-durov)
- [The Block: Telegram non-custodial wallet rollout](https://theblock.co/post/409099/telegram-plans-largest-rollout-non-custodial-crypto-wallet-in-history)
