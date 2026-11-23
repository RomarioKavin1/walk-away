# R1: Everyday-Moments Researcher

Council round 1, written 2026-11-22. Scope: real recurring moments where a glance plus one tap or phrase beats a phone, mapped to the allowed track apps.

## Verdict up front

1. **Position Guard** (Hyperliquid testnet, optional Binance/Bybit testnet): the strongest moment-to-app fit. Nothing in the store touches your own positions.
2. **Mod Duty** (Telegram bot, optional Discord): a decision queue for community moderators, not another chat viewer. Easiest build and the best shot at the $1,000 Telegram prize.
3. **Stage Queue** (Telegram/Discord Q&A for someone hosting a live call): the one moment where a phone is truly impossible. Small audience, so best shipped as a second mode of Mod Duty.

The other three (Clear, Ringside, Follow-Through) are real moments but either crowded or weak on write. Details and honest gimmick ratings are below.

## What I could and could not check

- `catalogue.txt` has names and taglines only. The description column is empty for all 441 apps (also empty in `catalogue-raw.json`). Every "closest app" comparison below is based on a tagline, so the gaps I claim need a manual look at the 5 or 6 nearest apps in the store before committing.
- Platform facts come from `evenhub-docs.md`. Third-party API facts (Hyperliquid, Polymarket, Telegram, Slack, exchange testnets) are from my own knowledge and were not re-verified today.
- Nothing was built or run.

## The constraint that shapes everything: the app only shows while open

The docs FAQ is explicit: no push notifications, plugins are foreground-only, and no network calls while backgrounded. So an "alert" app is not buildable. What works is a **session app**: something you open on purpose for a bounded stretch during which you would otherwise check your phone every few minutes.

| Session type | What opens it | What keeps it open | Natural end |
|---|---|---|---|
| Open position | You leave the desk with a leveraged position on | Risk changes every second | Position closed |
| On duty | A launch, raid, or mod shift starts | Queue keeps refilling | Shift ends |
| Hosting | You go live on a call or AMA | Questions keep arriving | Call ends |
| Live event | The match or vote starts | Odds move with the event | Event resolves |
| Triage window | 5 minutes between calls | Queue has a visible end ("3 left") | Queue empty |

Apps without a session (generic inbox, generic capture) get opened once, then forgotten. That is my main test for gimmicks below.

Two platform risks apply to every idea and should be tested on day 1:

- **Phone lock.** The lifecycle page says iOS keeps the WebView running and Android may suspend it. The FAQ and the real-hardware page say the WebView is suspended on background. A glasses user's phone is normally locked in a pocket. If the WebView stops then, a long session freezes. Design for it: the backend holds all state, the WebView is a thin client that refetches on `FOREGROUND_ENTER_EVENT`, and nothing important lives in memory.
- **Wake-up path.** The app cannot alert. A possible workaround: your backend sends a Telegram bot message to the user, the phone shows a normal notification, and the user opens the app from the glasses menu. Whether the G2 mirrors that phone notification on the lens is an assumption I could not confirm from the docs.

Input facts that matter for the designs (from the docs):

- One container captures input. Long press sends begin and release events, which is a natural push-to-talk.
- Ring and temple events carry different sources, so the ring can be a dedicated "act" button.
- Double tap on the root page must exit. Never use double tap as "No" or "confirm".
- Tap then long press is claimed by the OS for the contextual menu. App menu items (max 32 bytes each) are a free place for secondary actions.
- A full-screen text container holds roughly 400 to 500 characters. Lists allow 20 items of 64 characters and cannot update in place, so live screens should be text containers updated with `textContainerUpgrade`.

## 1. Ten moments where the phone is the worse option

| # | Moment | Why the phone loses | How often |
|---|---|---|---|
| M1 | Trader steps away from the desk (kitchen, lift, walk) with a leveraged perp open | Unlock, open app, find position, find close button: 15 to 25 seconds while price moves. Constant phone checking is the actual habit | Daily, several times |
| M2 | Community mod or founder during a token launch or raid, also doing something else | Spam and scam links need a decision in seconds; the Telegram admin flow is 4 taps per message | Daily low volume, bursts weekly |
| M3 | Hosting a live community call, AMA or Space | You are on camera and talking. Reading a phone looks bad and breaks flow | Weekly |
| M4 | Sitting in a meeting when a teammate asks a blocking yes/no question | Picking up the phone is rude and pulls you into the whole inbox | Several times a day |
| M5 | Founder walking between calls with 5 minutes free | Walking and typing is slow; the inbox has 40 items and 4 matter | Daily, 3 to 6 times |
| M6 | Standing commute with one hand on a rail | One-handed typing is poor; voice is socially awkward on a train | Twice daily |
| M7 | Cooking or washing up with wet or dirty hands | Cannot touch the screen at all | Daily |
| M8 | Mid-conversation at a meetup or in a corridor, promising a follow-up | Taking the phone out ends eye contact; most promises are forgotten | Several per event |
| M9 | Watching a live match or vote with money on the outcome | Eyes belong on the TV and the people in the room | Per event; nightly in a sports season |
| M10 | Desk trader with hands on keyboard and mouse, all monitors full | Honest note: the phone is not the rival here, the monitors are. Glasses add little | Daily, but a weak moment |

M10 was suggested in the brief and I am rating it down. A trader at the desk already has the best display. The valuable trader moment is M1, away from the desk.

## 2. Moments mapped to track apps

| Moment | Track 1 Messaging | Track 2 Crypto & DeFi | Track 3 Exchanges | Track 4 AI & Work |
|---|---|---|---|---|
| M1 away with a position | Telegram as wake-up | **Hyperliquid** | **Binance, Bybit, OKX** testnet | |
| M2 mod under load | **Telegram, Discord** | | | Claude classifies and drafts |
| M3 hosting live | **Telegram, Discord** | | | Claude clusters questions |
| M4 yes/no in a meeting | **Slack**, Telegram | | | Claude drafts both answers |
| M5 between calls | **Telegram, Slack** | | | Claude ranks and drafts |
| M6 standing commute | Telegram channels digest | Polymarket watchlist | | Claude summarises |
| M7 wet hands | | | | Notion, Google Tasks capture |
| M8 corridor promise | Telegram draft to the person | | | **Notion, Google Calendar**, Claude |
| M9 live event | Telegram share | **Polymarket** | | |
| M10 desk trader | | Hyperliquid | Binance, IBKR | |

Not mapped on purpose: Trust Wallet and Gram Wallet (a wallet glance has no daily moment and signing on glasses is a custody problem), Coinbase and IBKR (no reason to prefer them over exchanges with better testnets), ChatGPT and OpenRouter (model back ends, not moments).

## 3. Six project ideas

### Idea 1: Position Guard

**User and frequency.** Perp traders who hold intraday positions on Hyperliquid. Daily, sessions of 20 minutes to several hours, whenever a position is open and they are not at the desk.

**Glance moment (M1).** You walk to the kitchen with a 10x ETH long open. You glance up instead of unlocking the phone for the tenth time.

**Read.** One text container, updated in place about once a second (debounced):

```
ETH-PERP  LONG 10x          testnet
Mark 3,412.5    Entry 3,380.0
uPnL  +$162.40  (+9.6%)
Liq   3,105.2   9.0% away
Stop  none      Funding +0.011%
----------------------------------
Tap: actions    Hold: speak
```

**Write.**
- Tap opens a four-item list: `Close 50%`, `Close all`, `Stop to breakeven`, `Stop 2% below mark`. Swipe to choose, tap to arm, then a confirm page ("Close all 1.5 ETH at market? Tap to send") and a second tap sends it. Two taps for anything that moves money is deliberate.
- Hold and say "stop at thirty-three fifty" or "take half off". Backend STT plus a strict parser (Claude with a fixed schema), then the same confirm page showing the parsed order.
- Ring press could be bound to the single most used action (stop to breakeven) with the same confirm.

**Tracks and APIs.** Track 2 (Hyperliquid). Optional Track 3 with the same screen over Binance Futures testnet or Bybit testnet. Hyperliquid info endpoint and WebSocket for positions and marks; exchange endpoint on testnet for orders, signed by an agent (API) wallet held on the backend, which can trade but not withdraw. SDK: `textContainerUpgrade`, list container, long-press events, `audioControl`.

**Closest catalogue apps.** Baykaldi Trading App ("Live market HUD & AI copilot for day traders"), BTC Market Simulator ("Experience Bitcoin, risk-free"), Edgeflare, plus 8 or more tickers. All appear to show market prices. None is described as showing your own position, liquidation distance or risk actions, and none names Hyperliquid. The difference: this is about your risk, and every screen ends in an action.

**Why it stays open.** An open position is the session. The screen changes every second and the cost of not looking is money.

**Risks in 7 days.**
- Phone-lock suspension (see above) is the biggest one. A frozen PnL screen is worse than no screen, so show a visible "stale 12s" marker.
- Order signing bugs on testnet; use the official Python or TS SDK on the backend.
- Number parsing from speech ("thirty-three fifty" is 3,350 or 33.50). Always confirm on the lens.
- Safety judging: one-tap trading on a head-mounted device invites misfires. Confirm step, testnet only, reduce-only orders by default.
- Hyperliquid testnet needs faucet funds, which have had eligibility conditions. Check on day 1.

**Gimmick rating: low.** Real habit, real money, clear session.

### Idea 2: Mod Duty

**User and frequency.** Moderators and founders of crypto Telegram groups (1k to 100k members). Daily background load, heavy bursts at launches and announcements.

**Glance moment (M2).** You are in a call or walking when a raid starts. Clear spam is removed automatically by the bot. The ambiguous 10% comes to you one item at a time.

**Read.**

```
MOD QUEUE  4 waiting        #main
@dex_support_real  joined 2m ago
"Hi, admin here. DM me to verify
 your wallet and claim refund"
AI: impersonation scam (0.93)
----------------------------------
Tap: ban+delete   Swipe: next/keep
```

**Write.**
- Tap: delete the message and ban the user. A 3-second "Undo: tap" line follows instead of a confirm page, because a wrong ban is reversible.
- Swipe down: keep and move to the next item.
- App menu items: `Mute 24h`, `Approve join`, `Pause chat` (slow mode during a raid).
- For member questions the bot drafts an answer from a pinned FAQ. Tap posts it as a reply. Hold to dictate a different one.

**Tracks and APIs.** Track 1 (Telegram, optional Discord), with Claude for classification and drafting. Telegram Bot API as a group admin: `deleteMessage`, `banChatMember`, `restrictChatMember`, `approveChatJoinRequest`, `sendMessage`. No user-account session is needed, which keeps the security story simple. Eligible for the Best Telegram integration prize.

**Closest catalogue apps.** Twitch Chat (tv.jaku) is "viewer and moderation" but for Twitch. Five Telegram viewers (G2 Telegram Viewer, G2Telegram, Talks, TeleGlance, Messages) read and send personal chats. Discord Lens is a channel viewer. None is described as a moderation queue. The difference: it shows decisions, not a chat stream. A chat stream on 576×288 is unreadable in an active group; a queue of one item is not.

**Why it stays open.** "On duty" is the session. The counter ("4 waiting") gives a reason to keep it up and a clear end.

**Risks in 7 days.**
- Needs a real group with real spam for the demo. Seeding fake spam into a test group is fine for the video but judges want real accounts; the builder being crypto-native helps if a real community will let the bot in.
- Classifier false positives. Keep auto-action limited to very high confidence and show the rest.
- Honest weakness: a good auto-mod bot removes most of the need. The pitch must be the grey zone and the FAQ replies, not spam deletion.
- Low technical risk overall. This is the most finishable idea.

**Gimmick rating: low to medium.** Real job, but the audience is narrow and existing bots cover the easy cases.

### Idea 3: Stage Queue

**User and frequency.** Community managers and founders who host weekly AMAs, community calls or Spaces, with questions arriving in a Telegram or Discord chat.

**Glance moment (M3).** You are speaking on camera. Questions scroll past in a chat you cannot look at.

**Read.**

```
LIVE AMA  18:42   Q 3 of 11
"When does staking v2 open for
 non-KYC wallets?"
 asked by 6 people  · @ravi first
Next: token unlock schedule (4)
----------------------------------
Tap: answered   Swipe: skip
```

**Write.**
- Tap: mark answered. The bot replies in the group "Answered live at 18:42" to the askers and loads the next question.
- Swipe: skip or defer.
- Hold: dictate a one-line written answer that the bot posts, for questions not worth airtime.
- After the call the bot posts the question list with timestamps, and can write it to a Notion page.

**Tracks and APIs.** Track 1 (Telegram, Discord), optional Track 4 (Notion recap, Claude for clustering duplicate questions). Bot API reads group messages during the call window; Claude groups duplicates and ranks by count.

**Closest catalogue apps.** Audience QA Cue ("Live audience questions on your G2") is the direct neighbour. Its source of questions is unknown from the tagline; it does not mention Telegram or Discord. Teleprompters (Cue Prompter, Telepages) cover scripts, not live input. The difference is the write-back to the community: askers get a reply, and a recap is produced.

**Why it stays open.** The call is the session, and the user cannot use a phone at all during it. This is the cleanest answer to "why glasses".

**Risks in 7 days.**
- Small market and weekly use, so "usefulness" scores well but "business potential" is modest.
- Overlap with Audience QA Cue must be checked in the store.
- Shares 80% of its backend with Mod Duty. Building both as two modes of one app is realistic; building this alone is a thin submission.

**Gimmick rating: low on the moment, medium on market size.**

### Idea 4: Clear

**User and frequency.** Founders and operators with heavy Telegram and Slack load. Three to six times a day in gaps between calls (M5), plus yes/no questions during meetings (M4).

**Glance moment.** Five minutes between calls. Instead of 40 unread chats, the lens shows only the items that need a decision from you.

**Read.**

```
NEEDS YOU  2 of 5        Telegram
Priya (Design): "Can I ship the
 new onboarding today or wait
 for your review?"
> A  Ship it, I'll review after.
  B  Hold until 4pm, reviewing now.
----------------------------------
Tap: send A  Swipe: B  Hold: speak
```

**Write.** Tap sends the highlighted draft. Swipe moves between A, B and "Later". Hold to dictate, which Claude cleans up and shows before sending.

**Tracks and APIs.** Track 1 (Telegram, Slack) and Track 4 (Claude). Slack is simple with a user token (`conversations.history`, `chat.postMessage`). Telegram personal chats need an MTProto user session (GramJS or TDLib) stored on the backend.

**Closest catalogue apps.** This is the crowded corner: Messages (trending and editor's pick, "View and answer to all your messages"), SlyOS ("Send the reply with your ring"), Slack Lens ("Sort Slack unreads"), Chesly, G2 Reply Assist, EverReply. The only real difference is ranking to "needs a decision" and drafting both answers. That is a feature, not a product, and SlyOS or Messages may already do part of it.

**Why it stays open.** Weak. The queue has an end, which is good for a 5-minute window, but there is no session that holds it open.

**Risks in 7 days.**
- A Telegram user session on your server is the full account. That is a hard sell under "business potential & safety".
- Draft quality decides everything, and tuning it eats days.
- Judges have seen 5 Telegram viewers. Standing out needs a very sharp demo.

**Gimmick rating: not a gimmick, but the least differentiated idea here.** The most frequent moment and the most competition. I would not lead with it.

### Idea 5: Ringside

**User and frequency.** Polymarket users who hold positions on live events. Per event; nightly during a cricket or football season, rare otherwise.

**Glance moment (M9).** You are watching the match with friends. Your eyes stay on the screen while the lens shows how the market reads the last over.

**Read.**

```
IND v AUS  2nd T20      LIVE
India win   0.62  ▲ +0.08 (5m)
You: 150 YES @ 0.48   +$21.00
Book: 0.61 bid / 0.63 ask
----------------------------------
Tap: actions    Hold: speak
```

**Write.** This is the weak part. The rules allow only testnet, paper trading or read-only, and Polymarket has no dependable public testnet that I know of. So the write actions are: paper sell or paper buy at the live price, set a price line ("tell me at 0.75", which only works while the app is open), and share an odds card to a Telegram group through a bot.

**Tracks and APIs.** Track 2 (Polymarket), optional Track 1 (Telegram share). Gamma API for markets, CLOB API and WebSocket for prices and books, Data API for positions by wallet address (read-only, no keys).

**Closest catalogue apps.** None for Polymarket. Poker Odds, SportGlance and the sports score apps are the nearest in spirit. Being first on Polymarket is the main asset.

**Why it stays open.** The live event is a real session of 2 to 3 hours.

**Risks in 7 days.**
- Read & write is 20% of the score and the write here is paper or sharing. Judges may read that as read-only.
- Polymarket access is geo-restricted in some countries and market availability varies. Read APIs are generally open, but check from India on day 1.
- A special glyph such as ▲ may not be in the firmware font; unsupported characters are silently dropped.

**Gimmick rating: medium.** Good demo and an empty niche, but an honest user would say the phone on the sofa arm does this nearly as well. I am flagging it rather than recommending it.

### Idea 6: Follow-Through

**User and frequency.** Anyone who makes verbal promises in corridors and at meetups (M8), or has ideas with wet hands (M7). Several times a day at events, less on normal days.

**Glance moment.** Someone says "send me the deck". You hold the temple, say "send Arjun the deck tonight", and keep eye contact.

**Read (after capture).**

```
CAPTURED  14:07
To: Arjun (Telegram)
"Hi Arjun, here's the deck we
 talked about. Happy to walk
 you through it this week."
Also: Notion task, due today
----------------------------------
Tap: send now  Swipe: queue  2x: exit
```

**Write.** Hold to speak. Claude turns the phrase into a typed action: a Telegram or Slack draft to a named contact, a Notion task, or a Google Calendar hold. Tap sends now; swipe leaves it in an evening review queue.

**Tracks and APIs.** Track 4 (Claude, Notion, Google Workspace) and Track 1 (Telegram send). Google needs a separate login page with a pairing code because Google sign-in fails in the WebView.

**Closest catalogue apps.** Crowded: TodoLens (Todoist by voice), Notes, Jotodo, Notion Talk, Sensemaker ("notes-to-self, lists, meetings"), Focus Companion (Google Tasks), Note by R1 ring. The difference is that the output is a sent message or a booked slot, not a note. That is real but subtle on a 3-minute video.

**Why it stays open.** It does not. Capture takes 5 seconds and the app must already be open to be useful, which it will not be. Opening an app from the glasses menu mid-conversation defeats the purpose.

**Risks in 7 days.** Contact resolution ("Arjun" is which Arjun), three OAuth integrations, and a mic in a noisy room.

**Gimmick rating: high under this platform's rules.** The moment is real, but without a background trigger or a system-level shortcut the app is not there when the moment happens. Worth it only if Even ships dashboard widgets or AI skills (the docs list them as coming). It makes a good API feature request.

## 4. Ranking

| Idea | Moment strength | Session keeps it open | Read & write | Store gap | 7-day risk | Gimmick risk |
|---|---|---|---|---|---|---|
| 1 Position Guard | High | Yes | Strong | Clear | Medium | Low |
| 2 Mod Duty | Medium to high | Yes | Strong | Clear | Low | Low to medium |
| 3 Stage Queue | High, but narrow | Yes | Strong | Partial (Audience QA Cue) | Low | Low |
| 4 Clear | High | Weak | Strong | Crowded | Medium to high | Low |
| 5 Ringside | Medium | Yes | Weak (paper only) | Empty | Low to medium | Medium |
| 6 Follow-Through | High | No | Strong | Crowded | Medium | High |

**Recommendation.** Build Position Guard if the goal is a track win plus the grand prize: it is the best fit of moment, session and store gap, and it can cover Tracks 2 and 3 with one flow. Build Mod Duty with Stage Queue as a second mode if the goal is the safest finish and the Telegram prize. A solo developer should not attempt both.

One cross-track link worth considering for Position Guard: a Telegram bot as the wake-up and fallback channel (the bot messages you when liquidation distance drops below a threshold, and accepts `/flatten` if the glasses are off). That is a real second-track flow and makes the project eligible for the Telegram prize, at about one extra day of work.

## 5. API feature requests these ideas surface

1. A way to wake or surface an app from the backend (push to lens), even rate-limited.
2. A persistent one-line status slot or dashboard widget for a running session.
3. A system-level capture shortcut that launches an app straight into listening.
4. Guaranteed foreground execution while an app is on the lens and the phone is locked, on both iOS and Android.
5. In-place updates for list containers.
