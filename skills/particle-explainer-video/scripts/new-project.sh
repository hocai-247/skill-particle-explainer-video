#!/usr/bin/env bash
# Usage: new-project.sh TARGET_DIR   Copies the template and installs the exact pinned versions.
set -euo pipefail
target="${1:?Usage: new-project.sh TARGET_DIR}"
template="$(cd "$(dirname "${BASH_SOURCE[0]}")/../template" && pwd)"
if [ -e "$target" ] && [ -n "$(ls -A "$target" 2>/dev/null)" ]; then
  echo "ERROR: $target exists and is not empty" >&2
  exit 1
fi
command -v ffmpeg >/dev/null || { echo "ERROR: ffmpeg is required" >&2; exit 1; }
node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' || { echo "ERROR: Node 20 or newer is required" >&2; exit 1; }
mkdir -p "$target"
tar -C "$template" --exclude node_modules --exclude out --exclude '*.mp4' -cf - . | tar -C "$target" -xf -
cd "$target"
npm ci
npx remotion browser ensure || echo "WARN: could not download Chrome Headless Shell. Set PEV_BROWSER=/path/to/chrome before rendering." >&2
echo "Ready: $(pwd)"
