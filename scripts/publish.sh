#!/usr/bin/env bash
# One-shot publish: create the repo on the authenticated account and push.
set -euo pipefail
export GH_CONFIG_DIR=${GH_CONFIG_DIR:-$HOME/.config/gh}
GH=${GH:-$HOME/.local/bin/gh}
NAME=smokerz-sektion-the-underground
OWNER=Traystrees50

$GH auth status >/dev/null
if ! $GH repo view "$OWNER/$NAME" >/dev/null 2>&1; then
  $GH repo create "$OWNER/$NAME" --public \
    --description "SMOKERZ SEKTION: THE UNDERGROUND — browser 3D open world" --disable-wiki
fi
git remote get-url origin >/dev/null 2>&1 || git remote add origin "https://github.com/$OWNER/$NAME.git"
git push -u origin HEAD:main
$GH repo view "$OWNER/$NAME" --json name,visibility,defaultBranchRef,url
