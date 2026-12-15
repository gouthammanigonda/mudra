"""Isolated one-time authorization receipt rehearsal; no production apply path."""

import json
import os
from datetime import datetime
from pathlib import Path

from isolated_rehearsal import fixture_root, lock, require, sha256
from release_authorization import utc


def consume_fixture(root, verified, now):
    """Reserve exact signed bytes once, before any simulated activation."""
    root = fixture_root(root)
    require(isinstance(now, datetime) and now.tzinfo is not None, "invalid clock")
    require(verified.get("result") == "OWNER_RELEASE_SIGNATURE_VERIFIED"
            and verified.get("activationAllowed") is False, "verification required")
    digest = verified.get("authorizationSha256")
    require(sha256(digest), "authorization digest")
    require(now < utc(verified["expiresAt"]), "authorization expired")
    with lock(root):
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
