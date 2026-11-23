# R8: independent jury on the hardware question

Written 2026-11-24. Read: the R7 papers, `r3-guard-spec.md` §3.3, `r4-jury.md`, `SPIKES.md`, `gate.ts`, `evenhub-docs.md` by grep.
**Not tested:** anything on hardware or in the simulator. Scores are opinion, ±4 per total.

## Verdict

Build **the loop: Eyes-Off → Away card → Return**. Eyes-Off is the hero because it is the only candidate a mouse or phone cannot copy. The Away card carries the read-and-write score and the Telegram prize. Eyes-Off is additive: if Thursday slips, cut it and ship combination A (84).

Two facts change the R7 papers:

- **The simulator emits no wearing events.** Docs, simulator caveats: "status events aren't emitted (user and device profiles are hardcoded)". The take-off signal cannot be filmed without hardware.
- **R7 overstated Android.** The docs say the WebView *may* be suspended under memory pressure; iOS keeps running. The switch does not fire "on nearly every phone lock".

## 1. Scores

Usefulness 25 · Read & write 20 · Technical 20 · UX 15 · Business & safety 20.

| Candidate | U | RW | T | UX | B | Total | Reason |
|---|---|---|---|---|---|---|---|
| 1. Baseline, desk-first | 17 | 17 | 17 | 11 | 15 | **77** | A mouse does it |
| 2. Away / Dinner Card alone | 20 | 18 | 17 | 12 | 15 | **82** | Best write; launch time unverified |
| 3. Eyes-Off alone | 21 | 15 | 15 | 12 | 15 | **78** | Unique, but one write and the signal is unfilmable |
| 4. Ratchet alone | 18 | 18 | 17 | 12 | 15 | **80** | It is `STOP>BE` on the card, not a product |
| 5. Print Guard | 17 | 15 | 14 | 11 | 13 | **70** | Static calendar reads as a mock; close to advice |
| A. Audit hold + card + Return | 21 | 18 | 17 | 12 | 16 | **84** | Coherent and fully filmable; the fallback |
| **B. Eyes-Off + card + Return** | 23 | 18 | 17 | 12 | 16 | **86** | One story, one hardware-only idea |
| C. Everything | 22 | 18 | 14 | 10 | 15 | **79** | Unfinished in five days |

### Attacks that changed the design

**Eyes-Off**

- **Gimmick test: why not just hold now?** Active traders do not rest stops while watching (wicks, mental stops). The switch serves them; the built hold serves everyone else. Both stay.
- **"Pre-shown stops" breaks the 3 s freshness rule.** Prices seen at arm time may be invalid at fire time. Fix: the plan stores absolute trigger prices; at fire the server refetches state and runs every order through rule 6. If mark has already crossed a trigger, nothing is sent for that coin and Telegram says so. The switch never closes and never cancels.
- **Trigger: both signals, different clocks.** The take-off event travels through the same WebView that may be dead, so the event alone misses a dead phone or lost BLE, the worst cases.
  - `wearing=false` or `in-case=true`: 30 s grace. Putting them back on cancels.
  - Lens heartbeat lapse: 90 s on the server clock. The client beats every 5 s only after a successful lens write, so a beat means the lens is drawing.
- **False triggers** (cleaning past 30 s, case, BLE drop, Android suspend, network loss). Cost: the stops the user approved get placed early. It fires once, then disarms. That fails toward less risk. State it in the README.
- **Undo.** Telegram inline `Remove stops` plus `Confirm`, paired chat only, 30 minutes. On the lens, the Return card. Removal cancels only order ids the plan placed.
- **Consent.** One 1.5 s hold on a screen showing every order, the trigger and the expiry is the same consent as placing them. That resolves rule 10, as restated in section 3.

**Away card**

- **Seconds, phone pocketed (estimate, not measured).** Menu open 1–2 s, find app 1–3 s, launch 2–4 s, state 1 s, read 2 s, pick and hold 2–3 s: **about 10–15 s cold**, 4–5 s if the app is already open. A phone with a Telegram inline button is about 6–8 s.
- **So the claim is not speed.** It is: phone pocketed, one hand, and a lens that can only sign less risk. Publish a race only if measured and won.
- **Telegram prize.** A fair claim if Telegram is the trigger, the receipt and the undo, with real orders; weak if the bot only notifies.

## 2. Winner

**Pitch.** Walk-Away is the only trading screen that knows when you stop watching: take the glasses off and Hyperliquid holds your stops; while you are away, one ping, one card, one hold.

**Hero moment.** Nobody touches anything. The lens goes dark, a clock runs, two reduce-only stops appear in the Hyperliquid testnet order book, and Telegram buzzes: `Eyes off 13:05 · 2 stops placed · Remove`.

## 3. Build list

1. **Audit + hold to protect now.** Client for the built server path. Submittable alone.
2. **Telegram bot.** Pairing, receipts, undo with confirm.
3. **Eyes-Off.** Arm record (persisted), heartbeat, watchdog, fire ping.
4. **Away card.** Watcher (mark within X% of stop, or in profit) → ping → cold open on one card. `STOP>BE` rests the new stop before cancelling the old. `LET STOP WORK` sends nothing.
5. **Return card.** On open or `wearing=true`: what fired, keep or remove.

**— cut line —**

6. `CLOSE HALF` (thin testnet books).
7. Quiet lens: one dim line, brighter as the stop nears.
8. Phone race shot.
9. Never this week: Ratchet notch, voice, Print Guard, Away Clock, IMU.

### `gate.ts` changes

- **Rule 10 restated.** "Every order traces to one hold. A hold signs either an immediate action or one armed plan. Timers, tripwires and voice never originate an order; a clock can only fire a plan a hold armed, once, and expire it."
- **New rule 14, plan origin.** `GateContext` gains `origin: 'hold' | 'plan'` and the plan record. With `origin: 'plan'` the gate allows only stop-loss trigger orders whose asset and trigger price equal the armed record and whose size is at most the live position. No closes, no cancels. The plan must be unexpired (8 h maximum), unfired, and armed by a rule-8 commit from the same device.
- **Rule 7 extended.** Plan-placed order ids stay cancellable for 30 minutes.

### New tests

Gate, plan origin:
1. An IOC close, a cancel, a trigger price that differs from the armed one, or a coin outside the plan: each refused (four tests).
2. Expired plan, second fire, or arm without a valid hold commit: each refused (three).

Watchdog:
3. No fire at 89 s; fire at 90 s; a beat at 89 s resets.
4. `wearing=false` then `true` inside 30 s: no fire.
5. Mark crossed the armed trigger: that coin skipped, others sent, ping names it.
6. Position closed or flipped, or coin already has a stop: skipped.
7. State cannot be refetched at fire: nothing sent, Telegram says so.
8. Disarm, then lapse: nothing sent.
9. Server restart restarts the lapse clock; no fire at boot.

Undo:
10. Cancels only plan-placed ids, only from the paired chat, only inside 30 minutes.

## 4. Screens

**Arm** (after the hold: header `ARMED · eyes-off`, row 7 `watching · tap to disarm`)

```
EYES-OFF PLAN           13:04:51 · live 1s
ETH long 10x    stop 1,643.3   risk -$180
SOL short 5x    stop 148.20    risk -$232
if both stop: -$412     nothing sent now
fires once: glasses off 30s, or lens
silent 90s · stops only · ends 21:04
HOLD to arm  ██████────────
tap: back                        testnet
```

**Away card** (cursor starts on the safest option)

```
AWAY 1h12 · ETH long 10x  13:05:12 live 1s
mark 1,698.0     entry 1,659.9
stop 1,677.0 · 1.2% away
if stopped: +$41        now: +$64
[STOP>BE]   CLOSE HALF   LET STOP WORK
new stop 1,659.9 — old one then cancelled
HOLD to sign  ──────────────
swipe: choose                    testnet
```

**Return**

```
WHILE YOU WERE AWAY · 1h12       live 1s
13:05 eyes off · 2 stops placed
13:41 ETH stop moved to breakeven
ETH +$64    stop 1,659.9 — entry
SOL -$38    stop 148.20
worst case now: -$232
[KEEP ALL]          REMOVE EYES-OFF STOPS
tap: keep · HOLD: remove         testnet
```

## 5. Demo video, 3:00

Split screen: simulator left, Hyperliquid testnet UI right, Telegram inset.

| Time | Beat | Shown |
|---|---|---|
| 0:00–0:20 | Problem | Two positions, no stops. "At my desk I am the stop." |
| 0:20–0:45 | Arm | Arm screen, hold bar fills, `ARMED`. Order book still empty |
| 0:45–1:20 | **Hero** | Quit the simulator on camera. Uncut clock to 90 s (sped up, timer visible). Stops appear on the right. Telegram ping |
| 1:20–1:35 | Wearing, honestly | Dev button `inject wearing=false`; 30 s grace; fires. Caption below |
| 1:35–2:15 | Ping | Phone filmed away from the desk: `ETH 1.2% from stop`. App opens on the card. Hold `STOP>BE`. New stop rests, old one goes. Receipt |
| 2:15–2:35 | Return | Return card; Telegram `Remove` shown, not pressed |
| 2:35–3:00 | Safety | Gate refusals run live: add-exposure order, plan-origin close, second fire. "On your face you can only get safer." |

**Captions, verbatim.**

- Wearing: "The simulator emits no device status events. This button calls the same handler the glasses call on take-off. Not tested on hardware."
- Ring: "Hold shown with the simulator's long press. The R1 ring and the temple send the same event. Ring not shown."
- Launch: no claim about seconds from the glasses menu unless measured on a Beta build.

## 6. Plan

| Day | Work | Exit test |
|---|---|---|
| Tue 24 | The three checks in section 7. BotFather bot, pairing. Server HTTP + WebSocket skeleton | S1 sends one real stop |
| Wed 25 | Client audit + hold end to end. Telegram receipts. **Record a safety take** | Baseline is submittable |
| Thu 26 | Eyes-Off: arm record, heartbeat, watchdog, rule 14, the new tests, arm screen, fire ping, undo | Quit simulator → stops in 90 s |
| Fri 27 | Watcher, Away card with `STOP>BE`, cold open, Return card. Promote to Beta | Ping → card → hold → receipt |
| Sat 28 | Noon: cut-line call. Then items 6–8 in order. README safety table. Film every take | All footage exists |
| Sun 29 | Edit, README, submit by 17:00 IST | Submitted with four hours spare |

If Thursday's exit test fails by 21:00, drop Eyes-Off to a README roadmap line and ship combination A.

## 7. Top risks and day-1 checks

1. **No signed order has ever been sent** (S1 is waiting on keys). *Today:* get the agent key, run `spike:s1 -- --send`, see the stop in the testnet UI.
2. **The hero's hardware signal is unverified and unfilmable.** Unknown: the status payload shape, whether take-off ends the session, whether a BLE drop is visible to the WebView. *Today:* log `onDeviceStatusChanged` in the simulator to confirm silence; post the three questions in the hackathon channel; if a G2 is reachable, test for 30 minutes. *Fallback:* lead the hero with the lens-heartbeat lapse, which is real end to end.
3. **Ping-to-card time may lose to the phone.** Menu launch needs a Beta build; launch with the phone locked and notification mirroring are unverified. *Today:* promote a hello build to Beta to prove the pipeline; ask in the channel. *Fallback:* claim hands and safety, not seconds; show the card arriving in an open session.
