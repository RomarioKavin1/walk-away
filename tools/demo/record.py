"""Autonomous demo recorder for Walk-Away.
Captures the evenhub-simulator glasses (automation API :9898) at ~10 fps, keeps a side panel
(live Hyperliquid testnet book / gate output / Telegram stand-in) and captions, then renders an mp4.

usage: python3 -I record.py <repo> <outdir>
"""
import json, os, re, subprocess, sys, threading, time, urllib.request
from PIL import Image, ImageDraw, ImageFont

REPO, OUT = sys.argv[1], sys.argv[2]
SRV = os.path.join(REPO, 'server')
APP = os.path.join(REPO, 'app')
SIM = 'http://127.0.0.1:9898'
LENS_API = 'http://127.0.0.1:8787'
HL = 'https://api.hyperliquid-testnet.xyz/info'
os.makedirs(OUT, exist_ok=True)
LOG = open(os.path.join(OUT, 'run.log'), 'w')

def log(*a):
    s = time.strftime('%H:%M:%S ') + ' '.join(str(x) for x in a)
    print(s, flush=True); LOG.write(s + '\n'); LOG.flush()

def env_value(key):
    for line in open(os.path.join(SRV, '.env')):
        if line.startswith(key + '='):
            return line.split('=', 1)[1].strip()
    return ''
MASTER = env_value('HL_MASTER_ADDRESS')

def http(url, body=None, timeout=5):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers={'Content-Type': 'application/json'} if data else {})
    return urllib.request.urlopen(req, timeout=timeout).read()

def sim_input(action):
    http(SIM + '/api/input', {'action': action})

def sleep(s): time.sleep(s)

# ---------------------------------------------------------------- shared state
class State:
    def __init__(self):
        self.lock = threading.Lock()
        self.beat = ''
        self.caption = ''
        self.sub = ''
        self.panel = 'book'      # book | gate | telegram
        self.book = {'positions': [], 'orders': [], 'ok': False}
        self.gate_lines = []
        self.tg = []             # list of dicts {text, buttons, pressed}
        self.pressing = False
        self.press_label = ''
        self.badge = ''          # e.g. LIVE TESTNET / DEV FIXTURE
    def snap(self):
        with self.lock:
            return {k: (json.loads(json.dumps(v)) if isinstance(v, (list, dict)) else v)
                    for k, v in self.__dict__.items() if k != 'lock'}
ST = State()

def say(beat=None, caption=None, sub=''):
    with ST.lock:
        if beat is not None: ST.beat = beat
        if caption is not None: ST.caption = caption
        ST.sub = sub
    log('CAPTION', beat, '|', caption)

# ---------------------------------------------------------------- live testnet book
def book_loop(stop):
    while not stop.is_set():
        try:
            orders = json.loads(http(HL, {'type': 'frontendOpenOrders', 'user': MASTER}))
            ch = json.loads(http(HL, {'type': 'clearinghouseState', 'user': MASTER}))
            pos = [p['position'] for p in ch.get('assetPositions', []) if float(p['position']['szi']) != 0]
            with ST.lock:
                ST.book = {'ok': True,
                           'positions': [{'coin': p['coin'], 'szi': p['szi'], 'entry': p['entryPx'], 'upnl': p['unrealizedPnl']} for p in pos],
                           'orders': [{'coin': o['coin'], 'side': o['side'], 'sz': o['sz'], 'type': o.get('orderType', ''),
                                       'trig': o.get('triggerPx', ''), 'ro': o.get('reduceOnly', False), 'oid': o['oid']} for o in orders]}
        except Exception as e:
            log('book error', e)
        stop.wait(1.0)

# ---------------------------------------------------------------- telegram stand-in (fixture server log)
TG_RE = re.compile(r'^\[telegram:stub → \d+\] (.*)$')
BTN_RE = re.compile(r' \[((?:[^=\]]+=wa:[a-z]+:[0-9a-f]+(?:, )?)+)\]$')
def tg_loop(stop, path):
    seen = 0; ids = {}; counter = 0
    while not stop.is_set():
        try:
            lines = open(path).read().splitlines()
        except FileNotFoundError:
            lines = []
        for line in lines[seen:]:
            m = TG_RE.match(line)
            if not m: continue
            text = m.group(1)
            buttons = []
            b = BTN_RE.search(text)
            if b:
                buttons = [x.split('=')[0] for x in b.group(1).split(', ')]
                text = text[:b.start()]
            e = re.match(r'^\(edit #(\d+)\) (.*)$', text)
            with ST.lock:
                if e:
                    idx = ids.get(int(e.group(1)))
                    if idx is not None:
                        ST.tg[idx] = {'text': e.group(2).replace(' | ', '\n'), 'buttons': buttons, 'pressed': ''}
                else:
                    ST.tg.append({'text': text.replace(' | ', '\n'), 'buttons': buttons, 'pressed': ''})
                    if buttons:
                        counter += 1; ids[counter] = len(ST.tg) - 1
        seen = len(lines)
        stop.wait(0.3)

# ---------------------------------------------------------------- capture
FRAMES = []   # (t, png bytes or None, snapshot)
CAP = {'on': False}
def capture_loop(stop):
    while not stop.is_set():
        if CAP['on']:
            t = time.time()
            try:
                png = urllib.request.urlopen(SIM + '/api/screenshot/glasses', timeout=2).read()
            except Exception:
                png = None
            FRAMES.append((t, png, ST.snap()))
            dt = 0.1 - (time.time() - t)
            if dt > 0: time.sleep(dt)
        else:
            time.sleep(0.05)

SEGMENTS = []  # ('frames', start_idx, end_idx) | ('card', title, body, seconds)
def rec_start():
    CAP['on'] = True; SEGMENTS.append(['frames', len(FRAMES), None])
def rec_stop():
    CAP['on'] = False; time.sleep(0.15); SEGMENTS[-1][2] = len(FRAMES)
def card(title, body, seconds, small=''):
    SEGMENTS.append(['card', title, body, seconds, small])

def hold(seconds, label='HOLD'):
    with ST.lock: ST.pressing = True; ST.press_label = label
    sim_input('long_press'); sleep(seconds); sim_input('long_press_release')
    with ST.lock: ST.pressing = False

def tap(label='TAP'):
    with ST.lock: ST.pressing = True; ST.press_label = label
    sim_input('click'); sleep(0.4)
    with ST.lock: ST.pressing = False

def double_tap():
    with ST.lock: ST.pressing = True; ST.press_label = 'DOUBLE-TAP'
    sim_input('double_click'); sleep(0.5)
    with ST.lock: ST.pressing = False

# ---------------------------------------------------------------- process control
PROCS = {}
def start_server(fixture):
    stop_server()
    env = dict(os.environ)
    if fixture:
        env.update(WALKAWAY_FIXTURE='1', WALKAWAY_STATE_FILE=os.path.join(OUT, 'fx-state.json'),
                   TELEGRAM_STATE_FILE=os.path.join(OUT, 'fx-tg.json'), FIXTURE_DELAY_MS='300')
        for f in ('fx-state.json', 'fx-tg.json'):
            try: os.remove(os.path.join(OUT, f))
            except FileNotFoundError: pass
        cmd = ['node', '--import', 'tsx', 'src/index.ts']
    else:
        cmd = ['node', '--env-file=.env', '--import', 'tsx', 'src/index.ts']
    path = os.path.join(OUT, 'server-fixture.log' if fixture else 'server-testnet.log')
    PROCS['server'] = subprocess.Popen(cmd, cwd=SRV, env=env, stdout=open(path, 'w'), stderr=subprocess.STDOUT)
    for _ in range(60):
        try: http(LENS_API + '/api/view'); break
        except Exception: sleep(0.5)
    log('server up', 'fixture' if fixture else 'testnet')
    return path

def stop_server():
    p = PROCS.pop('server', None)
    if p: p.terminate(); p.wait(5)
    subprocess.run('lsof -ti :8787 | xargs kill 2>/dev/null', shell=True)
    sleep(1)

def restart_sim():
    subprocess.run(['pkill', '-f', 'evenhub-simulator'])
    sleep(1.5)
    sim = os.path.join(APP, 'node_modules', '.bin', 'evenhub-simulator')
    PROCS['sim'] = subprocess.Popen([sim, 'http://localhost:5173', '--automation-port', '9898'], cwd=OUT,
                                    stdout=open(os.path.join(OUT, 'sim.log'), 'a'), stderr=subprocess.STDOUT)
    for _ in range(60):
        try:
            if b'pong' in urllib.request.urlopen(SIM + '/api/ping', timeout=1).read(): break
        except Exception: pass
        sleep(0.5)
    sleep(6)  # app boot + first poll
    log('simulator up')

def npm(script, *args):
    r = subprocess.run(['npm', 'run', '-s', script, '--', *args], cwd=SRV, capture_output=True, text=True, timeout=120)
    log('npm', script, args, r.stdout[-400:], r.stderr[-200:])
    return r.stdout

def lens_view():
    return json.loads(http(LENS_API + '/api/view'))

# ================================================================ THE SCRIPT
def main():
    stop = threading.Event()
    threading.Thread(target=capture_loop, args=(stop,), daemon=True).start()
    threading.Thread(target=book_loop, args=(stop,), daemon=True).start()

    card('Walk-Away', 'A pre-flight check for your open perps,\non Even G2 glasses.', 4.5, 'Hyperliquid testnet · Track 2')
    card('The moment', 'You are about to step away from the desk.\nTwo leveraged positions are open.\nDo they all have stops?', 5)

    # ---------------- PART 1: live testnet
    start_server(False)
    restart_sim()
    with ST.lock: ST.badge = 'LIVE · HYPERLIQUID TESTNET'; ST.panel = 'book'
    sleep(2)
    rec_start()
    say('1 · Look', 'A real testnet account: ETH long, BTC short. The order book has no stops.')
    sleep(6)
    say('1 · Look', 'The lens shows what leaving would cost right now, and what one hold caps it at.')
    sleep(6)
    say('2 · Release early', 'Start a hold and let go early: nothing is sent.')
    sleep(1.2)
    hold(0.7, 'HOLD (released early)')
    sleep(3.5)
    say('3 · Hold', 'Hold 1.5 s. Walk-Away places reduce-only stop-losses through its safety gate.')
    sleep(1.5)
    hold(1.9)
    sleep(3)
    say('3 · Hold', 'The stops are real orders in the testnet book (right). ALL COVERED: safe to walk away.')
    sleep(7)
    # gate beat
    with ST.lock: ST.panel = 'gate'; ST.gate_lines = []
    say('4 · The gate', 'Can anything on your face add risk? Every action passes the gate. Live, against this account:')
    out = npm('demo:gate')
    for line in [l for l in out.splitlines() if l.strip()]:
        with ST.lock: ST.gate_lines.append(line)
        sleep(1.4)
    say('4 · The gate', 'On your phone you can do anything. On your face you can only get safer.')
    sleep(5)
    with ST.lock: ST.panel = 'book'
    say('4 · The gate', 'Double-tap exits.')
    sleep(1)
    double_tap()
    sleep(2.5)
    rec_stop()

    # ---------------- PART 2: dev fixture (Telegram + 1% move cannot be staged on testnet)
    card('The rest of the story', 'Telegram and a +1% move can\'t be staged on demand,\nso this part runs on the in-memory dev fixture.\nSame server, same gate. The lens says FIXTURE.', 6)
    fx_log = start_server(True)
    threading.Thread(target=tg_loop, args=(stop, fx_log), daemon=True).start()
    code = lens_view()['pair']['rows'][3]['text'].split()[-1]
    http(LENS_API + '/api/dev/tg', {'text': '/pair ' + code})
    sleep(0.5)
    with ST.lock: ST.tg = []
    restart_sim()
    with ST.lock: ST.badge = 'DEV FIXTURE · TELEGRAM STAND-IN'; ST.panel = 'telegram'
    rec_start()
    say('5 · Forgot', 'Another day: you check the lens, but leave without holding.')
    sleep(5)
    double_tap()
    sleep(2)
    say('5 · Forgot', 'Two minutes later, Telegram asks.')
    http(LENS_API + '/api/dev/left', {})
    sleep(4.5)
    place = re.findall(r'=(wa:place:[0-9a-f]+)', open(fx_log).read())[-1]
    with ST.lock: ST.tg[-1]['pressed'] = ST.tg[-1]['buttons'][0] if ST.tg and ST.tg[-1]['buttons'] else ''
    sleep(0.6)
    http(LENS_API + '/api/dev/tgbutton', {'data': place})
    say('5 · Forgot', 'Place, then Confirm. Answering here needs your Telegram ID and a second tap.')
    sleep(3)
    for m in ST.tg:
        if 'Confirm' in m['buttons']: m['pressed'] = 'Confirm'
    sleep(0.6)
    http(LENS_API + '/api/dev/tgbutton', {'data': place.replace('place', 'confirm')})
    sleep(4)
    say('5 · Forgot', 'Same gate, fresh data. Receipt in the chat.')
    sleep(4)
    rec_stop()

    # dinner ping
    http(LENS_API + '/api/dev/move', {'coin': 'ETH', 'pct': 0.02})
    n0 = len(ST.tg)
    for _ in range(60):
        if any('lock it in' in m['text'] for m in ST.tg[n0:]): break
        sleep(0.5)
    rec_start()
    say('6 · Dinner ping', 'Later, ETH is up. Its stop would still lose money, so Telegram pings once.')
    sleep(6)
    rec_stop()
    restart_sim()
    rec_start()
    say('6 · Dinner ping', 'Open the lens: one position, one offer. Tap leaves it, and nothing is sent.')
    sleep(6)
    say('6 · Dinner ping', 'Hold: the stop moves to entry. Worst case is now break-even.')
    sleep(1)
    hold(1.9)
    sleep(6)
    rec_stop()

    card('Walk-Away', 'Look. Hold once. Walk away.\n\nReduce-only, by construction: 12 gate rules, 145 tests.\nVerified on Hyperliquid testnet.', 6, 'github.com/RomarioKavin1/walk-away')
    stop.set()
    json.dump({'segments': SEGMENTS}, open(os.path.join(OUT, 'segments.json'), 'w'))
    import pickle
    pickle.dump(FRAMES, open(os.path.join(OUT, 'frames.pkl'), 'wb'))
    log('captured', len(FRAMES), 'frames')

if __name__ == '__main__':
    try:
        main()
    finally:
        stop_server()
        subprocess.run(['pkill', '-f', 'evenhub-simulator'])
