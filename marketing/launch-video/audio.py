# Music, sound effects and the final mix for the ezyourlife launch video. Everything is synthesised here.
# Times are video seconds; the voiceover starts at OFFSET.
import numpy as np, soundfile as sf
from scipy import signal
SR = 44100
OFFSET = 0.35
vo, vsr = sf.read('audio/vo.wav', dtype='float32')
if vo.ndim > 1: vo = vo.mean(1)
if vsr != SR: vo = signal.resample_poly(vo, SR, vsr).astype(np.float32)
DUR = 17.3 + OFFSET + 2.4
N = int(DUR * SR)
rng = np.random.default_rng(11)
def T(n): return np.arange(n) / SR
def place(buf, x, at, g=1.0):
    i = int(at * SR); j = min(len(buf), i + len(x))
    if 0 <= i < len(buf): buf[i:j] += x[:j - i] * g
def lp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), 'low'); return signal.lfilter(b, a, x)
def hp(x, f, o=2): b, a = signal.butter(o, f / (SR / 2), 'high'); return signal.lfilter(b, a, x)
def bp(x, lo, hi, o=2): b, a = signal.butter(o, [lo / (SR / 2), hi / (SR / 2)], 'band'); return signal.lfilter(b, a, x)
def midi(m): return 440 * 2 ** ((m - 69) / 12)

def kick(g=1):
    n = int(.42 * SR); t = T(n); f = 48 + 110 * np.exp(-t * 28)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5) + lp(rng.standard_normal(n), 3000) * np.exp(-t * 90) * .25) * g
def clap():
    n = int(.3 * SR); t = T(n); x = bp(rng.standard_normal(n), 900, 4200)
    e = sum(np.exp(-np.maximum(0, t - d) * 60) * (t >= d) for d in (0, .012, .024)) / 2 + np.exp(-t * 14) * .5
    return x * e * .6
def hat(open_=False):
    n = int((.18 if open_ else .05) * SR); t = T(n); return hp(rng.standard_normal(n), 7000) * np.exp(-t * (18 if open_ else 90)) * .3
def bass(m, dur):
    n = int(dur * SR); t = T(n); f = midi(m)
    x = np.sin(2 * np.pi * f * t) + .35 * np.sign(np.sin(2 * np.pi * f * t)) * .5
    return lp(x, 400) * np.minimum(1, t / .01) * np.minimum(1, (dur - t) / .03) * .55
def pad(ms, dur, g=.12):
    n = int(dur * SR); t = T(n); x = np.zeros(n)
    for m in ms:
        for det in (-.12, .12):
            ph = np.cumsum(np.full(n, midi(m) * 2 ** (det / 12))) / SR; x += 2 * (ph % 1) - 1
    x = lp(x, 1600) * np.minimum(1, t / .3) * np.minimum(1, (dur - t) / .4)
    return x * g / len(ms)
def impact(g=1):
    n = int(1.6 * SR); t = T(n); f = 40 + 80 * np.exp(-t * 9)
    x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 2.4) + lp(rng.standard_normal(n), 1800) * np.exp(-t * 7) * .5
    return x * g
def whoosh(dur=.4):
    n = int(dur * SR); x = rng.standard_normal(n); k = np.linspace(0, 1, n)
    return (bp(x, 300, 1500) * (1 - k) + bp(x, 1500, 7000) * k) * np.sin(np.pi * k) ** 1.6 * 1.1
def riser(dur):
    n = int(dur * SR); t = T(n); f = 180 * 2 ** (t / dur * 3)
    return (np.sin(2 * np.pi * np.cumsum(f) / SR) * .25 + bp(rng.standard_normal(n), 900, 7000) * .35) * (t / dur) ** 2.2
def click():
    n = int(.03 * SR); t = T(n); return hp(rng.standard_normal(n), 2500) * np.exp(-t * 260) * .5
def chime(f, dur=1.2):
    n = int(dur * SR); t = T(n)
    return (np.sin(2 * np.pi * f * t) + .4 * np.sin(2 * np.pi * f * 2 * t)) * np.exp(-t * 4) * np.minimum(1, t / .004) * .4

# ---- music: 122 BPM, A minor (Am F C G), drums enter on the first cut ----
BPM = 122; B = 60 / BPM
music = np.zeros(N)
PROG = [(45, (57, 60, 64)), (41, (57, 60, 65)), (48, (55, 60, 64)), (43, (55, 59, 62))]
start = 1.35; end = DUR - 1.2
nb = int((end - start) / B)
for i in range(nb):
    t0 = start + i * B; bar = (i // 4) % 4; root, ch = PROG[bar]
    sale_break = 12.6 <= t0 < 14.05          # drums drop out under the riser before "+30%"
    if not sale_break:
        place(music, kick(), t0, .9)
        if i % 2 == 1: place(music, clap(), t0, .7)
        place(music, hat(), t0 + B / 2, .8); place(music, hat(), t0 + B / 4 * 3, .35)
        if i % 4 == 3: place(music, hat(True), t0 + B / 2, .6)
    place(music, bass(root - 12, B * .45), t0, .9)
    if not sale_break: place(music, bass(root, B * .2), t0 + B * .75, .6)
    if i % 4 == 0: place(music, pad(ch, B * 4 + .1), t0, 1)
place(music, pad((57, 60, 64, 69), 2.8, .16), end - .4)     # end chord rings out
place(music, pad((57, 64), 1.35, .1), 0)                      # quiet bed under the hook

sfx = np.zeros(N)
place(sfx, impact(.8), OFFSET + 0.0); place(sfx, impact(.9), OFFSET + 0.54)
for w in (1.3, 4.85, 8.3, 9.15, 9.8, 10.6, 11.55, 15.5):
    place(sfx, whoosh(.38), w - .2, .35)
for k in range(30): place(sfx, click(), OFFSET + 4.9 + k * (1.1 / 30), .5)
place(sfx, chime(1318), OFFSET + 6.85, .35); place(sfx, chime(1760, .9), OFFSET + 7.7, .3)
place(sfx, riser(1.5), OFFSET + 12.2, .5); place(sfx, impact(1.0), OFFSET + 13.68)
place(sfx, impact(.7), OFFSET + 15.2); place(sfx, chime(1046, 2), OFFSET + 15.25, .3)

# ---- mix: music ducks under the voice ----
vtrack = np.zeros(N); place(vtrack, vo, OFFSET)
envv = np.convolve(np.abs(vtrack), np.ones(int(.08 * SR)) / int(.08 * SR), 'same')
duck = 1 - .5 * np.clip(envv / .05, 0, 1)
duck = np.convolve(duck, np.ones(int(.05 * SR)) / int(.05 * SR), 'same')
mix = vtrack * 1.0 + music * .34 * duck + sfx * .5
mix = np.tanh(mix * 1.1) / np.tanh(1.1)
mix /= max(1e-6, np.abs(mix).max()) / .92
fade = np.ones(N); nf = int(.8 * SR); fade[-nf:] = np.linspace(1, 0, nf)
sf.write('audio/mix.wav', (mix * fade).astype(np.float32), SR)
print('mix', len(mix) / SR, 's')
