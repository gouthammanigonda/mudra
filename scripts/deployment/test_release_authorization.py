import hashlib
import json
import subprocess
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from types import SimpleNamespace

from authorization_consumption import verify_and_consume_fixture
from owner_trust import fingerprint, validate_anchor
from provenance import REPO
from release_authorization import NAMESPACE, TARGET, prepare_signing_request, verify_authorization, verify_record


class ReleaseAuthorizationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory(prefix="mudra-signer-test-")
        cls.addClassCleanup(cls.temp.cleanup)
        cls.root = Path(cls.temp.name)
        cls.key = cls.root / "fixture"
        cls.other = cls.root / "other"
        for key in (cls.key, cls.other):
            subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(key)],
                           check=True, capture_output=True, timeout=10)
        cls.public = " ".join(cls.key.with_suffix(".pub").read_text().split()[:2])

    def setUp(self):
        self.now = datetime(2026, 12, 16, 1, tzinfo=timezone.utc)
        self.manifest = {"sourceCommit": "1" * 40, "archiveSha256": "2" * 64,
                         "ciRun": "123", "component": "all", "migrationPlan": "none",
                         "rollback": {"imageId": "sha256:" + "4" * 64}}
        self.digest = hashlib.sha256(json.dumps(self.manifest).encode()).hexdigest()
        self.prep = {"result": "COMBINED_PREPARATION_VERIFIED", "activationAllowed": False,
                     "sourceCommit": self.manifest["sourceCommit"], "manifestSha256": self.digest,
                     "archiveSha256": self.manifest["archiveSha256"], "ciRun": "123", "artifactId": "456"}
        self.host = b"synthetic host evidence"
        self.cost = b"synthetic cost evidence"
        self.record = {"version": 1, "scope": "public-combined", "repository": REPO,
                       "target": TARGET, "releaseId": "REL-FIXTURE-01",
                       **{k: self.prep[k] for k in ("sourceCommit", "manifestSha256", "archiveSha256",
                                                    "ciRun", "artifactId")},
                       "hostEvidenceSha256": hashlib.sha256(self.host).hexdigest(),
                       "costEvidenceSha256": hashlib.sha256(self.cost).hexdigest(),
                       "approvedAt": "2026-12-16T00:30:00.000Z",
                       "expiresAt": "2026-12-16T02:00:00.000Z"}

    def sign(self, raw, key=None, namespace=NAMESPACE):
        path = self.root / "record"
        path.write_bytes(raw)
        sig = path.with_suffix(".sig")
        sig.unlink(missing_ok=True)
        subprocess.run(["ssh-keygen", "-Y", "sign", "-f", str(key or self.key),
                        "-n", namespace, str(path)], check=True, capture_output=True, timeout=10)
        return sig.read_bytes()

    def verify(self, record=None, raw=None, signature=None, **overrides):
        raw = raw if raw is not None else json.dumps(record or self.record).encode()
        if signature is None:
            signature = self.sign(raw)
        args = {"manifest": self.manifest, "manifest_hash": self.digest, "preparation": self.prep,
                "host_bytes": self.host, "cost_bytes": self.cost, "public_key": self.public,
                "now": self.now} | overrides
        return verify_record(raw, signature, **args)

    def test_real_signature_binds_exact_record_but_cannot_activate(self):
        result = self.verify()
        self.assertEqual(result["result"], "OWNER_RELEASE_SIGNATURE_VERIFIED")
        self.assertFalse(result["activationAllowed"])

    def test_unsigned_and_wrong_signer_refused(self):
        raw = json.dumps(self.record).encode()
        for signature in (b"not signed", self.sign(raw, self.other),
                          self.sign(raw, namespace="other-purpose")):
            with self.subTest(signature=signature[:12]), self.assertRaises(ValueError):
                self.verify(raw=raw, signature=signature)

    def test_rotated_anchor_rejects_old_release_signature(self):
        raw = json.dumps(self.record).encode()
        old_signature = self.sign(raw)
        replacement = " ".join(self.other.with_suffix(".pub").read_text().split()[:2])
        trusted = validate_anchor(replacement, fingerprint(replacement))
        with self.assertRaisesRegex(ValueError, "OWNER_SIGNATURE_INVALID"):
            self.verify(raw=raw, signature=old_signature, public_key=trusted)
        result = self.verify(raw=raw, signature=self.sign(raw, self.other),
                             public_key=trusted)
        self.assertFalse(result["activationAllowed"])

    def test_revoked_anchor_cannot_verify_release(self):
        with self.assertRaisesRegex(ValueError, "OWNER_SIGNER_NOT_ENROLLED"):
            validate_anchor(None, None)

    def test_unsigned_request_binds_actual_evidence_and_can_be_verified_after_fixture_signature(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            manifest = self.manifest | {"version": 1, "platform": "linux/arm64", "prHead": "1" * 40,
                                        "archiveImageId": "sha256:" + "3" * 64}
            encoded = json.dumps(manifest).encode()
            (root / "manifest").write_bytes(encoded)
            (root / "host").write_bytes(self.host)
            (root / "cost").write_bytes(self.cost)
            args = SimpleNamespace(manifest=str(root / "manifest"), host_evidence=str(root / "host"),
                                   cost_evidence=str(root / "cost"), artifact_id="456",
                                   release_id=self.record["releaseId"], approved_at=self.record["approvedAt"],
                                   expires_at=self.record["expiresAt"])
            digest = hashlib.sha256(encoded).hexdigest()
            prep = self.prep | {"manifestSha256": digest}
            request = prepare_signing_request(args, prep, self.now)
            self.assertEqual(request, self.record | {"manifestSha256": digest})
            raw = json.dumps(request, sort_keys=True, indent=2).encode() + b"\n"
            self.assertFalse(self.verify(raw=raw, manifest=manifest, manifest_hash=digest,
                                         preparation=prep)["activationAllowed"])
            with self.assertRaisesRegex(ValueError, "AUTHORIZATION_BINDING"):
                prepare_signing_request(args, self.prep, self.now)

    def test_tampered_bytes_refused_even_if_same_json(self):
        raw = json.dumps(self.record).encode()
        signature = self.sign(raw)
        with self.assertRaisesRegex(ValueError, "OWNER_SIGNATURE_INVALID"):
            self.verify(raw=raw + b"\n", signature=signature)

    def test_wrong_scope_repository_target_or_binding_refused(self):
        for key, value in (("scope", "maintenance"), ("repository", "other/repo"),
                           ("target", "other.example"), ("sourceCommit", "0" * 40),
                           ("manifestSha256", "0" * 64), ("archiveSha256", "0" * 64),
                           ("ciRun", "999"), ("artifactId", "789")):
            with self.subTest(key=key), self.assertRaises(ValueError):
                self.verify(self.record | {key: value})

    def test_evidence_tamper_and_rollback_manifest_change_refused(self):
        for changes in ({"host_bytes": b"changed"}, {"cost_bytes": b"changed"},
                        {"manifest_hash": "9" * 64}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.verify(**changes)

    def test_expired_future_or_long_lived_approval_refused(self):
        for changes in ({"expiresAt": "2026-12-16T01:00:00.000Z"},
                        {"approvedAt": "2026-12-16T01:01:00.000Z"},
                        {"expiresAt": "2026-12-18T00:30:00.000Z"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.verify(self.record | changes)

    def test_duplicate_extra_and_wrong_version_refused(self):
        raw = json.dumps(self.record).encode()
        with self.assertRaisesRegex(ValueError, "DUPLICATE"):
            self.verify(raw=raw[:-1] + b', "version": 1}')
        for record in (self.record | {"unexpected": True}, self.record | {"version": True}):
            with self.assertRaises(ValueError):
                self.verify(record)

    def test_unverified_preparation_or_migration_refused(self):
        with self.assertRaises(ValueError):
            self.verify(preparation=self.prep | {"result": "LOCAL_INPUTS_CONSISTENT"})
        with self.assertRaises(ValueError):
            self.verify(manifest=self.manifest | {"migrationPlan": "apply"})

    def test_no_enrollment_fails_closed_before_file_access(self):
        with self.assertRaisesRegex(ValueError, "OWNER_SIGNER_NOT_ENROLLED"):
            verify_authorization(SimpleNamespace(), self.prep)


    def consume_signed(self, root, raw, signature, clock):
        return verify_and_consume_fixture(
            root, raw, signature, self.manifest, self.digest, self.prep,
            self.host, self.cost, self.public, clock,
        )

    def test_signed_consumption_and_replay_under_one_lock(self):
        raw = json.dumps(self.record).encode()
        signature = self.sign(raw)
        with tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-") as root:
            result = self.consume_signed(Path(root).resolve(), raw, signature, lambda: self.now)
            self.assertFalse(result["activationAllowed"])
            with self.assertRaises(FileExistsError):
                self.consume_signed(Path(root).resolve(), raw, signature, lambda: self.now)

    def test_signature_failure_leaves_no_receipt(self):
        raw = json.dumps(self.record).encode()
        with tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-") as root:
            directory = Path(root).resolve()
            with self.assertRaisesRegex(ValueError, "OWNER_SIGNATURE_INVALID"):
                self.consume_signed(directory, raw, self.sign(raw, self.other), lambda: self.now)
            self.assertEqual(list(directory.glob("consumed-*")), [])

    def test_expiry_during_verification_leaves_no_receipt(self):
        raw = json.dumps(self.record).encode()
        times = iter([self.now, datetime(2026, 12, 16, 2, tzinfo=timezone.utc)])
        with tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-") as root:
            directory = Path(root).resolve()
            with self.assertRaisesRegex(ValueError, "authorization expired"):
                self.consume_signed(directory, raw, self.sign(raw), lambda: next(times))
            self.assertEqual(list(directory.glob("consumed-*")), [])


if __name__ == "__main__":
    unittest.main()
