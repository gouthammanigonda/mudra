"""Local readback of a provenance-verified Docker save and copied frontend.

No Docker commands, extraction, SSH or activation. Inspect JSON and frontend must
come from the same locally loaded image via the documented operator procedure.
"""
import hashlib
import json
import os
import re
import stat
import sys
import tarfile
from pathlib import Path

from provenance import (MAX_ARCHIVE, matches, read_manifest, regular_file,
                        require, stream_hash)

MAX_TAR = 8 * 1024**3
MAX_METADATA = 1024**2
MAX_FRONTEND = 256 * 1024**2
MAX_FILES = 4096
DIGEST = r"sha256:[a-f0-9]{64}"


def file_json(path):
    with regular_file(path, MAX_METADATA) as stream:
        return json.loads(stream.read(MAX_METADATA + 1))


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def canonical_tar_name(name):
    require(isinstance(name, str) and not name.startswith("/") and
            "\\" not in name and all(p not in ("", ".", "..") for p in name.split("/")),
            "ARCHIVE_PATH")
    return name


def metadata_member(archive, members, name):
    member = members.get(canonical_tar_name(name))
    require(member is not None and member.isfile() and
            0 < member.size <= MAX_METADATA, "ARCHIVE_METADATA")
    with archive.extractfile(member) as stream:
        raw = stream.read(MAX_METADATA + 1)
    require(len(raw) == member.size, "ARCHIVE_METADATA_SIZE")
    return raw


def read_archive(path, m):
    with regular_file(path, MAX_ARCHIVE) as stream:
        actual, _ = stream_hash(stream, MAX_ARCHIVE)
        require(actual == m["archiveSha256"], "ARCHIVE_DIGEST")
        stream.seek(0)
        # Docker save format only; never extract a tar member to a filesystem.
        with tarfile.open(fileobj=stream, mode="r:gz") as archive:
            members = {}
            total = 0
            for member in archive:
                name = member.name.removeprefix("./").rstrip("/")
                canonical_tar_name(name)
                require(name not in members and len(members) < MAX_FILES, "ARCHIVE_ENTRIES")
                require(member.isfile() or member.isdir(), "ARCHIVE_ENTRY_TYPE")
                total += member.size
                require(total <= MAX_TAR, "ARCHIVE_UNCOMPRESSED_LIMIT")
                members[name] = member
            records = json.loads(metadata_member(archive, members, "manifest.json"))
            require(isinstance(records, list) and len(records) == 1, "SINGLE_IMAGE_REQUIRED")
            record = records[0]
            tag = "mudra-preview:" + m["sourceCommit"]
            require(record.get("RepoTags") in ([tag], ["docker.io/library/" + tag]),
                    "ARCHIVE_TAG")
            config_path = record["Config"]
            config_raw = metadata_member(archive, members, config_path)
            config_digest = "sha256:" + sha(config_raw)
            config_name = config_digest.removeprefix("sha256:")
            require(config_path in (config_name + ".json", "blobs/sha256/" + config_name),
                    "CONFIG_DIGEST_PATH")
            config = json.loads(config_raw)
            require(config.get("os") == "linux" and config.get("architecture") == "arm64",
                    "IMAGE_PLATFORM")
            root = config.get("rootfs") or {}
            layers = root.get("diff_ids")
            require(root.get("type") == "layers" and isinstance(layers, list) and
                    0 < len(layers) <= 128 and all(matches(x, DIGEST) for x in layers),
                    "ROOTFS_DIFF_IDS")
            paths = record.get("Layers")
            require(isinstance(paths, list) and len(paths) == len(layers), "LAYER_COUNT")
            for name in paths:
                layer = members.get(canonical_tar_name(name))
                require(layer is not None and layer.isfile() and layer.size > 0, "LAYER_MEMBER")
            ids = {config_digest}
            # Docker stores can expose a config digest or an OCI manifest digest.
            # Accept the latter only if the archive contains that exact manifest,
            # referring to the same config and ordered layer blob paths/sizes.
            recorded = m["archiveImageId"]
            if recorded != config_digest:
                raw = metadata_member(archive, members, "blobs/sha256/" + recorded[7:])
                require("sha256:" + sha(raw) == recorded, "OCI_MANIFEST_DIGEST")
                oci = json.loads(raw)
                require(oci.get("schemaVersion") == 2 and
                        (oci.get("config") or {}).get("digest") == config_digest and
                        (oci.get("config") or {}).get("size") == len(config_raw),
                        "OCI_CONFIG_BINDING")
                descriptors = oci.get("layers")
                require(isinstance(descriptors, list) and len(descriptors) == len(paths),
                        "OCI_LAYER_COUNT")
                for descriptor, name in zip(descriptors, paths):
                    digest = descriptor.get("digest")
                    require(matches(digest, DIGEST) and name == "blobs/sha256/" + digest[7:] and
                            descriptor.get("size") == members[name].size, "OCI_LAYER_BINDING")
                ids.add(recorded)
            return config, layers, ids


def verify_inspect(config, layers, ids, inspect):
    require(inspect.get("Id") in ids and inspect.get("Os") == "linux" and
            inspect.get("Architecture") == "arm64", "LOADED_IMAGE_ID_OR_PLATFORM")
    require(inspect.get("RootFS") == {"Type": "layers", "Layers": layers},
            "LOADED_LAYER_ORDER")
    expected = config.get("config") or {}
    actual = inspect.get("Config") or {}
    require(expected.get("User") == "node" and expected.get("WorkingDir") == "/app" and
            expected.get("Cmd") == ["node", "dist/entrypoints/identity-preview.js"],
            "PREVIEW_RUNTIME_CONFIG")
    require(set(actual) == {"User", "WorkingDir", "Cmd", "Entrypoint"} and
            all(actual[k] == expected.get(k) for k in actual), "LOADED_RUNTIME_CONFIG")


def frontend_digest(directory):
    root = Path(os.path.abspath(directory))
    require(root.resolve(strict=True) == root and root.is_dir(), "FRONTEND_DIRECTORY")
    files = []
    total = 0
    for current, dirs, names in os.walk(root, followlinks=False):
        for name in dirs:
            path = Path(current) / name
            require(stat.S_ISDIR(path.lstat().st_mode), "FRONTEND_DIRECTORY_TYPE")
        for name in names:
            path = Path(current) / name
            st = path.lstat()
            require(stat.S_ISREG(st.st_mode) and st.st_nlink == 1, "FRONTEND_FILE_TYPE")
            rel = "./" + path.relative_to(root).as_posix()
            require(not any(c in rel for c in ("\n", "\r", "\\")), "FRONTEND_FILENAME")
            total += st.st_size
            require(total <= MAX_FRONTEND and len(files) < MAX_FILES, "FRONTEND_LIMIT")
            # Empty files are legitimate static artifacts.
            if st.st_size == 0:
                require(path.stat().st_size == 0, "FRONTEND_FILE_CHANGED")
                digest = sha(b"")
            else:
                with regular_file(path, MAX_FRONTEND) as stream:
                    digest, size = stream_hash(stream, MAX_FRONTEND)
                require(size == st.st_size, "FRONTEND_FILE_CHANGED")
            files.append((rel, digest))
    require(any(name == "./index.html" for name, _ in files) and len(files) >= 2,
            "FRONTEND_REQUIRED_FILES")
    lines = "".join(digest + "  " + name + "\n" for name, digest in
                    sorted(files, key=lambda pair: pair[0].encode("utf-8")))
    return sha(lines.encode("utf-8")), len(files)


def main(argv):
    require(len(argv) == 8, "USAGE")
    args = dict(zip(argv[::2], argv[1::2]))
    require(set(args) == {"--manifest", "--archive", "--inspect-json", "--frontend-dir"},
            "USAGE")
    m, manifest_hash = read_manifest(args["--manifest"])
    require(matches(m.get("frontendManifestSha256"), r"[a-f0-9]{64}"), "FRONTEND_MANIFEST")
    config, layers, ids = read_archive(args["--archive"], m)
    verify_inspect(config, layers, ids, file_json(args["--inspect-json"]))
    digest, count = frontend_digest(args["--frontend-dir"])
    require(digest == m["frontendManifestSha256"], "FRONTEND_DIGEST_MISMATCH")
    return {"result": "LOCAL_COMPONENT_READBACK_MATCH", "sourceCommit": m["sourceCommit"],
            "manifestSha256": manifest_hash, "archiveSha256": m["archiveSha256"],
            "frontendManifestSha256": digest, "frontendFiles": count,
            "layerCount": len(layers), "activationAllowed": False,
            "outstanding": ["VERIFY_TRUSTED_PROVENANCE_AND_APPROVAL", "VERIFY_INSPECT_AND_COPY_ORIGIN",
                            "VERIFY_HOST_GUARD_COST_AND_RESOURCES", "REHEARSE_TRANSFER_AND_ROLLBACK"]}


if __name__ == "__main__":
    try:
        print(json.dumps(main(sys.argv[1:]), indent=2))
    except Exception:
        print("COMPONENT_READBACK_REFUSED: invalid or unavailable evidence; no host changes.",
              file=sys.stderr)
        sys.exit(1)
