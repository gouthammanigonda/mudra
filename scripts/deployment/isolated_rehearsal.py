"""Receive checked bytes and exercise pointer rollback in a private fixture only."""

import fcntl
import hashlib
import json
import os
import re
import shutil
import stat
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

from provenance import MAX_ARCHIVE, regular_file


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha256(value):
    return isinstance(value, str) and re.fullmatch(r"[a-f0-9]{64}", value)


def fixture_root(path):
    root = Path(path)
    require(root.is_absolute() and root.resolve(strict=True) == root, "fixture path")
    mode = root.lstat()
    require(root.name.startswith("mudra-deploy-rehearsal-") and stat.S_ISDIR(mode.st_mode)
            and mode.st_uid == os.getuid() and stat.S_IMODE(mode.st_mode) == 0o700,
            "fixture must be a private, disposable directory")
    return root


@contextmanager
def lock(root):
    # A persistent lock file is harmless after process exit. Never remove its inode.
    flags = os.O_CREAT | os.O_RDWR | os.O_NOFOLLOW | os.O_NONBLOCK
    with os.fdopen(os.open(root / "rehearsal.lock", flags, 0o600), "r+b") as handle:
        require(stat.S_ISREG(os.fstat(handle.fileno()).st_mode), "lock file type")
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        yield


def receive(root, stream, size, expected):
    root = fixture_root(root)
    with lock(root):
        receive_locked(root, stream, size, expected)


def receive_locked(root, stream, size, expected):
    require(type(size) is int and 0 < size <= MAX_ARCHIVE and sha256(expected), "transfer inputs")
    target = root / (expected + ".artifact")
    require(not os.path.lexists(target), "verified artifact already present")
    require(shutil.disk_usage(root).free >= size + 64 * 1024**2, "insufficient staging space")
    with tempfile.TemporaryDirectory(dir=root, prefix="partial-") as temporary:
        payload = Path(temporary) / "payload"
        digest = hashlib.sha256()
        received = 0
        with payload.open("xb") as output:
            while received < size:
                chunk = stream.read(min(64 * 1024, size - received))
                require(chunk, "transfer interrupted")
                output.write(chunk)
                digest.update(chunk)
                received += len(chunk)
            require(not stream.read(1), "transfer exceeded declared size")
            require(digest.hexdigest() == expected, "transfer digest mismatch")
            output.flush()
            os.fsync(output.fileno())
        os.replace(payload, target)
        directory = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)
    return target


def validate_release(release):
    require(isinstance(release, dict) and set(release) == {
        "imageId", "frontendManifestSha256", "apiContractSha256", "routeConfigSha256", "migrationPlan"
    }, "release shape")
    require(isinstance(release["imageId"], str) and release["imageId"].startswith("sha256:")
            and sha256(release["imageId"][7:]), "image identity")
    require(all(sha256(release[key]) for key in (
        "frontendManifestSha256", "apiContractSha256", "routeConfigSha256"
    )), "component identities")
    require(release["migrationPlan"] == "none", "rollback with migrations requires separate review")


def switch_fixture(root, previous, candidate, check_ready):
    """Switch only synthetic component pointers. A failed check restores the exact prior bytes."""
    root = fixture_root(root)
    validate_release(previous)
    validate_release(candidate)
    for key in ("apiContractSha256", "routeConfigSha256"):
        require(previous[key] == candidate[key], "incompatible rollback contract")
    active = root / "active.json"
    with lock(root):
        with tempfile.TemporaryDirectory(dir=root, prefix="switch-") as temporary:
            pending = Path(temporary) / "candidate.json"
            rollback = Path(temporary) / "rollback.json"
            with regular_file(active, 4096) as handle:
                old_bytes = handle.read(4097)
            require(len(old_bytes) <= 4096 and json.loads(old_bytes) == previous, "active identity changed")
            rollback.write_bytes(old_bytes)
            pending.write_text(json.dumps(candidate), encoding="utf-8")
            os.replace(pending, active)
            try:
                require(check_ready(candidate), "candidate readiness failed")
            except BaseException:
                os.replace(rollback, active)
                if not check_ready(previous):
                    raise RuntimeError("fixture rollback readiness failed") from None
                raise


def main(argv):
    require(len(argv) == 3, "usage: isolated_rehearsal.py PRIVATE_FIXTURE_ROOT SIZE SHA256")
    root, size, digest = argv
    require(re.fullmatch(r"[1-9][0-9]{0,9}", size), "invalid transfer size")
    receive(fixture_root(root), sys.stdin.buffer, int(size), digest)
    print("ISOLATED_TRANSFER_VERIFIED activationAllowed=false")


if __name__ == "__main__":
    try:
        main(sys.argv[1:])
    except Exception:
        print("ISOLATED_TRANSFER_REFUSED", file=sys.stderr)
        sys.exit(1)
