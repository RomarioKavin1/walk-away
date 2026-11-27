import './style.css'
import { ApiError, call, me, saveSession, session, type Me } from './api.ts'
import { mountDemo } from './lens.ts'
import * as wallet from './wallet.ts'

const REPO = (import.meta.env.VITE_REPO_URL as string | undefined) || 'https://github.com/RomarioKavin1/walk-away'
const app = document.getElementById('app')!
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const usd = (n: number) => `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

// Authored pictogram (safe-condition sign family): a figure leaving through a doorway. White on the green tile.
const PICTO = `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="#fff" stroke-linecap="round" stroke-linejoin="round">
  <path d="M31 41V7h11v34" stroke-width="3.2"/>
  <circle cx="17.5" cy="9.5" r="3.9" fill="#fff" stroke="none"/>
  <path d="M15.5 15.5l4.5 11.5" stroke-width="5.2"/>
  <path d="M16.5 17l6.5 3 4.5-3.5M15.5 17l-5.5 4.5-3.5-1.5" stroke-width="3.4"/>
  <path d="M20 27l6 4.5v8M20 27l-5.5 6.5-6 1" stroke-width="3.8"/>
</svg>`
const ARROW = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h15M13 6l6 6-6 6"/></svg>`
const SAFE_ICON = `<svg viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="6" fill="#0a7440"/><path d="M12 22.5l7 7 13-15" fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const NO_ICON = `<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18.5" fill="#fff" stroke="#b3141f" stroke-width="5"/><path d="M9 9l26 26" stroke="#b3141f" stroke-width="5"/></svg>`

let cleanup: (() => void) | null = null
/** Bumped on every navigation: long-running loops (Telegram wait) stop when the page they belong to is gone. */
let routeGen = 0
function go(path: string, replace = false) {
  if (replace) history.replaceState(null, '', path)
  else history.pushState(null, '', path)
  void route()
}
window.addEventListener('popstate', () => void route())
document.addEventListener('click', e => {
  const a = (e.target as HTMLElement).closest('a[data-nav]') as HTMLAnchorElement | null
  if (a && !e.metaKey && !e.ctrlKey) {
    e.preventDefault()
    go(a.getAttribute('href')!)
  }
})

const nav = (signedIn: boolean) => `
  <div class="wrap"><header class="top">
    <a href="/" data-nav class="brand"><span class="picto">${PICTO}</span>Walk-Away</a>
    <span class="net">Hyperliquid testnet · beta</span>
    <nav>${signedIn ? `<a href="/app" data-nav>Dashboard</a>` : `<a href="/start" data-nav>Sign in</a>`}</nav>
  </header></div>`

const footer = `
  <footer><div class="wrap">
    <span>Walk-Away runs on Hyperliquid <b>testnet</b> only. Not financial advice. Its key can place and cancel orders; it can never withdraw or transfer.</span>
    <a href="${REPO}" target="_blank" rel="noopener">Source on GitHub</a>
  </div></footer>`

async function route() {
  routeGen++
  cleanup?.()
  cleanup = null
  window.scrollTo(0, 0)
  const p = location.pathname
  if (p === '/start' || p === '/link') return startPage(p === '/link')
  if (p === '/app') return dashboard()
  return landing()
}

// ------------------------------------------------------------------ landing
function landing() {
  document.title = 'Walk-Away · one hold puts a stop on everything'
  app.innerHTML = `${nav(!!session())}
  <main>
    <section class="sign">
      <div class="wrap sign-inner">
        <span class="picto">${PICTO}</span>
        <div>
          <h1>One hold puts a stop on everything.</h1>
          <p class="lede">Walk-Away lives on your Even G2 glasses. Before you step away from the desk, it shows which Hyperliquid positions have no stop and what leaving would cost. Hold for 1.5 seconds and reduce-only stop-losses are on the exchange.</p>
        </div>
        <div class="sign-go">
          <a href="/start" data-nav class="btn">Set up Walk-Away ${ARROW}</a>
          <small>Free during the testnet beta. Works with MetaMask, Rabby and other browser wallets.</small>
        </div>
      </div>
      <div class="sign-strip"><div class="wrap"><span>Can't withdraw</span><span>Reduce-only</span><span>Release early, nothing sent</span><span>Testnet only</span></div></div>
    </section>

    <div class="wrap">
      <section class="demo" id="demo" aria-label="Try the lens">
        <div>
          <div class="mount"><div class="glasses"><div class="lens" aria-live="polite"></div></div></div>
          <button class="pushbar" data-hold><span data-hold-label>Press and hold · 1.5 s</span></button>
        </div>
        <div class="demo-side">
          <h3>Try the lens</h3>
          <p class="hint" data-hint>Loading the demo…</p>
          <div class="demo-controls">
            <button class="btn line small" data-tap>Tap</button>
            <button class="btn line small" data-move>Price moves +2%</button>
          </div>
          <button class="link" data-reset>Reset demo</button>
          <p class="fine">The real Walk-Away server and screens, on a simulated account. Nothing touches an exchange.</p>
        </div>
      </section>

      <section class="section" aria-label="What Walk-Away's key can and can't do">
        <div class="notice">
          <div class="can">
            <header>${SAFE_ICON}<h2>Walk-Away can</h2></header>
            <ul>
              <li><b>Place reduce-only stop-losses</b> on the losing side of a position, before liquidation.</li>
              <li><b>Move a stop to your entry</b> when a position is in profit and you hold to accept.</li>
              <li><b>Cancel orders that add risk</b>, and stops it placed itself.</li>
              <li><b>Message you on Telegram</b> when stops are placed or fill, and when you leave something uncovered.</li>
            </ul>
          </div>
          <div class="cant">
            <header>${NO_ICON}<h2>It can't</h2></header>
            <ul>
              <li><b>Withdraw or transfer</b> anything. Hyperliquid enforces this for API wallets.</li>
              <li><b>Open or grow a position</b>, or touch your own stops and take-profits.</li>
              <li><b>Send anything on a tap.</b> On the glasses only a full 1.5-second hold sends; release early and nothing goes.</li>
              <li><b>Act after 170 days.</b> The key expires on its own. Disconnect deletes it sooner.</li>
            </ul>
          </div>
          <p class="notice-foot">Every order passes a 12-rule gate on the server before it is signed. The rules and their tests are in the source.</p>
        </div>
      </section>

      <section class="section">
        <h2>Set up in three minutes</h2>
        <ol class="route">
          <li><b>Connect your wallet</b>Sign in with a free signature. Signing in doesn't authorize anything.</li>
          <li><b>Authorize Walk-Away</b>One more signature. No keys to copy, no files to edit.</li>
          <li><b>Link your glasses</b>Type the code they show, then link Telegram with one tap.</li>
        </ol>
        <a href="/start" data-nav class="btn">Set up Walk-Away ${ARROW}</a>
      </section>
    </div>
  </main>${footer}`
  const demo = document.getElementById('demo')!
  cleanup = mountDemo(demo)
}

// ------------------------------------------------------------------ wizard
type Step = 'connect' | 'fund' | 'authorize' | 'glasses' | 'telegram' | 'done'
const STEPS: [Step, string][] = [
  ['connect', 'Connect & sign in'],
  ['fund', 'Testnet account'],
  ['authorize', 'Authorize Walk-Away'],
  ['glasses', 'Link your glasses'],
  ['telegram', 'Link Telegram'],
]

function stepFor(m: Me | null, skippedTelegram: boolean, linkOnly: boolean): Step {
  if (!m) return 'connect'
  if (!m.agent && m.account && m.account.accountValue <= 0) return 'fund' // null = couldn't read it: let Authorize try
  if (!m.agent) return 'authorize'
  if (linkOnly || m.devices.length === 0) return 'glasses'
  if (m.telegram.available && !m.telegram.linked && !skippedTelegram) return 'telegram'
  return 'done'
}

async function startPage(linkOnly: boolean) {
  document.title = linkOnly ? 'Link your glasses · Walk-Away' : 'Set up · Walk-Away'
  let m: Me | null = null
  let skippedTelegram = false
  let busy = false
  let msg: { kind: 'err' | 'ok'; text: string } | null = null
  let address = await wallet.resume().catch(() => null)
  let wallets: wallet.WalletInfo[] = []
  // The link form's inputs live here so re-renders (busy, errors) never wipe them (UX review #1). No ?code= prefill:
  // a pre-filled code is a phishing aid (security review M3).
  let codeDraft = ''
  let mineDraft = false
  let noWallet = false
  let shownStep = false

  const load = async () => {
    if (!session()) return void (m = null)
    try {
      m = await me()
      if (address && m.address !== address) {
        // The wallet switched accounts: sign in again for the new one.
        saveSession(null)
        m = null
      }
    } catch (e) {
      m = null
      if (!(e instanceof ApiError && e.status === 401)) msg = { kind: 'err', text: (e as Error).message }
    }
  }
  await load()

  const render = () => {
    const step = stepFor(m, skippedTelegram, linkOnly)
    if (step === 'done') {
      if (shownStep) {
        try {
          sessionStorage.setItem('wa.welcome', '1')
        } catch {
          /* ignore */
        }
      }
      return go('/app', true)
    }
    shownStep = true
    const idx = STEPS.findIndex(([s]) => s === step)
    app.innerHTML = `${nav(!!m)}
    <main class="wizard">
      <ol class="steps" aria-label="Setup progress">${STEPS.map(([s, label], i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}"${i === idx ? ' aria-current="step"' : ''}><span class="step-no">${i < idx ? 'Done' : `Step ${i + 1}`}</span>${label}</li>`).join('')}</ol>
      <section class="panel">${panel(step)}</section>
      ${msg ? `<p class="msg ${msg.kind}">${esc(msg.text)}</p>` : ''}
    </main>${footer}`
    wire(step)
    if (msg) app.querySelector('.msg')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }

  const panel = (step: Step): string => {
    switch (step) {
      case 'connect':
        if (!address)
          return `<h2>Connect your wallet</h2>
          <p>Use the wallet that holds your Hyperliquid account. On a phone, open this page inside your wallet app's browser.</p>
          <div class="wallets">${
            wallets.length
              ? wallets.map((w, i) => `<button class="wallet" data-wallet="${i}">${w.icon ? `<img src="${esc(w.icon)}" alt="">` : ''}${esc(w.name)}</button>`).join('')
              : `<button class="btn" data-discover>Find my wallet</button>`
          }</div>${
            noWallet
              ? `<p class="fine">On a phone: <a href="https://metamask.app.link/dapp/${location.host}${location.pathname}">open this page in MetaMask</a>, or use your wallet app's built-in browser. No wallet? <a href="/#demo" data-nav>Try the demo</a>.</p>`
              : ''
          }`
        return `<h2>Sign in</h2>
          <p>Connected: <code>${short(address)}</code>. Sign a short message to prove it's you. <b>Signing in does not authorize any trade.</b></p>
          <button class="btn" data-signin ${busy ? 'disabled' : ''}>${busy ? 'Check your wallet…' : 'Sign in'}</button>
          <button class="link" data-switch>Use a different wallet</button>`
      case 'fund':
        return `<h2>Your testnet account is empty</h2>
          <p>Walk-Away protects positions on <b>Hyperliquid testnet</b>. <code>${short(m!.address)}</code> has no testnet funds yet.</p>
          <ol class="plain">
            <li>Open the <a href="https://app.hyperliquid-testnet.xyz/drip" target="_blank" rel="noopener">testnet faucet</a> with this wallet and claim 1,000 mock USDC. Hyperliquid only gives it to addresses that have deposited on mainnet once.</li>
            <li>Open a small position on the testnet <a href="https://app.hyperliquid-testnet.xyz/trade" target="_blank" rel="noopener">trade page</a>, so Walk-Away has something to protect.</li>
          </ol>
          <button class="btn" data-recheck>I've done it · check again</button>`
      case 'authorize':
        return `<h2>Authorize Walk-Away</h2>
          <p>One signature lets Walk-Away place stop-losses for you. Here's exactly what you're approving:</p>
          <ul class="facts">
            <li><span>What</span><div>A new Hyperliquid API wallet named <code>walkaway</code>, created for you</div></li>
            <li><span>Network</span><div>Hyperliquid <b>Testnet</b></div></li>
            <li class="yes"><span>Can</span><div>Place and cancel orders. Walk-Away itself only ever sends reduce-only stop-losses.</div></li>
            <li class="no"><span>Can't</span><div>Withdraw, transfer or move funds. Hyperliquid enforces this.</div></li>
            <li><span>Expires</span><div>After 170 days, on its own</div></li>
          </ul>
          <p class="fine">Your wallet shows "HyperliquidTransaction:ApproveAgent". It's a signature, not a transaction: no gas, no funds move.</p>
          <button class="btn" data-authorize ${busy ? 'disabled' : ''}>${busy ? 'Check your wallet…' : 'Authorize with one signature'}</button>`
      case 'glasses':
        return `<h2>Link your glasses</h2>
          <ol class="plain">
            <li>Install <b>Walk-Away</b> from Even Hub in the Even Realities app. During the beta, ask us for an invite (contact on our DoraHacks page).</li>
            <li>Open it on your glasses. They show a 6-character code.</li>
          </ol>
          <label class="field">Code on your glasses<input data-code maxlength="7" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="K7M 2QX" value="${esc(codeDraft)}"></label>
          <label class="check"><input type="checkbox" data-mine ${mineDraft ? 'checked' : ''}><span>This code is on <b>my</b> glasses right now</span></label>
          <button class="btn" data-link ${busy ? 'disabled' : ''}>Link glasses</button>
          ${m!.devices.length ? `<button class="link" data-skip-glasses>Done linking</button>` : `<button class="link" data-later>I'll link my glasses later</button>`}
          <p class="fine">Only type a code you're reading off your own glasses. Anyone who gave you a code could watch your positions.</p>`
      case 'telegram':
        return `<h2>Link Telegram</h2>
          <p>Get a message when stops are placed or fill, and a question if you leave positions uncovered. Answering it takes two taps.</p>
          <button class="btn" data-telegram ${busy ? 'disabled' : ''}>${busy ? 'Waiting for Telegram…' : 'Open Telegram'}</button>
          <button class="link" data-skip-telegram>Skip for now</button>
          ${busy ? '<p class="fine">Waiting for you to press <b>Start</b> in Telegram… If nothing opened, allow pop-ups and try again.</p>' : ''}`
      default:
        return ''
    }
  }

  const act = async (fn: () => Promise<void>) => {
    if (busy) return
    const gen = routeGen
    busy = true
    msg = null
    render()
    try {
      await fn()
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        m = null // the session is gone: back to Connect & sign in instead of failing every click (correctness review #4)
        msg = { kind: 'err', text: 'Your session expired. Sign in again to continue.' }
      } else msg = { kind: 'err', text: e instanceof ApiError ? friendly(e.message) : wallet.walletError(e) }
    }
    if (gen !== routeGen) return // the user navigated away mid-action: don't paint the wizard over the new page
    busy = false
    render()
  }

  const wire = (step: Step) => {
    const q = <T extends HTMLElement>(s: string) => app.querySelector<T>(s)
    q('[data-discover]')?.addEventListener('click', async () => {
      wallets = await wallet.discover()
      noWallet = !wallets.length
      if (noWallet) msg = { kind: 'err', text: 'No browser wallet found. Install MetaMask or Rabby, or open this page in your wallet app.' }
      render()
    })
    app.querySelectorAll<HTMLButtonElement>('[data-wallet]').forEach(b =>
      b.addEventListener('click', () => act(async () => void (address = await wallet.connect(wallets[Number(b.dataset.wallet)]!)))),
    )
    q('[data-switch]')?.addEventListener('click', () => {
      address = null
      void wallet.discover().then(w => ((wallets = w), render()))
    })
    q('[data-signin]')?.addEventListener('click', () =>
      act(async () => {
        const chainId = await wallet.chainId()
        const { message } = await call<{ message: string }>('POST', '/auth/challenge', { address, chainId })
        const signature = await wallet.signMessage(address!, message)
        const s = await call<{ token: string; address: string; expires: number }>('POST', '/auth/verify', { message, signature })
        saveSession(s)
        await load()
      }),
    )
    q('[data-recheck]')?.addEventListener('click', () =>
      act(async () => {
        await load()
        if (stepFor(m, skippedTelegram, linkOnly) === 'fund') msg = { kind: 'err', text: 'Still empty. Hyperliquid can take a few seconds to show new funds; check again in a moment.' }
      }),
    )
    q<HTMLInputElement>('[data-code]')?.addEventListener('input', e => (codeDraft = (e.target as HTMLInputElement).value))
    q<HTMLInputElement>('[data-mine]')?.addEventListener('change', e => (mineDraft = (e.target as HTMLInputElement).checked))
    q('[data-authorize]')?.addEventListener('click', () =>
      act(async () => {
        if (!wallet.current()) address = await wallet.resume() // reconnect if the page was reloaded
        if (!wallet.current()) throw new Error('Reconnect your wallet first (reload the page).')
        const chainId = await wallet.chainId()
        const p = await call<{ typedData: { types: Record<string, unknown> } }>('POST', '/agent/prepare', { chainId })
        const signature = await wallet.signTyped(m!.address, p.typedData)
        await call('POST', '/agent/approve', { signature })
        msg = { kind: 'ok', text: 'Walk-Away is authorized on Hyperliquid testnet.' }
        await load()
      }),
    )
    q('[data-link]')?.addEventListener('click', () =>
      act(async () => {
        if (!codeDraft.trim()) throw new Error('Type the code shown on your glasses.')
        if (!mineDraft) throw new Error('Tick the box to confirm the code is on your own glasses.')
        await call('POST', '/devices/link', { code: codeDraft, name: 'Even G2' })
        codeDraft = ''
        mineDraft = false
        msg = { kind: 'ok', text: 'Glasses linked. They switch to your positions within a few seconds.' }
        linkOnly = false
        await load()
      }),
    )
    q('[data-later]')?.addEventListener('click', () => go('/app'))
    q('[data-skip-glasses]')?.addEventListener('click', () => go('/app'))
    q('[data-skip-telegram]')?.addEventListener('click', () => ((skippedTelegram = true), render()))
    q('[data-telegram]')?.addEventListener('click', () =>
      act(async () => {
        const gen = routeGen
        const win = window.open('about:blank', '_blank')
        let url: string
        try {
          url = (await call<{ url: string }>('POST', '/telegram/start')).url
        } catch (e) {
          win?.close()
          throw e
        }
        if (win) win.location.href = url
        else location.href = url
        for (let i = 0; i < 60 && !m?.telegram.linked && gen === routeGen; i++) {
          await new Promise(r => setTimeout(r, 3000))
          if (gen === routeGen) await load()
        }
        if (gen !== routeGen) throw new Error('left the page') // act() would re-render a page we already left
      }),
    )
    if (step === 'connect' && !address && !wallets.length) void wallet.discover().then(w => ((wallets = w), w.length && render()))
  }
  render()
}

/** HL / server messages → what a person should do. The original text stays visible. */
function friendly(t: string): string {
  if (/Must deposit before performing actions/i.test(t)) return `${t} · Claim testnet USDC from the faucet first (the Testnet account step).`
  if (/full during the beta/i.test(t)) return t
  return t
}

// ------------------------------------------------------------------ dashboard
async function dashboard() {
  document.title = 'Dashboard · Walk-Away'
  if (!session()) return go('/start', true)
  let m: Me
  try {
    m = await me()
  } catch {
    return go('/start', true)
  }
  if (!m.agent) return go('/start', true)
  let welcome = false
  try {
    welcome = sessionStorage.getItem('wa.welcome') === '1'
    sessionStorage.removeItem('wa.welcome')
  } catch {
    /* ignore */
  }
  const gen = routeGen
  /** Runs a dashboard action; failures are shown instead of swallowed, and an expired session returns to sign-in. */
  const guard = (fn: () => Promise<void>) => async () => {
    try {
      await fn()
    } catch (e) {
      if (gen !== routeGen) return
      if (e instanceof ApiError && e.status === 401) return go('/start')
      render((e as Error).message || 'Something went wrong. Try again.', 'err')
    }
  }
  const render = (note = '', kind: 'ok' | 'err' = 'ok') => {
    if (gen !== routeGen) return // a late loop must not paint over the page the user moved to
    app.innerHTML = `${nav(true)}
    <main class="dash">
      <h1>Your Walk-Away</h1>
      ${note ? `<p class="msg ${kind}">${esc(note)}</p>` : ''}
      <section class="board" aria-label="Status">
        <div class="board-row">
          <h3>Account</h3>
          <div>
            ${m.account ? `<p class="big">${usd(m.account.accountValue)}</p><p>${m.account.positions} open position${m.account.positions === 1 ? '' : 's'} · <code>${short(m.address)}</code> · Hyperliquid testnet</p>` : `<p>Account data unavailable right now.</p><p><code>${short(m.address)}</code></p>`}
          </div>
          <div class="act"><a href="https://app.hyperliquid-testnet.xyz/trade" target="_blank" rel="noopener">Open Hyperliquid</a></div>
        </div>
        <div class="board-row">
          <h3>Walk-Away key</h3>
          <div>
            <p><span class="status on">Active</span></p>
            <p>API wallet <code>${short(m.agent!.address)}</code> · expires ${date(m.agent!.validUntil)}</p>
            <p class="fine">Can place and cancel orders. Can never withdraw or transfer.</p>
          </div>
          <div class="act"></div>
        </div>
        <div class="board-row">
          <h3>Glasses</h3>
          <div>
            ${m.devices.length ? `<ul class="list">${m.devices.map(d => `<li><span>${esc(d.name)} · linked ${date(d.createdAt)}</span><button class="link danger" data-remove="${esc(d.id)}">Remove</button></li>`).join('')}</ul>` : '<p><span class="status off">None linked</span></p><p>Open Walk-Away on your glasses to get a code.</p>'}
          </div>
          <div class="act"><a href="/link" data-nav class="btn line small">${m.devices.length ? 'Link another pair' : 'Link glasses'}</a></div>
        </div>
        <div class="board-row">
          <h3>Telegram</h3>
          <div>
            ${
              !m.telegram.available
                ? '<p>Telegram alerts are not available on this server.</p>'
                : m.telegram.linked
                  ? `<p><span class="status on">Linked</span></p><p>${esc(m.telegram.bot ?? '')} sends receipts, fill alerts and the "left uncovered" question.</p>`
                  : '<p><span class="status off">Not linked</span></p><p>Get receipts, fill alerts and a question when you leave positions uncovered.</p>'
            }
          </div>
          <div class="act">${m.telegram.available ? (m.telegram.linked ? '<button class="link danger" data-tg-unlink>Unlink</button>' : '<button class="btn line small" data-tg-link>Link Telegram</button>') : ''}</div>
        </div>
      </section>
      <section class="danger-zone">
        <h3>Disconnect</h3>
        <p>Deletes Walk-Away's key, your linked glasses, Telegram link and all stored state from our server. Stops already on Hyperliquid stay where they are.</p>
        <button class="btn danger" data-disconnect>Disconnect Walk-Away</button>
        <button class="link" data-signout>Sign out</button>
      </section>
    </main>${footer}`
    app.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach(b =>
      b.addEventListener('click', guard(async () => {
        await call('DELETE', `/devices/${b.dataset.remove}`)
        m = await me()
        render('Glasses removed. They need a new code to connect again.')
      })),
    )
    app.querySelector('[data-tg-unlink]')?.addEventListener('click', guard(async () => {
      await call('POST', '/telegram/unlink')
      m = await me()
      render('Telegram unlinked.')
    }))
    app.querySelector('[data-tg-link]')?.addEventListener('click', guard(async () => {
      const win = window.open('about:blank', '_blank')
      let url: string
      try {
        url = (await call<{ url: string }>('POST', '/telegram/start')).url
      } catch (e) {
        win?.close()
        throw e
      }
      if (win) win.location.href = url
      else location.href = url
      render('Waiting for you to press Start in Telegram…')
      for (let i = 0; i < 60 && !m.telegram.linked && gen === routeGen; i++) {
        await new Promise(r => setTimeout(r, 3000))
        if (gen === routeGen) m = await me()
      }
      render(m.telegram.linked ? 'Telegram linked.' : '')
    }))
    app.querySelector('[data-signout]')?.addEventListener('click', async () => {
      await call('POST', '/auth/signout').catch(() => {})
      saveSession(null)
      go('/')
    })
    app.querySelector('[data-disconnect]')?.addEventListener('click', guard(async () => {
      const until = date(m.agent!.validUntil)
      if (!confirm(`Disconnect Walk-Away?\n\nThis deletes the key from our server right away. To also revoke it on Hyperliquid before ${until}, remove the "walkaway" API wallet on app.hyperliquid-testnet.xyz/API.`)) return
      await call('POST', '/account/disconnect')
      saveSession(null)
      app.innerHTML = `${nav(false)}<main class="wizard"><section class="panel"><h2>Disconnected</h2><p>Walk-Away's key, your glasses link and Telegram link are deleted from our server. Stops already on Hyperliquid stay in place.</p><p>To revoke the key on Hyperliquid itself before ${until}, remove the <code>walkaway</code> API wallet on <a href="https://app.hyperliquid-testnet.xyz/API" target="_blank" rel="noopener">app.hyperliquid-testnet.xyz/API</a>.</p><a href="/" data-nav class="btn">Back home</a></section></main>${footer}`
    }))
  }
  render(welcome ? "All set. Open Walk-Away on your glasses; if anything has no stop, hold for 1.5 seconds." : '')
}

void route()
