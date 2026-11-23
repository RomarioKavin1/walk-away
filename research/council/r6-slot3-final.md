# R6: slot 3 final adjudication

Written 2026-11-22 by the final adjudicator. Inputs: `HACKATHON.md`, `r4-jury.md`, `r4-innovation-premortem.md`, `r3-slot3-tiebreak.md`, the three `r5-inventor-*` files, `catalogue.txt` and `evenhub-docs.md` (grep), 4 web searches and 4 official doc pages read.

Labels: **Read** = I read the vendor's own doc page this session (not tested). **Search** = seen in a search summary only. **Memory** = not checked. All scores are role-played judgment with about ±4 points of noise, the same as R4.

## Verdict

- **Winner: Verdict, in a changed form ("Verdict v2").** Pitch judging only, no interviews; the team being judged gets the quotes and feedback back; the irreversible step is one hold that files the scorecard and updates a blind leaderboard in Telegram.
- **Jury-calibrated score 77, novelty 7.5.** Against Between (72.6, novelty 4.5) that is +4.4 jury points and +3 novelty.
- **It clears the bar on the novelty clause, not the 5-point clause.** 4.4 is under 5, and inside the noise. The novelty gain of 3 with no jury loss is what decides it.
- **Runner-up: Landed (76.8, novelty 7).** It is a near tie on score and is the better fit for the TVM and Daos Hub jurors. It loses on three things: a thin write, a track-eligibility question that rests on an unverified Trust Wallet tool, and the same tracks and jurors that slots 1 and 2 already cover.
- **Not picked:** As Said (70.6) and Receipts (68.4). Neither beats Between by the required margin on jury points; As Said passes only narrowly on novelty.
- **One caveat the brief's numbers hide.** R4 said Between with its three cuts would reach about 76, and the premortem's twist takes its novelty to 6.5. Against that improved Between, Verdict v2 is ahead by about 1 point on each. I still replace it, for reasons in section 5, but the honest size of the gain is "better hedge and better juror fit", not "much higher score".

## 1. Scores

Averages of the same five role-played jurors R4 used. The self-score column is each author's own.

| Contender | Usefulness /25 | Read & write /20 | Technical /20 | UX /15 | Business & safety /20 | **Jury** | Self | Novelty (jury) | Novel part visible in 3 min? |
|---|---|---|---|---|---|---|---|---|---|
| **Verdict v2** (section 4) | 19.2 | 17.0 | 14.6 | 12.6 | 13.8 | **77.2** | n/a | 7.5 | Yes: quote appears under a tap |
| Landed | 19.2 | 13.6 | 15.4 | 12.8 | 15.8 | **76.8** | 79 | 7 | Yes: one `NOT USDT` frame |
| Verdict as written in R5 | 18.6 | 16.6 | 14.6 | 12.2 | 12.8 | **74.8** | 79 | 7 | Yes |
| Between (incumbent, R4) | 17.8 | 17.0 | 13.6 | 12.4 | 11.8 | **72.6** | 81 | 4.5 | One shot only |
| As Said | 16.6 | 16.0 | 14.0 | 12.0 | 12.0 | **70.6** | 75 | 6.5 | Only if the video opens on the review card |
| Receipts | 15.6 | 14.4 | 14.6 | 11.6 | 12.2 | **68.4** | 74 | 7 | No: the track record needs weeks |

Per-juror totals:

| Juror | Verdict v2 | Landed | Verdict (R5) | As Said | Receipts |
|---|---|---|---|---|---|
| Even platform lead | 80 | 74 | 78 | 74 | 68 |
| Even designer | 78 | 74 | 76 | 76 | 69 |
| TVM partner | 73 | 82 | 69 | 66 | 66 |
| VC associate | 79 | 73 | 77 | 70 | 68 |
| Daos Hub community lead | 76 | 81 | 74 | 67 | 71 |

The pattern matters more than the averages. Verdict v2 has no juror below 73. Landed splits 82 and 81 against 73 and 74. Between had two jurors at 66 and 67.

## 2. Red team

### Verdict (R5 version)

**Fatal-flaw check: none, but two problems that needed design changes.**

1. **It transcribes the other person.** This is true and it is the whole evidence feature. G2 has no recording light, and the R5 voice inventor found press about Even saving conversations. For interviews this is worse than a privacy question: hiring evaluation with AI in the loop draws legal attention in several places (Memory), and a candidate cannot freely refuse. **Change: drop the interview persona.** A pitch is a prepared public performance, usually already filmed, and the founder wants the judge to hear every word.
2. **Consent in a pitch is still not automatic.** A disclosure line that only the judge sees is not consent. **Change:** the team's queue row carries a `Mic OK` checkbox that the server enforces, and the team receives the quotes afterwards. Section 4 has the full story.
3. **"Judges already use a laptop."** R3 raised this against the interview scorecard and it is fair. A laptop is socially accepted on a judging table. The answer is narrower than R5 claimed: the laptop costs the judge the demo (they look down during the live part) and produces scores with no evidence. The video must show a missed moment, not claim a taboo.
4. **Tap cycles 3, 4, 5, 1, 2.** Reaching a 2 takes five taps. The designer juror would mark this down. Changed in section 4.
5. **Voice scoring ("technical three") during someone's pitch is rude.** Cut.
6. **The `ASK:` line is Conversate's ground.** Even's first-party Conversate with Prep Notes shows AI cues during a meeting. The R5 voice inventor failed their own idea (Gaps) for this. Keep `ASK:` as the first thing to cut, and do not lead with it.

**Catalogue overlap.** Nothing for the evaluator. `grep -i` for score, judge, rubric, grade, eval, verdict, vote, poll, rating returns only sports scoreboards, golf, a drone exam and a game. Neighbours, all on the speaker's side or read-only:

- Interview Trainer ("Practice interviews with eye contact"), Audience QA Cue, Presentation Notes, Powerslides, SpeechSlide AI.
- Sayvi ("Listens to conversation, suggests what to say"), Logic Lens ("Structure live conversations"), Meeting Map, AI Second Brain, Thought Partner, G2 Fact Check.
- Notion ("Browse your Notion databases"), Notion Talk, Notion Vision, Ultimate Brain. None writes a structured row from a gesture.
- Conversate is first-party and not in `catalogue.txt`. `Genesis Legal Assist` ("Legal Conversate notes") shows third parties already build on its idea.

**Novelty 7.** The 2014 Oracle Glass concept and Metaview/BrightHire-style scorecards are real prior art. The new part is that the tap is the judgment and the mic supplies the sentence that earned it, in a room, on glasses. It reads clearly on video: tap, and a quote appears.

### Landed

**Fatal-flaw check: one conditional flaw.**

1. **Track eligibility.** The rules say only the listed apps count. Track 2 lists Gram Wallet, Polymarket, Hyperliquid and Trust Wallet. Landed's core read is the TON chain through toncenter, which is not a listed app. Trust Wallet enters only through `twak risk`, and its own author could not confirm that `risk` covers TON jettons, or its flags, limits or price. Gram Wallet has no developer surface. If `twak risk` does not cover TON, Trust Wallet is decoration and the Track 2 claim is weak; the entry falls back to Track 1, where the Telegram part is a message pipe and it competes with Mod Duty.
2. **The write is thin, as its author said.** The voice request creates a deal and posts a link; the tap posts a receipt. Both are Telegram messages. `RELEASE LEG` through WalletConnect is a real write but needs approval on the phone, which breaks the eyes-up story, and it is a stretch. Read & write is 20% of the rubric and is the criterion the hackathon is named for.
3. **"My wallet already tells me."** A wallet push says something arrived, and TON wallets flag unverified jettons (Memory). The remaining gain is the comparison with what was agreed, without looking down. That is real but smaller than the pitch suggests. Most reported fake-USDT cases are on Tron and BSC, not TON, so the first chain is chosen for the judges, not for the problem.
4. **No privacy or consent problem.** It watches the user's own public address and records nobody. This is its best property, and for the TVM juror it is worth points.
5. **Rules.** A mainnet read is allowed ("read-only"). The fake jetton must be minted on testnet only, as the author says.

**Catalogue overlap.** Low. `Fone Protocol` (wallet balance tracker), `G2 Fact Check`, eight-plus tickers, `2Factor`. Nothing on payment receipt or verification.

**Novelty 7.** Reads very well on video: one frame with the counterfeit contract next to the real one.

### As Said

**Fatal-flaw check: none.** It records only the wearer, touches one Notion page, and has full undo. It is the cleanest of the four on safety.

- **Catalogue.** The most crowded shelf after tickers: Cue Prompter, QMe Teleprompter ("follow your voice"), Create Teleprompt, Telepages, Presentation Notes, Powerslides, SpeechSlide AI, Arabic, Hebrew and Tamil teleprompters, plus Even's own Teleprompt with pace detection. The write-back is new; the first impression is "the eleventh teleprompter".
- **Usefulness.** Bursts of use before a talk, then nothing for weeks. Rehearsal usually happens at home, where a laptop is in reach.
- **Technical risk.** Speech-to-script alignment noise shows as false change cards. The author's own kill test (under one false card per run) is a real chance of losing day 1.
- **Jurors.** TVM and Daos Hub have no reason to score it above the 66 to 67 they gave Between.
- **Novelty 6.5** after the teleprompter discount.

### Receipts

**Fatal-flaw check: no rule broken, three serious problems.**

1. **Can the write happen on Bybit demo spot? Not confirmed.** See section 3. `/v5/order/create` is on the demo list with no category limit stated, but the page never says spot and never mentions `orderLinkId`. Demo orders are kept 7 days, so the app needs its own ledger regardless.
2. **A scoreboard of named private people, built from what they said near you.** For a privacy-focused sponsor this is the worst consent story of the four: passive listening, a named ledger, and no benefit to the person recorded.
3. **The write is a paper order.** R2 users marked that down twice. With Walk-Away in slot 1 it also puts two trading ideas in a three-slot portfolio, which the slot-3 brief rules out in spirit.

- **Catalogue.** `BTC Market Simulator` ("Experience Bitcoin, risk-free"), Baykaldi Trading App, Edgeflare, and eight-plus tickers.
- **Novelty.** 7 on paper. In a 3-minute video the track record is at most five days old and partly staged, so the novel part does not read.

## 3. API facts checked

| Contender | Fact it depends on | Result | Status |
|---|---|---|---|
| Verdict | Create a page in a Notion database | `POST /v1/pages`. Parent may be `data_source_id` (also `page_id`, `database_id`). `children` allowed, up to 100 blocks, not allowed with a template. Number, select and rich-text properties are in the create schema. Needs the Insert Content capability or it returns 403. Latest `Notion-Version` on the page: `2026-03-11`. | **Read** (official reference). Per-tap `PATCH /v1/pages/{id}` exists in the reference index; body not read. Spike both in hour 1. |
| As Said | Update a paragraph block | `PATCH /v1/blocks/{block_id}` with `{"paragraph":{"rich_text":[{"text":{"content":"…"}}]}}`. Each field sent replaces the old value. Removal is `in_trash: true`; the page read does not show `archived`, which the R5 file had from memory. Needs Update Content capability. | **Read** (official reference). |
| Landed | Look up an incoming jetton transfer | toncenter v3 `GET /api/v3/jetton/transfers` with `owner_address`, `jetton_master`, `direction` (`in`/`out`), `start_utime`, `sort`, `limit` (default 10, max 1000). Each item has `source`, `destination`, `amount`, `jetton_master`, `transaction_hash`, `transaction_aborted`, `transaction_now`, `decoded_forward_payload` (where a memo would be). 1 request per second without a key. | **Read** (TON docs). Testnet base `https://testnet.toncenter.com/api/v3` is **Search** only. Indexing delay not tested. `twak risk` on TON still unverified. |
| Receipts | Spot order with `orderLinkId` on Bybit demo | Demo domain `api-demo.bybit.com`. The available list includes `/v5/order/create`, `/v5/order/history`, `/v5/execution/list`, wallet balance and `demo-apply-money`. Batch endpoints are marked "(linear, option)"; single create has no such mark, which suggests spot is allowed but does not state it. `orderLinkId` is not mentioned. "Not every API is available." Orders kept 7 days. WebSocket trade not supported. | **Read** (official demo page). **Open:** spot and `orderLinkId`. Needs a live call. |

## 4. Merge and mutation

### "Verdict for this hackathon's Demo Day": half smart, half gimmick

- **Gimmick as the frame.** Judging runs Nov 30 to Dec 1 from videos, at desks. The jurors are not in a room with a founder when they score this entry, so "you are scoring this on a laptop right now" describes a moment where glasses add nothing. It also reads as flattery, and scoring rival teams on camera is awkward.
- **Smart as the default data.** Ship this hackathon's five criteria and weights as the template rubric, so a juror who installs the `.ehpk` sees their own rubric with no setup. Close the video with one line about Dec 3. That costs nothing and gives the Even jurors, who own G2s, a reason to try it on Demo Day.
- **Decision:** template and closing line, yes. Opening line and product framing, no.

### Other merges considered

| Mutation | Result |
|---|---|
| Landed + a Notion or Sheets ledger row to thicken the write | Adds a listed app but not a better action. The write is still a record of something the chain did. Raises Landed to about 78 only if `RELEASE LEG` also ships. Kept as the runner-up's upgrade path. |
| Verdict + Pitch Check (lens checks a founder's token claims against the chain while you score) | Two half-apps and two unverified tools. Speech recognition on invented token names was Pitch Check's own top risk. Rejected. |
| Verdict + As Said (rehearse your pitch, then get scored) | Different users at different times. Rejected. |
| **Verdict + give-back** (chosen) | The transcript stops being something taken from the founder and becomes something returned: every score arrives with the sentence that earned it. This fixes the consent problem with a product feature, gives the hold gesture a real job (file and publish), and makes Telegram a second real write. |

### What Verdict v2 changes from the R5 version

1. Pitches only. No interviews, no hiring.
2. One criterion per screen. Swipe changes the value, tap sets it. No five-tap cycle, no voice scoring.
3. `Mic OK` per team, enforced on the server. Off means scores only.
4. Quotes go back to the team with the result.
5. One hold (or a tap-only confirm path) files the scorecard and updates a blind leaderboard in Telegram.
6. Every quote is checked by the server as an exact substring of the transcript before it is shown or stored.
7. `ASK:` is a stretch, cut first.

## 5. Decision

**Verdict v2 replaces Between in slot 3.**

- **Rule test.** +4.4 jury points (fails the ≥5 test by 0.6, inside the noise). +3 novelty with a jury gain, which passes the second test clearly.
- **Why not Landed, at 0.4 points behind:**
  - The rubric's named criterion is read & write, and Landed scores 13.6 there against 17.0.
  - Its track claim depends on `twak risk` covering TON. Nobody has seen that.
  - Slots 1 and 2 already court the TVM and Daos Hub jurors in Tracks 2 and 1. Landed would enter the same two tracks. Verdict enters Track 4, with Telegram as a connected second flow.
  - Slot 3 is the hedge. Walk-Away fails on a testnet; Mod Duty fails on a community. Landed adds a second testnet and an unverified kit. Verdict needs a Notion workspace, a speech-to-text key and a recorded pitch.
- **Why not keep Between.** Even the trimmed Between (about 76, novelty 6.5 with its twist) needs two OAuth flows, a second person, and a 30 to 60 minute passive session that Android may suspend. Verdict sessions are 3 to 10 minutes with a gesture every minute, the demo needs nobody else, and no juror is structurally capped: the TVM and VC jurors hear pitches for a living and the Daos Hub juror runs demo days.
- **Switch to Landed if** the kickoff briefing says every entry should touch crypto, or shows a Gram Wallet developer surface, **and** a day-1 `twak risk` call returns useful fields for a TON jetton.

## 6. Build spec: Verdict

### 6.1 Pitch

**Verdict lets a judge score a live pitch without looking away from it, and every score carries the sentence that earned it.** The rubric sits in the lens. Swipe and tap set a score; the mic attaches the founder's own words. One hold files the scorecard to Notion and updates a blind leaderboard in the event's Telegram group. The team gets the quotes back.

App name: `Verdict` (7 characters, no "Even"). Tracks: 4 (Notion, Claude) with 1 (Telegram) as the connected flow.

### 6.2 User and frequency

- **User:** people who judge pitches in a room. Hackathon and demo-day judges, accelerator panels, VC associates at pitch events, grant committees.
- **Frequency:** an active investor or programme lead hears several pitches a week and 10 to 30 in one sitting at an event. A demo day is 2 to 4 hours of back-to-back 3 to 10 minute sessions.
- **Buyer:** the event organiser (one rubric, many judges, one leaderboard), not the individual judge.
- **Not:** interviewers, teachers grading students, or anyone evaluating a person who cannot say no.

### 6.3 The moment

Minute two of a five-minute pitch. The founder switches from slides to a live demo. The judge is looking down, typing "UX 3?" into a spreadsheet, and misses the one thing that worked. Twenty pitches later the scores are numbers with no memory behind them, and the team that asks "why a 3?" gets no answer.

Why glasses: the score is set where the eyes already are, and the mic is the only sensor that can attach evidence without the judge writing it.

### 6.4 Screens (576×288, at most 9 lines of 42 characters)

**Screen 1: QUEUE (root page)**

```
VERDICT · Heads Up Demo Day      14:02:11
Rubric: 5 criteria    Judge: you (2 of 3)
------------------------------------------
  Walk-Away          filed 14:01   81
> Mod Duty           next · 5 min
  Landed             mic off
  As Said
------------------------------------------
swipe = move   tap = start   2xtap = exit
```

**Screen 2: SCORE (one criterion at a time)**

```
MOD DUTY  2 of 5          03:12 left  mic*
READ & WRITE                          20%
act in seconds: tap, phrase, ring, AI
------------------------------------------
        1    2    3   [4]   5
ev "ban lands after a five second undo"
------------------------------------------
U 4  R 4  T -  X -  B -      total  --
swipe = score   tap = set and next
```

- `mic*` means quotes only and audio not stored. `mic off` means the team did not agree; the `ev` line then reads `no evidence (mic off)`.
- The `ev` line fills within about 3 seconds of the tap. It is always the founder's exact words.

**Screen 3: REVIEW**

```
MOD DUTY · review              00:20 left
> Usefulness on G2     25%   4  ev
  Read & write         20%   4  ev
  Technical            20%   3  ev
  UX display/voice     15%   4  --
  Business & safety    20%   3  ev
TOTAL 72 / 100         draft saved 14:07
------------------------------------------
tap = edit row        HOLD = FILE + POST
```

While holding: line 9 becomes `HOLD ━━━━━━━━━───── release = cancel`. The tap-only path is the menu item `File…`, which opens a confirm card with the cursor on `BACK`; swipe to `CONFIRM`, then tap.

**Screen 4: FILED**

```
FILED · Mod Duty   72        at 14:07:32
Notion: row saved, 4 quotes
Telegram: 2 of 3 judges in, scores hidden
------------------------------------------
FEEDBACK DRAFT (to team, on reveal)
"Clear on the undo. Not shown: who pays."
> QUEUE FEEDBACK     edit later    skip
------------------------------------------
tap = choose          next: Landed 14:10
```

Wall-clock times are printed on every screen, so a frozen frame is visibly old (R4's rule).

### 6.5 Gesture grammar (shared with Walk-Away and Mod Duty)

| Gesture | Meaning in Verdict | Reversible? |
|---|---|---|
| Swipe up / down | Move the cursor in a list; on SCORE, raise or lower the value | n/a |
| Tap | Start a session; set a score and go to the next criterion; reopen a row; queue or skip feedback | Yes. Scores can be changed until filing. Queued feedback can be removed until reveal. |
| Hold 1.5 s on REVIEW | `FILE + POST`: lock the Notion row and update the Telegram tally | No. This is the only irreversible, bulk action. |
| Tap-only alternative to the hold | Contextual menu → `File…` → confirm card, cursor on `BACK` → swipe to `CONFIRM` → tap | Same action, no hold needed |
| Double-tap | Exit. On the root page it calls `shutDownPageContainer(1)` | n/a |

Rules:

- **A tap never arms a hold.** The OS owns tap-then-long-press for its menu. No screen is reached by a tap with the cursor already on a hold action; REVIEW opens with the cursor on row 1.
- **The hold is never the only path.** The docs say to treat long press as an enhancement; the menu path covers hardware or firmware where the hold is claimed.
- **No voice input from the judge during a pitch.** The mic listens to the room for quotes only.
- A tap on an unscored criterion with no swipe is "skip", and writes nothing.

### 6.6 Architecture and APIs

```
G2  <-BLE->  WebView (Vite + TS, even_hub_sdk 0.0.16)
              renders a view model; sends gestures and PCM;
              holds no tokens
                   | https + wss (own origin, in app.json)
              Backend (Node, one small VM, SQLite)
               - pairing code -> session
               - PCM -> streaming STT -> 90 s rolling text
               - quote picker (Claude, small model)
               - Notion adapter, Telegram bot adapter
               - state machine: QUEUE/SCORE/REVIEW/FILED
```

| Piece | Call | Status |
|---|---|---|
| Rubric and queue (read) | Notion: query two data sources (Rubric, Teams). Internal integration token on the backend. | Query endpoint is Memory; create is Read. Spike hour 1. |
| Draft row at session start | `POST /v1/pages`, parent `data_source_id`, `Status = Draft` | **Read** |
| Score per tap | `PATCH /v1/pages/{id}` with one number property | Listed in the reference; body not read. Spike hour 1. |
| Evidence quote | Append one quote block to the row (`PATCH /v1/blocks/{page_id}/children`) | Search |
| File | `PATCH /v1/pages/{id}`: `Status = Filed`, weighted total, timestamp | as above |
| Speech to text | Glasses PCM (16 kHz s16le, 100 ms frames) → backend → Deepgram or Whisper streaming | Memory. The `asr` template already delivers frames. |
| Quote picker | Claude, small model, structured output: one verbatim span of at most 120 characters from the 45 seconds before the tap, or `none`. Pin the model ID from the live docs on day 1. | Memory |
| Blind leaderboard | Telegram Bot API: one pinned message in the event group, `editMessageText` on each filing. Shows `n of m judges in` until all have filed, then the ranking. | Memory, long-standing methods |
| Feedback to the team | Bot DM to a team member who opened `t.me/<bot>?start=team_<id>`. A bot cannot message a stranger first, so teams that never opened the link get a Notion page link in the group instead. | Memory |

Server-side guarantees, each with a test:

1. **Quote = substring.** A quote is stored or shown only if it is an exact substring of the transcript window. Otherwise the line is `no quote found`.
2. **The model never sees or sets a score.** The quote call gets the criterion name and the transcript, nothing else.
3. **`Mic OK` off → no audio leaves the phone.** The server tells the client not to call `audioControl(true)` for that session and rejects PCM frames for it.
4. **No transcript at rest.** The rolling window lives in memory for 90 seconds. Only chosen quotes are written.
5. **Filing is idempotent.** A repeated hold or a reconnect cannot file twice.
6. **Cold start resumes.** All state is on the server under the pairing code, so an Android WebView suspend costs one reconnect.

### 6.7 Safety and consent

| Concern | Answer |
|---|---|
| The mic records the person pitching | Pitches only: a prepared, public performance. The team's row has a `Mic OK` checkbox, set by the organiser from the sign-up form or by the team through the bot. Off means scores only, enforced on the server. |
| G2 has no recording light | The bot posts a notice in the event group before the session starts ("Judges are using Verdict. Pitches are transcribed live to attach quotes to scores. No audio is stored. Opt out here."). The phone page shows a large `LISTENING: quotes only` banner the judge can turn toward the room. |
| What is kept | At most five quotes of 120 characters per pitch, plus numbers. No audio, no transcript. |
| Who benefits | The team gets every quote and the feedback note. This is the reason a founder would say yes. |
| AI judging people | The human sets every number. The model only finds a sentence and drafts a note the judge can edit or skip. It is never asked who should win. |
| Anchoring and leaks | Scores stay hidden in Telegram until every judge has filed. Feedback is sent only on reveal. |
| Hackathon rules | No funds, no custody, no keys in the client. Notion token, STT key and bot token live on the backend. Only the wearer's own Notion workspace is written. |
| Out of scope, stated in the README | Interviews, exams, performance reviews, or any covert use. |

### 6.8 Plan (5.5 build days, Sunday held for submission)

| Day | Work | Done when |
|---|---|---|
| **D1 Mon** (from 13:30, half day) | Kickoff questions: is pre-kickoff research fine if listed; does a `wss://` origin need its own whitelist entry. Then the **kill/go spike**, three parts: (a) Notion: create a row with `data_source_id`, patch one number, append one quote block, all from the backend; (b) play a recorded 3-minute pitch from a laptop speaker into the simulator mic, stream to STT, and for five tap timestamps get a verbatim quote back in under 4 seconds; (c) simulator 0.9.5: swipe, tap, `long_press` and `long_press_release` reach the app, and a contextual menu item fires. | **Go** if (a) passes and (b) gives a sensible, exact quote on at least 4 of 5 taps. **Kill** if speech-to-text of a second person through the mic is unusable at one metre; then fall back to trimmed Between or Landed per section 5. If only (c) fails, ship the tap-only filing path. Decision by Monday midnight. |
| **D2 Tue** | Pairing code, session state machine, QUEUE and SCORE screens, per-tap Notion write, `textContainerUpgrade` with 120 ms debounce. | A pitch can be scored end to end on five criteria with numbers in Notion |
| **D3 Wed** | Quote pipeline wired to the lens, substring check, `mic off` mode, REVIEW screen, hold to file with the bar, tap-only confirm path. | A filed row has quotes; a mic-off session sends no audio (test) |
| **D4 Thu** | Telegram bot: consent notice, pinned leaderboard, blind reveal with two judge sessions, feedback draft and delivery on reveal. FILED screen. | Two judges file; the group message flips from hidden to ranked |
| **D5 Fri** | Three real pitches from volunteers (other hackathon teams or friends, on a call or in person), with their consent, scored live. Fix what breaks. Cold-start resume test. Default rubric template. README with setup, the six tests, and what existed before Nov 23. | Three real teams have received quote-backed feedback |
| **D6 Sat** | Record the video in one sitting. `npm run pack`. Five API feature requests. | Video under 3:00, `.ehpk` builds clean |
| Sun | Buffer and submit by evening. | Submitted before 20:00 IST |

Cut order if behind: `ASK:` line (never start it), feedback DM (post a Notion link instead), second judge (leaderboard shows one judge), contextual-menu polish. Never cut: per-tap Notion write, quote under the tap, `mic off`, filing.

### 6.9 Video outline (3:00)

| Time | Shot |
|---|---|
| 0:00 | A judging table. A founder starts a live demo; the judge is looking down at a spreadsheet. Caption: "The judge just missed your demo." |
| 0:12 | Same pitch, judge looking up. Lens view beside the room view. One line: "Verdict: score a pitch without looking away, and keep the sentence that earned the score." |
| 0:25 | QUEUE. Tap to start. The rubric is this hackathon's five criteria. The Notion database is visible on a second screen, with a draft row appearing. |
| 0:40 | SCORE. Swipe to 4, tap. Three seconds later the `ev` line shows the founder's exact words. The Notion row updates. This is the money shot; hold on it. |
| 1:05 | Two more criteria at real speed, uncut, to show the pace: about 4 seconds each. |
| 1:25 | A team with `mic off`. The lens says `no evidence (mic off)`; the phone banner is gone. One sentence on consent. |
| 1:45 | REVIEW. Hold; the bar fills; FILED with a wall-clock time. Notion row shows `Filed`. |
| 2:00 | Telegram group: the pinned message reads `2 of 3 judges in, scores hidden`. The third judge files; the message flips to the ranking. |
| 2:20 | The team's phone: a bot message with their scores, four quotes and the feedback note. "The founder gets the evidence too." |
| 2:35 | Safety card, 10 seconds: human sets every number; quotes must match the transcript; no audio kept; pitches only. |
| 2:45 | "Three real teams were scored this week. On Dec 3 the rubric you are using is already loaded." Repo link, tracks, end. |

### 6.10 Top 3 risks

| # | Risk | Prevention |
|---|---|---|
| 1 | **It reads as a tally counter in the most crowded track.** A judge sees taps and numbers and thinks "a form on glasses". | The quote under the tap is on screen by 0:40 and the give-back by 2:20. Never show the board before the quote. Say "evidence", not "scoring app". |
| 2 | **Speech-to-text of a second person in a room is poor**, so quotes are wrong, late or missing on camera. The simulator uses a laptop mic, not the 4-mic array. | The D1 spike is exactly this test and is the kill/go. The substring check turns a bad transcript into `no quote found`, never a false quote. Scoring works with no quote at all. Record the video with a clean audio source and say so in the README. |
| 3 | **Consent is challenged by the privacy-focused jurors**, or the demo looks staged because the builder judges his own recordings. | `Mic OK` is enforced in code with a test, and it is shown in the video. Get three volunteer teams by Friday, with their agreement written into the README. If none, use the builder's own two pitches and label them. |

### 6.11 Final score

| Usefulness /25 | Read & write /20 | Technical /20 | UX /15 | Business & safety /20 | Total |
|---|---|---|---|---|---|
| 19 | 17 | 15 | 13 | 13 | **77** (range 73 to 80) |

- Novelty 7.5.
- About 79 if three outside teams are scored for real and the hold works on hardware. About 73 if speech-to-text is weak and the video shows quotes on only some taps.
- Prize bands, as judgment: Track 4 first 8 to 12%, Track 4 second 10 to 14%, any cash about 20 to 28%. That is above Between's 16 to 24% and below Walk-Away and Mod Duty, which is right for a hedge slot.

## Sources

- Notion, create a page: https://developers.notion.com/reference/post-page
- Notion, update a block: https://developers.notion.com/reference/update-a-block
- Notion upgrade guide 2025-09-03: https://developers.notion.com/docs/upgrade-guide-2025-09-03
- Bybit demo trading service: https://bybit-exchange.github.io/docs/v5/demo
- TON Center v3, jetton transfers: https://docs.ton.org/api/v3/jettons/get-jetton-transfers
- TON Center v3 overview: https://docs.ton.org/api/v3/overview
