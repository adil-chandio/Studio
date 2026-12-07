"""The music bed for the film, synthesized here: public/kite/music.wav.

python scripts/make_music.py [--secs 112] [--out public/kite/music.wav]

Why not ElevenLabs Music: no API key in this sandbox, and the skill says never spend credits unasked.
So this is an original cue built from oscillators in numpy: a D-minor drone, a slow pad, a wind-harp
motif in a pentatonic scale, and soft frame-drum thumps on the story's act changes. It is deliberately
plain: a bed for narration, mixed ~18 dB under the voice by scripts/mix.py, not a song.

The motif is generated from a seed, so it comes out the same every run. Everything here is ours:
no sample, no third-party recording.
"""
import sys
import wave
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
args = sys.argv[1:]
SECS = float(args[args.index('--secs') + 1]) if '--secs' in args else 112.0
OUT = ROOT / (args[args.index('--out') + 1] if '--out' in args else 'public/kite/music.wav')
SR = 44100
N = int(SECS * SR)
t = np.arange(N) / SR
rng = np.random.default_rng(7)


def env(n, a=0.01, d=0.1, s=0.7, r=0.2):
    """Attack-decay-sustain-release envelope over n samples, in seconds."""
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    s = max(0, min(1, s))
    e = np.ones(n if False else n) if False else np.ones(n)
    e[:a] = np.linspace(0, 1, a) ** 0.6
    e[a:a + d] = np.linspace(1, s, d)
    e[a + d:] = s
    if r > 0:
        e[-r:] *= np.linspace(1, 0, r) ** 1.5
    return e


def note(freq, n, kind='sine', detune=0.0):
    tt = np.arange(n) / SR
    f = freq * (1 + detune)
    if kind == 'sine':
        x = np.sin(2 * np.pi * f * tt)
    elif kind == 'tri':
        x = 2 * np.abs(2 * ((tt * f) % 1) - 1) - 1
    elif kind == 'pluck':
        x = np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(4 * np.pi * f * tt) + 0.12 * np.sin(6 * np.pi * f * tt)
    else:
        x = np.sin(2 * np.pi * f * tt)
    return x


def add(buf, x, at):
    i = int(at * SR)
    j = min(len(buf), i + len(x))
    if i < len(buf):
        buf[i:j] += x[: j - i]


out = np.zeros(N)

# ---------------- the drone: D2 + A2, slowly breathing, slightly detuned (a reed sound)
D2, A2, F3, A3, C4, D4, E4, F4, G4 = 73.42, 110.0, 174.61, 220.0, 261.63, 293.66, 329.63, 349.23, 392.0
breath = 0.55 + 0.45 * np.sin(2 * np.pi * 0.037 * t)
for f, g in [(D2, 0.30), (D2 * 1.003, 0.16), (A2, 0.20), (A2 * 0.997, 0.12), (F3, 0.06)]:
    out += g * breath * note(f, N, 'tri')
# a little air under it (filtered noise, very quiet)
air = rng.normal(0, 1, N)
b = np.copy(air)
for _ in range(3):  # a crude one-pole lowpass chain
    b = np.convolve(b, np.ones(40) / 40, mode='same')
out += 0.035 * b * (0.6 + 0.4 * np.sin(2 * np.pi * 0.021 * t + 1.1))

# ---------------- the pad: slow chords, one every 8 s, Dm - Bb - F - C (a plain minor loop)
chords = [[D4, F4, A4 := A3 * 2], [A3 * 1.0, C4, F4], [F3 * 2, A3, C4 * 2], [E4, G4, C4 * 2]]
CH_LEN = 8.0
for i, c in enumerate(chords * int(SECS / CH_LEN / len(chords) + 1)):
    at = i * CH_LEN
    if at >= SECS:
        break
    n = int(min(CH_LEN + 1.5, SECS - at) * SR)
    if n < SR:
        continue
    e = env(n, a=2.2, d=1.4, s=0.55, r=3.0)
    x = np.zeros(n)
    for f in c:
        x += 0.055 * note(f * 2, n, 'sine') + 0.028 * note(f * 2.002, n, 'tri')
    add(out, x * e, at - 1.0 if at > 1.0 else at)

# ---------------- the wind-harp motif: D minor pentatonic plucks, sparse, seeded
pent = [D4, F4, G4, A3 * 2, C4 * 2, D4 * 2]
tk = 0.0
while tk < SECS - 2:
    tk += float(rng.choice([1.1, 1.35, 1.7, 2.2, 2.6]))
    if tk >= SECS - 2:
        break
    f = float(rng.choice(pent)) * float(rng.choice([1, 1, 2]))
    n = int(3.0 * SR)
    n = min(n, N - int(tk * SR))
    if n < SR // 2:
        break
    e = env(n, a=0.004, d=0.5, s=0.25, r=2.0)
    add(out, 0.075 * note(f, n, 'pluck') * e, tk)

# ---------------- the frame drum: a soft thump on the story's turns (measured, from sentence_times.txt)
TURNS = [21.1, 40.0, 45.9, 59.0, 65.9, 89.0, 98.3, 103.2]
for at in TURNS:
    n = int(1.2 * SR)
    if int(at * SR) + n > N:
        continue
    tt = np.arange(n) / SR
    pitch = 92 * np.exp(-tt * 9) + 48
    thump = np.sin(2 * np.pi * np.cumsum(pitch) / SR)
    body = 0.22 * thump * np.exp(-tt * 5.5)
    skin = 0.05 * rng.normal(0, 1, n) * np.exp(-tt * 26)
    add(out, body + skin, at)

# ---------------- the mix: soft clip, normalise, fade the very ends
out = out / (np.max(np.abs(out)) + 1e-9)
out = np.tanh(out * 0.9) * 0.9
fade = int(1.2 * SR)
out[:fade] *= np.linspace(0, 1, fade)
out[-fade:] *= np.linspace(1, 0, fade)
out = (out * 0.45 * 32767).astype(np.int16)

OUT.parent.mkdir(parents=True, exist_ok=True)
with wave.open(str(OUT), 'wb') as w:
    w.setnchannels(1)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(out.tobytes())
print(f'{OUT} {SECS:.1f} s @ {SR} Hz')
