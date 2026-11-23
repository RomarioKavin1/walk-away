# Task 2 review: Telegram pairing, receipt, stop-filled alert

Commit `b1b7c66` against `fee8be7`, checked 2026-11-24. No source files were modified.

**Verdict: not ready to demo until B1 and B2 are fixed (both small). Fix S1 to S4 before relying on the stop-filled alert.** Pairing logic itself is sound: only the code holder can pair, a second chat cannot take over, and alerts go only to the paired chat. The Telegram path cannot block or delay an order. The weak points are where the code is exposed, one false number in the receipt, and a fill watcher that can go quiet without anyone knowing.

Checks run: `server` vitest 103/103 pass, `server` `npx tsc` clean, `app` `npx tsc --noEmit` clean.
Findings marked **(probed)** were reproduced with a scratch script importing the real modules. The rest come from reading the code, including `node_modules/@nktkas/hyperliquid` 0.33.3, `@nktkas/rews` and `grammy`. Nothing here was run against testnet or the real Bot API.

## N1 to N10 from `task1-verify.md` (commit `fee8be7`)

| # | Verdict | Evidence |
|---|---|---|
| N1 | fixed | `coverage()` walks stops nearest-first and sums loss per tranche; `assess()` uses `lossToStops`. Test added. `stops.ts:62-76`, `risk.ts:59` |
| N2 | fixed | Between-orders refetch is `refresh(true)`. Test with adapter-style `fetchedAt` places 5 of 5. `service.ts:195` |
| N3 | fixed | Lens poll loop skips ticks while `committing`. The new background interval also checks it. `service.ts:107`, `service.ts:88` |
| N4 | fixed | `STALE_MS` is 8 s. `main.ts:13` |
| N5 | fixed | The bar timer cancels when elapsed exceeds `HOLD_MS + 1 s`. `main.ts:135` |
| N6 | fixed | The venue-error branch is sliced to 30 characters. `service.ts:215` |
| N7 | fixed | No clock when stale, age capped at 999. Longest header is 34 characters. `main.ts:53` |
| N8 | fixed | Four screenshots regenerated. I viewed `check-uncovered.png`: it reads `stop 60148`. The other three were not viewed |
| N9 | fixed | Repaint returns early while `hold` or `committing`. `main.ts:208` |
| N10 | fixed | Reschedule is in `finally`. `main.ts:91-95` |

N13 (fixture overriding a key) now warns at boot, `index.ts:15`. N11 and N12 are unchanged and still fail safe.

## Blockers

**B1. The pairing code is readable by anyone on the same network, and the first `/pair` wins**
`app/vite.config.ts:6`, `server/src/service.ts:142`, `server/src/telegram.ts:81-87`

The server binds to 127.0.0.1, but Vite runs with `host: true` and proxies `/api`, and the glasses flow uses `http://<LAN-IP>:5173`. `/api/view` returns the pairing screen with the code in it, with no auth.

- Scenario: on hackathon Wi-Fi someone fetches `http://<LAN-IP>:5173/api/view`, reads `Send  /pair FL9LZU`, and sends it to the bot (the bot name is on the same screen). They now receive every receipt and fill alert: coins, stop prices, sizes, realised PnL.
- The owner gets no signal. The pairing screen simply disappears from the lens, which looks like success. Their own `/pair` is answered "already paired with another chat". Recovery needs deleting `data/telegram.json`.
- The pairing outlives the attacker's time on the network, unlike the existing no-auth exposure of `/api/view`.
- The same route exposes the code in the boot log (`telegram.ts:138`) and in any screen recording of the pairing screen.
- Fix, any one of:
  - add an optional `TELEGRAM_OWNER_ID` (or username) and refuse `/pair` from anyone else. This is about 5 lines and closes every takeover path;
  - or show `Paired with @name` on the lens for the first minute and in the boot log, so a wrong pairing is visible;
  - and rotate the code after each successful pair, and do not serve it in `/api/view` once the session has skipped.

**B2. The Telegram receipt states a worst case that is false when a stop fails (probed)**
`server/src/service.ts:221`, `server/src/telegram.ts:120`

The receipt prints `assess(after).worstAfter`. That number is "after one more hold": it assumes every planned stop exists.

- Probe, SOL stop rejected, ETH placed: the message reads `Not placed: SOL boom` followed by `Worst case to stops ≈ -$191`. SOL is unprotected to liquidation, so the real figure is about -$630.
- Probe, final refresh fails: `after` is null, `0` is passed, and the message reads `Worst case to stops ≈ $0`.
- This is the permanent record of the hold, and it says the account is safer than it is.
- Fix: pass `worstNow` and `worstNowIsCeiling` from the post-commit assessment, print `up to` when it is a ceiling, and when any position is still uncovered write `N still without a stop · worst case -$X`. Omit the line when `after` is null.

## Should-fix

**S1. Fills that happen while the WebSocket is down are never reported**
`server/src/venue/hyperliquid.ts:127`, `server/src/fills.ts:53`

The SDK does reconnect and resubscribe: `rews` retries forever by default (`maxRetries: Infinity`), `resubscribe` defaults to true, and a keep-alive ping every 30 s forces a reconnect when no pong arrives within 10 s. After a resubscribe the venue sends a new snapshot, and the adapter drops every snapshot.

- Scenario: the laptop sleeps or Wi-Fi drops for a minute. The stop fires in that minute. On reconnect the fill arrives inside `isSnapshot: true` and is discarded. No alert, ever.
- A half-open socket takes up to 40 s to detect, so the window is not small.
- A server restart loses more: `known` is in memory, so a stop that filled while the server was down cannot be matched even if the snapshot were read.
- Fix: keep a watermark (`lastFillTime`, started at boot time) and a small set of seen `tid`s. Pass snapshot fills newer than the watermark through `ingest`, deduplicated by `tid`. Add `tid` to `Fill`; `time` is already mapped and unused. For restarts, persist `known` and the watermark next to the Telegram state, or accept the gap and say so in the README.

**S2. The fill watcher can stop silently, and a WebSocket outage stops the server from booting**
`server/src/venue/hyperliquid.ts:124-129`, `server/src/service.ts:85`, `server/src/index.ts:41`

- Silent death: if a resubscribe is rejected or times out on a live socket, the SDK removes the listener and calls `onError` (`_subscriptionManager.js`, `_failSubscription`). No `onError` is passed, so the alerts stop with no log line.
- Boot: `startBackground()` awaits the subscription before `app.listen`. The subscribe request queues until the socket opens and times out after 10 s. With the testnet WebSocket down and REST up, the top-level `await` throws and the server never starts, so CHECK and hold-to-protect are unavailable because of an alert feature.
- Fix: pass `{ onError }` that logs and resubscribes with backoff. In `startBackground`, do not await `watchFills`: start it with a retry loop and a `.catch`, and start the interval regardless.

**S3. A Telegram polling error crashes the whole server**
`server/src/telegram.ts:137`

`void bot.start(...)` has no `.catch`. grammY rethrows 401 and 409 from `getUpdates` (`grammy/out/bot.js:449`), and `bot.catch` only covers middleware errors. An unhandled rejection ends a Node 22+ process.

- Scenario: a second process polls with the same token (a fixture server left running, or a `tsx watch` restart that overlaps). Telegram answers 409, and the server exits, taking the lens API with it.
- Fix: `bot.start(...).catch(e => console.warn('[telegram] polling stopped:', e.message))`, ideally with a restart after a delay.

**S4. A take-profit fill is announced as a stop (probed)**
`server/src/fills.ts:43`, `server/src/venue/hyperliquid.ts:100-109`

`observe()` tracks every reduce-only trigger. A take-profit is one.

- Probe: a TP at 1800 on an ETH long produces `⚠️ ETH stop filled` / `stop was 1800` / `Realised $264`.
- Fix: carry the order kind into `OpenOrder` (`frontendOpenOrders` gives `orderType`, for example `Stop Market` or `Take Profit Market`) and either track only stops or word the alert `take-profit filled`. Without that field, classify by side of entry.

**S5. The whole alert rests on an unverified assumption: fills of a triggered stop carry the trigger order's oid**
`server/src/fills.ts:56`

Matching is by `oid` only. I believe Hyperliquid keeps the oid when a trigger fires, but nothing in the repo has observed it, and spike S1 is still pending. If the fill carries a different oid, no stop-filled alert will ever be sent and no test would notice.

- Fix: in the S1 spike, place a stop just inside the mark on a small position, let it fire, and record the fill's oid. If it differs, match on coin plus reduce direction within a window of the stop leaving open orders.

**S6. Strangers get replies, there is no attempt limit, and the code never rotates**
`server/src/telegram.ts:80-97`

- Brute force: 32^6 is about 1.07 billion codes. Replies are awaited one at a time and Telegram throttles them, so a realistic rate of around 20 guesses a second needs most of a year on average. Not practical, but nothing in the code enforces that, and the code stays valid across restarts until someone pairs.
- Reply amplification: every message from any chat is answered, even when paired. A flood from throwaway accounts consumes the bot's send quota, and the alert path has no retry (S7), so a fill alert sent during a flood is lost. The handler is sequential, so the owner's own `/pair` queues behind the flood.
- Disclosure: a stranger learns that this bot is a Walk-Away server and whether it is paired. Nothing about the account is disclosed.
- Group chats: `/pair` works in a group, which sends every alert to all members.
- Fix: when paired, return without replying for any other chat. When unpaired, stop replying to a chat after 5 wrong codes and rotate the code after 20 wrong guesses in total. Accept `/pair` only when `ctx.chat.type === 'private'`.

**S7. A blocked bot or one failed send loses alerts for good**
`server/src/telegram.ts:101-104`

- Blocked: the send fails with 403, a warning is logged, and the server stays paired. The lens never shows the pairing screen again, and the only ways back are unblocking or deleting the state file. The owner believes alerts are on.
- Transient: a 429 or a network error drops the message. For the stop-filled alert that is the one message that matters.
- Fix: retry sends up to 3 times with a delay (honour `retry_after`). On 403, clear `chatId`, issue a new code and save, so the lens shows pairing again.

**S8. `/api/dev/tg` can drive the real bot, and fixture mode shares the real pairing file**
`server/src/index.ts:28-30`, `server/src/index.ts:64-66`

The endpoints are truly fixture-only: `fixture` is set only in the `WALKAWAY_FIXTURE=1` branch, which never imports the config or the Hyperliquid adapter, and the stub is only built in that branch. They cannot run beside the real venue. Two problems remain inside fixture mode:

- With `WALKAWAY_FIXTURE=1` and `TELEGRAM_BOT_TOKEN` both set, `notifier` is the real bot's `TelegramLink`, so `/api/dev/tg` is registered against it. The endpoint is reachable over the LAN through the Vite proxy.
- That run reads and writes `data/telegram.json`, the same file the real venue uses.
- Scenario: the developer tests with `curl /api/dev/tg -d '{"text":"/pair CODE"}'` while the token is set. Chat id 1 is saved. The next testnet run loads it: no pairing screen, and every alert goes to chat 1 and fails with a log warning.
- Fix: register `/api/dev/tg` only when the stub was created (keep a `stub` variable). Default the state file to `data/telegram-${label}.json`.

**S9. The pairing screen comes before CHECK on every launch until paired**
`app/src/main.ts:29-32`, `server/src/view.ts:152`

`skipPair` lives in memory. With a token configured and no pairing, every open shows the pairing screen first, and the uncovered-risk numbers need a tap to reach. That is the opposite of the lift story in PLAN, where opening the app shows the risk at once. The dimmed last row is the only hint.

- Fix: keep the skip in `localStorage` (wrapped in try/catch), or show pairing only when everything is covered, or reduce it to one line on CHECK.

## Nits

- **State file (probed).** `load()` checks only that `code` is a string (`telegram.ts:48`). A file of `{"code":""}` gives `chatId` undefined: `pairing()` returns null and sends go to `undefined`. A file with an empty code lets a bare `/pair` from any chat pair. Validate `chatId` as number or null and `code` against the alphabet. The write is not atomic and the default path is relative to the working directory, so starting the server from another directory silently unpairs. The file holds no secret beyond the chat id and code, and `data/` is gitignored.
- **A synchronously throwing notifier breaks the lens receipt (probed).** `service.ts:221` is not guarded. With the real `TelegramLink` the send is async and caught, so today a Telegram failure cannot block or change the receipt. Wrap the call in `try/catch` so a later notifier cannot turn placed stops into a 500 and the "no answer from the server" receipt.
- **Slow partial fills give two alerts (probed).** The 2 s window is fixed from the first fill, and each later window sends another `stop filled` with only its own size (`fills.ts:57-63`). Fine for stop-market; word it `partly filled` if the summed size is below the order size.
- **`🛡 Walk-Away placed 0 stops`** is sent when every stop failed (`telegram.ts:117`). Use a different first line.
- **Background work with Telegram off.** `startBackground()` opens the WebSocket and refreshes orders every 20 s even with `nullNotifier` (`index.ts:41`). The cost is fine: 22 weight per 20 s is 66 a minute of 1,200, and it is skipped while the lens polls or a commit runs. `stopBackground()` does not close the socket and the group timers are not unref'd; only matters for tests and shutdown.
- **`/unpair` is a second command.** PLAN says `/pair` is the only one. It is safe (paired chat only, new code issued) and worth keeping; update PLAN. After `/unpair` in a session that already tapped skip, the new code is never shown.
- **`Realised`** uses `closedPnl`, which excludes fees.
- **Memory.** `known` is bounded by the number of resting stops plus 6 hours of history, and `pending` empties on flush. No growth problem.

## Checked and fine

- **Pairing rules.** The code comes from `crypto.randomInt`. A paired server refuses `/pair` from any other chat, even with the right code. `/unpair` from another chat does nothing. Alerts go only to `stored.chatId`, and nothing is sent before pairing. Telegram never places an order in this task.
- **Order path.** `stopsPlaced` is called after the final refresh and returns at once; the send is not awaited. `remember()` records the oid on a `resting` status, and the post-commit refresh observes the stop in any case.
- **Interval, polling and commit.** The background tick runs only when the lens loop is stopped and no commit is running. A background fetch already in flight when a commit starts is dropped by the sequence guard and by the adapter's `startedAt` guard.
- **Address case.** The SDK lowercases the subscription address, so a checksummed `HL_MASTER_ADDRESS` still matches the venue's events.
- **False alerts from a manual close.** A manual close has its own oid and is ignored. A cancelled stop stays in `known` for 6 hours but cannot fill.
- **Lens.** The pairing view has no `hold`, so `startHold()` returns; a hold cannot start there. Tap skips, double-tap exits, so the screen cannot trap the user. All pairing rows are 42 characters or fewer with a 32-character bot name. The screenshot matches the code.

## Missing tests

1. Receipt content when a stop fails and when the final refresh fails (B2).
2. `StopWatch` with a take-profit order (S4), with two partials more than `groupMs` apart, and a fill whose oid was never observed.
3. Adapter: snapshot handling after a reconnect and deduplication by `tid` (S1). Nothing tests `watchFills` at all.
4. `TelegramLink`: corrupt or partial state file, a rejecting `send` from `notify` (403), replies to strangers when paired, and wrong-code limits once they exist.
5. `startBackground`: a rejecting `watchFills` must not throw, and the interval must skip while polling or committing.
6. Client: still none. `current()` and the skip logic are small enough to extract with the hold reducer.
