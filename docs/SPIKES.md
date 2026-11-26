# Kill/go spikes

| Spike | Status | Result |
|---|---|---|
| S1: reduce-only stop via the agent key | **PASS** (2026-11-25, testnet) | Placed through the gate, rested, read back from `frontendOpenOrders` as `kind: stop`, cancelled. Details below |
| S5: a triggered stop's fills carry the stop's oid | **PASS** (2026-11-25, testnet) | The stop-filled alert can match fills to stops. Details below |
| S6: authorize a server-generated agent with one wallet signature | **PASS** (2026-11-26, testnet) | Browser wallet signed EIP-712 `ApproveAgent` (`signatureChainId` = wallet's chain, `hyperliquidChain: Testnet`); server verified the signer, submitted, `extraAgents` lists `wa-spike` with `validUntil`. Typed data matches the SDK's signer byte for byte |
| Live end-to-end in the simulator | **PASS** (2026-11-25, testnet) | Real $500 BTC long → CHECK uncovered → hold → `PLACED 1 STOP · BTC 57865` → ALL COVERED; stop confirmed on the venue |
| S4: simulator layout and gestures | **PASS** (2026-11-24) | Details below |

## S1 (testnet, agent key, 2026-11-25)
- Position 0.00169 BTC long. The gate accepted a reduce-only market stop at 2% (`triggerPx 57940`, limit `52146`, grouping `na`).
- Status `resting` (oid 65917710095). `frontendOpenOrders` returned it with `reduceOnly: true, isTrigger: true, kind: stop`, which `coverage()` counts as covered.
- Cancel through the gate (own-stop exemption): `success`.

## S5 (testnet, 2026-11-25)
- A stop 0.15% from mark (oid 65917714855, trigger 59037) rested about 30 minutes before testnet BTC reached it. Use `npm run spike:watch -- <oid>` rather than the 3-minute `--fire` wait on a quiet testnet.
- It closed the position in **3 fills** (0.00042 @ 59033, 0.00035 @ 59017, 0.00092 @ 59003), all with `oid 65917714855` and distinct `tid`s. StopWatch's per-oid grouping and tid dedupe match this shape.

## Live end-to-end (testnet, 2026-11-25)
- `npm run demo:open -- BTC 500` opened 0.00847 BTC at 59046.5 with no stop.
- The lens showed `NO STOP`, `If you leave now up to -$500`, `After one hold ≈ -$10`. An automated `long_press` → `long_press_release` after 1.8 s placed one stop at 57865. The receipt and the since line appeared, and `spike:s1` confirmed `stop=yes` on the venue.
- Testnet reports `liquidationPx: null` for this account (a large cross margin relative to the position), so the lens shows `no liq price`.
- Found and fixed: a small position's stop just below entry was labelled `BE risk $0` (the BE tolerance was a flat $0.50, and amounts were rounded to whole dollars). Commit 9a139fa.

## S4 (evenhub-simulator 0.9.5, SDK 0.0.16)
- **Layout.** 8 text rows × 36 px fit the 576×288 canvas with ~42 characters per row. Brightness levels 1, 3 and 4 are clearly distinct. See `spikes/00-boot.png`.
- **Glyphs.**
  - These render: `━ █ ─ · — ≈ …`.
  - These render blank and must not be used: `░` and `▸`.
  - `━` and `─` look identical, so the hold bar is `█` filled plus `─` empty, with 14 cells. See `spikes/hold-mid.png`.
- **Hold.**
  - `long_press` / `long_press_release` arrive as `sysEvent` types 9 and 10.
  - A 1.5 s hold committed at 1,612 ms after 10 bar updates at 150 ms, with no lag.
  - An early release at 614 ms cancelled correctly.
- **Tap then hold.** In the simulator, a long press reached the app at every gap tested after a tap (229 ms, 526 ms, 1,032 ms, 2,033 ms). The simulator does **not** model the OS tap-then-hold menu window, so this stays unverified on hardware. Keep the tap-only `ARMED · CONFIRM` path.
- **`context_menu`.** It opens a system panel over the left side of the app. Nothing in the automation API closes it (the app reloads behind it), so don't trigger it during the demo recording.
- **Swipe.** `up` arrives as `SCROLL_TOP_EVENT` via `textEvent`.

## Simulator quirks found in Task 1 (2026-11-24)
- **Timers stall during a held press.** While an automated `long_press` is held, `setInterval` ticks stopped for about 1 s (906 → 1,896 ms) and resumed on release. The client therefore also completes a hold when `LONG_PRESS_RELEASE` arrives after ≥1.5 s. Check the bar animation on hardware.
- **A tap can arrive with no event type.** It comes as `{"sysEvent":{"eventSource":1}}`, so treat a missing `eventType` as a tap (CLICK = 0 is omitted by protobuf).
- **Font: `.` and `,` look nearly identical,** so prices have no thousands separators.
- **Vite hot reload can wedge the simulator.** Editing the client while it runs triggered a reload, then about 1,200 bridge messages; timers and polling stopped for good, with the Tauri warning "app reloaded while Rust is running an asynchronous operation". Restart the simulator (`tools/smoke.sh`) after client edits; never edit during a recording.
