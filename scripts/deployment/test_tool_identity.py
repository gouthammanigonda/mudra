import base64
import hashlib
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from isolated_rehearsal import lock
from tool_identity import (MAX_TOOL_BYTES, isolated_tool_snapshot,
                           trusted_tool_digests, verify_tool_bundle)


class ToolIdentityTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="mudra-tool-test-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.tool = self.root / "operator.py"
        self.data = b"print('synthetic fixture')\n"
        self.tool.write_bytes(self.data)
        self.expected = {self.tool.name: hashlib.sha256(self.data).hexdigest()}

    def test_matching_bundle_does_not_authorize_execution(self):
        result = verify_tool_bundle(self.root, self.expected)
        self.assertEqual(result["files"], self.expected)
        self.assertFalse(result["activationAllowed"])

    def test_modified_bytes_refused(self):
        self.tool.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "digest mismatch"):
            verify_tool_bundle(self.root, self.expected)

    def test_extra_and_missing_files_refused(self):
        extra = self.root / "extra.py"
        extra.touch()
        with self.assertRaises(ValueError):
            verify_tool_bundle(self.root, self.expected)
        extra.unlink()
        self.tool.unlink()
        with self.assertRaises(ValueError):
            verify_tool_bundle(self.root, self.expected)

    def test_symlink_refused(self):
        with tempfile.TemporaryDirectory() as outside:
            other = Path(outside) / "operator.py"
            other.write_bytes(self.data)
            self.tool.unlink()
            self.tool.symlink_to(other)
            with self.assertRaises((ValueError, OSError)):
                verify_tool_bundle(self.root, self.expected)

    def test_hardlink_refused(self):
        with tempfile.TemporaryDirectory(dir=self.root.parent) as outside:
            os.link(self.tool, Path(outside) / "alias")
            with self.assertRaises(ValueError):
                verify_tool_bundle(self.root, self.expected)

    def test_fifo_refused_without_blocking(self):
        self.tool.unlink()
        os.mkfifo(self.tool)
        with self.assertRaises(ValueError):
            verify_tool_bundle(self.root, self.expected)

    def test_oversized_file_refused(self):
        self.tool.write_bytes(b"x" * (MAX_TOOL_BYTES + 1))
        with self.assertRaises(ValueError):
            verify_tool_bundle(self.root, self.expected)

    def test_invalid_manifest_refused(self):
        for expected in ({}, {"../operator.py": "1" * 64},
                         {"operator.py": "invalid"}):
            with self.subTest(expected=expected), self.assertRaises(ValueError):
                verify_tool_bundle(self.root, expected)


    def test_snapshot_preserves_verified_bytes_after_source_changes(self):
        with tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-") as root:
            with isolated_tool_snapshot(Path(root).resolve(), self.root, self.expected) as snapshot:
                self.tool.write_bytes(b"modified after verification")
                self.assertEqual((snapshot / self.tool.name).read_bytes(), self.data)
                self.assertEqual(snapshot.stat().st_mode & 0o777, 0o500)
                self.assertEqual((snapshot / self.tool.name).stat().st_mode & 0o777, 0o400)
                self.assertFalse(verify_tool_bundle(snapshot, self.expected)["activationAllowed"])
            self.assertFalse(snapshot.exists())

    def test_snapshot_cleanup_after_exception(self):
        with tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-") as root:
            directory = Path(root).resolve()
            with self.assertRaisesRegex(RuntimeError, "simulated failure"):
                with isolated_tool_snapshot(directory, self.root, self.expected) as snapshot:
                    raise RuntimeError("simulated failure")
            self.assertFalse(snapshot.exists())
            with lock(directory):
                pass

    def test_snapshot_rejects_concurrent_lock_holder(self):
        with tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-") as root:
            directory = Path(root).resolve()
            with lock(directory), self.assertRaises(BlockingIOError):
                with isolated_tool_snapshot(directory, self.root, self.expected):
                    self.fail("unexpected snapshot")
            self.assertEqual(list(directory.glob("verified-tools-*")), [])

    def test_snapshot_rejects_tampered_source_and_nonfixture_root(self):
        with tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-") as root:
            directory = Path(root).resolve()
            self.tool.write_bytes(b"tampered")
            with self.assertRaisesRegex(ValueError, "digest mismatch"):
                with isolated_tool_snapshot(directory, self.root, self.expected):
                    self.fail("unexpected snapshot")
            self.assertEqual(list(directory.glob("verified-tools-*")), [])
        with self.assertRaises(ValueError):
            with isolated_tool_snapshot(self.root, self.root, self.expected):
                self.fail("unexpected nonfixture snapshot")


class TrustedDigestTests(unittest.TestCase):
    def setUp(self):
        self.revision = "1" * 40
        self.data = b"print('fixture')\n"
        self.head = {"sha": self.revision}
        self.blob = {"path": "scripts/deployment/operator.py", "type": "file",
                     "encoding": "base64", "content": base64.b64encode(self.data).decode(),
                     "size": len(self.data),
                     "sha": hashlib.sha1(f"blob {len(self.data)}\0".encode() + self.data).hexdigest()}

    def test_exact_revision_and_blob_digest(self):
        with patch("tool_identity.github_json", side_effect=[self.head, self.blob, self.head]) as api:
            result = trusted_tool_digests(self.revision, ["operator.py"])
        self.assertEqual(result["sourceCommit"], self.revision)
        self.assertEqual(result["files"], {"operator.py": hashlib.sha256(self.data).hexdigest()})
        self.assertFalse(result["activationAllowed"])
        self.assertTrue(api.call_args_list[1].args[0].endswith("?ref=" + self.revision))

    def test_stale_or_changed_main_refused(self):
        for responses in ([{"sha": "2" * 40}], [self.head, self.blob, {"sha": "2" * 40}]):
            with patch("tool_identity.github_json", side_effect=responses), self.assertRaises(ValueError):
                trusted_tool_digests(self.revision, ["operator.py"])

    def test_invalid_blob_responses_refused(self):
        for changes in ({"sha": "0" * 40}, {"path": "different.py"}, {"type": "symlink"},
                        {"encoding": "none"}, {"content": "!!!"}, {"size": 0}):
            with self.subTest(changes=changes):
                with patch("tool_identity.github_json", side_effect=[self.head, self.blob | changes]):
                    with self.assertRaises(ValueError):
                        trusted_tool_digests(self.revision, ["operator.py"])

    def test_invalid_revision_and_file_list_refused_before_network(self):
        with patch("tool_identity.github_json") as api:
            for revision, names in (("main", ["operator.py"]), (self.revision, []),
                                    (self.revision, ["../operator.py"]),
                                    (self.revision, ["operator.py", "operator.py"])):
                with self.assertRaises(ValueError):
                    trusted_tool_digests(revision, names)
            api.assert_not_called()


if __name__ == "__main__":
    unittest.main()
