# Handoff: resume the Walk-Away consumer build on OCI_ARM_1

Written 2026-11-26 (~20:30 IST) when the session moved from the laptop to `OCI_ARM_1`. Read this first, then `docs/PRODUCT-PLAN.md` (top section) and the two reviews in `docs/reviews/`.

## Rules that always apply
- **Never add Claude or Co-Authored-By attribution** to commits or PRs. Plain commit messages only.
- **Hyperliquid testnet only.** No custody. No keys in the repo or the client bundles.
- **The user signs wallet prompts and handles credentials.** Never ask for tokens in chat; they install them on the server themselves.
- **Hackathon:** "Heads Up: Even Realities" (DoraHacks). The user's target is to submit by **Sun 29 Nov 17:00 IST**; the hard deadline is Mon 30 Nov 01:29 IST. Only code written after Nov 23 counts.
- **Be mindful of OCI resources.** OCI_AMD_1 has 1 GB RAM.
- **Review with Fable after each major task** (the user's standing request).

## Where things are
| What | Where |
|---|---|
| Repo | github.com/RomarioKavin1/walk-away (private). On this box: `~/walk-away` |
| Fallback build | git tag `hackathon-single-user` (single-user app + the first demo video `docs/demo/walkaway-demo.mp4`) |
| Production API | **OCI_AMD_1** (129.159.20.231), systemd `walkaway.service`, `127.0.0.1:8790`, bundle `/opt/walkaway/walkaway.mjs`, data `/var/lib/walkaway` (0700, user `walkaway`) |
| Secrets on AMD | `/etc/walkaway/` (root 700): `env` (site, port, MAX_USERS), `master.key` (AES key, generated on the box, never leaves it), `telegram.token` (EMPTY until the user adds it), `cloudflared.token` (NOT YET CREATED). Passed to services via systemd `LoadCredential`. |
| Tunnel | `walkaway-tunnel.service` (cloudflared, DynamicUser). It starts once `/etc/walkaway/cloudflared.token` exists. |
| Deploy | `deploy/deploy.sh OCI_AMD_1`: typecheck, tests, esbuild bundle, scp, restart, `/healthz`. Works from this box via the `OCI_AMD_1` ssh alias. |
| Website | `web/` (Vite + TS, no framework). Vercel project `walkaway-g2` under team `romario-kavins-projects` (`vercel link --yes --project walkaway-g2 --scope romario-kavins-projects`). Not deployed yet: it needs `VITE_API_BASE`. |
| Glasses app | `app/`. `VITE_API_BASE` is baked in at build time. The device token lives in localStorage (`walkaway.device`). |
| Old single-user server | `server/src/index.ts` (`npm start`, `npm run fixture`). Still works and is used by the old scripts. |

## Architecture (multi-user, `server/src/multi.ts`)
- **Website** (session bearer). These routes:
  - `/auth/challenge` and `/auth/verify`: SIWE, EIP-4361, server-built message;
  - `/me`;
  - `/agent/prepare` and `/agent/approve`: one signature of EIP-712 `ApproveAgent`. The server generates the agent key (memory only until HL says ok), Testnet is hard-coded, and the signer must equal the session address;
  - `/devices/link` and `DELETE /devices/:id` (max 3 per account);
  - `/telegram/start` (one-time `t.me/<bot>?start=` link) and `/telegram/unlink`;
  - `/account/disconnect`.
- **Glasses:**
  - `/api/link/start` and `/api/link/poll`: device-code flow. The 6-character code shows on the lens and is confirmed on the website.
  - `/api/view|prepare|commit|abort|dismiss`, with the device bearer.
- **Demo:** `/demo/view|prepare|commit|abort|dismiss|move`, an in-memory fixture with header `demo`, at most 3 sessions per IP with LRU eviction.
- **Per account:** `tenants.ts` builds `{Hyperliquid(own key) → Service → Gate}`. The gate is still the only send path.
- **Shared Hyperliquid layer:** `venue/hlshared.ts` holds the per-IP pieces: one InfoClient and meta cache, one WebSocket for fills (at most 10 users), and a 1,000 weight/min read budget. Lens polling stretches with the number of open lenses (`tickFor`). Website reads use their own 120/min bucket. Sends don't wait on the budget.
- **Telegram:** `tgrouter.ts` runs one bot and routes by chat. The person who presses Start becomes the owner. A chat already linked to another account is refused (`/unpair` first). Handlers don't block.
- **User data:** `users.ts` keeps one directory per address. Agent keys use AES-256-GCM with the address as AAD; device tokens are stored as sha256 hashes.

## Verified
- 171 server tests (`cd server && npx vitest run`).
- `npm run smoke:multi` (17 HTTP checks) passes against production over an SSH tunnel: `ssh -f -N -L 18790:127.0.0.1:8790 OCI_AMD_1`, then `BASE=http://127.0.0.1:18790 npm run smoke:multi`.
- **S6:** one-signature approve with the user's real wallet. Hyperliquid listed the key.
- **Glasses, on the laptop simulator against a local multi server:**
  - unlinked → link screen with a code;
  - linked → the real testnet account;
  - hold → `PLACED 1 STOP · SOL 69.47`.
- Website landing, demo hold, and wallet discovery (MetaMask), tested in Chrome on the laptop.

## Blocked on the user (ask for these, don't do them)
1. **Cloudflare named tunnel:**
   - hostname `api.<their domain>` → `HTTP localhost:8790`;
   - token installed on AMD: `sudo install -m600 /dev/stdin /etc/walkaway/cloudflared.token`;
   - Bot Fight Mode off for that host;
   - **they tell us the hostname.**
2. **Telegram bot** from @BotFather: `sudo install -m600 /dev/stdin /etc/walkaway/telegram.token` on AMD, then `sudo systemctl restart walkaway`.
3. **`npx evenhub login`** for the `.ehpk` upload (private build, then Beta).
4. **Website address:** keep `walkaway-g2.vercel.app` or use a custom domain. `WALKAWAY_SITE` in `/etc/walkaway/env` must equal it exactly, because it is the SIWE domain.
5. ~~On this box: `gh auth login`, `vercel login`, Claude Code login~~ (done 2026-11-26).

**API ADDRESS DECISION (2026-11-26):** the user has no domain, so the Cloudflare tunnel is NOT used (`walkaway-tunnel` disabled; its token stays in /etc/walkaway). Instead **Caddy** on OCI_AMD_1 serves `https://129-159-20-231.sslip.io` (Let's Encrypt via TLS-ALPN, port 443 open in iptables + OCI; port 80 closed). `deploy/Caddyfile` overwrites `CF-Connecting-IP` with the real peer, so `clientIp()` in multi.ts is unchanged (spoofing verified to not bypass limits). Telegram bot @EvenWalkawayBot is live. Website deployed to https://walkaway-g2.vercel.app with a strict CSP (verified in headless Chromium: no CSP errors, demo hold works). Commits in this repo use `romario7kavin@gmail.com` (repo-local git config), which is on the Vercel account, so `cd web && vercel deploy --prod --build-env VITE_API_BASE=https://129-159-20-231.sslip.io` works from the checkout. (Older commits by `hello@decimal.at` were blocked by Vercel.) Cloudflare API token (tunnel edit, IP-locked to OCI_ARM_1) at `~/.config/walkaway/cloudflare.token`; unused now.

**2026-11-27: Impeccable redesign + full Fable analysis.** Web redesigned (exit-signage world, `web/DESIGN.md`); judging review ~80/100 (top-3 Track 2); ops fixes (systemd backup timer since cron isn't installed, Caddy Restart=always, deploy rollback via walkaway.mjs.prev, shared-WiFi demo limits, Telegram start retry); correctness fixes (no false ALL COVERED, idempotent device poll, fill count only when watched, unknown vs empty account, web session/loop handling). 174 tests. **Still open, user-gated:** controlled reboot test of OCI_AMD_1 (blocked for Claude), confirm the OCI public IP is reserved, external uptime check, repo history scrub + public, evenhub login + upload, wallet acceptance test, new video (laptop), direct invite contact. **Suspected, unconfirmed (need testnet/device):** child TP/SL of an unfilled parent counted as cover (hyperliquid.ts frontendOpenOrders); post-hold NO STOP flicker up to 10 s; agent approve throw-after-accept leaves a dead key; lost LONG_PRESS_RELEASE still commits; all glasses share device id 'lens'.

**Fable end-to-end review (2026-11-26 night):** security review = no Critical/High; UX review found the web glasses-link form could never submit (fixed, verified with mocked API in Chromium). Fixed and deployed: invite allowlist support (`WALKAWAY_ALLOWLIST` in /etc/walkaway/env, OFF until the user gives addresses), old-chat warning on Telegram re-link, Caddy timeouts/HSTS/nosniff, deploy ships Caddyfile (Caddy admin is off → restart, not reload), tunnel removed, IPv6 default-deny, root-only backups, no `?code=` prefill, Telegram wait state, demo reset, mobile wallet deep link, welcome banner. **Still open:** the user's decisions on the allowlist and the public-repo history scrub (commit emails, HANDOFF, research/ files); the "Source on GitHub" footer 404s while private; re-record the video; the acceptance test with the user's wallet; agent address not shown before signing (M6); later items in the security review (link-code flooding, ProtectProc etc.).

**Done since handoff (2026-11-26, OCI_ARM_1):** README rewritten for the hosted product and Fable-reviewed; store icon + listing in `app/store/`; web lens uses classes (no inline styles), so the CSP can be strict.

**Open from the README review:** the site doesn't show the agent address before the wallet prompt (plan M6); the site's "ask for an invite" link points at `REPO#beta` in a **private** repo.

## Next steps once the hostname exists
1. AMD:
   - set `WALKAWAY_SITE=https://<site>` in `/etc/walkaway/env`;
   - start the tunnel: `sudo systemctl enable --now walkaway-tunnel`;
   - check `https://api.<domain>/healthz` and a CORS preflight from the site origin.
2. Web:
   - add a CSP to `web/vercel.json`, with `connect-src 'self' https://api.<domain>`;
   - deploy: `cd web && vercel deploy --prod --build-env VITE_API_BASE=https://api.<domain>`.
3. Glasses:
   - `app/app.json`: whitelist `https://api.<domain>` (replace `walkaway.example.com`);
   - `VITE_API_BASE=https://api.<domain> npm run pack`;
   - the user uploads it via `evenhub` (private build, then Beta);
   - add an icon and store copy.
4. **Acceptance test** (the user drives with their wallet): onboarding wizard → authorize → link the simulator or glasses with its code → link Telegram → hold → receipt in Telegram.
5. **Fable end-to-end review** (consumer UX plus the final security pass), then fix what it finds.
6. **Re-record the demo.** `tools/demo/record.py` drives the simulator, which is **GUI only**, so record on the laptop, or capture the website with headless Chrome here. Then update the README with the product setup, the security model, and links to the site and video. Write the DoraHacks text and offer beta invites.
7. **Before going public:** decide on removing `research/evenhub-docs.md` (contains a staff email), `research/catalogue-raw.json`, `research/council/r1-judge-strategist.md`, and the to-do list in `docs/HACKATHON.md`. Remove them from git history too.

## Known gaps and notes
- An agent revoked on Hyperliquid before its expiry isn't detected: holds fail until Disconnect.
- The `evenhub-simulator` needs a desktop and doesn't run on this headless box. Lens checks here can use `curl` against `/api/*`, or the laptop.
- `server/.env` (the single-user testnet agent key, used by `demo:open`, `spike:*` and `dev-seed-user`) was **not** copied here. If the user wants it, they `scp` it themselves.
- The user's testnet account `0x1524…F004` has open ETH long, BTC short and SOL long positions, each covered by a Walk-Away stop.
- Local dev of the multi server: `WALKAWAY_MASTER_KEY=$(openssl rand -hex 32) WALKAWAY_DATA_DIR=/tmp/wa WALKAWAY_SITE=http://localhost:5174 npm run multi`, and in `web/`, `VITE_API_BASE=http://127.0.0.1:8790 npm run dev`.
