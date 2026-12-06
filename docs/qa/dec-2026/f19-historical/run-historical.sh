#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
EVIDENCE="$ROOT/docs/qa/dec-2026/f19-historical"
cd "$ROOT"

# The former immutable historical worktree is not present in this repository.
# Run the repaired scenario against the checked-out current source instead,
# with a fresh compiled Web build and the Cairo browser timezone.
npm run build:web
node -e 'const s=require("node:net").createServer(); s.once("error",()=>{console.error("Refusing occupied port 4199");process.exit(1)}); s.listen(4199,"127.0.0.1",()=>s.close());'
npm run preview -- --host 127.0.0.1 --port 4199 --strictPort > "$EVIDENCE/current-preview.log" 2>&1 &
PREVIEW_PID=$!
trap 'kill "$PREVIEW_PID" 2>/dev/null || true' EXIT
for attempt in $(seq 1 40); do
  kill -0 "$PREVIEW_PID" 2>/dev/null || { cat "$EVIDENCE/current-preview.log"; exit 1; }
  if curl --fail --silent http://127.0.0.1:4199/ >/dev/null; then break; fi
  sleep 0.25
done
npx playwright test --config "$EVIDENCE/playwright.config.ts"
echo 'F-19 historical scenario harness: current-main compiled run completed; no immutable historical source was available.'
