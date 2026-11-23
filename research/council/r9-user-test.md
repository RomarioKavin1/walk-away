# R9: role-played user test of the r8 plan

Written 2026-11-24. Read: `r8-jury-hardware.md`, `r3-guard-spec.md`.
**This is role-play, not research.** No real users, no hardware. Every quote is invented.

## 1. Walkthroughs

### Priya (PM, 3–10x, evenings)

- **Setup.** "Agent key, Telegram bot, pairing code. Three chores before I see a position." She finishes only if one phone page walks her through it.
- **Arm screen.** Confused. "`nothing sent now` next to `HOLD to arm`. Did I place stops or not?" And: "`lens silent 90s`. Silent how? It has no speaker."
- **Why arm at all?** Never bothers. "If I want stops, place them. Why promise to place them later?" She has no mental stops. r3's `PROTECT ALL` is her whole product.
- **Wearing them.** Would not trust. "I wear these for the teleprompter. If I open it while armed, does the trading app stop drawing and fire?" By r8's heartbeat rule it would, 90 s later. Not checked against Even Hub app switching.
- **Glasses off.** "I took them off to rub my eyes and got stopped out on a wick?" 30 s is shorter than cleaning a lens.
- **Away card.** Faster on phone. "Telegram buzzed, so the phone is in my hand. You want me to pocket it and dig through a glasses menu?" r8's own estimate: 10–15 s on the lens, 6–8 s on the phone.
- **`STOP>BE`, `LET STOP WORK`.** "BE? And is 'let stop work' a button that does something?" `old one then cancelled` reads as danger.
- **Return card.** Clear. She likes it.

### Marco (full-time, 5–15 positions)

- **Arm screen.** Would not trust. "It shows two rows. I have twelve positions. I'm signing ten orders I can't see." r8's consent claim ("a screen showing every order") fails above about three positions.
- **Stop levels.** "Who picked 1,643.3? My stops sit on structure, not 2% from wherever mark is." No per-position level on the lens; he'd set them in Hyperliquid.
- **The premise.** "At my desk I have six monitors. Why am I wearing glasses?" Eyes-Off needs him to wear them while watching. He doesn't.
- **Lapse trigger.** Deal-breaker. "A Bluetooth drop places twelve stop-markets with 10% slippage. That is not 'toward less risk'. A hunted stop is a realised loss."
- **Server.** "Whose server holds the key?" He accepts a key that cannot withdraw and expires, if he can self-host.
- **Away card.** Never bothers. "One card per position, fifteen positions. Put the `STOP>BE` button in the Telegram message. My bots already do that."
- **Return card.** A log he would read in Telegram.

### Judge (3 minutes, 50 demos)

- **0:00–0:45.** Hold bar fills. "The order book is still empty. What did I just watch?"
- **0:45–1:20, the hero.** Confused. "You quit a simulator and I watch a sped-up timer. The glasses app's best moment is the glasses showing nothing."
- **1:20–1:35.** Trust drops. "A dev button, and a caption saying 'not tested on hardware'. So the headline feature has never run."
- **Two clocks.** "30 s or 90 s? Why two?" No time to learn it.
- **Ping.** "The phone alerts you, then you use the glasses. Why not finish on the phone?"
- **2:35–3:00.** Terminal test output. Eyes glaze. "On your face you can only get safer" lands; the tests do not need 25 s.

## 2. One thing valued, one thing that kills it

| Persona | Would value | Would uninstall or mark down for |
|---|---|---|
| Priya | One hold as she stands up; `worst case -$1,240` becomes `-$180` | A stop she didn't expect, placed because she took the glasses off |
| Marco | One worst-case number for the whole book, at a glance | The first false fire from a BLE drop |
| Judge | Hold on the lens, real stops appear in the order book | A hero that cannot be shown on glasses |

## 3. Complexity audit

| Concept | Essential? |
|---|---|
| Stop, worst case | Yes. Users already know them |
| Hold to sign | Yes |
| Undo | Yes, but one window. r3 says 5 s, r8 says 30 min |
| Pairing | Yes, once, on the phone |
| Data age (`live 1s`) | Yes. Passive, nothing to learn |
| Agent key | Setup only. Never on the lens |
| Plan (orders for later) | No |
| Arm, disarm | No |
| Grace, 30 s | No |
| Heartbeat, `lens silent 90s` | No. Server internals on a consent screen |
| Fires once, 8 h expiry | No |
| Two ways to place the same stops (now, or eyes-off) | No |
| `BE` | Optional. Write `STOP TO ENTRY` |
| `LET STOP WORK` | No. It means "dismiss" |
| Away card and Return card as two things | No. One "while you were away" screen |
| Tripwire, voice grammar, HUD, cursor, brightness levels | No |
| Reduce-only, testnet | Never user-facing, beyond the header label |

**Minimal set: four.** Worst case, hold, undo, "Telegram tells you what happened".
r8 as written needs about fourteen.

## 4. Trust: Eyes-Off

| Persona | Feature or fear | Why |
|---|---|---|
| Priya | Fear, mild | She cannot predict when it fires |
| Marco | Fear, hard | Orders from a signal he does not control |
| Judge | Great pitch line, liability as a product | "Trades when Bluetooth drops" |

What would make it trustworthy:

- **Drop the vocabulary.** No "plan", "arm", "fires", "heartbeat". Say: `If you take the glasses off, I place these 2 stops. Nothing else.`
- **Warn before placing, with a cancel.** Telegram: `Glasses off. Placing 2 stops in 2:00. [Cancel]`. Today the first message arrives after the orders. The 2:00 is my guess; 30 s is too short for all three.
- **Off by default.** A toggle shown after a normal protect hold: `Do this for me if I forget`.
- **A connection loss should not place orders silently.** Same warning, same cancel. Cost: a dead phone delays protection by the window.
- **Cap the list.** If the stops do not fit on one screen, refuse to enable it.

Keep it, demoted. As hero it asks for trust the demo cannot earn: no hardware run, and the lens is dark at the key moment. As a safety net behind the hold it is a good second act.

## 5. Verdict: the simplest version all three accept

**Walk-Away.** Open the app as you stand up. One screen: your positions, which have no stop, and `worst case now -$1,240`. Hold 1.5 s. Stops rest on Hyperliquid; the line becomes `-$180`; undo is one tap. Close the app.

Telegram reports fills, with `Stop to entry` as an inline button. Opening the app again shows what happened while you were away.

Optional, off by default: "if I forget, do it when I take the glasses off", with a warning and a cancel before any order.

No arm screen, no Away card, no second timer.

Marco's yes covers only the worst-case glance.
