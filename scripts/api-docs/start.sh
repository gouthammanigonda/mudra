#!/usr/bin/env bash
set -euo pipefail
umask 077
cd "$(dirname "$0")/../.."
mode="${1:-serve}"
if [[ "$#" -gt 1 || ( "$mode" != serve && "$mode" != --dev && "$mode" != --smoke ) ]]; then
  echo 'Usage: bash scripts/api-docs/start.sh [--dev|--smoke]' >&2
  exit 2
fi
version=1.88.0
fixture=$(mktemp -d)
trap 'rm -rf "$fixture"' EXIT
npm pack --ignore-scripts --registry=https://registry.npmjs.org --pack-destination "$fixture" "@scalar/api-reference@$version" >/dev/null
archive="$fixture/scalar-api-reference-$version.tgz"
# Pin the exact archive observed in successful CI #707, independent of registry metadata.
node --input-type=module -e 'import {createHash} from "node:crypto"; import {readFileSync} from "node:fs"; const actual="sha512-"+createHash("sha512").update(readFileSync(process.argv[1])).digest("base64"); if(actual!=="sha512-YCsuG/t1H2oHbbngjCa+cv1bXCMc4EHewQOEhrTSLnu7G4bZ3ZCaSCwbbwh0leqK2aE6NbNyF1fU8H3vwouPCg==") throw Error("Scalar pinned archive integrity mismatch");' "$archive"
# Independent advisory check on the published package and resolved dependency tree.
# No install or lifecycle scripts; this is a registry snapshot, not an SBOM of the bundled bytes.
if [[ "$mode" == --smoke ]]; then
  mkdir "$fixture/audit"
  printf '{"name":"mudra-scalar-audit","version":"0.0.0","private":true,"dependencies":{"@scalar/api-reference":"%s"}}\n' "$version" > "$fixture/audit/package.json"
  (cd "$fixture/audit"; npm install --package-lock-only --ignore-scripts --no-audit --no-fund --registry=https://registry.npmjs.org; npm audit --audit-level=high --registry=https://registry.npmjs.org)
  node --input-type=module -e 'import {createHash} from "node:crypto"; import {readFileSync} from "node:fs"; const lock=JSON.parse(readFileSync(process.argv[1])); const expected=lock.packages["node_modules/@scalar/api-reference"].integrity; const actual="sha512-"+createHash("sha512").update(readFileSync(process.argv[2])).digest("base64"); if(expected!==actual) throw Error("Scalar integrity mismatch"); console.log("SCALAR_TARBALL_INTEGRITY="+actual);' "$fixture/audit/package-lock.json" "$archive"
fi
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
elif [[ "$mode" == --dev ]]; then
  node scripts/api-docs/server.mjs --dev "$fixture/scalar.js"
else
  node scripts/api-docs/server.mjs "$fixture/scalar.js"
fi
