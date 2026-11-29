#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "node is required to validate addon.json." >&2
  exit 1
fi

if ! command -v zip >/dev/null 2>&1; then
  echo "zip is required to package the addon." >&2
  exit 1
fi

node "$ROOT_DIR/scripts/validate.js"

ADDON_ID="$(node -e "process.stdout.write(require('./addon.json').id)")"
ADDON_VERSION="$(node -e "process.stdout.write(require('./addon.json').version)")"
PACKAGE_NAME="${ADDON_ID}-${ADDON_VERSION}.zip"

mkdir -p "$ROOT_DIR/dist"
STAGING_DIR="$(mktemp -d "$ROOT_DIR/dist/.staging.XXXXXX")"
case "$STAGING_DIR" in
  "$ROOT_DIR"/dist/.staging.*) ;;
  *) echo "Unexpected staging path: $STAGING_DIR" >&2; exit 1 ;;
esac
trap 'rm -rf "$STAGING_DIR"' EXIT
cp addon.json "$STAGING_DIR/addon.json"
cp -R web "$STAGING_DIR/web"
node scripts/bundle-addon.js "$STAGING_DIR/web/index.html" "$STAGING_DIR/web"

rm -f "$ROOT_DIR/dist/${PACKAGE_NAME}" "$ROOT_DIR/dist/${PACKAGE_NAME}.sha256"
(cd "$STAGING_DIR" && zip -r "$ROOT_DIR/dist/${PACKAGE_NAME}" addon.json web -x "*.DS_Store" >/dev/null)

echo "Created: $ROOT_DIR/dist/${PACKAGE_NAME}"

if command -v sha256sum >/dev/null 2>&1; then
  (
    cd "$ROOT_DIR/dist"
    sha256sum "$PACKAGE_NAME" > "${PACKAGE_NAME}.sha256"
  )
elif command -v shasum >/dev/null 2>&1; then
  (
    cd "$ROOT_DIR/dist"
    shasum -a 256 "$PACKAGE_NAME" > "${PACKAGE_NAME}.sha256"
  )
else
  echo "Install sha256sum or shasum to calculate the release hash." >&2
  exit 1
fi

cat "$ROOT_DIR/dist/${PACKAGE_NAME}.sha256"
