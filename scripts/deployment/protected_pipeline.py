"""Join the receipt, verified transfer and Oracle adapter in a disposable fixture."""

import hashlib
import json
import os
from datetime import datetime, timedelta, timezone

from authorization_consumption import _consume_locked
from isolated_rehearsal import fixture_root, lock, receive_locked, require
from oracle_service import CombinedSwitch, OracleService
from owner_trust import validate_anchor
from provenance import MAX_ARCHIVE, regular_file, stream_hash
from release_authorization import unique_object, utc, verify_record


def fixture_evidence(raw, now, expected):
    record = json.loads(raw, object_pairs_hook=unique_object)
    require(isinstance(record, dict) and set(record) == {"observedAt", "result"}, "fixture evidence fields")
    observed = utc(record["observedAt"])
    require(record["result"] == expected and observed <= now < observed + timedelta(minutes=15),
            "fixture evidence stale or failed")


def stage_transfer(root, stream, size, expected):
    target = root / (expected + ".artifact")
    if os.path.lexists(target):
        # A retry may reuse a completed transfer only after independent readback.
        with regular_file(target, MAX_ARCHIVE) as handle:
            digest, length = stream_hash(handle, MAX_ARCHIVE)
        require((digest, length) == (expected, size), "retained transfer mismatch")
        return target
    return receive_locked(root, stream, size, expected)


def rehearse_combined(root, ops, manifest_bytes, preparation, raw, signature, *,
                      host_bytes, cost_bytes, trust, stream, size,
                      clock=lambda: datetime.now(timezone.utc)):
    """Rehearse signed admission and combined activation using synthetic services only.

    The trust reader and provenance result are fixture seams. No deployed caller
    may supply them. The production entry point remains unavailable.
    """
    root = fixture_root(root)
    require(not isinstance(ops, OracleService), "Oracle service forbidden in fixture admission")
    manifest = json.loads(manifest_bytes, object_pairs_hook=unique_object)
    manifest_hash = hashlib.sha256(manifest_bytes).hexdigest()
    previous = {key: manifest["rollback"][key] for key in (
        "imageId", "frontendManifestSha256", "apiContractSha256", "routeConfigSha256")}
    previous["migrationPlan"] = "none"
    candidate = {key: manifest[key] for key in (
        "frontendManifestSha256", "apiContractSha256", "routeConfigSha256", "migrationPlan")}
    candidate["imageId"] = manifest["archiveImageId"]
    switch = CombinedSwitch(ops, root)
    with lock(root):
        def check_authorization():
            now = clock()
            fixture_evidence(host_bytes, now, "FIXTURE_HOST_COMPATIBLE")
            fixture_evidence(cost_bytes, now, "FIXTURE_ZERO_COST")
            key = validate_anchor(*trust())
            return verify_record(raw, signature, manifest, manifest_hash, preparation,
                                 host_bytes, cost_bytes, key, now)

        # Check before accepting bytes, then check current trust and time again before mutation.
        verified = check_authorization()
        receipt = root / ("consumed-" + verified["authorizationSha256"] + ".json")
        require(not os.path.lexists(receipt), "authorization already consumed")
        switch.check_locked(previous, candidate, staged=False)
        archive = stage_transfer(root, stream, size, manifest["archiveSha256"])
        verified = check_authorization()
        _consume_locked(root, verified, clock())
        ops.stage_verified_fixture(candidate, archive)
        switch.check_locked(previous, candidate, staged=True)
        # A long stage must never turn a previously valid signature into a late switch.
        verified = check_authorization()
        require(clock() < utc(verified["expiresAt"]), "authorization expired before switch")
        switch.switch_locked(previous, candidate)
    return {"result": "ISOLATED_COMBINED_REHEARSAL_PASS", "activationAllowed": False}
