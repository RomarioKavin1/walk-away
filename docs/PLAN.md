# Walk-Away: plan (simplified 2026-11-24, council R9)

**Promise:** One hold puts a stop on everything.
**Rule:** Hold means safer. Tap never sends an order. On your face you can only get safer.

Full UX, mockups and demo: `research/council/r9-ux-simplify.md`. User-test critique: `research/council/r9-user-test.md`.
This replaces the R3 spec's screen set and R8's Eyes-Off loop. The safety gate (`server/src/gate.ts`) is unchanged.

## User story
Arjun opens an ETH long before dinner. In the lift he remembers it has no stop.
1. He opens Walk-Away from the glasses: leaving now could cost $1,240, and one hold caps it at $240.
2. He holds for 1.5 s, and the stops are on the exchange before the doors open.
3. At dinner Telegram buzzes: ETH is up $91. He holds once more, and the stop moves to his entry. The phone never leaves his pocket.

## UX: 2 screens, 3 gestures
| Gesture | Meaning |
|---|---|
| Hold 1.5 s | Do the one safer thing named on screen (release early = nothing sent) |
| Tap | Skip. Never sends anything |
| Double-tap | Exit |

- **CHECK**
  - When something is uncovered it shows the positions, "If you leave now -$X", "After one hold -$Y", and `HOLD = place N stops`.
  - When everything is covered it shows "ALL COVERED · safe to walk away" and a `since 13:05` line. This also serves as the receipt and the return screen.
- **CARD:** one position, one offer, "move stop to entry". It is shown first when a Telegram ping is pending.
- **Defaults:** a fixed 2% stop, clamped to half the liquidation distance. No settings, menu or cursor on the lens.

## Telegram (doorbell + receipt)
It sends four messages: receipt, stop filled, "ETH up $91 · lock it in?", and "You left with N uncovered · Place stops?" with `Place` → `Confirm`. The only command is `/pair`.

## Build list
| # | Item | When |
|---|---|---|
| 0 | Spike S1: one real signed stop on testnet (**needs your keys**) | Tue |
| 1 | CHECK with live data and the hold bar, both states. Submittable alone | Wed |
| 2 | Telegram pairing, receipt, stop-filled message | Thu |
| 3 | Profit watcher → ping → CARD (move stop to entry) | Thu–Fri |
| 4 | `since` line on CHECK | Fri |
| 5 | "Left uncovered" question (`Place` → `Confirm`) | Fri |

The cut line falls after item 5. Below it: a Telegram `Remove` button, a loss-side close card, and the hardware wearing event as a session-end signal.

**Never this week:** auto Eyes-Off, voice, Away Clock, CLOSE HALF, HUD, lens settings.

Sat: film, README, safety table. Sun: submit by 17:00 IST.

## Demo (3 min, 6 beats)
1. In the lift: no stops, and the order book is empty.
2. Open the app: -$1,240 now, -$240 after one hold.
3. Hold → stops appear in the real testnet book → Telegram receipt.
4. Dinner ping → CARD → hold → the stop moves to entry.
5. He exits without holding → 2 minutes later Telegram asks → Confirm → stops placed.
6. The gate refuses an order that adds risk, live.
