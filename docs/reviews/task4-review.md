# Task 4 review: the 'since' line

Commit `f793204` (and the task-3 fixes in `59d074c`), checked 2026-11-24. No source files were modified.

**Verdict: not ready to film. The line can say "nothing changed" when something did (B1). Fix B1 and S1 to S3 first; all are small.** The order path is unchanged by this commit and stays safe. The task-3 fixes hold, with one gap: the safe-side rounding is wrong for prices of 100,000 and above (S1).

Checks run: `server` vitest 133/133 pass, `server` `npx tsc` clean, `app` `npx tsc --noEmit` clean.
Findings marked **(probed)** were reproduced with scratch scripts that import the real modules (a fuzz of `roundStopSafe` over 686,000 cases, and `Service` driven with a fake venue and clock). Nothing was run against testnet or on hardware.

## Task 3 fixes (commit `59d074c`)

| # | Verdict | Evidence |
|---|---|---|
| B1 | fixed | `entryOffer(…, minPct)`; card and commit use `RESET_PROFIT_PCT` (`service.ts:160`, `service.ts:299`); `ProfitWatch` drops a coin only when the stops stop losing or profit is under 0.5% (`profit.ts:100`). No-op receipt is worded by cause (`service.ts:302`); see nit on its last branch |
| B2 | fixed | `pnlAtStops` is summed per tranche (`risk.ts:64`); only tranches worse than the entry trigger are in `replacedOids` (`profit.ts:60`, `profit.ts:77`); cancels are built from `mine` only (`service.ts:323`). The whole `ownStops` set is still passed as `ownCancellable`; harmless |
| S1 | fixed below 100,000; **wrong at 100,000 and above** | `roundStopSafe` (`stops.ts:47`). See S1 below |
| S2 | fixed | 30-minute cooldown per coin, persisted (`profit.ts:109`, `store.ts`). After a restart the card returns without a ping |
| S3 | fixed | Card rows use `risk` (from now) and `net` (vs entry); BE marker on CHECK (`view.ts:91`, `view.ts:202-203`). `money()` can still print `-$0` (nit) |
| S4 | mostly fixed | A click that cancels a hold returns (`main.ts:215-218`). The tap branch is still not guarded by `committing` (`main.ts:221`): a tap during "sending…" clears the pinned rows and dismisses the card |
| S5 | mostly fixed | `ownStops` persisted (`store.ts`, `service.ts:171`); receipt says `old stop stays · entry fires first` (`service.ts:346`). The cancel still reuses `fresh` (`service.ts:328`), so an order ack slower than 3 s still leaves the old stop; the receipt now says so |
| S6 | fixed | `updateOffers` returns when `!canSign` (`service.ts:151`) |
| S7 | fixed | No TTL; the card lives until the offer resets |

## Blocker

**B1. "nothing changed" is shown when something changed (probed)**
`server/src/since.ts:35`, `server/src/since.ts:17`, `server/src/service.ts:116`

Two separate causes.

1. The sentence claims more than the server knows. `Since` records three kinds of event. Everything else is invisible to it: a position closed by hand, a take-profit, a liquidation, a stop cancelled on the exchange, a fill the watcher missed.
   - Probe: covered ETH position, away 30 minutes, position closed on the exchange. The return screen is `FLAT · nothing to cover` / `since 14:00 · nothing changed`.
2. Any lens request ends the "away" period, even when the screen had no slot for the line. `seen()` runs for every `/api/view`, but the line is drawn only on covered CHECK and FLAT. The uncovered screen and the CARD drop it; the pairing screen hides it on the client.
   - Probe: ETH stop fills while away, and a new SOL position is uncovered. Return 1 shows the uncovered screen, no line. Return 2, ten minutes later: `since 15:10 · nothing changed`. The fill was never shown on the lens.
   - Same with a pending CARD: double-tap out of the card, and the next session has lost the fill.

Fix:
- say only what is known: `since 13:05 · no stops filled`;
- move the anchor only when the line was actually sent. Rename `seen()` to `shown()` and call it from `screenFor` when the returned view is `check-covered` or `flat` (`service.ts:196-199`), not from `ensurePolling`;
- better still, give the line a slot on the uncovered screen when there are fewer than 3 positions (the padding rows at `view.ts:146`) and on the card's blank row (`view.ts:204`), when it has events.

## Should-fix

**S1. `roundStopSafe` rounds to the losing side for non-integer prices of 100,000 and above (probed)**
`server/src/stops.ts:39`, `server/src/stops.ts:48-51`, `server/src/rounding.ts:19`

`roundPrice` cuts a non-integer price to 5 significant figures, which is a step of 10 at this size. The correction then moves by `tickAt` = 1, which is not enough.

- Probe: long, entry 104532.7 gives 104531 (1.7 below entry). Short, entry 104537.2 gives 104539. Short, 123456.7 gives 123459.
- Fuzz: 34,672 wrong-side results, all at 100,000 and above. Below 100,000: none, and every result is a valid tick within one tick of the input, for szDecimals 0 to 5.
- Result with BTC above 100k and size over about 0.15 BTC: the stop "at entry" still loses more than `MIN_LOSS_USD`, so `stopsLose` stays true. Right after `STOP MOVED · break-even if it fills` the card comes back. The existing stop counts as "better" (`profit.ts:60`, `>=`), so nothing is replaced and each further hold stacks one more stop at the same price.
- Never invalid and never past mark: the fuzz found no invalid price. On coins where one tick is more than 0.5% of price, the trigger can pass mark; `entryOffer` runs the gate check and returns no offer (`profit.ts:55`), so that fails safe.
- Fix: round by direction instead of nearest-then-correct. For `px >= 100_000`, `long ? Math.ceil(px) : Math.floor(px)`. Otherwise `tick = tickAt(px)`, `r = (long ? Math.ceil(px / tick - 1e-9) : Math.floor(px / tick + 1e-9)) * tick`, then `roundPrice(r)` to remove float noise. Add a test at 104532.7 for both sides.

**S2. The line is not the receipt, and "placed" never reaches the return screen (probed)**
`server/src/since.ts:17`, `server/src/since.ts:28-29`, `server/test/since.test.ts:29-35`

`docs/PLAN.md:24` wants `since 13:05 · 2 stops placed · 0 filled` as both receipt and return card. The anchor is the end of the previous session, and a hold always happens inside a session, so:

- First session after a server start: no line at all, also after a hold. Probe: five polls after `PLACED 1 STOP` show an empty row.
- On return, the stops placed before leaving are before the anchor. Probe: `since 13:30 · nothing changed`. The plan's line cannot appear.
- The unit test "long form when it fits" gets `2 stops placed · 1 filled` only because it never calls `seen()` after the hold. The 1-second poll makes that order impossible in the app.
- This is truthful, but it is weaker than the plan: the returning user is not told that the stops they placed are still resting.
- Fix: when a new session starts, anchor at the previous session's first own action if it had one, otherwise at its end. Print `0 filled` when `placed` or `moved` is non-zero. Start the anchor at the first request, so the first hold after boot also gets its receipt line.

**S3. A fill on a FLAT screen is dim**
`server/src/view.ts:116`, `server/src/view.ts:132`

The brightness rule exists only on the covered screen. The case that matters most, stopped out while away, lands on FLAT: `since 13:05 · 1 filled` at level 1. Fix: apply the same rule on FLAT. Have `Since.line()` return `{ text, changed }` instead of testing `endsWith('nothing changed')`, which breaks silently when the wording changes (as B1 asks).

**S4. With all three kinds, the line always folds "moved" into "placed" (probed)**
`server/src/since.ts:37-39`

`since 13:05 · 2 placed · 1 moved · 1 filled` is 43 characters, so the short form never fits when all three kinds are present. The result is `since 13:05 · 3 placed · 1 filled`: three stops were not placed by a protect hold, and the move is gone. The test "falls back to short words when all three happened" asserts the folded form. Fix: join the short form with spaces: `since 13:05 · 2 placed 1 moved 1 filled` (39 characters, 41 with two-digit counts), and keep the fold only as a last resort.

**S5. Events and the anchor are lost on restart**
`server/src/service.ts:79`, `server/src/since.ts:10-13`

`tsx watch` restarts on every save. After a restart there is no line until one full session, a 2-minute gap, and a second session. A stop that filled before the restart is never shown. The line is absent, not false. Fix: put `{ anchor, lastSeen, events }` in `Store`, which already persists per venue. For filming, make `SESSION_GAP_MS` settable from the environment in fixture mode; otherwise each take needs a real 2-minute wait.

**S6. Session detection depends on the client going quiet, which is not verified**
`app/src/main.ts:107-113`, `app/src/main.ts:219`, `server/src/service.ts:116`

`pollLoop` never stops. It ignores `FOREGROUND_EXIT_EVENT` and `SYSTEM_EXIT_EVENT`.

- If the WebView keeps running after a double-tap exit or with the phone in a pocket, requests keep arriving every second, no session ever ends, and the line never appears. The server also never goes idle.
- Any other client counts as "seen": a simulator tab left open, or a `curl` of `/api/view`.
- The background poller is correct: it calls `refresh`, not `view`, so it does not count as seen.
- Fix: stop polling on `FOREGROUND_EXIT_EVENT` / `SYSTEM_EXIT_EVENT` and restart on `FOREGROUND_ENTER_EVENT`. Check once on the glasses that the gap really opens.

**S7. HH:MM is in the server's time zone**
`server/src/since.ts:48`

The header clock is formatted on the phone (`main.ts:60`); the since time is formatted on the server. Today the server binds to 127.0.0.1 on the laptop, so both agree. On a hosted server (UTC) the row reads `since 07:35` under a header showing 13:05. Fix: send the phone's offset (`/api/view?tz=330`) and format with it, or return `sinceAt` and let the client format.

## Nits

- **24-hour pruning undercounts (probed).** `record()` drops events more than 24 h older than the newest event, even when they are after the anchor (`since.ts:23`). Away 48 h with fills at hour 2 and hour 27: `1 filled`. Prune events at or before the anchor instead.
- **HH:MM has no day.** After a night away, `since 23:50` is ambiguous. Add the weekday when the anchor is over 12 h old; it fits.
- **One stop can count twice.** Partial fills more than 2 s apart flush as two alerts (`fills.ts:90-99`), so `2 filled` for one stop. The Telegram alert has the same behaviour.
- **"moved" when the old stop stays.** `service.ts:340` records a move even when the old stop was not cancelled. The count is of entry stops placed, which is true; the receipt already states the leftover.
- **`'profit too small right now'`** is also the answer when the position is only partly covered or the gate refuses the entry stop (`service.ts:302`).
- **`Store.save()` can throw** (`store.ts:33-34`). Inside `protect` that marks a placed stop as FAILED as well (`service.ts:272`, `service.ts:277`); inside `updateOffers` it makes `refresh` return null. Wrap it in try/catch.
- **`money()` prints `-$0`** for a worst case under 50 cents (`view.ts:41-43`).
- **Card rows are cut with `slice(0, 42)`** above $99,999 (`view.ts:202-203`), which can cut a number in half.
- **`hhmm`** is a view helper and sits in `since.ts`; the fallback `slice(0, 42)` at `since.ts:44` is unreachable for counts under 1,000.

## Checked and fine

- **Widths.** Every reachable line is 42 characters or fewer (longest two-kind line: `since 13:05 · 12 stops placed · 10 filled`, 41).
- **Brightness on covered CHECK.** Level 2 with events, level 1 without; below the level-3 headline. Stale data dims it with the other rows.
- **Fills.** Recorded in the same callback as the Telegram alert, before the notifier is called, so a notifier error cannot lose the event. Take-profits are not counted.
- **Placed count.** Counts only accepted statuses, the same number as the receipt.
- **Telegram.** The bot has no order commands, so no events originate there.
- **A short absence.** Under 2 minutes the old anchor stays and new events are still after it; nothing is dropped.

## Missing tests

1. `Service`-level: the line through `view()` with a real poll rhythm (seen after the hold), which would have shown S2.
2. A session that shows the uncovered screen or the card, then a later session (B1).
3. Position gone with no recorded event (B1 wording).
4. `checkView` with `since`: row present on covered and FLAT, level by content (S3). `view.test.ts` has no since case.
5. `roundStopSafe` at 100,000 and above, both sides, and a fuzz for validity and side (S1).
6. All three kinds with single-digit counts (S4); events across the 24 h prune.
7. `Since` after a restart (S5), once persisted.
8. Client: polling stops on exit (S6).
