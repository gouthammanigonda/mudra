"""Compare a bounded deployment tool bundle with independently trusted byte digests.

This helper is read-only. A matching bundle does not authorize remote execution.
"""

import hashlib
import os
import re
import stat
from pathlib import Path

from provenance import require

MAX_TOOL_BYTES = 1024 * 1024


def verify_tool_bundle(root, expected):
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
            actual[name] = hashlib.sha256(data).hexdigest()
            require(actual[name] == digest, "tool digest mismatch")
        require(set(os.listdir(directory)) == set(expected), "tool bundle changed")
    finally:
        os.close(directory)
    return {"result": "TOOL_BUNDLE_BYTES_VERIFIED", "files": actual,
            "activationAllowed": False}
