import json
import multiprocessing
import os
import tempfile
import unittest
from pathlib import Path

from durable_activation import ACTIVE, JOURNAL, activate_fixture, recover_fixture
from test_isolated_rehearsal import release


def crash_after_switch(root, previous, candidate):
    def readiness(current):
        if current == candidate:
            os._exit(91)
        return True
    activate_fixture(root, previous, candidate, readiness)


class DurableActivationTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-")
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name).resolve()
        self.previous = release("1", "2")
        self.candidate = release("5", "6")
        self.old = json.dumps(self.previous, indent=2).encode() + b"\n"
        self.active = self.root / ACTIVE
        self.intent = self.root / JOURNAL
        self.active.write_bytes(self.old)

    def activate(self, ready):
        return activate_fixture(self.root, self.previous, self.candidate, ready)

    def crash(self):
        ctx = multiprocessing.get_context("spawn")
        child = ctx.Process(target=crash_after_switch,
                            args=(self.root, self.previous, self.candidate))
        child.start()
        child.join(15)
        if child.is_alive():
            child.kill()
            child.join()
            self.fail("crash fixture timed out")
        self.assertEqual(child.exitcode, 91)
        self.assertTrue(self.intent.is_file())
        self.assertEqual(json.loads(self.active.read_bytes()), self.candidate)

    def test_success_clears_intent(self):
        self.assertFalse(self.activate(lambda _: True)["activationAllowed"])
        self.assertEqual(json.loads(self.active.read_bytes()), self.candidate)
        self.assertFalse(self.intent.exists())

    def test_failed_candidate_restores_exact_prior_bytes(self):
        with self.assertRaisesRegex(ValueError, "candidate readiness failed"):
            self.activate(lambda current: current == self.previous)
        self.assertEqual(self.active.read_bytes(), self.old)
        self.assertFalse(self.intent.exists())

    def test_abrupt_process_exit_recovered_by_new_process(self):
        self.crash()
        seen = []
        def ready(current):
            seen.append(current)
            self.assertEqual(self.active.read_bytes(), self.old)
            return True
        self.assertFalse(recover_fixture(self.root, ready)["activationAllowed"])
        self.assertEqual(seen, [self.previous])
        self.assertFalse(self.intent.exists())

    def test_failed_recovery_retains_intent_and_blocks_new_apply(self):
        self.crash()
        with self.assertRaisesRegex(ValueError, "intent retained"):
            recover_fixture(self.root, lambda _: False)
        self.assertTrue(self.intent.exists())
        self.assertEqual(self.active.read_bytes(), self.old)
        with self.assertRaisesRegex(ValueError, "pending recovery"):
            self.activate(lambda _: True)
        recover_fixture(self.root, lambda _: True)
        self.assertFalse(self.intent.exists())

    def test_refuses_unknown_active_identity(self):
        self.crash()
        other = release("7", "8")
        self.active.write_text(json.dumps(other))
        with self.assertRaisesRegex(ValueError, "active identity changed"):
            recover_fixture(self.root, lambda _: True)
        self.assertEqual(json.loads(self.active.read_bytes()), other)
        self.assertTrue(self.intent.exists())

    def test_incompatible_or_unready_prior_fails_before_mutation(self):
        changed = self.candidate | {"migrationPlan": "apply"}
        with self.assertRaises(ValueError):
            activate_fixture(self.root, self.previous, changed, lambda _: True)
        with self.assertRaisesRegex(ValueError, "prior readiness failed"):
            self.activate(lambda _: False)
        self.assertEqual(self.active.read_bytes(), self.old)
        self.assertFalse(self.intent.exists())

    def test_corrupt_journal_refuses_recovery(self):
        self.crash()
        record = json.loads(self.intent.read_text())
        record["previousBytes"] = "invalid!"
        self.intent.write_text(json.dumps(record))
        with self.assertRaisesRegex(ValueError, "invalid prior bytes"):
            recover_fixture(self.root, lambda _: True)
        self.assertEqual(json.loads(self.active.read_bytes()), self.candidate)
        self.assertTrue(self.intent.exists())


if __name__ == "__main__":
    unittest.main()
