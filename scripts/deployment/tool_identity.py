"""Compare a bounded deployment tool bundle with independently trusted byte digests.

This helper is read-only. A matching bundle does not authorize remote execution.
"""

import base64
import binascii
import hashlib
import inspect
import json
import os
import re
import stat
import subprocess
import sys
import tempfile
from contextlib import contextmanager
from pathlib import Path

from provenance import REPO, github_json, require
from isolated_rehearsal import fixture_root, lock

MAX_TOOL_BYTES = 1024 * 1024
REMOTE_TOOLS = "/opt/mudra/deployment/tools"
REMOTE_FILENAMES = (
    "authorization_consumption.py", "component_readback.py", "durable_activation.py",
    "isolated_rehearsal.py", "oracle_service.py", "owner_trust.py", "protected_pipeline.py",
    "provenance.py", "release_authorization.py", "tool_identity.py",
)


def _verified_bytes(root, expected):
    root = Path(root)
    require(root.is_absolute() and root.resolve(strict=True) == root, "tool root path")
    require(root.is_dir(), "tool root type")
    require(isinstance(expected, dict) and 0 < len(expected) <= 64, "tool manifest")
    actual = {}
    directory = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    try:
        # Flat, exact file set prevents an extra importable module from being admitted.
        require(set(os.listdir(directory)) == set(expected), "unexpected tool bundle entries")
        for name, digest in sorted(expected.items()):
            require(isinstance(name, str) and re.fullmatch(r"[a-zA-Z0-9_]+\.py", name),
                    "invalid tool filename")
            require(isinstance(digest, str) and re.fullmatch(r"[a-f0-9]{64}", digest),
                    "invalid tool digest")
            fd = os.open(name, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=directory)
            with os.fdopen(fd, "rb") as stream:
                info = os.fstat(stream.fileno())
                require(stat.S_ISREG(info.st_mode) and info.st_nlink == 1
                        and info.st_size <= MAX_TOOL_BYTES, "invalid tool file")
                data = stream.read(MAX_TOOL_BYTES + 1)
                require(len(data) == info.st_size and len(data) <= MAX_TOOL_BYTES,
                        "tool size changed")
            require(hashlib.sha256(data).hexdigest() == digest, "tool digest mismatch")
            actual[name] = data
        require(set(os.listdir(directory)) == set(expected), "tool bundle changed")
    finally:
        os.close(directory)
    return actual


def verify_tool_bundle(root, expected):
    actual = _verified_bytes(root, expected)
    return {"result": "TOOL_BUNDLE_BYTES_VERIFIED",
            "files": {name: hashlib.sha256(data).hexdigest() for name, data in actual.items()},
            "activationAllowed": False}


@contextmanager
def isolated_tool_snapshot(root, source, expected):
    """Copy the very bytes verified, not a second read of the untrusted source.

    Only a disposable fixture. No subprocess execution or production mutation.
    A same-UID adversary is outside this fixture's protection boundary.
    """
    root = fixture_root(root)
    with lock(root):
        verified = _verified_bytes(source, expected)
        with tempfile.TemporaryDirectory(dir=root, prefix="verified-tools-") as temporary:
            snapshot = Path(temporary)
            for name, data in verified.items():
                fd = os.open(snapshot / name, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o400)
                with os.fdopen(fd, "wb") as output:
                    output.write(data)
                    output.flush()
                    os.fsync(output.fileno())
            snapshot.chmod(0o500)
            try:
                verify_tool_bundle(snapshot, expected)
                yield snapshot
            finally:
                snapshot.chmod(0o700)


def rehearse_verified_execution(root, source, expected):
    """Execute one disposable entry point using the verified private snapshot."""
    require("pipeline_probe.py" in expected, "missing fixture entry point")
    with isolated_tool_snapshot(root, source, expected) as snapshot:
        # Isolated Python ignores caller Python settings and never imports from the upload tree.
        bootstrap = ("import runpy, sys; sys.path.insert(0, sys.argv[1]); "
                     "runpy.run_path(sys.argv[1] + '/pipeline_probe.py', run_name='__main__')")
        result = subprocess.run([sys.executable, "-I", "-S", "-B", "-c", bootstrap, str(snapshot)],
                                cwd=snapshot, env={"PATH": os.defpath}, capture_output=True,
                                timeout=15, check=False)
        require(result.returncode == 0 and result.stdout == b"MUDRA_VERIFIED_TOOL_FIXTURE\n",
                "verified fixture execution failed")
    return {"result": "ISOLATED_VERIFIED_EXECUTION", "activationAllowed": False}


def protected_readback(root, expected):
    root = Path(root)
    require(os.geteuid() == 0 and root.is_absolute(), "protected root required")
    for directory in [*reversed(root.parents), root]:
        mode = directory.lstat()
        require(stat.S_ISDIR(mode.st_mode) and mode.st_uid == 0 and not mode.st_mode & 0o022,
                "unprotected tool directory")
    for name in expected:
        require(re.fullmatch(r"[a-zA-Z0-9_]+\.py", name), "invalid tool filename")
        info = (root / name).lstat()
        require(stat.S_ISREG(info.st_mode) and info.st_uid == 0 and not info.st_mode & 0o022,
                "unprotected tool file")
    return {name: hashlib.sha256(data).hexdigest() for name, data in _verified_bytes(root, expected).items()}


def remote_readback_program(expected):
    """Build a read-only probe that imports no candidate or remote deployment module."""
    return ("import hashlib, json, os, re, stat\nfrom pathlib import Path\n"
            + f"MAX_TOOL_BYTES = {MAX_TOOL_BYTES}\n"
            + inspect.getsource(require) + inspect.getsource(_verified_bytes)
            + inspect.getsource(protected_readback)
            + f"print(json.dumps(protected_readback({REMOTE_TOOLS!r}, {expected!r})))\n").encode()


def verify_remote_tools(revision, run_readonly):
    evidence = trusted_tool_digests(revision, REMOTE_FILENAMES)
    expected = evidence["files"]
    actual = json.loads(run_readonly(remote_readback_program(expected)))
    require(actual == expected, "remote readback mismatch")
    require(github_json(f"repos/{REPO}/commits/main").get("sha") == revision,
            "main changed during remote readback")
    return {**evidence, "result": "PROTECTED_REMOTE_TOOL_READBACK_VERIFIED"}



def trusted_tool_digests(revision, filenames):
    """Read exact GitHub commit blobs, not mutable branch contents or remote claims."""
    require(isinstance(revision, str) and re.fullmatch(r"[a-f0-9]{40}", revision),
            "invalid tool revision")
    require(isinstance(filenames, (tuple, list)) and 0 < len(filenames) <= 64
            and all(isinstance(name, str) and re.fullmatch(r"[a-zA-Z0-9_]+\.py", name)
                    for name in filenames) and len(set(filenames)) == len(filenames),
            "invalid trusted tool list")
    head = github_json(f"repos/{REPO}/commits/main")
    require(head.get("sha") == revision, "tool revision is not current main")
    digests = {}
    for name in sorted(filenames):
        path = "scripts/deployment/" + name
        blob = github_json(f"repos/{REPO}/contents/{path}?ref={revision}")
        require(blob.get("path") == path and blob.get("type") == "file"
                and blob.get("encoding") == "base64", "unexpected GitHub tool response")
        encoded = blob.get("content")
        require(isinstance(encoded, str) and len(encoded) <= 2 * MAX_TOOL_BYTES,
                "invalid GitHub tool content")
        try:
            data = base64.b64decode(encoded.replace("\n", ""), validate=True)
        except binascii.Error as error:
            raise ValueError("invalid GitHub tool encoding") from error
        require(0 < len(data) <= MAX_TOOL_BYTES and blob.get("size") == len(data),
                "invalid GitHub tool size")
        # Git object identity plus SHA-256 of the actual bytes.
        git_header = f"blob {len(data)}\0".encode("ascii")
        require(blob.get("sha") == hashlib.sha1(git_header + data).hexdigest(),
                "GitHub blob identity mismatch")
        digests[name] = hashlib.sha256(data).hexdigest()
    require(github_json(f"repos/{REPO}/commits/main").get("sha") == revision,
            "main changed during tool verification")
    return {"result": "GITHUB_TOOL_DIGESTS_VERIFIED", "sourceCommit": revision,
            "files": digests, "activationAllowed": False}
