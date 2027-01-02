#!/bin/bash
# Deploy react-app to GitHub Pages (gh-pages branch)
# Usage: ./deploy.sh
#
# WHEN TO RUN: Only when react-app/ source code changes (components, pages, styles, .env)
# NOT NEEDED: When only GAS backend code changes (gas-webapp/ or master-mf-db/)
#             GAS backends are called live at runtime — no React redeploy needed.
#
# See also: ./deploy-all.sh for deploying GAS projects

set -e

# --- safety: only deploy from the main branch (feature branches must never reach production) ---
CURRENT_BRANCH="$(git -C "$(cd "$(dirname "$0")" && pwd)" rev-parse --abbrev-ref HEAD)"
if [ "$CURRENT_BRANCH" != "main" ]; then
  echo "❌ Refusing to deploy: you are on branch '$CURRENT_BRANCH'. Switch to main first (git checkout main)."
  exit 1
fi


REPO_DIR="$(cd "$(dirname "$0")" && pwd)"
DIST_TMP="/tmp/cf-deploy-dist"

echo "📦 Building react-app..."
cd "$REPO_DIR/react-app"
rm -rf dist
npm run build

echo "📋 Copying dist to temp..."
rm -rf "$DIST_TMP"
cp -r dist "$DIST_TMP"

# what only the copy on the free GitHub address has: its /app page and the README of its repo (see copy_site below). Taken now, because these files
# are not on the gh-pages branch
COPY_TMP="/tmp/cf-deploy-copy"
rm -rf "$COPY_TMP" && mkdir -p "$COPY_TMP/app"
APP_ID="$(tr -d '[:space:]' < "$REPO_DIR/script-app/deployment-id.txt" 2>/dev/null)" || APP_ID=""
if [ -n "$APP_ID" ]; then sed "s/{{ID}}\/exec/$APP_ID\/exec/" "$REPO_DIR/github-copy/app.html" > "$COPY_TMP/app/index.html" || true; fi
cp "$REPO_DIR/github-copy/README.md" "$COPY_TMP/" || true

echo "🔄 Switching to gh-pages..."
cd "$REPO_DIR"
git stash --quiet 2>/dev/null || true
git checkout gh-pages
git pull origin gh-pages --quiet

# Keep the page files (assets/) of the last 10 deploys: a tab, or a cached index.html (GitHub's CDN keeps it up to
# 10 minutes), still asks for the old file names, and deleting them gives "Failed to fetch dynamically imported module".
# Each deploy writes the names of its own files in .build-files, and only those are kept. (Until 2 January 2027 every old
# file stayed for ever: the site had grown to 565 MB, and GitHub allows 1 GB.)
KEEP_TMP="/tmp/cf-deploy-keep"
rm -rf "$KEEP_TMP" && mkdir -p "$KEEP_TMP/assets"
for n in 9 8 7 6 5 4 3 2 1 0; do
  rev="HEAD~$n"
  git rev-parse -q --verify "$rev^{commit}" >/dev/null || continue
  FILES="$(git show "$rev:.build-files" 2>/dev/null)" || FILES=""
  # a deploy from before that list: the files that were new in it
  [ -n "$FILES" ] || FILES="$(git diff-tree -r --root --no-commit-id --name-only --diff-filter=A "$rev" -- assets/)"
  if [ -n "$FILES" ]; then git archive "$rev" $FILES 2>/dev/null | tar -xf - -C "$KEEP_TMP" 2>/dev/null || true; fi
done

echo "🗑️  Replacing the published site with the new build..."
# Everything in dist/ is the site: index.html, 404.html, assets/, the static calculator and guide pages, goal-planner/,
# seo/, sitemap.xml, robots.txt, ga.js, logos. Only the files tracked on gh-pages are removed (ignored files from main,
# such as react-app/node_modules and .env, stay untouched); .nojekyll and the runtime UPI QR are kept.
OLD_FILES="$(git ls-tree --name-only HEAD)"
for f in $OLD_FILES; do
  case "$f" in .nojekyll|upi-qr-code.png) ;; *) rm -rf "$f" ;; esac
done
cp -r "$DIST_TMP"/. .
# old page files the new build doesn't have (see KEEP_TMP above)
for f in "$KEEP_TMP"/assets/*; do if [ -e "$f" ] && [ ! -e "assets/$(basename "$f")" ]; then cp "$f" assets/; fi; done
rm -rf "$KEEP_TMP"
(cd "$DIST_TMP" && ls -1 assets | sed 's#^#assets/#') > .build-files
touch .nojekyll

echo "📄 Ensuring CNAME is present..."
cp "$REPO_DIR/CNAME" . 2>/dev/null || true

echo "🚀 Committing and pushing..."
# stage only the site files (old names too, so removed pages are deleted from the branch)
git add -A -- .nojekyll .build-files CNAME $OLD_FILES $(ls "$DIST_TMP")
git commit -m "Deploy: $(date '+%Y-%m-%d %H:%M')" --allow-empty
git push origin gh-pages

# Tell Bing and the other IndexNow search engines which pages changed, so they (and ChatGPT and Copilot search, which use Bing) pick them up sooner. Never stops the deploy.
echo "🔔 Pinging IndexNow..."
INDEXNOW_KEY="1e5e39370025e2bc6f98ea9ba2d18ac2"
URLS="$(grep -o '<loc>[^<]*' "$DIST_TMP/sitemap.xml" 2>/dev/null | sed 's/<loc>//' | awk '{printf "%s\"%s\"", (NR>1?",":""), $0}')" || URLS=""
if [ -n "$URLS" ]; then
  # Bing's own endpoint answers with the reason when it refuses (api.indexnow.org only gives the code)
  INDEXNOW_OUT="$(curl -s -w "\n%{http_code}" -m 20 -X POST "https://www.bing.com/indexnow" \
    -H "Content-Type: application/json; charset=utf-8" \
    -d "{\"host\":\"capitalfriends.in\",\"key\":\"$INDEXNOW_KEY\",\"keyLocation\":\"https://capitalfriends.in/$INDEXNOW_KEY.txt\",\"urlList\":[$URLS]}")" || INDEXNOW_OUT=""
  INDEXNOW_CODE="$(printf '%s' "$INDEXNOW_OUT" | tail -n 1)"
  case "$INDEXNOW_CODE" in
    200|202) echo "IndexNow: accepted ($INDEXNOW_CODE)" ;;
    *) echo "IndexNow answered ${INDEXNOW_CODE:-no answer}: $(printf '%s' "$INDEXNOW_OUT" | sed '$d' | tr -d '\n' | cut -c1-300)"
       echo "   (403 = Bing could not check the key file https://capitalfriends.in/$INDEXNOW_KEY.txt. The deploy is fine; see Bing Webmaster Tools > IndexNow.)" ;;
  esac
fi

# --- the same site on a free GitHub address, which also works if capitalfriends.in is not renewed one day ---
# Nothing to maintain there: it is this very build, and every deploy replaces all of it (one commit, so it never grows).
# Google allows the app's sign-in only on capitalfriends.in, so there the sign-in button goes to /app (github-copy/app.html), which
# shows the app of the Google link (script-app/). A failure here never stops the deploy.
COPY_REPO="${COPY_REPO:-https://github.com/jagadeeshkmanne/jagadeeshkmanne.github.io.git}"
copy_site() {
  local tmp
  tmp="$(mktemp -d)" || return 1
  [ -s "$COPY_TMP/app/index.html" ] && [ -s "$COPY_TMP/README.md" ] || return 1
  cp -R "$DIST_TMP"/. "$tmp"/ && cp -R "$COPY_TMP"/. "$tmp"/ || return 1
  rm -f "$tmp/CNAME"                      # the domain belongs to this repo only
  [ ! -e "$tmp/CNAME" ] || return 1
  touch "$tmp/.nojekyll"
  (
    cd "$tmp" && git init -q -b main &&
    git config user.name "$(git -C "$REPO_DIR" config user.name)" && git config user.email "$(git -C "$REPO_DIR" config user.email)" &&
    git add -A && git commit -q -m "Copy of capitalfriends.in: $(date '+%Y-%m-%d %H:%M')" &&
    GIT_TERMINAL_PROMPT=0 git push -q --force "$COPY_REPO" main
  )
  local rc=$?
  rm -rf "$tmp"
  return $rc
}
echo "🏠 Copying the site to its free GitHub address..."
if copy_site; then
  echo "✅ The copy is at https://jagadeeshkmanne.github.io"
else
  echo "⚠️  Only the copy on the free GitHub address was not updated. The website itself is deployed."
  echo "   The first time, make the empty public repo: https://github.com/new?name=jagadeeshkmanne.github.io&visibility=public"
fi

echo "↩️  Switching back to main..."
git checkout main
git stash pop --quiet 2>/dev/null || true

rm -rf "$DIST_TMP" "$COPY_TMP"
echo "✅ Deployed to gh-pages!"
