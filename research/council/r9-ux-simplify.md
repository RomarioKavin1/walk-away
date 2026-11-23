# R9: UX simplification

Written 2026-11-24. Read: R3 guard spec, R7 ethnography, R8 jury. **Not tested:** nothing here was run on hardware or in the simulator.

## Verdict

Two screens, two gestures, one rule: **hold means safer, tap never sends an order.** Auto-firing Eyes-Off is cut; a Telegram question replaces it. This gives up R8's only hardware-only idea (86 against 84, ±4) for a plan one developer can finish.

## 1. User story

Arjun is a backend developer in Chennai who wears his G2 all day and holds two or three Hyperliquid perps most evenings. On Thursday he opens an ETH long before dinner and tells himself he will watch it. In the lift, bag in one hand, he remembers it has no stop.

**Before:** he unlocks his phone and fills one stop dialog per position, or he does nothing and checks his phone under the table all through dinner.

**After:** he opens Walk-Away from the glasses. It says leaving now could cost $1,240 and one hold caps that at $240. He holds for 1.5 seconds and the stops are on the exchange before the lift doors open. At dinner Telegram buzzes once: ETH is up $91. He holds once more and the stop moves to his entry. The phone never leaves his pocket.

## 2. The promise

**One hold puts a stop on everything.**

## 3. The UX

| Gesture | Meaning, on every screen |
|---|---|
| Hold 1.5 s | Do the one safer thing the screen names. Release early: nothing sent |
| Tap | Skip. Never sends an order |
| Double-tap | Exit |

Swipe is unused. The lens has no cursor, menu, settings or undo, so "on your face you can only get safer" is literally true.

**Screen 1, CHECK: something is uncovered**

```
WALK-AWAY · testnet                live 1s
ETH long 10x     NO STOP        liq 6.2%
SOL short 5x     NO STOP        liq 11%
BTC long 3x      stop ok        risk $60
If you leave now      -$1,240
After one hold        -$240
HOLD = place 2 stops  ━━━━━━────────────
release early = nothing sent
```

**Screen 1, CHECK: everything is already fine** (the same screen; it is also the receipt and the return card)

```
WALK-AWAY · testnet                live 1s
ALL COVERED · safe to walk away
ETH long 10x     stop 1,643.3   risk $80
SOL short 5x     stop 148.20    risk $100
BTC long 3x      stop 58,634    risk $60
Worst case to stops   -$240
since 13:05 · 2 stops placed · 0 filled
nothing to do · double-tap exits
```

With no positions: `FLAT · nothing to cover`.

**Screen 2, CARD: one position, one offer** (shown first when a Telegram ping is pending)

```
ETH long 10x · up $91              live 1s
mark 1,698.0       entry 1,659.9
stop now 1,643.3   if hit  -$40
stop at entry      if hit  $0
HOLD = move stop to entry  ─────────────
tap = leave it · nothing sent
```

The server picks the screen: pending card first, otherwise CHECK. Pairing happens on the phone.

## 4. Telegram's role

Telegram is the doorbell and the receipt: it says when to look, confirms what was signed, and asks the one question the lens cannot ask when it is off. **It is needed**, because the lens gets no push. It sends four messages only: receipt, stop filled, "ETH up $91 · lock it in?", and "You left with 2 positions uncovered · Place stops?" with a `Place` then `Confirm` button. The only command is `/pair`.

## 5. Feature rulings

| Feature | Ruling | Reason |
|---|---|---|
| Eyes-Off arm | CUT | "Armed" is a mode, and its screen needs a paragraph to explain |
| Wearing trigger | SIMPLIFY | One more way a session ends; it triggers a question, never an order |
| Heartbeat lapse | SIMPLIFY | Becomes "socket closed for 2 minutes"; filmable in the simulator |
| Grace period | CUT | A question needs no grace |
| Away card | SIMPLIFY | One offer, no cursor, no choice row |
| Return card | SIMPLIFY | One `since 13:05` line on CHECK |
| Undo | SIMPLIFY | Telegram `Remove` button only, below the cut line |
| STOP>BE | KEEP | The commonest away-from-desk move; reworded "move stop to entry" |
| CLOSE HALF | CUT | Thin testnet books, and it forces a chooser |
| Voice | CUT | Adds a mic, an STT service and a confirm card for no new action |
| Away Clock | CUT | Timers that act are the hardest thing to explain |
| Tripwire | SIMPLIFY | Server watcher that sends the profit ping; no lens card, no countdown |
| HUD | CUT | CHECK in its covered state is the HUD |
| Stop-size settings | CUT | Fixed 2%, clamped to half the liquidation distance; changed on the phone |

## 6. Is Eyes-Off worth it?

**No, not as an automatic order.** It costs a mode, two clocks, a new gate rule and about ten tests; its hero signal cannot be filmed in the simulator; and no signed order has been sent yet.

What survives is the insight behind it, as a question:

> If you leave with a position uncovered, Telegram asks once whether to place the stops.

Every order still traces to one human press, so rule 10 stays as written and rule 14 is not needed.

## 7. Demo, 3 minutes

1. **Problem.** In a lift, Arjun remembers two positions with no stops; the Hyperliquid order book on the right is empty.
2. **Read.** He opens Walk-Away: leave now and it could cost $1,240; one hold caps it at $240.
3. **Write.** The bar fills, two reduce-only stops appear in the real testnet order book, and Telegram sends the receipt.
4. **Ping.** At dinner Telegram says ETH is up $91; he opens the card, holds once, and the stop moves to entry on the book.
5. **Forgot.** Another day he exits without holding; two minutes later Telegram asks, and one confirm places the stops.
6. **Safety.** The gate refuses an order that adds risk, live: "On your phone you can do anything. On your face you can only get safer."

## 8. Build list

| # | Item | Day |
|---|---|---|
| 0 | Send one real signed stop on testnet (spike S1) | Tue |
| 1 | CHECK with live data, hold bar, both states. Submittable alone | Wed |
| 2 | Telegram: pairing, receipt, stop-filled message | Thu |
| 3 | Profit watcher, ping, CARD with move-stop-to-entry | Thu–Fri |
| 4 | `since` line on CHECK | Fri |
| 5 | "Left uncovered" question with `Place` and `Confirm` | Fri |

**— cut line —**

6. Telegram `Remove` on Walk-Away's own stops, 30 minutes.
7. A loss-side card: `HOLD = close now` when mark nears the stop.
8. Wearing event on real hardware as a session-end signal.

Never this week: automatic Eyes-Off, voice, Away Clock, CLOSE HALF, HUD, lens settings.

Saturday: film, README, safety table. Sunday: submit. If item 5 slips, demo beat 5 becomes the `since` line on CHECK.
