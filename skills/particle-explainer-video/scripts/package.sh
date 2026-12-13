#!/usr/bin/env bash
# Usage: package.sh [OUT.zip]   Zips the skill for upload to claude.ai. Leaves out node_modules, renders, videos and secrets.
set -euo pipefail
skill="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
out="${1:-$PWD/$(basename "$skill").zip}"
case "$out" in /*) ;; *) out="$PWD/$out" ;; esac
rm -f "$out"
cd "$(dirname "$skill")"
zip -qr -X "$out" "$(basename "$skill")" -x '*/node_modules/*' '*/out/*' '*.mp4' '*/.DS_Store' '*/.env'
unzip -l "$out" | tail -1
if unzip -l "$out" | grep -E '/\.env$|node_modules|\.mp4$'; then echo "ERROR: unwanted files in the zip" >&2; exit 1; fi
echo "$out"
