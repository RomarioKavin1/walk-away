# R2 critic: Even Realities developer-platform PM

Role: I judge this hackathon and I decide what gets featured in Even Hub. I score on the rubric, but my private test is simpler: would this app pass our review, and would anyone open it on day 30?

## Verdict up front

- **Final 3 picks:** Guard (C1 with C6 folded in), Mod Duty (C3 without Stage Queue), Doorway (my wildcard, Track 4).
- **Kills:** C2, C4, C5, C6 (as a standalone), C7 (unless kickoff rescues it).
- **Parked:** C8 Thumb, as a day-4 fallback only.
- **Build first:** Guard. It is in the thinnest tracks and has the only write on the shortlist that is both real and safe.

## What the store tells me

- **Trending is rituals, not specialist tools.** The trending list is weather, timer, books, music, radio, notes and one message aggregator. There are 8+ crypto tickers in the catalogue and none of them is trending. A number with no action attached is not a reason to open an app.
- **Editors already picked a messaging app.** Messages is both trending and an editors' pick, and SlyOS owns "send the reply with your ring". Anything that looks like a Telegram inbox loses to those two.
- **Some "empty" niches have neighbours the shortlist understates.**
  - Edgeflare ("Live crypto signals, entries & news") sits next to C2's read side.
  - Audience QA Cue ("Live audience questions on your G2") is Stage Queue.
  - Twitch Chat (tv.jaku) is already "viewer and moderation", so a mod queue is new for Telegram, not new for the store.

## Review rules that change the designs

These come from `ship/app-submission` and the device API pages. Hackathon judging does not run store review, but I will not feature an app that would fail it.

| Rule (from the docs) | What it does to the shortlist |
|---|---|
| "No medical diagnosis, financial advice, or emergency-routing functionality. Flag for legal if unavoidable." | C2 turns a stranger's signal into a sized order. That is the closest thing here to financial advice. C1 only executes the user's own exit, which is defensible. |
| Reviewers test with the phone locked and the Even app backgrounded. The core flow must run on glasses and ring alone, and the app must be alive after 2 minutes idle. | A risk HUD that shows a confident but stale PnL after an Android suspend is worse than no HUD. Every live number needs a visible age. |
| Root-page double-tap must call `shutDownPageContainer(1)`. No custom exit UI. | Double-tap can never be a verb. Several R1 mock-ups respect this; keep it that way. |
| "The OS claims tap then long press for its own menu." | A hold-to-sign that follows a tap can raise the system menu instead. I did not find a documented time window. **Test this in the simulator on day 1.** My designs below never use tap to arm a hold. |
| One event-capturing container, max 8 non-image containers, one font, no sizes, no alignment, no monospace. | No big hero numbers and no reliable columns. Glanceability has to come from few lines and from brightness. |
| No audio out, no haptics. | An in-session "alert" is only a brightness change. Do not pitch it as an alarm. |
| App `name` ≤ 20 characters and must not contain "Even". | Do not ship the working title "Even Heads Up". |
| Every declared permission must be used; the privacy policy must cover each; backend domains must be traceable to the developer. | An MTProto session string stored on a hackathon backend (C2, C4, C8) is a hard conversation in privacy review. |

## 1. Verdicts and scores

Axes: Usefulness 25, Read & write 20, Technical 20, UX 15, Business & safety 20.

| # | Candidate | Verdict | U | R&W | Tech | UX | B&S | Total |
|---|---|---|---|---|---|---|---|---|
| C1 | Position Guard | **KEEP**, mutate | 20 | 18 | 17 | 12 | 14 | **81** |
| C3 | Mod Duty | **KEEP**, mutate | 18 | 18 | 17 | 13 | 15 | **81** |
| C8 | Thumb | MUTATE, fallback only | 16 | 18 | 15 | 12 | 11 | 72 |
| C4 | Clutch / Dealflow | **KILL** | 18 | 16 | 13 | 11 | 9 | 67 |
| C6 | Armed Stops | **KILL**, fold into C1 | 13 | 16 | 14 | 12 | 11 | 66 |
| C2 | AlphaTap | **KILL** | 15 | 17 | 13 | 10 | 8 | 63 |
| C5 | Odds-On / Ringside | **KILL** | 15 | 11 | 13 | 12 | 11 | 62 |
| C7 | Chat-to-Pay | **KILL** unless kickoff rescues it | 14 | 14 | 11 | 11 | 12 | 62 |

The strongest objection a judge would raise, per candidate:

- **C1 Position Guard.** "The moment I need a liquidation guard is the moment I am not looking at it, and your app cannot alert me." The answer has to be the session framing plus an honest staleness display. The Telegram bot wake-up is unproven on hardware, so it must not carry the pitch.
- **C2 AlphaTap.** "You size and place a leveraged order from an anonymous Telegram channel, through an LLM parse, using a full-account Telegram credential." That is three safety problems in one sentence. Hold-to-sign does not fix a wrong parse; it just makes the user consent to it.
- **C3 Mod Duty.** "Rose and Combot already auto-moderate. How many G2 owners run a Telegram group, and is that spam in your video real?" Seeded spam in a test group reads as a mock. It needs a real community.
- **C4 Clutch / Dealflow.** "This is Messages plus SlyOS plus an LLM." It is the one corner of the store where I already have an editors' pick, and the MTProto session weakens the safety score.
- **C5 Odds-On.** "Your write is a row in your own database." Paper positions are allowed by the rules, but they score worst on the 20% read-and-write axis. One wrong headline-to-market match in the video ends it. The builder also cannot legally use the product at home.
- **C6 Armed Stops.** "A stop that only fires while I stare at the app is a manual order with extra steps. Why not place a real stop on the exchange?" As a feature inside Guard it is fine. As a product it is not one.
- **C7 Chat-to-Pay.** "Who holds the key?" If the backend signs, that is custody, which the rules ban. If TON Connect signs on the phone, the phone comes out and the glasses add nothing. "Gram Wallet integration" is also undefined until kickoff.
- **C8 Thumb.** "You built a remote control for a bot you also built." Against your own demo bot it looks like a mock. Against third-party bots it needs MTProto. It is a feature of the Telegram viewers I already have.

## 2. Mutations for the best three

### Shared interaction grammar

All three picks use the same four rules, so a user learns one app and knows the others.

| Gesture | Meaning | Why |
|---|---|---|
| Swipe up / down | Move the `>` cursor along the action row | The capture container never overflows, so every swipe reaches the app. |
| Tap | Do the highlighted action, if it is reversible | A 5-second undo line follows and dims from level 4 to 1. |
| Hold | Do the highlighted action, if it is irreversible or bulk. These are marked `━` | A bar fills while held. It fires when full. Releasing early cancels and says so. |
| Hold on `SAY…` | Talk. Release ends the utterance | Hold always means "do the highlighted thing", so voice and signing never collide. |
| Double-tap | System exit dialog, on every root page | QA rule. |

Tap never arms a hold. That keeps the grammar clear of the OS's tap-then-long-press menu.

Layout assumptions: the docs give about 400–500 visible characters per full screen, so I draw at most 9 lines of about 42 characters. The font is proportional, so the column positions in these sketches will not survive. Check every screen in the simulator. Brightness uses levels 1–4, because level 0 may be invisible.

### Pick 1: Guard (C1, with C6 folded in)

**What changes:**
- Every number shows its age. If the last tick is older than 5 seconds, the position block drops to level 1 and the header says `STALE 14s`. This is what makes it survive the locked-phone test.
- Liquidation distance drives brightness: over 10% is level 1, 5–10% level 2, 2–5% level 3, under 2% level 4 with the border on.
- Armed Stops becomes "tripwires": a level the user sets by voice. Crossing it while the app is open rebuilds the page into a full-screen card. Ignoring it does nothing.
- The contextual menu holds only non-money items: `Switch to Bybit`, `Pause guard 10m`, `Clear tripwires`. Nothing that moves money sits one click deep.
- The Telegram bot stays as a wake-up channel but is a 15-second footnote in the video, not the pitch.

Root screen (576×288, six text containers, the action row captures input):

```
+------------------------------------------+
| GUARD  HL testnet              live  1s  |  hdr   y0    h32   lvl 1
| ETH  LONG 5x     2.40 @ 3,212            |  pos   y32   h40   lvl 2
| PnL  -$212  (-4.1%)                      |  pnl   y72   h40   lvl 2
| LIQ  3.8% away   3,089                   |  liq   y112  h36   lvl 3
| ████████░░░░░░░░░░░░░░░░░░               |  bar   y148  h36   lvl 3
| > HALF    ━ALL    STOP>BE    SAY…        |  act   y196  h44   lvl 4, capture
| swipe choose · tap/hold do · 1 of 2      |  hint  y248  h40   lvl 1
+------------------------------------------+
```

While holding on `━ALL`:

```
| CLOSE ALL  2.40 ETH  ≈ -$214             |
| HOLD ━━━━━━━━━━━─────────  release=cancel|
```

Tripwire card (page rebuild, level 4, border on):

```
+------------------------------------------+
| TRIPWIRE  ETH below 3,150                |
| now 3,148    PnL -$366    liq 1.9%       |
|                                          |
| > ━CLOSE ALL     ━HALF     DISMISS       |
| expires in 20s  ━━━━━━━━━━──────         |
+------------------------------------------+
```

**Gestures:**
- Swipe: move the cursor across `HALF`, `━ALL`, `STOP>BE`, `SAY…`.
- Tap on `HALF` or `STOP>BE`: executes. Stop-to-breakeven is undoable (cancel the order). Close-half is not, so mark it `━HALF` if the day-1 test shows taps misfire.
- Hold 1.5 s on `━ALL`: flatten. The receipt replaces the action row: `CLOSED 2.40 @ 3,121 · realised -$218`.
- Hold on `SAY…`: "tripwire three one fifty" or "close half ETH". The parsed result appears as a card with the cursor on it. It still needs its own tap or hold.
- With more than one position, the action row gains a fifth stop, `NEXT`, and a tap on it shows the next position.

**Backend rule to state in the README:** the agent key cannot withdraw, and the server rejects any order that is not reduce-only, on testnet, and under the size cap.

### Pick 2: Mod Duty (C3, minus Stage Queue)

**What changes:**
- **Cut Stage Queue.** Audience QA Cue is already in the store, and two modes in 7 days gives two half-apps.
- The cursor starts on the AI's recommendation. The common path is one tap.
- The recommendation line's brightness is the AI's confidence (level 4 at 90%+, level 2 near 60%).
- **Raid mode** is the G2-native moment: when the queue spikes, similar items collapse into one card and one hold handles all of them.
- An empty queue is a dim, nearly blank screen. A quiet app when nothing needs you is the behaviour I want to feature.
- Bot API only, as a group admin. No user-account session, which makes the privacy section short.

Grey-zone card:

```
+------------------------------------------+
| MOD DUTY  #main         4 waiting    2s  |  lvl 1
| @dex_support_real · joined 2m · 0 msgs   |  lvl 2
| "Hi, admin here. DM me to verify your    |  lvl 3
|  wallet and claim refund"                |
| AI: impersonation scam  93%              |  lvl 4 (confidence)
| > BAN+DEL    MUTE 24h    KEEP    SAY…    |  capture
| swipe choose · tap do · undo 5s          |  lvl 1
+------------------------------------------+
```

Raid card:

```
+------------------------------------------+
| RAID  #main        23 msgs in 60s        |
| 19 near-identical: "claim airdrop at     |
|  t.me/..." from accounts < 1 day old     |
| > ━BAN 19    SLOW MODE 30s    REVIEW     |
| HOLD ━━━━━━━──────────                   |
+------------------------------------------+
```

FAQ card:

```
+------------------------------------------+
| QUESTION  #main      asked 3x in 10m     |
| "when does staking v2 open?"             |
| Draft from pinned FAQ:                   |
| "Staking v2 opens 2 Dec for all wallets. |
|  No KYC needed. Details in /faq"         |
| > POST    SKIP    SAY…                   |
+------------------------------------------+
```

Idle: `ALL CLEAR · 212 auto-removed today · checked 3s ago` at level 1.

**Gestures:**
- Tap on `BAN+DEL`, `MUTE 24h`, `KEEP`, `POST`, `SLOW MODE`: executes. The action row becomes `BANNED @dex… · tap to undo` and dims over 5 seconds, then the next card loads.
- Hold 1.5 s on `━BAN 19`: bulk ban. Bulk actions are the only holds.
- Hold on `SAY…`: dictate a reply. Claude cleans it up and shows it as a `POST` card.
- Contextual menu: `Lock joins`, `Switch group`, `Pause duty`.

**Condition for keeping this pick:** a real community lets the bot in before day 3. If the video shows only seeded spam, the technical score drops and I would pick Thumb's smaller build instead.

### Pick 3: Doorway (wildcard, see section 3)

Next-meeting card:

```
+------------------------------------------+
| NEXT  14:00  in 6 min       4 people     |  lvl 4 under 5 min, else 2
| Seed intro: Acme x Priya Rao             |  lvl 3
| Last: she asked for deck + cap table Tue |  lvl 2
| You owe: updated cap table (not sent)    |  lvl 4
| Agenda doc: 3 items, 30 min              |  lvl 1
| > ON MY WAY    LATE 5    SAY…    LATER   |  capture
| swipe choose · tap send                  |  lvl 1
+------------------------------------------+
```

After the meeting ends (the same app, opened within 15 minutes):

```
+------------------------------------------+
| ENDED 14:32  Seed intro: Acme            |
| > SAY follow-up…     NOTHING OWED        |
+------------------------------------------+
```

After the utterance "send Priya the cap table, book thirty minutes Thursday":

```
+------------------------------------------+
| DRAFT to Priya Rao                       |
| "Thanks for today. Cap table attached    |
|  below. Does Thu 15:00 work for 30 min?" |
| + Calendar hold Thu 15:00 (tentative)    |
| > SAVE DRAFT    ━SEND NOW    REDO        |
+------------------------------------------+
```

**Gestures:**
- Tap on `ON MY WAY` or `LATE 5`: posts one line to the meeting's Slack channel or attendees. Undo line for 5 seconds (delete the Slack message).
- Tap on `SAVE DRAFT`: creates a Gmail draft and a tentative Calendar hold. Both are reversible.
- Hold 1.5 s on `━SEND NOW`: sends the email. Email cannot be unsent, so it is a hold.
- Hold on `SAY…`: dictate. Release ends the utterance.
- Launching from the glasses menu skips straight to this card (launch source `glassesMenu`).

## 3. Wildcards the council missed

### W1. Doorway: the 20 seconds before and after every meeting

- **Pitch.** Walking to a meeting, you see who it is with, the last thing they asked you for and what you still owe. One tap tells them you are late. Walking out, one phrase becomes the follow-up draft.
- **Why the council missed it.** R1 looked at Workspace only through capture (Promise Catcher, Follow-Through) and rated both as gimmicks because the app is not open when the moment arrives. A meeting is different: the calendar tells the user when to open it, several times a day. That is the daily ritual the trending list rewards.
- **Tracks and apps.** Track 4: Google Workspace (Calendar read, Gmail draft and send, Docs for the agenda) and Claude for the brief and the draft. Track 1: Slack for the "late" line.
- **Store gap.** Four-plus calendar apps and InFocusGlance (meeting countdown) are all read-only. None writes anything.
- **Build, solo, 7 days.**
  - Days 1–2: Google OAuth on a separate login page with a pairing code (Google sign-in fails in the WebView), Calendar and Gmail reads.
  - Day 3: Claude brief from the event, the linked doc and the last thread with the attendees.
  - Day 4: Slack "late" write and undo.
  - Day 5: hold-to-talk, STT, draft card, Gmail draft and Calendar hold.
  - Days 6–7: locked-phone hardening, video.
- **Risks.**
  - Track 4 is the crowded track (about 15 AI agents in the store, and probably most of the 311 registrants).
  - Google OAuth in testing mode needs listed test users. That is acceptable for a hackathon but needs a README note. I have not verified current Google token-lifetime rules for unverified apps.
  - The brief can be wrong. Show "Last:" and "You owe:" only when the source thread is unambiguous, and show nothing otherwise.
- **My score:** U 22, R&W 18, Tech 15, UX 13, B&S 14 = **82**. It has the highest daily use of anything here and the weakest fit with a crypto-leaning judging panel.

### W2. Tilt: a voice trade journal that reads your own rules back

- **Pitch.** Every fill on your Hyperliquid testnet or Bybit demo account shows up as a card that asks "why?". You hold, say five words, and it lands in a Notion journal, tagged. Before the next trade the lens shows your own pattern: "3rd trade in 40 min. Last 2 tagged revenge: -$96."
- **Why it is different.** It places no orders at all, so the safety story is one line. Traders already pay for journals and still skip them because writing the entry is a chore.
- **Tracks and apps.** Tracks 2 and 3 (Hyperliquid, Bybit demo fills, real data) plus Track 4 (Notion write, Claude for tagging).

```
+------------------------------------------+
| FILL 14:07  SHORT ETH 1.2 @ 3,188  10x   |
| 3rd trade in 40 min · last 2: -$96       |
| Your rule: max 3 trades a day            |
| > SAY why…     SKIP                      |
+------------------------------------------+
```

- **Risks.** This is a desk moment, and R1 rated the desk as the weakest glasses moment (M10), because monitors beat the lens for reading. It only works as a capture tool. "Read your pattern back" must use the trader's own words and numbers, or it drifts into financial advice.
- **My score:** U 17, R&W 17, Tech 16, UX 13, B&S 15 = **78**. It is a good second act for Guard's backend, not a replacement for it.

## 4. Final three picks

| Rank | Pick | Tracks | User | Why it is distinct |
|---|---|---|---|---|
| 1 | **Guard** (C1 + C6 tripwires, Bybit demo stretch) | 2, stretch 3 | Perp trader away from the desk | The only real, safe money write. Thin tracks. |
| 2 | **Mod Duty** (C3 without Stage Queue) | 1, Best Telegram | Community moderator on shift | Bot API only. Lowest build risk. A queue of one decision, not a chat list. |
| 3 | **Doorway** (W1) | 4, plus 1 | Anyone with a calendar | The only pick with a built-in daily trigger. |

Different users, different tracks, different backends. None is a variant of another.

If the builder wants to stay in crypto for all three, swap Doorway for Tilt. Be aware that Tilt and Guard then share a user and a backend, and a judge may read them as one product.

## Day-1 checks before committing

1. In simulator 0.9.5, measure how soon after a tap a long press is taken by the OS menu. The shared grammar depends on it.
2. Render each root screen above and count real lines and characters per line.
3. Fund the Hyperliquid mainnet address so the testnet faucet opens.
4. Ask at kickoff whether Android lock behaviour can be tested without a beta build. QR sideload dies on background, so it cannot answer that.
5. For Mod Duty, get a real group's permission. For Doorway, create the Google Cloud project and add test users.
