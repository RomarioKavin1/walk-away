# R5 inventor: glasses-native first

Written 2026-11-22. Inputs: `HACKATHON.md`, `r4-jury.md`, `r4-innovation-premortem.md`, `catalogue.txt`, `evenhub-docs.md` (grep), R1–R3 files by grep, 7 web searches and 3 doc pages read.

Labels: **Found** = seen this session (search summary or doc page, not tested). **Memory** = not checked this session. Scores are my judgment, not measurement.

## Verdict

- **Stake the slot on Verdict** (idea 1): eyes-up scoring of a live pitch or interview, written to Notion as you tap. Self-score 79, novelty 7.5.
- **Receipts** (idea 2) is the crypto-native alternative: every coin someone pitches you out loud becomes a tagged paper trade and a track record. Self-score 74, novelty 8, weaker write.
- **Killed four ideas**, including all four examples in the brief. Each has a named app in the store already (section 1).
- **The gap both ideas use:** the store has 20+ apps for the person *talking*. It has none for the person *listening and judging*.

## 1. What the catalogue already covers (and what I killed)

| Brief example / my candidate | Already in the Even store | Elsewhere | Result |
|---|---|---|---|
| Teleprompter from Slides notes | Presentation Notes, Powerslides, SpeechSlide AI, Cue Prompter, Telepages, 4 language teleprompters | Google showed notes on glasses at TED2025 (Found) | **Killed.** Novelty 2. |
| Audience Q&A for a presenter | **Audience QA Cue** ("Live audience questions on your G2"), Twitch Chat ×2, Chat ("Your fans. On your glasses") | Sli.do had a Google Glass app with top-voted questions in 2014 (Found) | **Killed.** Also cut twice already as Stage Queue (R2, R3). |
| Negotiation / sales assistant with Notion notes | Sayvi ("Listens to conversation, suggests what to say"), AI Second Brain ("smart meeting cues"), Notion Vision, Notion Talk, Thought Partner | Even's first-party Conversate shows prompts in conversation (Found) | **Killed.** Novelty 3. Competes with a first-party feature. |
| Interview prep | Interview Trainer ("Practice interviews with eye contact") | n/a | **Killed.** |
| "Answered": host speaks the answer, bot posts it as a threaded text reply and builds the AMA recap | Audience QA Cue covers the read half | HALO AI AMA bot has `/generateRecap` (Found, vendor page) | **Killed by me.** The voice write-back is new, but the base idea was cut twice and novelty lands at about 6. Fails filter 7. |
| Ticker whisper (hear a coin, see the price) | 8+ tickers; none triggered by speech | No match found on any glasses platform | **Not standalone.** It has no write. It survives as the read half of Receipts. |

Everything above serves the speaker. I found nothing for the evaluator in the store: grep for score, rubric, grade, judge, evaluate, candidate, recruit returns only sports scoreboards and exam practice.

## 2. Idea 1: Verdict

**Pitch.** You are judging a live pitch or interviewing a candidate. The rubric sits in your lens, you score each criterion with a tap without looking down, and the mic attaches the exact words that earned the score. The Notion scorecard is complete before the speaker sits down.

**Why only glasses.** Looking down to type a score means missing the demo and tells the speaker when you judged them. A phone or laptop is visible to the person next to you. A watch cannot show five criteria. This is eyes-up, silent, private, and the mic hears the other side.

**User and frequency.**
- Lead persona: anyone who evaluates live. VC associates and partners (several pitches a week), hackathon and demo-day judges, hiring managers (2 to 6 interviews a week when hiring), teachers grading oral presentations.
- The five jurors of this hackathon are this user on Dec 3. That is the opening line of the video: "You are scoring this on a laptop right now."
- Not a perp trader, not a moderator.

**The moment.** A 3 to 10 minute pitch, or a 30 to 45 minute interview. The session has a clear start and end, and the user acts every minute or two, so the app stays in the foreground naturally.

**Screen (576×288).**

```
VERDICT  7/12  Mod Duty        02:14 left
Telegram scam shield, review queue
> Usefulness on G2    25%   4
  Read & write        20%   3
  Technical           20%   -
  UX display/voice    15%   -
  Business & safety   20%   -
ev: "ban lands after a 5 second undo"
ASK: who pays, the mod or the project?
```

- Swipe moves the row. Tap cycles the score (first tap 3, then 4, 5, 1, 2). Voice works too: "technical three".
- `ev:` is the evidence quote attached to the last score. `ASK:` appears only in the last two minutes.
- Submit is a row below the criteria: tap, then a 5-second undo (the shared delayed-commit core). No hold-only action. Double-tap on root exits.

**Read → write loop.**
1. **Read:** rubric (criteria, weights, "what good looks like") and the queue (teams or candidates, one-liner, slot) from two Notion databases.
2. **Tap a score.** The tap is timestamped. The backend takes the previous 45 seconds of transcript and Claude picks one verbatim quote of at most 120 characters. Claude never proposes a score.
3. **Coverage nudge.** With two minutes left, unscored criteria brighten and Claude drafts one question aimed at what has not been said. This is the "AI drafts" item in the rubric, and it drafts a question, not a judgment.
4. **Write:** on submit, one Notion page in the Evaluations database: a number property per criterion, weighted total, evidence quotes and questions asked as child blocks. No full transcript is stored.
5. **Second write (Track 1, optional):** a Telegram bot edits one pinned leaderboard message in the event group (`editMessageText`). Scores stay hidden until every judge has submitted, which prevents anchoring.

**Apps and APIs.**
- **Notion** (Track 4). Verified on the live reference page (Found): `POST /v1/pages` with `parent.data_source_id`, header `Notion-Version: 2026-03-11`, up to 100 child blocks in the same call, needs the Insert Content capability. An internal integration token on the backend is enough; no Google-style OAuth in the WebView.
- **Claude** (Track 4) for quote selection and the one question. Use a small model and pin the ID from the live docs on day 1.
- **Telegram Bot API** (Track 1), bot-only. `editMessageText` and pinning are Memory, long-standing methods. Current version is Bot API 10.4, Nov 9 2026 (Found).
- STT: PCM to backend to Deepgram or Whisper, as in the other two specs.
- `speakerRole`: on hardware, use `other` to prefer the speaker's words for evidence. Not load-bearing; with `unknown` the whole window is used.

**Novelty: 7.5/10.**
- Closest prior art: a 2014 Oracle Apps Lab concept demo walked an interviewer through Taleo evaluation questions on Google Glass and submitted from a phone (Found). No audio, no evidence, never shipped.
- Metaview, Greenhouse Notetaker, Rippling and Granola map AI notes to scorecards (Found). They join video calls; none works in a room, and the human still scores later from memory.
- Meetly is an iPad scorecard app (Found). Visible to the candidate.
- No match found for judge or interviewer scoring on Even, Mentra, or Meta Ray-Ban Display. Meta opened to developers in May 2026 with no third-party apps at launch (Found). Not found is not proof of absence.
- What is new: the tap is the judgment and the mic supplies the evidence for it; blind reveal across judges; it is the first evaluator-side app on the platform.

**Biggest risk.** It reads as a tally counter on glasses, in the most crowded track, with two jurors (TVM, Daos Hub) who marked Slack and Google ideas at about 67.
- Prevention: lead with the pitch-judge persona, which is those two jurors' own job. Show the evidence quote and the Telegram leaderboard in the first 40 seconds.
- Second risk, consent: the mic records a candidate or founder. Show a spoken and written disclosure line at session start, keep quotes only, delete audio. For hiring, "the human scores, the AI only quotes" is the safety argument.
- Third risk: a 45-minute interview hits the same Android suspend problem the jury raised for Between. All state is server-side under the pairing code, so a cold start resumes. The pitch persona (under 10 minutes) avoids it.

**Filter check.** 1 pass. 2 pass. 3 pass (bot only, no restricted services). 4 pass (Notion page, Telegram edit). 5 pass: play a pitch video into the mic, tap and swipe in the simulator. 6 pass: smallest build of any idea so far. 7 pass at 7.5.

**Build (5.5 days).** D1 Notion read/write spike, pairing, STT pipe. D2 lens scoring UI. D3 evidence quotes, coverage question. D4 submit, undo, Telegram leaderboard, blind reveal. D5 lock-screen test, README. D5.5 video.

**Self-score.**

| Usefulness /25 | Read & write /20 | Technical /20 | UX /15 | Business & safety /20 | Total |
|---|---|---|---|---|---|
| 20 | 17 | 15 | 13 | 14 | **79** |

Expect 74 to 77 from the R4 jury after the Track 4 discount.

## 3. Idea 2: Receipts

**Pitch.** Someone at a dinner tells you SOL is going to 300. One tap files a $100 paper buy at the live price with their name on it. Next time they pitch you, their record is in your lens: "Arjun: 5 calls, 1 green, −9%".

**Why only glasses.** Pulling out a phone to check a price while someone is pitching you is rude. Pulling up their track record in front of them is impossible. This is the silent private display in a face-to-face conversation.

**User and frequency.** Crypto-native people who hear tips but are not active traders: conference and meetup regulars, community members, angels, journalists. Weekly, with spikes at events. Spot paper only, so not the perp trader.

**The moment.** A side event, a dinner, a panel, a podcast playing on a speaker.

**Screen (576×288).**

```
HEARD 21:14  "SOL runs to 300 by Jan"
SOL/USDT    187.42     24h +3.1%
Caller: ARJUN          swipe = change
Arjun so far: 4 calls  1 green  -9.2%
> TAP    paper buy $100, tag Arjun
  SWIPE  skip
Bybit demo. Not advice. Nothing real.
```

**Read → write loop.**
1. **Trigger, primary:** tap and say "Arjun, long SOL". About two seconds, and it does not need the app listening for an hour.
2. **Trigger, passive mode:** the mic transcript is matched against the top 200 symbols and names; a small Claude call confirms it was a call and not a mention. The card fades after 8 seconds if ignored.
3. **Read:** live price and 24h change from the exchange's public ticker; the caller's record from the ledger.
4. **Write:** tap places a real market order on the Bybit demo account, tagged with the caller in `orderLinkId`, after a 5-second undo.
5. **Record card:** say "with Arjun" at any time to see his calls against simply holding BTC.
6. **Optional:** a Telegram bot sends you the receipt and a weekly digest.

**Apps and APIs.**
- **Bybit demo trading** (Track 3). Verified on the official page (Found): domain `api-demo.bybit.com`, `/v5/order/create`, `/v5/order/history`, `/v5/account/wallet-balance`, `POST /v5/account/demo-apply-money`; public data matches mainnet. **Two gaps:** the page does not confirm spot orders or `orderLinkId` in demo (both Memory for mainnet v5), and demo orders are kept only 7 days, so the app needs its own ledger. Spike on D1.
- Fallbacks: OKX demo (`x-simulated-trading: 1`) or Binance spot testnet. Both third-party-sourced in R1, unchecked here.

**Novelty: 8/10.**
- KOL call trackers are crowded (Kaizen, MadeOnSol, Bitget KOL Signals, TraderRanker; Found). All work from X or Telegram posts or wallets. None tracks what people say to you in person.
- No glasses app found that detects a ticker in speech. Fidelity's 2013 Glass prototype needed a voice command or a logo photo (Found).
- Store: 8+ tickers and BTC Market Simulator (toy paper trading, not a real account).

**Biggest risk.** The write is paper. R2 users said twice "a paper position is not a write I care about", and the record needs weeks to mean anything. In a 3-minute video the track record can be at most 5 days old.
- Second risk: STT on short tickers ("sol", "eth", "hype") in a noisy room. The tap-and-say path avoids it.
- Third risk: a scoreboard of named private people. Keep it local to the user and never publish it.
- Fourth: with Guard it puts two trading ideas in a three-slot portfolio.

**Filter check.** 1 pass, narrowly. 2 pass. 3 pass. 4 pass, but weak. 5 pass. 6 pass if D1 spike passes. 7 pass.

**Self-score.**

| Usefulness /25 | Read & write /20 | Technical /20 | UX /15 | Business & safety /20 | Total |
|---|---|---|---|---|---|
| 17 | 16 | 16 | 12 | 13 | **74** |

## 4. Which one

**Verdict.**

| Factor | Verdict | Receipts |
|---|---|---|
| Self-score | 79 | 74 |
| Novelty | 7.5 | 8 |
| Session | Active, 3–10 min for pitches | Bursts inside a long evening |
| Write | Notion page plus Telegram edit, both real | Demo-account order |
| Unverified dependency | None load-bearing | Spot and `orderLinkId` on Bybit demo |
| Demo | Deterministic: play a pitch video, score it | Needs 5 days of history filed during build week |
| Portfolio fit | Fills Track 4, different user | Fills Track 3, but a second trading idea |
| Juror fit | All five are the user on Dec 3; still "not our thesis" for TVM | Crypto-native; paper write was marked down before |

It is the smallest build of the three slots, so it works as the backup it is meant to be. If the kickoff briefing shows the jury wants crypto in every entry, switch to Receipts after the D1 Bybit spike.

## Sources

- Notion create page: https://developers.notion.com/reference/post-page
- Bybit demo trading: https://bybit-exchange.github.io/docs/v5/demo
- Telegram Bot API: https://core.telegram.org/bots/api
- Sli.do on Google Glass: https://www.bizbash.com/production-strategy/audiovisual/media-gallery/13480327/5-google-glass-apps-for-meetings-and-events
- Taleo interview evaluations on Glass (2014): https://theappslab.com/2014/07/02/taleo-interview-evaluations-part-1
- Greenhouse Notetaker: https://www.greenhouse.com/ai-note-taker
- Meetly HR Interview Scorecards: https://apps.apple.com/us/app/id6756289984
- HALO AI AMA bot: https://halo-ai.gitbook.io/halo-ai-docs/halo-ai-ama-bot
- Even Conversate: https://www.evenrealities.com/conversate
- Fidelity Glass prototype: https://www.eweek.com/mobile/fidelity-experimenting-with-google-glassware-app-for-investors/
- KOL trackers: https://kaizen-labs.gitbook.io/kaizen-labs-docs/platform-overview/kol-intelligence , https://madeonsol.com/blog/what-is-a-kol-in-crypto
- Meta Ray-Ban Display third-party apps: https://9to5google.com/2026/05/15/meta-ray-ban-display-glasses-third-party-apps/
