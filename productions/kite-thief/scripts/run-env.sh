#!/usr/bin/env bash
# Export what Chromium needs on this machine, then run the command given.
#   bash scripts/run-env.sh node scripts/stills.mjs 0 60 --id KiteThief
# The unpacked Chromium's NSS/Vulkan libs and SwiftShader live under $HOME/.studio-tools.
export LD_LIBRARY_PATH="$HOME/.studio-tools/chromium-libs/lib:$HOME/.studio-tools/chromium${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
export REMOTION_BROWSER="${REMOTION_BROWSER:-$HOME/.studio-tools/chromium/chrome}"
export PATH="$HOME/.studio-tools:$PATH"
exec "$@"
