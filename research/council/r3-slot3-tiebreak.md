# R3 tiebreak: slot 3

Written 2026-11-22 by the tiebreak judge. Inputs: the four R1 reports, `r2-shortlist.md`, the four R2 critics, `HACKATHON.md`, `catalogue.txt`, `evenhub-docs.md`, and eight web checks (sources at the end).

Labels: **Checked** = read on the vendor's page or a search summary this session. **Memory** = not verified this session; test on day 1.

## Verdict

- **Winner: Between**, cut down to one idea: *the calendar decides what the lens shows, and the only content is people waiting on you.* Tracks 4 + 1 (Google Calendar, Gmail, Claude, Slack).
- **Runner-up: Gram Ping, receive side.** It replaces Between only if kickoff answers three questions the right way (section 5).
- **Not picked:** Leash (its good half is already inside Between and Guard), Tilt (same user as Guard), Called It (blocked at home, weakest write).

Why Between wins the tie:

1. **Two critics reached it independently.** The Even PM's Doorway and the users' Cover are the same session seen from two sides. No other contender has more than one vote.
2. **It is the only contender that is distinct on all three axes**: a new user (PM or founder with meetings), a new loop (calendar-driven, not a watch or a queue shift), and a new track (4, which Guard and Mod Duty do not enter).
3. **It solves the foreground-only problem better than the other two slots.** The calendar tells the user when to open the app, several times a day.
4. **The portfolio needs it.** Guard answers the TVM judge and Mod Duty targets the Telegram prize. Slot 3 should answer the Even PM, who scored Doorway 82, above his own scores for Guard and Mod Duty (81 each).

The cost is real: Track 4 is the crowded track, and a crypto-leaning judge will not care. I accept that because slots 1 and 2 already cover that judge.

## 1. Scores

Rubric: Usefulness 25, Read & write 20, Technical 20, UX 15, Business & safety 20. The last three columns are out of 10.

| Contender | U | R&W | Tech | UX | B&S | Total | Distinct | 7-day solo | Simulator demo |
|---|---|---|---|---|---|---|---|---|---|
| **Between** (as cut down below) | 21 | 18 | 15 | 13 | 14 | **81** | 9 | 7 | 8 |
| Tilt | 16 | 16 | 16 | 13 | 14 | 75 | 2 | 8 | 7 |
| Leash, non-trading writes | 15 | 17 | 15 | 12 | 13 | 72 | 5 | 7 | 8 |
| Gram Ping, receive side (before kickoff) | 14 | 14 | 12 | 12 | 15 | 67 | 6 | 5 | 6 |
| Called It | 13 | 10 | 15 | 13 | 8 | 59 | 7 | 7 | 9 |

One line each on the scores that decide the ranking:

- **Between.** Highest usefulness because the moment recurs daily and a phone on the table is rude. Technical is capped at 15 by two OAuth flows. Business is capped at 14 by Google's restricted Gmail scope and by the neighbours in the store.
- **Tilt.** A good product that fails the brief: same trader, same Hyperliquid backend as Guard. A judge would read the two as one submission.
- **Leash, non-trading.** Distinctness is 5, not 8. The store already has six Claude Code approval apps (BetterCC, Claude Code G2, Claude Code HUD, Claude Code Remote, Claude Remote, Claude Remote KO) plus Hrdle, Cursor Agents and Orca Glass, and OcuClaw is trending and an editors' pick. It also reuses Guard's hold-to-sign as its whole pitch.
- **Gram Ping.** The score is a floor. It is the only contender whose score can move on Monday afternoon.
- **Called It.** Polymarket resolves to a sinkhole on the builder's ISP. A foreign backend fixes the build and not the pitch: the builder cannot use the product at home, the write is a Telegram share, and it re-enters Tracks 1 and 2.

### Other ideas I looked for

The brief asked for a non-trader, non-moderator user where glasses beat a phone. I tested three and none beat Between.

| Idea | Why it loses |
|---|---|
| Interview scorecard: rate a candidate by tap while keeping eye contact, rows land in Notion | Interviewers already type on a laptop. Recording the other person's speech needs consent. Narrow user. |
| Standup by voice: one phrase becomes a Slack post and a Notion row | It is R1's Follow-Through. No session holds the app open, and voice capture is crowded (Notion Talk, Sensemaker, TodoLens). |
| Pitch cue: an investor asks, the lens shows the number from Notion or Sheets | Read-only. AI Second Brain ("smart meeting cues") and five teleprompters sit there already. |

## 2. Steelman and attack: the top two

Tilt is second on raw score but is out on distinctness, so the real contest is Between against Leash.

### Between

**Steelman.**
- The meeting is the cleanest session on the platform: it has a start, an end, and a reason the phone stays down.
- Every calendar app in the store is read-only (four-plus viewers and InFocusGlance). Between is the first that writes.
- One safe reply needs no AI at all. "In a meeting till 15:30, then you" is built from the calendar, so the app is useful even when the drafts are poor.
- Auth is the most defensible on the shortlist: scoped, revocable OAuth with no MTProto session and no key.
- It covers all four "act in seconds" verbs in the rubric: one tap, a short phrase, the ring, AI drafts.

**Attack.**
- *"This is Slack Lens plus Soveli Mail plus a calendar."* Slack Lens sorts unreads, Soveli Mail replies to Gmail, Messages is an editors' pick. If the video looks like triage, it loses. The answer has to be visible in the first ten seconds: the screen changes because the meeting started, and nothing appears unless someone is blocked.
- *Three phases is three half-apps.* True of the merged version. Section 3 cuts it to one queue and one state machine, and section 3.7 gives the cut order.
- *Google.* `gmail.compose` is a restricted scope (Checked). It works in Testing mode, but a real launch needs Google's verification and a security assessment. Testing-mode consent also expires after seven days (Checked).
- *Corporate Slack.* Most workspaces need an admin to approve an app that reads DMs. The demo runs in a small workspace, and the pitch must say so.
- *Wrong reply sent as me.* One mistaken tap sends an AI sentence to a colleague. The 5-second delayed commit is the answer, and it has to be on camera.
- *No crypto angle.* Correct. It cannot win Best Telegram or impress TVM on thesis.

**Verdict.** Every attack has a design answer except the last, and the last is the reason this is slot 3 and not slot 1.

### Leash, as a universal agent approval layer

**Steelman.**
- Approval is the proven G2 behaviour. Six-plus apps exist for it.
- "The agent proposes, the human signs" is the line TVM said it wants to hear.
- Pointing it at Slack, Gmail, Notion and Calendar gives it a non-trader user and Track 4.

**Attack.**
- *TVM's own sinking question has no answer once the money is gone:* "If I approve everything it proposes, what did the leash add? If I don't, why run the agent?" With a trading key the stakes answer it. With a calendar move they do not.
- *An approval layer needs an agent worth approving.* In seven days the agent's job would be invented for the demo, and the judge will see theatre.
- *It is infrastructure.* A universal layer with no specific job is a feature of every agent product, and the store's approval apps already attach to agents people really run.
- *Prompt injection.* An agent that reads Slack and Gmail and then proposes writes is steerable by anyone who can message the user.
- *Between already is a leash with a job.* Claude drafts, the server limits who can be written to, a tap or hold signs. The job is defined by the calendar, so the proposals are never theatre.

**Verdict.** Keep Leash's sentence and drop Leash. Between's safety slide says: "The model proposes, a human signs, and the server decides who can be written to."

## 3. Build spec: Between

### 3.1 Pitch

**Between shows who is waiting on you, timed by your calendar.** Walking in, you see the meeting and what its people are waiting for, and one tap tells them you are late. During the meeting, the lens stays dark unless someone is blocked on you, and one tap unblocks them. Walking out, one spoken sentence becomes the follow-up email draft.

App name: `Between` (7 characters, no "Even").

### 3.2 User and moment

- **User.** A PM, founder or team lead with five to eight meetings a day who works in Slack and Google Workspace. This is the users' persona D, who had no candidate in R2.
- **Moment 1, the corridor (2 minutes).** Four minutes late, walking, cannot type.
- **Moment 2, the meeting (30 to 60 minutes).** Presenting or on camera. Two teammates are waiting on a yes or no. Today she finds out afterwards.
- **Moment 3, the doorway out (20 seconds).** She promised something. If it is not captured now it is forgotten.
- **Why glasses.** In all three the phone is either rude or impossible, and each act is under five seconds.

### 3.3 The one idea that replaces "three phases"

There is **one data object**: a *waiting item* (a Slack message from someone that you have not answered, which Claude judged to need a decision). There is **one state machine**, driven by Calendar:

| Calendar state | Screen | Shows |
|---|---|---|
| Meeting starts in ≤ 15 min | NEXT | The meeting, plus waiting items from its attendees |
| Inside a meeting | BLOCKED | Waiting items from everyone, oldest first, one per screen |
| Meeting ended ≤ 15 min ago | ENDED | Follow-up by voice, limited to that meeting's attendees |
| Otherwise | IDLE | One dim line |

**Cut from the merged version:** reading Gmail threads ("Last: she asked for…"), the Docs agenda line, the tentative Calendar hold, and messages to external attendees. Each needed another scope or another matching problem, and the PM himself flagged the brief as the part most likely to be wrong.

### 3.4 Screens

576×288, at most 9 lines of about 42 characters. The font is proportional, so check every screen in the simulator. Brightness levels 1 to 4.

**NEXT** (meeting in ≤ 15 min)

```
+------------------------------------------+
| NEXT 14:00  in 4 min           synced 3s |  lvl 4 under 5 min, else 2
| Seed intro: Acme                         |  lvl 3
| Priya Rao, Arjun Mehta  +2               |  lvl 2
| Waiting on you:                          |  lvl 1
|  Priya 2d: "cap table before we meet?"   |  lvl 4
| > LATE 5    ON MY WAY    SAY…    SKIP    |  capture, lvl 4
| to Priya, Arjun in Slack · tap sends     |  lvl 1
+------------------------------------------+
```

**BLOCKED** (inside a meeting)

```
+------------------------------------------+
| BLOCKED ON YOU 1 of 2   till 15:30    2s |  lvl 1
| Priya · #launch · waiting 22 min         |  lvl 2
| "Ship onboarding today or wait for       |  lvl 3
|  your review?"                           |
| > Ship it, I'll review after.            |  lvl 4 (cursor)
|   Hold till 4, reviewing then.           |  lvl 2
|   In a meeting till 15:30, then you.     |  lvl 2
|   LATER      ━ALL: in a meeting          |  lvl 2
| swipe choose · tap send · undo 5s        |  lvl 1
+------------------------------------------+
```

After a tap the action block becomes `SENDING to Priya · tap to undo` and dims from 4 to 1 over five seconds. An empty queue shows `NOTHING BLOCKED · till 15:30 · checked 3s ago` at level 1.

**ENDED, then DRAFT** (after hold-to-talk: "send Priya the cap table and ask for Thursday")

```
+------------------------------------------+
| DRAFT to Priya Rao             Acme 14:32|  lvl 2
| Subject: Cap table + Thursday            |  lvl 2
| "Thanks for today. The updated cap       |  lvl 3
|  table is below. Does Thursday 15:00     |
|  work for 30 minutes?"                   |
| > SAVE DRAFT    ━SEND NOW    REDO…       |  capture, lvl 4
| tap saves to Gmail · hold sends          |  lvl 1
+------------------------------------------+
```

While holding on `━SEND NOW`:

```
| SEND to priya@acme.com  (1 recipient)    |
| HOLD ━━━━━━━━━━━─────────  release=cancel|
```

**IDLE**

```
+------------------------------------------+
| BETWEEN    next 16:00 · 1 waiting     5s |  lvl 1
+------------------------------------------+
```

Every screen carries an age. If the last backend tick is older than 10 seconds, the header reads `STALE 14s` and the action row is disabled.

### 3.5 Gestures

The grammar is the one the Even PM set for Guard and Mod Duty, unchanged.

| Gesture | Meaning here |
|---|---|
| Swipe up / down | Move the `>` cursor through the replies or actions |
| Tap | Do the highlighted action if it is reversible: send a Slack line (5-second delayed commit, tap again to undo), `SAVE DRAFT`, `LATER`, `SKIP` |
| Hold 1.5 s | Do the highlighted action if it is irreversible or bulk: `━SEND NOW` (email), `━ALL` (the calendar reply to every waiting person) |
| Hold on `SAY…` or `REDO…` | Talk. Release ends the utterance. The result is a card that still needs its own tap or hold |
| Double-tap | System exit on every root page (`shutDownPageContainer(1)`) |

Rules that follow from it:

- **Tap never arms a hold.** The OS claims tap-then-long-press for its menu. A dictated draft appears with the cursor on `SAVE DRAFT`, never on `━SEND NOW`.
- **No voice inside the meeting.** The BLOCKED card has no `SAY…`. You cannot talk to your glasses while presenting, and saying so is a UX point in itself.
- **Contextual menu** (non-destructive only): `Next meeting`, `Queue`, `Follow-up`, `Pause 10m`, `Disconnect`. The first three override the state machine, which also makes the video recordable without waiting for the clock.

### 3.6 Architecture

```
G2 / simulator
   │ BLE
WebView app (Vite + TS, even_hub_sdk 0.0.16)
   │ renders a view model; sends gestures and PCM; holds no tokens
   │ one WSS connection, one whitelisted origin
Backend (Node 22, Fastify, SQLite)
   ├─ pairing      6-char code on the lens → /pair page in a real browser
   ├─ google       OAuth, Calendar read, Gmail drafts.create / drafts.send
   ├─ slack        user-token OAuth, events in, chat.postMessage out
   ├─ queue        waiting items; resolved when the user replies anywhere
   ├─ claude       classify + two drafts; follow-up email from a transcript
   ├─ stt          one WAV per utterance → Groq Whisper
   ├─ policy       recipient allowlist, length caps, delayed-commit timer
   └─ session      the calendar state machine; all state lives here
```

- **All state is on the backend**, so an Android WebView suspend resumes cleanly.
- **Shared core with Guard and Mod Duty:** pairing code, card queue, hold-to-sign, hold-to-talk, delayed commit, `tools/smoke.sh`. Between adds the two OAuth adapters and the session state machine.
- **Pairing.** Google blocks OAuth inside embedded WebViews, so the lens shows a code and the user completes Google and Slack consent on `https://<backend>/pair` in a normal browser.
- **Tokens** are encrypted at rest with a key from the environment. `/disconnect` revokes both and deletes the rows.

### 3.7 APIs

| Service | What Between uses | Status |
|---|---|---|
| **Slack, user token** | `chat:write` with a user token posts as the user; `as_user` is no longer needed. User tokens start `xoxp-`. Without token rotation they do not expire; with rotation they last 12 hours. Leave rotation off. | Checked |
| **Slack scopes (user)** | `im:history`, `mpim:history`, `channels:history`, `groups:history` (events), `chat:write`, `users:read`, `users:read.email` (match attendees with `users.lookupByEmail`), `im:write` and `mpim:write` (`conversations.open` for the "late" line). | Scope names from Memory |
| **Slack events** | Subscribe to `message.im`, `message.mpim`, `message.channels`, `message.groups` on behalf of the user. Deliver over Socket Mode with an app-level `xapp-` token, so no public URL is needed in development. Socket Mode apps cannot be listed in the Marketplace. | Checked, except that user-scope events arrive over Socket Mode (Memory) |
| **Slack rate limits** | Since 29 May 2025, commercially distributed non-Marketplace apps get `conversations.history` at 1 request per minute and 15 messages. Internal custom apps keep 50+ per minute. **Ship Between as a single-workspace app installed from a manifest in the repo, and ingest by events, not by polling history.** | Checked |
| **Slack search** | `search.messages` needs a user token with `search:read`, Tier 2. Not used; listed so nobody adds it for backfill. | Checked |
| **Google OAuth, Testing mode** | Up to 100 listed test users. **Consent and the refresh token expire 7 days after consent.** Consent on Nov 28 lasts to Dec 5 and covers judging and Demo Day (Dec 3); re-consent on Dec 2 anyway. | Checked |
| **Google OAuth, production but unverified** | No 7-day expiry, but a warning screen and a lifetime cap of 100 users for sensitive or restricted scopes. Not needed for the hackathon. | Checked |
| **Gmail scopes** | `gmail.compose` is **restricted**. `gmail.send` is only sensitive but cannot create drafts. Use `gmail.compose`, because the draft is the reversible write. Restricted scopes work for test users without verification. | Classification Checked; "works in Testing" from Memory |
| **Calendar scope** | `calendar.events.readonly` (sensitive). Titles and attendee emails are needed, so free/busy alone is not enough. | Memory |
| **Claude API** | `@anthropic-ai/sdk`, Messages API, structured outputs through `output_config.format` (or `client.messages.parse()`), no forced `tool_choice`. Default model `claude-opus-5-5` ($4 / $20 per MTok) at `effort: "low"`; check `stop_reason` for `refusal` before reading content. `claude-haiku-5-5` ($0.10 / $0.50) is the cheaper option for the classify call if the builder chooses it. | Checked (Claude API reference, cached 2026-11-03) |
| **Groq Whisper** | `whisper-large-v3-turbo`, one POST per utterance, no streaming. | From the engineer's R2 check |

Two Claude calls, both single requests with a JSON schema:

1. **Classify and draft** (per incoming Slack message): `{ needs_decision: boolean, gist: string ≤ 80, reply_a: string ≤ 60, reply_b: string ≤ 60 }`. The third reply is never generated; the server builds it from the calendar.
2. **Follow-up** (per utterance): `{ to: string[], subject: string, body: string ≤ 400 }`, given the transcript and the ended meeting's attendee list. The server rejects any `to` that is not on that list.

### 3.8 The 5.5-day plan

| Day | Work | Done when |
|---|---|---|
| **D1 Mon** (from 13:30) | Kickoff. Google Cloud project in Testing mode with test users. Slack app from a manifest in a demo workspace. Three spikes: Google consent on the pairing page lists the next 3 events; a DM arrives as an event and `chat.postMessage` posts as the user; tap followed by hold in simulator 0.9.5. | All three pass by midnight, or section 5 applies |
| **D2 Tue** | Backend skeleton, pairing, WSS, calendar state machine, NEXT and IDLE screens, `LATE 5` with delayed commit and undo. | A real "5 min late" lands in Slack from the lens |
| **D3 Wed** | Slack ingest, resolve-on-reply, Claude classify and drafts, BLOCKED card, tap to send, calendar reply. | A second account asks a question and gets an answer from the lens in under 10 s |
| **D4 Thu** | Hold-to-talk, Groq, follow-up schema, DRAFT card, `drafts.create`, hold for `drafts.send`, recipient allowlist. | A spoken sentence is a draft in Gmail |
| **D5 Fri** | Ages and `STALE`, token refresh and `reconnect` states, phone-lock resume, error cards. Tune the classifier on 50 real messages. `━ALL` if time allows. | No stuck state after 2 minutes idle; under 10% false "blocked" cards |
| **D6 Sat** | Hosted deploy, demo workspace with a second real person, `npm run e2e`, `.ehpk`, README with setup and "what existed before Nov 23". | A stranger pairs with the hosted demo in under 2 minutes |
| **D7 Sun** | Video, description, five API feature requests, submit by evening. | Submitted |

**Cut order if a day slips:** `━ALL` → `━SEND NOW` (keep draft only) → `ON MY WAY` → the whole ENDED phase. What remains (NEXT + BLOCKED) is still a complete Track 4 + 1 app, because Calendar and Claude stay in.

### 3.9 Demo outline (≤ 3 minutes, simulator)

| Time | Shot |
|---|---|
| 0:00 | "Nine minutes into a meeting, two people are waiting on you. You find out at 3:30." A real calendar on screen. |
| 0:15 | Lens shows a pairing code. Browser: Google and Slack consent, sped up. |
| 0:30 | NEXT card, four minutes out, with Priya's open question. Tap `LATE 5`. The undo line dims. Slack shows the message from the user's own account. |
| 1:00 | The clock passes 14:00 and the card flips to `NOTHING BLOCKED`. A second person, visible in a Slack window, types a real question. The card appears. Tap the first reply. Slack shows it; the item clears. |
| 1:40 | A second item arrives. Tap the calendar reply, then tap again inside five seconds to show undo. |
| 1:55 | Meeting ends, ENDED card. Hold and speak. DRAFT card. Tap `SAVE DRAFT`; Gmail's Drafts folder shows it. Hold `━SEND NOW`; the bar fills. |
| 2:25 | The can / cannot table (below) and `/disconnect`. |
| 2:45 | Who pays, and the API requests. |

Nothing is seeded: the second account is a real person typing live, and the calendar event is real.

### 3.10 Safety story

| Between can | Between cannot |
|---|---|
| Read event titles, times and attendees | Read your email. It asks for no Gmail read scope |
| See Slack messages in conversations you are in | Log in as you. It uses Slack's own OAuth, scoped and revocable in Slack settings |
| Post a Slack line as you after a tap and a 5-second undo window | Post anything without a gesture. There is no auto-reply mode |
| Create a Gmail draft on a tap; send it on a 1.5-second hold | Email anyone who was not an attendee of the meeting that just ended. The server enforces this, not the prompt |
| Send message text to Claude to classify and draft | Keep it. Messages are classified and dropped; only open waiting items are stored, and they are deleted on reply |

Further points for the README:

- **Prompt injection.** Slack text reaches the model, so the model's output can only fill four short strings. It cannot choose a recipient, a channel or an action.
- **The calendar reply is deterministic.** It contains no model output at all.
- **No keys in the client bundle.** STT, Claude, Google and Slack are all called from the backend.
- **Honest limits.** Foreground only, so there are no alerts when the app is closed. Brightness is the only signal.

### 3.11 Top risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | **Looks like one more Slack or Gmail viewer** in the crowded track | Open the video on the calendar flip, show the empty state, never show a message list |
| 2 | **Two OAuth flows eat D1 and D2** | Both spikes on Monday; if Google fails, ship Slack-only with a manual "busy until" and stay in Tracks 1 + 4 through Claude |
| 3 | **Google 7-day expiry or a judge who is not a test user** | Hosted demo account by pairing code; re-consent Dec 2; a visible `Google: reconnect` state; README explains Testing mode |
| 4 | **Wrong "blocked" cards or bad drafts** | The calendar reply is always present; tune on 50 real messages on D5; show nothing when `needs_decision` is false |
| 5 | **User-scope events do not arrive over Socket Mode** | Fall back to the HTTP events endpoint on the hosted backend; a 2-hour change |
| 6 | **Restricted Gmail scope weakens the business answer** | Say it plainly: launch needs Google verification; the Slack half ships without it |
| 7 | **Crypto judges score it low on thesis** | Accepted. Slots 1 and 2 carry that judge |

### 3.12 API feature requests this build produces

1. A way to launch or surface an app at a scheduled time (calendar-triggered start).
2. A background tick or push so a waiting item can raise the app.
3. A documented time window for the OS tap-then-long-press menu.
4. OAuth through the system browser with a return path into the WebView.
5. A monospace or fixed-column text mode.

## 4. Why the others lost, in one line each

| Contender | Reason |
|---|---|
| Leash | Without money the leash has nothing to hold, the store has six approval apps, and Between already uses its pattern with a real job |
| Tilt | Same user and backend as Guard; build it as Guard's second act after the hackathon |
| Called It | Blocked on the builder's own network, the write is a share, and it re-enters Tracks 1 and 2 |
| Gram Ping | Undefined until kickoff; see below |

## 5. Runner-up and the switch condition

**Runner-up: Gram Ping, receive side.** Request a payment by voice in a Telegram chat, the bot posts the request, the backend watches the user's own address, and the lens shows "paid". No key anywhere.

**Replace Between with Gram Ping only if the kickoff briefing gives all three:**

1. **Eligibility.** The organisers say a TON testnet flow, or a documented Gram Wallet testnet, counts as "Gram Wallet integration" for Track 2.
2. **A real developer surface.** There is a payment-request link, deep link or SDK that opens Gram Wallet with the amount and address filled in. A bare address pasted in a chat is not an integration.
3. **A testnet the builder can reach from India today**, with a faucet.

If all three hold, Gram Ping's technical and business scores rise to about 78, it becomes the first app on the sponsor's flagship product in an empty niche, and TVM named it as their third pick. That outweighs Between's advantage with the Even PM.

If any one is missing, stay with Between. Two cautions even when the condition is met:

- Gram Ping enters Tracks 1 and 2 and the Telegram prize, so it competes with Guard and Mod Duty for the same awards. Each project wins at most one cash prize.
- Its lens moment is weaker. Waiting for "paid" is something a phone notification also does.

**Separate fallback, not a replacement:** if Between's Google spike fails on Monday night, do not switch ideas. Drop Google, keep Slack and Claude, and enter the meeting end time by voice.

## 6. What I did not verify

- That user-scope Slack events are delivered over Socket Mode, and the exact scope names for `conversations.open` and `users.lookupByEmail`.
- That restricted Google scopes need no verification for listed test users. This is common practice; confirm it in the D1 spike.
- A third-party report that Slack moved existing non-Marketplace installs to the lower rate limits on 3 March 2026. It does not affect a single-workspace internal app.
- Whether Polymarket's API hosts, as opposed to the website, are blocked on the builder's ISP. It no longer matters to the pick.
- All score numbers are one judge's read, not a measurement.

## Sources

- Google OAuth app audience (Testing mode, 100 test users, 7-day expiry): https://support.google.com/cloud/answer/15549945
- Google unverified apps (warning screen, 100-user cap): https://support.google.com/cloud/answer/7454865
- Gmail API scopes and their classification: https://developers.google.com/workspace/gmail/api/auth/scopes
- Slack tokens: https://docs.slack.dev/authentication/tokens
- Slack token rotation: https://docs.slack.dev/authentication/using-token-rotation
- Slack `chat:write` scope: https://docs.slack.dev/reference/scopes/chat.write
- Slack `search.messages`: https://docs.slack.dev/reference/methods/search.messages
- Slack Socket Mode: https://docs.slack.dev/apis/events-api/using-socket-mode
- Slack rate-limit change for non-Marketplace apps: https://docs.slack.dev/changelog/2025/05/29/rate-limit-changes-for-non-marketplace-apps
- Claude models, pricing and structured outputs: Claude API reference bundled with Claude Code (cached 2026-11-03)
