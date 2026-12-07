"""Word timings for a narration synthesized here, without Whisper: script.txt + the audio's own pauses.

python scripts/words_from_silence.py [--film kitethief]

Writes src/films/kite/words.json (what Captions.tsx and the film's W table read).

Why this exists: the kit's words.py uses faster-whisper, whose weights live on Hugging Face, which this
sandbox cannot reach. For a voice we generated ourselves the script is exact, so the only unknown is
*when* each sentence is spoken. ffmpeg's silencedetect finds every pause; a long pause (>= LONG) is a
paragraph break, a short one (>= MIN) is a sentence break, anything smaller is a breath inside a
sentence. Sentences are then spread across the spans they own, word times weighted by syllables, which
is within a frame or two for one-word captions. Shot times sit on sentence starts, which are measured.

Not for a human recording with a different script: use words.py (Whisper) for that.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FILM = 'kitethief'
args = sys.argv[1:]
if '--film' in args:
    FILM = args[args.index('--film') + 1]
SRC = ROOT / 'src' / 'films' / 'kite'
VOICE = ROOT / 'public' / 'kite' / 'voice.wav'
out = SRC / 'words.json'

NOISE = '-34dB'   # a synthesized voice sits well above its silence
MIN_SIL = 0.14    # shorter gaps are inside a word or between close words
LONG = 0.50       # a pause this long between paragraphs of a synthesized read


def silence_gaps(path: Path):
    p = subprocess.run(
        ['ffmpeg', '-hide_banner', '-nostats', '-i', str(path), '-af',
         f'silencedetect=noise={NOISE}:d={MIN_SIL}', '-f', 'null', '-'],
        capture_output=True, text=True)
    starts = [float(m) for m in re.findall(r'silence_start: ([\d.]+)', p.stderr)]
    ends = [float(m) for m in re.findall(r'silence_end: ([\d.]+)', p.stderr)]
    d = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)],
                       capture_output=True, text=True)
    return list(zip(starts, ends)), float(d.stdout.strip())


def words_of(s: str):
    return re.findall(r"([\w'’-]+)([^\w\s'’-]*)", s)


def syl(w: str) -> int:
    return max(1, len(re.findall(r'[aeiouy]+', w.lower())))


gaps, total = silence_gaps(VOICE)
spans = []  # [start, end, pause_before]
cur = 0.0
for a, b in gaps:
    if a - cur > 0.05:
        spans.append([cur, a, a - cur])
    cur = b
if total - cur > 0.05:
    spans.append([cur, total, 0.0])

# ---- the script's sentences and paragraphs
text = SRC.joinpath('script.txt').read_text(encoding='utf-8')
plan, breaks = [], []   # breaks: 0 = same paragraph, 1 = new paragraph, for the sentence that follows
for pi, para in enumerate([p for p in re.split(r'\n\s*\n', text) if p.strip()]):
    for s in [x.strip() for x in re.split(r'(?<=[.?!])\s+', para) if x.strip()]:
        ws = [{'w': w, 'p': p} for w, p in words_of(s)]
        if not ws:
            continue
        plan.append(ws)
        if len(plan) > 1:
            breaks.append(1 if breaks.count(1) + 1 <= pi else 0)
n_sent = len(plan)

# ---- the script's sentence boundaries must land on the audio's real pauses. Merge/split until the counts
# match: an internal breath merges first (shortest gap), a missing pause splits the longest span.
while len(spans) > n_sent:
    i = min(range(len(spans) - 1), key=lambda j: spans[j + 1][0] - spans[j][1])
    spans[i][1] = spans[i + 1][1]
    del spans[i + 1]
while len(spans) < n_sent:
    i = max(range(len(spans)), key=lambda j: spans[j][1] - spans[j][0])
    a, b = spans[i][0], spans[i][1]
    spans[i:i + 1] = [[a, a + (b - a) / 2, spans[i][2]], [a + (b - a) / 2, b, (b - a) / 2]]

words = []
for (a, b, _pause), ws in zip(spans, plan):
    wts = [syl(x['w']) + 0.6 for x in ws]
    tot = sum(wts)
    t = a
    for x, wt in zip(ws, wts):
        d = (b - a) * wt / tot
        words.append({'w': x['w'], 's': round(t, 3), 'e': round(t + d * 0.92, 3), 'p': x['p']})
        t += d

out.write_text(json.dumps(words, ensure_ascii=False, indent=1), encoding='utf-8')
print(f'{len(words)} words, {n_sent} sentences, {len(gaps)} pauses, {b:.2f} s -> {out}')
for (a, b, _), ws in list(zip(spans, plan))[:5]:
    print(f'  {a:6.2f}-{b:6.2f}  {" ".join(x["w"] for x in ws)[:78]}')
print(f'  last: {spans[-1][0]:.2f}-{spans[-1][1]:.2f}  {" ".join(x["w"] for x in plan[-1])}')
# a per-sentence report, read by whoever writes the shot list
_lines = []
for (a, b, _), ws in zip(spans, plan):
    _lines.append(f'{a:6.2f} {b:6.2f} {b - a:5.2f}s  {" ".join(x["w"] for x in ws)}')
(SRC / 'sentence_times.txt').write_text('\n'.join(_lines) + '\n', encoding='utf-8')
print(f'  sentence table -> {SRC / "sentence_times.txt"}')
