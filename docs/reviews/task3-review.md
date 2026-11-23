# Task 3 review: profit offer → CARD → move stop to entry

Commit `a8f0d0a` against `bc64364`, checked 2026-11-24. No source files were modified.

**Verdict: the order path is safe in the normal case, but the feature is not ready to demo on live testnet until B1 and B2 are fixed. Fix S1 to S3 before filming.** All of these are small changes.

- Move-to-entry never leaves a position without a stop. The new stop goes first, and every failure of the new stop returns before any cancel.
- It cannot cancel a user's own stop.
- B1: on live prices the card disappears almost as soon as the ping is sent, and a hold at that moment answers with a false sentence.
- B2: with staggered stops a hold can make the outcome worse, after a card that misstated the current outcome.

Checks run: `server` vitest 121/121 pass, `server` `npx tsc` clean, `app` `npx tsc --noEmit` clean.
Findings marked **(probed)** were reproduced with a scratch script that imports the real modules and drives `Service` with a fake venue. Nothing was run against testnet or the real Bot API.

## Task 2 fixes (commit `bc64364`)

| # | Verdict | Evidence |
|---|---|---|
| B1 | fixed, opt-in | `TELEGRAM_OWNER_ID` refuses `/pair` from anyone else (`telegram.ts:115`, `index.ts:31`). Private chats only. With the variable unset the LAN takeover is still possible; the boot log says so (`telegram.ts:236`). Set it for the demo |
| B2 | fixed | The receipt uses `worstNow`, `worstNowIsCeiling` and `uncovered` from the post-commit snapshot, and omits the line when that refresh fails (`service.ts:276-279`, `telegram.ts:205-209`) |
| S1 | fixed | Snapshots are passed through; boot watermark plus `tid` dedupe (`hyperliquid.ts:135`, `fills.ts:78-83`). A fill during a server restart is still lost, because `known` is in memory |
| S2 | fixed | `onError` resubscribes, a failed subscribe retries with backoff, and `startBackground` no longer awaits (`hyperliquid.ts:131-150`, `service.ts:95-97`) |
| S3 | fixed | `bot.start().catch` retries after 30 s (`telegram.ts:228-232`) |
| S4 | fixed | `kind` comes from the venue order type; only stops are tracked (`hyperliquid.ts:109`, `fills.ts:7-12`, `fills.ts:61`) |
| S5 | tool added, not yet verified | `scripts/spike-s1.ts --fire` exists. `docs/SPIKES.md` records no result, so the oid assumption is still unobserved |
| S6 | fixed | Silent to other chats once paired, 5 wrong codes per chat, rotation after 20, groups refused (`telegram.ts:113-116`, `telegram.ts:135-136`) |
| S7 | fixed | 3 attempts honouring `retry_after`; a 403 unpairs and issues a new code (`telegram.ts:149-166`) |
| S8 | fixed | `/api/dev/tg` is registered only for the stub; the state file is per venue label (`index.ts:33`, `index.ts:79`) |
| S9 | fixed | The skip is kept in `localStorage`; pairing is decided once at open and never shown ahead of uncovered risk (`main.ts:29-49`) |

## Blockers

**B1. The card vanishes at the first sample under 1%, and never comes back (probed)**
`server/src/service.ts:149-152`, `server/src/service.ts:294-298`, `server/src/profit.ts:34`

The ping has hysteresis (1% on, 0.5% off). The card has none: `updateOffers` deletes it whenever `entryOffer` is null, and `entryOffer` is null below 1%. `ProfitWatch` still holds the coin as offered, so nothing re-creates the card.

- The ping fires at the moment profit crosses 1.00%, which is exactly when the next sample is most likely to read 0.99%.
- Probe: 1.01% gives `card` and one ping. 0.99% gives `check-covered`. Back at 1.20%, and then at 3.00%, it is still `check-covered` with no new ping.
- Result on live prices: Telegram says "open Walk-Away and hold", the user opens the glasses and sees ALL COVERED. The offer returns only after profit falls below 0.5% and rises again. This is demo beat 4.
- The fixture hides this, because `/api/dev/move` jumps the mark well past the line.
- The same check runs at commit. Probe: the mark dips to 0.99% during the 1.5 s hold, and the receipt reads `ETH · nothing to move` / `stop is already at entry or better`. That sentence is false: the stop is still at 1650. The same false line is returned for a partly covered position.
- Fix:
  - give `entryOffer` a `minPct` argument. The ping uses 1%; the card uses `RESET_PROFIT_PCT`;
  - at commit require only what the gate requires: covered, stop worse than entry, entry on the loss side of mark;
  - delete a pending card only when `ProfitWatch` resets the coin, or when the stop is at entry;
  - word the no-op receipt by cause: `offer no longer applies` / `nothing sent`.

**B2. With staggered stops, the card misstates the outcome and the hold makes it worse (probed)**
`server/src/profit.ts:36`, `server/src/profit.ts:51`, `server/src/service.ts:318`

`entryOffer` treats `r.stopPx` (the farthest stop needed for full cover) as if the whole position exits there. The cancel step then removes every Walk-Away stop on the coin, including one that sits better than entry.

- Probe: ETH long 4.8, entry 1725, mark 1760. Walk-Away stops: 2.4 at 1750 and 4.8 at 1720. This arises from protect, then scaling in, then protect again.
- The card says `stop now 1720   if hit -$24`. The true result if the stops fill is +$48 (2.4 exits at 1750, 2.4 at 1720).
- The hold places 4.8 at 1725 and cancels both old stops. The result if stopped is now $0, and loss from mark rises from $120 to $168.
- This is the one case found where a hold reduces protection.
- With a user's own stops in that arrangement nothing is cancelled, so only the false card remains.
- Fix:
  - compute the outcome from the tranches: `pnlAtStopNow = profitUsd - r.lossNow`. Offer only when it is negative;
  - cancel only own stops whose trigger is worse than the new trigger: `long ? o.triggerPx < newPx : o.triggerPx > newPx`;
  - pass `new Set(old.map(o => o.oid))` as `ownCancellable`, not the whole set.

## Should-fix

**S1. An off-tick entry price is rounded to the losing side, so the offer never ends (probed)**
`server/src/stops.ts:40`, `server/src/profit.ts:36`

Hyperliquid's `entryPx` is an average and is often not a valid tick. `formatPrice` rounds to nearest. When that lands on the wrong side of entry, the new stop still counts as "worse than entry".

- Probe, long with entry 1690.33: the stop goes to 1690.3. `entryOffer` still applies after the move.
- After a dip under 0.5% and a rise, Telegram sends `Your stop at 1690.3 would still lose $0. … hold to move it to entry (1690.3)`, and the card reads `stop now 1690.3   if hit -$0`.
- A hold then places a second stop at the same price and cancels the first. After a restart it does not cancel, and the stops stack: two at 1690.3.
- Probe, short with entry 67432.5: the stop goes to 67433, which is the losing side. Same loop.
- The fixture and every test use on-tick entries (1690, 1659.9, 72), so no test sees this.
- Fix:
  - round the entry trigger toward profit (up for a long, down for a short), so "lose nothing" holds before fees;
  - compare the current stop with the rounded trigger, not with the raw entry: `long ? r.stopPx >= entryStop.triggerPx : …`. Apply the same comparison in `ProfitWatch`'s `stillWorse`;
  - make `money()` never print `-$0`.

**S2. The same coin can ping without limit (probed)**
`server/src/profit.ts:70-73`, `server/src/service.ts:145-148`

- Probe: profit moving between 0.4% and 1.1% ten times sends ten pings. A 10x position near that band can do this several times an hour.
- A restart pings again for every standing offer (probe: 2 pings for 1 offer), because `offered` is in memory. `tsx watch` restarts on each save.
- An edit of the stop on the exchange (cancel, then a new stop below entry) pings again. That one is defensible.
- Fix: keep `lastPingAt` per coin and do not ping the same coin again within 30 to 60 minutes. Show the card anyway. Skip pings for offers that already hold on the first refresh after boot.

**S3. The card and the receipt contradict CHECK (probed, and visible in `receipt-moved.png`)**
`server/src/view.ts:184-185`, `server/src/service.ts:334`, `server/src/telegram.ts:187`

The screenshot shows `ETH long 10x  stop 1690  risk $69` directly above `STOP MOVED · ETH 1690` / `if it fills now you lose nothing`. One screen says both "risk $69" and "lose nothing".

- CARD counts from entry. CHECK, the uncovered screen and the Telegram receipt all count from now.
- `if hit $0` and `you lose nothing` have no `≈`. CHECK uses `≈` because a stop-market can fill past its trigger, and the taker fee on about $4,000 notional is roughly $2 each way.
- "if it fills **now**" is wrong: the stop fills at entry, not now.
- Recommendation: use one meaning of risk everywhere, the loss from now. It is already the meaning on CHECK and in the receipts. State the entry result in words:

```
ETH long 10x · up $69
mark 1718.7      entry 1690
stop now 1642.9  risk $182 · a loss
stop at entry    risk $69 · break-even

HOLD = move stop to entry
tap = leave it · nothing sent
```

- The numbers already exist: `risk` for the current stop is `r.lossNow`, and for the entry stop it is `(mark − trigger) × size`.
- After the hold CHECK shows `risk $69`, the same figure the card promised.
- Width: with a 16-column label the longest row is `stop at entry    risk $12,345 · break-even`, which is 42 characters.
- Receipt: `STOP MOVED · ETH 1690` / `break-even stop · risk now $69`.
- Telegram offer: `Your stop at 1642.9 would end this trade at about -$113.`
- Telegram moved: `If it fills you exit at about break-even, before fees. $69 of open profit is still at risk.`

**S4. A click during a hold cancels the hold and also dismisses the card**
`app/src/main.ts:214-221`

`cancelHold` runs and control then falls into the tap branch. On CHECK that was harmless. On the CARD the same event now calls `/api/dismiss`.

- Scenario: the user holds to move the stop and a stray CLICK arrives. An envelope without `eventType` is read as a click (`main.ts:203`). The hold is cancelled and the card is gone until the offer resets.
- The tap branch is also not guarded by `committing`. A tap while "sending to the exchange…" clears the pinned rows and dismisses a card whose move is in flight. The move itself still completes.
- A dismissal is permanent. Probe: after dismiss the card does not return at +8%. One accidental tap loses the offer.
- Fix: `if (hold) { cancelHold(…); return }` for clicks, and add `!committing && offlineSince === null` to the tap branch. Consider hiding a dismissed card for 10 minutes instead of for good.

**S5. After a restart, or a slow order ack, the old stop stays and the receipt still says MOVED (probed)**
`server/src/service.ts:78`, `server/src/service.ts:318-334`

- Restart: `ownStops` is empty, so the old Walk-Away stop is treated as the user's. Probe: orders after the hold are 1650 and 1690, only one action was sent, and the receipt reads `STOP MOVED`. This is safe, since the entry stop fires first.
- Slow venue: the cancel reuses `fresh`. Probe: an order ack that takes 3.5 s makes the gate refuse the cancel as `9-stale`. Both stops rest, and the only trace is a console warning.
- In both cases a stale reduce-only stop is left on the book. Whether Hyperliquid cancels it when the position closes has not been observed here. If it does not, it could act on a later position in the same coin; it can only reduce.
- Fix:
  - refetch before the cancel when the snapshot is older than 2 s, as `protect` does;
  - when nothing was cancelled, say so: `old stop 1650 kept · entry stop first`;
  - for restarts, tag orders with a client order id (`WireOrder.c` already exists) and recognise them from open orders, or write `ownStops` to `data/`.

**S6. Read-only mode pings, but can never show the card (probed)**
`server/src/service.ts:145-148`, `server/src/service.ts:193`

Without an agent key the Telegram message still says "Open Walk-Away on your glasses and hold to move it", and the lens shows CHECK. Fix: skip the ping when `!venue.canSign`, or end the message with "move it on the exchange".

**S7. The card expires after 30 minutes and the offer is then lost (probed)**
`server/src/service.ts:51`, `server/src/service.ts:151`

Probe: 31 minutes after the ping, with the offer still valid, the screen is `check-covered`. It stays that way at +5%, with no new ping. A user who reads the Telegram message after dinner finds nothing to hold. Fix: drop the TTL, since the card's numbers are live and it already yields to uncovered risk. Otherwise clear `offered` on expiry so the offer can return, subject to the S2 cooldown.

## Nits

- **A rejected stop reads as "unconfirmed".** `service.ts:311` discards an `{ error }` status that `protect` would print. The real SDK throws on error statuses (`_methods/_base/errors.js`), so this only shows in the fixture.
- **"already placing stops"** is the busy message for a move as well (`service.ts:216`).
- **Protect then offer.** A protect hold at +1.5% places a stop below entry, and the next refresh pings and shows the card (probed). The lens goes from a receipt straight to a card. Acceptable; consider waiting one minute.
- **Newest card first.** A new ping replaces the card being read (`service.ts:158`). A hold that starts as it swaps acts on the new coin. Both actions are safe. Show the oldest first, and name the coin in the hold summary: `keep holding · ETH stop → entry`.
- **`/api/dismiss`** takes any string and has no auth. Any LAN client can clear cards. Same exposure as the rest of the API.
- **A notifier that throws synchronously** inside `updateOffers` makes `refresh` return null, which `protect` reports as "can't reach the exchange" (`service.ts:134-138`). `TelegramLink` does not throw. Wrap the call.
- **`offer.pos.markPx`** on the card is the snapshot mark, and the client dims it when stale. Fine.

## Checked and fine

- **Never without a stop (probed).** The new stop is sent first. A venue error, a gate refusal or an unconfirmed status returns `NOT MOVED` before any cancel, and the old stop is still there. A cancel failure is caught.
- **A user's stop is never cancelled (probed).** Cancels are built only from `ownStops`, which holds oids from `resting` acks. A stop with any other oid is skipped, and gate rule 7 would refuse it.
- **Concurrent holds (probed).** `committing` is checked and set with no `await` between. The second hold gets `nothing extra sent`. Background and lens refreshes skip while a commit runs.
- **Gate on the entry stop.** With profit above zero the entry trigger is on the loss side of mark and before liquidation, for longs and shorts. If the mark falls through entry before the order lands, the venue rejects it and the old stop stays.
- **Ticket and rate limit.** A move uses 2 of 20 actions on one ticket and one of 6 holds a minute. A dismiss uses neither.
- **Partial cover (probed).** A PART STOP position gets no offer and no ping, and the uncovered CHECK takes the screen.
- **Screen priority.** Uncovered beats the card, and read-only never shows a card. The user cannot get stuck: tap dismisses, double-tap exits, and each pending card needs one tap.
- **A tap never sends an order.** The client calls only `/api/dismiss`, and the server only deletes a map entry.
- **Widths.** Every card row is 42 characters or fewer for the tested values, and the hint row fits. `card.png` matches the code.
- **Prepare.** The client sends `{ action, coin }`, and the server validates the coin and rebuilds the action. The commit recomputes the offer from a fresh snapshot, so a forged coin cannot place anything the gate would not allow.

## Missing tests

1. Card lifetime: 1.01% → 0.99% → 1.2% (B1), a commit under 1%, TTL expiry (S7).
2. Staggered own stops with one better than entry: the offer figure and what gets cancelled (B2).
3. Off-tick entry for a long and a short: trigger side, no offer after the move, no `-$0` (S1).
4. Repeat pings: oscillation, restart, read-only (S2, S6).
5. `moveToEntry` failures: error status, sender throws, gate refuses the cancel as stale, cancel throws, empty `ownStops` after a restart.
6. A move and a protect committed at the same time.
7. Client: still none. The click-during-hold path (S4) is the first one worth extracting.
