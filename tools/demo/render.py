"""Render frames.pkl + segments.json (from record.py) to an mp4.  usage: python3 -I render.py <outdir> <video.mp4>"""
import io, json, os, pickle, subprocess, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

OUT, VIDEO = sys.argv[1], sys.argv[2]
W, H = 1920, 1080
BG = (10, 14, 12); INK = (232, 238, 234); DIM = (140, 152, 146); GREEN = (64, 255, 96); AMBER = (255, 196, 64); RED = (255, 99, 88)
PANEL = (20, 26, 23); LINE = (44, 54, 49)
SANS = '/System/Library/Fonts/SFNS.ttf'; MONO = '/System/Library/Fonts/SFNSMono.ttf'
def F(size, mono=False): return ImageFont.truetype(MONO if mono else SANS, size)
f_title, f_body, f_small = F(84), F(40), F(28)
f_beat, f_cap, f_sub = F(30), F(38), F(26)
f_ph, f_p, f_pm = F(26), F(24), F(20, True)

GX, GY, GS = 60, 150, 2            # glasses position + scale (576x288 -> 1152x576)
PX, PY, PW, PH = 1260, 150, 600, 576

def wrap(draw, text, font, width):
    lines = []
    for para in text.split('\n'):
        words = para.split(' '); cur = ''
        for w in words:
            t = (cur + ' ' + w).strip()
            if draw.textlength(t, font=font) <= width: cur = t
            else:
                if cur: lines.append(cur)
                cur = w
        lines.append(cur)
    return lines

def card_img(title, body, small):
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
    d.text((W // 2, 380), title, font=f_title, fill=GREEN, anchor='mm')
    y = 480
    for line in body.split('\n'):
        d.text((W // 2, y), line, font=f_body, fill=INK, anchor='mm'); y += 58
    if small: d.text((W // 2, H - 110), small, font=f_small, fill=DIM, anchor='mm')
    return im

def glasses(im, png):
    d = ImageDraw.Draw(im)
    d.rounded_rectangle((GX - 14, GY - 14, GX + 576 * GS + 14, GY + 288 * GS + 14), 22, fill=(0, 0, 0), outline=LINE, width=2)
    if png:
        g = Image.open(io.BytesIO(png)).convert('RGBA')
        black = Image.new('RGBA', g.size, (0, 0, 0, 255))
        g = Image.alpha_composite(black, g).convert('RGB').resize((576 * GS, 288 * GS), Image.LANCZOS)
        im.paste(g, (GX, GY))
    else:
        d.text((GX + 576, GY + 288), 'app closed', font=f_p, fill=(60, 70, 65), anchor='mm')
    d.text((GX, GY + 288 * GS + 30), 'Even G2 lens · evenhub-simulator 0.9.5 (576×288, real app)', font=f_sub, fill=DIM)

def panel_book(d, s):
    b = s['book']; y = PY + 70
    d.text((PX + 24, PY + 22), 'Hyperliquid testnet · live account', font=f_ph, fill=INK)
    d.text((PX + 24, y), 'POSITIONS', font=f_pm, fill=DIM); y += 36
    for p in b['positions']:
        side = 'long' if float(p['szi']) > 0 else 'short'
        d.text((PX + 24, y), f"{p['coin']:<4} {side:<5} {abs(float(p['szi'])):g} @ {float(p['entry']):g}", font=f_pm, fill=INK); y += 32
    if not b['positions']: d.text((PX + 24, y), '(none)', font=f_pm, fill=DIM); y += 32
    y += 24
    d.text((PX + 24, y), 'OPEN ORDERS', font=f_pm, fill=DIM); y += 36
    if not b['orders']:
        d.text((PX + 24, y), 'none · no stops in the book', font=f_pm, fill=RED)
    for o in b['orders']:
        side = 'sell' if o['side'] == 'A' else 'buy'
        d.text((PX + 24, y), f"{o['coin']:<4} {o['type'] or 'order'}", font=f_pm, fill=GREEN); y += 30
        d.text((PX + 44, y), f"{side} {float(o['sz']):g} · trigger {float(o['trig'] or 0):g}{' · reduce-only' if o['ro'] else ''}", font=f_pm, fill=INK); y += 38
    d.text((PX + 24, PY + PH - 40), 'polled every 1 s from api.hyperliquid-testnet.xyz', font=F(18), fill=DIM)

def panel_gate(d, s):
    d.text((PX + 24, PY + 22), 'Gate · live testnet state', font=f_ph, fill=INK)
    d.text((PX + 24, PY + 56), '$ npm run demo:gate', font=f_pm, fill=DIM)
    y = PY + 96
    for line in s['gate_lines']:
        if line.startswith('REFUSED'):
            body = line[len('REFUSED'):].strip()
            what, _, rule = body.rpartition('[')
            d.text((PX + 24, y), 'REFUSED', font=f_pm, fill=RED)
            d.text((PX + PW - 24, y), '[' + rule, font=f_pm, fill=DIM, anchor='ra')
            y += 26; d.text((PX + 44, y), what.strip(), font=f_pm, fill=INK); y += 36
        else:
            for l in wrap(d, line, f_pm, PW - 50):
                d.text((PX + 24, y), l, font=f_pm, fill=GREEN if 'nothing sent' in line else DIM); y += 28
            y += 10

import re as _re
def clean(t): return _re.sub(r'[\U00010000-\U0010FFFF\uFE0F]', '', t).strip()
CAPTION_FIX = {'Hold: the stop moves to entry. Worst case is now break-even.': 'Hold: the ETH stop moves to entry. If it fills, ETH breaks even.'}

def panel_tg(d, s):
    d.text((PX + 24, PY + 22), 'Telegram · @walkaway_dev_bot (stand-in)', font=f_ph, fill=INK)
    msgs = s['tg'][-4:]
    # lay out bottom-up
    blocks = []
    for m in msgs:
        lines = []
        for l in wrap(d, clean(m['text']), f_p, PW - 80): lines.append(l)
        blocks.append((lines, m['buttons'], m['pressed']))
    y = PY + PH - 20
    for lines, buttons, pressed in reversed(blocks):
        bh = 30 * len(lines) + 24 + (50 if buttons else 0)
        top = y - bh
        if top < PY + 70: break
        d.rounded_rectangle((PX + 20, top, PX + PW - 20, y), 16, fill=(32, 44, 38))
        ty = top + 12
        for l in lines: d.text((PX + 36, ty), l, font=f_p, fill=INK); ty += 30
        if buttons:
            bw = (PW - 72) // len(buttons); bx = PX + 32
            for b in buttons:
                on = b == pressed
                d.rounded_rectangle((bx, ty + 4, bx + bw - 8, ty + 42), 10, fill=GREEN if on else (52, 66, 58))
                d.text((bx + (bw - 8) // 2, ty + 23), b, font=f_p, fill=(0, 0, 0) if on else INK, anchor='mm'); bx += bw
        y = top - 14

def frame_img(png, s):
    im = Image.new('RGB', (W, H), BG); d = ImageDraw.Draw(im)
    d.text((GX - 14, 52), s['beat'], font=f_beat, fill=GREEN)
    if s['badge']:
        col = GREEN if s['badge'].startswith('LIVE') else AMBER
        tw = d.textlength(s['badge'], font=f_sub)
        d.rounded_rectangle((W - 60 - tw - 30, 44, W - 60, 92), 12, outline=col, width=2)
        d.text((W - 60 - tw / 2 - 15, 68), s['badge'], font=f_sub, fill=col, anchor='mm')
    glasses(im, png)
    d.rounded_rectangle((PX, PY - 14, PX + PW, PY + PH + 14), 18, fill=PANEL, outline=LINE, width=2)
    {'book': panel_book, 'gate': panel_gate, 'telegram': panel_tg}[s['panel']](d, s)
    if s['pressing']:
        yb = GY + 288 * GS + 44; xr = GX + 576 * GS
        tw = d.textlength('ring: ' + s['press_label'], font=f_sub)
        d.ellipse((xr - tw - 44, yb - 14, xr - tw - 16, yb + 14), fill=AMBER)
        d.text((xr, yb), 'ring: ' + s['press_label'], font=f_sub, fill=AMBER, anchor='rm')
    y = 830
    for l in wrap(d, CAPTION_FIX.get(s['caption'], s['caption']), f_cap, W - 140):
        d.text((W // 2, y), l, font=f_cap, fill=INK, anchor='mm'); y += 52
    return im

seg = json.load(open(os.path.join(OUT, 'segments.json')))['segments']
frames = pickle.load(open(os.path.join(OUT, 'frames.pkl'), 'rb'))
fd = os.path.join(OUT, 'frames'); os.makedirs(fd, exist_ok=True)
for f in os.listdir(fd): os.remove(os.path.join(fd, f))
lst = []; n = 0
for sg in seg:
    if sg[0] == 'card':
        p = os.path.join(fd, f'{n:05d}.jpg'); n += 1
        card_img(sg[1], sg[2], sg[4]).save(p, quality=92); lst.append((p, sg[3]))
    else:
        a, b = sg[1], sg[2]
        for i in range(a, b):
            t, png, s = frames[i]
            dur = (frames[i + 1][0] - t) if i + 1 < b else 0.1
            p = os.path.join(fd, f'{n:05d}.jpg'); n += 1
            frame_img(png, s).save(p, quality=90); lst.append((p, max(0.033, min(dur, 1.0))))
with open(os.path.join(OUT, 'concat.txt'), 'w') as c:
    for p, dur in lst: c.write(f"file '{p}'\nduration {dur:.3f}\n")
    c.write(f"file '{lst[-1][0]}'\n")
total = sum(d for _, d in lst)
print('images', n, 'duration', round(total, 1), 's')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', os.path.join(OUT, 'concat.txt'),
                '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-movflags', '+faststart', VIDEO], check=True)
print('wrote', VIDEO)
