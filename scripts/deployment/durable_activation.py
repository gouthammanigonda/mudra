"""Crash-recoverable combined activation model. Private fixtures only.

A durable intent precedes every pointer change. A crash before the intent is
cleared is recovered conservatively to the last verified compatible release.
No systemd, Docker, SSH, real host paths or public activation are performed.
"""
import base64
import binascii
import json
import os
import stat
import tempfile

from isolated_rehearsal import fixture_root, lock, require, validate_release
from provenance import regular_file

MAX_RECORD = 4096
MAX_JOURNAL = 16384
ACTIVE = "active.json"
JOURNAL = "activation-intent.json"


def sync_dir(root):
    fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def atomic_write(root, name, data):
    # Same-filesystem replacement with persisted contents and directory entry.
    fd, tmp = tempfile.mkstemp(dir=root, prefix=".activation-")
    try:
        with os.fdopen(fd, "wb") as handle:
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(tmp, root / name)
        sync_dir(root)
    finally:
        if os.path.lexists(tmp):
            os.unlink(tmp)


def read_record(path, maximum):
    with regular_file(path, maximum) as handle:
        st = os.fstat(handle.fileno())
        require(st.st_uid == os.getuid() and not stat.S_IMODE(st.st_mode) & 0o022,
                "record ownership or permissions")
        data = handle.read(maximum + 1)
    require(len(data) <= maximum, "record size")
    return data


def compatible(previous, candidate):
    validate_release(previous)
    validate_release(candidate)
    for key in ("apiContractSha256", "routeConfigSha256"):
        require(previous[key] == candidate[key], "incompatible rollback contract")


def read_intent(root):
    raw = read_record(root / JOURNAL, MAX_JOURNAL)
    record = json.loads(raw)
    require(isinstance(record, dict) and set(record) == {
        "version", "previous", "candidate", "previousBytes"
    } and record["version"] == 1, "invalid intent")
    compatible(record["previous"], record["candidate"])
    try:
        previous_bytes = base64.b64decode(record["previousBytes"], validate=True)
    except (binascii.Error, TypeError, ValueError):
        raise ValueError("invalid prior bytes") from None
    require(0 < len(previous_bytes) <= MAX_RECORD and
            json.loads(previous_bytes) == record["previous"], "prior bytes mismatch")
    return record, previous_bytes


def clear_intent(root):
    (root / JOURNAL).unlink()
    sync_dir(root)


def recover_locked(root, check_ready):
    record, old = read_intent(root)
    active = json.loads(read_record(root / ACTIVE, MAX_RECORD))
    require(active in (record["previous"], record["candidate"]), "active identity changed")
    atomic_write(root, ACTIVE, old)
    # If readiness fails, retain durable intent. The next recovery can retry,
    # but a new activation must never overwrite unresolved rollback evidence.
    require(check_ready(record["previous"]), "prior readiness failed; intent retained")
    clear_intent(root)


def recover_fixture(root, check_ready):
    root = fixture_root(root)
    with lock(root):
        require(os.path.lexists(root / JOURNAL), "no pending activation")
        recover_locked(root, check_ready)
    return {"result": "FIXTURE_RECOVERED", "activationAllowed": False}


def activate_fixture(root, previous, candidate, check_ready):
    root = fixture_root(root)
    compatible(previous, candidate)
    require(previous != candidate, "identical candidate")
    with lock(root):
        require(not os.path.lexists(root / JOURNAL), "pending recovery required")
        old = read_record(root / ACTIVE, MAX_RECORD)
        require(json.loads(old) == previous, "active identity changed")
        require(check_ready(previous), "prior readiness failed before switch")
        new = json.dumps(candidate, sort_keys=True).encode()
        require(len(new) <= MAX_RECORD, "candidate record size")
        intent = json.dumps({
            "version": 1, "previous": previous, "candidate": candidate,
            "previousBytes": base64.b64encode(old).decode("ascii"),
        }, sort_keys=True).encode()
        require(len(intent) <= MAX_JOURNAL, "intent size")
        atomic_write(root, JOURNAL, intent)
        try:
            atomic_write(root, ACTIVE, new)
            require(check_ready(candidate), "candidate readiness failed")
        except BaseException:
            recover_locked(root, check_ready)
            raise
        # A crash before this point intentionally reverts to previous.
        clear_intent(root)
    return {"result": "FIXTURE_ACTIVATION_VERIFIED", "activationAllowed": False}
