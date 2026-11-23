# Walk-Away: build plan

**Decision (2026-11-22):** build Walk-Away (Hyperliquid testnet, Track 2). Mod Duty is the fallback if spike S1 fails by Mon midnight.
**Spec:** `research/council/r3-guard-spec.md`. This file lists only what changed since that spec, and the order of work.
**Rule:** no repo code before **Mon Nov 23 13:30 IST**. Tonight is account setup only.

## Live facts re-checked 2026-11-22 19:00 IST
- **Testnet `meta`:** 213 perps.
  - SOL: asset 0, `szDecimals` 2, max leverage 10x.
  - BTC: asset 3, `szDecimals` 5, max leverage 40x.
  - ETH: asset 4, `szDecimals` 4, max leverage 25x.
  - Still resolve asset indices from `meta` at boot.
- **Testnet mids:** BTC 62,193 · ETH 1,711.5 · SOL 69.604.
- **Packages:**
  - `@nktkas/hyperliquid` 0.33.3 needs Node ≥ 22.12. Local Node is 26.0.0, which is OK.
  - `grammy` 1.46.0 and `fastify` 5.12.8.

## Tonight: your part (about 30 min, all account setup, no code)
1. **Fund mainnet (your money, your call).** Deposit about $5 USDC to Hyperliquid mainnet from a wallet you'll use as the demo master address.
   - This is the gate for the testnet faucet.
   - Use a fresh wallet, not your main one.
2. **Claim testnet USDC.** Use the faucet on `app.hyperliquid-testnet.xyz` with the same address.
3. **Create a named agent wallet** on the testnet API page.
   - Name it `walkaway`, with an expiry of about 14 days (`valid_until`).
   - Save the agent private key in a password manager only. It goes into the server `.env` tomorrow; never paste it in chat.
4. **Telegram bot.** In BotFather, run `/newbot` and keep the token the same way.
5. **Groq API key.** Used for STT, for hold-to-talk.
6. **Housekeeping:**
   - `! evenhub login`
   - Register on DoraHacks if you haven't yet.

If step 1 is a no-go, tell me. The fallback is to borrow a funded testnet account via `usdSend` (spike S6), or to switch to Mod Duty.

## Changes vs the R3 spec (from the R4 jury and the auditor)
| # | Change | Where |
|---|---|---|
| 1 | Rename "Guard" to **Walk-Away**, because Nunchi ships a Hyperliquid "Guard". Use it in the bot name, headers and README. | everywhere |
| 2 | **Tap-only confirm path.** Every `━` hold item also accepts tap → `ARMED · CONFIRM / CANCEL` → tap CONFIRM within 5 s. The server's prepare/commit gap still applies. This covers the case where the OS menu eats the long press. | `cursor.ts`, `intents.ts` |
| 3 | **Narrow the cancel rule.** Cancel only resting orders that **add** exposure: not reduce-only **and** on the same side as the position, or opening a new one. Never touch a TP or the user's own stop. | `gate.ts` rule 7 |
| 4 | **Wall-clock time next to the data age:** `13:05:12 · live 1s`, using the venue's `time`. | header |
| 5 | **Away Clock (the twist).** The audit action row gets `AWAY 1h`; a tap cycles 30m → 1h → 2h → 4h, and voice accepts "back in 2 hours". The stop distance becomes `k × σ(1m returns) × √minutes`, clamped between 0.5% and half the liquidation distance. The hint reads `stops sized for 2h away`. | `risk.ts`, audit screen |
| 6 | **New cut order:** Bybit → tripwire → `STOP>BE` → voice → While Away. Away Clock now ranks **above** voice, because it carries the novelty score and needs only a tap. | plan |

## Day 1: Mon Nov 23 (go/kill at midnight)
| IST | Do |
|---|---|
| 13:30 | Kickoff briefing. Ask questions 1, 4, 5 and 6 from `research/FINAL-IDEAS.md`. |
| 15:00 | `git init` → first commit: `research/` + templates labelled "pre-kickoff". Then the repo skeleton: `server/` (Fastify, Node 22.12 `.nvmrc`) and `app/` (from the `minimal` template). |
| 15:30 | **S1**: agent key → reduce-only `sl` trigger → read back in `frontendOpenOrders` → cancel. Test `positionTpsl` with `s:"0"` and with the full size. |
| 17:00 | **S4**: in the simulator, render the audit layout, run `long_press` / `long_press_release`, measure the window before the OS menu takes over after a tap, and check the glyphs `━ █ ░`. |
| 18:30 | S2 (closes ×10) and S3 (a stop 0.1% from mark fires). |
| 20:00 | `gate.ts` plus its refusal tests, written first. |
| 23:59 | **Go/kill:** S1 and S4 both pass → continue. S1 fails outright → Mod Duty. |

Days 2–7 follow spec §4 unchanged, apart from slotting Away Clock into day 5 next to the tripwire.

## Repo layout (created at kickoff)
```
walk-away/
  app/      Vite + TS client (bridge, screens, cursor, hold, talk, link)
  server/   Fastify + SQLite (venue/hyperliquid, risk, resolver, intents, gate, voice, bot, store)
  scripts/  seed.ts (opens demo positions, never imported by server), demo.ts
  tools/    smoke.sh (pre-kickoff, reused)
  research/ pre-kickoff council work (declared in README)
```
