# R4: innovation audit and pre-mortem

Written 2026-11-22 by an independent auditor. Inputs: `HACKATHON.md`, `r3-guard-spec.md`, `r3-modduty-spec.md`, `r3-slot3-tiebreak.md`, `catalogue.txt`, and 21 web searches plus one page read (sources at the end). I did not read the r1 or r2 files.

Labels: **Found** = a search result this session, usually a vendor or author page, read as a summary and not tested. **Memory** = not checked this session. "Not found" means my searches did not surface it; it is not proof that it does not exist. All scores and probabilities are my judgment, not measurements.

## Verdict

- **Keep all three. Replace none.** I looked for a stronger third idea and did not find one (section 5).
- **Novelty today:** Mod Duty 6.5, Guard 6, Between 4.5. Each has one cheap twist that lifts it by about 1.5 to 2 points.
- **Ranking by novelty × chance of a polished demo:** 1. Guard, 2. Mod Duty, 3. Between. Guard and Mod Duty are close; Between is clearly third.
- **Four findings the specs do not have:**
  1. **"Guard" is taken on Hyperliquid.** Nunchi's open-source agent CLI ships a skill called Guard that manages exits only on Hyperliquid perps. Rename to `Walk-Away`.
  2. **Lookalike-admin detection already exists.** Garkuwa Security Bot checks joiners against a registry of real admins and removes lookalikes automatically. Mod Duty's lookalike card is a human-reviewed version of that, not a first.
  3. **A moderation app is already in the Even store.** `Twitch Chat (tv.jaku.twitchchat)` is listed as a "viewer and moderation app". Mod Duty is the first for Telegram, not the first moderation lens.
  4. **Slack shipped its own priorities-plus-calendar view.** "Today" (May 2026, open beta) shows priorities, calendar and tasks. Between must not look like it.
- **The most likely way to lose all three is to build all three.** Each spec has its own full 5.5-day plan. Build one, or two on the shared core at most.

## 1. Prior art outside the Even store

| Area | What exists | Status | What it means |
|---|---|---|---|
| Perp trading on any smart glasses | Nothing. Even's own marketing shows a crypto executive watching prices on G1. Meta Ray-Ban Display opened to developers in May 2026 with no public store. MentraOS lists captions, notes, calendar reminders. | Found | Guard would be the first write to a perp venue on glasses that I could find. |
| Hyperliquid exit automation | Nunchi **Guard** skill (trailing stop, "never makes entry decisions"). Senpi DSL (dynamic stop loss, syncs stops to the exchange). Vincent (stop rules per position). Hyperliquid's own TP/SL at entry and trailing stops. | Found | "A tool that only manages exits" is not new. All of these work per position. |
| Hyperliquid "protect everything" | Telegram bots with `/panic` or `/closeall`. ManualTrader sets a stop inline when the order is placed. I found no command that audits every position and places a stop on each unprotected one. | Found | One action for all unprotected positions is the open gap. Closing everything is common. |
| Telegram lookalike admins | Garkuwa Security Bot: admin registry, character-swap check at join, automatic removal, contract-address mismatch alerts. | Found (author's write-up, March 2026) | Detection is prior art. Human review of the grey cases is the difference. |
| Telegram human review | CheeseSpamBot: a log channel where entries carry action buttons and Undo; AI suggests a blocklist rule and an admin confirms with one tap. tg-spam (open source): admin approve, reject or ban on reports. | Found | A review queue with buttons on a phone exists. One card at a time on a lens does not. |
| Telegram ephemeral messages | Real: Bot API 10.2 (July 2026) and 10.3 (August 2026) add messages and commands only one member and the bot can see. Open bug: wrong topic on Android in forum groups. No bot found using them against DM scams. | Found | The whisper is Mod Duty's most defensible new piece. Test in a non-forum group first. |
| Slack "who is waiting on me" | Slack "Today" and recaps. Superhuman Go (Slack connector, drafts with Slack context). Open-source `slack-inbox-triage` (ranks DMs, drafts replies; lists calendar awareness as a future idea). Follow Up Bot and Remindo track unanswered questions from the asker's side. | Found | Triage and drafting are crowded. Using the calendar to decide when anything is shown is not. |
| Calendar tools that sync Slack status | Reclaim and Clockwise. | Memory | They set a status. They do not answer anyone. |

## 2. Guard

**Genuinely new**
- A write to a perp venue from glasses.
- One screen that audits every position and one hold that places a stop on each unprotected one.
- A server that can only sign reduce-only orders and cancels, with the refusals as tests.
- The single worst-case number before and after.

**Repackaged**
- The stop order itself, close half, close all, and Telegram alerts on fills. Every Hyperliquid bot has these.
- Exit-only management (Nunchi Guard, Senpi DSL).

**Novelty: 6/10.** With the twist: 7.5.

**Twist: the Away Clock.** Guard asks how long you will be gone, not what percentage you want.
- The audit screen gets one tap item: `GONE 15m > 1h · 4h · night`. Each tap cycles it and every stop level and the worst-case number update in place.
- Stop distance per coin is the 95th percentile of the adverse move over that time window, taken from the last 7 days of mainnet 5-minute candles (`candleSnapshot`, a public read). It is clamped to half the liquidation distance, which the spec already does.
- The hint line states the basis: `ETH moved under 1.8% in 95% of 1h windows`.
- Why it is novel: no stop tool I found takes time away as its input, and it is the one input a person standing up actually knows.
- Cost: about half a day on D4. It replaces the `Stop size 1/2/3%` menu item.
- Rules: still testnet orders, still reduce-only, mainnet is read-only, nothing new in the client.
- Wording: "based on the last 7 days, not a guarantee". It sets the distance of the user's own exit and suggests no entry, direction or size.

**Pre-mortem: Guard lost because…**

| # | Share | Reason | Prevention |
|---|---|---|---|
| 1 | 40% | **Judges saw a stop-loss button on testnet.** Hyperliquid has stops, bots have `/panic`, and the walk-away moment happens at the desk where the full UI is already open. | Open the video away from the desk (in the lift, phone in pocket). Show a 10-second count of the clicks the Hyperliquid UI needs for three positions against one hold. Lead with the Away Clock. Rename to `Walk-Away`. |
| 2 | 35% | **Testnet broke the money shot on D1 to D3.** `positionTpsl` sizing is undocumented, a thin book fills a stop far from its trigger, the testnet is down on recording day, or the OS menu swallows the hold. The cut-in stop-fill shot then reads as staged. | Run S1, S3 and S4 before anything else, as the spec says. Record the "stops appear in the Hyperliquid UI" shot on D3, the first time it works, as one uncut take with a clock visible. Record the stop fill by D5, not D7. |
| 3 | 25% | **Too much surface, nothing polished.** Twelve screens, voice, tripwires, five Telegram commands, While Away and a Bybit stretch for one person; ten shots in three minutes. | Start from the cut list, not the full list: audit, protect, receipt, While Away, one Telegram alert. Add tripwire and voice only if D5 ends green. Six shots in the video. |

## 3. Mod Duty

**Genuinely new**
- The whisper: an ephemeral warning to the person who asked, sent before the scammer's DM lands. The API is four months old and I found no bot using it this way.
- One decision at a time on a lens, with mute-now and delayed delete-and-ban.
- A human tap before an AI answer is posted in a crypto group.

**Repackaged**
- Lookalike detection (Garkuwa).
- A review queue with action buttons and undo (CheeseSpamBot, tg-spam).
- AI classification of spam (several vendors) and FAQ answers (Combot AI).
- Raid handling (Rose AntiRaid, Combot).

**Novelty: 6.5/10.** With the twist: 8.

**Twist: the DM Tripwire.** The scam happens in a DM no bot can read, so let the target make it visible with one tap.
- The whisper carries one button: `Someone just DM'd me`. The fallback is an ephemeral command, `/dm @handle`, which only the bot sees.
- The member names the account, or forwards the DM to the bot in private. The bot matches it to a group member from the joins and messages it has seen.
- The lens gets a card with evidence no classifier can produce: `@priya_acrne DM'd 2 members within 3 min of their questions · joined 2d ago · 0 msgs`. Tap bans.
- Why it is novel: every other tool guesses from what is posted in public. This one turns the hidden half of the scam into a signal, and it reduces wrong bans because the evidence comes from victims, not a model.
- Never automatic. One report makes a card; it cannot ban anyone alone.
- Cost: about one day on D4. Pay for it by cutting join-request cards and multi-group.
- Rules: Bot API only, no user session, no keys in the client.
- Unverified: that an ephemeral message accepts an inline button. Add it to spike S2.

**Pre-mortem: Mod Duty lost because…**

| # | Share | Reason | Prevention |
|---|---|---|---|
| 1 | 40% | **It looked staged.** No real group said yes by Wednesday, so every clip carried a DRILL label and technical execution scored about 12 of 20. | Ask the organisers in the kickoff Q&A, in public, to run the no-rights shadow bot in the hackathon's own group. Send three personal asks tonight. Offer admins something they want: a free report of what their current bots missed this week. |
| 2 | 35% | **"Why glasses?" had no answer.** The spec's own mod log gives the same buttons on a phone, the app must be open to work, and Rose, Combot, CheeseSpamBot and Garkuwa are free or cheap. | Film one named session where eyes and hands are busy: hosting an AMA or a launch hour. Show a timed side-by-side: phone, five taps; lens, one. Lead with the whisper and the DM Tripwire, which no incumbent has. Say "runs next to Rose". |
| 3 | 25% | **A platform or scope failure.** Ephemeral messages misbehave on one client on D1, a wrong ban shows on camera, or six features (bait, lookalike, FAQ, shield, raid, mirror) each end half-finished. | Run S2 first, in a non-forum supergroup, on iOS, Android and Desktop. Call the raw API method if grammY's types lag. Cut multi-group, join requests, late-undo restore and dictation before starting. Build raid mode last; it is a drill in the video anyway. |

## 4. Between

**Genuinely new**
- The calendar decides what the lens shows and when, and an empty screen is the normal state.
- One reply that contains no model text at all, built from the meeting's end time.
- The server limits email recipients to the attendees of the meeting that just ended.

**Repackaged**
- Finding messages that need you and drafting replies (Slack Today, Superhuman Go, `slack-inbox-triage`; in the store: Slack Lens, Soveli Mail, Messages).
- Voice to email draft.
- Next-meeting display (InFocusGlance and four calendar viewers).

**Novelty: 4.5/10.** With the twist: 6.5.

**Twist: it waits for your sentence to end.** Cards are held while you are speaking and appear when someone else has the floor.
- The WebView already receives mic frames; the `asr` template's level meter is the code. Compute loudness locally. If the wearer's voice was above a calibrated level in the last 2 seconds, the server holds new cards.
- The header shows `mic: level only`. Audio never leaves the phone and no speech-to-text runs in the meeting.
- Why it is novel: I found no notification product, on any device, that times delivery to the wearer's own speech. It is also something only glasses with a mic at the temple can do, which answers "why is this not a phone app".
- Cost: about half a day. Pay for it by making the ENDED phase (voice follow-up and Gmail) a stretch, which also removes the restricted Gmail scope.
- D1 spike: mic stream and display updates together over BLE for 30 minutes, and the battery cost. Fallback: sample one second in every five.
- Runner-up twist, not chosen: `LATER` books a 15-minute calendar slot with the asker and quotes the time in the reply. Useful, but booking time from a message is what Reclaim and Motion already do.

**Pre-mortem: Between lost because…**

| # | Share | Reason | Prevention |
|---|---|---|---|
| 1 | 45% | **Judges saw Slack triage in the most crowded track.** Two of the three organisers are crypto-focused, and Slack ships its own Today view. | The first ten seconds are the calendar flip and an empty lens. Never show a list. Say one line: "the goal is zero cards". Put the twist on camera: speak, the card waits; stop, it appears. |
| 2 | 35% | **OAuth ate D1 and D2, and no judge could run it.** A single-workspace Slack app plus a Google project in Testing mode means only listed test users get in, so the demo is two accounts the builder owns. | Hard rule: both spikes pass by Monday midnight or Google is dropped. Remove Gmail from the first build. Give judges a hosted demo workspace with an invite link and a pairing code. Record both Slack windows uncut with timestamps. |
| 3 | 20% | **A bad card on camera.** A wrong or awkward AI line sent as the user, a false "blocked" card, or a clock-dependent shot that fails on the day. | Start the cursor on the calendar reply, which has no model text; AI drafts need a swipe. Tune on 50 real messages. Use the menu overrides to record. Book the second person by Wednesday. |

## 5. Replacement

**None of the three should be replaced.** Between is the weakest on novelty and the one I would never pick as the only build, but it is the only spec that needs neither a testnet nor a community, so it hedges the main risk of each of the others. Keep it, shrink it to NEXT and BLOCKED, and add the twist.

Ideas I tested as a replacement for Between:

| Idea | Why it loses |
|---|---|
| Between on Telegram, through a Telegram Business bot connection (crypto founders with unanswered deal DMs) | Better fit for the judges, but the store already has five-plus Telegram reply apps (Messages, SlyOS, TeleGlance, G2Telegram, Talks). Novelty is no higher than Between, and it would compete with Mod Duty for the Telegram prize. |
| Gram Ping (the tiebreak's runner-up) | Gram Wallet is Telegram's native self-custody wallet, announced July 2026. I found no developer API, payment-request link or testnet for it. The tiebreak's three kickoff conditions are still the right test, and on today's evidence they are unlikely to be met. |
| Conference contact capture (say a name and handle, get a Notion row and a follow-up) | A bot cannot message a stranger first, so the Telegram write needs a user session. Notes and Notion voice apps are crowded. |
| Guard on a Track 3 exchange as a separate project | Same user and same loop as Guard. It is already Guard's stretch. |

**One condition that would change this:** if kickoff shows a documented Gram Wallet developer surface with a testnet, switch slot 3 to Gram Ping as the tiebreak describes.

## 6. Ranking

| Rank | Project | Novelty (with twist) | Chance of a polished demo | Product |
|---|---|---|---|---|
| 1 | **Guard** (as `Walk-Away`) | 6 (7.5) | 0.60 | 3.6 (4.5) |
| 2 | **Mod Duty** | 6.5 (8) | 0.50 | 3.3 (4.0) |
| 3 | **Between** | 4.5 (6.5) | 0.45 | 2.0 (2.9) |

- **Guard is first** because its demo depends on nobody else: one account, a scripted run, and real orders visible in the Hyperliquid testnet UI beside the lens.
- **Mod Duty is a close second** and has the wider prize surface (Track 1 and the $1,000 Telegram prize, with organisers from the Telegram and TON side). Its demo depends on a real group saying yes. If a group is live in shadow mode by Tuesday night, I would put it first.
- **Between is third** on both factors.

## 7. Risks that apply to all three

- **Building all three.** The shared core (pairing, card queue, hold-to-sign, delayed commit) makes two possible. Three means three unpolished videos.
- **One spike gates every spec.** All three use hold-to-confirm and all three depend on how the OS treats a long press after a tap. Run that simulator spike once, first, on Monday.
- **Pre-kickoff work.** These specs contain screens, prompts and order payloads written before Nov 23. Commit the `research/` folder in the first commit and list it under "what existed before Nov 23".

## Sources

Hyperliquid
- Nunchi Guard skill: https://skillsmp.com/skills/nunchi-trade-agent-cli-skills-guard-skill-md
- Senpi DSL skill: https://skills.sh/senpi-ai/senpi-skills/dsl-dynamic-stop-loss
- Vincent for Hyperliquid: https://vibehackers.io/claude-code/skills/vincent-hyperliquid-for-agents
- ManualTrader (Telegram bot, inline stops): https://git.codeskraps.com/codeskraps/ManualTrader/src/main/README.md
- Bot with `/panic`: https://gh.r-mj.com/hogatata/bot_hyperliquid
- Hyperliquid trailing stops: https://crypto.news/hyperliquid-launches-trailing-stops-across-perpetual-markets/
- Hyperliquid TP/SL docs: https://hyperliquid.gitbook.io/hyperliquid-docs/trading/take-profit-and-stop-loss-orders-tp-sl

Telegram
- Garkuwa fake-admin detection write-up: https://dev.to/abubakar_bashir_98680013d/how-i-built-a-fake-admin-detection-system-for-telegram-web3-communities-445a
- CheeseSpamBot admin guide: https://cheeserobot.org/cheesespambot
- tg-spam: https://docsearch.algolia.com/mcp/docs/repo/umputun/tg-spam
- Bot API changelog (ephemeral messages, 10.2 and 10.3): https://core.telegram.org/bots/api-changelog
- Ephemeral message bug in forum topics: https://bugs.telegram.org/c/64297
- Connected business bots: https://core.telegram.org/api/bots/connected-business-bots
- Gram Wallet announcement: https://cointelegraph.com/news/telegram-launch-native-self-custody-gram-wallet-for-over-1-billion-users-durov

Slack and work tools
- Slack Today briefing: https://slack.com/blog/news/today-daily-briefing
- Slack AI guide: https://slack.com/intl/en-gb/help/articles/25076892548883-Guide-to-Slack-AI
- Superhuman Go in Slack: https://blog.superhuman.com/superhuman-go-custom-agents-in-slack/
- slack-inbox-triage: https://dev.to/mukundakatta/slack-inbox-triage-triage-your-slack-inbox-with-an-ai-agent-hjl
- Follow Up Bot: https://slack.com/marketplace/A03JYBLAUKX-follow-up-bot

Smart glasses
- Even G1 crypto executive story: https://www.evenrealities.com/blogs/stories/crypto-executive-works-smarter-with-even-g1
- Meta Ray-Ban Display developer preview: https://developers.meta.com/blog/build-for-display-glasses/
- Mentra app list: https://apps.apple.com/app/mentra-the-smart-glasses-app/id6747363193

Not checked: Vuzix, Xreal, Rokid and Brilliant Labs app catalogues (my searches returned nothing for them), Reclaim and Clockwise Slack features, whether an ephemeral message accepts inline buttons, and the feature lists of Insilico, Hyperdash and other Hyperliquid terminals.
