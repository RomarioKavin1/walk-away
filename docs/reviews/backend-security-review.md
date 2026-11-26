# Fable security review: multi-user backend (2026-11-26)

There is no CRITICAL finding:
- no route lets one user read or act on another account;
- only server-built Testnet `approveAgent` actions are submitted;
- every tenant send goes through `Gate.submit`.

The problems are availability (the shared HL budget) and the correctness of the user journey.

## HIGH
- **H1.** `/me` → `accountOf` has no single-flight and draws on the same bucket as order sends, so a few throwaway wallets can starve stop placement for everyone.
- **H2.** The budget doesn't hold at design capacity:
  - 10 lenses at 180/min each exceeds 1,000;
  - `view()` re-fetches on every request while state is null;
  - devices per account are unbounded, and the hold limiter counts per device.
- **H3.** Demo mode can be locked out by one IP holding 50 client-chosen ids.
- **H4.** The capacity cap is checked only in `prepare`, so concurrent approvals exceed it.
  - Expired agents still count as active.
  - `prepare` writes a user directory and keys for any signed-in address.
  - The pending maps are never swept.

## MEDIUM
- **M1.** Wrong-code counters are keyed by session (they reset when you sign in again), and the global cap also refuses correct codes.
- **M2.** A confirmed but uncollected code leaves an orphaned device.
- **M3.** `approve` drops the key after HL has accepted it whenever the `extraAgents` check lags. `v` of 0/1 is not normalized.
- **M4.** One undecryptable record crash-loops the server.
- **M5.** `/auth/signout` is unlimited and rewrites `sessions.json`, and expired sessions are never swept.
- **M6.** Per-IP limits are weak for IPv6 (key on the /64). A full pending pool refuses new requests instead of evicting the oldest.
- **M7.** Telegram:
  - one Start tap can steal a chat already paired to another account;
  - grammY processes updates sequentially, so one slow handler blocks the rest;
  - two accounts can end up paired to the same chat;
  - bad `/start` replies aren't throttled.
- **M8.** A `watchFills` unwatch racing a subscribe leaks a WebSocket slot.
- **M9.** Deploy:
  - cloudflared runs as root;
  - the master key is in the environment (`/proc/<pid>/environ`);
  - use `StateDirectory` and `mktemp`;
  - backups keep disconnected users' encrypted keys for 7 days.

## LOW
- The store and Telegram files are not written atomically.
- Disconnect can race state writes and resurrect a user.
- `normAddress` errors return 500.
- GCM decryption doesn't pin `authTagLength`.
- `accountCache` and the rate-limiter prune are unbounded.
- Revoked agents aren't detected.
- The sender waits after the gate's staleness check.
- `/healthz` exposes internals.
- CORS preflight through the tunnel is untested.

The fixes are listed in the commit that follows this file.
