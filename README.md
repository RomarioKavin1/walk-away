# Walk-Away

**One hold puts a stop on everything.**

**Try the lens, no wallet needed:** https://walkaway-g2.vercel.app. The page runs the real Walk-Away server and lens screens on a simulated account: hold, release early, move the price, lock in profit.
**Use it on your own account:** the same site. Sign in with your wallet, authorize with one signature, and link your glasses with the code they show. See [Use it](#use-it).
**Demo video:** [`docs/demo/walkaway-demo.mp4`](docs/demo/walkaway-demo.mp4).

Walk-Away is an app for the [Even Realities G2](https://www.evenrealities.com/) smart glasses. It reads your Hyperliquid account. The only thing it can ever sign is less risk.

> You open an ETH long before dinner. In the lift you remember it has no stop.
> You open Walk-Away on your glasses: *leaving now could cost $1,240; one hold caps it at $240.*
> You hold for 1.5 seconds. The stops are on the exchange before the doors open.
> At dinner Telegram buzzes: *ETH up $91 · lock it in?* One more hold moves the stop to your entry.
> Your phone never leaves your pocket.

On your phone you can do anything. On your face you can only get safer.

- **Hackathon:** Heads Up, Even Realities × TVM Ventures × Daos Hub.
- **Track:** 2, Crypto & DeFi (Hyperliquid **testnet**), and Best Telegram integration: Telegram is the doorbell, the receipt and the only other place an order can be confirmed.

---

## What it does

| | Screen | Gesture |
|---|---|---|
| ![check](docs/screens/check-uncovered.png) | **CHECK.** Every position, which ones have **NO STOP**, how far each is from liquidation, and two numbers: *if you leave now* and *after one hold*. | **Hold 1.5 s** places a reduce-only stop on every uncovered position. Release early and nothing is sent. |
| ![hold](docs/screens/hold.png) | **The hold bar.** The bar fills while the server prepares the exact orders. | Release before it fills to cancel. |
| ![covered](docs/screens/check-since.png) | **ALL COVERED.** Each stop and its risk, plus the worst case to the stops. The *since* line is the receipt and the return card: `since 01:55 · 2 stops placed · 1 filled`. | Nothing to do. Double-tap exits. |
| ![card](docs/screens/card.png) | **CARD.** A covered position is ≥1% in profit, but its stop would still lose money. It shows one position and one offer. | **Hold** moves the stop to entry. **Tap** leaves it, and nothing is sent. |
| ![pair](docs/screens/pair.png) | **Pairing** (single-user build). In the hosted product the lens shows a link code instead, and Telegram is linked from the website. | Tap skips it. |

**Telegram** is the doorbell and the receipt, because a glasses app cannot push to the lens while it is closed. It sends:
- a receipt for every hold;
- **"⚠️ SOL stop filled · Closed 30 @ 70.92 · Realised -$28"**, even while the app is closed;
- **"📈 ETH long up $91 · lock it in?"**;
- **"You left with 2 positions without a stop · Place 2 stops?"**. Answer it with **Place**, then **Confirm** within 30 s. This is the only place Telegram can place an order, and it uses the same safety gate.

**Three gestures, one rule.** Hold means safer. Tap never sends an order. Double-tap exits. The lens has no menu, cursor or settings.

---

## Use it

You need an existing Hyperliquid account with testnet funds (Hyperliquid's testnet faucet requires a prior mainnet deposit) and a browser wallet.

1. Open https://walkaway-g2.vercel.app and press **Get started**.
2. Connect your wallet and sign in (a free signature, no transaction).
3. **Authorize:** one signature lets Walk-Away place stops for you. It can trade; it can never withdraw.
4. Open Walk-Away on your G2 (Even Hub beta) and type the code from the lens into the site.
5. Optional: **Link Telegram** for receipts, stop-filled alerts and "lock it in?".

No funds or glasses? Press **Try the lens** on the site: the same lens and the same hold, on a simulated account.

### Beta

The glasses app is a private Even Hub beta while Walk-Away is on testnet. To join, send us the email of your Even Realities account (contact details are on the DoraHacks submission page) and we'll send an invite. Judges who prefer not to install it can use the website's demo mode, which runs the same server and lens screens.

Walk-Away has been verified in `evenhub-simulator` and has not yet run on G2 hardware (see [Honest limits](#honest-limits)).

---

## Safety model

The server signs through a single function, [`server/src/gate.ts`](server/src/gate.ts). It refuses, whatever the source (lens, Telegram, or a bug):

| # | Rule |
|---|---|
| 1 | Boot fails unless the venue is `https://api.hyperliquid-testnet.xyz`. |
| 2 | The server's key signs only two action types, `order` and `cancel`. No transfer, withdraw or leverage code exists. The one `ApproveAgent` is signed by your wallet and only relayed. |
| 3 | Every order is `reduceOnly: true`. |
| 4 | The side must oppose the position, the total size must be ≤ the position, and an IOC close must be priced within 5% of mark. |
| 5 | The coin must have an open position. |
| 6 | A stop must be a stop-loss (never a TP), on the loss side of mark and before liquidation. |
| 7 | Cancels are allowed only for orders that **add** exposure, or for stops Walk-Away placed itself. It never cancels your own stop or take-profit. |
| 8 | A hold must commit 1.2–10 s after it starts, from the same account, once. |
| 9 | Venue state older than 3 s is refused; the server refetches before every order. |
| 10 | Every order traces to one hold, or to Place + Confirm from that account's linked Telegram chat. Timers and pings only *offer*. |
| 11 | Telegram is linked from the signed-in website with a one-time link; each account answers only its own private chat, and a chat linked to another account is refused. |
| 12 | At most 6 holds per account per minute. |

Below the gate sit two venue-side layers:
- The signing key is a **Hyperliquid agent wallet**: it can trade and **cannot withdraw**. Hyperliquid itself enforces that. The reduce-only rule above is Walk-Away's server policy, not a protocol guarantee.
- Hyperliquid itself rejects a TP/SL order that is not reduce-only.

Every rule above is covered by tests: [`gate.test.ts`](server/test/gate.test.ts) for rules 1–7, 9 and 12, `intents.test.ts` for rule 8, and `ask.test.ts`, `telegram.test.ts` and `tgrouter.test.ts` for rules 10–11. There are 173 server tests in all.

### Accounts, keys and sign-in

- **Sign-in** is Sign-In with Ethereum (EIP-4361). The server builds the message, which names the site's domain, a one-time nonce and a 5-minute expiry. A session lasts 12 h.
- **Authorize** is one wallet signature of Hyperliquid's `ApproveAgent` (EIP-712). The server generates the agent key and builds the payload. The chain is hard-coded to Testnet, the key expires after 170 days, and the server checks that the signer is the signed-in address before submitting. The site states the network, the permissions and the expiry before you sign; the agent address and `Testnet` appear in the wallet prompt itself. SIWE verification accepts EOA signatures only (no ERC-1271 smart-contract wallets).
- **At rest**, agent keys are encrypted with AES-256-GCM. The master key is generated on the server and never leaves it, and the account address is bound in as associated data, so one account's ciphertext can't be swapped into another's. The private key is never sent to the browser or the glasses.
- **Glasses** link with a device code: the lens shows 6 characters and you confirm them on the signed-in site, where you tick "This code is on my glasses right now". Wrong guesses are capped. At most 3 glasses per account; each gets its own token, stored on the server only as a hash and kept in the glasses app's local storage. Tokens don't expire; remove a device from the dashboard to revoke it. The website session is likewise a bearer token in the browser's local storage (12 h, no cookies).
- **Telegram** links through a one-time `t.me` link valid for 10 minutes. Whoever presses Start with it becomes the account's chat, so treat the link like a password.
- **Disconnect** deletes the account's data on the server (agent key, devices, Telegram link) and ends its sessions. Nightly backups (a root-only tarball on the same disk; the agent keys inside stay encrypted, and the master key is never included) age out within 7 days. Disconnect does not revoke the agent on Hyperliquid: with its key deleted it is unusable, but it stays listed until it expires or you remove it on Hyperliquid's API page.
- **Rate limits** are per IP for sign-in and linking, per account for the website, and per device for the lens. The API binds to loopback. Caddy terminates HTTPS on 443 (the only open port besides SSH), overwrites any client-supplied IP header with the real peer address, and caps request bodies. The site has a strict Content-Security-Policy.
- **Threat model.** "Can only get safer" is the server's policy, not a Hyperliquid guarantee. The master key and the encrypted agent keys sit on one VM: whoever compromises it could trade (never withdraw) on linked accounts until each agent is revoked or expires. Each account gets its own gate, Hyperliquid client and key (`tenants.ts`), so a bug in one account's state can't send for another.

**Numbers are honest:**
- *If you leave now* reads **up to** when it is a ceiling (no liquidation price, or capped at account value).
- *After one hold* reads **≈** because a stop-market can fill past its trigger.
- Every header shows the venue's clock and the data age, and goes `STALE` after 8 s. If the server is unreachable, the lens shows `OFFLINE` with no numbers.

---

## How it works

```
Website (web/, Vercel) ──┐                        ┌── Hyperliquid testnet (REST + one shared WebSocket)
                         ├─ HTTPS ─ Caddy :443 ─ server/ (OCI, loopback) ┤
G2 lens ⇄ Even app (app/)┘                         └── Telegram Bot API (one bot, routed by chat)
```

**`web/`** is the website: landing page, demo mode, the onboarding wizard (connect wallet → sign in → check account → authorize → link glasses → link Telegram) and a small dashboard. Vite + TypeScript, no framework, injected wallets via EIP-6963.

**`app/`** is the glasses client. It shows a link code until the device is linked, then draws 8 server-rendered rows, the data age and the hold bar (prepare → 1.5 s → commit). It holds a device token and nothing else.

**`server/`** is Node ≥ 22.12, Fastify and [`@nktkas/hyperliquid`](https://github.com/nktkas/hyperliquid). `src/multi.ts` is the hosted service; `src/index.ts` is the original single-user server.

| Module | Job |
|---|---|
| `gate.ts` | The single send path, rate-limited per hold. |
| `risk.ts`, `stops.ts` | Coverage (full size, correct side, before liquidation, valued stop by stop), the worst case now and after one hold, stop building with tick-safe rounding. |
| `view.ts` | Server-rendered lens screens: 42 columns, and only glyphs proven to render on G2. |
| `intents.ts` | Hold timing: prepare, then commit. |
| `profit.ts` | The "lock it in" offer, with hysteresis and a cooldown. |
| `fills.ts` | Stop-fill detection from the `userFills` WebSocket. It survives reconnects and dedupes by trade id. |
| `since.ts` | The receipt and return line. |
| `auth.ts` | SIWE sessions and the glasses device-code flow. |
| `agent.ts` | Builds and verifies the one-signature `ApproveAgent` and submits it to Hyperliquid. |
| `users.ts` | One directory per account: encrypted agent key, hashed device tokens, Telegram link. |
| `tenants.ts` | Builds each account's own {Hyperliquid → service → gate} stack on demand. |
| `venue/hlshared.ts` | What all accounts share per IP: one info client and meta cache, one fills WebSocket (up to 10 users), and a 1,000-weight-per-minute read budget. Lens polling slows down as more lenses are open. |
| `telegram.ts`, `tgrouter.ts` | Alerts and the Place → Confirm question; one bot, routed by chat to its account. |
| `store.ts` | Persists the stops Walk-Away placed, the ping cooldowns and the *since* line across restarts. |
| `venue/fixture.ts` | An in-memory venue, used by demo mode and dev. The lens header reads `demo` on the website and `FIXTURE` in dev. |

---

## Run it yourself

```bash
# server (multi-user)
cd server && npm install && npm test        # 173 tests
WALKAWAY_MASTER_KEY=$(openssl rand -hex 32) WALKAWAY_DATA_DIR=/tmp/wa \
  WALKAWAY_SITE=http://localhost:5174 npm run multi          # 127.0.0.1:8790
# website
cd web && npm install && VITE_API_BASE=http://127.0.0.1:8790 npm run dev
# glasses, in the simulator
cd app && npm install && VITE_API_BASE=http://127.0.0.1:8790 npm run dev
evenhub-simulator http://localhost:5173 --automation-port 9898
```

`TELEGRAM_BOT_TOKEN` enables the bot. `npm run smoke:multi` runs 17 HTTP checks against a running server (`BASE=...`).

**Production** runs one esbuild bundle under systemd on a 1 GB VM, with secrets passed as systemd credentials: `deploy/deploy.sh <host>` typechecks, tests, bundles, copies, restarts and checks `/healthz`. Caddy (`deploy/Caddyfile`) serves it at `https://129-159-20-231.sslip.io` with a Let's Encrypt certificate. The site deploys to Vercel with `VITE_API_BASE` set at build time. A packaged glasses build needs the API origin in `app/app.json` → `permissions` → `network` → `whitelist`, then `VITE_API_BASE=https://<api> npm run pack`.

**Single-user mode** (the original hackathon build, tag `hackathon-single-user`): `cd server && cp .env.example .env && npm start` with your own agent key, or `npm run fixture` for an in-memory venue with `/api/dev/*` endpoints to move prices, fire stops and press Telegram buttons.

---

## Honest limits

- **Testnet only.** Thin testnet books can fill a stop-market past its trigger; the app says "≈" for that reason.
- **Foreground-only.** The lens cannot be woken by the server, so Telegram is the wake-up channel. A glasses app cannot see phone notifications.
- **Beta cap of 10 accounts per server.** Hyperliquid allows 10 users per IP on user WebSocket subscriptions. Growing past it means more egress IPs, for example one small worker per 10 accounts (not built yet). Anyone can try the demo without an account.
- **Revocation lag.** If you revoke the agent on Hyperliquid's site instead of pressing Disconnect, holds fail until you Disconnect and authorize again.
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

Everything in the first commit (`da4fef4`, committed just after kickoff to start the repo) was written before the hackathon:
- `app/` started as the official Even Hub `minimal` template.
- `tools/smoke.sh` is a simulator test driver.
- Pre-kickoff idea research (ecosystem notes, an idea council) also existed. It isn't part of the build and is left out of this public repo.
- `docs/HACKATHON.md` and the first plan.

All later commits are hackathon work. Design reviews from each build step are in `docs/reviews/`.

## Repo layout

```
app/        glasses client (Vite + TS)
web/        website: landing, demo mode, onboarding wizard, dashboard (Vite + TS, Vercel)
server/     Walk-Away server (Fastify, gate, risk, auth, tenants, Telegram) + tests + scripts
deploy/     deploy.sh, systemd units, Caddyfile (HTTPS front)
docs/       PLAN, PRODUCT-PLAN, SPIKES (simulator findings), reviews/, screens/
tools/      smoke.sh (simulator automation)
```
