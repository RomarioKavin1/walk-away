# Final 3 ideas: Heads Up hackathon council

Council process, 2026-11-22 (all members Fable, all files in `research/council/`):

| Round | Who | What came out |
|---|---|---|
| R1 | 4 generators: judge strategist, everyday-moments researcher, crypto native, interaction engineer | 24 ideas, merged into 8 candidates (`r2-shortlist.md`) |
| R2 | 4 critics: Even PM, TVM partner, sceptical engineer, real-user red team | Kills, mutations, wildcards (Walk-Away, Doorway, Leash, Called It) |
| R3 | 2 refiners + slot-3 tiebreak | Build specs for Guard, Mod Duty, Between |
| R4 | Fresh jury + innovation/pre-mortem auditor, both unanchored | Guard PASS 80.2 · Mod Duty REVISE 79.6 · Between REPLACE 72.6 |
| R5 | 3 inventors: voice/AI, crypto for non-traders, glasses-native | Verdict, Landed, As Said, Receipts |
| R6 | Fresh adjudicator, jury-calibrated | Verdict v2 replaces Between |

The ecosystem input was all 441 Even Hub store apps (`catalogue.txt`).
- Saturated: Telegram viewers, message aggregators, ~15 AI agents, crypto tickers, Claude Code remotes.
- Empty: anything that *acts* on Hyperliquid or an exchange, Telegram moderation queues, evaluator-side tools.

---

## 1. Walk-Away (build this one)
**Hyperliquid testnet · Track 2 (+3 stretch on Bybit demo) · Telegram bot for wake-up · jury 80.2 · novelty 6 → 7.5 with twist**
Spec: `council/r3-guard-spec.md`. Renamed from "Guard", because Nunchi already ships a Hyperliquid skill called Guard.

> "It reads your whole Hyperliquid account, and the only thing it can ever sign is less risk."

- **Moment.** You stand up from the desk with leveraged perps open. The cold open lands on one decision, not a dashboard:
  ```
  LEAVING?   3 positions   testnet
  ETH long 10x    no stop   liq 9.0%
  SOL short 5x    stop ok   risk $40
  Worst case now: -$1,240   13:05:12 · live 1s
  Hold: protect all
  ```
- **Write.**
  - **One hold** places an exchange-native, reduce-only stop on every unprotected position, one action per position.
  - The venue then watches while the app is closed. This is the only idea whose value survives the foreground-only rule.
  - A Telegram bot pings when a stop fires. Reopening the app shows "While Away".
- **Twist (auditor).** *Away Clock.* Say "back in 2 hours" and the stops are sized to the volatility over that window.
- **Revisions from the R4 jury.** Apply these:
  1. Add a tap-only `ARMED · CONFIRM / CANCEL` path next to every hold.
  2. Cancel only resting orders that **add** exposure. Never cancel a take-profit.
  3. Put the venue's wall-clock time next to every data age. The video tells one story: audit → hold → real orders in the HL UI → Telegram ping → gate tests.
- **Safety.**
  - The agent key cannot withdraw, has a named 14-day expiry, and lives on the server.
  - The server refuses anything that isn't reduce-only. Hyperliquid itself also rejects a TP/SL that isn't reduce-only.
  - The backend refuses to boot against mainnet.
- **Day-1 kill/go (Mon midnight).**
  - S1: place a reduce-only `sl` trigger through the agent key, read it back in `frontendOpenOrders`, then cancel it.
  - S4: confirm `long_press` reaches the app in the simulator, time the tap-then-long-press OS menu window, and confirm the layout fits.
- **Do before kickoff (account setup, not code).** Deposit ~$5 USDC on Hyperliquid mainnet from the demo address, so the testnet faucet unlocks.

## 2. Mod Duty: scam shield (primary backup, Best Telegram)
**Telegram Bot API only · Track 1 + Best Telegram ($1,000) · jury 79.6 → ~82 revised · novelty 6.5 → 8 with twist**
Spec: `council/r3-modduty-spec.md`.

> "Your group gets raided while you're hosting the AMA, and you mute the fake admin with one tap without looking away."

- **Wedge.** Crypto communities fighting "admin here, DM me for support" scams and lookalike admins. Combot and Rose don't advertise a human review queue or impersonation detection.
- **Loop.**
  - The AI handles obvious spam on its own.
  - Grey-zone items show one card at a time.
  - Tap bans and deletes, committed after a 5-second delay with undo (Telegram deletes are irreversible, so the undo window comes first).
  - Swipe keeps the message.
  - The AI drafts an FAQ answer, and a tap posts it.
- **Twist (auditor), *DM Tripwire*.** Since Bot API 10.2 a bot can send an ephemeral message that only the targeted member sees: "Admins never DM first. Tap to report that DM."
- **Revisions from the R4 jury.**
  1. Cut raid mode, chat lock, multi-group and join requests (incumbents do those); this frees about 1.5 days.
  2. Frame it as "AMA/launch-day duty" and measure seconds from bait to mute, lens vs phone.
  3. Ask the organisers at kickoff to run it in shadow mode in the hackathon's own Telegram group (about +4 points).
  4. Swipe during undo should not commit early.
- **Safety.** It never asks for anyone's Telegram login. The bot sees only groups it is added to and can be removed in two taps.
- **Risks.**
  - It needs a real group's yes. The go/no-go is Wednesday 20:00 IST.
  - Ephemeral messages have a known Android forum-topic bug, so test in a non-forum group first.

## 3. Verdict (hedge, the third distinct idea)
**Notion + Claude, with Telegram as the connected flow · Track 4 (+1) · jury 77.2 · novelty 7.5**
Spec: `council/r6-slot3-final.md` §6. It replaced "Between", the Slack+Calendar idea: jury 72.6, novelty 4.5, and Slack shipped "Today" in May 2026.

> "Score a live pitch without looking away, and every score carries the sentence that earned it."

- **User.** Demo-day judges, accelerator panels, VC associates. The jury of this very hackathon is the target user.
- **Loop.**
  - One rubric criterion per screen. Swipe sets the score, tap confirms it.
  - The mic attaches the founder's exact words as evidence; the server checks the quote is an exact substring of the transcript.
  - One hold (or the tap-only confirm) files the scorecard to Notion and updates a **blind** Telegram leaderboard. Scores reveal only after every judge has filed.
  - The team gets its quotes back.
- **Consent.**
  - Pitches only.
  - `Mic OK` is set per team and enforced on the server; with it off, only scores are recorded.
  - No audio and no transcript are stored: at most five 120-character quotes per pitch.
  - Interviews, exams and covert use are out of scope.
- **Day-1 kill/go.** Speech-to-text of a second speaker through the mic at one metre must give an exact quote on at least 4 of 5 taps within 4 seconds.
- **Switch to "Landed"** (in-person crypto payment check with a `NOT USDT` warning; jury 76.8) if kickoff says entries should touch crypto, **and** Trust Wallet's `twak risk` returns useful data for TON jettons.

---

## Portfolio
- **Distinct.** Different user (trader / community admin / pitch judge), different stack (Hyperliquid / Telegram Bot API / Notion+STT) and different track (2 / 1 / 4).
- **Build one.** Walk-Away first. Switch to Mod Duty if S1 fails by Monday midnight. Verdict is the hedge if both fail.
- **Shared core (build once).** Pairing code, server-rendered cards, delayed commit, hold-to-sign with a tap-only confirm, simulator e2e script (`tools/smoke.sh`).
- **Killed along the way.** Each was dropped for a verified reason:
  - Polymarket anything: DNS-blocked by the builder's ISP (sinkhole `49.44.79.236`) and no testnet.
  - Telegram inbox/reply apps: crowded, and they need an MTProto full-account session.
  - Signal-to-order: close to the store's financial-advice rule.
  - Gram Wallet: no developer API found.
  - Coinbase (sandbox is mocks) and IBKR (local gateway).

## Ask at the kickoff briefing (Nov 23, 13:30 IST)
1. Does a server-held Hyperliquid agent key that can't withdraw satisfy "no custody"?
2. What counts as a Gram Wallet integration, and is there an API?
3. Will the organisers let Mod Duty run in shadow mode in the hackathon Telegram group?
4. Do judges run apps in the simulator or on hardware?
5. Is pre-kickoff research acceptable if it is listed in the README? (Commit `research/` in the first commit.)
6. Does a `wss://` origin need its own `app.json` whitelist entry?
