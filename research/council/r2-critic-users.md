# R2 Critic: red team of five target users

Written 2026-11-22. Input: `r2-shortlist.md`, the four R1 reports, `HACKATHON.md`, `catalogue.txt`.

**What this is.** Role-play, not interviews. The quotes are my best guess at how each persona would talk; nobody real was asked. API claims I add (marked "verify") come from my own knowledge and were not tested today.

**The personas**

| | Who | Lives in | Already has |
|---|---|---|---|
| A | Hyperliquid perps trader, Dubai | HL web UI on 3 monitors, HL mobile, Telegram | Price and liquidation alert bots in Telegram |
| B | Founder, 20k-member crypto Telegram group | Telegram, weekly AMAs | Rose/Combot-style auto-mod, 3 to 5 paid mods |
| C | VC associate | Telegram DMs, Notion CRM | Telegram Premium, folders, 60+ unread |
| D | Remote PM | Slack, Gmail, Calendar | Nothing crypto; 5 to 8 meetings a day |
| E | Student in India | Telegram signal channels, a CEX app | Small account, phone banned in lectures |

## Verdicts at a glance

| | Idea | Verdict | Who actually keeps it | Kills it |
|---|---|---|---|---|
| C1 | Position Guard | **Would use weekly** (A daily while positioned) | A, E | Stale screen on phone lock; testnet is not his account |
| C3 | Mod Duty + Stage Queue | **Would use weekly**, for the AMA mode only | B | Auto-mod bots and hired mods already do the queue |
| C4 | Clutch / Dealflow | **Would try once**; weekly only via a Business bot | C | MTProto session; five apps already there |
| C2 | AlphaTap | **Would try once** | E, and it is bad for him | A never trades calls; full-account session |
| C8 | Thumb | **Would try once** | A or B, narrowly | Needs a user session to press another bot's buttons |
| C5 | Odds-On | **Would try once** | Nobody | Paper write; blocked for E; phone on the sofa is equal |
| C7 | Chat-to-Pay | **Would never** (as specified) | Nobody | Signing key has to live somewhere; "Gram Wallet" undefined |
| C6 | Armed Stops | **Would never** | Nobody | A stop that only works while you look at it is not a stop |

## Candidate by candidate

### C1. Position Guard / Flatten

- **A:** "It's my liq distance on my face when I go for coffee, and I can cut half without unlocking." He would open it every time he leaves the desk with size on. At the desk he would not; the monitors win.
- **E:** "I can check my trade in a lecture without the phone out." Real, but only if it runs on the exchange he uses. Hyperliquid testnet means nothing to him; Bybit demo is closer.
- **D:** not for her.

**Frequency.** A: daily, 2 to 5 sessions of 5 to 40 minutes. E: a few times a week.
**Trust barrier.** Lowest of any trading idea. An agent wallet that cannot withdraw, plus reduce-only enforced on the backend, is a story A accepts in one sentence. His worry is different: "Is this number live?" One frozen PnL and he uninstalls.
**Better than phone?** Yes for the glance. For the close, only if tap-to-flatten is under 3 seconds and never misfires.
**Verdict: would use weekly.** The only idea where a persona named a moment without prompting.

Two blunt notes:
1. The Telegram `/flatten` fallback is not a differentiator. A already has bots that do that. Keep it as the wake-up path, not the pitch.
2. The HUD assumes the app is already open when things go wrong. It usually is not. See pain 1.

### C2. AlphaTap / Tape→Ticket

- **A:** "It turns Telegram shills into orders. I don't trade other people's calls." Would never.
- **E:** "Bro, the VIP channel's call becomes a trade with one press." He would love it, and that is the problem: it removes the last bit of friction between a paid signal group and a leveraged order.
- **C:** not for her.

**Frequency.** E: daily while it is a toy; on testnet he gets bored in a week because nothing is at stake.
**Trust barrier.** High. Reading third-party channels needs an MTProto session, which is his whole Telegram account on a stranger's server. The bot-in-your-own-channel route removes the barrier and also removes the user: nobody owns the alpha channel they follow.
**Better than existing?** Copy-trade bots already exist in Telegram. The only new part is risk sizing, which is the one feature the eager user skips.
**Verdict: would try once.** Best demo, worst retention. A safety judge will ask who is liable for a mis-parsed "3200".

### C3. Mod Duty + Stage Queue

- **B, on Mod Duty:** "It shows me the borderline spam one at a time. But I pay mods for that, and Rose catches the rest." She would open it during a launch or a raid, perhaps monthly.
- **B, on Stage Queue:** "During the AMA the next question is just there, and when I tap it the asker gets pinged." She would use this every week. On camera she cannot look at a phone.
- **Her mods** are the real Mod Duty users. They are part-timers who do not own $600 glasses.

**Frequency.** Stage Queue: weekly, 45 to 60 minutes. Mod Duty: bursts.
**Trust barrier.** Low. A bot with admin rights is normal, visible and removable. The one fear is a wrong ban of a real member in front of 20k people, so undo must be instant and logged in the group.
**Better than phone?** Stage Queue: clearly. Mod Duty: only for the grey zone.
**Verdict: would use weekly**, but lead with the stage, not the queue. Check Audience QA Cue in the store first; its tagline is the same promise.

### C4. Clutch / Dealflow

- **C:** "It boils my DMs down to the five that need an answer and writes both answers. If it logs to Notion too, I'd pay." Then: "Wait, it logs in as me? With my LP chats? No."
- **B:** same reaction, same stop.
- **D:** "I have this for Slack already, sort of." (Slack Lens, Messages.)

**Frequency.** Would be daily, 3 to 6 times. This is the highest-frequency moment on the list.
**Trust barrier.** The highest. A GramJS session string is the full account, including every confidential deal chat. A fund's compliance person ends the conversation there. A Telegram Business connected bot is the only version C would accept: it is granted in Telegram's own settings, scoped and revocable. The Premium requirement is disputed in the shortlist, so verify it on day 1.
**Better than existing?** Marginally. Messages (editor's pick), SlyOS, Chesly and EverReply are already in this corner. The Notion row is the only part nobody else has.
**Verdict: would try once.** Weekly only if it ships on the Business-bot route. As an MTProto app: would never.

### C5. Odds-On / Ringside / Tripwire

- **A:** "Odds next to headlines. Nice. Then what do I press?" A paper position is not a write he cares about.
- **E:** Polymarket is reportedly blocked for him. He cannot use the real thing even after the hackathon.
- **D:** would watch election night with it once.

**Frequency.** Per event. **Trust barrier.** None, because it does nothing.
**Verdict: would try once.** The niche is empty partly because the phone on the sofa arm is just as good.

### C6. Armed Stops

- **A:** "So my stop only fires if the app is open, I'm looking, and I hold a button in time? That's a mental stop with extra steps. The exchange has real stops."

**Verdict: would never.** Decay-to-decline is a nice pattern attached to the wrong job. Foreground-only means monitoring must live on the venue, not on the lens. See wildcard 1 for the inversion.

### C7. Chat-to-Pay / Gram Ping

- **B:** "I do pay bounties in USDT on TON. But I do it in Wallet, in the same chat, in four taps." The saving is small and the key question is large.
- **E:** uses UPI. **A:** does not pay people from chats.

**Trust barrier.** A transfer signed from the glasses means a key on a backend (custody, banned by the rules) or a TON Connect round trip to the phone (then the phone is out anyway).
**Verdict: would never** as specified. It is a sponsor-fit idea without a user.

### C8. Thumb

- **A:** "I could press my trading bot's buttons from the glasses." Interesting for ten seconds.
- **B:** "Approve the announcement my team's bot queued." Plausible, weekly.
- **D:** her approvals are in Slack and GitHub, not Telegram.

**Trust barrier.** Pressing another bot's inline button is a user action, so it needs the same full-account session as C4 (verify). If it only works for bots you own, it is a remote control for your own scripts.
**Verdict: would try once.** A feature of something else.

## Moments of real pain nobody addresses well

### Pain 1. The alert arrives somewhere else, and the app opens on a dashboard

Every session idea assumes the app is on the lens when the bad thing happens. Mostly it will not be: the user was reading a message, or the glasses showed nothing. The real sequence is: phone buzzes with a Telegram alert → user opens the app → the app shows a home screen → user navigates. That is the 20 seconds C1 claims to remove.

What the user needs is a **cold open that lands on the one decision**, with the action already highlighted: "ETH long, 4.1% from liq. Hold to close half." No menu, no position list. None of C1 to C8 specifies this. It is a design rule, not a new product, and C1 fails without it.

Unverified: whether G2 mirrors the phone's Telegram notification on the lens. R1 could not confirm it either.

### Pain 2. Leaving the desk unprotected

A's expensive moment is not the kitchen. It is the ten seconds before he stands up, when he has three positions, one stop, and tells himself he will watch it. C1 watches with him. C6 asks him to watch harder. Neither makes the position safe while the app is closed, which is most of the time.

### Pain 3. Being the blocker while you are in a meeting (persona D has no candidate at all)

None of the eight ideas touches Slack, Gmail or Calendar. D is probably the most common G2 owner. Her daily pain: she is presenting or on camera for 50 minutes, two teammates are waiting on a yes/no from her, and she finds out at 3:30. A smaller related one: she is four minutes late to the next call and cannot type while walking.

The meeting is a clean session, the queue is short, and a phone on the table is rude. This is R1's moment M4, and it was dropped when Clear was folded into a Telegram idea.

## Wildcards

### W1. Walk-Away (mutation of C1 that replaces C6)

**Tracks:** 2 (Hyperliquid testnet), stretch 3 (Bybit demo), Telegram bot for wake-up.

**The idea.** Open, act, close in five seconds as you stand up. The lens shows an exposure audit instead of a PnL ticker:

```
LEAVING?   3 positions   testnet
ETH long 10x    no stop   liq 9.0%
SOL short 5x    stop ok   risk $40
BTC long 3x     no stop   liq 28%
Worst case now: -$1,240
-------------------------------
Hold: protect all (2% stops)
```

One hold places **exchange-native reduce-only stop orders** on every unprotected position and cancels resting entry orders. The screen then reads "Worst case now: -$310" and the user can close the app. The venue does the watching, so the foreground limit stops mattering. When a stop fires, the Telegram bot says so. Reopening the app cold-opens on "what changed while you were away" (pain 1).

**Why it survives the red team.** A: "I press one thing and I can't get wrecked while I'm at lunch." It is the only trading write that still works when the glasses are off.
**Honest weakness.** At the desk he can do this with a mouse. The pitch is the standing-up moment and the single worst-case number, which the HL UI does not show.
**Buildable in 7 days?** Yes; it is C1's backend with one new screen and a trigger-order call. Verify on day 1 that testnet accepts stop-market trigger orders through the agent wallet.

### W2. Cover (Slack + Google Calendar + Claude)

**Tracks:** 1 (Slack) and 4 (Google Workspace, Claude).

**The idea.** A session app for the meeting you are in. Calendar tells the backend you are busy until 15:30. The lens shows only Slack DMs and mentions where someone is waiting on you, oldest first:

```
BLOCKED ON YOU  1 of 2   till 15:30
Priya · waiting 22 min
"Ship onboarding today or wait
 for your review?"
> Ship it, I'll review after.
  Hold till 4, reviewing then.
  In a meeting till 15:30, then you.
-------------------------------
Tap: send   Swipe: next   Hold: speak
```

The third reply is always there and always safe, because it is built from the calendar rather than guessed. A menu item sends "5 min late" to the next meeting's Slack channel or attendees.

**Why it survives.** D: "It tells me who I'm holding up and lets me unblock them without picking up my phone." Daily, several sessions.
**Trust barrier.** Slack OAuth is scoped and revocable, which is far better than MTProto. The real barrier is corporate: many workspaces need admin approval for an app that reads DMs. A personal or small-team workspace is fine for the demo.
**Honest weakness.** It is C4's mechanism moved to Slack. Slack Lens ("sort Slack unreads") and Messages sit next door, so the pitch must be the calendar-aware session, not triage. It has no crypto angle for a TVM-leaning jury and cannot win the Telegram prize.
**Buildable in 7 days?** Yes: Slack user token (history, post), Calendar read-only via a pairing-code login page, one Claude call per message. Draft quality is the time sink.

## Final three picks

Ranked by "would real people keep using it after the hackathon".

1. **Position Guard, rebuilt around Walk-Away (C1 + W1).** Cold open on the one decision, one hold to protect everything with venue-side stops, HUD as the secondary screen. Daily use for A, a low trust barrier, an empty store niche. Drop C6 into it as nothing more than the hold-to-sign pattern.
2. **Stage Queue, with Mod Duty as its second mode (C3, order flipped).** Weekly use for B in the one setting where a phone is impossible. Bot-only auth, so no trust problem, and the cleanest shot at the Telegram prize. Smallest audience of the three.
3. **Cover (W2).** The largest audience and the highest frequency, with the weakest fit to these judges and the most neighbours in the store. If the council wants all three picks to be crypto or Telegram, swap in **C4 on the Business-bot route only**; as an MTProto app it should not be built.

Not picked: C2 demos best and retains worst. C5, C7 and C8 have no persona who would come back.
