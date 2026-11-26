# Walk-Away

**One hold puts a stop on everything.**

**Demo video (2 min):** [`docs/demo/walkaway-demo.mp4`](docs/demo/walkaway-demo.mp4). Beats 1–4 run on a live Hyperliquid testnet account, with the real order book beside the lens. Beats 5–6 (Telegram, a +1% move) run on the dev fixture and are labelled as such. Recorded with no human input by `tools/demo/record.py`, which drives `evenhub-simulator` through its automation API.

Walk-Away is an app for the [Even Realities G2](https://www.evenrealities.com/) smart glasses. It reads your Hyperliquid account. The only thing it can ever sign is less risk.

> You open an ETH long before dinner. In the lift you remember it has no stop.
> You open Walk-Away on your glasses: *leaving now could cost $1,240; one hold caps it at $240.*
> You hold for 1.5 seconds. The stops are on the exchange before the doors open.
> At dinner Telegram buzzes: *ETH up $91 · lock it in?* One more hold moves the stop to your entry.
> Your phone never leaves your pocket.

On your phone you can do anything. On your face you can only get safer.

- **Hackathon:** Heads Up, Even Realities × TVM Ventures × Daos Hub.
- **Track:** 2, Crypto & DeFi (Hyperliquid **testnet**). Telegram is the second app in the same flow.

---

## What it does

| | Screen | Gesture |
|---|---|---|
| ![check](docs/screens/check-uncovered.png) | **CHECK.** Every position, which ones have **NO STOP**, how far each is from liquidation, and two numbers: *if you leave now* and *after one hold*. | **Hold 1.5 s** places a reduce-only stop on every uncovered position. Release early and nothing is sent. |
| ![hold](docs/screens/hold.png) | **The hold bar.** The bar fills while the server prepares the exact orders. | Release before it fills to cancel. |
| ![covered](docs/screens/check-since.png) | **ALL COVERED.** Each stop and its risk, plus the worst case to the stops. The *since* line is the receipt and the return card: `since 01:55 · 2 stops placed · 1 filled`. | Nothing to do. Double-tap exits. |
| ![card](docs/screens/card.png) | **CARD.** A covered position is ≥1% in profit, but its stop would still lose money. It shows one position and one offer. | **Hold** moves the stop to entry. **Tap** leaves it, and nothing is sent. |
| ![pair](docs/screens/pair.png) | **Pairing.** Link Telegram once. | Tap skips it. |

**Telegram** is the doorbell and the receipt, because a glasses app cannot push to the lens while it is closed. It sends:
- a receipt for every hold;
- **"⚠️ SOL stop filled · Closed 30 @ 70.92 · Realised -$28"**, even while the app is closed;
- **"📈 ETH long up $91 · lock it in?"**;
- **"You left with 2 positions without a stop · Place 2 stops?"**. Answer it with **Place**, then **Confirm** within 30 s. This is the only place Telegram can place an order, and it uses the same safety gate.

**Three gestures, one rule.** Hold means safer. Tap never sends an order. Double-tap exits. The lens has no menu, cursor or settings.

---

## Safety model

The server signs through a single function, [`server/src/gate.ts`](server/src/gate.ts). It refuses, whatever the source (lens, Telegram, or a bug):

| # | Rule |
|---|---|
| 1 | Boot fails unless the venue is `https://api.hyperliquid-testnet.xyz`. |
| 2 | Only two action types are ever signed, `order` and `cancel`. No transfer, withdraw, leverage or approval code exists. |
| 3 | Every order is `reduceOnly: true`. |
| 4 | The side must oppose the position, the total size must be ≤ the position, and an IOC close must be priced within 5% of mark. |
| 5 | The coin must have an open position. |
| 6 | A stop must be a stop-loss (never a TP), on the loss side of mark and before liquidation. |
| 7 | Cancels are allowed only for orders that **add** exposure, or for stops Walk-Away placed itself. It never cancels your own stop or take-profit. |
| 8 | A hold must commit 1.2–10 s after it starts, from the same device, once. |
| 9 | Venue state older than 3 s is refused; the server refetches before every order. |
| 10 | Every order traces to one hold, or to Place + Confirm from the paired owner in Telegram. Timers and pings only *offer*. |
| 11 | Telegram only answers the paired private chat. Placing from Telegram needs `TELEGRAM_OWNER_ID`. Pairing codes rotate after wrong guesses. |
| 12 | At most 6 holds per device per minute. |

Below the gate sit two venue-side layers:
- The signing key is a **Hyperliquid agent wallet**: it can trade and **cannot withdraw**. It lives only in the server's `.env`, never in this repo or the glasses app.
- Hyperliquid itself rejects a TP/SL order that is not reduce-only.

Every rule above is covered by tests: [`gate.test.ts`](server/test/gate.test.ts) for rules 1–7, 9 and 12, `intents.test.ts` for rule 8, and `ask.test.ts` / `telegram.test.ts` for rules 10–11. There are 144 server tests in all.

**API access.** Set `WALKAWAY_TOKEN` whenever the server is reachable beyond localhost. Without it, anyone who can reach the port can read positions and drive prepare/commit, still only through the gate.

**Numbers are honest:**
- *If you leave now* reads **up to** when it is a ceiling (no liquidation price, or capped at account value).
- *After one hold* reads **≈** because a stop-market can fill past its trigger.
- Every header shows the venue's clock and the data age, and goes `STALE` after 8 s. If the server is unreachable, the lens shows `OFFLINE` with no numbers.

---

## How it works

```
G2 lens ⇄ BLE ⇄ Even app WebView (app/, no keys)  ⇄ HTTP(S) ⇄  server/  ⇄  Hyperliquid testnet (REST + WebSocket)
                                                                ⇅
                                                         Telegram Bot API
```

**`app/`** is a Vite + TypeScript client. It draws 8 server-rendered rows, shows the data age, and runs the hold bar (prepare → 1.5 s → commit). It holds no keys and talks only to the Walk-Away server.

**`server/`** is Node ≥ 22.12, Fastify and [`@nktkas/hyperliquid`](https://github.com/nktkas/hyperliquid):

| Module | Job |
|---|---|
| `gate.ts` | The single send path, rate-limited per hold. |
| `risk.ts`, `stops.ts` | Coverage (full size, correct side, before liquidation, valued stop by stop), the worst case now and after one hold, stop building with tick-safe rounding. |
| `view.ts` | Server-rendered lens screens: 42 columns, and only glyphs proven to render on G2. |
| `intents.ts` | Hold timing: prepare, then commit. |
| `profit.ts` | The "lock it in" offer, with hysteresis and a cooldown. |
| `fills.ts` | Stop-fill detection from the `userFills` WebSocket. It survives reconnects and dedupes by trade id. |
| `since.ts` | The receipt and return line. |
| `telegram.ts` | Pairing, alerts, and the Place → Confirm question (grammY). |
| `store.ts` | Persists the stops Walk-Away placed, the ping cooldowns and the *since* line across restarts. |
| `venue/hyperliquid.ts` | REST state and WebSocket fills for the **master** address. Signing uses the **agent** key. |
| `venue/fixture.ts` | **Dev only.** An in-memory venue. The lens header reads `FIXTURE`. |

---

## Setup

### 1. Accounts (Hyperliquid testnet)
1. Use a wallet that has made a mainnet deposit on Hyperliquid; the testnet faucet requires one. Claim test USDC at `app.hyperliquid-testnet.xyz`.
2. On the testnet **API** page, create a **named agent wallet** with an expiry (for example 14 days). Copy its private key into `.env` only.
3. Open a small position (≥ $10 notional) to have something to protect.
4. Optional, for Telegram:
   - create a bot with [@BotFather](https://t.me/BotFather);
   - get your numeric user id from [@userinfobot](https://t.me/userinfobot).

### 2. Server
```bash
cd server
npm install
cp .env.example .env        # fill HL_MASTER_ADDRESS, HL_AGENT_KEY, and optionally TELEGRAM_BOT_TOKEN, TELEGRAM_OWNER_ID
npm test                    # 144 tests
npm run spike:s1            # read-only dry run: shows your positions and the stop it would place
npm run spike:s1 -- --send  # places one real reduce-only stop, reads it back, cancels it
npm run demo:gate             # tries 5 risky actions through the real gate on live state; all refused, nothing sent
npm run demo:open -- BTC 500  # demo helper: opens a $500 testnet long with no stop (outside the gate; the app itself never opens positions)
npm start                   # http://127.0.0.1:8787 (npm run dev = same with auto-restart)
```
Without `HL_AGENT_KEY` the server runs **read-only**: it shows your real positions and never offers a hold.

### 3. Glasses app
```bash
cd app
npm install
npm run dev                 # Vite on :5173, proxies /api to the server
```
- **Simulator:** start the simulator from a regular terminal (macOS mic note in `docs/HACKATHON.md`; simulator quirks in `docs/SPIKES.md`).
  ```bash
  evenhub-simulator http://localhost:5173 --automation-port 9898
  ```
- **G2 hardware:**
  ```bash
  npx evenhub qr --url http://<your-LAN-IP>:5173
  ```
- **Package:** `npm run pack` produces `out.ehpk`. See [Packaged build](#packaged-build).

### Try it without an account (dev fixture)
```bash
cd server && npm run fixture          # in-memory venue + Telegram stand-in; the lens says FIXTURE
```
Dev-only endpoints, which exist only in fixture mode:
| Endpoint | Body | Effect |
|---|---|---|
| `POST /api/dev/move` | `{"coin":"ETH","pct":0.025}` | Moves a price, triggering the lock-it-in card. |
| `POST /api/dev/fill` | `{"coin":"SOL"}` | Fires a stop, triggering the stop-filled alert. |
| `POST /api/dev/tg` | `{"text":"/pair CODE"}` | Pairs the Telegram stand-in. |
| `POST /api/dev/left` | none | Triggers the "you left uncovered" question. |
| `POST /api/dev/tgbutton` | `{"data":"wa:place:<nonce>"}` | Presses a Telegram button. |

Fixture mode never touches Hyperliquid. The demo video uses the real testnet.

### Packaged build
In dev the lens calls `/api` on its own origin and Vite proxies it. A packaged `.ehpk` runs inside the Even app and must call your server directly. It needs four things:

1. **An HTTPS address for the server.** For example, `cloudflared tunnel --url http://127.0.0.1:8787` gives you a public HTTPS origin without changing the server.
2. **A shared token.** Set the same random string as `WALKAWAY_TOKEN` in `server/.env` and as `VITE_API_TOKEN` in the app, so the tunnel isn't an open door.
3. **`app/.env.production`** (copy `app/.env.example`):
   ```
   VITE_API_BASE=https://<your-tunnel-host>
   VITE_API_TOKEN=<same as WALKAWAY_TOKEN>
   ```
4. **The whitelist entry in `app/app.json`.** Replace the placeholder origin under `permissions` → `network` → `whitelist` with your tunnel origin. One full origin per entry, no wildcards.

Then run `cd app && npm run pack`. The server already answers CORS preflights. The token is baked into **your** `.ehpk`. It only grants access to your own Walk-Away server (it is not a venue key), but don't commit or share the package.

---

## Honest limits

- **Testnet only.** Thin testnet books can fill a stop-market past its trigger; the app says "≈" for that reason.
- **Foreground-only.** The lens cannot be woken by the server, so Telegram is the wake-up channel. A glasses app cannot see phone notifications.
- **Single-tenant.** One server per Hyperliquid account. Hyperliquid allows 10 users per IP on user WebSocket subscriptions, so a multi-user service would need more.
- **Not yet tested on G2 hardware.** Everything has been verified in `evenhub-simulator` 0.9.5. The CHECK, hold and covered screenshots above are **live Hyperliquid testnet**: a real position protected by a real hold (see `docs/SPIKES.md`). The CARD and pairing screenshots come from the dev fixture, because a 1% move can't be forced on testnet. Simulator quirks are recorded in `docs/SPIKES.md`:
  - timers stall during a held press;
  - `.` and `,` look alike in the font, so prices have no thousands separators;
  - a hot reload wedges the simulator.
- **Stop-filled matching** relies on a triggered stop's fills keeping the stop's order id. Verified on testnet: one stop closed in 3 fills, all with its oid (`docs/SPIKES.md`, S5).

## API feature requests (for Even Hub)

1. **A launch intent.** Let a Telegram message or phone notification open an app straight onto a screen.
2. **A background alert primitive.** One user-granted, rate-limited line that a backend can push to the lens while the app is closed.
3. **A system hold-to-confirm.** An OS-drawn confirmation with a documented timing contract, or a per-page opt-out of the tap-then-hold menu.
4. **Text measurement or tab stops.** Columns of numbers cannot be aligned in a proportional font.
5. **Simulator audio and event-source injection,** plus `wearing` status events, so ring, voice and wearing flows can be tested and filmed.

## What existed before kickoff (Nov 23 2026, 13:30 IST)

Everything in the first commit (`da4fef4`) predates the hackathon:
- `app/` started as the official Even Hub `minimal` template.
- `tools/smoke.sh` is a simulator test driver.
- `research/` holds the ecosystem analysis and the idea council.
- `docs/HACKATHON.md` and the first plan.

All later commits are hackathon work. Design reviews from each build step are in `docs/reviews/`.

## Repo layout

```
app/        glasses client (Vite + TS)
server/     Walk-Away server (Fastify, gate, risk, Telegram) + tests + scripts/spike-s1.ts
docs/       PLAN, SPIKES (simulator findings), reviews/, screens/
research/   pre-kickoff research and idea council
tools/      smoke.sh (simulator automation)
```
