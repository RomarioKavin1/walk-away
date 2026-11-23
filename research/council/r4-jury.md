# R4: independent jury

Written 2026-11-22 by a fresh jury that has not read the R1 or R2 files.

**Read:** `HACKATHON.md`, `r3-guard-spec.md`, `r3-modduty-spec.md`, `r3-slot3-tiebreak.md` (Between), `catalogue.txt`, `rankings.txt`, and `evenhub-docs.md` by grep.

**Not checked:** anything outside those files. Vendor claims about Hyperliquid, Telegram Bot API 10.x, Slack, Google and the Claude model IDs are taken from the specs and are marked below where a score depends on them.

**Scores are simulated opinion, not measurement.** The five jurors are role-plays; expect ±4 points of noise on every total.

## Summary

| Idea | Jury average | Self-score in spec | Fatal flaw | Verdict |
|---|---|---|---|---|
| **Guard** | **80.2** | 83 | None | **PASS**, with three changes |
| **Mod Duty** | **79.6** with a real community, about 75 without | 82 / 74 | None, but its hero feature rests on an API claim I could not check | **REVISE** |
| **Between** | **72.6** | 81 | None | **REPLACE** as a prize candidate; acceptable as a last-resort backup |

**Build Guard.** Mod Duty is the first backup. The reasoning is in the portfolio section.

---

## 1. Guard (Hyperliquid testnet, Track 2)

### Scores

| Juror | Usefulness /25 | Read & write /20 | Technical /20 | UX /15 | Business & safety /20 | Total |
|---|---|---|---|---|---|---|
| Even platform lead | 20 | 18 | 17 | 12 | 14 | 81 |
| Even designer | 19 | 17 | 16 | 10 | 14 | 76 |
| TVM partner | 21 | 18 | 17 | 12 | 16 | 84 |
| VC associate | 20 | 17 | 16 | 12 | 14 | 79 |
| Daos Hub community lead | 20 | 18 | 16 | 12 | 15 | 81 |
| **Average** | **20.0** | **17.6** | **16.4** | **11.6** | **14.6** | **80.2** |

- **Even platform lead:** "This is the only one of the three that accepts the app will be closed and designs for it. But the hero action is hold-only, and our docs say not to do that."
- **Even designer:** "Nine lines of ragged numbers and a five-item action row is a terminal, not a glance. The audit screen is the good one; show me only that."
- **TVM partner:** "'It can only ever sign less risk' is a sentence I can repeat. The market is a few thousand people, and they said so themselves."
- **VC associate:** "Structural safety, tiny overlap. I would back the Telegram bot before the glasses app."
- **Daos Hub community lead:** "Every trader in our chat has been liquidated at lunch. I get it in ten seconds."

### Fatal-flaw check

No disqualifier. Five issues a juror would raise, in order of cost:

1. **Hold is the only path to every money action, against the docs.** The Device APIs page says the OS claims tap then long press for its own menu and to "treat the pair as an enhancement, not the only path to a feature". `━PROTECT ALL` has no other path. The spec's S4 fallback is a lockout timer, which still leaves hold as the only path.
2. **`━PROTECT ALL` can increase risk.** It "cancels resting orders that are not reduce-only". A plain limit sell above mark on a long is a take-profit that the trader simply did not flag as reduce-only. Cancelling it removes protection and contradicts the one-sentence pitch. Safety rule 7(a) has the same hole.
3. **`live 1s` can lie.** The age counter runs in the client. If Android suspends the WebView, the counter stops with it, and the docs do not say the lens clears. A frozen frame would read `live 1s` indefinitely. This applies to all three specs.
4. **Rules, minor.**
   - The faucet needs a $5 mainnet deposit. That is account setup, not app behaviour, but the README must say so.
   - The server holds an agent key that can trade. It cannot withdraw, so "no custody" holds; say it in those words.
   - The research folder and `tools/smoke.sh` predate kickoff; the spec already lists them.
5. **The demo is overloaded.** Ten shots in three minutes cover audit, protect, undo, Telegram, While Away, voice, tripwire, stale, offline, flatten and tests. Shot 9 gives the whole safety story 22 seconds. Shot 5 is a separate take; the caption handles it honestly.

**Platform facts checked against `evenhub-docs.md`, all correct:**

- 8 non-image containers per page; one capture container.
- `textColor` runs 0 to 4 and level 0 may be invisible.
- `textContainerUpgrade` can change brightness.
- Long press arrives on `sysEvent` whichever container captures.
- The automation API has exactly seven actions.
- App names are at most 20 characters with no "Even"; "no financial advice" is a review rule.
- **One gap:** `━`, `─` and `█` are on the docs' reliable-glyph list. `░` is not. The spec already plans the ASCII fallback.

**Already exists?** No. The catalogue has about ten market apps: Baykaldi Trading App ("Live market HUD & AI copilot for day traders"), Edgeflare, Crypto HUD, Market Dashboard, Candles, My Markets and others. All are read-only tickers or signals by their descriptions. None names Hyperliquid, and none places an order. Guard's HUD screen does overlap them, which is a reason to keep it out of the video's first minute.

### Innovation test

- **Field estimate.** Of 311 registrants, expect roughly 45 to 70 submissions, 10 to 18 per track.
- **Similar entries.** Expect 4 to 8 Hyperliquid or exchange HUDs with voice or one-tap trading. Expect 0 to 2 that are built around exits only, and probably none with a server that refuses to open risk.
- **Visible in three minutes?** Yes, if the video shows two things: the stop orders appearing in the Hyperliquid UI beside the lens, and the `gate.ts` tests refusing an order that adds risk. The novelty is invisible if the video opens on the HUD.

### Prize bands

| Grand | Track 2 first | Track 2 second | Best Telegram | Any cash |
|---|---|---|---|---|
| 5–9% | 18–25% | 14–18% | 1–3% | about 40–50% |

### Three changes

1. **Add a tap-only path for every `━` action.** Tap on a `━` item changes the row to `ARMED · CONFIRM   CANCEL` with the cursor on `CANCEL`; swipe to `CONFIRM`, tap. The server's prepare-to-commit gap stays. Hold remains the fast path. About two hours, and it removes the one gesture that can sink the demo.
2. **Narrow the cancel rule.** Cancel only resting orders that would increase exposure: same side as the position, or on a coin with no position. Never cancel an opposite-side order. One predicate and one test in `gate.ts`; the hint line then reads `cancel 1 order that adds size`.
3. **Cut the video to one story and print wall-clock time.**
   - Five shots: audit, hold, real orders in the Hyperliquid UI, Telegram fill ping into While Away, gate tests.
   - Voice gets ten seconds. Tripwire, stale and offline stay in the build and the README, out of the video.
   - Show the venue's own time beside the age (`13:05:12 · live 1s`) so a frozen frame is visibly old.

---

## 2. Mod Duty (Telegram, Track 1 + Best Telegram)

### Scores (assuming one real group in shadow mode)

| Juror | Usefulness /25 | Read & write /20 | Technical /20 | UX /15 | Business & safety /20 | Total |
|---|---|---|---|---|---|---|
| Even platform lead | 17 | 18 | 16 | 13 | 14 | 78 |
| Even designer | 18 | 18 | 16 | 13 | 14 | 79 |
| TVM partner | 19 | 18 | 16 | 12 | 15 | 80 |
| VC associate | 17 | 17 | 15 | 12 | 13 | 74 |
| Daos Hub community lead | 22 | 19 | 17 | 13 | 16 | 87 |
| **Average** | **18.6** | **18.0** | **16.0** | **12.6** | **14.4** | **79.6** |

Without a real group, technical drops by about 4 and business by about 1: roughly **75**.

- **Even platform lead:** "Good thin client. But the admin on duty already has a phone in hand, and you built the phone version yourself in the mod log."
- **Even designer:** "One decision per screen, evidence instead of a percentage. This is the best screen design of the three."
- **TVM partner:** "Fake-admin DMs hit every project we fund. The whisper is clever, and it has nothing to do with glasses."
- **VC associate:** "Rose is free and Combot is $8. You are selling three features to groups that pay nothing today."
- **Daos Hub community lead:** "This is my week. Run it in our group and I will score it myself."

### Fatal-flaw check

No disqualifier. Issues:

1. **The hero feature rests on a claim I could not check.** Ephemeral bot messages ("Bot API 10.2, July 2026") are outside the files I was allowed to read, and I have no independent knowledge of them. The spec marks the claim Checked and gives it spike S2 with a fallback. If it fails, the spec's own "best new line" is gone and the pitch falls back to a public reply.
2. **"Why glasses?" is the question that makes a juror stop listening.** The whisper and the auto-removal happen with no lens. The mod log gives every admin the same queue with inline buttons on a phone. Usefulness on G2 is this idea's weakest axis and it carries 25%.
3. **Scope is the largest of the three.** Classifier, seven rule signals, lookalike matching, FAQ drafting, shield, raid clustering, chat lock, late undo with restore, multi-group merge, browser mirror, sandbox guest mode and drill mode, for one builder in 5.5 days. Day 6 is "hardening" for all of it.
4. **A gesture contradicts the spec's own grammar.** The grammar says swipe down "never changes anything in the group". In the undo state (3.3) swipe down means "commit now", which deletes and bans. A habitual skip-swipe would confirm a ban.
5. **Hold-only raid actions.** Same docs conflict as Guard. The spec's fallback (swipe to `ARM`, then hold) still ends in a hold.
6. **`FOREGROUND_ENTER_EVENT` is not only "the app came back".** The contextual-menu page says opening the OS menu also delivers it. Refetching the queue there is harmless, but nothing destructive should hang on it.
7. **A public sandbox with a live LLM and ban rights is an abuse and cost surface.** The guest limits help; add a per-user rate cap.
8. **Rules.** Telegram and Claude are both listed apps. The chat export labelled tonight is pre-kickoff data and must go in the "what existed before Nov 23" list. A wrong ban on camera is the demo risk; the spec's labelling rules cover staged clips.

**Already exists?** Not for Telegram. The catalogue has seven Telegram or all-in-one message readers (G2 Telegram Viewer, G2Telegram, Talks, TeleGlance, Messages, Glint, Chesly) and none moderates. One thing the spec does not mention: **Twitch Chat (`tv.jaku.twitchchat`) is listed as a "Twitch chat viewer and moderation app"**. Moderating from the lens is therefore not new to the store; moderating Telegram is. Do not say "first moderation app on G2".

### Innovation test

- **Similar entries.** Track 1 will be mostly Telegram read-and-reply with AI drafts; expect 10 to 15 of those. Expect 0 to 2 moderation entries.
- **Visible in three minutes?** Partly. The bait card and the lookalike card are clear on screen. The whisper is shown on a phone, so the most novel thing in the video is not on the glasses.

### Prize bands

| Grand | Track 1 first | Track 1 second | Best Telegram | Any cash |
|---|---|---|---|---|
| 3–6% | 10–15% | 10–15% | 18–25% | about 42–55% |

The bands assume the build finishes. The Best Telegram figure falls to roughly 10–15% with no real group.

### Exact revisions (REVISE)

1. **Cut to the scam shield.** Keep the bait card, the lookalike card, the FAQ card and the whisper. Cut raid mode, chat lock, late undo with restore, multi-group merge, join requests and reactions; raid handling is what Rose and Combot already do. This frees about 1.5 days and removes every hold from the build.
2. **Tie the session to an event and measure it.** Pitch "AMA duty" or "launch-day duty": the admin is hosting a voice chat or presenting, so the phone is not in hand. Put one measured number on screen: seconds from bait posted to scammer muted, lens against phone.
3. **Ask the organisers at kickoff to run the bot in shadow mode in the hackathon's own Telegram group.** Close the video with that group's numbers. This is the single largest score lever (about +4) and it costs one message.
4. **Fix the undo state.** Swipe down loads the next card and leaves the timer running; it does not commit early.

With revisions 1 to 4 and a working whisper, I would expect about 82.

---

## 3. Between (Calendar + Slack + Gmail + Claude, Tracks 4 + 1)

### Scores

| Juror | Usefulness /25 | Read & write /20 | Technical /20 | UX /15 | Business & safety /20 | Total |
|---|---|---|---|---|---|---|
| Even platform lead | 20 | 18 | 14 | 13 | 13 | 78 |
| Even designer | 20 | 18 | 14 | 13 | 13 | 78 |
| TVM partner | 16 | 16 | 13 | 12 | 10 | 67 |
| VC associate | 18 | 17 | 14 | 12 | 13 | 74 |
| Daos Hub community lead | 15 | 16 | 13 | 12 | 10 | 66 |
| **Average** | **17.8** | **17.0** | **13.6** | **12.4** | **11.8** | **72.6** |

- **Even platform lead:** "The calendar-as-session idea is right for the product. It also needs the app alive for an hour with the phone locked, which is our weakest guarantee on Android."
- **Even designer:** "'Dark unless someone is blocked' and 'no voice in a meeting' are real design decisions. The BLOCKED card still has four choices on nine lines."
- **TVM partner:** "Slack and Gmail. Not our thesis; next."
- **VC associate:** "Bigger market than the other two, and blocked by a restricted Google scope and Slack admin approval."
- **Daos Hub community lead:** "Our community lives in Telegram. I have no way to try this."

### Fatal-flaw check

No disqualifier. Issues:

1. **Two of five jurors have no reason to score it well.** The spec accepts this. With 40% of the jury capped near 67, the average cannot reach 80 through any cheap change.
2. **The core promise is a 30 to 60 minute passive watch.** The lifecycle page says Android may suspend the WebView and "typically" drops the socket on lock. The `STALE` header is drawn by the client, so a suspended client cannot draw it. The lens could show `NOTHING BLOCKED · checked 3s ago` for the whole meeting while people wait. Guard is the only one of the three that does not depend on staying open.
3. **"The calendar tells the user when to open the app" does not solve foreground-only.** The user must still open it before each meeting, several times a day, with no alert. The spec's own first API request admits this.
4. **The model line is unverifiable here.** The spec names `claude-opus-5-5` as the default for classifying every Slack message and quotes prices as Checked. I cannot confirm IDs or prices from the allowed files. Pin the ID from the live docs on day 1 as the Mod Duty spec does. A top-tier model on every incoming message is also the wrong cost and latency choice for a classify call.
5. **Unspecified write.** `LATE 5` goes "to Priya, Arjun in Slack". The spec does not say whether that is two DMs or a new group DM. Creating a new group conversation as the user is not something a 5-second undo fully reverses.
6. **Rules.** All four services are listed apps, and the two-track claim is plausible because one flow joins Calendar and Slack. The demo workspace is real accounts in a workspace made for the demo; a strict reader of "not mocks" may mark it down.

**Already exists?** No single app, but every part does, and this is the most crowded neighbourhood in the catalogue:

- Slack Lens ("Sort Slack unreads on glasses") and G2 Slack Viewer.
- Soveli Mail ("Read and reply to your Gmail") and Gmail Inbox.
- InFocusGlance ("Countdown of current or next meeting from iCal") and Calendar G2 (Google Calendar).
- Messages (trending and editors' pick), SlyOS ("Send the reply with your ring"), G2 Reply Assist (reply suggestions), AI Second Brain ("smart meeting cues").

### Innovation test

- **Similar entries.** Track 4 will be the largest: expect 15 to 25 entries, most of them a Claude or ChatGPT voice assistant, Notion capture or inbox triage. Expect 2 to 5 that do meeting-aware replies or a pre-meeting brief.
- **Visible in three minutes?** Only in one shot: the card flipping when the meeting starts and the empty state after it. Everything after that looks like reply triage.

### Prize bands

| Grand | Track first (4 or 1) | Track second | Best Telegram | Any cash |
|---|---|---|---|---|
| 2–4% | 6–10% | 8–12% | 0% | about 16–24% |

### Three changes (if it is kept as a backup)

1. **Cut the ENDED phase and Gmail.** That removes the restricted scope, the speech path and a third of the build. Google becomes calendar read only. The app is one promise: in a meeting, the lens shows only people blocked on you.
2. **Print wall-clock time, not relative age** (`checked 14:07:32`), so a frozen frame is visibly old. Say in the README which phone OS the hour-long session was tested on.
3. **Use a small model pinned from the live docs for the classify call**, and specify `LATE 5` as one DM per attendee.

These raise it to about 76, not 80. Hence REPLACE: if the kickoff briefing satisfies the three Gram Ping conditions in the tiebreak file, swap; otherwise leave Between in slot 3 and spend no more time on it, because slot 3 is unlikely to be built.

---

## Portfolio

### Are the three distinct?

Yes. Different user (trader, community admin, meeting-heavy lead), different service (Hyperliquid, Telegram Bot API, Slack and Google), different track (2, 1, 4 + 1).

Two things they share:

- **A common core:** pairing code, server-rendered cards, delayed commit, hold-to-sign. This makes a day-1 switch cheap. It also means the hold-only flaw and the client-side age flaw appear in all three.
- **Guard and Mod Duty both touch Telegram.** Only Mod Duty is a credible Best Telegram entry, so they do not compete in practice.

### Which one to build: Guard

| Factor | Guard | Mod Duty | Between |
|---|---|---|---|
| Jury average | 80.2 | 79.6 (75 with no real group) | 72.6 |
| Any-cash band | 40–50% | 42–55% | 16–24% |
| Depends on someone else | No | Yes: a group owner's yes by Wednesday | Yes: a second person for the demo |
| Depends on a claim I could not check | Trigger orders via an agent key (spec: low risk) | Ephemeral messages (hero feature) | Model IDs; user events over Socket Mode |
| Needs the app to stay open | Seconds | A duty shift | 30–60 minutes |
| Scope for one builder | Medium, with a clean cut order | Largest | Medium, two OAuth flows |
| Kill/go known by | Monday midnight | Wednesday 20:00 | Monday midnight |

- **Expected cash is about equal** between Guard and Mod Duty: roughly $480 against $510 at the band midpoints, which is inside the noise.
- **Guard wins on risk, and that decides it.** It needs nobody's permission, its go/kill answer arrives on day 1 instead of day 3, and its demo is deterministic.
- **Guard fits the platform best.** It is the only one whose value survives the app being closed, and it has the higher Grand ceiling.
- **Switch to Mod Duty if** spike S1 fails outright (no trigger order accepted through the agent key) or the testnet is unusable by Monday midnight. Before switching, confirm that the ephemeral call works; a group owner's yes is a bonus, not a requirement.

### What to verify in the first two hours after kickoff

1. **Ask at the briefing** (five minutes, before any code):
   - Does a server-held Hyperliquid agent key that cannot withdraw satisfy "no custody"?
   - Do judges run the app, and on hardware or the simulator?
   - Is pre-kickoff research acceptable if listed in the README?
   - Does a `wss://` origin need its own `app.json` whitelist entry? The docs only show `https://` origins.
2. **Guard S1** (45 minutes). Through the agent key, place a reduce-only `sl` trigger on an open testnet position, read it back in `frontendOpenOrders`, cancel it. This is the go/kill.
3. **Guard S4** (45 minutes). In simulator 0.9.5:
   - `long_press` and `long_press_release` reach the app over the automation API.
   - Time the tap-then-long-press window.
   - The audit screen fits in nine lines.
   - `░` renders.
   - Build the tap-only `ARMED · CONFIRM` path in the same sitting.
4. **Reachability** (10 minutes). The testnet API answers from the builder's network and from the chosen host, and the faucet funds have arrived.
5. **Start S3 in the background.** A stop 0.1% from mark should fire and fill on the testnet book. A thin book changes the video plan, not the product.
6. **Keep the backup alive** (15 minutes). One `sendMessage` call with the ephemeral parameter to the second Telegram account; note whether any group owner has replied. Send the shadow-mode ask to the organisers regardless, since it costs nothing.

### Verdicts

| Idea | Verdict | Condition |
|---|---|---|
| Guard | **PASS** (80.2, no fatal flaw) | Apply the three changes; the margin over 80 is thin without them |
| Mod Duty | **REVISE** (79.6) | Revisions 1–4 above; about 82 if the whisper works and a real group runs it |
| Between | **REPLACE** (72.6) | Swap for Gram Ping only if kickoff meets its three conditions; otherwise keep as an unbuilt last resort with the three cuts |
