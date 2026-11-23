# Task 5 review: "You left with N uncovered · Place stops?"

Commit `2eaad1d` (and the task-4 fixes in `3aadb3c`), checked 2026-11-24. No source files were modified.

**Verdict: no blocker. The Telegram write path is safe: nobody but the paired chat can trigger it, and every order still goes through the gate on fresh data. Fix S1 to S4 before filming; each is small.** They are honesty and reliability gaps, not ways to send a wrong kind of order. The one thing no test here covers is whether the question fires at all on hardware (S5).

Checks run: `server` vitest 141/141 pass, `server` `npx tsc` clean, `app` `npx tsc --noEmit` clean.
Findings marked **(probed)** were reproduced with a scratch script that imports the real modules (`Service` and `TelegramLink` with a fake venue and clock; a fuzz of `roundStopSafe` over 7.6 million cases). Nothing was run against testnet, the real Bot API or hardware.

## Task 4 fixes (commit `3aadb3c`)

| # | Verdict | Evidence |
|---|---|---|
| B1 | fixed | `Since` is anchored on the last placement or move (`since.ts:27-35`); the words "nothing changed" are gone; the line always ends `N filled`. `seen()` is removed, so a lens request no longer moves the anchor |
| S1 | fixed (probed) | `roundStopSafe` falls back to `Math.ceil` / `Math.floor` (`stops.ts:54-55`). Fuzz at 100,000 to 1,000,000, szDecimals 0 to 5, both sides: 4.8 M cases, 0 wrong-side, 0 invalid. Below 100,000: 2.8 M cases, 0 and 0. See nit on the overshoot |
| S2 | fixed | The line is the receipt right after a hold and stays on return (`service.ts:333`; test at `service.test.ts:320`) |
| S3 | fixed | Level 3 when a stop filled, on covered CHECK and FLAT (`view.ts:118`, `view.ts:134`), driven by `sinceFilled`, not by the wording |
| S4 | fixed by design | Only one kind (placed or moved) plus fills is ever shown; there is no fold. Longest forms fit 42 columns |
| S5 | fixed | `since` is in `Store` and saved on every change (`store.ts:39`, `service.ts:98-101`) |
| S6 | moot for the line; **open for task 5** | The line no longer depends on sessions. The client still never stops polling (`app/src/main.ts:107-113`), and task 5 now depends on exactly that. See S5 below |
| S7 | comment only | `TZ` is mentioned in a code comment (`since.ts:62`); no README or `.env.example` entry. Fine while the server runs on the laptop |
| Task-3 leftovers | fixed | Refetch before cancelling replaced stops (`service.ts:372-374`); card tap ignored while committing (`app/src/main.ts:221`) |
| Nits | partly | 24 h pruning is gone with the redesign. Still open: `Store.save()` can throw, partial fills can count twice, `money()` prints `-$0` |

**Is the since line truthful now?** Yes, read literally. Two caveats, both nits:
- `N filled` counts stop-fill alerts since the anchor, not "of the stops just placed". It includes the user's own stops and can exceed the placed count. Probe: one stop, two partial-fill flushes gives `since 13:05 · 1 stop placed · 2 filled`.
- Every new placement or move resets the line. A fill at 13:06 followed by a Telegram placement at 13:08 reads `since 13:08 · 1 stop placed · 0 filled`; the fill was reported in Telegram only. True, but the lens never shows it.

## Security of the Telegram write path: checked and fine

- **Who can trigger.** `onCallback` returns before anything else unless the chat is the paired chat and, when `TELEGRAM_OWNER_ID` is set, the user is the owner (`telegram.ts:245-246`). Pairing accepts private chats only, so the paired chat has one member.
- **Inline-mode callbacks.** grammY's `ctx.chat` comes from `callbackQuery.message`; when it is undefined the handler never reaches `onCallback` (`telegram.ts:332`).
- **Nonce.** 48 bits from `randomBytes`, one per question, compared before any state change (`telegram.ts:229`, `telegram.ts:249`).
- **Single use (probed).** `this.ask = null` is set synchronously before the first `await` on Confirm (`telegram.ts:274`), so a double Confirm places once. A double Place is ignored.
- **Confirm without Place (probed).** Refused by the stage check; nothing is sent.
- **Replay after restart.** The question lives in memory only; after a restart every old button answers "This question has expired."
- **Overlap (probed).** A new question replaces the old one; the old Confirm answers "expired" and places nothing. Cosmetic gap: see S4.
- **30 s rule (rule 11).** Confirm is timed from the server's handling of Place, on the server clock (`telegram.ts:263`).
- **Dev endpoints.** `/api/dev/tgbutton` and `/api/dev/left` are registered only when `WALKAWAY_FIXTURE=1` and no bot token is set (`index.ts:81-95`). They cannot exist next to the Hyperliquid venue or a real bot. The server binds to 127.0.0.1.
- **`protectRemote`.** The check of `committing` and its set have no `await` between them; the background and lens loops both skip while it is set. It takes its own hold ticket, so rule 12 applies.

## Should-fix

**S1. Confirm places stops on coins the user was not shown (probed)**
`server/src/telegram.ts:266`, `server/src/service.ts:186`, `server/src/service.ts:290`

The Confirm text uses the coin list from question time, up to 10 minutes 30 seconds old. `protect()` then covers whatever is uncovered now.

- Probe: asked about ETH and SOL; a BTC position opens five minutes later. The message reads `Place 2 stops on SOL, ETH?`; Confirm sends three orders, BTC included.
- The stops are reduce-only and pass the gate, so the harm is small, but the user approved a different list. This is the only place Telegram sends an order, so the list should be exact.
- Fix: `protectRemote(device, coins)` and filter `todo` to those coins in `protect`. Better: on the Place tap, refresh and rebuild the list, so the Confirm text is under 30 s old, then pass that list.

**S2. The question is lost when the venue fetch fails at the one check (probed)**
`server/src/service.ts:113`, `server/src/service.ts:179-181`

`refresh()` returns null on error and leaves `this.state` as it was. The check runs anyway and sets `leftChecked = true` before it looks at the state.

- Probe, state missing: venue down for the whole session and at the 2-minute mark, back 20 s later. No question for this absence.
- Probe, state stale: the last good snapshot said flat, a position opened, the fetch at the check failed. No question.
- Probe, the other way: SOL already closed, fetch failed. The question lists SOL.
- Fix: in the background loop pass the refresh result on, and return from `checkLeftUncovered` without setting `leftChecked` when it is null or older than about 30 s. The next 20 s tick tries again.

**S3. The toast says "Stops placed" when nothing was placed (probed)**
`server/src/telegram.ts:283`, `server/src/service.ts:291`

`protect()` returns `ok: true` for `ALL COVERED · nothing to do`. Probe: the user returns to the lens, covers by hand, then taps Place and Confirm in Telegram. The toast is `Stops placed`. In the other direction, `Not all stops placed` is shown for read-only, rate limit and "can't reach the exchange", where none were placed.
Fix: use `r.lines[0]` as the toast (it is under 200 characters), or return the placed count in the receipt.

**S4. A pending question is never withdrawn**
`server/src/service.ts:124`, `server/src/telegram.ts:235`, `server/src/telegram.ts:132`

- Lens comes back (probed): the message keeps its `Place 2 stops` button for 10 minutes and no edit is sent. Two surfaces can then place the same stops. The `committing` guard makes that safe, but the message is out of date. Fix: add `withdraw()` to the notifier, called from `ensurePolling` when `leftChecked` was true; it edits the message to `You're back on the glasses · question closed` and clears `ask`.
- A second question replaces the first (probed): the old message keeps live-looking buttons and may still read `Confirm within 30 s`. Fix: edit the old message before replacing it.
- `/unpair` and the 403 path leave `ask` set (probed): after pairing another chat, the old nonce still works from the new chat. Not exploitable, since only the old chat saw the nonce. Fix: `this.ask = null` in `reset()`.
- After Place, nothing edits the message when the 30 s pass; it says so only on the next tap. A `setTimeout` that edits it to `Expired · nothing sent` would close it.

**S5. The question depends on the client going quiet, which is still not verified**
`app/src/main.ts:107-113`, `server/src/service.ts:124`

Every `/api/view` sets `leftChecked = false` and moves `lastViewRequest`. `pollLoop` never stops. If the WebView keeps running after a double-tap exit, or with the glasses off, the lens never "leaves" and the question is never asked. A simulator tab left open has the same effect. Fix: stop polling on `FOREGROUND_EXIT_EVENT` / `SYSTEM_EXIT_EVENT`, restart on `FOREGROUND_ENTER_EVENT`, and check step 5 of the demo once on the glasses.

**S6. "2% from mark" is not always true**
`server/src/telegram.ts:231`, `server/src/telegram.ts:266`, `server/src/stops.ts:15-19`

`buildStop` clamps the distance to half the liquidation distance. At roughly 20x leverage and above the stop is closer than 2%. Fix: say `up to 2% from mark`, or list the planned triggers (`ETH 1643.3 · SOL 70.99`), which `checkLeftUncovered` already has in `r.planned.triggerPx`.

**S7. The final message is a lens line, and the receipt arrives twice (probed)**
`server/src/telegram.ts:282`, `server/src/service.ts:331`, `server/src/service.ts:334`

The question is edited to the 42-column lens receipt. Probe with three stops: `PLACED 3 STOPS · BTC 60148 · +2 more`. The full receipt (`🛡 Walk-Away placed 3 stops …`) is sent as a separate message a moment earlier. Fix: return the `formatPlaced` text to the Telegram caller for the edit and skip `notifier.stopsPlaced` on that path, or edit to `Confirmed · receipt below` when a receipt was sent.

**S8. Pairing now grants a write, so the owner check should be required for it**
`server/src/telegram.ts:228`, `server/src/index.ts:31`

Until this commit a wrong pairing could only read alerts. Now the paired chat can place stops. Without `TELEGRAM_OWNER_ID` anyone who reads the code off the lens can pair. Fix: on the real bot, `askUncovered` returns when `ownerId` is null; log that at boot.

## Nits

- **Confirm appears where Place was.** `[Confirm, Cancel]` puts Confirm under the thumb that just tapped Place, and there is no minimum delay (rule 8 has 1.2 s on the lens). Put Cancel first, or ignore a Confirm under 1 s after Place (`telegram.ts:267-268`).
- **Server restart during an absence: no question.** `leftChecked` starts true and `lastViewRequest` is 0 (`service.ts:84`, `service.ts:179`). Probed: lens never opened since boot gives no question. This is the right default with `tsx watch`; persist `lastViewRequest` in `Store` if it matters.
- **Only the state at the 2-minute mark counts.** Probed: flat at 2 minutes, position opens at 3 minutes, no question. Matches the wording "You left with"; note it in the plan.
- **Place is valid for 10 minutes only** (`telegram.ts:55`). A notification read after 11 minutes answers "Expired", and nothing asks again. Confirm runs on fresh data, so Place could stay valid until the lens returns.
- **N is `plannable`, not `uncovered`** (`service.ts:186`). Probed: two positions without a stop, one plannable: `You left with 1 position without a stop`. With none plannable there is no message at all. Say `2 without a stop · I can place 1`.
- **`sendButtons` is not retried** and skips the 403 handling in `deliver` (`telegram.ts:232-237`); one network error loses the question.
- **The `wa` prefix is not checked** (`telegram.ts:247`). Probed: `x:place:<nonce>` is accepted. Harmless with the nonce.
- **`x-device: telegram` from a local client** shares the Telegram rate bucket (`index.ts:54`). Local only.
- **`roundStopSafe` at 100,000 and above can sit up to 5 past entry on the safe side** (probed: long 104536.2 gives 104540). Valid and never a loss; `Math.ceil` / `Math.floor` first would be exact.
- **`Store.save()` can still throw.** `since.record` at `service.ts:333` is outside the try, so on the Telegram path the message would read `failed: …` after stops were placed.
- **No `.catch` on `refresh(true).then(() => this.checkLeftUncovered())`** (`service.ts:113`). A throw there is an unhandled rejection.
- **`/api/dev/left` is inside `if (stub)`** (`index.ts:91`), so a real bot in fixture mode cannot be driven without a 2-minute wait. It is safe under `if (fixture)` alone.
- **Stale header comment:** "Telegram never places orders in this task" (`telegram.ts:3`).

## Interaction with existing flows

- **Since line.** A Telegram placement records `placed`, so the lens shows `since HH:MM · 2 stops placed · 0 filled` on return (probed). Correct.
- **Profit offers.** Unchanged. The background loop still runs `updateOffers` on the same refresh; stops placed from Telegram can later produce an offer, as lens stops do.
- **Receipt.** Duplicated; see S7.
- **Lens and Telegram at once.** The second caller gets `already placing stops · nothing extra sent`.

## Missing tests

1. Positions change between the question and Confirm (S1).
2. Refresh fails at the check: missing and stale state (S2).
3. Confirm when everything is already covered: toast and edit (S3).
4. Second question while the first is at the Confirm stage; `/unpair` with a pending question (S4).
5. `ownerId` set: a callback from another user id in the paired chat.
6. The 10-minute Place expiry; Cancel before Place; a double Confirm fired concurrently.
7. `protectRemote`: read-only, `committing` set, rate limit.
8. The background path itself (`setInterval`, refresh, then check) with fake timers; the tests call `checkLeftUncovered` directly.
9. `sendButtons` rejects.
10. `ask.test.ts` shares one module-level `clock` across service tests; give each test its own.
