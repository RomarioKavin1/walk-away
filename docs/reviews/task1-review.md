# Task 1 review: CHECK screen and hold-to-place-stops

Commit `5efb6c9` against `563f3be`, reviewed 2026-11-24. No files were modified.

**Verdict: fix the blockers first.** The read path and the "tap never sends" rule are sound. Three things can make the lens say something false about money: B1 (false "ALL COVERED"), B2 (false "no answer" while stops are being placed) and B3 (the signed path has never run, and its receipt parsing is wrong for one documented response). All three are small fixes.

Checks run: `server` vitest 63/63 pass, `server` `npx tsc` clean, `app` `npx tsc --noEmit` clean.
Findings marked **(probed)** were reproduced with a scratch script that imports the real modules; the others come from reading the code.

## Blockers

### B1. A partial, wrong-side or beyond-liquidation trigger counts as full cover (probed)
`server/src/stops.ts:38-43`, `server/src/risk.ts:33-42` and `57-63`, `server/src/venue/hyperliquid.ts:88-96`

`hasStop` accepts any reduce-only trigger on the loss side of mark. It ignores the order's size, its side and whether it sits before liquidation. Three cases, each returning `ALL COVERED · safe to walk away`:

| Open order on a 2.4 ETH long (liq 1,572.8) | Lens shows | Reality |
|---|---|---|
| Stop for 0.1 ETH at 1,660 | `stop 1,660  risk $40` | 2.3 ETH has no stop |
| Reduce-only **buy** trigger at 1,500 (left over from an earlier short) | `stop 1,500  risk $424` | The venue cancels it when it triggers; no stop |
| Stop at 1,400, below liquidation | `stop 1,400  risk $664` | Liquidated at 1,572.8 first |

The first case is common: the user set a stop, then added to the position. In all three the hold is not offered, so the app blocks its own fix.

Fix:
- In `hasStop` / `existingStopPx`, require the order side to oppose the position (`'A'` for a long).
- Require the trigger to sit between mark and `liquidationPx`.
- Require the summed size of qualifying stops to be at least `|szi|`. Check how `frontendOpenOrders` reports position-level TP/SL (`isPositionTpsl`, size may be 0) and treat that as full size.
- Anything less is uncovered. A full-size reduce-only stop on top of a partial one is safe.

### B2. The client gives commit 4 s, then reports "no answer" while the server is still placing stops
`app/src/api.ts:30` and `52-53`, `app/src/main.ts:111-115`

The comment says "Commit gets a longer budget", but `commit` uses the same 4 s `TIMEOUT_MS` as every call. A commit is one state refetch (two info calls), one signed order per position in sequence, then another refetch. Three positions on testnet can exceed 4 s.

Failure: the lens shows `no answer from the server / check the exchange before retrying` while all three stops land. This is the hero beat of the demo.

Fix: give `commit` its own timeout of 15–20 s. Optionally shorten the server side too (see S1).

### B3. The signed path has never run, and the receipt parser misreports one documented status (probed)
`server/src/service.ts:131-134`, `docs/SPIKES.md` (S1 "Waiting on keys")

- `statuses[0]` can be the string `"waitingForTrigger"` (see `order.d.ts:137` in `@nktkas/hyperliquid` 0.33.3). `'error' in st` on a string throws a TypeError, the `catch` files it under `failed`, and the receipt reads `NO STOPS PLACED / FAILED ETH: Cannot use 'in' operator` for an order that was accepted. I could not confirm which status a standalone `grouping: 'na'` stop returns; that is what S1 would show.
- An unrecognised or missing response shape is counted as `PLACED`.
- The SDK already throws `ApiRequestError` on `{error}` statuses, so the `'error' in st` branch is dead. The message it throws starts with `Order 0: `, which uses 9 of the 24 characters kept.

Fix:
- Run S1 with `--send` before anything else and record the real response.
- Count a stop as placed only on `resting`, `filled` or `"waitingForTrigger"`; treat everything else as failed.
- Strip the `Order 0: ` prefix from SDK errors.

## Should-fix

### S1. Later positions are refused as stale when the venue is slow (probed)
`server/src/service.ts:125-131`, `server/src/gate.ts:37`

`fresh` is fetched once, but `now` is read per order, and the gate refuses state older than 3 s. With four positions at 1.1 s per order, the fourth returned `FAILED ARB: refused (9-stale)`. This fails safe, but "one hold puts a stop on everything" breaks on a slow testnet day.

Fix: before each order, refetch `clearinghouseState` (weight 2) when `fresh` is older than about 2 s.

### S2. The 6-per-minute limit counts orders, not holds (probed)
`server/src/gate.ts:126-131` and `143`, `server/src/service.ts:125`, `server/src/view.ts:99-106`

- With 8 uncovered positions the screen offers `HOLD = place 8 stops`; 6 are placed and 2 get `refused (12-rate)`. "After one hold" assumed all 8.
- With 3 positions, the third hold inside a minute places nothing: `NO STOPS PLACED / FAILED BTC: refused (12-rate)`. This will hit demo retakes.
- The limiter also takes a slot when the send throws.

Fix: either rate-limit per commit, or cap what the view offers at the remaining budget ("place 6 of 8 stops") and compute "After one hold" from that subset. For filming, wait a minute between takes or restart the server.

### S3. The hold fails open: only a delivered release event stops the commit
`app/src/main.ts:91-95` and `148-156`

Once `LONG_PRESS_EVENT` arrives, a timer commits at 1.5 s unless `LONG_PRESS_RELEASE_EVENT` is seen. If the release is lost (BLE drop, the app leaves the foreground mid-hold), an order is sent without a held press. A double-tap during a hold calls `shutDownPageContainer` but leaves the timer running. The server's 10 s expiry bounds this only for long suspensions.

Fix: while `hold` is set, treat every event other than `LONG_PRESS_EVENT` as a release (tap, double-tap, scroll, `FOREGROUND_EXIT`, `ABNORMAL_EXIT`, `SYSTEM_EXIT`), and call `releaseHold()` before shutting down. The S4 spike verified release in the simulator only.

### S4. The receipt cuts a price in half (probed)
`server/src/service.ts:142-143`

`.slice(0, 42)` produced `PLACED 2 STOPS · kPEPE 0.01210 · BTC 60,14` for a stop at 60,148. With three positions one coin is dropped silently and the line ends in a dangling `·`. The `FAILED` line drops coins the same way.

Fix: add whole items while they fit, then `+1 more`.

### S5. "After one hold" can promise what the gate will refuse (probed)
`server/src/risk.ts:64-71`, `server/src/stops.ts:20-22`

`assess` treats any stop `buildStop` returns as placeable. Two cases the gate then refuses with `6-stop`:
- Coarse tick: mark 0.16 with one price decimal rounds the trigger to 0.2, above mark. The lens shows `After one hold  $0` and `HOLD = place 1 stop`.
- Liquidation 0.006% away: the trigger rounds to exactly mark.

Fix: in `assess`, run the pure `check()` on the planned order and set `planned = null` when it throws. The existing "can't size a stop" row then covers it.

### S6. Both headline numbers are stated more exactly than they are
`server/src/risk.ts:45-51` and `76`, `server/src/view.ts:104-105`

- **"After one hold"** assumes every stop fills at its trigger. The order is a stop-market with a 10% limit (`stops.ts:7`), so on a thin testnet book the fill can be up to 10% worse, and past that it rests unfilled. In the screenshot `-$124` on roughly $6,200 of notional could be several hundred dollars.
- **"If you leave now"** is the loss to liquidation, or the full notional when `liquidationPx` is null, capped at account value. In `check-uncovered.png` two of three rows say `no liq`, so `-$5,597` is mostly "price goes to zero" or the whole account. For a short with no liquidation price, notional is an arbitrary figure (a 100% rise), not a bound. Probed: 30 SOL short, no liq, shows `-$2,088`.
- The cross-margin cap itself is right: summed per-position liquidation losses double-count shared equity, and `Math.min(x, accountValue)` corrects that.

Fix: write `After one hold  ≈ -$124` (`≈` renders), and when the cap binds or a liquidation price is null, label the first number as the worst case, for example `Worst case now  -$5,597` or `up to -$5,597`. This departs from the PLAN wording; say so in the README safety table if you keep it.

### S7. Covered rows overflow 42 characters (probed)
`server/src/view.ts:54`

The row is 37 characters plus the money string, so any risk of $1,000 or more is 43+, and a label over 16 characters adds more: `FARTCOIN long 10x stop 1,200     risk $1,144` is 44. The lint test never builds a covered row with a four-digit risk.

Fix: shorten the price pad to 7 and truncate the label, then add the test.

### S8. A failed BLE write is never retried
`app/src/lens.ts:51-58`

`set` records the row as drawn before the un-awaited `textContainerUpgrade` resolves and ignores rejection. One dropped write leaves an old row (`NO STOP`, or a half-filled bar) on the lens under a `live 1s` header until that row's text next changes.

Fix: on rejection, clear `current[i]` so the next frame resends it, and repaint all rows every 10 s or so.

### S9. The success receipt sits under rows that still say NO STOP; read-only still offers the hold
`app/src/main.ts:132-139`, `app/src/api.ts:19`

- For 4 s after `PLACED 3 STOPS`, rows 1–5 still read `NO STOP` and `If you leave now -$5,596`. The server has already refreshed. Fix: on an `ok` receipt, poll and redraw the body at once and keep only the receipt rows pinned.
- `readOnly` reaches the client and is ignored, so `HOLD = place 3 stops` is offered and fails after 1.5 s (`receipt-readonly.png`). Fix: in read-only mode replace the hold row with `READ-ONLY · place stops on the exchange`.

### S10. Coverage can be 6 s old under a "live 1s" header
`server/src/service.ts:35-36` and `61`, `server/src/venue/hyperliquid.ts:62` and `103`

Open orders refresh every fourth tick, but `fetchedAt` is stamped on every tick. If a stop is cancelled on the phone, `ALL COVERED · safe to walk away` stays up for up to 6 s. Separately, a slow orders fetch that started before a hold can resolve after the post-commit refresh and write the older order list back.

Fix: carry `ordersFetchedAt` and use the older of the two for the age; ignore a fetch that started before the newest applied one. Budget allows refreshing orders every second tick (about 450 weight/min of 1,200).

## Nits

- **Hold timer starts at press, not at the prepare ack** (`main.ts:86-88`, `intents.ts:37`). If prepare arrives 300 ms later than commit does, the server refuses with `not sent · committed after 1100 ms; a hold `, which is cut mid-sentence. Reword to `too quick · hold again`.
- **"PLACING 3 STOPS" during the hold** (`view.ts:114`, `hold.png`) reads as already happening. Use `keep holding · 3 stops`.
- **Hold bar width** (`main.ts:77-80`). `█` is about twice as wide as `─` in `hold.png`, so `release = cancel` slides right as the bar fills and, by my estimate from the screenshot, passes the 576 px edge at 13–14 cells. Put the hint on the row below.
- **`no liq` / `liq far`** (`view.ts:49`). A first-time user can read `no liq` as "no liquidity". The padded columns are ragged in the proportional font.
- **Overlapping polls** (`main.ts:161`, `api.ts:30`). A 1 s interval with a 4 s timeout allows four in flight; a late response can replace a newer one and its transit time is not counted in the age. Chain `setTimeout` after each poll.
- **BLE volume.** The header changes about once a second and both money rows change on most ticks, so roughly 2–3 writes per 1.5 s, plus 10 in a hold. Only the simulator has shown this to be fine. Drop the seconds clock from the header if hardware lags.
- **No auth** (`index.ts:14`, `app/vite.config.ts`). Vite with `host: true` proxies `/api` to the LAN. Anyone there can prepare, wait 1.2 s and commit, and can set `x-device` to dodge the rate limit and grow the intents map. The gate limits the damage to protective stops. Acceptable for the hackathon; do not claim the 1.2 s floor proves a physical hold.
- **No server-side guard against two `protect` runs at once** (`service.ts:111`). The client's `busy` flag covers the single-lens case.
- **Unknown coin** (`hyperliquid.ts:71`). A position in a market listed after boot throws on every fetch, so the lens is STALE for good. Reload meta once on a miss. `index.ts:10` also exits at boot if the venue is down.
- **`View.header` is never used by the client**; the `api.ts:52` comment is wrong.
- **No covered-state screenshot.** `docs/screens` has none, so the second state Task 1 names has not been seen in the simulator.

## Checked and fine

- A tap never sends: `CLICK` has no handler, and only the hold timer calls `commit`.
- Signing goes only through `Gate.submit`; read-only mode refuses in both `Service.commit` and the sender.
- Commit refetches state before building orders; a failed refetch sends nothing.
- Intents: single use (even when refused), device-bound, 1.2–10 s window.
- Release during commit, double hold, prepare resolving after release, poll redraw while holding: all behave correctly.
- Data age is skew-free (`serverNow − fetchedAt` plus local elapsed); STALE at 5 s dims the rows; OFFLINE is honest.
- A venue error cannot crash the server loop; `view: null` and error responses render sensibly.
- Polling costs about 280 weight/min against 1,200 and stops after 30 s idle.
- Rounding: 5 significant figures, `6 − szDecimals` decimals, size floored. Short stops and the half-liquidation clamp are right.

## Missing tests, most valuable first

1. `hasStop` / `assess`: partial-size stop, wrong-side trigger, stop beyond liquidation (B1).
2. Service: `"waitingForTrigger"` status, unknown response shape, sender throwing `ApiRequestError` (B3).
3. Service: slow sender with four or more positions (S1); eight positions and repeat holds against the rate limit (S2).
4. Service: position already covered at commit time sends nothing for it; a position that appears between view and commit.
5. View: covered row with risk of $1,000 or more and a long coin name (S7); receipt lines never cut a number (S4).
6. Risk: short with null liquidation; planned stop that the gate refuses (S5); cap applied to `worstAfter`.
7. Client: no tests exist. The hold state machine (release before and after 1.5 s, prepare failing, non-release event during a hold) is worth extracting into a pure reducer and testing.
