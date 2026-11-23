# R2 critic: TVM Ventures partner (co-organiser, judge)

Date: 2026-11-22. Inputs: `r2-shortlist.md`, the four R1 reports, `HACKATHON.md`, `catalogue.txt`, and six web checks (sources at the end).

## Verdict up front

My three picks, in the order I would build them:

1. **Flatten** (C1, absorbing C2 as an input and C6 as a card). Track 2, Track 3 stretch.
2. **Mod Duty with a Stage mode** (C3). Track 1 and Best Telegram, Bot API only.
3. **Gram Ping, receive side** (C7 mutated to hold no key). Tracks 1 + 2, only if kickoff confirms what counts as Gram Wallet. If it does not, substitute the wildcard **Leash**.

Three things I would say to the whole council before the detail:

- **None of these is a business on Even Hub alone.** An analyst report puts Even Realities at about 102,000 units in 1H26 (2.4% of AI glasses). Hyperliquid has roughly 200,000 to 300,000 monthly active perp traders. The overlap is a few thousand people at best. I score "path to business" on whether the glasses app is a wedge into a product that also lives as a Telegram bot or on other devices.
- **Any idea that puts a Telegram user session on your server loses my safety vote.** Four of the eight candidates do, as written. Section 2 covers the fix.
- **The catalogue already tells you what G2 owners want.** Five separate apps exist to approve Claude Code actions from the glasses. Approval of something that matters, in one gesture, is the proven behaviour. Nobody has pointed it at money yet.

## 1. C1 to C8

| # | Idea | Verdict | Wedge user, who pays | Size of prize (gut) |
|---|---|---|---|---|
| C1 | Position Guard / Flatten | **KEEP** | Discretionary perp traders who leave the desk. Pays by subscription or builder-code fees. | Medium. Best of the eight. |
| C2 | AlphaTap / Tape→Ticket | **MUTATE** into a C1 input | Signal-group followers. They already pay for groups and for auto-trading bots. | Large demand, ugly regulation. |
| C3 | Mod Duty + Stage Queue | **KEEP** | Community managers of token projects. The project pays, not the mod. | Small. Free incumbents. |
| C4 | Clutch / Dealflow | **MUTATE** to a business bot, else KILL | Founders, BD, VCs. | Large on paper, most crowded. |
| C5 | Odds-On / Ringside / Tripwire | **KILL** | Nobody identifiable. | Small for this builder. |
| C6 | Armed Stops | **KILL**, keep the card | Same as C1. | None standalone. |
| C7 | Chat-to-Pay / Gram Ping | **MUTATE** to the receive side | Anyone who gets paid through Telegram chats. | Largest if Gram Wallet rolls out, and the least proven. |
| C8 | Thumb | **KILL** as a product | DevOps and on-call people. | Small. It is a feature. |

### C1. Flatten: KEEP

- **Why.** It is the only candidate where the safety story is structural. The agent key cannot withdraw and the backend refuses anything that is not reduce-only. I can repeat that sentence to my partners.
- **Contrast worth using.** Telegram trading bots that hold user keys have been exploited more than once (Maestro, Unibot and Banana Gun, from my memory, not re-checked today). "A trading tool that cannot move your funds" is the opposite pitch, and it is true here.
- **Landmine.** Perps are a regulated product. Hyperliquid restricts some jurisdictions, and the builder is in India, where offshore derivatives are a grey area. Testnet is fine for the hackathon. For a business, the answer has to be "we are a client for an account you already have, we never custody or route".
- **The question that sinks it.** "The moment I need this is the cascade that happens while your app is closed. Hyperliquid already has stop orders and any Telegram bot can have a `/flatten` button. What does the lens do that those two don't?"
- **The answer the pitch needs.** Discretionary traders skip resting stops on purpose, and the product is a session you open when you walk away with a position on. If the demo opens with a push alert, I will know it was faked, because the platform has none.
- **Build note.** Take the decay-to-decline card from C6 as the liquidation-proximity warning. Do not ship C6 separately.

### C2. AlphaTap: MUTATE into C1

- **Demand is real.** Paid signal groups and signal-to-order bots are an existing business (Cornix is the one I remember; not re-checked).
- **Three problems.**
  - Reading third-party channels as the user needs an MTProto session (section 2).
  - A product that turns channel calls into orders is copy trading, and several regulators license that. It is also the fastest way to follow a paid-group call into a liquidation, which is hard to square with "empowering people".
  - Channel text goes into an LLM that fills an order ticket. That is prompt injection with a money outcome.
- **Mutation.** Make it a second input to Flatten with no user session: the bot reads only groups you add it to, or messages you forward to it. Cap size on the backend, whitelist symbols, and require hold-to-sign for every order.
- **The question that sinks it.** "Show me the parse error rate on 200 real calls, and tell me what happens when the channel admin edits the message after you parsed it."

### C3. Mod Duty + Stage Queue: KEEP

- **Why.** Bot API only, real accounts, low build risk, and "on duty" is an honest session. It is the safest Best Telegram ticket.
- **Size is small and I would say so in the pitch.** Combot claims 480,000+ groups, and its core moderation is free. Rose and Shieldy are free. The payer is a project's community budget, and the product is the grey zone plus FAQ replies, not spam deletion.
- **Landmines.**
  - A bot token with ban rights is a credential. If it leaks, someone can ban a whole community. Scope the rights (delete, restrict, no promote) and keep the token server-side.
  - With privacy mode off, every member's message goes to your server and an LLM provider. Members did not agree to that. For a privacy-thesis fund, state the retention policy: classify, then drop.
- **Competition I found.** `Audience QA Cue` ("Live audience questions on your G2") is already in the store, so Stage Queue alone is not new. `Twitch Chat` has moderation, for Twitch only.
- **Mutation that adds a business model.** Rank the Stage queue by tips paid in Telegram Stars. Telegram's bot payments have a test environment, so this is demoable without real money. It also separates Stage from Audience QA Cue.
- **The question that sinks it.** "Rose is free and removes the obvious spam. How many grey-zone decisions does a real mod make per day, and why not make them on the phone already in their hand?" Bring a number from a real group.

### C4. Clutch / Dealflow: MUTATE, else KILL

- **Why I am cold on it.** The strategist says VC judges are the user. I am that user, and I would not hand my Telegram session to a week-old server. `Messages` is trending and an editor's pick, and `SlyOS` already sends replies with the ring.
- **Mutation.** Use a connected business bot. Telegram's docs say connecting one does not need Premium, the user chooses which chats it covers, and replies carry a "sent via bot" flag. It covers private chats only, which is all this idea needs.
- **Landmine.** An AI reply sent as me to a founder or an LP on one mistaken tap. There is no undo for a sent message that has been read.
- **The question that sinks it.** "What do you do that Messages cannot ship in a weekend?"

### C5. Odds-On and variants: KILL

- The write is a paper position. On a rubric that says "real accounts, not mocks", that is the weakest write on the list.
- Polymarket is reportedly blocked in India, so the builder cannot legally use the product they are pitching. I would ask about that in the first minute.
- Headline-to-market matching is the hard part and one wrong match ruins the video.
- Salvage: show a read-only odds line inside another product if time allows.
- **The question that sinks it.** "Can you, personally, place a real order on this today?"

### C6. Armed Stops: KILL

- A native stop order runs on the exchange with the app closed. This one only works while the app is on screen.
- The interaction (countdown card, hold fires, ignoring declines) is good. Move it into Flatten.
- **The question that sinks it.** "Why is this better than a stop-loss order?"

### C7. Chat-to-Pay / Gram Ping: MUTATE to the receive side

- **Why it stays alive.** It is the closest fit to what we fund. Telegram announced the Gram Wallet in July 2026 and opened it to a limited group around the end of August. One report (single source) has Durov claiming 700,000 self-custodial wallets created in 48 hours in November.
- **Why the send side fails.** I found no Gram Wallet developer API, and neither did the council. The signing key must live somewhere. On your server it is custody, which breaks the rules. In the phone wallet through TON Connect, the user takes out the phone, and the glasses did nothing.
- **Mutation: hold no key.** Request by voice, the bot posts a payment link in the chat, the backend watches the address, and the lens shows "paid" when it lands. Tap posts the receipt or a reminder. This is the strategist's Gram Ping version, and it is the right one.
- **Landmines.**
  - Address poisoning. If the payee address is ever read from chat text, someone in the chat can swap it. Only ever use the user's own receiving address, set once at pairing.
  - "Gram Wallet integration" is undefined until kickoff. A TON testnet watcher may not count for Track 2.
- **The question that sinks it.** "Where is the private key at the moment I hold to sign?" The receive-side version answers "there isn't one", which is why I prefer it.

### C8. Thumb: KILL

- Pressing another bot's inline button as the user needs `messages.getBotCallbackAnswer`, which is MTProto. The smallest build on the list carries the largest credential.
- A button press on a bot you own is already part of C1, C3 and C7.
- **The question that sinks it.** "So it's a Telegram client that hides the messages without buttons?"
- The grown-up version of this idea is the wildcard Leash below.

## 2. The full-account Telegram session problem

### Why it matters to this judge

- A GramJS session string is the whole account: every chat, every contact, the ability to send as the user and to log other devices out. Encrypting it at rest does not change who can use it. Your server can.
- The most common way Telegram accounts get stolen is a third-party page asking for the login code. A product whose onboarding is "enter your Telegram code on our page" trains users for that attack. A fund that says "protecting privacy" on its website will not score that well.
- Automating a user account also risks a ban of the builder's own account during judging week.

### Which ideas avoid it

| Idea | As written | Without a user session |
|---|---|---|
| C1 Flatten | Clean. The bot is the user's own DM bot. | Already clean. |
| C3 Mod Duty | Clean. Admin bot with scoped rights. | Already clean. |
| C6 Armed Stops | Clean. | Already clean. |
| C7 Gram Ping | Bot in the chat, or MTProto for DMs. | Bot added to the chat, or a business bot for DMs. |
| C4 Clutch | MTProto. | Business bot (private chats only). |
| C2 AlphaTap | MTProto for third-party channels. | Bot in groups you add it to, or forward-to-bot. Public channels also have a web preview at `t.me/s/<name>`; I have not tested scraping it and it is fragile. |
| C5 Odds-On | MTProto for news channels. | Same public-preview caveat. |
| C8 Thumb | MTProto, unavoidable. | Not possible. |

### How to tell the safety story

Use one table in the README and one slide on Demo Day: what the app can do, and what it cannot.

- **Telegram.** "We never ask for your Telegram login. The bot sees only the chats you put it in, and you remove it in two taps."
- **Money.** "The key can trade and cannot withdraw. The server rejects any order that does not reduce a position." For Gram Ping: "There is no key."
- **AI.** "The model proposes and a human hold signs. Size caps and symbol whitelists are enforced on the server, not in the prompt."
- **Data.** "Messages are classified and dropped. Nothing is stored beyond the open queue."

If a build still needs MTProto, make it single-tenant: the user's own `api_id`, on the user's own server, with the session never leaving it. Say plainly that this is a self-hosted tool and not a service. Do not present a multi-tenant session store as safe.

## 3. Wildcards the council missed

Both use only listed track apps and reuse patterns the council already validated.

### W1. Leash: hold-to-sign approvals for an AI agent that has a trading key

- **Tracks.** 4 (Claude or OpenRouter) + 2 (Hyperliquid testnet). A Telegram bot is the wake-up channel.
- **What it is.** A Claude agent runs a simple standing job on the backend, such as trimming a position when funding flips or rebalancing to a target. It can read freely. Every write becomes one card on the lens: the intent in a line, the size, and the worst case. Hold signs. Swipe declines. Hold-to-talk amends ("half size"). An ignored card dims and expires.
- **Why glasses.** An approval is a five-second, one-gesture act that arrives while you are doing something else. The catalogue has five Claude Code approval apps, which is the strongest demand signal in the store. None of them approves a money action.
- **Why it fits our thesis.** The hundred agent decks I have seen all give the agent the wallet. This gives the human the signature and the agent nothing but a proposal.
- **Buildable in 7 days.** It shares the Flatten backend. The agent is one tool-use loop with three tools. Long-press is scriptable in the simulator.
- **Weaknesses.** It is foreground-only, so the Telegram ping carries the wake-up. Spend-policy layers for agents are a crowded infrastructure story, so on its own this is a feature. The agent's job must be useful, or the demo is theatre.
- **The question that sinks it.** "If I approve everything it proposes, what did the leash add? If I don't, why run the agent?"

### W2. Handshake: a watch-only settlement witness for in-person deals

- **Tracks.** 1 (Telegram) + 2 (Gram Wallet through TON testnet, pending kickoff; Trust Wallet as a watch-only address is the fallback and is equally undefined).
- **What it is.** Two people agree a deal in a Telegram group that includes the bot. Claude extracts the terms. At the table, the lens shows the terms and watches the receiving address. When the transfer lands it shows amount, sender match and confirmation, and flags a mismatch. Tap posts the receipt to the chat and writes a ledger row.
- **Why glasses.** You are facing a counterparty with your hands occupied, and looking down at a phone at that moment is exactly what you want to avoid. Demo Day is in Dubai, where the judges will recognise the scene.
- **Safety.** It holds no key and moves no money. It reads one address.
- **Weaknesses.** The write is a receipt, which is thin for a 20% criterion. In-person OTC is licensed activity in many places, and the natural next feature is escrow, which is custody. The wedge user may not own G2 glasses.
- **The question that sinks it.** "Who is your user, and do they want a record of this deal to exist?"

W1 is the stronger of the two. W2 is better folded into Gram Ping as its in-person mode than built alone.

## 4. Final three picks

| # | Pick | Tracks | Demo Day sentence |
|---|---|---|---|
| 1 | **Flatten** (C1 + C2 input + C6 card) | 2, stretch 3 | "It reads your whole Hyperliquid account and the only thing it can ever sign is less risk." |
| 2 | **Mod Duty + Stage** (C3) | 1, Best Telegram | "Your group gets raided while you're on stage, and you ban the impersonator with one tap without looking away from the audience." |
| 3 | **Gram Ping, receive side** (C7 + W2 mode) | 1 + 2 | "Ask for money by voice in a Telegram chat and watch 'paid' appear in your eye, with no key anywhere in our system." |

- **If only one gets built, build Flatten.** It has the emptiest field, a real testnet write, and the safety line I can repeat.
- **Pick 3 is conditional.** If the kickoff briefing says a TON testnet flow does not count as Gram Wallet, drop it and build **Leash** (W1) for Tracks 4 + 2: "My agent can think all day, and it cannot spend a cent until I hold the ring."
- **I would not take a pitch meeting on** C4 with an MTProto session, C5, C6 or C8.

## What I did not verify

- The Even Realities unit figure is an analyst estimate reported by a trade site. A different third-party sheet says "10,000+ units". I used the larger one and did not see the original report.
- Hyperliquid user counts differ by metric and source. Treat "200,000 to 300,000 monthly" as a range.
- The 700,000-wallets claim comes from one article.
- Cornix and the Maestro, Unibot and Banana Gun incidents are from memory, not checked today.
- My statements on perp and copy-trading regulation are a judge's gut read, not legal advice.
- The business bot "no Premium" line is quoted from Telegram's MTProto API page. I did not test it on an account, so test it on day 1.
- Whether `t.me/s/` previews can be read reliably was not tested.

## Sources

- https://core.telegram.org/api/bots/connected-business-bots
- https://core.telegram.org/bots/payments-stars
- https://cryptobriefing.com/hyperliquid-record-daily-traders-q3-2026/
- https://cryptobriefing.com/hyperliquid-monthly-active-addresses-all-time-high/
- https://www.datawallet.com/crypto/hyperliquid-statistics
- https://cointelegraph.com/news/telegram-launch-native-self-custody-gram-wallet-for-over-1-billion-users-durov
- https://www.crowdfundinsider.com/2026/09/304524-telegram-opens-gram-wallet-to-limited-group-ahead-of-broader-userbase-rollout/
- https://tech-insider.org/telegram-700k-self-custodial-wallets-gram-falls-12-4-percent-2026/
- https://combot.org/
- https://www.metricgram.com/blog/telegram-group-management-tools-compared
- https://fashionunited.com/news/business/global-ai-glasses-shipments-reach-4-2-million-units-in-first-half-of-2026/2026092374786
