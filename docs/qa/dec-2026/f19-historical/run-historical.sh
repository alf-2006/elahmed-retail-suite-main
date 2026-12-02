#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE="$ROOT/historical"
EXPECTED=8b78cd6a3b0bbf69436e7c78a85088cbd77e6e02
[[ "$(git -C "$SOURCE" rev-parse HEAD)" == "$EXPECTED" ]] || { echo 'Refusing different historical HEAD'; exit 1; }
if git -C "$SOURCE" symbolic-ref -q HEAD >/dev/null; then echo 'Refusing non-detached worktree'; exit 1; fi
[[ -z "$(git -C "$SOURCE" status --porcelain)" ]] || { echo 'Refusing dirty historical source'; exit 1; }
cd "$SOURCE"
# Uses only this worktree's own dependency installation and existing lockfile.
npm ci --ignore-scripts --no-audit --no-fund
npm run build:web
if [[ ! -e "$ROOT/node_modules" ]]; then ln -s historical/node_modules "$ROOT/node_modules"; fi
# Do not accidentally reuse another coordinator's listener.
node -e 'const s=require("node:net").createServer(); s.once("error",()=>{console.error("Refusing occupied port 4199");process.exit(1)}); s.listen(4199,"127.0.0.1",()=>s.close());'
./node_modules/.bin/vite preview --host 127.0.0.1 --port 4199 --strictPort > "$ROOT/preview.log" 2>&1 &
PREVIEW_PID=$!
trap 'kill "$PREVIEW_PID" 2>/dev/null || true' EXIT
for attempt in $(seq 1 40); do
  kill -0 "$PREVIEW_PID" 2>/dev/null || { cat "$ROOT/preview.log"; exit 1; }
  if curl --fail --silent http://127.0.0.1:4199/ >/dev/null; then break; fi
  sleep 0.25
done
./node_modules/.bin/playwright test --config "$ROOT/evidence/playwright.config.ts"
[[ -z "$(git -C "$SOURCE" status --porcelain)" ]] || { echo 'Historical source became dirty'; exit 1; }
echo 'Historical BEFORE only: review generated UI observations; this is not an AFTER acceptance suite.'
