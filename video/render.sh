#!/bin/bash
# Renders intro.blood with a checkout of Bloodshot (https://github.com/anomalyco/bloodshot, tested at commit 5482880,
# after `./scripts/bloodshot setup` and `./scripts/install-oidn.sh`). Needs macOS and ffmpeg. The film is copied into the
# checkout and the movie stays in its target/ folder: 1280x720, 24 frames a second, about 5 minutes on an M1 Max.
# Usage: render.sh <bloodshot checkout>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
cd "$1"
if [ ! -d "${BLOODSHOT_OIDN_PREFIX:-$HOME/.local/opt}/oidn" ]; then
  echo "Open Image Denoise is missing. Run ./scripts/install-oidn.sh in $PWD first." >&2
  exit 1
fi
cp "$here/intro.blood" src/examples/flagship/typescript_intro.blood
./scripts/bloodshot verify typescript_intro
# 2 light samples a pixel, shared with the frames next to it, and Open Image Denoise for the noise that is left.
export BLOODSHOT_SPP=2 BLOODSHOT_BOUNCES=2 BLOODSHOT_TEMPORAL_MERGE=1
export BLOODSHOT_DENOISE=oidn BLOODSHOT_DENOISE_AUX=prefilter BLOODSHOT_DENOISE_QUALITY=fast
caffeinate -i ./target/typescript_intro --size 1280x720 --scale 1 --fps 24 --no-verify --no-audio \
  --render target/typescript-intro-silent.mp4
ffmpeg -loglevel error -y -i target/typescript-intro-silent.mp4 -i target/typescript_intro.wav -map 0:v -map 1:a \
  -c:v libx264 -preset fast -crf 19 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -shortest \
  target/typescript-intro.mp4
echo "$PWD/target/typescript-intro.mp4"
