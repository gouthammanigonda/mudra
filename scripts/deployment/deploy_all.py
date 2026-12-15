"""Operator entry point for combined release preparation and isolated review."""

import argparse
import json
import os
import sys
from pathlib import Path

from component_readback import main as verify_components
from oracle_service import checked_command
from provenance import main as verify_provenance, require
from release_authorization import prepare_signing_request, verify_authorization

ROOT = Path(__file__).resolve().parents[2]
ORACLE = "ubuntu@129.203.113.22"

# Run only the fixed, non-mutating operations on the verified SSH destination.
INVENTORY = b'''set -euo pipefail
uname -m
for unit in mudra-preview-api mudra-auth-release mudra-preview-nginx mudra-preview-ingress; do
    systemctl show "$unit" -p Id -p ActiveState -p NeedDaemonReload -p FragmentPath
done
docker inspect --type container --format 'image={{.Image}} running={{.State.Running}}' mudra-preview-api
sha256sum /etc/mudra-auth-release/nginx.conf
cd /srv/mudra-auth-release/web
find . -type f -print0 | LC_ALL=C sort -z | xargs -0 sha256sum | sha256sum
'''


def oracle_readonly(identity, command, program):
    key = Path(identity)
    require(key.is_absolute() and key.resolve(strict=True) == key and key.is_file(), "private identity path")
    info = key.stat()
    require(info.st_uid == os.getuid() and not info.st_mode & 0o077, "private identity permissions")
    return checked_command("ssh", "-T", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes",
                           "-o", "IdentitiesOnly=yes", "-o", "IdentityAgent=none", "-o", "ClearAllForwardings=yes",
                           "-o", "ConnectTimeout=8", "-i", str(key), ORACLE, command, stdin=program)


def inventory(identity):
    return oracle_readonly(identity, "sudo -n bash -s", INVENTORY)


def prepare(args):
    plan = json.loads(checked_command("node", str(ROOT / "scripts/deployment/plan.mjs"),
                                     "--component", "all", "--revision", args.revision,
                                     "--manifest", args.manifest, "--approval", args.approval,
                                     "--artifact-dir", args.artifact_dir))
    proof = verify_provenance(["--manifest", args.manifest, "--zip", args.zip,
                               "--artifact-id", args.artifact_id])
    components = verify_components(["--manifest", args.manifest, "--archive",
                                     str(Path(args.artifact_dir) / "mudra-preview.tar.gz"),
                                     "--inspect-json", args.inspect_json, "--frontend-dir", args.frontend_dir])
    for key in ("sourceCommit", "manifestSha256", "archiveSha256"):
        require(plan[key] == proof[key] == components[key], "combined evidence identity mismatch")
    return {"result": "COMBINED_PREPARATION_VERIFIED", "activationAllowed": False,
            **{key: proof[key] for key in ("sourceCommit", "manifestSha256", "archiveSha256", "artifactId", "ciRun")},
            "frontendManifestSha256": components["frontendManifestSha256"],
            "outstanding": ["EXACT_RELEASE_AUTHORITY", "ORACLE_EFFECTIVE_UNIT_REVIEW", "COST_AND_RELEASE_GATES"]}


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    modes = parser.add_subparsers(dest="mode", required=True)
    planner = modes.add_parser("prepare", help="verify one combined local release and GitHub artifact")
    for flag in ("revision", "manifest", "approval", "artifact-dir", "zip", "artifact-id", "inspect-json", "frontend-dir"):
        planner.add_argument("--" + flag, required=True)
    authority = modes.add_parser("authorize", help="verify exact signed owner authorization; no live apply")
    for flag in ("revision", "manifest", "approval", "artifact-dir", "zip", "artifact-id", "inspect-json",
                 "frontend-dir", "authorization", "signature", "host-evidence", "cost-evidence"):
        authority.add_argument("--" + flag, required=True)
    request = modes.add_parser("signing-request", help="print unsigned exact release record for owner review")
    for flag in ("revision", "manifest", "approval", "artifact-dir", "zip", "artifact-id", "inspect-json",
                 "frontend-dir", "host-evidence", "cost-evidence", "release-id", "approved-at", "expires-at"):
        request.add_argument("--" + flag, required=True)
    read = modes.add_parser("inventory", help="read the existing Oracle service state over pinned SSH")
    read.add_argument("--identity-file", required=True)
    remote = modes.add_parser("verify-tools", help="read protected remote tool identities without executing them")
    remote.add_argument("--identity-file", required=True)
    remote.add_argument("--revision", required=True)
    rehearsal = modes.add_parser("rehearse", help="exercise the Oracle adapter against isolated service fixtures")
    rehearsal.add_argument("--systemd", action="store_true", help="use the disposable GitHub-hosted fixture")
    modes.add_parser("rehearse-pipeline", help="exercise the signed combined pipeline on disposable fixtures")
    args = parser.parse_args(argv)
    if args.mode == "prepare":
        print(json.dumps(prepare(args), indent=2))
    elif args.mode == "authorize":
        print(json.dumps(verify_authorization(args, prepare(args)), indent=2))
    elif args.mode == "signing-request":
        print(json.dumps(prepare_signing_request(args, prepare(args)), sort_keys=True, indent=2))
    elif args.mode == "inventory":
        print(inventory(args.identity_file).strip())
        print("ORACLE_READ_ONLY_INVENTORY activationAllowed=false")
    elif args.mode == "verify-tools":
        from tool_identity import verify_remote_tools

        result = verify_remote_tools(args.revision, lambda program: oracle_readonly(
            args.identity_file, "sudo -n /usr/bin/python3 -I -S -B -", program))
        print(json.dumps(result, indent=2))
    elif args.mode == "rehearse-pipeline":
        checked_command(sys.executable, "-m", "unittest", "discover", "-s",
                        str(ROOT / "scripts/deployment"), "-p", "test_protected_pipeline.py")
        print("ISOLATED_COMBINED_REHEARSAL_PASS activationAllowed=false")
    elif args.systemd:
        from rehearse_oracle_systemd import main as rehearse_systemd

        rehearse_systemd()
    else:
        print(checked_command(sys.executable, "-m", "unittest", "discover", "-s",
                              str(ROOT / "scripts/deployment"), "-p", "test_oracle_service.py").strip())
        print("ISOLATED_ORACLE_ADAPTER_REHEARSAL_PASS activationAllowed=false")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("DEPLOY_ALL_REFUSED: invalid evidence or unavailable checks.", file=sys.stderr)
        sys.exit(1)
