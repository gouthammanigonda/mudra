#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
mode="${1:-serve}"
if [[ "$#" -gt 1 || ( "$mode" != serve && "$mode" != --smoke ) ]]; then
  echo 'Usage: bash scripts/api-docs/start.sh [--smoke]' >&2
  exit 2
fi
version=1.88.0
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
npm pack --ignore-scripts --registry=https://registry.npmjs.org --pack-destination "$fixture" "@scalar/api-reference@$version" >/dev/null
archive="$fixture/scalar-api-reference-$version.tgz"
# Extract only the published standalone browser entry, not package files or lifecycle scripts.
tar -xOf "$archive" package/package.json > "$fixture/package.json"
entry=$(node --input-type=commonjs -e '
const p = require(process.argv[1]);
if (p.name !== "@scalar/api-reference" || p.version !== process.argv[2]) process.exit(1);
const browser = p.browser;
if (typeof browser !== "string" || !/^\.\/dist\/browser\/[a-zA-Z0-9_-]+\.js$/.test(browser)) process.exit(1);
process.stdout.write(browser.slice(2));
' "$fixture/package.json" "$version")
tar -xOf "$archive" "package/$entry" > "$fixture/scalar.js"
test -s "$fixture/scalar.js"
if [[ "$mode" == --smoke ]]; then
  node scripts/api-docs/browser-smoke.mjs "$fixture/scalar.js"
else
  node scripts/api-docs/server.mjs "$fixture/scalar.js"
fi
