# R7: trader-life ethnography

Written 2026-11-24. Inputs: `r3-guard-spec.md`, `r2-critic-users.md`, `r4-jury.md`, `catalogue.txt`, `evenhub-docs.md` (grep), six web searches.

**What this is.** Desk research, not interviews. Survey figures come from exchanges with a commercial interest. Anything marked *unverified* was not confirmed today.

## Verdict first

- **"Ring hold under the table at dinner to protect all" is the wrong story.** Protection belongs before dinner. A trader who places first stops mid-meal has already failed.
- **Nobody will buy glasses for this.** The user is a G2 owner who already wears them all day and trades perps: a few thousand people.
- **The real glasses moments are two.** (1) The "did I leave the stove on?" thought in the lift, 30 to 120 seconds after leaving. (2) The Telegram ping at a moment when a phone is rude or impossible, where the answer is one of three risk-down choices.
- **The stronger pitch is behavioural.** The phone opens the whole exchange, including the buy button. The lens can only sign less risk. Away from the desk, that limit is the feature.

## 1. Twenty-four hours (IST trader with a job)

US events land in the Indian evening: CPI at 19:00 IST, US cash open at 20:00, FOMC at 00:30 (winter clock, my arithmetic). The volatile window is the commute, the gym and dinner.

| Time | Moment | What goes wrong today | What they do now | Glasses on? |
|---|---|---|---|---|
| 07:00 | Wake | Overnight move; phone checked in bed | Exchange app, Telegram alerts | No |
| 09:00 | Leave for work | Position opened last night has no stop | "I'll watch it" | Yes |
| 09:05 | Lift, cab, metro | Remembers the missing stop; hands full, patchy signal | Phone, HL mobile, one TP/SL dialog per position | Yes |
| 11:00–17:00 | Meetings, calls | Alert buzzes face-down phone; cannot look for 40 minutes | Sneaks a look, or stews | Yes |
| 18:30 | Commute, riding or driving | CPI prints while hands are busy | Checks at red lights | Yes |
| 19:30 | Gym | Phone in locker during US open | Checks between sets | Maybe |
| 20:30 | Dinner, family, date | Ping arrives; phone out reads as "not here" | Bathroom trip | Yes |
| 23:30 | Bed | FOMC at 00:30; 68% say they check prices after bed most nights (CEX.io survey) | Phone on pillow | Coming off |
| Monthly | Flight | Three to twelve hours offline | Flattens everything or prays | Yes |

Grounding:
- Hyperliquid's app reportedly pushes account events (fills, liquidations) but has no clear price-alert engine; traders bolt on Telegram bots such as the open-source `hl-notify`. Telegram is already where the trader gets told.
- The October 2025 cascade (over $19bn liquidated; over 1,000 Hyperliquid wallets fully wiped) started in the US afternoon and ran through Friday night. That is dinner and sleep in Asia and the Gulf.
- Kraken's survey: 63% of holders say emotional decisions hurt their portfolio. This supports "away from the desk, risk-down only".

## 2. Ranking

Each factor 1 to 5; score is the product.

| # | Moment | Pain | Freq | Glasses beat phone | Score | Note |
|---|---|---|---|---|---|---|
| 1 | Ping during dinner or meeting | 4 | 5 | 5 | 100 | Phone is socially costly; decision is small |
| 2 | Lift or cab "stove check" | 5 | 4 | 4 | 80 | Walking, hands full; phone needs N dialogs |
| 3 | Scheduled print while away | 4 | 3 | 4 | 48 | Known time, so a pre-emptive card works |
| 4 | Standing up at the desk | 5 | 4 | 2 | 40 | Mouse is there; current pitch |
| 5 | Flight boarding | 5 | 1 | 4 | 20 | Best Away Clock case, rare |
| 6 | Bedtime | 5 | 5 | 1 | 25 | Glasses are coming off; phone wins |
| 7 | Gym | 2 | 3 | 2 | 12 | Many do not lift in glasses |
| 8 | Riding or driving | 4 | 4 | 0 | 0 | Trading while driving is a safety disqualifier |

## 3. Use cases

### A. Stove Check (reshape of Walk-Away; hero)

- **User and moment.** G2 owner, 2 to 4 positions, in the lift or cab two minutes after leaving.
- **Why glasses win.** He is walking with a bag; the phone path is unlock, app, one dialog per position. The lens is one screen and one press.
- **Read.** The existing audit: unprotected positions, liq distance, "Worst case now".
- **Write.** Ring hold 1.5 s, or tap then `CONFIRM`, places reduce-only stops on all unprotected positions. Optional voice: "back in two hours" (Away Clock).
- **Demo.** Unchanged build. Only the framing and the opening shot change: corridor, not desk. Show orders appearing in the HL UI.
- **Risks.** A judge still says "do it before you stand up". Answer: the HL UI has no protect-all and no worst-case number, and people remember late.
- **Score.** Use 21, R&W 18, Tech 17, UX 12, Biz 15 = **83**. The same total as the spec, with a more defensible moment.

### B. Dinner Card (new second act; build this)

- **User and moment.** Same trader at dinner or in a meeting. Telegram buzzes: "ETH halfway to your stop" or "SOL +4.2%".
- **Why glasses win.** One glance and one ring press under the table, against a phone on the table and a full exchange UI.
- **Read.** Cold open straight to one card: coin, PnL, mark, stop, age, venue time.
- **Write.** Three choices, cursor on the safest:
  - `STOP>BE` (tap): new stop at entry, then cancel the old one. "Moved stop to breakeven" is the commonest thing a trader does to a winner while away.
  - `CLOSE HALF` (hold or tap-confirm).
  - `LET STOP WORK` (tap): nothing sent.
- **Demo.** Simulator: Telegram message on the phone, app opens on the card, ring press, the new stop appears in the HL UI, Telegram receipt. All real testnet orders; the spec already has tripwire and `STOP>BE` logic.
- **Risks.**
  - Launching the app from the lens without touching the phone is *unverified*. If it needs the phone, the win shrinks to "one tap after open". Check today.
  - Whether Telegram notifications mirror to the lens is *unverified*. Write bot messages as one 42-character line anyway.
  - Testnet price rarely moves on cue; trigger the tripwire with a tight threshold, and say so.
- **Score.** Use 22, R&W 19, Tech 17, UX 13, Biz 15 = **86** when shown together with A.

### C. Print Guard (optional, half a day)

- **User and moment.** CPI at 19:00 IST while he commutes. Telegram pings 20 minutes before a scheduled print.
- **Why glasses win.** The decision arrives before the move, while he stands in a metro holding a rail.
- **Read.** "CPI in 20 min. ETH 10x, stop 2% away, liq 9%."
- **Write.** `TIGHTEN` (stop to 1%), `HALVE`, `LEAVE`. All reduce-only.
- **Demo.** A scheduled event set five minutes ahead, labelled as a demo event.
- **Risks.** The event list is a static file, which a judge may call a mock. Tightening before a print invites a stop-hunt; call it a choice, not advice.
- **Score.** Adds about one point of usefulness. Build only if A and B are done by Friday.

### D. Boarding (free with Away Clock)

- **User and moment.** At the gate, six hours offline ahead.
- **Verdict.** Do not build separately. Use it as the spoken example for Away Clock: more vivid than lunch, and no mouse is present.

## 4. Killed

- **Under-the-table protect-all as the hero.** First stops belong before the meal.
- **Always-on PnL glance.** About ten tickers in the store already; it feeds the anxiety and has no write.
- **Anything while riding or driving.** No speaker, so the read needs eyes. It fails the safety criterion.
- **Sleep.** The largest pain, and the glasses are on the nightstand. The stops and the Telegram bot cover it.
- **Telegram `/flatten` as a selling point.** Existing bots do it. Telegram stays the wake-up and the receipt.

## 5. Recommendation

Tell one loop in three beats: **Leave** (Stove Check in the corridor), **Ping** (Dinner Card, ring, `STOP>BE`), **Return** (While Away). Open the video away from the desk. One line carries the pitch: "On your phone you can do anything. On your face you can only get safer."

Check today:
1. Can the app be opened from the glasses menu with the phone pocketed?
2. Does a Telegram notification show on the lens?
3. Does the SDK's "wearing status" fire in the simulator? If it does, "glasses off with an unprotected position" could prompt the audit at bedtime, in-session only.

## Sources

- [hl-notify](https://github.com/xvca/hl-notify)
- [Hyperliquid mobile alerts guide (third party)](https://supa.is/article/hyperliquid-mobile-price-alerts-notifications-setup-2026)
- [CryptoSlate on the CEX.io sleep survey](https://cryptoslate.com/bitcoins-recent-decline-fuels-sleep-nights-among-traders/)
- [Kraken FOMO survey](https://www.kraken.com/au/learn/crypto-fomo)
- [FTI Consulting on the October 2025 crash](https://www.fticonsulting.com/insights/articles/crypto-crash-october-2025-leverage-met-liquidity)
- [Inside the $19B Flash Crash](https://insights4vc.substack.com/p/inside-the-19b-flash-crash)
