import hashlib
import io
import json
import subprocess
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

from oracle_service import INTENT
from owner_trust import fingerprint
from protected_pipeline import rehearse_combined
from provenance import REPO
from release_authorization import NAMESPACE, TARGET
from test_oracle_service import Fixture, release
from tool_identity import rehearse_verified_execution, remote_readback_program, verify_remote_tools


class StagingFixture(Fixture):
    def __init__(self, previous, candidate):
        super().__init__(previous, candidate)
        self.images.pop("candidate")
        self.web.pop("candidate")

    def stage_verified_fixture(self, candidate, archive):
        if hashlib.sha256(archive.read_bytes()).hexdigest() != archive.stem:
            raise ValueError("fixture stage digest")
        self.event("stage")
        self.images["candidate"] = candidate["imageId"]
        self.web["candidate"] = candidate["frontendManifestSha256"]


class ProtectedPipelineTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        scratch = tempfile.TemporaryDirectory(prefix="mudra-test-signer-")
        cls.addClassCleanup(scratch.cleanup)
        cls.key = Path(scratch.name) / "fixture"
        subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(cls.key)],
                       check=True, capture_output=True, timeout=10)
        cls.public = " ".join(cls.key.with_suffix(".pub").read_text().split()[:2])

    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.now = datetime(2026, 12, 16, 1, 5, tzinfo=timezone.utc)
        self.payload = b"disposable artifact fixture"
        self.previous, self.candidate = release("1", "2"), release("5", "6")
        self.ops = StagingFixture(self.previous, self.candidate)
        self.manifest = json.dumps({**self.candidate, "rollback": self.previous,
                                    "archiveImageId": self.candidate["imageId"], "sourceCommit": "a" * 40,
                                    "archiveSha256": self.sha(self.payload), "ciRun": "123", "component": "all"}).encode()
        self.prep = {"result": "COMBINED_PREPARATION_VERIFIED", "activationAllowed": False,
                     "sourceCommit": "a" * 40, "archiveSha256": self.sha(self.payload),
                     "manifestSha256": self.sha(self.manifest), "ciRun": "123", "artifactId": "456"}
        at = {"observedAt": "2026-12-16T01:00:00.000Z"}
        self.host = json.dumps(at | {"result": "FIXTURE_HOST_COMPATIBLE"}).encode()
        self.cost = json.dumps(at | {"result": "FIXTURE_ZERO_COST"}).encode()
        self.raw = json.dumps({"version": 1, "scope": "public-combined", "repository": REPO,
                               "target": TARGET, "releaseId": "REL-DISPOSABLE-PIPELINE",
                               **{k: self.prep[k] for k in ("sourceCommit", "manifestSha256", "archiveSha256",
                                                            "ciRun", "artifactId")},
                               "hostEvidenceSha256": self.sha(self.host), "costEvidenceSha256": self.sha(self.cost),
                               "approvedAt": "2026-12-16T01:00:00.000Z",
                               "expiresAt": "2026-12-16T01:10:00.000Z"}).encode()
        record = self.root / "synthetic-authorization"
        record.write_bytes(self.raw)
        subprocess.run(["ssh-keygen", "-Y", "sign", "-f", str(self.key), "-n", NAMESPACE, str(record)],
                       check=True, capture_output=True, timeout=10)
        self.sig = (self.root / "synthetic-authorization.sig").read_bytes()

    @staticmethod
    def sha(raw):
        return hashlib.sha256(raw).hexdigest()

    def run_fixture(self, **changes):
        options = dict(host_bytes=self.host, cost_bytes=self.cost, trust=lambda: (self.public, fingerprint(self.public)),
                       stream=io.BytesIO(self.payload), size=len(self.payload), clock=lambda: self.now)
        return rehearse_combined(self.root, self.ops, self.manifest, self.prep, self.raw, self.sig,
                                 **(options | changes))

    def test_signed_switch_and_replay(self):
        self.assertFalse(self.run_fixture()["activationAllowed"])
        self.assertTrue(self.ops.ready(self.candidate))
        self.assertTrue((self.root / ("consumed-" + self.sha(self.raw) + ".json")).is_file())
        with self.assertRaisesRegex(ValueError, "already consumed"):
            self.run_fixture()

    def test_interrupted_transfer_can_retry_and_create_one_receipt(self):
        with self.assertRaisesRegex(ValueError, "transfer interrupted"):
            self.run_fixture(stream=io.BytesIO(self.payload[:-1]))
        self.assertEqual(list(self.root.glob("*.artifact")), [])
        self.assertEqual(list(self.root.glob("consumed-*")), [])
        self.assertFalse(self.run_fixture()["activationAllowed"])

    def test_revocation_between_transfer_and_stage_refuses(self):
        anchors = iter([(self.public, fingerprint(self.public)), (None, None)])
        with self.assertRaisesRegex(ValueError, "NOT_ENROLLED"):
            self.run_fixture(trust=lambda: next(anchors))
        self.assertNotIn("stage", self.ops.events)
        self.assertNotIn("stop", self.ops.events)

    def test_stale_evidence_and_expired_authorization_fail_without_mutation(self):
        for minute in (11, 25):
            with self.assertRaises(ValueError):
                self.run_fixture(clock=lambda: self.now.replace(minute=minute))
        self.assertEqual(self.ops.events, [])

    def test_candidate_failure_rolls_back_without_releasing_receipt(self):
        self.ops.fail_once = "candidate-ready"
        with self.assertRaises(OSError):
            self.run_fixture()
        self.assertTrue(self.ops.ready(self.previous))
        self.assertFalse((self.root / INTENT).exists())
        self.assertEqual(len(list(self.root.glob("consumed-*"))), 1)

    def test_expiration_during_final_verification_blocks_service_stop(self):
        ticks = iter([self.now] * 4 + [self.now.replace(minute=10)])
        with self.assertRaisesRegex(ValueError, "expired before switch"):
            self.run_fixture(clock=lambda: next(ticks))
        self.assertIn("stage", self.ops.events)
        self.assertNotIn("stop", self.ops.events)
        self.assertEqual(len(list(self.root.glob("consumed-*"))), 1)


class ProtectedToolTests(unittest.TestCase):
    def test_execute_verified_snapshot_with_isolated_imports(self):
        with tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-") as temp:
            root = Path(temp).resolve()
            input_dir = root / "upload"
            input_dir.mkdir()
            files = {"pipeline_probe.py": b"from helper import marker\nprint(marker)\n",
                     "helper.py": b"marker = 'MUDRA_VERIFIED_TOOL_FIXTURE'\n"}
            for name, data in files.items():
                (input_dir / name).write_bytes(data)
            expected = {name: hashlib.sha256(data).hexdigest() for name, data in files.items()}
            self.assertFalse(rehearse_verified_execution(root, input_dir, expected)["activationAllowed"])
            (input_dir / "helper.py").write_text("raise RuntimeError('changed')")
            with self.assertRaisesRegex(ValueError, "tool digest mismatch"):
                rehearse_verified_execution(root, input_dir, expected)

    def test_remote_probe_uses_fixed_root_and_independently_compares_returned_digests(self):
        revision = "a" * 40
        expected = {"example.py": "b" * 64}
        code = remote_readback_program(expected)
        compile(code, "protected-probe", "exec")
        self.assertIn(b"/opt/mudra/deployment/tools", code)
        self.assertNotIn(b"import tool_identity", code)
        with patch("tool_identity.trusted_tool_digests", return_value={"files": expected}), \
                patch("tool_identity.github_json", return_value={"sha": revision}):
            self.assertIn("VERIFIED", verify_remote_tools(revision, lambda _: json.dumps(expected))["result"])
            with self.assertRaisesRegex(ValueError, "remote readback mismatch"):
                verify_remote_tools(revision, lambda _: "{}")
