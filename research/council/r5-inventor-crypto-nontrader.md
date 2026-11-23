# R5 inventor: crypto for people who are not perp traders

Written 2026-11-22. Inputs: `HACKATHON.md`, `r4-jury.md`, `r4-innovation-premortem.md`, `catalogue.txt`, `evenhub-docs.md` (grep), earlier council files (grep), 9 web searches and 3 page reads.

Labels: **Found** = seen in a search result or page this session, not tested. **Memory** = not checked this session. Scores are my judgment.

## Verdict

- **Stake the slot on Idea 1, `Landed`**: an in-person deal check. The counterparty says "sent"; the lens says whether the right token, in the right amount, has actually arrived at your address.
- **Idea 2, `Pitch Check`**, passes the filters but only just on novelty (7) and is weaker on the write. Keep it as the alternate.
- Both share one frame, which is the pitch for the slot: **someone in front of you makes a crypto claim, and the lens checks it against the chain while your eyes stay on them.** Neither user trades perps or moderates a group.
- Four other ideas were killed (section 4).

## What I verified first

| Question | Result | Status |
|---|---|---|
| Does Trust Wallet have a token-risk API? | Yes, but not as documented REST endpoints. It ships as the Trust Wallet Agent Kit (`@trustwallet/cli`, command `twak`): a CLI, an MCP server and a local REST server (`twak serve`). The CLI reference lists a `risk` command ("token security and rug-risk"), plus `price`, `wallet portfolio`, `swap --quote-only`, `alert create`. Auth is an Access ID and HMAC secret from portal.trustwallet.com. | Found |
| Which chains? | The portal names 15, including TON, Tron, Solana, BNB Chain and Base. Whether `risk` covers TON jettons is not stated. | Found / open |
| `risk` flags and output fields, rate limits, pricing, testnet support | Not shown on any page I could load. The CLI reference page redirected. **Run `twak risk --help` in the first hour.** | Not verified |
| Trust Wallet write path without custody | "WalletConnect mode": the kit proposes a transaction and the user approves it in their own Trust Wallet. "Agent wallet mode" holds a key, so avoid it. | Found |
| Gram Wallet developer API or testnet | Still none. Coverage is consumer-only; rollout is to a limited group. Neither idea integrates it. A payer may happen to use it, because a `ton://transfer` link opens in any TON wallet. | Found |
| TON chain reads | toncenter v3 `GET /jetton/transfers` and TonAPI `GET /jetton/{jetton}/{address}/history` exist. A TonConsole post reports TonAPI testnet problems (undated), so use toncenter for testnet. | Found |
| Fake-USDT in-person fraud is real | Yes: counterfeit tokens on Tron, BSC and others, "flash USDT" tools, and in-person OTC cases (South Korean police; Bybit and imToken warnings). The standard advice is "check the contract address", which nobody does at a table. | Found |
| Prior art on glasses | Payment *sending* exists: Eaze "Nod to Pay" on Google Glass (2014), a Lightning proof of concept on Meta glasses, Alipay+ GlassPay, Lenskart UPI. I found no receiver-side verification and no stablecoin or OTC product. The Even catalogue has tickers, `Fone Protocol` (wallet balance tracker) and `G2 Fact Check` (generic claim checking). | Found |

---

## Idea 1: Landed

**Tracks 2 + 1 (Trust Wallet, Telegram Bot API).**

### Pitch
"He says he sent it. Has it landed?" You state the deal once by voice. The lens then watches your own address and shows one of four states: nothing yet, wrong token, wrong amount, landed. It never asks you to trust the other person's screen.

### User and frequency
- People who take crypto in person and are not traders: P2P cash sellers (large in India), OTC desks and brokers (Dubai property, cars, watches), freelancers and merchants paid in stablecoins, conference-goers settling a side deal or a token allocation.
- An OTC desk or P2P merchant does this several times a day. A freelancer or holder does it weekly to monthly.

### The moment
Across a table. The buyer holds up a phone with a "success" screen and wants the cash, goods or the other leg now. Looking down to open an explorer, find the transfer and compare a contract address takes a minute, breaks eye contact and is exactly the pressure the scam relies on. The session is the deal: 2 to 10 minutes, app in the foreground the whole time, then closed.

### Screen (576×288)

Waiting:
```
LANDED · TON mainnet        14:02:11 · 2s
Deal 7F3   from Arjun
EXPECT   500.00 USDT   memo 7F3
------------------------------------------
NOTHING YET            waiting 0:48
last seen in: 0.2 TON  (not this deal)

> RESEND LINK    CANCEL DEAL
```

Mismatch (the screen the video is built on):
```
LANDED · TON mainnet        14:03:40 · 1s
Deal 7F3   from Arjun
EXPECT   500.00 USDT   memo 7F3
------------------------------------------
!! NOT USDT   got 500.00 "USDT"
token EQBx…k9Qa  is not Tether EQCx…_sDs
Trust Wallet: unlisted · 3 holders · 1d old
DO NOT RELEASE
> SEND EVIDENCE   KEEP WAITING
```

Landed: `LANDED 500.00 USDT · memo ok · final · from UQAb…91c (first time)` and `> SEND RECEIPT   RELEASE LEG`.

One decision per screen, evidence instead of a score, venue time beside the age so a frozen frame is visibly old (the R4 jury's rule).

### Read → write loop
1. **Write, by voice (about 4 s):** "Request 500 USDT from Arjun." The backend creates deal `7F3`, builds a `ton://transfer` link with amount, jetton and memo, and the bot posts the link and a QR to the deal chat. The phone page shows the same QR for the buyer to scan in person.
2. **Read:** the backend polls the seller's own address. Each incoming transfer is checked on five points: recipient, jetton master against the canonical one, amount, memo, finality. Token identity comes from Trust Wallet (`risk` plus the asset listing) and a pinned allowlist of issuer contracts.
3. **Write, one tap:**
   - `SEND RECEIPT` posts a receipt with the transaction hash to the deal chat and the seller's ledger chat.
   - `SEND EVIDENCE` posts the mismatch ("token received is not Tether's contract") to the same chat. It is the polite, factual way to say no.
   - `RELEASE LEG` (stretch, for token-for-token deals): proposes the seller's outgoing transfer through WalletConnect to their own Trust Wallet on testnet. They approve on the phone. The server refuses to build it unless the incoming leg is in state `LANDED`.

### Apps and APIs
- **Trust Wallet Agent Kit** on the backend (`twak serve`, REST): `risk`, asset search, `price`. Verified to exist; flags not verified.
- **TON reads:** toncenter v3 `jetton/transfers` (mainnet and testnet). Second adapter if time allows: BNB Chain or Tron, where most real fake-USDT cases happen.
- **Telegram Bot API:** `sendPhoto` (QR), `sendMessage` with a deep link `t.me/<bot>?start=deal7F3`. A bot cannot message a stranger first, so the buyer either scans the QR on the seller's phone or opens the deep link. No user session.
- **STT:** PCM to backend to Deepgram or Whisper. The grammar is tiny (amount, token, name), so a constrained parser is enough; Claude is optional.
- **Canonical USDT jetton master on TON** (`EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs`) is from memory. Confirm it against Tether's own page before pinning it.

### Novelty and prior art: 7.5/10
- **New:** receiver-side settlement verification on any glasses (none found); a deal as a session with an expected token, amount and memo; a mismatch card that names the counterfeit contract next to the real one.
- **Repackaged:** payment watching (wallet notifications, tracker bots, CryptoBot invoices, BTCPay), `ton://` payment links, token-risk lookups (RugCheck, GoPlus, TokenSniffer bots).
- **Honest limit:** a wallet push notification already tells you something arrived, and good wallets hide unverified tokens. The new part is the comparison against what was agreed, shown where the counterparty cannot influence it.
- **Likely competing entries:** several Trust Wallet portfolio HUDs. I would expect none on the receiving side of a deal.

### Safety story
- **Read-only on chain.** The app watches a public address. It holds no key and no funds, and cannot move anything.
- **It can only say "not yet".** Every failure (API down, stale data, ambiguous token) resolves to `NOTHING YET` or `UNVERIFIED`, never to `LANDED`. This is the same shape as Guard's "can only sign less risk", and it should be a test file.
- `LANDED` requires finality on the chain's own terms, not a pending or mempool sighting.
- No address is typed or spoken; the watched address comes from pairing.
- The fake-token demo uses a look-alike jetton minted on **testnet** and labelled as a demo. Do not mint a counterfeit on mainnet.
- Wording: "what the chain shows", not "safe to release". Not financial advice.

### Biggest risk
**A juror says the write is only a Telegram message.** The request and the receipt are real and fast, but they are not a write to a wallet. Mitigations, in order: lead with the voice request (it is the "short phrase" the rubric names), build `RELEASE LEG` through Trust Wallet WalletConnect by day 4, and enter Track 2 with Track 1 as the connected flow. Second risk: `twak risk` may not cover TON jettons, in which case Trust Wallet's role on TON shrinks to asset listing and price, and the BNB Chain adapter becomes necessary, not optional.

### Day-1 spikes
1. `twak risk` on a TON jetton, a BSC token and a known scam token: fields, latency, limits.
2. toncenter: time from a 1 USDT transfer to its appearance in `jetton/transfers`. Target under 10 s.
3. Trust Wallet with WalletConnect on a testnet (for `RELEASE LEG`). If it fails, cut the stretch.
4. Reachability of Trust Wallet and TON endpoints from the builder's ISP; host the backend abroad regardless.

### Filter check
| Filter | Result |
|---|---|
| 1. Different user | Pass. Seller or payee in a deal. |
| 2. Foreground-only | Pass. The deal is the session. |
| 3. Banned surfaces | Pass. Bot API only; no Gram Wallet integration. |
| 4. Real write, no custody | Pass, with the caveat above. |
| 5. Simulator | Pass. Mic, tap, swipe. No hold needed. |
| 6. 5.5 days solo | Pass. One chain adapter, one bot, four screens. |
| 7. Novelty ≥ 7 | Pass at 7.5. |

### Self-score
| Usefulness /25 | Read & write /20 | Technical /20 | UX /15 | Business & safety /20 | Total |
|---|---|---|---|---|---|
| 20 | 14 (16 with `RELEASE LEG`) | 16 | 13 | 16 | **79 (81)** |

---

## Idea 2: Pitch Check

**Tracks 2 + 4 (Trust Wallet, Claude), optional Telegram.**

### Pitch
Someone at a conference tells you about a token: "audited, 40,000 holders, listing next week." You repeat the name. The lens shows what the chain says next to what they said, and one question worth asking.

### User and frequency
Holders, angels, VC associates, builders and conference-goers who get pitched tokens in person. Ten or more times a day in a conference week (Token2049, Devcon, Daos Hub evenings); weekly otherwise. Two of the five likely jurors are this user.

### The moment
Mid-conversation, standing, a drink in one hand. Pulling out a phone to look up a token while someone is talking to you is rude and slow, and by the time you check that evening you have forgotten which of three look-alike tickers they meant.

### Screen (576×288)
```
PITCH CHECK · ZENT on Base      16:20:05
1 of 3 tokens named ZENT   (swipe)
------------------------------------------
SAID   40k holders   | FOUND  2,113
SAID   audited       | FOUND  mint open
SAID   listing soon  | FOUND  no CEX today
top 10 wallets hold 81% · 19 days old
ASK: "Who controls the mint key?"
> LOG   WATCH   NEXT TOKEN
```

### Read → write loop
1. **Read:** tap, then say the name yourself ("ZENT, on Base"). Asset search returns candidates; swipe to the right one. `twak risk`, price and holder data fill the FOUND column. If you opt in to listen mode, Claude extracts the pitcher's claims for the SAID column; otherwise you say them ("claims forty thousand holders, audited").
2. **Write, one tap:**
   - `LOG`: Claude drafts a three-line note (token, mismatches, your spoken verdict) and the bot posts it to your deal-flow group or your own chat.
   - `WATCH`: creates a price alert through `twak alert create`, and records a paper entry at the current price so you can see later whether the pitch was right.

### Apps and APIs
- Trust Wallet Agent Kit: asset search, `risk`, `price`, `alert create`. Exists; `alert` delivery and `risk` fields not verified.
- Claude for claim extraction and the note draft. Telegram Bot API for `LOG`.
- Holder count and concentration may need a second source (an explorer API) if `risk` does not return them.

### Novelty and prior art: 7/10
- **New:** claims against chain data in a live conversation; look-alike ticker disambiguation as the first step; a paper record of every pitch.
- **Repackaged:** token scanners (TokenGuard, Quick Intel, RugCheck and many paste-a-contract Telegram bots), and live claim checking on the lens (`G2 Fact Check`, `Sayvi`, `Logic Lens` are in the store).
- A juror could fairly call it "G2 Fact Check plus a token scanner". The SAID/FOUND table is what answers that.

### Safety story
- Read-only plus a note and an alert. No funds, no orders.
- **Privacy, for a privacy-focused sponsor:** the default is push-to-talk with your own voice. Listen mode is opt-in, streams audio to STT without storing it, and keeps only the extracted claims.
- Evidence, not a verdict: the lens never says "scam" or "buy". Unknown fields show `not found`, never a guess.

### Biggest risk
**Speech recognition on made-up token names.** "ZENT" may come back as "sent" or "Zen". The candidate list and swipe step absorb some of this, but a miss on camera sinks the demo. The write is also the weakest of the two ideas: a note and an alert.

### Filter check
Passes 1 to 6. Filter 7 passes at exactly 7, which is why this is the alternate. Filter 4 passes on the note and alert; there is no testnet transaction.

### Self-score
| Usefulness /25 | Read & write /20 | Technical /20 | UX /15 | Business & safety /20 | Total |
|---|---|---|---|---|---|
| 19 | 13 | 14 | 12 | 14 | **72** |

---

## 3. Which one

**`Landed`.**
- The harm is concrete and the check is deterministic. A contract either matches the issuer's or it does not; no model has to be right on camera.
- The video is one cut: a fake "USDT" arrives and the lens says `NOT USDT`; a real one arrives and it says `LANDED`; a receipt appears in Telegram. Three states, under 90 seconds.
- It fits the organisers: TON as first chain, Telegram for the request and receipt, Dubai OTC as the story for Daos Hub.
- It reuses the shared core (pairing, card states, venue-time header) and needs no hold gesture.

`Pitch Check` is the better fit for the two VC jurors as people, and worse on everything that can be measured.

## 4. Ideas I killed

| Idea | Why |
|---|---|
| **Second Look**: a WalletConnect proxy that shows a simulated transaction on the lens before forwarding it to Trust Wallet | Signing happens at a desk with the phone in hand, and Trust Wallet already has its own security scanner on the signing screen. Two WalletConnect sessions plus simulation is a full week. Novelty about 6.5. |
| **Revoke Round**: step through risky token approvals and queue revokes | revoke.cash and in-wallet tools exist; every revoke still needs a phone signature. Weak reason for glasses. Novelty about 5. |
| **Pause Guardian**: a builder's one-hold `pause()` on their own contract | Uses none of the listed apps, and it is used a few times a year. |
| **Voice DCA or rebalance on Bybit demo** for holders | It is a trading HUD with a different label. Fails filter 1 in spirit and novelty outright. |
| **Gram Ping** | Still no Gram Wallet developer surface (checked again today). |

## Sources

- Trust Wallet developer portal: https://portal.trustwallet.com
- Trust Wallet Agent Kit announcement: https://trustwallet.com/blog/announcements/introducing-the-trust-wallet-agent-kit-twak-your-ai-agent-can-now-act-on-crypto
- Agent Kit CLI reference (redirected when fetched; summary from search): https://developer.trustwallet.com/developer/agent-sdk/cli-reference
- Agent skills repo: https://github.com/trustwallet/tw-agent-skills
- Gram Wallet coverage: https://coinmarketcap.com/academy/article/telegram-ton-gram-wallet-what-we-know-so-far · https://www.crowdfundinsider.com/?p=304524
- toncenter jetton transfers: https://docs.ton.org/api/v3/jettons/get-jetton-transfers
- TonAPI jettons: https://docs.tonapi.io/tonapi/rest-api/jettons
- Fake USDT and in-person OTC fraud: https://www.cryptotimes.io/learn/fake-usdt-what-it-is-how-to-detect-it · https://web3.bitget.com/academy/identifying-offline-usdt-trading-scams · https://cryptonews.com/news/south-korean-police-launch-international-manhunt-for-otc-usdt-thieves/ · https://www.bybit.com/en/learn/bybit-p2p-guide/how-to-avoid-p2p-crypto-scams-fraud
- Glasses payments prior art: https://techcrunch.com/?p=1003297 (Eaze, 2014) · https://stacker.news/items/1503044 (Lightning on Meta glasses) · https://www.alipayplus.com/ph/glasspay
- Token scanner bots: https://docs.quickintel.io/developer-integration/discord-tg-bots/get-started-guides/read-results-of-quick-intel-scan-telegram · https://discordbotlist.com/bots/tokenguard/upvote
