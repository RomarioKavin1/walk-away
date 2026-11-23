# Final pre-submission review

Commit `4e090d0` plus the uncommitted `README.md` in the working tree, checked 2026-11-24. No source files were modified.

**Verdict: the safety core holds, but the repo is not submittable yet.** Four things stand between this and a clean submission:
1. The real testnet write path has never been run (B1).
2. The README's setup steps do not work as written (B2).
3. The task-5 polling fix freezes the lens after the OS menu closes (B3).
4. The packaged `.ehpk` cannot reach the server (B4, only if you attach it).

Nothing found lets the server sign anything other than a reduce-only stop or an allowed cancel.

## Checks run

| Check | Result |
|---|---|
| `server`: `npx vitest run` | 144/144 pass (12 files) |
| `server`: `npx tsc` | clean |
| `app`: `npx tsc --noEmit` | clean |
| `app`: `npm run build` | clean, 88.7 kB bundle |
| `evenhub pack app.json dist` (output to a scratch dir) | packs, 38 kB |

Findings marked **(probed)** were reproduced: the server was booted in fixture mode from a scratch directory on port 18787 and driven with `curl`, or the real modules were run with a controlled environment. Findings marked **(docs)** follow from `research/evenhub-docs.md` and were not reproduced. Nothing was run against testnet, the real Bot API or hardware; there is no `server/.env` on this machine.

## Task-5 fixes (commit `4e090d0`)

| # | Verdict | Evidence |
|---|---|---|
| S1 | fixed | Confirm passes the coins it showed (`telegram.ts:289`); `protect` filters to them (`service.ts:300`). Tests at `ask.test.ts:28` and `:113` |
| S2 | fixed | No decision on missing data or data older than 60 s, and `leftChecked` stays false so the next 20 s tick retries (`service.ts:189`). Test at `ask.test.ts:131` |
| S3 | fixed | Four toasts: already covered, placed, some not placed, none placed (`telegram.ts:293-298`). It keys on the `PLACED` / `ALL COVERED` prefix of the lens line, which is fragile but correct today |
| S4 | partly | Withdrawn when the lens returns (`service.ts:125-127`), when replaced (`telegram.ts:233`) and on `/unpair` (`telegram.ts:136`). Still open: no edit when the 30 s pass, and a race (see S4 below) |
| S5 | **fixed, with a regression** | Polling stops on double-tap and on `FOREGROUND_EXIT_EVENT` (`app/src/main.ts:225-240`). The second half is wrong on hardware: see B3 |
| S6 | partly | The question says "closer if near liquidation" (`telegram.ts:242`). The Confirm prompt still says a flat `2% from mark.` (`telegram.ts:277`) |
| S7 | fixed | The question closes with `Done · receipt below.` (`telegram.ts:296`); the receipt is sent before the edit, and it does sit below the question in the chat |
| S8 | fixed | Without `TELEGRAM_OWNER_ID` the message has no buttons (`telegram.ts:237-240`); the callback checks the owner (`telegram.ts:257`). Test at `ask.test.ts:80`. A non-numeric id is mishandled: see S3 below |

## Safety invariants

| Invariant | Holds? | Evidence |
|---|---|---|
| Every venue write goes through `gate.ts` | yes | The only `ExchangeClient` calls are in `Hyperliquid.sender` (`venue/hyperliquid.ts:154-158`). `sender` is read in one place, `new Gate(venue.sender)` (`service.ts:93`), and in the spike script, also through `Gate` (`scripts/spike-s1.ts:49`) |
| Nothing can add risk | yes | Reduce-only, opposing side, size ≤ position, stop-loss on the loss side and before liquidation (`gate.ts:49-89`). Cancels only for own stops or exposure-adding orders (`gate.ts:110-119`) |
| Testnet only | yes (probed) | Mainnet, a lookalike host and a non-default port are refused at boot. Plain `http://` to the testnet host is accepted (nit) |
| Nothing sends without a hold or Place + Confirm | **only if the caller is the lens** | The hold is timing between two unauthenticated HTTP calls. See S1 |
| No keys in the client or the repo | yes | Pattern scan of tracked files and of every commit's diff: no private key, bot token or API key. The built bundle contains no key and no env name. `.env*`, `data/` and `*.ehpk` are ignored |
| Fixture and dev endpoints never beside the real venue | yes | `WALKAWAY_FIXTURE=1` replaces the venue and never imports the Hyperliquid adapter (`index.ts:11-24`). Dev routes are registered only when `fixture` is set, and the Telegram ones only with the stub (`index.ts:82-104`) |

## Blockers

**B1. The real write path has never been run against testnet**
`docs/SPIKES.md:5`, `README.md:151`, `docs/screens/*.png`

- `docs/SPIKES.md` still lists spike S1 (one signed reduce-only stop) as "Waiting on keys". There is no `server/.env` in this checkout.
- Every screenshot in the README carries the header `WALK-AWAY · FIXTURE` (checked `check-uncovered.png` and `pair.png`), and `pair.png` shows the stub bot `@walkaway_dev_bot`.
- The README states "The demo video uses the real testnet". Technical execution (20%) is judged on real accounts and data, not mocks.
- Unverified until this runs: the order status shape `accepted()` expects (`service.ts:58-61`), the tick rounding on live prices, and the assumption that a triggered stop's fills carry the stop's oid, which the stop-filled alert depends on.
- Fix, in order:
  1. Run `npm run spike:s1`, then `-- --send`, then `-- --fire`.
  2. Record the results in `docs/SPIKES.md`.
  3. Retake the README screenshots on testnet with a real bot.

**B2. The README's setup steps fail as written (probed)**
`README.md:118`, `README.md:140`, `server/package.json:4-9`

- `npm start` and `npm run fixture` do not exist in `server/package.json`.
- `npm run dev` is `tsx watch src/index.ts`, which does not read `.env`. Probe: a valid `.env` in the working directory, no exported variables, and the server exits with `[boot] HL_MASTER_ADDRESS missing or malformed`. A judge who follows "cp .env.example .env, fill it, start" gets that error and a stack trace.
- Other inaccuracies in the same file:
  - `README.md:136` says `npm run pack` produces `app.ehpk`; the CLI default is `out.ehpk`.
  - `README.md:128` points to `docs/SPIKES.md` for the mic note; it is in `docs/HACKATHON.md:56`.
  - `README.md:154` is a placeholder ("Filled in after the final review").
  - `README.md:75` draws the lens-to-server link as HTTPS; today it is HTTP through the Vite proxy.
  - `README.md:63` says `gate.test.ts` covers every rule in the table; rules 8, 10 and 11 are tested in `intents.test.ts`, `ask.test.ts` and `telegram.test.ts`.
- The README is uncommitted (`git status`: ` M README.md`). The committed one still says "in development".
- Fix: add these scripts, then commit the README.
  ```json
  "start": "node --env-file=.env --import tsx src/index.ts",
  "dev": "node --env-file-if-exists=.env --import tsx --watch src/index.ts",
  "fixture": "WALKAWAY_FIXTURE=1 node --import tsx src/index.ts"
  ```
  `fixture` deliberately loads no `.env`, so a real bot token cannot ride along.

**B3. The lens stops updating after the OS menu closes, and after a cancelled exit (docs)**
`app/src/main.ts:225-240`

- The Even Hub docs say the contextual menu is reported through the foreground events: opening it delivers `FOREGROUND_ENTER_EVENT`, dismissing it delivers `FOREGROUND_EXIT_EVENT`, and "your page stays mounted" (`research/evenhub-docs.md:120-130`). They warn against stopping timers on foreground exit for this reason.
- The OS raises that menu on tap then long press (`research/evenhub-docs.md:36`, `:339`). Hold is this app's main gesture, and a tap is used on the pairing screen and the CARD.
- Scenario: the user taps to skip pairing, then holds. The menu opens; they dismiss it. The client gets `FOREGROUND_EXIT_EVENT`, sets `foreground = false` and never polls again. The numbers freeze, the header turns `STALE`, and two minutes later Telegram asks about positions the user is looking at.
- Second scenario: double-tap sets `foreground = false` before `shutDownPageContainer(1)` shows the system exit dialog (`main.ts:228-231`). If the user declines the dialog, the page stays and polling is off.
- Nothing unsafe follows: a hold still works and the server refetches. The screen is simply dead.
- Fix: treat only a real exit as leaving, and let any later event prove the page is alive.
  ```ts
  const pause = () => { foreground = false; if (pollTimer) clearTimeout(pollTimer); pollTimer = null }
  const resume = () => { if (!foreground) { foreground = true; if (!pollTimer) void pollLoop() } }
  // in onEvenHubEvent, after the IMU filter:
  if (t === OsEventTypeList.SYSTEM_EXIT_EVENT || t === OsEventTypeList.ABNORMAL_EXIT_EVENT) pause()
  else if (t !== OsEventTypeList.DOUBLE_CLICK_EVENT) resume() // menu closed, or the exit dialog was declined
  ```
  Keep `pause()` in the double-tap branch and delete the `FOREGROUND_EXIT_EVENT` branch. Then check in the simulator: `tools/smoke.sh app` with `double_click`, and with `context_menu`.

**B4. The packaged app cannot reach the server (blocker only if you attach the `.ehpk`) (probed)**
`app/src/api.ts:32`, `app/app.json:8`, `server/src/index.ts:54`, `server/src/index.ts:107`

`npm run pack` succeeds, but the result shows `OFFLINE` forever. Four things are missing:

| # | Missing | Evidence |
|---|---|---|
| 1 | A server URL in the bundle | `VITE_API_BASE` is unset, so `BASE` is `''` and `fetch('/api/view')` goes to the WebView's own origin. No `.env.production`, no `app/.env.example`, no README step |
| 2 | The network permission | `"permissions": []`. The Even app blocks any origin not in the whitelist before the request leaves (`research/evenhub-docs.md:931-934`) |
| 3 | CORS on the server | Probe: `GET /api/view` with an `Origin` header returns no `Access-Control-Allow-Origin`; the `OPTIONS` preflight for the JSON POSTs returns 404 |
| 4 | A reachable HTTPS address | The server binds `127.0.0.1` and speaks HTTP. The docs allow plain `http://` only against a LAN dev server |

Minimal change:
1. Keep the server on `127.0.0.1` and put a tunnel in front of it, for example `cloudflared tunnel --url http://127.0.0.1:8787`. That gives the HTTPS origin with no bind change.
2. `app/.env.production` (already ignored by `.env*`), with a committed `app/.env.example`:
   ```
   VITE_API_BASE=https://<your-tunnel-host>
   VITE_API_TOKEN=<random string, same as WALKAWAY_TOKEN on the server>
   ```
3. `app/app.json`, in the shape from `research/evenhub-docs.md:946-955` and `:4028-4050`. The whitelist takes one full origin per entry, with no wildcards and no path:
   ```json
   "permissions": [
     {
       "name": "network",
       "desc": "Reads your positions from, and sends hold confirmations to, your own Walk-Away server.",
       "whitelist": ["https://<your-tunnel-host>"]
     }
   ]
   ```
4. `server/src/index.ts`, before the routes. This hook was run in a scratch Fastify 5 app: preflight 204 with the headers, 401 without the token, 200 with it.
   ```ts
   const token = process.env.WALKAWAY_TOKEN
   if (token) {
     app.addHook('onRequest', async (req, reply) => {
       reply.header('access-control-allow-origin', '*')
       if (req.method === 'OPTIONS') {
         return reply.header('access-control-allow-methods', 'GET, POST, OPTIONS')
           .header('access-control-allow-headers', 'content-type, authorization')
           .header('access-control-max-age', '86400').code(204).send()
       }
       if (req.headers.authorization !== `Bearer ${token}`) return reply.code(401).send({ error: 'unauthorized' })
     })
   }
   ```
5. `app/src/api.ts`: send `authorization: Bearer ${import.meta.env.VITE_API_TOKEN}` when it is set.

The token is needed because a tunnel makes the API public (see S1). It is an access token for your own server, not a venue key, but it does end up in your personal `.ehpk`; say so in the README and never commit the built package.

If there is no time for this, do not attach the `.ehpk`. It is optional in the checklist, and the QR path (`evenhub qr --url http://<LAN-IP>:5173`) works today through the Vite proxy.

## Should-fix

**S1. Any HTTP client that can reach the server can place the stops, with no hold (probed)**
`server/src/index.ts:55-74`, `app/vite.config.ts:6`

- Probe: `POST /api/prepare`, wait 1.3 s, `POST /api/commit` from `curl` placed 2 stops. The "hold" is the gap between two unauthenticated calls.
- The server binds to localhost, but Vite runs with `host: true` and proxies `/api`, so during a QR session everyone on the same Wi-Fi can do this, and can read the positions from `/api/view`.
- `x-device` is taken from the request (`index.ts:55`), so a caller who varies it gets a fresh rate-limit bucket each time.
- The harm is bounded by the gate: reduce-only stops at the fixed distance, or a move to entry when an offer is live. It still contradicts README rule 10 ("every order traces to one hold").
- Fix: the `WALKAWAY_TOKEN` hook from B4 covers this too. Until then, state in the README that the server trusts its network and should run on a private one.

**S2. A venue outage at boot crashes the server**
`server/src/index.ts:21`

`await hl.loadMeta()` is not caught. If testnet is unreachable for the second the server starts, it exits with a stack trace. `fetchState` already loads the metadata lazily (`venue/hyperliquid.ts:65`), so wrap the boot call in `try/catch` and log a warning. Also catch the boot errors from `loadConfig` and print the one-line message without the stack (probed: missing address, bad key and a non-testnet URL each print a clear message under a stack trace).

**S3. `server/.env.example` is stale and incomplete**
`server/.env.example:8-11`, `server/src/index.ts:31`

- `TELEGRAM_OWNER_ID` is described as "optional but recommended … only you can then pair". Since `4e090d0` it is required to answer the left-uncovered question in Telegram.
- A non-numeric value, such as a username, becomes `NaN`. Every message and button is then ignored, and the boot log says "TELEGRAM_OWNER_ID not set: anyone with the code can pair" (`telegram.ts:370`), which is the opposite of what happens. Fix: reject a value that fails `/^\d+$/` at boot.
- `GROQ_API_KEY` is not read anywhere. Remove it; it suggests a voice feature that does not exist.
- Not listed: `WALKAWAY_FIXTURE`, `WALKAWAY_STATE_FILE`, `TELEGRAM_STATE_FILE`, `TZ` (the `since` line uses the server's time zone, `since.ts:62`), and `WALKAWAY_TOKEN` if B4 is done.
- The placeholder address `0x000…000` passes validation. A user who forgets to change it sees a flat account with no warning. Leave the value empty so boot fails with the clear message.

**S4. Task-5 leftovers in the Telegram question**
`server/src/telegram.ts:243-248`, `:277`, `:3`

- The Confirm prompt still reads `Reduce-only, 2% from mark.` (S6 fixed only the first message).
- `this.ask` is set only after `sendButtons` resolves. If the lens returns before that, `withdrawAsk` finds nothing and the question then stays live. Fix: set `ask` with `messageId: 0` before sending and fill the id in afterwards, or check a "withdrawn" flag in the `.then`.
- Nothing edits the message when the 30 s Confirm window passes; it says so only on the next tap.
- The header comment still says "Telegram never places orders in this task".

**S5. Things that go public with the repo**
`research/evenhub-docs.md`, `research/catalogue-raw.json`, `research/council/r1-judge-strategist.md`, `docs/HACKATHON.md:63-68`

No secret or personal data was found: the commits use the GitHub no-reply address, no email of yours appears in any tracked file, and `server/data/` is ignored. These are judgment calls for you:
- `research/evenhub-docs.md` is a 5,000-line copy of Even's documentation and includes a staff email address (line 3804). `research/catalogue-raw.json` is a scrape of their store. Consider replacing both with links.
- `research/council/r1-judge-strategist.md` discusses what the sponsors and judges favour (line 8 and line 64). Judges may read it.
- `docs/HACKATHON.md` ends with a personal to-do list ("Still needs you").
- `origin` is already set to GitHub and `main` is level with `origin/main`, so these files are in the remote history now. Removing them later needs a history rewrite if that matters.

**S6. `app/README.md` and the package name are the template's**
`app/README.md:1-5`, `app/package.json:2`

The file describes "one text container that renders `Hello from G2!`" and the package is named `evenhub-minimal`. Replace the README with three lines that point to the root README, and rename the package.

## Nits

- **Debug logs ship in the bundle.** `[wa] hold start / complete / cancel` (`app/src/main.ts:21`, `:164`, `:173`, `:196`). Harmless; guard with `import.meta.env.DEV` or keep them for hardware debugging.
- **`app/src/spikes/s4.ts` is type-checked but not bundled** (confirmed: nothing from it is in `dist`). Move it to `docs/spikes/` or leave it.
- **No handler on `refresh(true).then(() => this.checkLeftUncovered())`** (`service.ts:114`). A throw there is an unhandled rejection.
- **`PORT=abc` gives `NaN`** and a Fastify error at listen (`index.ts:106`).
- **Plain `http://api.hyperliquid-testnet.xyz` passes the boot check** (probed, `config.ts:9`). Require `https:`.
- **`api-demo.bybit.com` is allowed at boot** (`config.ts:4`) and named in README rule 1, but there is no Bybit adapter. Remove it or say "reserved".
- **A corrupt state file is treated as a first run** (`store.ts:25`), which silently forgets which stops are Walk-Away's own. Log a warning.
- **A restart drops a pending question.** With the new non-watch `start` script this only happens on a crash.
- **Demo beat 6 has no script.** `docs/PLAN.md` promises "the gate refuses an order that adds risk, live", but only the unit tests show it. Film `npx vitest run test/gate.test.ts`, or add a `--refuse` flag to the spike that submits a non-reduce-only order and prints the refusal.
- **Fresh `data/` directory works** (probed): created on first save with mode 0600 files, relative to the working directory.
- **No Telegram token, or a bad one:** the server logs it and runs without Telegram (`index.ts:34-36`, `:48`). Correct.
- **WebSocket down at boot:** the watcher retries with backoff and does not block boot (`service.ts:111`, `venue/hyperliquid.ts:144-148`). Read, not run.

## Must do before submitting

1. Put keys in `server/.env` and run `spike:s1`, `-- --send` and `-- --fire` on testnet. Update `docs/SPIKES.md` (B1).
2. Add `start`, `dev` with `--env-file`, and `fixture` to `server/package.json`. Follow the README from a fresh clone once (B2).
3. Fix the polling pause in `app/src/main.ts` and rerun the simulator smoke test with `double_click` (B3).
4. Decide on the `.ehpk`: do B4 in full, or do not attach it and delete the "Packaged build" section (B4).
5. Add `WALKAWAY_TOKEN`, or state plainly that the server trusts its network (S1).
6. Correct `.env.example` and validate `TELEGRAM_OWNER_ID` (S3).
7. Retake the README screenshots on testnet, fix the README lines listed in B2, and commit it (B1, B2).
8. Decide what in `research/` and `docs/HACKATHON.md` should be public (S5).
9. Record the video on testnet with `WALKAWAY_FIXTURE` unset; the header must read `testnet`.
10. Rerun `npx vitest run`, `npx tsc`, `npm run build`; confirm `git status` is clean and `git ls-files` shows no `.env`, `data/` or `.ehpk`.
