"""Synthetic provenance tests; no GitHub calls or real credentials."""
import hashlib
import json
import tempfile
import unittest
import warnings
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

import provenance as p


def sha(data):
    return hashlib.sha256(data).hexdigest()


class ProvenanceTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.path = Path(self.temp.name).resolve() / "artifact.zip"
        self.rev = "a" * 40
        self.now = datetime(2026, 12, 15, tzinfo=timezone.utc)
        self.files = {
            p.ARCHIVE: b"synthetic image",
            "image-id.txt": ("sha256:" + "b"*64 + "\n").encode(),
            "base-image.txt": ("node@sha256:" + "c"*64 + "\n").encode(),
            "source-commit.txt": (self.rev + "\n").encode(),
            "pr-head.txt": (self.rev + "\n").encode(),
        }
        self.files["SHA256SUMS"] = "".join(
            f"{sha(data)}  {name}\n" for name, data in self.files.items()
        ).encode()
        self.m = {"version": 1, "component": "all", "sourceCommit": self.rev,
                  "prHead": self.rev, "ciRun": "123", "platform": "linux/arm64",
                  "archiveSha256": sha(self.files[p.ARCHIVE]),
                  "archiveImageId": "sha256:" + "b"*64}
        repo = {"id": 42, "full_name": p.REPO}
        self.run = {"id": 123, "event": "workflow_dispatch", "head_branch": "main",
                    "head_sha": self.rev, "run_attempt": 1, "status": "completed",
                    "conclusion": "success", "path": p.WORKFLOW,
                    "repository": repo, "head_repository": dict(repo)}
        self.artifact = {"id": 456, "name": "mudra-preview-arm64-" + self.rev,
                         "expired": False, "expires_at": "2026-12-16T00:00:00Z",
                         "workflow_run": {"id": 123, "head_branch": "main",
                                          "head_sha": self.rev, "repository_id": 42,
                                          "head_repository_id": 42}}
        self.write_zip()

    def write_zip(self, extra=None):
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", UserWarning)
            with zipfile.ZipFile(self.path, "w") as archive:
                for name, value in self.files.items():
                    archive.writestr(name, value)
                if extra:
                    archive.writestr(*extra)
        raw = self.path.read_bytes()
        self.artifact.update(digest="sha256:" + sha(raw), size_in_bytes=len(raw))

    def metadata(self):
        p.verify_metadata(self.m, "456", self.run, self.artifact, self.now)

    def verify(self):
        self.metadata()
        return p.verify_zip(self.m, self.artifact, self.path)

    def test_good_artifact(self):
        self.assertEqual(self.verify(), sha(self.path.read_bytes()))

    def test_reject_non_dispatch(self):
        self.run["event"] = "pull_request"
        with self.assertRaisesRegex(ValueError, "RUN_NOT_ELIGIBLE"):
            self.metadata()

    def test_reject_wrong_branch(self):
        self.run["head_branch"] = "feature"
        with self.assertRaisesRegex(ValueError, "RUN_NOT_ELIGIBLE"):
            self.metadata()

    def test_reject_wrong_revision(self):
        self.run["head_sha"] = "d"*40
        with self.assertRaisesRegex(ValueError, "RUN_NOT_ELIGIBLE"):
            self.metadata()

    def test_reject_failed_run(self):
        self.run["conclusion"] = "failure"
        with self.assertRaisesRegex(ValueError, "RUN_NOT_ELIGIBLE"):
            self.metadata()

    def test_reject_retry(self):
        self.run["run_attempt"] = 2
        with self.assertRaisesRegex(ValueError, "RUN_NOT_ELIGIBLE"):
            self.metadata()

    def test_reject_other_workflow(self):
        self.run["path"] = ".github/workflows/other.yml"
        with self.assertRaisesRegex(ValueError, "WORKFLOW_PATH"):
            self.metadata()

    def test_reject_other_repo(self):
        self.run["head_repository"]["full_name"] = "other/mudra"
        with self.assertRaisesRegex(ValueError, "REPOSITORY_IDENTITY"):
            self.metadata()

    def test_reject_wrong_artifact(self):
        self.artifact["id"] = 999
        with self.assertRaisesRegex(ValueError, "ARTIFACT_IDENTITY"):
            self.metadata()

    def test_reject_expired_artifact(self):
        self.artifact["expires_at"] = "2026-12-14T00:00:00Z"
        with self.assertRaisesRegex(ValueError, "ARTIFACT_EXPIRED"):
            self.metadata()

    def test_reject_other_run_artifact(self):
        self.artifact["workflow_run"]["id"] = 999
        with self.assertRaisesRegex(ValueError, "ARTIFACT_RUN_LINK"):
            self.metadata()

    def test_reject_missing_digest(self):
        del self.artifact["digest"]
        with self.assertRaisesRegex(ValueError, "ARTIFACT_DIGEST_REQUIRED"):
            self.metadata()

    def test_reject_wrong_zip_hash(self):
        self.artifact["digest"] = "sha256:" + "9"*64
        with self.assertRaisesRegex(ValueError, "GITHUB_ZIP_DIGEST_MISMATCH"):
            self.verify()

    def test_reject_wrong_size(self):
        self.artifact["size_in_bytes"] += 1
        with self.assertRaisesRegex(ValueError, "GITHUB_ZIP_SIZE_MISMATCH"):
            self.verify()

    def test_reject_duplicate_entry(self):
        self.write_zip((p.ARCHIVE, b"duplicate"))
        with self.assertRaisesRegex(ValueError, "ZIP_ENTRIES"):
            self.verify()

    def test_reject_path_traversal(self):
        self.write_zip(("../payload", b"payload"))
        with self.assertRaisesRegex(ValueError, "ZIP_ENTRIES"):
            self.verify()

    def test_reject_tampered_payload(self):
        self.files[p.ARCHIVE] = b"changed"
        self.write_zip()
        with self.assertRaisesRegex(ValueError, "ZIP_MEMBER_DIGEST"):
            self.verify()

    def test_reject_unbound_archive(self):
        self.m["archiveSha256"] = "9"*64
        with self.assertRaisesRegex(ValueError, "MANIFEST_ARCHIVE_BINDING"):
            self.verify()

    def test_cli_result_does_not_authorize_activation(self):
        manifest = self.path.parent / "manifest.json"
        manifest.write_text(json.dumps(self.m))
        with patch.object(p, "github_json", side_effect=[self.run, self.artifact]), \
                patch.object(p, "datetime") as clock:
            clock.now.return_value = self.now
            clock.fromisoformat.side_effect = datetime.fromisoformat
            result = p.main(["--manifest", str(manifest), "--artifact-id", "456",
                             "--zip", str(self.path)])
        self.assertEqual(result["result"], "GITHUB_ARTIFACT_PROVENANCE_VERIFIED")
        self.assertFalse(result["activationAllowed"])


if __name__ == "__main__":
    unittest.main()
