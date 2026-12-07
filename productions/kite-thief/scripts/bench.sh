#!/usr/bin/env bash
# Time render settings on one shot: bash scripts/bench.sh
set -euo pipefail
cd "$(dirname "$0")/.."
run() { # label, then VAR=value pairs
  local label=$1; shift
  local t0=$(date +%s)
  if ! env "$@" bash scripts/run-env.sh node scripts/render.mjs --id KiteThief --name "bench_$label" --quality 0 --concurrency 1 --from 1770 --to 1775 >"out/kite/bench_$label.log" 2>&1; then
    echo "$label FAILED"; tail -3 "out/kite/bench_$label.log"; return
  fi
  echo "$label: $(( $(date +%s) - t0 )) s for 6 frames"
}
run base KITE_MSAA=4 KITE_SHADOW=2048
run nomsaa KITE_MSAA=0 KITE_SHADOW=2048
run nomsaa_s1 KITE_MSAA=0 KITE_SHADOW=1024
