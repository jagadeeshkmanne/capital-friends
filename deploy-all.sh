#!/bin/bash
# =============================================================================
# Deploy Capital Friends — GAS projects + React app
# =============================================================================
#
# ARCHITECTURE:
#   master-mf-db/  — Master DB: MF NAVs, ATH tracking, stock data
#   gas-webapp/    — API router: React app talks to this via Execution API
#   react-app/     — Frontend: capitalfriends.in (GitHub Pages)
#   script-app/    — The same app on a Google link, which works without the website (deploy-script.sh)
#
# WHEN TO DEPLOY WHAT:
#   Changed master-mf-db/ code  → ./deploy-all.sh master
#   Changed gas-webapp/ code    → ./deploy-all.sh webapp
#   Changed react-app/ code     → ./deploy-all.sh react
#   Changed server and app      → ./deploy-all.sh webapp react
#   Changed multiple            → ./deploy-all.sh all
#   The Google link is updated at the end of each of these (not for master).
#
#   GAS backend changes do NOT require React redeploy (APIs called live at runtime)
#   React redeploy only needed when React source code / .env changes
#
# DEPLOYMENT IDs are locked — same ID updates to latest code version each time.
# One-time setup (already done):
#   - Master DB deployed as web app for admin endpoint
#   - Admin secret stored in Master DB Script Properties (ADMIN_API_SECRET)
#   - Master DB URL + secret stored in gas-webapp Script Properties
#     (MASTER_DB_ADMIN_URL, MASTER_DB_ADMIN_SECRET)
#
# Usage:
#   ./deploy-all.sh          # Deploy everything
#   ./deploy-all.sh react    # React only
#   ./deploy-all.sh gas      # Both GAS projects only
#   ./deploy-all.sh webapp   # Gas WebApp only
#   ./deploy-all.sh master   # Master MF DB only
#   ./deploy-all.sh script   # Only the app on the Google link (same as ./deploy-script.sh)

set -e

# --- safety: only deploy from the main branch (feature branches must never reach production) ---
CURRENT_BRANCH="$(git -C "$(cd "$(dirname "$0")" && pwd)" rev-parse --abbrev-ref HEAD)"
if [ "$CURRENT_BRANCH" != "main" ]; then
  echo "❌ Refusing to deploy: you are on branch '$CURRENT_BRANCH'. Switch to main first (git checkout main)."
  exit 1
fi


REPO_DIR="$(cd "$(dirname "$0")" && pwd)"

# Deployment IDs (locked — never change)
WEBAPP_DEPLOY_ID="AKfycbyFaPjl26iBGym2ZymJqHlHTDEx7-qjPoHXUKPIy51E1Hjh2svLgmDEuQsC4TGGoHT-"
MASTER_DEPLOY_ID="AKfycbxdTWO2_k9sVKokJoHTqoEDGnqbW7Y0blVp3pe7ihlCP-h1KdhRlzTDkrvOae5nvvOK"

deploy_webapp() {
  echo "🔧 Deploying gas-webapp..."
  # the app's own goals code for the family email (gas-webapp/GoalsEngine.js), rebuilt from react-app
  if ! (cd "$REPO_DIR/react-app" && npm run --silent build:gas); then
    echo "⚠️  Could not rebuild gas-webapp/GoalsEngine.js; pushing the one already there"
  fi
  cd "$REPO_DIR/gas-webapp"
  clasp push --force
  clasp deploy -i "$WEBAPP_DEPLOY_ID" -d "Deploy: $(date '+%Y-%m-%d %H:%M')"
  echo "✅ gas-webapp deployed"
}

deploy_master() {
  echo "🔧 Deploying master-mf-db..."
  cd "$REPO_DIR/master-mf-db"
  clasp push --force
  clasp deploy -i "$MASTER_DEPLOY_ID" -d "Deploy: $(date '+%Y-%m-%d %H:%M')"
  echo "✅ master-mf-db deployed"
}

deploy_react() {
  echo "📦 Deploying react-app..."
  cd "$REPO_DIR"
  ./deploy.sh
}

# the same app on a Google link, which also works without the website (script-app/). It is made of the app and the server's
# code, so every deploy of those brings it up to date too
deploy_script_link() {
  echo ""
  echo "🔗 Updating the app on the Google link too..."
  # everything else is deployed by now: a problem here is only reported
  if ! "$REPO_DIR/deploy-script.sh"; then
    echo "⚠️  Only the Google link was not updated, everything else is deployed. Try again later: ./deploy-script.sh"
  fi
}

# what to deploy; a wrong word stops here, before anything is sent
MASTER="" WEBAPP="" REACT="" LINK=""
if [ $# -eq 0 ]; then set -- all; fi
for t in "$@"; do
  case "$t" in
    all)    MASTER=1; WEBAPP=1; REACT=1; LINK=1 ;;
    gas)    MASTER=1; WEBAPP=1; LINK=1 ;;
    webapp) WEBAPP=1; LINK=1 ;;
    react)  REACT=1; LINK=1 ;;
    script) LINK=1 ;;
    master) MASTER=1 ;;
    *)
      echo "Usage: ./deploy-all.sh [all|react|gas|webapp|master|script] (several are fine: webapp react)"
      exit 1
      ;;
  esac
done

# the server first, so that a new app never meets an old server; the Google link once, at the end
run_deploys() {
  if [ -n "$MASTER" ]; then deploy_master; fi
  if [ -n "$WEBAPP" ]; then deploy_webapp; fi
  if [ -n "$REACT" ]; then deploy_react; fi
  if [ -n "$LINK" ]; then deploy_script_link; fi
  echo ""
  echo "🚀 Done"
}
run_deploys
