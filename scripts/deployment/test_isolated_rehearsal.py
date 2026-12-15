import hashlib
import io
import json
import os
import tempfile
import unittest
from pathlib import Path

from isolated_rehearsal import fixture_root, lock, receive, switch_fixture


def release(image, web):
    return {
        "imageId": "sha256:" + image * 64,
        "frontendManifestSha256": web * 64,
        "apiContractSha256": "3" * 64,
        "routeConfigSha256": "4" * 64,
        "migrationPlan": "none",
    }


class IsolatedRehearsalTests(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-")
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name).resolve()
        self.payload = b"isolated transfer fixture"
        self.digest = hashlib.sha256(self.payload).hexdigest()
        self.target = self.root / (self.digest + ".artifact")
        self.previous = release("1", "2")
        self.candidate = release("5", "6")
        self.active = self.root / "active.json"
        self.original = json.dumps(self.previous, indent=2).encode() + b"\n"
        self.active.write_bytes(self.original)

    def transfer(self, content):
        receive(self.root, io.BytesIO(content), len(self.payload), self.digest)

    def test_full_transfer_and_no_overwrite(self):
        self.transfer(self.payload)
        self.assertEqual(self.target.read_bytes(), self.payload)
        with self.assertRaisesRegex(ValueError, "already present"):
            self.transfer(self.payload)

    def test_interruption_extra_bytes_and_tampering_publish_nothing(self):
        for content in [self.payload[:-1], self.payload + b"!", b"x" * len(self.payload)]:
            with self.subTest(content=content), self.assertRaises(ValueError):
                self.transfer(content)
            self.assertFalse(self.target.exists())
            self.assertEqual(list(self.root.glob("partial-*")), [])

    def test_held_lock_blocks_and_stale_file_is_reusable(self):
        with lock(self.root), self.assertRaises(BlockingIOError):
            self.transfer(self.payload)
        self.assertTrue((self.root / "rehearsal.lock").exists())
        self.transfer(self.payload)

    def test_rejects_symlink_and_nonprivate_fixture(self):
        alias = self.root / "mudra-deploy-rehearsal-alias"
        alias.symlink_to(self.root, target_is_directory=True)
        with self.assertRaises(ValueError):
            fixture_root(alias)
        os.chmod(self.root, 0o755)
        with self.assertRaises(ValueError):
            self.transfer(self.payload)

    def test_successful_switch_updates_both_component_identities(self):
        switch_fixture(self.root, self.previous, self.candidate, lambda _: True)
        self.assertEqual(json.loads(self.active.read_text()), self.candidate)

    def test_startup_failure_restores_prior_bytes_and_checks_readiness(self):
        seen = []

        def check_ready(release_state):
            self.assertEqual(json.loads(self.active.read_text()), release_state)
            seen.append(release_state)
            return release_state == self.previous

        with self.assertRaisesRegex(ValueError, "candidate readiness failed"):
            switch_fixture(self.root, self.previous, self.candidate, check_ready)
        self.assertEqual(seen, [self.candidate, self.previous])
        self.assertEqual(self.active.read_bytes(), self.original)

    def test_rejects_api_route_and_migration_mismatch_before_switch(self):
        for key, value in [("apiContractSha256", "7" * 64),
                           ("routeConfigSha256", "8" * 64), ("migrationPlan", "apply")]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                switch_fixture(self.root, self.previous, self.candidate | {key: value}, lambda _: True)
            self.assertEqual(self.active.read_bytes(), self.original)

    def test_refuses_stale_active_identity_and_reports_failed_rollback_check(self):
        with self.assertRaisesRegex(ValueError, "active identity changed"):
            switch_fixture(self.root, self.candidate, self.previous, lambda _: True)
        with self.assertRaisesRegex(RuntimeError, "rollback readiness failed"):
            switch_fixture(self.root, self.previous, self.candidate, lambda _: False)
        self.assertEqual(self.active.read_bytes(), self.original)
