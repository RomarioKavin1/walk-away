# Kill/go spikes

| Spike | Status | Result |
|---|---|---|
| S1: reduce-only stop via the agent key | **Waiting on keys** | `npm run spike:s1` (dry run) and `-- --send`. The read path has been checked against live testnet. |
| S4: simulator layout and gestures | **PASS** (2026-11-24) | Details below |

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
