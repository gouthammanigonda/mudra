"""Verify the exact GitHub artifact and the image loaded from it."""

import hashlib
import json
import re
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path
from zipfile import ZipFile

IMAGE_FILE = "mudra-hosted-identity.tar.gz"
FILES = {IMAGE_FILE, "base-image.txt", "source-commit.txt", "image-id.txt"}
SHA = re.compile(r"[0-9a-f]{64}")


def require(condition, message):
    if not condition:
        raise SystemExit(message)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def stream_digest(source):
    checksum = hashlib.sha256()
    for block in iter(lambda: source.read(1024 * 1024), b""):
        checksum.update(block)
    return checksum.hexdigest()


def file_digest(file):
    with file.open("rb") as source:
        return stream_digest(source)


def payload(directory, revision):
    require(re.fullmatch(r"[0-9a-f]{40}", revision), "Invalid source revision")
    checks = {}
    for line in (directory / "SHA256SUMS").read_text().splitlines():
        checksum, name = line.split()
        require(name in FILES and name not in checks and SHA.fullmatch(checksum), "Invalid checksum manifest")
        checks[name] = checksum
    require(checks.keys() == FILES, "Incomplete checksum manifest")
    for name, checksum in checks.items():
        require(file_digest(directory / name) == checksum, "Package checksum mismatch")
    require((directory / "source-commit.txt").read_text().strip() == revision, "Package revision mismatch")


def unpack(zip_path, expected, directory, revision):
    require(SHA.fullmatch(expected) and file_digest(zip_path) == expected, "GitHub ZIP digest mismatch")
    with ZipFile(zip_path) as archive:
        allowed = FILES | {"SHA256SUMS"}
        require(len(archive.namelist()) == len(allowed) and set(archive.namelist()) == allowed, "Unexpected package files")
        for name in sorted(allowed):
            with archive.open(name) as source, (directory / name).open("xb") as destination:
                shutil.copyfileobj(source, destination)
    payload(directory, revision)


def docker(*arguments, check=True):
    return subprocess.run(
        ["sudo", "-n", "docker", *arguments], capture_output=True, check=check
    )


def load(directory, revision):
    payload(directory, revision)
    image = "mudra-hosted-identity:" + revision
    expected = (directory / "image-id.txt").read_text().strip()
    require(re.fullmatch(r"sha256:[0-9a-f]{64}", expected), "Invalid packaged image ID")
    with tarfile.open(directory / IMAGE_FILE, "r:gz") as archive:
        manifest = json.load(archive.extractfile("manifest.json"))
        require(len(manifest) == 1 and manifest[0]["RepoTags"] == [image], "Unexpected Docker archive tag")
        entry = manifest[0]
        config_bytes = archive.extractfile(entry["Config"]).read()
        require("sha256:" + digest(config_bytes) == expected, "Docker archive config digest mismatch")
        config = json.loads(config_bytes)

        result = docker("image", "inspect", image, check=False)
        if result.returncode != 0:
            docker("load", "--input", str(directory / IMAGE_FILE))
            result = docker("image", "inspect", image)
        [loaded] = json.loads(result.stdout)
        require((loaded["Os"], loaded["Architecture"], loaded["Config"]["User"]) == ("linux", "amd64", "node"), "Unexpected loaded image platform or user")
        require(loaded["RootFS"]["Layers"] == config["rootfs"]["diff_ids"], "Loaded rootfs layers differ")
        if loaded["Id"] != expected:
            loaded_id = loaded["Id"]
            require(re.fullmatch(r"sha256:[0-9a-f]{64}", loaded_id), "Invalid loaded OCI manifest ID")
            raw = subprocess.check_output(
                ["sudo", "-n", "ctr", "--address", "/run/containerd/containerd.sock",
                 "--namespace", "moby", "content", "get", loaded_id]
            )
            require("sha256:" + digest(raw) == loaded_id, "Loaded OCI manifest digest mismatch")
            oci = json.loads(raw)
            require(oci["config"]["digest"] == expected, "Loaded OCI config digest mismatch")
            layers = []
            for layer in entry["Layers"]:
                member = archive.getmember(layer)
                match = re.fullmatch(r"blobs/sha256/([0-9a-f]{64})", layer)
                checksum = match[1] if match else stream_digest(archive.extractfile(member))
                layers.append(("sha256:" + checksum, member.size))
            require([(layer["digest"], layer["size"]) for layer in oci["layers"]] == layers, "Loaded OCI layers differ")
    print("Private acceptance image identity verified")


if __name__ == "__main__":
    if len(sys.argv) == 6 and sys.argv[1] == "unpack":
        unpack(Path(sys.argv[2]), sys.argv[3], Path(sys.argv[4]), sys.argv[5])
    elif len(sys.argv) == 4 and sys.argv[1] == "load":
        load(Path(sys.argv[2]), sys.argv[3])
    else:
        raise SystemExit("Use unpack ZIP SHA256 DIRECTORY REVISION or load DIRECTORY REVISION")
