import './style.css'
import { ApiError, call, me, saveSession, session, type Me } from './api.ts'
import { mountDemo } from './lens.ts'
import * as wallet from './wallet.ts'

const REPO = (import.meta.env.VITE_REPO_URL as string | undefined) || 'https://github.com/RomarioKavin1/walk-away'
const app = document.getElementById('app')!
const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`
const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
const usd = (n: number) => `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`

let cleanup: (() => void) | null = null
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
  <header class="top">
    <a href="/" data-nav class="brand"><span class="dot"></span>Walk-Away</a>
    <span class="pill">Hyperliquid testnet · beta</span>
    <nav>${signedIn ? `<a href="/app" data-nav>Dashboard</a>` : `<a href="/start" data-nav class="btn small">Get started</a>`}</nav>
  </header>`

const footer = `
  <footer>
    <span>Walk-Away runs on Hyperliquid <b>testnet</b> only. Not financial advice. Its key can place and cancel orders; it can never withdraw or transfer.</span>
    <a href="${REPO}" target="_blank" rel="noopener">Source on GitHub</a>
  </footer>`

async function route() {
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
  <main class="landing">
    <section class="hero">
      <div class="hero-copy">
        <h1>One hold puts a stop on everything.</h1>
        <p class="lede">Walk-Away lives on your Even G2 glasses. Before you step away from the desk, it shows which Hyperliquid positions have no stop and what leaving would cost. Hold for 1.5 seconds and reduce-only stop-losses are on the exchange.</p>
        <div class="cta-row">
          <a href="/start" data-nav class="btn">Set up Walk-Away</a>
          <a href="#demo" class="btn ghost">Try the lens</a>
        </div>
        <p class="fine">Free during the testnet beta · works with MetaMask, Rabby and other browser wallets.</p>
      </div>
      <div class="hero-lens" id="demo">
        <div class="glasses"><div class="lens" aria-live="polite"></div></div>
        <div class="demo-controls">
          <button class="btn" data-hold>Hold 1.5 s</button>
          <button class="btn ghost" data-tap>Tap</button>
          <button class="btn ghost" data-move>Price moves +2%</button>
          <button class="link" data-reset>Reset demo</button>
        </div>
        <p class="hint" data-hint>Loading the demo…</p>
        <p class="fine">Demo: the real Walk-Away server and screens, on a simulated account. Nothing touches an exchange.</p>
      </div>
    </section>

    <section class="promises">
      <div><h3>It can't take your money</h3><p>Walk-Away's key is a Hyperliquid API wallet. The exchange lets it place and cancel orders, never withdraw or transfer. It expires on its own after 170 days.</p></div>
      <div><h3>It only makes you safer</h3><p>Every order passes a 12-rule gate: reduce-only stop-losses on the losing side, never anything that adds risk. Releasing early sends nothing.</p></div>
      <div><h3>You can see every order</h3><p>Stops appear in your open orders on Hyperliquid. Telegram tells you when stops are placed or fill, and asks if you leave something uncovered.</p></div>
    </section>

    <section class="how">
      <h2>Set up in three minutes</h2>
      <ol>
        <li><b>Connect your wallet</b> and sign in. Signing in doesn't authorize anything.</li>
        <li><b>Authorize Walk-Away</b> with one signature. No keys to copy, no files to edit.</li>
        <li><b>Link your glasses</b> by typing the code they show, then link Telegram with one tap.</li>
      </ol>
      <a href="/start" data-nav class="btn">Get started</a>
    </section>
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
  if (!m.agent && (!m.account || m.account.accountValue <= 0)) return 'fund'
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
      <ol class="stepper">${STEPS.map(([s, label], i) => `<li class="${i < idx ? 'done' : i === idx ? 'now' : ''}"><span>${i < idx ? '✓' : i + 1}</span>${label}</li>`).join('')}</ol>
      <section class="card">${panel(step)}</section>
      ${msg ? `<p class="msg ${msg.kind}">${esc(msg.text)}</p>` : ''}
    </main>${footer}`
    wire(step)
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
            <li><span>What</span>A new Hyperliquid API wallet named <code>walkaway</code>, created for you</li>
            <li><span>Network</span>Hyperliquid <b>Testnet</b></li>
            <li><span>Can</span>Place and cancel orders. Walk-Away itself only ever sends reduce-only stop-losses.</li>
            <li><span>Can't</span>Withdraw, transfer or move funds. Hyperliquid enforces this.</li>
            <li><span>Expires</span>After 170 days, on its own</li>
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
    busy = true
    msg = null
    render()
    try {
      await fn()
    } catch (e) {
      msg = { kind: 'err', text: e instanceof ApiError ? friendly(e.message) : wallet.walletError(e) }
    }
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
        const win = window.open('about:blank', '_blank')
        const { url } = await call<{ url: string }>('POST', '/telegram/start')
        if (win) win.location.href = url
        else location.href = url
        for (let i = 0; i < 60 && !m?.telegram.linked; i++) {
          await new Promise(r => setTimeout(r, 3000))
          await load()
        }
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
  const render = (note = '') => {
    app.innerHTML = `${nav(true)}
    <main class="dash">
      <h1>Your Walk-Away</h1>
      ${note ? `<p class="msg ok">${esc(note)}</p>` : ''}
      <section class="grid">
        <div class="card">
          <h3>Account</h3>
          <p><code>${short(m.address)}</code> · Hyperliquid testnet</p>
          ${m.account ? `<p class="big">${usd(m.account.accountValue)}</p><p>${m.account.positions} open position${m.account.positions === 1 ? '' : 's'}</p>` : '<p>Account data unavailable right now.</p>'}
          <a href="https://app.hyperliquid-testnet.xyz/trade" target="_blank" rel="noopener">Open Hyperliquid testnet ↗</a>
        </div>
        <div class="card">
          <h3>Walk-Away key</h3>
          <p>API wallet <code>${short(m.agent!.address)}</code></p>
          <p>Expires ${date(m.agent!.validUntil)}</p>
          <p class="fine">Can place and cancel orders. Can never withdraw or transfer.</p>
        </div>
        <div class="card">
          <h3>Glasses</h3>
          ${m.devices.length ? `<ul class="list">${m.devices.map(d => `<li><span>${esc(d.name)} · linked ${date(d.createdAt)}</span><button class="link danger" data-remove="${esc(d.id)}">Remove</button></li>`).join('')}</ul>` : '<p>No glasses linked yet.</p>'}
          <a href="/link" data-nav class="btn small">Link glasses</a>
        </div>
        <div class="card">
          <h3>Telegram</h3>
          ${
            !m.telegram.available
              ? '<p>Telegram alerts are not available on this server.</p>'
              : m.telegram.linked
                ? `<p>Linked to ${esc(m.telegram.bot ?? '')}. You get receipts, fill alerts and the "left uncovered" question.</p><button class="link danger" data-tg-unlink>Unlink</button>`
                : `<p>Not linked.</p><button class="btn small" data-tg-link>Link Telegram</button>`
          }
        </div>
      </section>
      <section class="card danger-zone">
        <h3>Disconnect</h3>
        <p>Deletes Walk-Away's key, your linked glasses, Telegram link and all stored state from our server. Stops already on Hyperliquid stay where they are.</p>
        <button class="btn danger" data-disconnect>Disconnect Walk-Away</button>
        <button class="link" data-signout>Sign out</button>
      </section>
    </main>${footer}`
    app.querySelectorAll<HTMLButtonElement>('[data-remove]').forEach(b =>
      b.addEventListener('click', async () => {
        await call('DELETE', `/devices/${b.dataset.remove}`)
        m = await me()
        render('Glasses removed. They need a new code to connect again.')
      }),
    )
    app.querySelector('[data-tg-unlink]')?.addEventListener('click', async () => {
      await call('POST', '/telegram/unlink')
      m = await me()
      render('Telegram unlinked.')
    })
    app.querySelector('[data-tg-link]')?.addEventListener('click', async () => {
      const win = window.open('about:blank', '_blank')
      let url: string
      try {
        url = (await call<{ url: string }>('POST', '/telegram/start')).url
      } catch (e) {
        win?.close()
        return render((e as Error).message)
      }
      if (win) win.location.href = url
      else location.href = url
      render('Waiting for you to press Start in Telegram…')
      for (let i = 0; i < 60 && !m.telegram.linked; i++) {
        await new Promise(r => setTimeout(r, 3000))
        m = await me()
      }
      render(m.telegram.linked ? 'Telegram linked.' : '')
    })
    app.querySelector('[data-signout]')?.addEventListener('click', async () => {
      await call('POST', '/auth/signout').catch(() => {})
      saveSession(null)
      go('/')
    })
    app.querySelector('[data-disconnect]')?.addEventListener('click', async () => {
      const until = date(m.agent!.validUntil)
      if (!confirm(`Disconnect Walk-Away?\n\nThis deletes the key from our server right away. To also revoke it on Hyperliquid before ${until}, remove the "walkaway" API wallet on app.hyperliquid-testnet.xyz/API.`)) return
      await call('POST', '/account/disconnect')
      saveSession(null)
      app.innerHTML = `${nav(false)}<main class="wizard"><section class="card"><h2>Disconnected</h2><p>Walk-Away's key, your glasses link and Telegram link are deleted from our server. Stops already on Hyperliquid stay in place.</p><p>To revoke the key on Hyperliquid itself before ${until}, remove the <code>walkaway</code> API wallet on <a href="https://app.hyperliquid-testnet.xyz/API" target="_blank" rel="noopener">app.hyperliquid-testnet.xyz/API</a>.</p><a href="/" data-nav class="btn">Back home</a></section></main>${footer}`
    })
  }
  render(welcome ? "All set. Open Walk-Away on your glasses; if anything has no stop, hold for 1.5 seconds." : '')
}

void route()
