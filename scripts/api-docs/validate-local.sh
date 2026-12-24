#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
venv_dir="${MUDRA_CONTRACTS_VENV:-.cache/mudra-contracts}"
req_file="scripts/api-docs/requirements.txt"
stamp="$venv_dir/.requirements.sha256"
expected_hash=$(shasum -a 256 "$req_file" | awk '{print $1}')

if [[ ! -x "$venv_dir/bin/openapi-spec-validator" || ! -f "$stamp" || "$(cat "$stamp")" != "$expected_hash" ]]; then
  rm -rf "$venv_dir"
  mkdir -p "$(dirname "$venv_dir")"
  python3 -m venv "$venv_dir"
  "$venv_dir/bin/pip" install --quiet --disable-pip-version-check -r "$req_file"
  printf '%s' "$expected_hash" > "$stamp"
fi

for spec in \
  docs/03-architecture/openapi.json \
  docs/03-architecture/auth-recovery.openapi.json \
  docs/03-architecture/auth-core.openapi.json \
  docs/03-architecture/auth-google.openapi.json \
  docs/03-architecture/runtime-configuration.openapi.yaml; do
  "$venv_dir/bin/openapi-spec-validator" "$spec"
done

"$venv_dir/bin/python" scripts/api-docs/test_validate_contracts.py

baseline="${MUDRA_DOCS_BASELINE:-origin/develop}"
if ! git rev-parse --verify "$baseline" >/dev/null 2>&1; then
  baseline="HEAD^1"
fi
"$venv_dir/bin/python" scripts/api-docs/validate_contracts.py --strict-yaml --baseline "$baseline"
