"""Read-only verification of a GitHub-hosted release artifact; no extraction or apply."""
import hashlib
import json
import os
import re
import stat
import subprocess
import sys
import zipfile
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

REPO = "gouthammanigonda/mudra"
WORKFLOW = ".github/workflows/identity-preview.yml"
ARCHIVE = "mudra-preview.tar.gz"
FILES = {ARCHIVE, "image-id.txt", "base-image.txt", "source-commit.txt", "pr-head.txt"}
SMALL = 64 * 1024
MAX_ARCHIVE = 2 * 1024**3
MAX_ZIP = MAX_ARCHIVE + 1024**2


def require(condition, reason):
    if not condition:
        raise ValueError(reason)


def matches(value, pattern):
    return isinstance(value, str) and re.fullmatch(pattern, value) is not None


@contextmanager
def regular_file(path, maximum):
    path = Path(os.path.abspath(path))
    require(path.resolve(strict=True) == path, "SYMLINK_PATH")
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK)
    with os.fdopen(fd, "rb") as stream:
        before = os.fstat(stream.fileno())
        require(stat.S_ISREG(before.st_mode) and 0 < before.st_size <= maximum,
                "FILE_TYPE_OR_SIZE")
        yield stream
        after = os.fstat(stream.fileno())
        require((before.st_size, before.st_mtime_ns, before.st_ctime_ns) ==
                (after.st_size, after.st_mtime_ns, after.st_ctime_ns), "FILE_CHANGED")


def stream_hash(stream, maximum):
    digest = hashlib.sha256()
    total = 0
    while chunk := stream.read(64 * 1024):
        total += len(chunk)
        require(total <= maximum, "SIZE_LIMIT")
        digest.update(chunk)
    return digest.hexdigest(), total


def read_manifest(path):
    with regular_file(path, SMALL) as stream:
        raw = stream.read(SMALL + 1)
        require(len(raw) <= SMALL, "MANIFEST_SIZE")
    manifest = json.loads(raw)
    require(isinstance(manifest, dict), "MANIFEST_TYPE")
    require(manifest.get("version") == 1 and manifest.get("component") == "all"
            and manifest.get("platform") == "linux/arm64", "MANIFEST_SCOPE")
    rev = manifest.get("sourceCommit")
    require(matches(rev, r"[a-f0-9]{40}") and manifest.get("prHead") == rev,
            "DISPATCH_REVISION")
    require(matches(manifest.get("ciRun"), r"[1-9][0-9]{0,19}"), "CI_RUN")
    require(matches(manifest.get("archiveSha256"), r"[a-f0-9]{64}"), "ARCHIVE_HASH")
    require(matches(manifest.get("archiveImageId"), r"sha256:[a-f0-9]{64}"), "IMAGE_ID")
    return manifest, hashlib.sha256(raw).hexdigest()


def github_json(path):
    # Existing local gh authentication; no token arguments, no shell, GET only.
    env = dict(os.environ, GH_PROMPT_DISABLED="1", GH_NO_UPDATE_NOTIFIER="1")
    result = subprocess.run(
        ["gh", "api", "--hostname", "github.com", "--method", "GET",
         "-H", "Accept: application/vnd.github+json", path],
        capture_output=True, env=env, timeout=30, check=True,
    )
    require(len(result.stdout) <= 1024**2, "API_RESPONSE_SIZE")
    return json.loads(result.stdout)


def verify_metadata(m, artifact_id, run, artifact, now):
    revision = m["sourceCommit"]
    require(str(run.get("id")) == m["ciRun"] and run.get("event") == "workflow_dispatch"
            and run.get("head_branch") == "main" and run.get("head_sha") == revision
            and run.get("run_attempt") == 1 and run.get("status") == "completed"
            and run.get("conclusion") == "success", "RUN_NOT_ELIGIBLE")
    require(run.get("path") in {WORKFLOW, WORKFLOW + "@refs/heads/main"}, "WORKFLOW_PATH")
    repo = run.get("repository") or {}
    head = run.get("head_repository") or {}
    require(repo.get("full_name") == REPO and head.get("full_name") == REPO
            and isinstance(repo.get("id"), int) and repo["id"] == head.get("id"),
            "REPOSITORY_IDENTITY")
    require(str(artifact.get("id")) == artifact_id
            and artifact.get("name") == "mudra-preview-arm64-" + revision
            and artifact.get("expired") is False, "ARTIFACT_IDENTITY")
    require(datetime.fromisoformat(artifact["expires_at"].replace("Z", "+00:00")) > now,
            "ARTIFACT_EXPIRED")
    linked = artifact.get("workflow_run") or {}
    require(str(linked.get("id")) == m["ciRun"] and linked.get("head_sha") == revision
            and linked.get("head_branch") == "main" and linked.get("repository_id") == repo["id"]
            and linked.get("head_repository_id") == repo["id"], "ARTIFACT_RUN_LINK")
    require(matches(artifact.get("digest"), r"sha256:[a-f0-9]{64}"), "ARTIFACT_DIGEST_REQUIRED")


def verify_zip(m, artifact, path):
    with regular_file(path, MAX_ZIP) as stream:
        zip_hash, size = stream_hash(stream, MAX_ZIP)
        require(artifact["digest"] == "sha256:" + zip_hash, "GITHUB_ZIP_DIGEST_MISMATCH")
        require(artifact.get("size_in_bytes") == size, "GITHUB_ZIP_SIZE_MISMATCH")
        stream.seek(0)
        with zipfile.ZipFile(stream) as archive:
            members = archive.infolist()
            require(len(members) == len(FILES) + 1 and
                    {i.filename for i in members} == FILES | {"SHA256SUMS"}, "ZIP_ENTRIES")
            for member in members:
                mode = member.external_attr >> 16
                require(not member.is_dir() and not stat.S_ISLNK(mode)
                        and not member.flag_bits & 1, "ZIP_ENTRY_TYPE")
                maximum = MAX_ARCHIVE if member.filename == ARCHIVE else SMALL
                require(0 < member.file_size <= maximum, "ZIP_ENTRY_SIZE")
            sums = {}
            for line in archive.read("SHA256SUMS").decode("utf-8").splitlines():
                match = re.fullmatch(r"([a-f0-9]{64})  ([a-z0-9.-]+)", line)
                require(match and match[2] in FILES and match[2] not in sums, "CHECKSUM_LIST")
                sums[match[2]] = match[1]
            require(set(sums) == FILES, "CHECKSUM_LIST")
            require(sums[ARCHIVE] == m["archiveSha256"], "MANIFEST_ARCHIVE_BINDING")
            for name in FILES:
                maximum = MAX_ARCHIVE if name == ARCHIVE else SMALL
                with archive.open(name) as entry:
                    digest, actual = stream_hash(entry, maximum)
                require(actual == archive.getinfo(name).file_size and digest == sums[name],
                        "ZIP_MEMBER_DIGEST")
            for name, expected in {
                "image-id.txt": m["archiveImageId"],
                "source-commit.txt": m["sourceCommit"],
                "pr-head.txt": m["prHead"],
            }.items():
                require(archive.read(name).decode("utf-8").strip() == expected, "METADATA_BINDING")
            require(matches(archive.read("base-image.txt").decode("utf-8").strip(),
                            r"node@sha256:[a-f0-9]{64}"), "BASE_IMAGE_ID")
    return zip_hash


def main(argv):
    require(len(argv) == 6, "USAGE")
    args = dict(zip(argv[::2], argv[1::2]))
    require(set(args) == {"--manifest", "--artifact-id", "--zip"}, "USAGE")
    artifact_id = args["--artifact-id"]
    require(matches(artifact_id, r"[1-9][0-9]{0,19}"), "ARTIFACT_ID")
    m, manifest_hash = read_manifest(args["--manifest"])
    run = github_json(f"repos/{REPO}/actions/runs/{m['ciRun']}")
    artifact = github_json(f"repos/{REPO}/actions/artifacts/{artifact_id}")
    verify_metadata(m, artifact_id, run, artifact, datetime.now(timezone.utc))
    zip_hash = verify_zip(m, artifact, args["--zip"])
    return {
        "result": "GITHUB_ARTIFACT_PROVENANCE_VERIFIED",
        "sourceCommit": m["sourceCommit"], "ciRun": m["ciRun"],
        "artifactId": artifact_id, "zipSha256": zip_hash,
        "archiveSha256": m["archiveSha256"], "manifestSha256": manifest_hash,
        "activationAllowed": False,
        "outstanding": ["VERIFY_OWNER_APPROVAL_AND_OTHER_CI_GATES",
                        "VERIFY_ACTUAL_IMAGE_AND_FRONTEND", "VERIFY_HOST_AND_COST",
                        "REHEARSE_TRANSFER_AND_ROLLBACK"],
    }


if __name__ == "__main__":
    try:
        print(json.dumps(main(sys.argv[1:]), indent=2))
    except Exception:
        print("PROVENANCE_REFUSED: invalid or unavailable artifact evidence; no host changes.",
              file=sys.stderr)
        sys.exit(1)
