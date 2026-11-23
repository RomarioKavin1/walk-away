# Task 1 fix verification

Commit `243bc0e` against `5efb6c9`, checked 2026-11-24. No source files were modified.

**Verdict: ready for Task 2 once N1 and N2 are fixed (both small).** No blockers. All three original blockers are closed in code. The signed path has still never run against testnet (B3), so run spike S1 with `--send` the moment keys exist.

Checks run: `server` vitest 88/88 pass, `server` `npx tsc` clean, `app` `npx tsc --noEmit` clean.
Findings marked **(probed)** were reproduced with a scratch script importing the real modules; the rest come from reading the code.

## Verdicts on the original findings

| # | Verdict | Reason | Where |
|---|---|---|---|
| B1 | fixed | Cover needs opposite side, loss side of mark, before liquidation and full summed size; `isPositionTpsl` counts as full; shorts mirrored. Risk figure for split-price cover is wrong, see N1 | `stops.ts:48-65`, `risk.ts:56-61`, `hyperliquid.ts:107` |
| B2 | fixed | Commit has its own 20 s timeout | `app/src/api.ts:32,54` |
| B3 | partly fixed | Parser accepts only `resting`, `filled`, `waitingForTrigger`, `waitingForFill`; anything else is `unconfirmed`; `Order N:` prefix stripped. S1 is still "Waiting on keys", so the real response is unseen | `service.ts:43-49,173-175`, `docs/SPIKES.md:5` |
| S1 | partly fixed | The loop refetches, but with `orders: false`, which cannot freshen `fetchedAt` on the real adapter. See N2 | `service.ts:159-166` |
| S2 | fixed | Limit is per hold; a ticket covers up to 20 actions for 30 s; forged and expired tickets are refused | `gate.ts:142-167`, `service.ts:134-140` |
| S3 | partly fixed | Any event during a hold cancels it, including double-tap and exits. A lost release with no other event still commits, see N5 | `main.ts:182-185` |
| S4 | fixed | `pack()` adds whole items, then `+N more` | `view.ts:58-66`, `service.ts:182-183` |
| S5 | fixed | `plan()` runs the gate's `check()`; refused stops are not offered or counted | `risk.ts:41-50`, `view.ts:143-146` |
| S6 | fixed | `up to` when capped or no liquidation price; `≈` on the after and covered numbers. README does not mention the wording change | `view.ts:119,131,137`, `risk.ts:91` |
| S7 | fixed | Label capped at 14, price pad 7. Probed worst realistic row is 42; overflows only at risk of $1,000,000 or more (43) | `view.ts:68-76,86` |
| S8 | fixed | A failed or `false` write forgets the row; full repaint every 10 s | `lens.ts:55-73`, `main.ts:190-193` |
| S9 | fixed | Receipt is a pinned overlay, the body polls at once; read-only view has no `hold`, so the client cannot start one | `main.ts:65-69,152-153`, `view.ts:139-142` |
| S10 | fixed, with side effects | Age uses the older of the two fetches; older responses are dropped in both adapter and service. Causes N2, N3 and N4 | `hyperliquid.ts:96-113`, `service.ts:84-91` |
| Nit: hold timer vs prepare ack | fixed | Client waits 1.3 s from the ack; receipt reads `not sent · hold again` | `main.ts:143-144`, `service.ts:128` |
| Nit: "PLACING 3 STOPS" | fixed | `keep holding · 3 stops · release = cancel` (41 chars, fits in `hold.png`) | `view.ts:148` |
| Nit: hold bar width | fixed | Bar is alone on its row | `main.ts:98-101` |
| Nit: `no liq` | fixed | Now `no liq price` | `view.ts:80` |
| Nit: overlapping polls | fixed | Chained `setTimeout`. Two one-off `poll()` calls can still overlap the loop; harmless | `main.ts:83-86,153,186` |
| Nit: BLE volume | not fixed | Seconds clock still in the header, plus 8 writes every 10 s. Needs hardware to judge | `main.ts:47,190` |
| Nit: no auth | won't fix (acceptable) | Unchanged; the gate limits damage to protective stops | `index.ts:25`, `app/vite.config.ts:6` |
| Nit: two `protect` runs | fixed | `committing` flag, set with no await between check and set, cleared in `finally` | `service.ts:133-146` |
| Nit: unknown coin | partly fixed | Meta reloads on a miss. Boot still exits if the venue is down | `hyperliquid.ts:75`, `index.ts:18` |
| Nit: `View.header` unused | fixed | Client uses it | `main.ts:41` |
| Nit: covered screenshot | fixed | `check-covered.png` added. The other three predate the price change, see N8 | `docs/screens` |

## New findings

### Should-fix

**N1. Split-price cover understates the risk under "ALL COVERED" (probed)**
`server/src/stops.ts:63-64`, `server/src/risk.ts:58-60`

Coverage sums sizes across stops but reports only the nearest price, and risk is computed as the full size stopping there.

- Scenario: 2.4 ETH long, stops of 0.1 at 1660 and 2.4 at 1600. The lens shows `stop 1660  risk $40` and `Worst case to stops ≈ -$40`. The real loss to the stops is $178.
- This is the state the app creates itself: a `PART STOP` row, then a hold, leaves the old partial stop plus the new full-size one.
- Fix: walk qualifying stops nearest-first, take each one's size until the position is full, and sum the loss per tranche. Show the price of the last stop needed.

**N2. The between-orders refetch cannot freshen state on the real adapter (probed)**
`server/src/service.ts:160`, `server/src/venue/hyperliquid.ts:113`

`refresh(false)` reuses cached orders, and `fetchedAt` is now the older of the two fetches, so the refetched state can be as old as before. The gate then refuses with `9-stale`.

- Probe with adapter-style timestamps, 5 positions at 1.1 s per order: `PLACED 3 STOPS`, then `FAILED C3 refused 9-stale · +1 more`.
- The S1 test passes only because its fake venue stamps every fetch as now (`service.test.ts:13`). The fixture venue does the same.
- On testnet the outcome depends on when the background loop last fetched orders, so it is intermittent.
- Fix: call `this.refresh(true)` in the loop (weight 20 per refetch is affordable). Add a test whose fake venue keeps `fetchedAt = min(now, ordersAt)`.

**N3. A background tick can hide the new stops for one tick after a PLACED receipt**
`server/src/service.ts:77,84-91,180`

The service drops any refresh older than the newest applied one. If a background `refresh(false)` starts during the post-commit `refresh(true)` and returns first, it is applied with the old cached orders and the post-commit result is dropped.

- Result: the lens shows `PLACED 2 STOPS` over rows that still say `NO STOP` for about 1.5 s. This is the S9 symptom, on perhaps one hold in four.
- Not visible in fixture mode, where every fetch returns fresh orders.
- Fix: skip background ticks while `committing` is set (`if (!this.committing) await this.refresh(...)`).

**N4. Normal data age now runs to about 4 s, close to the 5 s STALE line**
`server/src/service.ts:36-37`, `app/src/main.ts:12`

Orders refresh every second tick, so the oldest data is up to `3 s + 2 × fetch latency` old. The header will cycle `live 1s` to `live 4s`.

- With fetch latency near 1 s the header flips to `STALE 5s` and the rows dim, every few seconds, with nothing wrong.
- Not visible in fixture mode.
- Fix: fetch orders on every tick (about 700 weight/min of 1,200), or raise `STALE_MS` to 8 s.

**N5. A stalled hold timer can still commit with no finger down**
`app/src/main.ts:122-126`

If the timer stalls (SPIKES records this in the simulator) and the release event is lost, the hold stays open. When the timer resumes it sees `p >= 1` and commits. The server's 10 s intent expiry is the only bound.

- Fix: in the tick, cancel instead of completing when elapsed exceeds `HOLD_MS` by more than about 1 s.

### Nits

- **N6. Long venue errors vanish from the receipt (probed).** An error over about 35 characters gives `FAILED +1 more` with no coin or reason. Slice the non-throw branch to 30 characters like the catch branch (`service.ts:175`).
- **N7. Header overflows at `STALE 100s` or more.** `WALK-AWAY · testnet · HH:MM:SS · STALE 123s` is 43 characters (`main.ts:46`). Drop the clock when stale.
- **N8. Three screenshots are out of date.** `hold.png`, `check-uncovered.png` and `receipt-placed.png` still show `60,148` and `SOL 71,003`; the committed code prints `60148` and `71.0`.
- **N9. Repaint during a hold.** The 10 s repaint adds 8 BLE writes and can land mid-hold (`main.ts:190`). Skip it while `hold` or `committing` is set.
- **N10. `redraw()` throwing stops the poll chain** (`main.ts:79,84`). Wrap the reschedule in `finally`.
- **N11. Orders are built from the first snapshot.** After a mid-loop refetch the stop is still priced off the older mark (`service.ts:152,168`). The gate checks it against the new state, so this fails safe.
- **N12. The ticket counter is read before the send and not atomic** (`gate.ts:160-165`). Only matters if two submits share a ticket concurrently; the service never does.
- **N13. Fixture mode wins silently if `HL_AGENT_KEY` is also set.** Only the boot banner and the header say FIXTURE (`index.ts:9-12`). Receipts do not, but the header stays on screen with them.

## Checked and fine

- **Gate.** Nothing sends without a ticket: `send` is private, `submit` needs a ticket this gate issued (WeakMap identity), and failed checks do not consume the cap. Outside tests, the only other `Gate` is in `spike-s1.ts`.
- **`plan()` with `now = state.fetchedAt`.** It only disables the staleness rule for the display check. Commit re-runs the gate with the real clock.
- **Coverage.** Take-profits, wrong-side, non-reduce-only and beyond-liquidation triggers are excluded for longs and shorts. Partial cover shows `PART STOP` and still gets a full-size stop.
- **Fixture.** `WALKAWAY_FIXTURE=1` never imports the config or the Hyperliquid adapter, so it cannot reach the real venue.
- **Hold state machine.** Start, timer complete, late-release complete, early cancel, double `complete()`, release during commit, and a slow prepare ack all behave correctly.
- **Lens retry.** The identity check stops an old failure from clearing a newer row.
- **Rows.** Every server row is 42 characters or fewer for realistic values (probed with long coin names, tiny prices and four-digit risk).

## Missing tests

1. Service with adapter-style `fetchedAt` (N2) and with a background refresh racing the post-commit one (N3).
2. Coverage and risk for stops at different prices (N1).
3. Client: still none. The hold reducer is the piece worth extracting.
