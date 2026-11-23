# R7: contrarian pivot scout

Written 2026-11-24 (5 build days left). Inputs: `FINAL-IDEAS.md`, `r2-shortlist.md`, `r3-guard-spec.md`, `r4-innovation-premortem.md`, the R5/R6 verdicts, `catalogue.txt`, `docs/PLAN.md`, and the code in `server/src` and `app/src`. All scores are my judgment, not measurements.

## Verdict

- **No full pivot beats Walk-Away in 5 days.** Every idea where the glasses are the whole point and the stack is not reused (in-person, social, Demo Day) was already invented in R5 and lost in R6, or reuses under 20% of the code.
- **The product is right; the hero moment is wrong.** "Leaving the desk" happens at the desk, where a mouse wins. The same code serves a moment where no mouse exists: **you are already away, the phone buzzes, and your hands or attention are taken.**
- **Pick: candidate 1, "Away" as the core moment.** Leaving the desk becomes the 10-second setup, not the story. Self-score 83 against about 80 for desk-first Walk-Away.
- **Needs no gate change.** `gate.ts` already allows reduce-only closes (5% slippage cap) and cancels of orders Walk-Away placed, which covers every write below.

## What I checked in the repo

- Built: `gate.ts`, `stops.ts`, `rounding.ts`, `venue/hyperliquid.ts`, 3 test files, a 128-line `app/src/main.ts`.
- **Not built yet: the Telegram bot.** No file in `server/src` imports grammy. Every candidate below needs it, so it is day-1 work either way.
- Not verified by me: how many seconds it takes to open an app from the glasses after a phone buzz, and whether the simulator feeds microphone audio. Both decide how candidates 1 and 3 look on video.

## Candidates

### 1. Away (Walk-Away with the moment moved off the desk)

- **User and moment.** A perp trader in a meeting, on a metro platform, carrying shopping, or mid-conversation at a meetup. The phone buzzes: the Telegram bot says `ETH 1.2% from your stop`. Taking out the phone, unlocking, opening Hyperliquid and editing a stop takes a minute and both hands, and is rude across a table.
- **Why glasses win.** It is the only screen you can read and act on while your hands and your eye contact stay where they are.
- **Read.** One card, not a dashboard:
  ```
  AWAY 1h12   ETH long 10x      13:05:12 · live 1s
  mark 1,698   stop 1,677 (1.2%)
  if stopped: -$210      now: +$64
  > Stop to breakeven   Close half   Leave it
  ```
  Left open as a session HUD, it shrinks to one line and gets brighter as the nearest stop gets closer.
- **Write.** Swipe picks, hold signs (tap → `ARMED · CONFIRM` as the fallback). `Stop to breakeven` is a cancel of our own stop plus a new reduce-only trigger. `Close half` is a reduce-only market order. The bot posts the receipt to Telegram.
- **Demoable in simulator.** All of it: Telegram alert on a phone screen recording, card, swipe, hold, order visible in the Hyperliquid testnet UI, receipt in Telegram. Film the Telegram half on a real phone away from the desk.
- **Reuse.** About 85%. New: a mark-vs-stop watcher on the server, the bot, one card, two intents.
- **Risks.**
  - If opening the app from the glasses takes more than about 5 seconds, the story weakens. Time it on day 1; the session-HUD framing is the fallback.
  - Testnet books are thin, so a close-half fill can look odd. The slippage cap already refuses bad ones.
  - It is still "a trader's tool", so the audience stays narrow.
- **Score.** Useful 21/25 · Read & write 17/20 · Technical 17/20 · UX 12/15 · Business & safety 16/20 = **83**.

### 2. Tape Touch (Telegram news that touches your positions)

- **User and moment.** The same trader, away, in a Telegram group where news breaks. The bot sits in a group the user owns or admins, and flags only messages naming a coin they hold: `"SOL validator outage" · you: SOL long 5x, no stop`.
- **Why glasses win.** The news and the exposure appear together in the second it matters, without scrolling a chat on a phone.
- **Read.** The quoted message, the matching position, liquidation distance.
- **Write.** Hold: protect (stop) or close half. Swipe: dismiss. Reduce-only, so it is not a signal-to-order app (that was killed in R2 for the advice rule).
- **Demoable.** Yes: post in a test group, the card appears, hold, order lands.
- **Reuse.** About 70%. New: bot group listener, ticker matcher, one card.
- **Risks.**
  - The Bot API sees only groups the bot is in. Third-party alpha channels need MTProto, which is out.
  - The read half is crowded: `Edgeflare.app` ("crypto signals, entries & news") and `Market News` are in the store.
  - False matches ("SOL" in "solution") look bad on video.
- **Score.** 19 · 16 · 15 · 11 · 15 = **76**. Best shot at the $1,000 Telegram prize among these, but a weaker main entry.

### 3. Squawk (voice-first risk desk)

- **User and moment.** Walking, cooking, at the gym between sets. Hold the ring and say "stop ETH to breakeven", "close half SOL", "back in two hours".
- **Why glasses win.** Mic plus lens: you speak the intent, read the drafted ticket, and sign with a hold, with no phone.
- **Read.** The parsed ticket in plain words, with the before and after worst case.
- **Write.** Hold to sign. The model's output goes through `gate.ts` like any other order, so a mis-heard phrase can only ever reduce risk. That is a strong line: "the AI can be wrong; the gate cannot add risk."
- **Demoable.** Hold-to-talk start and release are scriptable. Whether simulator audio reaches the backend is unverified; the fallback is the phone mic.
- **Reuse.** About 75%. New: STT call, intent parser, ticket card.
- **Risks.**
  - STT on ticker names ("SOL" vs "soul", "ETH" vs "if"). Needs a constrained vocabulary of the user's open positions only.
  - `docs/PLAN.md` already cut voice below the Away Clock for good reasons.
  - About 15 voice agents are in the store, so "voice" alone earns nothing.
- **Score.** 20 · 17 · 14 · 11 · 15 = **77**.

### 4. Handshake (conference contact capture to Telegram)

- **User and moment.** Dubai Demo Day or any meetup. Right after meeting someone, hold and say "Priya, TON Foundation, send deck, follow up Thursday".
- **Why glasses win.** You keep talking and never look at a phone; the note is filed before the next handshake.
- **Read.** The drafted follow-up, one screen.
- **Write.** Tap posts it to your own Telegram notes chat and returns a deep link for the other person. The bot cannot message someone who has not started it, so the real send is still manual.
- **Demoable.** Yes.
- **Reuse.** About 15%: only the app shell and the bot. None of the gate, stops or Hyperliquid code.
- **Risks.** It throws away the tested safety story, which is the entry's best asset; Track 1 only; `Notes`, `whats-their-face` and several voice memo apps are close neighbours.
- **Score.** 20 · 14 · 13 · 12 · 12 = **71**. Rejected.

### Killed without a write-up

| Idea | Why |
|---|---|
| Head-nod to confirm, shake to cancel | The simulator returns null for IMU, so it cannot be shown or tested. |
| Driving use | A trading action while driving is a safety negative under a criterion worth 20%. Use walking, transit or a meeting instead. |
| In-person side bets / "Receipts" on Hyperliquid testnet | Needs orders that add exposure, which the gate refuses by design. Receipts already lost in R6. |
| Location-armed stops ("left the desk") | Foreground-only means the app must already be open. Worth one header line at most, not a product. |
| Landed, Verdict | Already adjudicated in R6. Nothing new to add in 5 days. |

## Best pick: candidate 1

Why it beats desk-first Walk-Away:

1. **It answers the 40% pre-mortem reason directly.** R4 said the most likely loss is "judges saw a stop-loss button at a desk where the full UI is open". Away has no desk in the frame.
2. **It turns the Telegram bot from a notification into the trigger.** The loop becomes Telegram read → lens decision → venue write → Telegram receipt, which is a real two-app flow and a fair claim on the Telegram prize.
3. **It costs about 1.5 days, not a rebuild.** Watcher and bot (the bot was due anyway), one card, two intents. No gate change, and the 38 tests stay valid.
4. **The one-hold "protect all" stays** as the opening 10 seconds of the video, so nothing built is wasted.

What it does not fix: the user is still a leveraged perp trader, and the judges still see testnet. If the app-open time from the glasses is slow, sell it as a session HUD you leave on while away.

## Suggested order for the 5 days

1. Day 1: Telegram bot plus the mark-vs-stop watcher. Time app-open from the glasses.
2. Day 2: Away card with `Stop to breakeven` and `Close half`, plus receipts.
3. Day 3: one-line session HUD with brightness by distance. Record the uncut "order appears in the Hyperliquid UI" take.
4. Day 4: Away Clock if green; one voice verb from Squawk ("stop ETH to breakeven") only after that.
5. Day 5: video shot away from the desk, README, submit.
