#!/usr/bin/env bash
# One round of the loop: stills from a shot list -> a contact sheet -> a row in REVISIONS.md.
#   bash scripts/round.sh <frame> [<frame> ...]
# The loop's rule (references/loop.md): one measured or seen gap per round, the numbers before and after.
# This box renders on the CPU (no GPU): a still costs ~35-60 s and the full film ~2 h, so a round is a
# handful of stills plus a range render when motion matters, not a whole film every time.
set -euo pipefail
cd "$(dirname "$0")/.."
N=$(ls -d out/rounds/*/ 2>/dev/null | wc -l)
N=$((N + 1))
DIR="out/rounds/r$(printf '%02d' "$N")"
mkdir -p "$DIR/stills"
echo "== round $N -> $DIR"
PY=/home/user/Studio/.claude/skills/reverse-video/.venv/bin/python
bash scripts/run-env.sh node scripts/stills.mjs "$@" --id KiteThief --quality 0 --out "$DIR/stills"
"$PY" -I scripts/sheet.py "$DIR/stills" "$DIR/sheet.jpg"
echo "wrote $DIR/sheet.jpg"
