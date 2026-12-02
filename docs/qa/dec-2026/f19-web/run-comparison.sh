#!/usr/bin/env bash
set -euo pipefail
# Run from repository root. Each immutable git archive is built separately;
# Playwright creates fresh ephemeral contexts, seeded with synthetic records only.
# Usage: bash docs/qa/dec-2026/f19-web/run-comparison.sh [contemporary-ref] [candidate-ref] [private-runtime-dir]
repo=$(pwd)
test -f "$repo/playwright.f24.config.ts"
base=$(git rev-parse "${1:-e9ba42c}^{commit}")
candidate=$(git rev-parse "${2:-3ba95a1b34a2f79f35271857cb921de3ffb3c42b}^{commit}")
runtime=${3:-$(mktemp -d /tmp/f19-web-XXXXXX)}
mkdir -p "$runtime"
runtime=$(cd "$runtime" && pwd)
node_modules=$(realpath "$repo/node_modules")
for label in contemporary candidate; do
  ref=$base; port=4196
  if [[ $label == candidate ]]; then ref=$candidate; port=4197; fi
  app="$runtime/$label"
  test ! -e "$app" || { echo "Refusing to overwrite $app" >&2; exit 1; }
  mkdir -p "$app" "$runtime/artifacts/$label"
  git archive "$ref" | tar -x -C "$app"
  ln -s "$node_modules" "$app/node_modules"
  echo "Building unchanged $label $ref with npm run build:web"
  (cd "$app" && npm run build:web) > "$runtime/artifacts/build-$label.log" 2>&1
  echo "Testing compiled $label; evidence is synthetic JSON/PNG only"
  F24_APP_ROOT="$app" F24_PORT="$port" F24_SKIP_BUILD=1 \
  F24_BUILD_LABEL="$label" F24_SOURCE_COMMIT="$ref" \
  F24_OUTPUT_DIR="$runtime/artifacts/playwright-$label" \
  F24_EVIDENCE_DIR="$runtime/artifacts/$label" \
    npx playwright test --config playwright.f24.config.ts \
    > "$runtime/artifacts/test-$label.log" 2>&1 || {
      cat "$runtime/artifacts/test-$label.log"; exit 1;
    }
  cat "$runtime/artifacts/test-$label.log"
done
printf 'Finished. Review only artifacts/{contemporary,candidate}/*.json and *.png for publication.\nPrivate runtime: %s\n' "$runtime"
