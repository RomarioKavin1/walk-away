# R2 critic: skeptical staff engineer

Written 2026-11-22. Question answered: which of C1–C8 can one developer ship as a polished, real-data demo by Sunday night?

Labels: **Checked** = read on the vendor's page or a search summary this session. **Memory** = not verified this session; test before relying on it.

## Verdict

1. **C1 Position Guard** and **C3 Mod Duty** are the two builds I would bet on. Both have a real write on a real account with no credential I would be embarrassed to explain.
2. **C2 is a feature of C1, not a separate idea.** Add it on day 5 if C1 is done.
3. **C4, C7 and C8 each depend on something unresolved** (a full-account Telegram session, an undefined "Gram Wallet", and a Bot API that cannot press buttons).
4. The real calendar is **5.5 build days**, not 7. Monday starts at 13:30 IST and Sunday is video, README and submission.

| # | Candidate | Feasibility /10 | One-line reason |
|---|---|---|---|
| C3 | Mod Duty | 8.5 | Bot API only, no user session, judge can trigger it themselves |
| C1 | Position Guard | 8 | Verified SDK and testnet; only friction is funding |
| W | Wildcard "Called It" (section 4) | 7 | Two public APIs and the mic path that already works |
| C2 | AlphaTap | 6.5 | Fine on top of C1; weak alone because of channel access |
| C6 | Armed Stops | 6 | Buildable, but "why not a real stop order?" has no good answer |
| C5 | Odds-On | 5.5 | Read side is easy; the write is paper |
| C4 | Clutch | 5 | Needs MTProto or an unconfirmed business-bot path, in the most crowded category |
| C8 | Thumb | 4.5 | Needs MTProto after all; "smallest build" is wrong |
| C7 | Chat-to-Pay | 4 | Track eligibility unknown until kickoff; the signature happens on the phone |

## 1. What I verified

| Claim | Result | Status |
|---|---|---|
| `@nktkas/hyperliquid` testnet | `new HttpTransport({ isTestnet: true })`; `new ExchangeClient({ transport, wallet })` accepts a viem `privateKeyToAccount`. Latest seen: 0.33.x. | Checked |
| `approveAgent` | Exists; takes `agentAddress` and optional `agentName`; signs for `Mainnet` or `Testnet`. | Checked |
| Node version | The SDK README requires **Node 22.12+**. Put an `.nvmrc` in the repo or a judge on Node 20 fails at install. | Checked |
| Hyperliquid faucet | 1,000 mock USDC, only for an address that has deposited on mainnet. Privy's guide puts the minimum at $5 USDC on Arbitrum. | Checked |
| GramJS | **Archived.** Its docs point to the fork `teleproto`. The raw QR flow (`auth.exportLoginToken`, 30 s token, re-export on `updateLoginToken`, DC migration) is documented. I could not confirm a `signInUserWithQrCode` helper this session; I recall one exists. `mtcute` has a confirmed `signInQr`. | Checked / Memory |
| Telegram admin methods | `banChatMember`, `restrictChatMember`, `deleteMessage` need the bot to be an admin with the matching right. An admin bot receives all group messages regardless of privacy mode. | Checked (secondary sources) |
| Bots pressing other bots' buttons | Not possible on the Bot API. R1 itself specifies MTProto `messages.getBotCallbackAnswer`. | Memory, consistent with R1 |
| Bybit demo | Key is made on the mainnet site in Demo Trading mode, by hand. REST `api-demo.bybit.com`; private stream `stream-demo.bybit.com`; public prices from `stream.bybit.com`. Supported: `order/create`, `order/cancel`, `position/list`, `position/trading-stop`. Funds: `POST /v5/account/demo-apply-money`, up to 100,000 USDT per call, 1 call per minute. | Checked (official page) |
| Deepgram | Nova-3 streaming $0.0048/min, $200 free credit, no card. Deepgram claims under 300 ms. | Checked (pricing page; latency is vendor claim) |
| Groq Whisper | `whisper-large-v3-turbo` $0.04 per audio hour, 10 s minimum bill per request, **no streaming**, about 216× real time. | Checked |
| Polymarket Gamma | `GET https://gamma-api.polymarket.com/public-search?q=…`, no auth. | Checked |

Three consequences the shortlist misses:

- **Hold-to-talk does not need streaming STT.** Release marks the end of the utterance, so buffer the PCM, wrap it as WAV and make one POST to Groq. That removes a WebSocket and its reconnect logic. Use Deepgram only where the mic stays open (the wildcard).
- **Telegram "undo" for delete cannot be a real undo.** `deleteMessage` is irreversible. Implement it as a 5-second delayed commit: the card says `BANNED · tap to undo` and the API call fires when the timer ends.
- **Hyperliquid has an API page that generates agent keys.** The judge can create an agent wallet in the testnet web UI and paste the key into `.env` (Memory: `app.hyperliquid-testnet.xyz/API`). Do that on day 1 and build the in-app `approveAgent` page only as polish.

## 2. Candidate by candidate

Day key: D1 = Mon afternoon, D2–D6 = Tue–Sat, D7 = Sun (video, README, submit). D7 is the same for every plan, so it is omitted below.

### C1. Position Guard / Flatten: 8/10

**Plan.**
- D1: backend skeleton, pairing code, Hyperliquid client reading positions on testnet, one reduce-only close from a script.
- D2: HUD on the lens: position, PnL, liquidation distance, brightness mapping, `TESTNET` tag.
- D3: hold-to-sign component; flatten all; close half; stop to breakeven (trigger order).
- D4: hold-to-talk with Groq, closed grammar of about 8 commands.
- D5: Telegram bot: liquidation warning plus `/flatten`.
- D6: hosted deploy, `.ehpk`, scripted demo run, error states.

**Critical path.** Funded testnet account → reduce-only IOC close that actually fills → HUD over WebSocket → hold-to-sign.

**Riskiest unknown.** Order rounding and thin testnet books. Hyperliquid rejects prices and sizes that break its tick and `szDecimals` rules (Memory: 5 significant figures), and a market-style close on a thin book can partially fill.
**2-hour spike.** Open a $50 ETH position on testnet by script, then close half and close all with reduce-only IOC limits at 2% slippage, ten times. Count rejects and partial fills.

**Faked.** Nothing. Voice commands carry no free-form numbers ("close half ETH", "flatten", "stop to breakeven"), which sidesteps the fifteen/fifty problem.

**Judge friction.** High if the judge must fund their own account: a mainnet deposit of real money is needed before the faucet works. Fix it two ways:
- A hosted backend with a team demo account, reached by pairing code. Zero setup.
- A self-host path: paste an agent key into `.env`. Spike whether a `usdSend` of mock USDC from the team account to a fresh judge address makes it tradable (Memory: likely). If so, ship `/fund` as a one-line faucet.

**Drop Bybit as a second venue.** It doubles the account setup for no extra judging points.

### C2. AlphaTap / Tape→Ticket: 6.5/10 (as an add-on to C1: +1.5 days)

**Plan.** D1–D3 are C1's days. D4: bot ingest (forwarded messages plus a channel the bot admins), LLM parse to a strict schema. D5: risk-based sizing, order card, bracket placement. D6: precision fixes, deploy.

**Critical path.** C1's signer → parser → bracket (entry plus reduce-only trigger orders).

**Riskiest unknown.** Testnet prices are not mainnet prices. A call that says "Long ETH 3200" quotes mainnet; if testnet ETH trades elsewhere, the limit never fills or fills instantly.
**2-hour spike.** Log testnet and mainnet mids for ETH, BTC and SOL for an hour. If they diverge by more than about 0.5%, convert every level to a percentage offset from the current testnet mid and say so on the card.

**Faked.** The signal source. With the Bot API the demo channel is one the team owns, which a strict judge reads as staged. Forward-to-bot is the honest path: the user forwards any real call to the bot. Reading third-party channels needs a user session, which I would not add.

**Judge friction.** C1's plus a BotFather token.

### C3. Mod Duty (+ Stage Queue): 8.5/10

**Plan.**
- D1: grammY bot on long polling (no public URL needed), SQLite message log, admin rights check, ban/mute/delete from a script.
- D2: classifier: rules for obvious spam, Claude for the grey zone, with a reason line of at most 60 characters.
- D3: lens card queue: tap = act with delayed commit, swipe = keep, brightness = confidence.
- D4: FAQ drafts from a pinned doc; tap posts as a reply.
- D5: Stage Queue mode (reply `/q` to queue a question; lens shows next; tap marks answered).
- D6: deploy, public demo group, scripted run.

**Critical path.** Bot as admin → message log → classifier → card → `deleteMessage` + `restrictChatMember`.

**Riskiest unknown.** Classifier precision in the grey zone. A wrong ban on camera kills the demo.
**2-hour spike.** Pull 200 real messages from a crypto group you already admin, hand-label them, run the prompt, and count false positives. Target: under 5% of legitimate messages reach the lens as "ban?" cards.

**Faked.** Nothing. The Bot API has no history fetch, so the bot only knows messages sent after it joined; say so in the README.

**Judge friction.** The lowest of the eight. Run a public demo group. The judge joins, posts spam from their own account, and watches the card appear in the simulator. Make the demo-mode action "mute 60 s + delete", or the judge bans themselves.

**Honest weakness.** Narrow audience, and business potential is 20% of the score. Stage Queue helps only if it is finished; cut it before cutting polish.

### C4. Clutch / Dealflow: 5/10

**Plan.** D1: business-bot spike, fall back to `teleproto`. D2: session storage, DM ingest. D3: triage and drafts. D4: cards, tap/swipe send. D5: hold-to-steer, Notion row. D6: deploy.

**Critical path.** Access to the user's DMs. Everything waits on it.

**Riskiest unknown.** Whether a connected business bot works without Premium (R1 found conflicting statements).
**2-hour spike.** Connect a business bot to your own account. Confirm you receive `business_message` updates and can reply with `business_connection_id`. If it needs Premium, buy one month and state it in the README.

**Faked.** Nothing, but the alternative is storing a session string that is a full-account credential. That costs points on the 20% safety criterion, and a new `api_id` logging in from a datacenter IP is a real ban risk during demo week.

**Judge friction.** High. The judge must hand over their own Telegram account or watch the video.

**Also:** four competing apps already exist. A 5/10 build in the most crowded corner is the worst trade on the list.

### C5. Odds-On / Ringside / Tripwire: 5.5/10

**Plan.** D1: Gamma search client, CLOB price read. D2: headline ingest by bot. D3: claim extraction and market match. D4: cards. D5: paper ledger or Hyperliquid hedge. D6: deploy.

**Critical path.** Match precision.

**Riskiest unknown.** Whether Polymarket's API hosts are reachable from the builder's network in India.
**2-hour spike.** `curl` the Gamma search from home and from a Singapore VM. If home fails, all development runs against the remote backend from day 1. Then grade 100 headline→market matches by hand.

**Faked.** The write. A paper ledger filled against a real book is allowed by the rules, but it is the weakest write on the list for a criterion worth 20%.

**Judge friction.** Low for reads (no keys).

### C6. Armed Stops: 6/10

**Plan.** D1: Bybit demo key, `demo-apply-money`, position read, market order by script. D2: public price stream, level watcher on the backend. D3: voice arming. D4: countdown card, hold-to-fire, decay-to-decline. D5: Telegram fallback. D6: deploy.

**Critical path.** Demo key → price watcher → card → `order/create`.

**Riskiest unknown.** Whether the builder can open a Bybit account and create a demo API key from India without KYC delays.
**2-hour spike.** Do it tonight; it is account setup, not code. Then place and close one demo order through `api-demo.bybit.com`.

**Faked.** Nothing; prices are real.

**Judge friction.** High for self-host (a Bybit account and manual key creation on the website). Hosted demo keys fix it.

**Product problem.** A judge will ask why this is not a stop order. The only answer is "a human confirms", and the app cannot alert when closed. The demo also has to wait for price to cross a level on camera; arm it a few dollars from spot.

### C7. Chat-to-Pay / Gram Ping: 4/10

**Plan.** D1: kickoff answer on Gram Wallet; TON Connect spike. D2: bot detects payment requests. D3: transfer flow. D4: lens card. D5: receipt. D6: deploy.

**Critical path.** The signing model.

**Riskiest unknown.** There are two, and both are fatal:
- "Gram Wallet integration" has no API and no definition before Monday 13:30.
- TON Connect signs in the wallet app on the phone. The hold on the glasses is then decoration, and the simulator video must cut to a phone. The alternative is a backend hot wallet, which is custody.

**2-hour spike.** From a plain web page, send a testnet transfer through TON Connect to a wallet that supports testnet. Count the taps that happen off the glasses.

**Faked.** The claim that the glasses sign.

**Judge friction.** Medium to high: a TON wallet on testnet plus a bot.

### C8. Thumb: 4.5/10

**Plan.** D1: user-session login. D2: filter messages with inline keyboards. D3: lens list, tap to press. D4: demo bot with deploy approvals. D5–D6: polish, deploy.

**Critical path.** A Telegram user session.

**Riskiest unknown.** It is already known: a bot cannot press another bot's buttons, so this needs the same MTProto session as C4, with the same safety cost.
**2-hour spike.** Log in with `teleproto`, call `messages.getBotCallbackAnswer` on a message from your own bot, and check for a flood wait or a session warning.

**Faked.** The bot being pressed is one the team wrote, so the "any bot" claim is shown on a staged bot.

**Judge friction.** High (QR login of the judge's own account).

## 3. Shared infrastructure

Build these once, on D1–D2. Every candidate above uses at least four of them.

| Piece | What it is | Used by |
|---|---|---|
| **Backend skeleton** | Node 22, Fastify, SQLite, one WebSocket per paired device. All third-party calls are server-side; the app whitelists one origin. Refuses to start if a venue URL is not testnet or demo. | All |
| **Pairing code** | The lens shows a 6-character code; the user types it on a web page (or sends `/pair CODE` to the bot). State lives on the backend, so a suspended WebView resumes cleanly. | All |
| **Telegram bot** | grammY on long polling. Doubles as the pairing channel, the out-of-app alert channel and a command fallback. | C1, C2, C3, C5, C6, C7 |
| **Hold-to-sign** | One TS module: long-press start begins a block-character bar updated by `textContainerUpgrade` every 150 ms; early release cancels; completion fires a callback. | C1, C2, C6, C7 |
| **Hold-to-talk** | Same press events; buffer PCM frames; on release POST one WAV to the backend → Groq → closed-grammar parser. | C1, C4, C6 |
| **Card queue** | One decision per screen; tap, swipe up, swipe down; brightness from a 0–4 score; optional decay timer. | C2, C3, C4, C5 |
| **Scripted demo** | Extend `tools/smoke.sh` to drive the simulator on :9898 through the full flow. It is the video script and a judge-runnable `npm run e2e`. | All |

With this core, C1 and C3 differ only in the adapter (Hyperliquid vs Telegram admin) and the card content. That is the argument for choosing those two as primary and backup.

**Do tonight, before kickoff (account setup, not code):**
- Deposit $5 USDC to Hyperliquid mainnet from the demo address, then claim the testnet faucet.
- Create the BotFather bot, a demo group, and Groq, Deepgram and Anthropic keys.
- Create the Bybit demo key only if C6 is still alive.

Any spike script written today must stay out of the repo or be declared under "what existed before Nov 23".

## 4. Wildcard: "Called It" (spoken claim → live odds)

**What it does.** Leave it open during a conversation, a podcast or a livestream. When someone says a checkable claim ("the Fed will cut in December"), the lens shows the matching Polymarket market and its price within about two seconds: `Fed cut Dec · YES 62¢`. Tap posts the claim and the odds to a Telegram chat. Silence when no market matches.

**Why it is surprising.** Nothing in the 441-app catalogue touches Polymarket, and nothing turns ambient speech into a price. On video it reads instantly: a person talks, a number appears.

**Why it is low-risk.**
- The mic path already works in the simulator.
- Deepgram streaming is one WebSocket; Gamma search needs no auth; no wallet, no session string, no order placement.
- The matcher is an LLM choosing among the top five search results with "none" allowed, so the failure mode is a blank lens, not a wrong card.
- A judge needs no account at all on the hosted backend.

**Costs.** Deepgram at $0.0048/min is under $0.30 per hour of listening, covered by the free credit.

**Weaknesses.** The write is a Telegram post, which is lighter than an order. Continuous listening needs a visible "listening" indicator and the `speakerRole` story for the safety score. Check Polymarket reachability from India first (same spike as C5).

**Tracks.** 1 + 2. Build time: about 4 days on the shared core.

## 5. Final three picks

Ranked by probability of a polished, working demo.

1. **C3 Mod Duty** (about 80%). No money, no user session, and the judge can trigger it from their own Telegram account. Cut Stage Queue first if time runs short.
2. **C1 Position Guard** with C2 as a day-5 stretch (about 70%). The strongest idea on the list and an empty niche. The remaining risk is order rounding and judge funding, and both have a 2-hour spike.
3. **Wildcard "Called It"** (about 60%). Distinct from the other two, cheap to build, and the best 10 seconds of video.

If only one ships, I would ship C1: C3 is likelier to work, but C1 scores higher when it does. Run the C1 close-order spike in the first two hours on Monday; if it fails by evening, switch to C3 with the same core.

## Sources

- nktkas SDK transports: https://nktkas.gitbook.io/hyperliquid/core-concepts/transports
- nktkas SDK README (Node 22.12+): https://unpkg.com/@nktkas/hyperliquid/README.md
- `approveAgent` source: https://app.unpkg.com/@nktkas/hyperliquid@0.33.1/files/esm/api/exchange/_methods/approveAgent.js
- Hyperliquid testnet faucet: https://hyperliquid.gitbook.io/hyperliquid-docs/onboarding/testnet-faucet
- Privy Hyperliquid guide ($5 threshold): https://docs.privy.io/recipes/hyperliquid-guide.md
- Telegram QR login: https://core.telegram.org/api/qr-login
- GramJS authorization (archive notice): https://gram.js.org/getting-started/authorization
- Telegram bot features (privacy mode): https://core.telegram.org/bots/features
- Bybit demo trading: https://bybit-exchange.github.io/docs/v5/demo
- Deepgram pricing: https://deepgram.com/pricing
- Deepgram streaming latency: https://developers.deepgram.com/docs/measuring-streaming-latency
- Groq whisper-large-v3-turbo: https://console.groq.com/docs/model/whisper-large-v3-turbo
- Polymarket API introduction: https://docs.polymarket.com/api-reference/introduction
- Polymarket search endpoint: https://docs.polymarket.com/api-reference/search/search-markets-events-and-profiles.md
