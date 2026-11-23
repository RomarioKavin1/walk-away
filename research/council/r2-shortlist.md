# Round 2 shortlist (chair's synthesis of the four R1 reports)

Sources: r1-judge-strategist.md, r1-everyday-moments.md, r1-crypto-native.md, r1-interaction-engineer.md (same folder). Read them for detail.

## Verified facts all ideas must respect
- **Foreground only.** Plugins are foreground-only: no push, no background network, no alerts. Viable apps are either a **session app** left open (position open, mod shift, hosting a call) or a 5-second open-act-close.
- **Phone lock.** Android may suspend the WebView, so all state lives on the backend.
- **Simulator limits.** IMU = null, and the ring vs temple source is hardcoded, so nod and ring routing can't be shown in a simulator video. Long-press start/release IS scriptable, so hold-to-talk and hold-to-sign are demoable.
- **Contextual menu.** Tap then long press, ≤10 items × 32 bytes, changes only on page rebuild. It is a secondary palette.
- **Brightness.** `textColor` 0–4 updates in place, so brightness can encode urgency, confidence or decay.
- **Hyperliquid testnet** works.
  - Agent wallets can trade but cannot withdraw.
  - The faucet needs the same address to have a mainnet deposit (≈$5 USDC on Arbitrum).
- **Bybit demo** (`api-demo.bybit.com`) uses real prices. Binance and OKX demos exist.
- **Polymarket.** No public testnet, so read-only plus paper. Orders are geoblocked, and Polymarket is reportedly blocked in India (the builder is India-based).
- **Coinbase and IBKR.** The Coinbase sandbox is static mocks and IBKR needs a local gateway, so drop both for writes.
- **Gram Wallet.** No public API found. TON testnet plus TON Connect may count; unconfirmed until kickoff.
- **Telegram.**
  - The Bot API sees only chats the bot is in.
  - Reading the user's channels and DMs needs MTProto (GramJS). A session string is a full-account credential.
  - Business bots can read and reply in private chats (Premium requirement disputed).
- **Catalogue (441 apps).**
  - Saturated: Telegram viewers (5+), message aggregators (Messages trending; SlyOS does ring reply), AI agents (~15), crypto tickers (8+), Notion/Gmail/Slack viewers.
  - Empty: Polymarket, Hyperliquid, every exchange that places orders, TON/Gram, moderation queues.

## Candidates
**C1. Position Guard / Flatten** (Track 2, Track 3 stretch, optional Telegram bot fallback). Hyperliquid testnet session HUD: position, PnL, liquidation distance (brightness rises as it nears). The writes:
- tap → reduce-only menu (close ½, close all, stop to breakeven);
- hold-to-sign for flatten all;
- hold-to-talk for "close half ETH".

A Telegram bot is the wake-up channel when the app is closed, and accepts `/flatten`. Bybit demo is a second venue.

**C2. AlphaTap / Tape→Ticket** (Tracks 1+2 + Best Telegram). Alpha-channel calls ("Long ETH 3200, SL 3100, TP 3400") are parsed by an LLM into an order card with risk sized to your account. Hold-to-sign places the bracket on Hyperliquid testnet. Shares C1's backend. Risk: parse precision and MTProto for third-party channels (or require adding a bot to channels you own).

**C3. Mod Duty (+ Stage Queue mode)** (Track 1 + Best Telegram, Claude). A Telegram group-admin bot. Obvious spam is auto-handled; the grey-zone items show one at a time on the lens:
- tap: ban + delete, with undo;
- swipe: keep;
- AI-drafted FAQ answers you tap to post.

Stage Queue mode serves AMA hosts on camera with the next question. Low build risk; narrower audience.

**C4. Clutch / Dealflow** (Tracks 1+4). Telegram DMs become decision cards with 2 pre-written replies (tap sends A, swipe B, hold to steer), plus a Notion CRM row. High frequency, but this is the most crowded corner (Messages, SlyOS, Chesly, EverReply), and the MTProto session raises safety concerns.

**C5. Odds-On / Ringside / Tripwire** (Tracks 1+2). Telegram headlines or live events paired with Polymarket odds. Writes are paper positions or a Hyperliquid testnet hedge. The Polymarket niche is empty, but the write is weak and India is geoblocked.

**C6. Armed Stops** (Track 3, Bybit demo). Voice-armed mental stops. When the level breaks, a full-screen card with a countdown appears, and a hold fires the order. Ignoring it means no order (decay-to-decline). Foreground-only weakens it; the Telegram bot is the fallback.

**C7. Chat-to-Pay / Gram Ping** (Tracks 1+2). A payment request detected in a Telegram chat becomes a hold-to-sign TON testnet transfer, with a receipt posted to the chat. Best sponsor fit (TVM ≈ TON), but "Gram Wallet integration" is undefined.

**C8. Thumb** (Track 1). Press any Telegram bot's inline buttons from the lens (deploy approvals, alerts). Smallest build; positioning risk.

**Reusable interaction patterns:**
- hold-to-sign (consent gradient);
- hold-to-talk (release = end of utterance);
- decay-to-decline (the proposal dims and expires);
- a Telegram bot as an out-of-app wake/fallback channel;
- a backend that enforces reduce-only, testnet and size caps.

## The council's job
Find **3 distinct** ideas (not variants of one) that are innovative, practical, buildable by one crypto-native full-stack dev in 7 days, demoable in the simulator, and truly useful. The 3 can be mutations or merges of the above, or new ideas a critic proposes.
