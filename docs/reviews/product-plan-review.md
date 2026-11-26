# Fable review of PRODUCT-PLAN.md (2026-11-26)

The plan is buildable, but four findings block it as written. The rate-limit maths is wrong, judges cannot install a Beta build, every request reaches the per-IP limits from a single IP behind the tunnel, and testnet funding defeats the "non-technical user" goal.

## BLOCKER

**B1. The lens polling budget is about 2.25× too optimistic.**
- `frontendOpenOrders` weighs 20 and the cap is 1,200 per minute per IP. The plan's cadence costs about 360 per minute per lens, so four lenses already exceed the cap.
- Fix:
  - poll orders every 10 s;
  - set MAX_USERS to 10 so fills fit HL's 10-user WebSocket cap;
  - drop the REST fills fallback;
  - share one InfoClient and one meta cache.

**B2. "Beta so judges can install" doesn't work.** A beta install needs an invite sent to the tester's Even account email, and it must be accepted.
- Fix:
  - judges see the video and the live website;
  - attach the `.ehpk` to the submission;
  - offer beta invites on request;
  - ask the organisers for the judges' emails.

**B3. Every request reaches the per-IP rate limits from one IP.** The server binds to loopback behind cloudflared, so all requests come from 127.0.0.1.
- Fix: key limits on `CF-Connecting-IP`, and key lens limits on the device token.

**B4. Testnet funds need a prior mainnet deposit.**
- Fix:
  - restate the goal as "an existing Hyperliquid user, with zero terminal";
  - add a logged-out demo mode on the website.

## MAJOR

**M1. Device-code phishing via a deep link** (`/link?code=`).
- Fix:
  - never auto-submit; add a confirm screen;
  - send a Telegram notice for each new device;
  - cap wrong tries per code and globally.
- The device-code flow itself is the right choice. The uid from `getUserInfo()` is a label only.

**M2. sessionStorage plus a second device breaks the journey.**
- Fix: use localStorage, a QR code or short link for the phone, the EIP-4361 message format, and a CSP.

**M3. "Reused unchanged per tenant" is false.** It requires:
- a WebSocket per instance;
- module-level constants;
- making `TelegramLink.ownerId` writable (it is `readonly` today);
- a router to handle the single-chat assumptions.

Budget 9–10 h for this.

**M4. Approve-agent.**
- Verified:
  - HL allows 3 named agents plus 1 unnamed;
  - approving the same name replaces the old agent;
  - `valid_until` is at most 180 days;
  - the nonce window is (T−2 d, T+1 d);
  - agent addresses must never be reused.
- Unverified:
  - whether any `signatureChainId` is accepted;
  - MetaMask's chain-match rule;
  - revoking through a burn address;
  - the exact error for an unfunded account.
- Fix:
  - use 170 d;
  - build the typed data at click time;
  - show HL's errors verbatim;
  - on Disconnect, delete the key server-side first;
  - spike with a real wallet first.

**M5. Custody.** Generating keys on the server is right.
- Copy must say "can trade, cannot withdraw". Reduce-only is our server's policy, not something the protocol enforces.
- Exclude the env file from backups.

**M6. The website could become a mainnet phishing surface.**
- Fix:
  - the server builds the Testnet payload itself;
  - it verifies the recovered signer matches the session address;
  - the UI shows the agent address and chain before the wallet prompt.

**M7. tsx and `npm ci` are a poor fit for a 1 GB box.**
- Fix:
  - bundle with esbuild into one `.mjs`;
  - add the systemd options `PrivateTmp`, `NoNewPrivileges` and `ProtectHome`.

## MINOR
- localStorage survives in the Even WebView, so no bridge-storage fallback is needed.
- Set `drop_pending_updates: false`.
- When one Telegram account pairs twice, the last pairing wins.
- Turn off Cloudflare Bot Fight on `api.`.
- Curl HL from OCI first.
- Backups on the same disk are acceptable for testnet only.
- Later store review will check:
  - the "no financial advice" rule;
  - the icon;
  - a privacy policy;
  - the lock test.

## Schedule
Expect about 30 h plus the steps that need the user. The riskiest pieces:
1. the approve-agent spike;
2. the refactor breaking the working demo;
3. the first real WebView → tunnel call.

Tag the current build and keep the fallback video before refactoring.

**Cut:** tenant eviction, the REST fills fallback, the dashboard mirror, a separate "delete my data", and on-chain burn as a requirement.

Sources:
- [HL rate limits](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/rate-limits-and-user-limits)
- [nonces and API wallets](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/nonces-and-api-wallets)
- [exchange endpoint](https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/exchange-endpoint)
