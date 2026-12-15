import hashlib
import os
import tempfile
import unittest
from pathlib import Path

from tool_identity import MAX_TOOL_BYTES, verify_tool_bundle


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


if __name__ == "__main__":
    unittest.main()
