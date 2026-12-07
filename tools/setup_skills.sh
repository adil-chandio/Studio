#!/usr/bin/env bash
# Set up the two free Claude Code video skills this repo uses, from their READMEs:
#   reverse-video  https://github.com/kelano86/reverse-video   (measurement: ffmpeg, OpenCV, Whisper, Demucs, AST/CLAP)
#   style-short    https://github.com/kelano86/style-short     (Remotion 4 + three.js kit that builds the Short)
#
# Idempotent: re-run it after a sandbox refresh and it only redoes what is missing.
# Everything heavy lands OUTSIDE Git, and .claude/skills/*/.venv is Git-ignored:
#   $HOME/.studio-tools/ffmpeg + ffprobe      static builds (no root apt in the sandboxed agent)
#   $HOME/.studio-tools/chromium              Chromium for Remotion, because remotion.media is unreachable here
#   .claude/skills/reverse-video/.venv      its Python venv (CPU torch, ~6 GB)
#
# Usage:  bash tools/setup_skills.sh [--check]
#   --check   only report what is missing, change nothing
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SKILLS="$ROOT/.claude/skills"
OPT="${STUDIO_TOOLS_DIR:-$HOME/.studio-tools}"
RV="$SKILLS/reverse-video"
PY="$RV/.venv/bin/python"
CHECK=0
[[ "${1:-}" == "--check" ]] && CHECK=1

say() { printf '%s\n' "$*"; }
ok()  { printf '  ok      %s\n' "$*"; }
miss(){ printf '  MISSING %s\n' "$*"; }

run() { if [[ $CHECK -eq 1 ]]; then say "  would run: $*"; else "$@"; fi; }

# ---------------------------------------------------------------- 0. skills
say "Skills"
for s in reverse-video style-short; do
  if [[ -f "$SKILLS/$s/SKILL.md" ]]; then ok "$s (SKILL.md present)"
  else miss "$s — run: git clone https://github.com/kelano86/$s \"$SKILLS/$s\""; fi
done

# ---------------------------------------------------------------- 1. node + uv
say "Programs"
command -v node >/dev/null || { say "  node is required (18+). Install it, then re-run."; exit 1; }
ok "node $(node -v)"
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null && ok "ffmpeg on PATH ($(command -v ffmpeg))"

UV="$HOME/.local/bin/uv"
if ! command -v uv >/dev/null && [[ ! -x $UV ]]; then
  say "  installing uv with pip"
  run pip3 install --user --break-system-packages uv || run pip3 install --user uv
fi
UV=$(command -v uv || echo "$UV")
ok "uv $($UV --version 2>/dev/null || echo '?')"

# ---------------------------------------------------------------- 2. ffmpeg
if ! command -v ffmpeg >/dev/null; then
  mkdir -p "$OPT"
  if [[ ! -x "$OPT/ffmpeg" || ! -x "$OPT/ffprobe" ]]; then
    say "  fetching static ffmpeg + ffprobe"
    W=$(mktemp -d)
    # ffmpeg: imageio-ffmpeg ships a static linux build inside its wheel (public record: pypi.org/simple/imageio-ffmpeg)
    run python3 -m pip download --no-deps -d "$W/ifm" imageio-ffmpeg
    # ffprobe: the installer package publishes a static binary (public record: registry.npmjs.org/@ffprobe-installer)
    ( cd "$W" && run npm pack @ffprobe-installer/linux-x64 >/dev/null )
    if [[ $CHECK -eq 0 ]]; then
      python3 - "$W" "$OPT" <<'PY'
import glob, os, shutil, sys, tarfile, zipfile
w, opt = sys.argv[1], sys.argv[2]
whl = glob.glob(os.path.join(w, "ifm", "*.whl"))[0]
with zipfile.ZipFile(whl) as z:
    name = [n for n in z.namelist() if n.rsplit("/", 1)[-1].startswith("ffmpeg-linux")][0]
    with z.open(name) as src, open(os.path.join(opt, "ffmpeg"), "wb") as dst:
        shutil.copyfileobj(src, dst)
tgz = glob.glob(os.path.join(w, "ffprobe-installer-linux-x64-*.tgz"))[0]
with tarfile.open(tgz) as t:
    t.extractall(w)
src = os.path.join(w, "package", "ffprobe")
shutil.copy2(src, os.path.join(opt, "ffprobe"))
for exe in ("ffmpeg", "ffprobe"):
    os.chmod(os.path.join(opt, exe), 0o755)
print("  ffmpeg/ffprobe ->", opt)
PY
    fi
    rm -rf "$W"
  fi
  if [[ $CHECK -eq 0 ]]; then
    export PATH="$OPT:$PATH"
    ok "ffmpeg $("$OPT/ffmpeg" -version 2>/dev/null | head -1 | cut -d' ' -f1-3)"
  fi
fi

# ---------------------------------------------------------------- 3. venv
say "reverse-video Python venv (CPU torch)"
if [[ -x "$PY" ]] && "$PY" -I -c 'import cv2, onnxruntime, faster_whisper, demucs, torch, transformers, rapidocr_onnxruntime' 2>/dev/null; then
  ok "venv ready ($("$PY" -I -c 'import torch;print(torch.__version__)'))"
else
  if [[ ! -x "$PY" ]]; then
    run "$UV" venv --python 3.11 "$RV/.venv"
  fi
  # --torch-backend cpu resolves to the same wheel from pypi.org (download.pytorch.org is blocked here)
  run "$UV" pip install --python "$PY" \
      numpy scipy pillow opencv-python-headless onnxruntime faster-whisper yt-dlp \
      pyclipper shapely pyyaml six demucs torch transformers
  run "$UV" pip install --python "$PY" --no-deps rapidocr_onnxruntime
fi

# ---------------------------------------------------------------- 4. doctor
if [[ $CHECK -eq 0 && -x "$PY" ]]; then
  say "reverse-video doctor"
  ( cd "$RV" && PATH="$OPT:$PATH" "$PY" -I scripts/doctor.py | tail -n 12 )
fi

# ---------------------------------------------------------------- 5. chromium for Remotion
say "Chromium for Remotion (remotion.media is not reachable from this sandbox)"
if [[ -x "$OPT/chromium/chrome" ]]; then
  ok "chromium $("$OPT/chromium/chrome" --version 2>/dev/null | cut -d' ' -f2)"
else
  say "  fetching @sparticuz/chromium from npm and unpacking it"
  run mkdir -p "$OPT/chromium-libs"
  if [[ $CHECK -eq 0 ]]; then
    W=$(mktemp -d); ( cd "$W" && npm pack @sparticuz/chromium >/dev/null )
    python3 - "$W" "$OPT" <<'PY'
import brotli, glob, os, sys, tarfile
w, opt = sys.argv[1], sys.argv[2]
tgz = glob.glob(os.path.join(w, "sparticuz-chromium-*.tgz"))[0]
with tarfile.open(tgz) as t:
    t.extractall(w)
p = os.path.join(w, "package")
os.makedirs(os.path.join(opt, "chromium"), exist_ok=True)
def unbrotli(name, out):
    with open(os.path.join(p, "bin", name), "rb") as f, open(out, "wb") as g:
        g.write(brotli.decompress(f.read()))
unbrotli("chromium.br", os.path.join(opt, "chromium", "chrome"))
os.makedirs(os.path.join(opt, "chromium-libs"), exist_ok=True)
for name in ("al2023.tar.br", "swiftshader.tar.br"):
    out = os.path.join(w, name.replace(".br", ""))
    unbrotli(name, out)
    with tarfile.open(out) as t:
        t.extractall(os.path.join(opt, "chromium-libs") if "al2023" in name else os.path.join(opt, "chromium"))
os.chmod(os.path.join(opt, "chromium", "chrome"), 0o755)
print("  chromium ->", os.path.join(opt, "chromium"))
PY
    rm -rf "$W"
  fi
fi
CHROME="$OPT/chromium/chrome"
LIBS="$OPT/chromium-libs/lib:$OPT/chromium"
if [[ -x "$CHROME" ]] && LD_LIBRARY_PATH="$LIBS" "$CHROME" --version >/dev/null 2>&1; then
  ok "chromium runs with LD_LIBRARY_PATH=$LIBS"
elif [[ -x "$CHROME" ]]; then
  printf '  WARNING chromium will not start; check its shared libraries\n'
fi

# ---------------------------------------------------------------- 6. PATH profile
PROFILE_LINE='export PATH="$HOME/.studio-tools:$PATH"'
if [[ $CHECK -eq 0 ]]; then
  for f in "$HOME/.bashrc" "$HOME/.profile"; do
    touch "$f"
    grep -qF "$PROFILE_LINE" "$f" || printf '\n# studio skills (reverse-video / style-short)\n%s\n' "$PROFILE_LINE" >> "$f"
  done
  ok "PATH entry written to ~/.bashrc and ~/.profile"
fi

# ---------------------------------------------------------------- 7. kit packages
say "style-short kit (Remotion 4 + three.js)"
if [[ -d "$SKILLS/style-short/kit" ]]; then
  ok "kit at $SKILLS/style-short/kit (each new film copies it, then runs npm install)"
fi

say ""
say "Set for later shells, and use it in this one:"
say "  export PATH=$OPT:\$PATH"
say "  export REMOTION_BROWSER=$CHROME"
say "  export REMOTION_GL=swangle"
say "  export LD_LIBRARY_PATH=$LIBS"
if [[ $CHECK -eq 1 ]]; then say "(check only: nothing was changed)"; fi
