# R3 build spec: Guard (Position Guard + Walk-Away)

Written 2026-11-22, the day before kickoff. Inputs: the R2 shortlist and four R2 critics, `HACKATHON.md`, `research/evenhub-docs.md`, and the web and API checks listed in section 1.

**One sentence.** Guard reads your Hyperliquid account and can only ever sign less risk: one hold as you stand up puts an exchange-native stop on every unprotected position, so the venue watches while the app is closed.

**Tracks.** Track 2 (Hyperliquid testnet). Telegram bot as the out-of-app channel. Track 3 (Bybit demo) only as a timeboxed stretch.

**Labels used below.** **Checked** = read on the vendor's page or returned by the live API today. **Unverified** = not confirmed today; a day-1 spike covers it.

---

## 1. Verification

### 1.1 What changed the design

| # | Finding | Status | Design consequence |
|---|---|---|---|
| 1 | Trigger orders are a normal `order` action with `t: {trigger: {isMarket, triggerPx, tpsl}}`. The official Python SDK example `basic_tpsl.py` places a reduce-only stop-market against the testnet URL. | Checked | Walk-Away is buildable with the same signer as a close. No new API surface. |
| 2 | Hyperliquid's error page lists "a non-reduce-only TP/SL order" as a payload that is rejected in pre-validation. | Checked | The venue itself refuses a TP/SL that is not reduce-only. This is a second safety layer behind the server's own check, and worth one line in the README. |
| 3 | Pre-validation errors return **one** error for a whole batch, not one per order. | Checked | Send one action per position, not one batch. Each line on the lens gets its own receipt, and one bad price cannot block the other stops. |
| 4 | The exact request for a whole-position stop under `"positionTpsl"` is not documented. The docs say a position TP/SL "will have a size equal to the entire position by default" and a specified size is fixed. One third-party stream page shows such orders reporting `sz "0.0"`. | Unverified | Spike S1 tests `s: "0"` and `s: <position size>` with `grouping: "positionTpsl"`. The fallback is `grouping: "na"` with a fixed size. The audit screen never trusts the grouping: it recomputes coverage from open orders every time. |
| 5 | TP/SL triggers on **mark price**, and a stop-market has a fixed **10% slippage tolerance**. | Checked | "Worst case" is labelled "to stops", never "guaranteed". On a thin testnet book a stop can fill well past its trigger. |
| 6 | `BadTriggerPx` ("Invalid TP/SL price") exists. | Checked | A stop must sit on the loss side of mark. Stop-to-breakeven is offered only when the position is in profit; otherwise the item is shown dim as `BE n/a`. |
| 7 | WebSocket subscriptions `clearinghouseState`, `openOrders`, `orderUpdates`, `userEvents` and `activeAssetCtx` exist. `allMids` is marked deprecated. | Checked | Live state comes from the socket; REST polling is the fallback. `clearinghouseState` carries a venue `time`, which is the source for the data age on the lens. |
| 8 | Testnet and mainnet prices differ today: BTC 59,831 vs 59,208.5 (about 1.05%), ETH 1,676.75 vs 1,671.75 (0.3%), SOL 68.971 vs 69.4185 (0.65%). | Checked (live API) | Every level is derived from the venue's own mark, as a percentage. No spoken absolute prices. This also removes the "fifteen/fifty" speech problem. Bybit demo prices will not match Hyperliquid testnet, so the two venues never share a level. |
| 9 | Minimum order value is $10. A third-party guide says the only exception is a reduce-only order that exactly closes the position. | Checked (rule) / Unverified (exception) | `HALF` is hidden when half the position is under $10; only `ALL` is offered. Demo positions are seeded at $2,000+ notional. |
| 10 | The simulator's automation API has exactly seven actions: `up`, `down`, `click`, `double_click`, `long_press`, `long_press_release`, `context_menu`. There is no audio injection; audio comes from a real input device (`--aid`). | Checked (docs) | The demo script drives every gesture. For the voice shot the script holds the press while the builder speaks into the mic. |
| 11 | An account can have 1 unnamed and up to 3 named agent wallets. A named agent can carry `valid_until <timestamp>`, up to 180 days. | Checked | The demo agent is named `guard valid_until <kickoff + 14 days>`. "The key expires on its own" goes in the safety table. |

### 1.2 Trigger orders through an agent wallet

- **Order schema (Checked).** `POST /exchange` with `action`, `nonce`, `signature`. Order keys: `a` asset index, `b` isBuy, `p` price, `s` size, `r` reduceOnly, `t` type, optional `c` cloid. `t` is either `{"limit": {"tif": "Alo" | "Ioc" | "Gtc"}}` or `{"trigger": {"isMarket": bool, "triggerPx": string, "tpsl": "tp" | "sl"}}`. `grouping` is `"na"`, `"normalTpsl"` or `"positionTpsl"`.
- **Agent permissions (Checked).** The official SDK's `basic_agent.py` says: "The agent does not have permission to transfer or withdraw funds." The nonces page says API wallets are "only used to sign". Info queries must use the **master** address; querying with the agent address returns an empty result.
- **Trigger orders signed by an agent (Unverified, low risk).** No page restricts which `order` types an agent may sign, and the SDK examples use the same exchange client for both. Spike S1 confirms it on testnet.

Stop for a 2.40 ETH long, mark 1,676.8, 2% stop (ETH is asset 4 on testnet today; resolve it from `meta` at boot, never hardcode):

```json
{
  "action": {
    "type": "order",
    "orders": [{
      "a": 4,
      "b": false,
      "p": "1479",
      "s": "2.4",
      "r": true,
      "t": { "trigger": { "isMarket": true, "triggerPx": "1643.3", "tpsl": "sl" } }
    }],
    "grouping": "positionTpsl"
  },
  "nonce": 1795335376600,
  "signature": { "r": "0x…", "s": "0x…", "v": 27 }
}
```

- `p` is the worst acceptable price: trigger × 0.90 for a sell, × 1.10 for a buy, then rounded. Whether the venue ignores `p` on `isMarket: true` is Unverified; sending the 10% bound is correct either way.
- Key order matters for the msgpack hash. `@nktkas/hyperliquid` handles the hashing and signing (`HttpTransport({ isTestnet: true })`).
- Trailing zeros are stripped before signing ("1479", not "1479.0").

Close half of the same position (reduce-only IOC, 2% slippage bound):

```json
{ "a": 4, "b": false, "p": "1643.3", "s": "1.2", "r": true, "t": { "limit": { "tif": "Ioc" } } }
```

with `"grouping": "na"`.

Response statuses per order: `resting` (with `oid`), `filled` (`totalSz`, `avgPx`, `oid`) or `error`. The undo of a stop is `{"type": "cancel", "cancels": [{"a": 4, "o": <oid>}]}`.

### 1.3 Rate limits

All Checked on the rate-limits page. The page does not mention testnet, so "testnet has the same limits" is **Unverified**; read `userRateLimit` on day 1.

| Limit | Value | Guard's use |
|---|---|---|
| REST weight per IP | 1,200 per minute | Under 150 per minute in the worst case (table below) |
| Exchange action weight | 1 + floor(batch / 40) | 1 per action |
| Info weight 2 | `clearinghouseState`, `l2Book`, `allMids`, `orderStatus` | Fallback poll every 2 s = 60 per minute |
| Info weight 20 | Everything else, which includes `frontendOpenOrders` and `meta` | Fallback poll every 15 s = 80 per minute; `meta` once at boot |
| WebSocket | 10 connections, 1,000 subscriptions, 10 unique users across user subscriptions | One connection; one user per paired account. **Ten users per IP is the multi-tenant ceiling**; note it under business risks |
| Address-based actions | 10,000 initial buffer, plus 1 per 1 USDC traded; when exhausted, 1 action per 10 seconds | A session uses under 50 actions. A batch of n orders counts as n here |
| Open orders | 1,000 by default; above that, reduce-only and trigger orders are rejected | Not reachable |
| `scheduleCancel` | 10 per day | Not used. It cancels all open orders, which would remove the stops |

### 1.4 Liquidation distance

- **Primary method (Checked fields).** `clearinghouseState.assetPositions[].position.liquidationPx` is the venue's own number. Distance = `|markPx − liquidationPx| / markPx`, with `markPx` from `activeAssetCtx`. Liquidations run on mark price, so never use mid. `liquidationPx` can be null (no liquidation price at the current margin); show `liq —` at level 1.
- **Cross-check formula (Checked).** `liq_price = price − side × margin_available / position_size / (1 − l × side)`, where `l = 1 / MAINTENANCE_LEVERAGE`, `side` is 1 for long and −1 for short, and `margin_available` is `account_value − maintenance_margin_required` for cross or `isolated_margin − maintenance_margin_required` for isolated. Maintenance margin is half the initial margin at the asset's maximum leverage. With margin tiers, the tier at the liquidation price applies. A unit test compares this with `liquidationPx`; the lens shows the venue's value.
- **Cross margin caveat.** A cross position's liquidation price moves when any other position moves, so it is recomputed on every `clearinghouseState` push.
- **Testnet detail (Checked).** Partial liquidation applies above 10k USDC on testnet (100k on mainnet). Keep demo positions under 10k.

Worst-case number on the audit screen:

| Position state | Counted as |
|---|---|
| Has a stop on the loss side | `abs(szi) × abs(markPx − stopPx)` |
| Has a stop at or beyond breakeven | 0 |
| No stop, isolated | `marginUsed` |
| No stop, cross | `crossMarginSummary.accountValue`, counted once for all cross positions |

### 1.5 Tick, lot and minimum size

All Checked on the tick-and-lot-size page and against today's testnet `meta`.

- **Price.** At most 5 significant figures **and** at most `6 − szDecimals` decimal places (perps). Integer prices are always valid.
- **Size.** Rounded to `szDecimals`. Round **down** for closes so a close never exceeds the position.
- **Today's testnet `szDecimals`.** BTC 5, ETH 4, SOL 2. Read from `meta` at boot.
- **Reference rounding.** The official SDK uses `round(float(f"{px:.5g}"), 6 − szDecimals)`. Port that one line and unit-test it with the docs' examples (`1234.5` valid, `1234.56` invalid, `0.001234` valid, `0.0012345` invalid).
- **Errors to map to lens text.** `Tick`, `MinTradeNtl`, `ReduceOnly`, `BadTriggerPx`, `IocCancel`, `MarketOrderNoLiquidity`. Each gets a line of at most 40 characters.

### 1.6 Sources

- Exchange endpoint (order schema, grouping, agents, `valid_until`, cancel): https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/exchange-endpoint
- Official SDK TP/SL example: https://github.com/hyperliquid-dex/hyperliquid-python-sdk/blob/master/examples/basic_tpsl.py
- Official SDK agent example: https://github.com/hyperliquid-dex/hyperliquid-python-sdk/blob/master/examples/basic_agent.py
- Official SDK wire format and rounding: https://github.com/hyperliquid-dex/hyperliquid-python-sdk/blob/master/hyperliquid/utils/signing.py and `hyperliquid/exchange.py` in the same repo
- Nonces and API wallets: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/nonces-and-api-wallets
- Rate limits: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/rate-limits-and-user-limits
- Tick and lot size: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/tick-and-lot-size
- Error responses: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/error-responses
- Liquidations: https://hyperliquid.gitbook.io/hyperliquid-docs/trading/liquidations
- TP/SL behaviour: https://hyperliquid.gitbook.io/hyperliquid-docs/trading/take-profit-and-stop-loss-orders-tp-sl
- Info endpoint (`frontendOpenOrders`, `userRateLimit`, order statuses): https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint
- Perpetuals info (`clearinghouseState`, `meta`): https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/info-endpoint/perpetuals
- WebSocket subscriptions: https://hyperliquid.gitbook.io/hyperliquid-docs/for-developers/api/websocket/subscriptions
- `@nktkas/hyperliquid` order schema (grouping descriptions): https://app.unpkg.com/@nktkas/hyperliquid@0.33.1/files/esm/api/exchange/_methods/order.js
- $10 minimum exception (third party): https://docs.chainstack.com/docs/hyperliquid-order-precision
- Position TP/SL reporting `sz "0.0"` (third party): https://www.quicknode.com/docs/hyperliquid/datasets/tpsl-updates
- Live calls today: `POST https://api.hyperliquid-testnet.xyz/info` with `meta`, `allMids`, `clearinghouseState`; `POST https://api.hyperliquid.xyz/info` with `allMids`
- Simulator automation and device rules: `research/evenhub-docs.md` (pages `test/simulator`, `build/device-apis`, `build/display`, `build/background-lifecycle`)

---

## 2. Screens

### 2.1 Rules for every screen

- **Canvas.** 576×288, at most 9 lines of about 42 characters. The font is proportional, so the columns below will drift; spike S4 renders each screen and counts.
- **Containers.** At most 7 text containers per page (the limit is 8). One row per container where brightness differs. The action row is the only container with `isEventCapture: 1`.
- **Updates.** `textContainerUpgrade` for numbers, the hold bar and brightness, debounced to 150 ms. `rebuildPageContainer` only when the screen changes.
- **Data age.** The header's right edge always shows `live 1s`, `STALE 14s` or `OFFLINE 0:42`. Age is server time minus the venue's `time` on the last `clearinghouseState`, and the client keeps counting when the socket is silent.
- **Brightness (levels 1–4; level 0 is never used).** Liquidation distance over 10% = level 1, 5–10% = 2, 2–5% = 3, under 2% = 4. `NO STOP` is always level 4. Anything stale drops to level 1.
- **`testnet`** is in every header.
- **Glyphs.** `━ █ ░` must exist in the firmware font; spike S4 checks. The ASCII fallbacks are `=`, `#` and `.`.

### 2.2 Gesture grammar (the council's, unchanged)

| Gesture | Meaning |
|---|---|
| Swipe up / down | Move the `>` cursor left / right along the action row, wrapping |
| Tap | Do the highlighted action if it is reversible. On a `━` item a tap does nothing except flash the hint `hold to do` |
| Hold 1.5 s | Do the highlighted `━` action. A bar fills; releasing early cancels and says `cancelled` |
| Hold on `SAY…` | Talk. Release ends the utterance |
| Double-tap | System exit (`shutDownPageContainer(1)`) on every page. Every page is a root page; there is no back stack |

Tap never arms a hold, and no screen asks for a hold straight after a tap. The contextual menu holds three non-money items only: `Stop size 1% / 2% / 3%` (cycles), `Pause tripwires 10m`, `Switch venue`.

Which actions are holds:

| Action | Gesture | Why |
|---|---|---|
| `━PROTECT ALL` | Hold | Bulk |
| `━HALF`, `━ALL`, `━CLOSE HALF`, `━CLOSE ALL` | Hold | A close cannot be undone |
| `━STOP 2%` on the decision card | Hold | Sits beside closes; one rule per row is easier to learn |
| `STOP>BE`, `UNDO`, `NEXT`, `HUD`, `OK`, `RETRY`, `CANCEL`, `LET STOP WORK` | Tap | Reversible or no money moves |

### 2.3 Cold open

The server picks the screen. The client renders what it is told and has no home page.

| Priority | State | Screen |
|---|---|---|
| 1 | Not paired | Pairing code |
| 2 | Backend unreachable | Offline (2.10) |
| 3 | A stop filled or a liquidation happened since the last session | While Away (2.11) |
| 4 | A position is in danger: liquidation distance under twice the user's stop size, so a normal stop no longer fits | Decision card (2.4), worst position first |
| 5 | At least one position has no stop | Walk-Away audit (2.5), cursor on `━PROTECT ALL` |
| 6 | Everything has a stop | HUD (2.7), dim |
| 7 | No positions | `FLAT · nothing to guard · checked 2s ago` at level 1 |

### 2.4 Cold-open decision card

```
+------------------------------------------+
| ETH LONG 10x   testnet          live 1s  |  hdr   lvl 1
| 3.1% from liquidation                    |  big   lvl 4
| mark 1,623.1     liq 1,572.8             |  px    lvl 3
| PnL -$161        NO STOP                 |  pnl   lvl 3
| > ━CLOSE HALF  ━CLOSE ALL  ━STOP 1.5%    |  act   lvl 4, capture
|   NEXT   SAY…                            |
| swipe choose · hold 1.5s · 1 of 2 at risk|  hint  lvl 1
+------------------------------------------+
```

- The cursor starts on `━CLOSE HALF`. The stop item shows the clamped size (half the liquidation distance) when 2% does not fit.
- Hold on a `━` item runs it and shows the receipt (2.8). Tap on `NEXT` shows the next position at risk, or the audit when none is left.

### 2.5 Walk-Away audit

```
+------------------------------------------+
| LEAVING?  3 positions  testnet  live 1s  |  hdr   lvl 1
| ETH long 10x     NO STOP     liq 6.2%    |  row1  lvl 4
| BTC long 3x      NO STOP     liq 28%     |  row2  lvl 4
| SOL short 5x     stop ok     risk $40    |  row3  lvl 1
| Worst case now   -$1,240  (liquidation)  |  sum   lvl 3
| After protect    -$180    (2% stops)     |
| > ━PROTECT ALL     HUD     SAY…          |  act   lvl 4, capture
| hold 1.5s: 2 stops · cancel 1 entry order|  hint  lvl 1
+------------------------------------------+
```

- Rows are sorted by risk. With more than three positions the third row reads `+2 more, 1 without stop`.
- `━PROTECT ALL` places one reduce-only stop-market per unprotected position at the user's stop size from current mark, and cancels resting orders that are not reduce-only (they could add exposure while the user is away). The hint states the exact counts before the hold.
- Tap on `HUD` opens 2.7. Hold on `SAY…` opens 2.9.

During the hold, the action and hint rows become:

```
| PLACE 2 STOPS · CANCEL 1 ORDER           |
| HOLD ━━━━━━━━━━━─────── release = cancel |
```

After it completes, each row updates as its order is acknowledged:

```
+------------------------------------------+
| PROTECTED  testnet              live 1s  |
| ETH long 10x    stop 1,643.3   risk $80  |
| BTC long 3x     stop 58,634    risk $60  |
| SOL short 5x    stop ok        risk $40  |
| Worst case now  -$180  (to stops)        |
| The exchange is watching. Safe to close. |
| > UNDO 5s     HUD                        |
| double-tap to exit · Telegram will ping  |
+------------------------------------------+
```

- Tap on `UNDO` within 5 seconds cancels only the stops this action placed (by `oid`). The row dims from level 4 to 1 and then becomes `HUD`.
- A row that failed reads `ETH  stop FAILED: price moved` at level 4, and the action row offers `━RETRY ETH`.

### 2.6 Pairing

```
+------------------------------------------+
| GUARD   testnet only          not paired |
| Code   K7M-2QX                           |
| Telegram: send  /pair K7M-2QX            |
| to @<bot name>                           |
| waiting…                                 |
+------------------------------------------+
```

No gestures except double-tap. The screen changes by itself when the backend sees the code. The pairing token is saved with `setLocalStorage`, so a suspended WebView resumes without re-pairing.

### 2.7 HUD (secondary)

```
+------------------------------------------+
| GUARD  HL testnet   1 of 3      live 1s  |  hdr   lvl 1
| ETH  LONG 10x     2.40 @ 1,690.0         |  pos   lvl 2
| PnL  -$32  (-0.8%)     mark 1,676.8      |  pnl   lvl 2
| LIQ  6.2% away         STOP 1,643.3      |  liq   lvl 2
| ████████████████░░░░░░░░░░               |  bar   lvl 2
| > ━HALF  ━ALL  STOP>BE  NEXT  SAY…       |  act   lvl 4, capture
| swipe choose · tap or hold               |  hint  lvl 1
+------------------------------------------+
```

- The bar is distance to liquidation on a 0–20% scale. Rows `pos` to `bar` share the brightness level set by liquidation distance.
- Tap on `STOP>BE` places the new stop at entry first and then cancels the old one, so the position is never unprotected. Undo line for 5 seconds. It is shown as `BE n/a` when the position is not in profit.
- Tap on `NEXT` shows the next position.

### 2.8 Confirm, receipt and undo

Holding on `━ALL` in the HUD:

```
| CLOSE ALL  2.40 ETH  ≈ -$32  reduce-only |
| HOLD ━━━━━━━━━━━─────── release = cancel |
```

Receipt (replaces the action and hint rows for 5 seconds, then the screen re-resolves from 2.3):

```
| CLOSED 2.40 ETH @ 1,676.2 · real. -$33   |
| stop cancelled by exchange · 2 left      |
```

- A partial fill reads `CLOSED 1.90 of 2.40 · ━RETRY REST`.
- A close has no undo. Only stops have an undo line: `STOP 1,690.0 placed · tap UNDO 5s`.
- A release before 1.5 s reads `cancelled · nothing sent`.

### 2.9 Voice read-back

While holding on `SAY…`:

```
| LISTENING   release to finish            |
| ████████░░░░                             |
```

After release:

```
+------------------------------------------+
| HEARD  "close half eth"         live 1s  |
| CLOSE HALF ETH                           |
| 1.20 of 2.40    ≈ -$16    reduce-only    |
| > ━DO IT     CANCEL                      |
| hold 1.5s to do · expires in 15s         |
+------------------------------------------+
```

- Voice never executes. It only builds this card, which then needs its own hold. An ignored card dims over 15 seconds and expires.
- Closed grammar, no numbers: `protect` / `protect all`; `close half <coin>`; `close all <coin>` / `flatten <coin>`; `flatten` (everything); `stop to breakeven <coin>`; `status`. `<coin>` must be a coin with an open position.
- Anything else: `HEARD "…"  ·  not a Guard command` at level 2, back to the previous screen after 3 seconds.

### 2.10 Stale and offline

Venue data is old but the backend is reachable:

```
+------------------------------------------+
| GUARD  HL testnet              STALE 14s |  lvl 4
| ETH  LONG 10x     2.40 @ 1,690.0         |  lvl 1
| PnL  -$32  (-0.8%)     mark 1,676.8      |  lvl 1
| LIQ  6.2% away         STOP 1,643.3      |  lvl 1
| numbers are 14s old                      |  lvl 3
| > RETRY   ━ALL   ━HALF                   |  capture
| holds re-check the exchange before acting|  lvl 1
+------------------------------------------+
```

Backend unreachable (the WebView was suspended or the network dropped):

```
+------------------------------------------+
| GUARD                       OFFLINE 0:42 |
| Can't reach the Guard server.            |
| Last data 13:05:12. Not live.            |
| Stops already on the exchange still work.|
| Telegram:  /status   /flatten            |
| > RETRY                                  |
+------------------------------------------+
```

- "Stale" starts at 5 seconds. The header is the only bright line.
- Holds stay enabled when stale because the server refetches state before it builds any order, and refuses if it cannot.
- Offline shows no numbers that could be read as live. `RETRY` is the only action.

### 2.11 Tripwire card

A tripwire is an early-exit offer that fires only while the app is open. The stop is the guarantee; the tripwire is the choice to leave before it. One is set automatically halfway between the mark at protect time and the stop. The Telegram command `/wire ETH 0.5` sets one by percentage.

```
+------------------------------------------+
| TRIPWIRE  ETH  halfway to your stop      |  lvl 4, border on
| mark 1,659.9    stop 1,643.3    live 1s  |  lvl 3
| PnL -$72        liq 5.2% away            |  lvl 3
| > ━CLOSE HALF  ━CLOSE ALL  LET STOP WORK |  capture
| expires in 20s ━━━━━━━━━━──────          |  lvl 2
| ignore = nothing sent, stop stays        |  lvl 1
+------------------------------------------+
```

- The cursor starts on `━CLOSE HALF`. Tap on `LET STOP WORK` dismisses it.
- Ignoring it does nothing: at 0 seconds the card dims and the previous screen returns. No order is ever sent by a timer.
- When the app is closed, the same crossing sends a Telegram message instead.

### 2.12 While Away

```
+------------------------------------------+
| WHILE AWAY  42 min   testnet    live 1s  |
| SOL stop filled 13:41 @ 70.97    -$40    |  lvl 4
| ETH, BTC: stops live, no fills           |  lvl 2
| Worst case now  -$140  (to stops)        |  lvl 3
| > OK     HUD                             |
+------------------------------------------+
```

Built from `userEvents` and `orderUpdates` stored by the backend since the device was last seen. Tap on `OK` marks it seen.

---

## 3. Architecture

### 3.1 Modules

```
G2 lens ⇄ BLE ⇄ Even app WebView (client)  ⇄ wss ⇄  Guard server  ⇄  Hyperliquid testnet (REST + WS)
                                                         ⇅                ⇅ (stretch) Bybit demo
                                                    Telegram bot      Groq STT
```

**Client (Vite + TS, in the WebView).** Holds no keys and makes no third-party calls. `app.json` whitelists one origin.

| Module | Job |
|---|---|
| `bridge.ts` | Wraps the Even SDK: create, rebuild, upgrade, events, double-tap exit |
| `screens/*.ts` | Pure functions from a server `ViewModel` to containers. No business logic |
| `cursor.ts` | Action-row cursor, tap vs hold routing |
| `hold.ts` | Hold-to-sign: bar on `LONG_PRESS_EVENT`, cancel on early `LONG_PRESS_RELEASE_EVENT`, commit at 1.5 s |
| `talk.ts` | Hold-to-talk: `audioControl(true)` on press, buffer PCM, one WAV POST on release |
| `link.ts` | WebSocket to the server, reconnect, age counter, pairing token in local storage |

**Server (Node 22.12+, Fastify, SQLite, one process).**

| Module | Job |
|---|---|
| `venue/hyperliquid.ts` | State from WS (`clearinghouseState`, `openOrders`, `orderUpdates`, `userEvents`, `activeAssetCtx`), REST fallback, rounding, order building. Implements `Venue { state(), placeStop(), close(), cancel() }` |
| `venue/bybit.ts` | Stretch. Same interface on `api-demo.bybit.com` (`position/list`, `position/trading-stop`, `order/create`) |
| `risk.ts` | Coverage per position, liquidation distance, worst case, danger flag, tripwire levels |
| `resolver.ts` | The cold-open table (2.3): state → one `ViewModel` |
| `intents.ts` | Prepare and commit, the safety table below |
| `gate.ts` | The single function that signs and sends. Every order and cancel passes through it |
| `voice.ts` | WAV → Groq `whisper-large-v3-turbo` → regex grammar → intent. No LLM in the parse |
| `bot.ts` | grammY on long polling: `/pair`, `/status`, `/protect`, `/flatten`, `/wire`, alerts |
| `store.ts` | SQLite: devices, pairings, intents, events since last seen, an audit log of every signed action |

A separate dev script, `scripts/seed.ts`, opens the demo positions. It is not imported by the server, so the server process contains no code that can open or increase a position. The README says so.

### 3.2 Data flow for one hold

1. `LONG_PRESS_EVENT` → the client sends `prepare {action, coin}`.
2. The server refetches venue state, builds the exact orders, stores an intent (10-second lifetime, single use) and returns `{intentId, summary}`. The client shows the summary and starts the bar.
3. At 1.5 s the client sends `commit {intentId}`. An early release sends `abort`.
4. The server checks the safety table, refetches state again, signs through `gate.ts`, and streams one receipt per order.
5. The venue's `orderUpdates` confirms; the resolver emits the next `ViewModel`.

The Telegram path uses the same `prepare` and `commit`, with an inline `Confirm` button in place of the hold.

### 3.3 Safety enforcement table

What the server refuses, wherever the request came from (lens, voice, Telegram or a bug).

| # | Rule | Enforced in |
|---|---|---|
| 1 | Refuse to start unless the venue URL is `api.hyperliquid-testnet.xyz` (or `api-demo.bybit.com`) | Boot check |
| 2 | Only two action types are ever signed: `order` and `cancel`. No transfer, withdraw, leverage change, agent approval or builder approval exists in the code | `gate.ts` whitelist |
| 3 | Every order has `r: true`. There is no parameter to set it false | `gate.ts` assertion |
| 4 | The order's side must oppose the live position's sign, and its size must be at most `abs(szi)` from state fetched within the last 3 seconds | `gate.ts` |
| 5 | The coin must have an open position | `intents.ts` |
| 6 | A stop's trigger must be on the loss side of mark and between mark and the liquidation price. Breakeven stops only when in profit | `intents.ts` |
| 7 | Cancels are allowed only for (a) resting orders that are not reduce-only, and (b) a stop Guard placed, inside its 5-second undo window or as the second step of a replace. Guard never cancels a user's own stop | `gate.ts` |
| 8 | `commit` must arrive at least 1.2 s and at most 10 s after `prepare`, from the same device, once | `intents.ts` |
| 9 | If state cannot be refetched at commit, nothing is sent and the lens says so | `intents.ts` |
| 10 | Voice and tripwires can only create a card. Timers never send orders | `voice.ts`, `risk.ts` |
| 11 | Telegram commands are accepted only from the paired chat ID, and `/flatten` and `/protect` need the inline `Confirm` within 30 seconds | `bot.ts` |
| 12 | At most 6 signed actions per device per minute | `gate.ts` |
| 13 | The agent key lives only in the server environment. It is a named agent with `valid_until`. It is never logged and never in the repo or client bundle | Deployment |

Behind the server sit two venue-side layers: the agent wallet cannot transfer or withdraw, and Hyperliquid rejects TP/SL orders that are not reduce-only.

### 3.4 Leash: not in this build

Leash (an AI agent proposes, a hold approves) does not go in. A second mode needs its own useful agent job, and entering Track 4 on a thin flow weakens the entry. What Guard keeps from it costs nothing: the tripwire card and the voice card are already "proposals" with a size, a worst case and an expiry, all created through one internal `propose()` function behind the safety table. An agent could call that function later. That sentence belongs in the business section, not in the code.

---

## 4. Seven-day plan (5.5 real days)

### Before kickoff (account setup only, no repo code)

- Deposit $5 USDC to Hyperliquid mainnet from the demo address and claim the testnet faucet.
- Create an agent key on the testnet API page. Create the BotFather bot and a Groq key.
- Try to create a Bybit demo API key from India. If it fails or stalls, the Track 3 stretch is dead and that is fine.
- Pick the hosting (any VM outside India is safest for the venue calls).

### Day 1, Mon Nov 23 (from about 15:00): kill/go spikes

| Spike | Test | Go | If it fails |
|---|---|---|---|
| S1 | Through the **agent** key: place a reduce-only `sl` stop-market on an open testnet position, read it back in `frontendOpenOrders`, cancel it. Try `positionTpsl` with `s: "0"` and with the position size; halve the position and see whether the stop resizes | The stop rests and is readable | `grouping: "na"` with a fixed size. If no trigger order is accepted at all: **kill Walk-Away**, build HUD + close only, or switch to Mod Duty |
| S2 | Reduce-only IOC close-half and close-all, ten times, on ETH and SOL | At least 9 of 10 fill; rejects are explained by tick or minimum | Widen slippage to 5%; add `━RETRY REST` |
| S3 | Place a stop 0.1% from mark and wait for it to fire | `orderUpdates` shows triggered then filled within the 10% bound | If testnet books are too thin to fill stops: show the stop as placed and demo a manual close; say so in the README |
| S4 | In simulator 0.9.5: render the audit and HUD screens and count lines; run `long_press` / `long_press_release` over the automation API; update a bar every 150 ms; measure how long after a tap a long press is taken by the OS menu; check `━ █ ░` render | Screens fit; hold events arrive; glyphs render | Shorten copy; ASCII bar; if tap-then-hold collides inside 1 s, add a 1 s lockout after any tap |
| S5 | Groq round trip on ten grammar utterances recorded through the simulator mic | At least 9 of 10 parse | Cut voice to `protect` and `flatten` only, or cut it |
| S6 | `usdSend` of mock USDC from the demo account to a fresh address, then trade from it | The fresh address can trade | Judges use the hosted demo account only |

**Go/kill at midnight.** S1 and S4 must pass. Everything else has a fallback.

Also on day 1: repo, `.nvmrc` (Node 22.12), server skeleton, `gate.ts` with its assertions and tests written first.

### Days 2–6

| Day | Build | Done when |
|---|---|---|
| 2, Tue | Hyperliquid adapter (WS state, rounding with unit tests), `risk.ts`, `resolver.ts`, pairing, client `link.ts` and `bridge.ts`. Audit screen renders live data with age | The audit screen shows the real testnet account in the simulator and goes `STALE` when the server's venue socket is cut |
| 3, Wed | `hold.ts`, prepare and commit, `━PROTECT ALL` with per-row receipts and undo. Decision card. Hosted deploy with wss | One scripted hold places real stops that appear in the Hyperliquid testnet UI |
| 4, Thu | HUD with `━HALF`, `━ALL`, `STOP>BE`, `NEXT`. Receipts, partial fills, error lines. Offline screen, resume after WebView reload | Every action in section 2 works from `tools/smoke.sh` actions |
| 5, Fri | Telegram bot: `/pair`, alerts on stop fill, liquidation distance and tripwire, `/status`, `/protect`, `/flatten` with confirm, `/wire`. Tripwire card. While Away card | A stop fill produces a Telegram message, and the next app open lands on While Away |
| 6, Sat | Morning: hold-to-talk and the read-back card. Afternoon: `npm run demo` script, `.ehpk`, README, safety table, privacy note. **Stretch, 3 hours, only if everything above is green by 15:00:** Bybit demo adapter for audit and protect | The demo script runs start to finish twice without a manual fix |

### Day 7, Sun Nov 29

Record the video before 14:00. README with setup steps and "what existed before Nov 23" (the four official templates, `tools/smoke.sh`, this research folder). Five API requests. Submit by 20:00 IST; the hard deadline is 01:29 on Monday.

### Cut order if behind

1. Bybit. 2. Voice. 3. Tripwire card. 4. `STOP>BE`. 5. While Away. Never cut: audit, `━PROTECT ALL`, data age, the safety table, the Telegram alert on a stop fill.

---

## 5. Demo video script (3:00)

**Setup.** Screen layout: simulator glasses view on the left, large; on the right, the Hyperliquid testnet web UI (Positions and Open Orders tabs) and a Telegram window. Seeded account: ETH long 10x with no stop, BTC long 3x with no stop, SOL short 5x with a user stop. One resting ETH buy order. `npm run demo` drives every gesture through `POST :9898/api/input` with pauses; the builder only speaks. The simulator is started from Terminal.app so the mic works.

| # | Time | On screen | Automation | Voice-over |
|---|---|---|---|---|
| 1 | 0:00–0:12 | Hyperliquid testnet UI: three positions, one stop | None | "Three positions open. One stop. I'm about to go to lunch and tell myself I'll watch it. Smart glasses can't alert me when the app is closed, so watching is the wrong job for them." |
| 2 | 0:12–0:30 | App launches straight onto the audit: `LEAVING? … Worst case now -$1,240` | Launch, wait for the first capture container | "Guard opens on the one decision. Two positions have no stop. Worst case if I walk away: the account. Every number shows how old it is." |
| 3 | 0:30–0:52 | Hold bar fills; rows flip to `stop 1,643.3`; worst case becomes `-$180`. On the right, two stop orders appear in Open Orders and the entry order disappears | `long_press`, wait 1.7 s, `long_press_release` | "One hold. Guard places reduce-only stop orders on Hyperliquid itself. That's the real testnet order book on the right. The exchange is watching now, not my glasses." |
| 4 | 0:52–1:02 | `UNDO 5s` dims; then exit | Wait 5 s, `double_click` | "Five seconds to undo, then I close the app and leave." |
| 5 | 1:02–1:22 | Telegram: "SOL stop filled @ 70.97, -$40". Then the app opens onto `WHILE AWAY 42 min` | Launch | "Forty minutes later a stop fills. The Telegram bot tells me, because the lens can't. When I open Guard it starts with what changed." (Caption: recorded later the same session; the fill is real.) |
| 6 | 1:22–1:45 | HUD for ETH. Cursor moves to `SAY…`; listening bar; read-back card `CLOSE HALF ETH 1.20 of 2.40`; hold; receipt | `click` (OK), `down` ×4, `long_press`, builder says "close half ETH", wait 2.5 s, `long_press_release`, wait, `long_press`, wait 1.7 s, `long_press_release` | "Hold to talk: close half ETH. Voice never trades. It writes a card, and I sign the card with a hold." |
| 7 | 1:45–2:05 | Tripwire card appears with the 20 s bar; it is left alone; it dims and goes | Before the shot, `/wire ETH 0.05` in Telegram; then wait | "A tripwire offers an early exit before the stop. If I ignore it, nothing is sent. No timer ever places an order." |
| 8 | 2:05–2:20 | Server socket cut: header `STALE 14s`, body dims. Then `OFFLINE` with `/flatten` | Stop the venue socket from a dev flag, then stop the server | "If the data is old, Guard says so and dims. A confident stale number is worse than none. The stops on the exchange don't care." |
| 9 | 2:20–2:42 | Telegram `/flatten` → Confirm button → "Closed 3 positions". Then the safety table from the README, and a terminal running `npm test` on `gate.ts` showing the refusals | Typed live | "The key can trade and cannot withdraw. The server signs two things only: reduce-only orders and cancels. It refuses anything that adds risk, and those refusals are tests in the repo." |
| 10 | 2:42–3:00 | Title card: Guard · Track 2 · Hyperliquid testnet · no custody · repo URL | None | "Guard: the only thing it can ever sign is less risk. Testnet today. The same flow works on any venue with native stops." |

Shot 5 is recorded in a separate take with the SOL stop seeded close to mark, then cut in. The caption says so.

---

## 6. Business, API requests, risks

### 6.1 Business potential

- **Wedge user.** A discretionary Hyperliquid perp trader who leaves the desk with size on and skips resting stops on purpose. The moment is the ten seconds before standing up.
- **Why the glasses.** The decision is one glance and one hold. The single worst-case number is something the Hyperliquid UI does not show.
- **Honest size.** The R2 VC critic's estimates (not re-checked): about 100,000 G2-class units and 200,000–300,000 monthly Hyperliquid traders, so the overlap is a few thousand people. The glasses app is the wedge; the Telegram bot runs the same audit and the same safety gate for traders without glasses.
- **Revenue.** Hyperliquid orders accept a builder fee field (`builder: {b, f}`, Checked in the order schema), so a small fee on Guard-placed closes is possible once the user approves it. A subscription is the alternative. Neither is built this week.
- **Path to an Even Hub listing.**
  1. Mainnet, with the user approving their own named, expiring agent on a pairing page. Guard still never holds a key that can withdraw.
  2. Review rules: a name of at most 20 characters without "Even" ("Guard" or "Walk-Away"); a privacy policy that covers the mic and the backend domain; the core flow runs with the phone locked, which is why state lives on the server and every number has an age.
  3. The "no financial advice" rule: Guard executes the user's own exit at a stop size the user chose. It never suggests an entry, a direction or a size.
  4. A second venue through the `Venue` interface (Bybit first, since Track 3 lists it).
- **Limits to state up front.** Perps are restricted in some jurisdictions; the product is a client for an account the user already has. Hyperliquid allows 10 unique users per IP across user WebSocket subscriptions, so a multi-tenant service needs REST polling or more egress IPs.
- **Later.** The `propose()` path lets an AI agent submit reduce-only proposals for a hold to approve (the Leash idea).

### 6.2 Five API feature requests

1. **Launch intent.** A deep link (`evenhub://app/<id>?payload=…`) that a Telegram message or phone notification can open, delivered to the app as a launch event, so a wake-up lands on the decision without the cold-open round trip.
2. **A background alert primitive.** One user-granted, rate-limited line that a backend can push to the lens while the app is closed ("SOL stop filled"). Without it, every monitoring app needs a second channel.
3. **A system hold-to-confirm.** An OS-drawn confirm with a progress bar and a documented timing contract, or a per-page opt-out of the tap-then-long-press menu. Today an app's hold and the OS menu compete, and the docs give no time window.
4. **Text measurement and tab stops.** `measureText(string)` or tab stops in text containers. Numbers cannot be aligned in a proportional font, and financial screens are columns of numbers.
5. **Simulator audio and source injection.** `POST /api/audio` with a WAV file, plus a selectable event source (temple or ring), so voice and ring flows can be tested in CI and shown in a scripted demo.

### 6.3 Top five risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | Trigger-order behaviour on testnet differs from the docs: `positionTpsl` sizing, a stop not filling on a thin book, a rejected trigger price | Spikes S1 and S3 in the first hours. Fixed-size `grouping: "na"` fallback. Coverage is always recomputed from open orders. "To stops" wording, never "guaranteed" |
| 2 | A stale number shown as live (Android suspends the WebView; the venue socket stalls) | Age in every header from the venue's own timestamp. Dim at 5 seconds. Offline shows no numbers. All state on the server; the server refetches before every signature |
| 3 | A judge cannot run it: the faucet needs a mainnet deposit, and Node 20 fails the SDK install | A hosted backend with a seeded demo account behind a pairing code, re-seeded on a timer. Since the server only reduces risk, a shared account cannot be abused. `.nvmrc`. `npm run demo` reproduces the video |
| 4 | Gesture misfire: a tap that should not trade, or the OS menu swallowing a hold | Every money action is a 1.5 s hold. The server enforces the prepare-to-commit gap. Tap never arms a hold. Spike S4 measures the menu window; a 1 s lockout after taps if needed. Stops have undo |
| 5 | "Hyperliquid already has stops and Telegram bots already flatten": a judge sees no product | Lead with the standing-up moment and the worst-case number. The differentiators are the cold open on one decision, one hold for every position, and a key that can only reduce risk. The Telegram bot is a 20-second supporting shot, not the pitch |

Also watched: testnet downtime on Demo Day (the recorded video and the Bybit stretch cover it), and the builder's ISP (the Hyperliquid testnet API answers from India today; the backend is hosted elsewhere anyway).

---

## 7. Rubric self-score

| Criterion | Weight | Score | Why not higher |
|---|---|---|---|
| Usefulness on G2 | 25 | 21 | A real, named moment and a write that outlives the session. The audience is narrow, and at the desk a mouse does the same |
| Read & write | 20 | 18 | One hold writes N real orders; voice and Telegram are second paths. Voice is a closed grammar, and there are no AI drafts |
| Technical execution | 20 | 17 | Real account, real orders, tested safety gate, scripted demo. It is testnet, and the stop-fill shot is a separate take |
| UX for display and voice | 15 | 12 | One grammar, visible data age, brightness as urgency. Proportional font makes the number rows ragged, and nothing is tested on hardware |
| Business potential and safety | 20 | 15 | The safety story is structural and enforced at three layers. The market overlap is a few thousand people and revenue is unproven |
| **Total** | **100** | **83** | |

The score assumes spikes S1 and S4 pass. If voice and the tripwire are cut, it is about 79. If the Bybit stretch ships, usefulness and business each gain about a point.
