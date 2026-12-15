import subprocess
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

from owner_trust import (ENROLLMENT_NAMESPACE, enrollment_challenge, fingerprint,
                         validate_anchor, verify_enrollment)


class OwnerTrustTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        temp = tempfile.TemporaryDirectory(prefix="mudra-trust-test-")
        cls.addClassCleanup(temp.cleanup)
        cls.root = Path(temp.name)
        cls.key = cls.root / "owner"
        cls.other = cls.root / "other"
        for key in (cls.key, cls.other):
            subprocess.run(["ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", str(key)],
                           check=True, capture_output=True, timeout=10)
        cls.public = " ".join(cls.key.with_suffix(".pub").read_text().split()[:2])

    def setUp(self):
        self.issued = datetime(2026, 12, 16, 1, tzinfo=timezone.utc)
        self.expires = self.issued + timedelta(minutes=10)
        self.nonce = "1" * 64
        self.fp = fingerprint(self.public)

    def sign(self, key=None, namespace=ENROLLMENT_NAMESPACE):
        path = self.root / "challenge"
        path.write_bytes(enrollment_challenge(self.public, self.nonce, self.issued, self.expires))
        sig = path.with_suffix(".sig")
        sig.unlink(missing_ok=True)
        subprocess.run(["ssh-keygen", "-Y", "sign", "-f", str(key or self.key),
                        "-n", namespace, str(path)], check=True, capture_output=True, timeout=10)
        return sig.read_bytes()

    def verify(self, signature, **changes):
        args = dict(public_key=self.public, expected_fingerprint=self.fp, nonce=self.nonce,
                    issued_at=self.issued, expires_at=self.expires, signature=signature,
                    now=self.issued)
        return verify_enrollment(**(args | changes))

    def test_fingerprint_matches_openssh(self):
        result = subprocess.run(["ssh-keygen", "-lf", str(self.key.with_suffix(".pub"))],
                                check=True, capture_output=True, text=True, timeout=10)
        self.assertEqual(self.fp, result.stdout.split()[1])

    def test_disabled_mismatched_and_malformed_anchor(self):
        for key, fp in ((None, self.fp), (self.public, None), (self.public, "wrong"),
                        ("ssh-ed25519 AAAA", self.fp), (self.public + " comment", self.fp)):
            with self.subTest(key=key), self.assertRaises(ValueError):
                validate_anchor(key, fp)

    def test_proof_is_not_enrollment_or_activation(self):
        result = self.verify(self.sign())
        self.assertFalse(result["activationAllowed"])
        self.assertFalse(result["enrollmentAllowed"])

    def test_wrong_key_namespace_and_nonce_refused(self):
        for signature, changes in ((self.sign(self.other), {}),
                                   (self.sign(namespace="mudra-public-release-v1"), {}),
                                   (self.sign(), {"nonce": "2" * 64})):
            with self.assertRaises(ValueError):
                self.verify(signature, **changes)

    def test_expired_future_and_long_challenge_refused(self):
        signature = self.sign()
        for changes in ({"now": self.expires}, {"now": self.issued - timedelta(seconds=1)},
                        {"expires_at": self.issued + timedelta(minutes=16)}):
            with self.assertRaises(ValueError):
                self.verify(signature, **changes)


if __name__ == "__main__":
    unittest.main()
