#!/usr/bin/env bash
set -euo pipefail
# Usage: build-web.sh before|after /absolute/repo exact-git-sha
# Only writes under F24_RUNTIME (default owned F-24 runtime). Never edits the repo.
label=${1:?before or after}
repo=${2:?absolute repository path}
expected=${3:?exact Git SHA}
case "$label" in before|after) ;; *) echo 'Invalid label' >&2; exit 2;; esac
runtime=${F24_RUNTIME:-/home/ubuntu/retail-dec/f24-fifo-web-runtime}
out="$runtime/$label"
test "$(git -C "$repo" rev-parse HEAD)" = "$expected"
git -C "$repo" diff --quiet HEAD -- src public index.html vite.config.mts package.json package-lock.json scripts/generate-sw-precache.mjs
mkdir -p "$out"
printf '%s\n' "$expected" > "$out/source-sha.txt"
git -C "$repo" status --porcelain > "$out/source-status.txt"
git -C "$repo" ls-files -z src public index.html vite.config.mts package.json package-lock.json scripts/generate-sw-precache.mjs |
  (cd "$repo" && xargs -0 sha256sum) > "$out/source-files.sha256"
(cd "$repo" && ./node_modules/.bin/vite build --mode web --outDir "$out/www" --emptyOutDir) > "$out/build.log" 2>&1
(cd "$out/www" && find . -type f -print0 | sort -z | xargs -0 sha256sum) > "$out/compiled-files.sha256"
test "$(git -C "$repo" rev-parse HEAD)" = "$expected"
(cd "$repo" && sha256sum --check "$out/source-files.sha256") > "$out/source-verification-after-build.log"
echo "Verified compiled WEB build $label $expected"
