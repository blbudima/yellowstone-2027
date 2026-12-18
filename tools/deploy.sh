#!/usr/bin/env bash
# Rebuild the locked page, check it, then commit and push to main (GitHub Pages serves main).
# Usage:  YS_PASSWORD=... tools/deploy.sh [/tmp/trip.json] ["commit message"]
#   With a data file, it's sealed into data/trip.enc.json first. Without one, the page is
#   rebuilt from the data already in the repo (for design-only changes).
#   YS_NO_PUSH=1 builds and checks without committing.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; repo="$(dirname "$here")"
[ -n "${YS_PASSWORD:-}" ] || { echo "set YS_PASSWORD (it's in the project memory, not in this repo)"; exit 1; }
[ -d "$here/node_modules/hash-wasm" ] || (cd "$here" && npm install --silent)
data="${1:-}"; msg="${2:-}"
if [ -n "$data" ]; then node "$here/build.mjs" "$data"; else node "$here/build.mjs"; fi

# the public page must be the lock screen with an encrypted payload, nothing else
grep -q '"purpose":"page"' "$repo/index.html" || { echo "STOP: index.html has no encrypted payload"; exit 1; }
if grep -qE 'window\.TRIP|class="plan-h"|"lodgingTotal"' "$repo/index.html"; then echo "STOP: unlocked content in index.html"; exit 1; fi
grep -q '"purpose":"data"' "$repo/data/trip.enc.json" || { echo "STOP: data file isn't encrypted"; exit 1; }

cd "$repo"
[ -n "${YS_NO_PUSH:-}" ] && { echo "built and checked; not committed (YS_NO_PUSH)"; exit 0; }
git add -A
git diff --cached --quiet && { echo "no changes"; exit 0; }
asof="$(YS_PASSWORD="$YS_PASSWORD" node -e 'import("./tools/data.mjs").then(async m=>{const c=await import("./tools/crypto.mjs");const k=await c.deriveKey(process.env.YS_PASSWORD);const d=await m.openData(k);console.log(d.asOfLabel)})')"
# commits go under the repo owner's account (his no-reply address), like his other sites
git -c user.name="${YS_GIT_NAME:-Benson Budiman}" -c user.email="${YS_GIT_EMAIL:-35363246+blbudima@users.noreply.github.com}" \
  commit -q -m "${msg:-Update trip site (prices checked $asof)}

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: ${CLAUDE_SESSION_URL:-https://claude.ai/code/session_01FY5VeTmMfJo5hrg2S5p5vA}"
git -c push.negotiate=true push -q origin HEAD:main
echo "pushed; live in a minute or two at https://blbudima.github.io/yellowstone-2027/"
