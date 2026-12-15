"""Isolated one-time authorization receipt rehearsal; no production apply path."""

import json
import os
from datetime import datetime, timezone

from isolated_rehearsal import fixture_root, lock, require, sha256
from release_authorization import utc, verify_record


def _consume_locked(root, verified, now):
    """Persist a receipt while the caller holds the fixture deployment lock."""
    require(isinstance(now, datetime) and now.tzinfo is not None, "invalid clock")
    require(verified.get("result") == "OWNER_RELEASE_SIGNATURE_VERIFIED"
            and verified.get("activationAllowed") is False, "verification required")
    digest = verified.get("authorizationSha256")
    require(sha256(digest), "authorization digest")
    require(now < utc(verified["expiresAt"]), "authorization expired")
    # A partial receipt also blocks reuse. Never delete receipts on rollback.
    target = root / ("consumed-" + digest + ".json")
    payload = json.dumps({
        "authorizationSha256": digest,
        "consumedAt": now.isoformat(),
    }, sort_keys=True).encode()
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
    with os.fdopen(fd, "wb") as stream:
        stream.write(payload)
        stream.flush()
        os.fsync(stream.fileno())
    directory = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        os.fsync(directory)
    finally:
        os.close(directory)
    return {"result": "FIXTURE_AUTHORIZATION_CONSUMED", "activationAllowed": False}


def consume_fixture(root, verified, now):
    """Exercise receipt persistence with synthetic verification output only."""
    root = fixture_root(root)
    with lock(root):
        return _consume_locked(root, verified, now)


def verify_and_consume_fixture(root, raw, signature, manifest, manifest_hash,
                               preparation, host_bytes, cost_bytes, public_key,
                               clock=lambda: datetime.now(timezone.utc)):
    """Verify signed bytes and reserve them under one disposable fixture lock."""
    root = fixture_root(root)
    with lock(root):
        verified = verify_record(raw, signature, manifest, manifest_hash, preparation,
                                 host_bytes, cost_bytes, public_key, clock())
        # Signature verification can take time; recheck expiry before persistence.
        return _consume_locked(root, verified, clock())
