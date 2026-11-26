# Walk-Away as a consumer product: plan

Status: **revised after the Fable review** (`docs/reviews/product-plan-review.md`), 2026-11-26. The hackathon deadline is Sun 29 Nov 17:00 IST, about 2.5 days away.
Goal: **an existing Hyperliquid user** with a G2 goes from nothing to "my stops are on" with zero terminal, zero copied keys and zero files edited. People without funds, a wallet or glasses get a read-only **demo mode** on the website (review B4).


## Changes from the review (these override the sections below)

| # | Finding | Change |
|---|---|---|
| B1 | The polling maths was ~2.25× off (`frontendOpenOrders` weighs 20) | While a lens is open: clearinghouse every 2 s, orders **every 10 s** (~180 per minute per lens), plus the existing pre-commit refetch. **MAX_USERS = 10**, so fills fit HL's 10-user WebSocket cap. No REST fills fallback. One shared `InfoClient` and meta cache, and one shared WebSocket. Background poll every 60 s, only for Telegram-linked users. Global info token bucket of 1,000 per minute. |
| B2 | Judges can't install a Beta build without their Even emails | The judges' path is the video plus the live website (demo mode plus the real wizard). The `.ehpk` is attached to the submission, with "email us your Even account for a beta invite". Ask the organisers for the judges' emails. |
| B3 | Behind the tunnel, every request comes from 127.0.0.1 | Rate limits are keyed on `CF-Connecting-IP`, trusted only because we bind to loopback. Lens limits are keyed on the device token. |
| B4 | Testnet funds need a prior mainnet deposit | The target is restated to existing HL users. The website gets a logged-out **demo mode** that renders the lens against the fixture venue. |
| M1 | Device-code phishing via `?code=` | Never auto-submit. A confirm screen says "only if this code is on your glasses right now", and every new device triggers a Telegram notice. Wrong tries are capped per code and globally. The uid from `getUserInfo()` is a label only. |
| M2 | sessionStorage is per tab, and the second device needs a second sign-in | Session in localStorage, 12 h. The wizard shows a QR or short link for the phone. EIP-4361 message format. Strict CSP on Vercel. |
| M3 | Task 1 was underestimated | Re-estimated at 9–10 h. Constants become per-tenant options; `TelegramLink` gets a mutable owner plus a router. |
| M4 | Approve-agent details | `valid_until` = now + **170 d**. Typed data is built at click time. HL errors are shown verbatim (including the 3-named-agent limit). Disconnect deletes the key server-side first; on-chain replacement is optional. **Spike with a real wallet before the refactor.** |
| M5 | Custody copy | The site says "can trade, can never withdraw". The reduce-only rule is our server policy, not a protocol guarantee. The env file is excluded from backups. |
| M6 | Mainnet phishing surface | The server submits only a Testnet payload it builds itself, and verifies that the recovered signer equals the session address. The UI shows the agent address and chain before the wallet prompt. |
| M7 | tsx on a 1 GB box | Bundle locally with esbuild into one `.mjs`, then rsync it. No `node_modules` or tsx on the VM. systemd adds `PrivateTmp`, `NoNewPrivileges` and `ProtectHome`. |
| minor | | No bridge-storage fallback work (localStorage survives). `drop_pending_updates: false`. Last Telegram pairing wins. Cloudflare Bot Fight and browser-integrity checks off for `api.`. Curl HL from OCI first. The backups are honest (same disk, testnet). |

**Cut now:** tenant eviction, the REST fills fallback, the dashboard position mirror, the separate "Delete my data" (folded into Disconnect), and on-chain burn as a requirement.

**Revised build order:**
0. Tag `hackathon-single-user` (done) and keep the existing video as the fallback.
1. User-gated, in parallel: tunnel token, BotFather, `evenhub login`, email the organisers.
2. Deploy the existing single-user server to OCI behind the tunnel (esbuild bundle, systemd). This proves HL-from-OCI, CORS and the bundle.
3. Approve-agent spike: a throwaway page, with the user signing in their wallet.
4. Multi-tenant core (10 users, WebSocket only), then **Fable security review**.
5. Website: wizard, link-confirm, demo mode, Vercel.
6. Lens: linking and new states, `.ehpk`, private build, then beta.
7. **Fable end-to-end review**, the video, the README and the submission text.

## 0. Where we are

- The single-user server works on live Hyperliquid testnet. S1 and S5 pass, and the hold → stop flow works end to end. There are 145 tests.
- Setup today is for developers only:
  - clone the repo and install Node;
  - generate an API wallet on the HL site and copy its private key;
  - edit `server/.env`;
  - run the server locally;
  - run the simulator, or pack an `.ehpk` with a tunnel and a token.
- Infrastructure is available:
  - OCI_AMD_1 (x86, 2 vCPU burst, 1 GB RAM, idle) hosts the backend;
  - Vercel (logged in) hosts the website;
  - the user's Cloudflare domain will provide a named tunnel (no open ports);
  - the user creates the Telegram bot via BotFather;
  - the user's Even Hub developer account (`evenhub login` not done yet) will distribute the `.ehpk`.

## 1. The consumer journey (target)

1. **Website** (`walkaway.<domain>` or `*.vercel.app`): a landing page with the pitch and safety promises → **Get started**.
2. **Connect wallet:** an injected wallet (MetaMask, Rabby, Coinbase extension; EIP-6963 discovery).
   - On mobile, a wallet's in-app browser works.
   - WalletConnect is out of scope for v1. It needs a project id and adds about 200 KB.
3. **Sign in:** a `personal_sign` of a message stating domain, address, nonce and expiry. The server issues a session token, held in memory and sessionStorage with a 12 h TTL.
4. **Check account:** the server reads HL testnet for this address.
   - If it has no account or a zero balance, show "Get test funds" with a link to the faucet and the mainnet-deposit caveat. Re-check with a button.
5. **Authorize Walk-Away** (one signature):
   1. The server generates a fresh agent keypair for this user and stores it encrypted.
   2. It returns the EIP-712 `ApproveAgent` typed data:
      - `agentName "walkaway valid_until <now+180d>"`;
      - `signatureChainId` = the wallet's current chain id, because MetaMask requires the domain chainId to match;
      - `hyperliquidChain: "Testnet"`.
   3. The user signs, and the server submits `/exchange approveAgent` with that signature.
   4. The server verifies with `info extraAgents`.
   5. Copy on the page: "This key can place and cancel orders. It can never withdraw or transfer. It expires in 180 days."
6. **Link glasses** (device-code flow, like TV apps):
   1. The `.ehpk` shows `walkaway.<domain>/link · code K7M 2QX` on the lens.
   2. The user types the code on the website (signed in), and the lens gets a device token.
   3. The token is stored with `bridge.setLocalStorage`, because WebView localStorage can be lost on Android.
7. **Link Telegram** (optional but recommended): a button opens `t.me/<bot>?start=<one-time token>`.
   - One tap of Start pairs the chat, and that Telegram user becomes the owner. Owner-only buttons apply as today.
8. **Done:** the dashboard shows:
   - each position, covered or uncovered (read-only mirror of CHECK);
   - linked glasses (revoke);
   - Telegram (unlink);
   - authorization expiry;
   - **Disconnect**: delete the key server-side and sign an `approveAgent` replacing `walkaway` with a burn address, so the old key is dead on-chain;
   - **Delete my data**.
9. **On the glasses** the product is unchanged: CHECK, hold, receipt, CARD and the since line. New lens states:
   - "Link this device" (code);
   - "Account not authorized: finish setup on the website";
   - "No open positions";
   - "Server unreachable".

## 2. Architecture

```
G2 (.ehpk, Even app WebView) ──HTTPS──┐
Website (Vercel static, Vite+TS) ──HTTPS──► api.<domain> ─ Cloudflare named tunnel ─► OCI_AMD_1:127.0.0.1:8790
Telegram ◄──long polling── server                       Node 22 + tsx, systemd, data/ (JSON per user, 0600)
                                   server ──REST/WS──► api.hyperliquid-testnet.xyz
```

### Backend (multi-tenant refactor of `server/`)

- **`users.ts`, a UserStore.** One directory per wallet address: `data/users/<addr>/{user.json, state.json, telegram.json}`.
  - `user.json` holds:
    - the address;
    - the encrypted agent key (AES-256-GCM; key from `WALKAWAY_MASTER_KEY`, 32 random bytes in `/etc/walkaway/env` with mode 0600; IV per record; the address bound as AAD);
    - agent address, agent expiry, approval status;
    - device tokens (sha256-hashed, with names and last-seen);
    - created and lastSeen times.
  - Atomic writes (tmp + rename).
  - JSON files instead of SQLite: no native build on a 1 GB box, and it fits the expected scale (tens of users). Write `users.ts` behind an interface so SQLite can replace it.
- **`tenants.ts`, the runtime registry.** It builds `{Hyperliquid venue, Service, Store, TelegramLink}` per user, lazily, on first need. Idle tenants are evicted after 30 min without lens or Telegram activity, and their timers stop.
  - The existing `Service`, `Gate`, `risk`, `view`, `profit`, `since` and `fills` modules are reused unchanged per tenant. The gate stays the only send path, per tenant, with that tenant's agent key.
- **Shared Hyperliquid read capacity.** HL limits are per IP:
  - REST info weight is 1,200 per minute;
  - WebSocket allows at most 10 unique users across user-specific subscriptions.

  Today a lens polls about 480 weight per minute and the background poll costs about 66 per minute per user. So:
  - **Lens polling budget:** cut `clearinghouseState` to every 2 s and open orders to every 4 s while a lens is open (about 160 per minute). That allows about 4 concurrent lenses with headroom. A global token bucket (1,000 per minute) sits in front of all info calls. When the bucket is low, ticks slow down instead of erroring.
  - **Background watch** runs only for Telegram-linked users, which is what the background is for (fill alerts, "left uncovered", profit pings):
    - open orders and clearinghouse every 60 s;
    - fill detection via one shared WS connection, `userFills` for up to 10 users;
    - beyond 10, fall back to REST `userFillsByTime` every 60 s.
  - **Capacity guard:** `MAX_USERS` (default 25). Beyond it, the site shows "Walk-Away is full during the beta". This is honest and keeps the IP inside its limits.
- **Auth.**
  - Web: the SIWE-style nonce (5 min, single use) → session (random 32 B, sha256 stored, 12 h).
  - Lens: device token (random 32 B, sha256 stored, no expiry, revocable).
  - All bearer tokens, no cookies (cross-origin, so no CSRF surface).
  - Per-IP rate limits:
    - `auth` 10 per minute;
    - `device/start` 5 per minute;
    - lens routes 120 per minute;
    - body limit 8 KB.
- **CORS.** Web routes allow only the Vercel origin(s). Lens routes allow `*`, with bearer auth only (the Even WebView origin is not a stable web origin).
- **Telegram.** One bot.
  - **Inbound:** route by chat id to the tenant whose link owns that chat. `/start <token>` pairs a new chat. Anything else from an unknown chat gets one static reply ("Set up at walkaway.<domain>").
  - **Pairing:** `TelegramLink` gains a mutable `ownerId`, set to `from.id` at pairing and persisted, so per-user owner-only buttons work without env config.
- **Testnet only**, enforced as today: `assertTestnetUrl`, `hyperliquidChain: "Testnet"` hard-coded in the approve flow.
- **Ops.**
  - systemd `walkaway.service`: user `walkaway`, `MemoryMax=350M`, `NODE_OPTIONS=--max-old-space-size=256`, `Restart=always`, `ProtectSystem=strict`, `ReadWritePaths=/var/lib/walkaway`.
  - systemd `cloudflared.service` with the tunnel token.
  - journald capped with `SystemMaxUse=200M`.
  - A nightly `tar` of `/var/lib/walkaway` to `/var/backups/walkaway`, keeping 7.
  - Deploy: `deploy.sh` = rsync → `npm ci --omit=dev` (tsx moves to dependencies) → `systemctl restart`. `GET /healthz` checks it.
  - A 1 GB swapfile if none exists. Node 22 from NodeSource.

### Website (`web/`, new, Vercel)

- Vite + TypeScript, no framework (small and fast), static.
- Pages: `/` (landing), `/start` (wizard steps 2–7), `/link` (enter glasses code, deep-linkable with `?code=`), `/app` (dashboard).
- `VITE_API_BASE=https://api.<domain>`.
- The visual design follows the lens: black, phosphor green, mono numerals.
- The agent private key never touches the browser. The browser only signs typed data.

### Glasses app (`app/`)

- `VITE_API_BASE` is baked in, and `app.json` whitelists `https://api.<domain>`.
- The device token is stored via `bridge.setLocalStorage`, with a WebView localStorage fallback.
- New lens screens: link-device (code plus `walkaway.<domain>/link`), not-authorized, no-positions, unreachable.
- The Telegram pairing screen is removed from the lens; it moves to the website.
- Packaging: `npm run pack` → `walk-away.ehpk`, a 24×24 icon, a store tagline and description.
- Distribution is the **user's action**: `evenhub login`, `evenhub create` (private build) → test on the simulator, then promote to **Beta** so judges and testers can install it. Store review is the next step, after the hackathon.

## 3. Security model (for review)

| Asset | Protection |
|---|---|
| Agent keys (can trade, cannot withdraw) | AES-256-GCM at rest, master key only in the systemd env file (0600, root:walkaway). Never logged, never returned by any API. 180-day on-chain expiry. Disconnect kills it on-chain. |
| Funds | Never custodied. The agent cannot withdraw (HL protocol). The gate allows only reduce-only stops on the loss side and cancels of Walk-Away's own stops, for every tenant. |
| Sessions and device tokens | Random 256-bit, stored hashed, revocable. Device tokens are scoped to lens routes only (cannot authorize agents, link devices or delete data). |
| Device-code linking | 6-char code from a 32-letter alphabet (about 1e9), 10-min TTL, single use, linking requires a signed-in web session, 5 wrong tries per session. The lens poll secret is separate from the code. |
| Telegram | Start token single use (10 min). Owner = the user who pressed Start. Only the owner's chat can answer. Strangers get one static reply. |
| Tenant isolation | Every lens and web route resolves the tenant from the token only; no address parameters are trusted. One tenant's error or rate limit can't stall others (per-tenant timers, shared token bucket with fairness). |
| Server compromise | Worst case: an attacker with root reads the master key, bypasses the gate, and trades (but cannot withdraw) on every authorized account until expiry or disconnect. Mitigations: testnet only, small user count, 180-day expiry, dashboard Disconnect. Documented as a known risk for a mainnet version (HSM/KMS, shorter expiry). |

## 4. Build order (with checkpoints)

| # | Task | Est. | Checkpoint |
|---|---|---|---|
| 1 | Multi-tenant core: `users.ts` (crypto store), `tenants.ts`, token bucket, auth (nonce/session/device), route split, Telegram router + mutable owner. Existing tests stay green; new tests for crypto, auth, device flow, tenant isolation, Telegram routing. | 6 h | `npm test`; fixture mode still works single-user |
| 2 | Approve-agent flow: typed data, submit, verify `extraAgents`, revoke/replace. Unit tests with a local viem wallet (signature recovery matches the SDK's own signer). | 2 h | Typed data byte-identical to `@nktkas/hyperliquid`'s signer |
| 3 | Deploy: OCI_AMD_1 provisioning (node, user, dirs, swap, systemd, journald cap), cloudflared tunnel (user supplies the token), `deploy.sh`, `/healthz`. | 2 h | `https://api.<domain>/healthz` green |
| **R1** | **Fable security review of tasks 1–3** (auth, crypto, tenant isolation, ops) → fix | 1.5 h | |
| 4 | Website: landing, wizard, link page, dashboard; deploy to Vercel. | 5 h | User completes onboarding with their real wallet (they sign; I watch) |
| 5 | Glasses app: device linking, new states, bridge storage, prod build, `.ehpk` + icon + listing copy. | 2.5 h | Simulator against the production API; `.ehpk` builds clean |
| 6 | User actions: `evenhub login` → private build upload → Beta. Telegram bot token into the server env. | user | Real Telegram pairing works |
| **R2** | **Fable end-to-end review** (consumer UX walk-through + final security pass) → fix | 1.5 h | |
| 7 | Re-record the demo: website onboarding (Chrome screenshots) → glasses (live testnet) → real Telegram. Update the README and submission text. | 2 h | Video ≤ 3 min |

About 22 h of work for me against about 60 h on the clock.

**Cut line** (in order, if time runs short):
1. "Delete my data" becomes a Telegram command;
2. the read-only dashboard mirror is dropped (wizard plus device and Telegram management only);
3. the WS fill sharing is dropped (REST fallback only).

The single-user local mode stays working throughout as the fallback for the submission.

## 5. Open questions for the reviewer

1. Is server-side agent-key generation + encrypted storage the right custody model for a consumer beta, versus asking the user to paste an HL-generated API key? (Proposed: server-generated; the user never handles a key.)
2. Is a device-code flow the right way to bind a G2 to an account, given Even exposes `getUserInfo()` (uid) but no auth?
3. Are the HL rate-limit numbers and the capacity plan (tiered polling, token bucket, 10-user WS cap, MAX_USERS) sound?
4. Which parts are riskiest in 2.5 days, and what should be cut first?
5. Anything in Even Hub review rules (network whitelist, exit dialog, 5-min lock test, icon) likely to bite?
