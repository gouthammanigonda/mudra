#!/usr/bin/env bash
# Disposable GitHub CI only; never run this against the production Docker daemon.
set -euo pipefail
test "$GITHUB_ACTIONS" = true
test "$RUNNER_OS" = Linux
test "$PREVIEW_ARCH" = arm64
[[ "$GITHUB_SHA" =~ ^[a-f0-9]{40}$ ]]
image=mudra-preview:"$GITHUB_SHA"
scratch=$(mktemp -d)
cid=''
cleanup() {
  if [[ -n "$cid" ]]; then docker rm -f "$cid" >/dev/null; fi
  rm -rf -- "$scratch"
}
trap cleanup EXIT
cid=$(docker create "$image")
mkdir "$scratch/web"
docker cp "$cid:/app/preview-web/." "$scratch/web"
docker image inspect "$image" --format '{"Id":{{json .Id}},"Os":{{json .Os}},"Architecture":{{json .Architecture}},"RootFS":{{json .RootFS}},"Config":{"User":{{json .Config.User}},"WorkingDir":{{json .Config.WorkingDir}},"Cmd":{{json .Config.Cmd}},"Entrypoint":{{json .Config.Entrypoint}}}}' > "$scratch/inspect.json"
# Independently calculate the canonical frontend digest using GNU tools.
frontend_digest=$(cd "$scratch/web" && find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum | cut -d ' ' -f 1)
python3 - "$scratch/manifest.json" "$frontend_digest" <<'PY'
import hashlib
import json
import os
import sys
from pathlib import Path

root = Path("preview-transfer")
# Rehearsal inputs only. This is not a release authorization or approval manifest.
archive_digest = (root / "SHA256SUMS").read_text().splitlines()[0].split()[0]
manifest = {
    "version": 1, "component": "all", "platform": "linux/arm64",
    "sourceCommit": os.environ["GITHUB_SHA"], "prHead": os.environ["GITHUB_SHA"],
    "ciRun": os.environ["GITHUB_RUN_ID"], "archiveSha256": archive_digest,
    "archiveImageId": (root / "image-id.txt").read_text().strip(),
    "frontendManifestSha256": sys.argv[2],
}
Path(sys.argv[1]).write_text(json.dumps(manifest))
PY
python3 scripts/deployment/component_readback.py \
  --manifest "$scratch/manifest.json" \
  --archive preview-transfer/mudra-preview.tar.gz \
  --inspect-json "$scratch/inspect.json" \
  --frontend-dir "$scratch/web"
printf '%s\n' 'PREVIEW_COMPONENT_READBACK_PASS'
