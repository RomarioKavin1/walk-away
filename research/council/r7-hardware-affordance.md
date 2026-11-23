# R7: hardware affordance map

Written 2026-11-24. Lens: where G2 + R1 clearly beat a phone for Walk-Away's domain.

**Read:** `evenhub-docs.md` (grep of device APIs, lifecycle, FAQ), `r3-guard-spec.md`, `r4-jury.md`, `r2-critic-users.md`, `SPIKES.md`, `catalogue.txt`.
**Not tested:** anything on hardware. Scores are my opinion, ±3 per total.

## Verdict

Keep Walk-Away, but change what the glasses do. The strongest affordance is not the ring or the glance. It is **wearing detection**: the docs say put-on / take-off events fire (`onDeviceStatusChanged`, FAQ line 3309). The glasses are the only screen that knows whether you are looking at it. Build the product on that:

> **While you are watching, you are the stop. The moment you stop watching, the venue is.**

That turns the worst platform limit (foreground-only, no alerts) into the feature, and it is something a mouse cannot do.

## 1. The proposed reframe, pressure-tested

"Ring hold under the table at dinner" fails as the pitch, for three reasons:

1. **The hold belongs at the door, not the table.** Once the stops are placed, there is nothing left to hold at dinner. The product's own promise makes the dinner scene empty.
2. **It needs the user to remember** at the exact moment they are distracted. R2 already said the app is usually not open when things go wrong.
3. **A glance at dinner is still visible**, and the R1 is optional hardware that cannot be shown in the simulator.

What survives: the away session needs a write that a resting stop cannot make for you. That is use case B.

## 2. Capability map

| Capability | Trading moment where it beats a phone | Verdict |
|---|---|---|
| **Wearing detection + foreground heartbeat** | Glasses come off, app closes, phone dies or leaves BLE range while positions are unprotected | **Hero.** No phone or desktop equivalent; mouse idle is not absence |
| **Always-in-view display** | 5–40 minutes away with hands busy (dog lead, pram, train rail, cooking). A locked phone in a pocket shows nothing | Strong, but only as a session you start |
| **Brightness (levels 1–4)** | Peripheral urgency without sound: lens dim when all is covered, bright only when something needs you | Keep. "Quiet lens" is the UX story |
| **R1 ring / temple press** | One-thumb write with the other hand occupied; phone path is unlock, open, find, edit, confirm with two hands | Strong for a one-step write, weak for anything with a number |
| **Private display, no camera** | Account size and PnL are unreadable to the person opposite; nobody is filmed. A phone or laptop in a café shows both | Real, one line in the pitch |
| **Mic / voice** | Hands wet or full. In public, saying "close half" aloud is worse than a phone | Selector only, never the commit |
| **IMU head motion** | "Stood up from the desk" as the trigger | Killed for the build (section 4) |
| **Location** | "Left home" geofence as the trigger | Killed: indoor fixes are poor and the stream stops when the WebView suspends |
| **Phone notifications on the lens** | Telegram stop-fired ping reaching the lens with the app closed | **Unverified.** If true it is the free background channel; 15 minutes on hardware decides |

## 3. Use cases

### A. Eyes-Off switch (reshape; make it the hero)

- **User and moment.** Persona A at the desk with two unprotected perps, glasses on, Walk-Away open as a dim one-line HUD. He takes the glasses off to wash his face, or his phone locks in his pocket on the way to lunch. He did nothing and remembered nothing.
- **Why glasses win.** "It is the only trading screen that knows you stopped looking, and it places your stops for you when you do."
- **Read.** `ARMED · eyes-off 60s · 2 stops ready · worst −$412`. After the event, Telegram: `Eyes off 13:05 · 2 stops placed · /undo`.
- **Write.** One 1.5 s hold arms the plan for this session (tap-only `ARMED · CONFIRM` path kept). From then on the absence of a gesture is the write: the client sends a heartbeat every 5 s carrying `wearing: true`; if it lapses for 60 s the server places the pre-shown stops.
- **Stack reuse.** Stop builder, adapter, gate and bot unchanged. New: heartbeat endpoint, watchdog, arm record with expiry, about eight gate tests. One day.
- **Simulator demo.** Arm, then close the simulator window on camera. A wall clock runs. At 60 s the stops appear in the Hyperliquid testnet UI and the Telegram ping lands. This is the best 20 seconds available to this project. Wearing detection itself: check whether the simulator emits a status change; if not, caption it "on hardware, take-off sends the same signal" and show the code path and a unit test.
- **Risks.**
  - A server acting with no gesture is a safety question. Answer: explicit arm, session expiry, reduce-only, the exact orders shown before arming, undo in Telegram.
  - Android suspends the WebView on lock, so the switch fires on nearly every phone lock. That is correct behaviour (the lens is frozen, so the user is blind), but it makes the feature "auto-protect soon after arming" on Android. Say so.
  - Switching to another glasses app also fires it. Also correct; state it.
  - Network blips: require lapse on the server clock, not a missed single beat.
- **Score.** Usefulness 22/25, read & write 17/20, technical 17/20, UX 12/15, business & safety 15/20. **83.**

### B. Ratchet (the away-session write)

- **User and moment.** Same trader, ten minutes into walking the dog. Lead in the left hand, stops already resting. ETH has run +3% in his favour.
- **Why glasses win.** "Locking in a winner is one thumb press on a ring while walking; on a phone it is a two-handed modal with a typed price."
- **Read.** One row per position; a row brightens only when a tighter stop is available: `ETH +3.1% · stop −2.0% → BE`.
- **Write.** Ring or temple hold moves the stop to breakeven (or one notch tighter). The gate enforces a one-way valve: a new stop must be closer to mark on the loss side than the old one; the new order rests before the old one is cancelled, so the position is never bare. No numbers are entered.
- **Stack reuse.** Stop-to-breakeven is already in the spec. New: the monotonic predicate and tests. Half a day.
- **Simulator demo.** Fully, including the old and new stop in the Hyperliquid UI. Ring source cannot be shown; route by event source in code and say the temple and ring share the gesture.
- **Risks.** Testnet prices rarely move on cue, so seed a position already in profit. A tighter stop is more likely to be wicked out; label it.
- **Score.** 20 / 18 / 17 / 12 / 15. **82.** Alone it is a feature; with A it is the second act.

### C. Phone race (a demo device, not a feature)

Film the same Ratchet on a real phone beside the simulator with one stopwatch: unlock, open Hyperliquid, positions, edit TP/SL, type, confirm against one hold. Publish the measured times, whatever they are. This is the cheapest way to move the 25% criterion, because the claim is otherwise asserted and never shown. Two hours. If the phone wins or ties, cut the shot and rethink B.

### D. Voice selector (small, optional)

- **Moment.** Hands wet in the kitchen, no ring.
- **Why glasses win.** Weak: phone assistants cannot reach a Hyperliquid stop, but the phone mic is otherwise equal.
- **Read and write.** Three words only: "breakeven", "tighter", "half". Voice selects and the lens shows `HEARD: breakeven ETH`; a press commits. Voice never commits and never carries a number.
- **Simulator demo.** Yes, with a real mic (`--aid`).
- **Risk.** Speech in public; STT latency through the backend.
- **Score.** Adds about 1 point to read & write ("short phrase" is named in the rubric). Build only if A, B and C are done by Friday night.

## 4. Killed

- **IMU stand-up prompt.** It is the literal product name and the best idea on paper. Killed because the axes and units are undocumented, the simulator returns null, and one developer cannot tune a detector blind in five days. A faked version would cost more trust than it earns. README roadmap line only.
- **Head-nod confirm.** False positives while walking, on a money action.
- **Geofence trigger.** See the table.
- **Voice thesis note** ("out if BTC loses 58k", replayed when the stop fires). Charming, not a risk feature, and a phone does it equally well.
- **Floor Walk** (a risk lead watches several public addresses read-only and taps to send a Telegram nudge). Real accounts and a good Telegram story, but it is a bot with a lens attached. Usefulness on G2 would score lower than today.
- **Dinner as the headline.** Section 1.

## 5. Recommendation

Ship Walk-Away as three beats and cut the video to match:

1. **Door:** audit and one hold (built).
2. **Eyes-off:** close the app, the venue takes over (A).
3. **Away:** Ratchet with one press, raced against a phone (B + C).

Day order: A on Wednesday, B on Thursday, C and the video on Friday and Saturday, D only if spare.

## 6. Open checks, in order

1. Does `onDeviceStatusChanged` report wearing changes in simulator 0.9.5? (30 minutes.)
2. Does taking the glasses off end the foreground session, or only change the status?
3. Do phone notifications mirror to the lens while a plugin is closed? Needs hardware or a question in the hackathon channel.
4. Heartbeat behaviour on Android lock, measured, so the README states the real lapse time.
