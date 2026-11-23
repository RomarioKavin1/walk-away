# Walk-Away

Walk-Away is an app for the Even Realities G2 glasses. It reads your whole Hyperliquid account, and the only thing it can ever sign is less risk.

When you stand up from the desk with leveraged perps open, Walk-Away opens on a single decision:
- which positions have no stop;
- what your worst case is.

One hold places exchange-native, reduce-only stops on every unprotected position. The exchange then watches the positions while the app is closed, and a Telegram bot pings you when a stop fires.

- **Hackathon:** Heads Up, Even Realities × TVM Ventures × Daos Hub.
- **Track:** 2, Crypto & DeFi (Hyperliquid **testnet**).
- **Status:** in development, so setup steps will land here as the build progresses.

## Layout
| Path | What |
|---|---|
| `app/` | Vite + TypeScript web app that runs in the Even app WebView and drives the lens. It holds no keys. |
| `server/` | Node (≥22.12) backend. It reads venue state, applies the safety gate, signs reduce-only orders and runs the Telegram bot. |
| `tools/smoke.sh` | Drives the `evenhub-simulator` automation API: boots Vite and the simulator, runs inputs and takes screenshots. |
| `docs/` | Hackathon brief and the build plan. |
| `research/` | Pre-kickoff ecosystem analysis and idea council. |

## Safety model
- **Testnet only.** The server refuses to boot against any venue URL other than the Hyperliquid testnet.
- **Two action types.** The server signs only `order` (always `reduceOnly: true`) and `cancel`. Nothing that transfers, withdraws or changes leverage exists in the code.
- **A key that cannot withdraw.** The signing key is a named Hyperliquid **agent wallet** with an expiry. Agent wallets can trade and cannot withdraw. The key lives only in the server environment, never in this repo or the client bundle.
- **A second check at the venue.** Hyperliquid itself rejects a TP/SL order that is not reduce-only.

## What existed before kickoff (Nov 23 2026, 13:30 IST)
In line with the hackathon rules, everything below was created before kickoff. It was committed in the first commit, and only work after that commit is hackathon work.
- `app/`: the official Even Hub `minimal` template (Even Realities). The only change is SDK 0.0.16 with matching `app.json` minimums.
- `tools/smoke.sh`: a simulator test driver written while testing the templates.
- `research/`: catalogue analysis of the Even Hub store, an idea council and the build spec. Design documents, no product code.
- `docs/`: the hackathon brief and the plan.
