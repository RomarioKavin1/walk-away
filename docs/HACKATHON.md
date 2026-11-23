# Heads Up: Even Realities Hackathon (DoraHacks)

https://dorahacks.io/hackathon/even-realities/detail
Organizers: Even Realities × TVM Ventures × Daos Hub. Online, 7 days, teams of 1–4.

## Dates (IST, UTC+5:30)
| When | What |
|---|---|
| Mon Nov 23, 13:30 | Kickoff + Even Realities tech briefing. **Build starts. Nothing before this counts as hackathon work.** |
| **Mon Nov 30, 01:29** | **Submission deadline** (Nov 29 23:59 Dubai). Treat Sun Nov 29 evening as the real cutoff. |
| Nov 30 – Dec 1 | Judging, finalists announced |
| Thu Dec 3, 15:30–19:30 | Demo Day at Daos Hub Dubai (remote demo allowed) |

## Prizes ($10k USDT + up to 10 pairs of G2)
Grand $2,000 + 2 G2 · Track 1st $1,250 + G2 (×4) · Track 2nd $375 (×4) · **Best Telegram integration $1,000 (any track)** · Community Partner up to $500.
Each project wins at most one cash prize. Finalists get a fast-track pitch to TVM and partner VCs.

## Tracks (only the listed apps count; you can enter up to 2 tracks if one flow really connects them)
1. Messaging & News: Telegram, Discord, Slack
2. Crypto & DeFi: Gram Wallet, Polymarket, Hyperliquid, Trust Wallet
3. Exchanges & Stocks: Binance, OKX, Bybit, Coinbase, IBKR
4. AI Assistants & Work: Claude, ChatGPT, OpenRouter, Notion, Google Workspace

## Judging
Usefulness on G2 25% · **Read & write 20%** (act in seconds: short phrase, one tap, ring, AI drafts) · Technical execution 20% (real accounts and data, **not mocks**; README setup) · UX for display/voice 15% · Business potential & safety 20%.

## Submission checklist
- [ ] Public GitHub repo, README with setup steps + **what existed before Nov 23**
- [ ] Demo video ≤ 3 min (simulator is fine)
- [ ] Description: problem, user, how it works, track(s)
- [ ] Up to 5 API feature requests
- [ ] Optional `.ehpk` (`npm run pack`)
- [ ] Testnet, paper trading or read-only only · no custody · no keys in repo or client bundle
- [ ] Name your community under "How did you hear about this hackathon?"

## Platform constraints (from Even Hub docs)
- G2: 576×288 per eye, monochrome green (16 levels, SDK exposes 5 text brightness levels), 4-mic 16 kHz PCM, touchpads + R1 ring (press, double press, swipe up/down, long press). No camera or speaker.
- The app is a web app (Vite + TS) running in a WebView inside the Even Realities phone app. It talks to the glasses over BLE through `@evenrealities/even_hub_sdk`.
- One app is on screen at a time. No background alerts. No access to other apps' notifications, so call the service's API directly.
- Bring your own STT (raw PCM → your server → Whisper or Deepgram).
- External calls must be whitelisted in `app.json` `permissions[].network` and pass CORS, so run everything through **your own backend**.
- Google sign-in doesn't work in the WebView. Use a pairing code or a separate login page.
- BLE writes are slow: debounce display updates (about 120 ms) and use `textContainerUpgrade` instead of rebuilding the page.
- Double-tap on the root page must call `shutDownPageContainer(1)`. This is a submission QA rule.

## What was set up and tested (2026-11-22)
Global: `evenhub` CLI 0.2.0, `evenhub-simulator` 0.9.5. All 4 official templates are pulled and upgraded to SDK 0.0.16. Their manifests are bumped to `min_sdk_version 0.0.16` / `min_app_version 2.2.10`.

| Template | Result |
|---|---|
| minimal | ✅ boot, tap counter, double-tap exit (ShutDownPageContainer), `npm run pack` → `.ehpk` clean |
| text-heavy | ✅ 7-page pagination, tap/down/up navigation, 0 console errors |
| image | ✅ greyscale image renders, tap reload, 0 console errors |
| asr | ✅ mic PCM arrives (3,200-byte / 100 ms frames, s16le 16 kHz), level meter shows on the glasses, tap pauses/resumes capture. `src/asr/stt.ts` is a mic-level-meter test driver; the real build replaces it with a backend STT client |

**Mic gotcha:** Claude Code runs inside VS Code, so a simulator launched by Claude gets its mic access charged to VS Code and is denied without a prompt. **Always start the simulator yourself from Terminal.app** (Terminal now has mic permission): `evenhub-simulator http://localhost:5173 --automation-port 9898`. Claude can still drive it on :9898.
The SDK logs every audio frame to the console (`[EvenAppBridge] EvenHub event`), so filter `/api/console` output when debugging.

`tools/smoke.sh <app-dir> [out-dir] [actions…]` boots Vite and the simulator (automation API on :9898), screenshots after each input, and reports console errors. Use `KEEP=1` to leave them running.

Manual run: `cd <app> && npm run dev`, then in another shell `evenhub-simulator http://localhost:5173` (start Vite **first**).

## Still needs you
1. **Mic permission:** System Settings → Privacy & Security → Microphone → allow your terminal app (and `evenhub-simulator` if it's listed). Then rerun the ASR template.
2. **Even account:** create it in the Even Realities phone app, then run `! evenhub login` (interactive; enter your own password).
3. Register on DoraHacks before kickoff (311 hackers are registered so far).
4. Optional Claude Code plugin: `/plugin marketplace add even-realities/everything-evenhub` then `/plugin install everything-evenhub`.
5. If you have G2: pair, enable developer access on the portal, then `npx evenhub qr --url http://<LAN-IP>:5173`.

## Security note on the asr template
It reads `VITE_STT_API_KEY` into the client bundle. That breaks the hackathon rule against shipping keys in the app. The real build must stream PCM to our backend, and the backend calls the STT provider.
