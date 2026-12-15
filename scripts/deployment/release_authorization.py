"""Verify an exact owner-signed release record; never activate a release.

The trust anchor must be enrolled through a separate owner-reviewed change.
No CLI flag, environment variable or GitHub comment can replace that anchor.
"""
import hashlib
import json
import re
import subprocess
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

from provenance import REPO, SMALL, matches, read_manifest, regular_file, require
from owner_trust import validate_anchor

TARGET = "mudra-goutham.duckdns.org"
NAMESPACE = "mudra-public-release-v1"
PRINCIPAL = "mudra-release-owner"
# Deliberately disabled until the owner enrolls a separately controlled key.
# Never use the deployment SSH key, CI key or automation-managed private key.
OWNER_PUBLIC_KEY = None
OWNER_FINGERPRINT = None
FIELDS = {
    "version", "scope", "repository", "target", "releaseId", "sourceCommit",
    "manifestSha256", "archiveSha256", "artifactId", "ciRun",
    "hostEvidenceSha256", "costEvidenceSha256", "approvedAt", "expiresAt",
}
HASH = r"[a-f0-9]{64}"


def bounded_bytes(path, maximum=SMALL):
    with regular_file(path, maximum) as stream:
        data = stream.read(maximum + 1)
    require(0 < len(data) <= maximum, "AUTHORIZATION_FILE_SIZE")
    return data


def unique_object(pairs):
    result = {}
    for key, value in pairs:
        require(key not in result, "DUPLICATE_AUTHORIZATION_KEY")
        result[key] = value
    return result


def utc(value):
    require(matches(value, r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z"),
            "AUTHORIZATION_TIME")
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    require(parsed.isoformat(timespec="milliseconds").replace("+00:00", "Z") == value,
            "AUTHORIZATION_TIME")
    return parsed


def verify_signature(raw, signature, public_key):
    require(isinstance(public_key, str) and
            re.fullmatch(r"ssh-ed25519 [A-Za-z0-9+/]+={0,2}", public_key),
            "OWNER_SIGNER_NOT_ENROLLED")
    # OpenSSH verifies the key format and the exact raw signed bytes.
    with tempfile.TemporaryDirectory(prefix="mudra-owner-verification-") as temp:
        root = Path(temp)
        allowed = root / "allowed_signers"
        sig = root / "record.sig"
        allowed.write_text(PRINCIPAL + " " + public_key + "\n", encoding="ascii")
        sig.write_bytes(signature)
        result = subprocess.run(
            ["ssh-keygen", "-Y", "verify", "-f", str(allowed), "-I", PRINCIPAL,
             "-n", NAMESPACE, "-s", str(sig)],
            input=raw, capture_output=True, timeout=10, check=False,
        )
        require(result.returncode == 0, "OWNER_SIGNATURE_INVALID")


def verify_record(raw, signature, manifest, manifest_hash, preparation,
                  host_bytes, cost_bytes, public_key, now):
    require(isinstance(now, datetime) and now.tzinfo is not None, "AUTHORIZATION_CLOCK")
    record = json.loads(raw, object_pairs_hook=unique_object)
    require(isinstance(record, dict) and set(record) == FIELDS and
            type(record["version"]) is int and record["version"] == 1 and
            record["scope"] == "public-combined" and record["repository"] == REPO and
            record["target"] == TARGET, "AUTHORIZATION_SCOPE")
    require(matches(record["releaseId"], r"REL-[A-Z0-9-]{1,64}"), "RELEASE_ID")
    require(preparation.get("result") == "COMBINED_PREPARATION_VERIFIED" and
            preparation.get("activationAllowed") is False, "PREPARATION_REQUIRED")
    for key, expected in {
        "sourceCommit": manifest["sourceCommit"],
        "manifestSha256": manifest_hash,
        "archiveSha256": manifest["archiveSha256"],
        "ciRun": manifest["ciRun"],
        "artifactId": preparation.get("artifactId"),
    }.items():
        require(record[key] == expected == preparation.get(key), "AUTHORIZATION_BINDING")
    require(matches(record["artifactId"], r"[1-9][0-9]{0,19}"), "ARTIFACT_ID")
    require(manifest.get("component") == "all" and manifest.get("migrationPlan") == "none",
            "AUTHORIZATION_MIGRATION_SCOPE")
    # Hashes bind exact evidence bytes, not the truth or freshness of the claims.
    for key, evidence in (("hostEvidenceSha256", host_bytes), ("costEvidenceSha256", cost_bytes)):
        require(matches(record[key], HASH) and
                record[key] == hashlib.sha256(evidence).hexdigest(), "EVIDENCE_BINDING")
    start, end = utc(record["approvedAt"]), utc(record["expiresAt"])
    require(start <= now < end and timedelta(0) < end - start <= timedelta(hours=24),
            "AUTHORIZATION_EXPIRED_OR_FUTURE")
    verify_signature(raw, signature, public_key)
    return {
        "result": "OWNER_RELEASE_SIGNATURE_VERIFIED",
        "releaseId": record["releaseId"], "sourceCommit": record["sourceCommit"],
        "manifestSha256": manifest_hash, "artifactId": record["artifactId"],
        "authorizationSha256": hashlib.sha256(raw).hexdigest(),
        "expiresAt": record["expiresAt"], "activationAllowed": False,
        "outstanding": ["VERIFY_CURRENT_HOST_AND_COST_CLAIMS",
                        "CHECK_APPROVAL_NOT_CONSUMED_OR_REVOKED",
                        "VERIFY_REMOTE_TOOL_AND_ARTIFACT_BEFORE_MUTATION"],
    }


def verify_authorization(args, preparation):
    public_key = validate_anchor(OWNER_PUBLIC_KEY, OWNER_FINGERPRINT)
    manifest, digest = read_manifest(args.manifest)
    return verify_record(
        bounded_bytes(args.authorization), bounded_bytes(args.signature),
        manifest, digest, preparation, bounded_bytes(args.host_evidence),
        bounded_bytes(args.cost_evidence), public_key, datetime.now(timezone.utc),
    )


def prepare_signing_request(args, preparation, now=None):
    """Return unsigned exact bytes for owner review, with no signing or enrollment."""
    manifest, digest = read_manifest(args.manifest)
    require(preparation.get("result") == "COMBINED_PREPARATION_VERIFIED" and
            preparation.get("activationAllowed") is False, "PREPARATION_REQUIRED")
    bindings = {"sourceCommit": manifest["sourceCommit"], "manifestSha256": digest,
                "archiveSha256": manifest["archiveSha256"], "ciRun": manifest["ciRun"],
                "artifactId": args.artifact_id}
    require(all(preparation.get(key) == value for key, value in bindings.items()), "AUTHORIZATION_BINDING")
    require(manifest.get("migrationPlan") == "none" and
            matches(args.release_id, r"REL-[A-Z0-9-]{1,64}$"), "RELEASE_SCOPE")
    start, end = utc(args.approved_at), utc(args.expires_at)
    now = datetime.now(timezone.utc) if now is None else now
    require(start <= now < end and timedelta(0) < end - start <= timedelta(hours=24),
            "AUTHORIZATION_EXPIRED_OR_FUTURE")
    return {"version": 1, "scope": "public-combined", "repository": REPO, "target": TARGET,
            "releaseId": args.release_id, **bindings,
            "hostEvidenceSha256": hashlib.sha256(bounded_bytes(args.host_evidence)).hexdigest(),
            "costEvidenceSha256": hashlib.sha256(bounded_bytes(args.cost_evidence)).hexdigest(),
            "approvedAt": args.approved_at, "expiresAt": args.expires_at}
