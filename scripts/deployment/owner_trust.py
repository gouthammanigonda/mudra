"""Validate an owner trust anchor and disposable enrollment proof; never enroll it."""

import base64
import binascii
import hashlib
import re
import struct
import subprocess
import tempfile
from datetime import timedelta
from pathlib import Path

from provenance import REPO, require

ENROLLMENT_NAMESPACE = "mudra-owner-enrollment-v1"
PRINCIPAL = "mudra-release-owner"


def fingerprint(public_key):
    """Accept only the canonical OpenSSH Ed25519 public-key wire format."""
    require(isinstance(public_key, str) and
            re.fullmatch(r"ssh-ed25519 [A-Za-z0-9+/]+={0,2}", public_key),
            "INVALID_OWNER_PUBLIC_KEY")
    encoded = public_key.split(" ")[1]
    try:
        blob = base64.b64decode(encoded, validate=True)
    except binascii.Error as error:
        raise ValueError("INVALID_OWNER_PUBLIC_KEY") from error
    prefix = struct.pack(">I", 11) + b"ssh-ed25519" + struct.pack(">I", 32)
    require(len(blob) == len(prefix) + 32 and blob.startswith(prefix)
            and base64.b64encode(blob).decode("ascii") == encoded,
            "INVALID_OWNER_PUBLIC_KEY")
    return "SHA256:" + base64.b64encode(hashlib.sha256(blob).digest()).decode("ascii").rstrip("=")


def validate_anchor(public_key, expected_fingerprint):
    require(public_key is not None and expected_fingerprint is not None,
            "OWNER_SIGNER_NOT_ENROLLED")
    require(fingerprint(public_key) == expected_fingerprint, "OWNER_FINGERPRINT_MISMATCH")
    return public_key


def enrollment_challenge(public_key, nonce, issued_at, expires_at):
    require(isinstance(nonce, str) and re.fullmatch(r"[a-f0-9]{64}", nonce),
            "INVALID_ENROLLMENT_NONCE")
    require(issued_at.utcoffset() == timedelta(0) and expires_at.utcoffset() == timedelta(0)
            and timedelta(0) < expires_at - issued_at <= timedelta(minutes=15),
            "INVALID_ENROLLMENT_WINDOW")
    return ("mudra-owner-enrollment-v1\n" + REPO + "\n" + fingerprint(public_key) + "\n"
            + nonce + "\n" + issued_at.isoformat() + "\n" + expires_at.isoformat()
            + "\n").encode("ascii")


def verify_enrollment(public_key, expected_fingerprint, nonce, issued_at, expires_at,
                      signature, now):
    """Proof of possession only; independent owner approval is still required."""
    validate_anchor(public_key, expected_fingerprint)
    raw = enrollment_challenge(public_key, nonce, issued_at, expires_at)
    require(now.utcoffset() == timedelta(0) and issued_at <= now < expires_at,
            "ENROLLMENT_EXPIRED_OR_FUTURE")
    require(isinstance(signature, bytes) and 0 < len(signature) <= 16384,
            "INVALID_ENROLLMENT_SIGNATURE")
    with tempfile.TemporaryDirectory(prefix="mudra-enrollment-") as temporary:
        root = Path(temporary)
        allowed = root / "allowed"
        signed = root / "challenge.sig"
        allowed.write_text(PRINCIPAL + " " + public_key + "\n", encoding="ascii")
        signed.write_bytes(signature)
        result = subprocess.run(
            ["ssh-keygen", "-Y", "verify", "-f", str(allowed), "-I", PRINCIPAL,
             "-n", ENROLLMENT_NAMESPACE, "-s", str(signed)],
            input=raw, capture_output=True, timeout=10, check=False,
        )
        require(result.returncode == 0, "INVALID_ENROLLMENT_SIGNATURE")
    return {"result": "ENROLLMENT_PROOF_VERIFIED", "fingerprint": expected_fingerprint,
            "activationAllowed": False, "enrollmentAllowed": False}
