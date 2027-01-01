#!/bin/bash
# The app on the Google script's own link: the same app as capitalfriends.in, with no website and no domain needed.
# deploy-all.sh runs this at the end of every deploy of the app or the server. Alone, it touches neither the website nor
# the API that the website calls. See script-app/README.md
#
# Usage:
#   ./deploy-script.sh          # build the app and deploy it to its own link
#   ./deploy-script.sh build    # only build: nothing is sent to Google

set -e
set -o pipefail

REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$REPO_DIR"
CURRENT_BRANCH="$(git rev-parse --abbrev-ref HEAD)"
if [ "$CURRENT_BRANCH" != "main" ]; then
  echo "❌ Refusing to deploy: you are on branch '$CURRENT_BRANCH'. Switch to main first (git checkout main)."
  exit 1
fi

TMP="${TMPDIR:-/tmp}"
export CF_STAGE="${TMP%/}/capital-friends-script-app"
ID_FILE="$REPO_DIR/script-app/deployment-id.txt"   # the link's own deployment, made the first time

node script-app/build.mjs
if [ "$1" = "build" ]; then echo "Only built, in $CF_STAGE"; exit 0; fi

# whatever happens from here on, the script's editor gets its own files back at the end, without the app's pieces
put_back() {
  echo "↩️  Putting the script's own files back in the editor..."
  if (cd "$REPO_DIR/gas-webapp" && clasp push --force > /dev/null); then echo "   Done. The website and its API were not touched."; else echo "⚠️  Please run this: cd $REPO_DIR/gas-webapp && clasp push --force"; fi
}
trap put_back EXIT

echo "🚀 Sending the app to Google..."
cd "$CF_STAGE/script"
clasp push --force | tail -n 1
NOTE="The app on the script link: $(date '+%Y-%m-%d %H:%M')"
if [ -s "$ID_FILE" ]; then
  clasp deploy -i "$(cat "$ID_FILE")" -d "$NOTE"
else
  OUT="$(clasp deploy -d "$NOTE")"
  echo "$OUT"
  ID="$(printf '%s' "$OUT" | grep -o 'AKfy[A-Za-z0-9_-]*' | head -n 1 || true)"
  if [ -z "$ID" ]; then echo "❌ Google gave no link. Its message is above."; exit 1; fi
  printf '%s\n' "$ID" > "$ID_FILE"
fi
echo ""
echo "✅ The app is here: https://script.google.com/macros/s/$(cat "$ID_FILE")/exec"
# Google keeps at most 200 versions of one script, and the server's own deploys need them too
USED="$( (clasp versions 2>/dev/null || true) | grep -cE '^ *[0-9]+ - ' || true)"
if [ "${USED:-0}" -ge 170 ]; then echo "⚠️  $USED of the 200 versions that Google allows are used. Delete old ones soon: open the script > Project history > the bin icon."; fi
# Settings > Data & sync shows this link too
grep -q "$(cat "$ID_FILE")" "$REPO_DIR/react-app/src/services/api.js" || echo "⚠️  The app shows another link in Settings: put this one in react-app/src/services/api.js (scriptLink)."
