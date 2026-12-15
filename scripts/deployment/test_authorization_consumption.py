import multiprocessing
import os
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

from authorization_consumption import consume_fixture


def attempt(root, verified, now, queue):
    try:
        consume_fixture(root, verified, now)
        queue.put(True)
    except (OSError, ValueError):
        queue.put(False)


def consume_then_exit(root, verified, now):
    consume_fixture(root, verified, now)
    os._exit(23)


class AuthorizationConsumptionTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name).resolve()
        self.now = datetime(2026, 12, 16, 1, tzinfo=timezone.utc)
        self.verified = {
            "result": "OWNER_RELEASE_SIGNATURE_VERIFIED",
            "activationAllowed": False,
            "authorizationSha256": "1" * 64,
            "expiresAt": "2026-12-16T02:00:00.000Z",
        }
        self.receipt = self.root / ("consumed-" + "1" * 64 + ".json")

    def test_consume_once(self):
        result = consume_fixture(self.root, self.verified, self.now)
        self.assertFalse(result["activationAllowed"])
        self.assertTrue(self.receipt.is_file())
        self.assertEqual(self.receipt.stat().st_mode & 0o777, 0o600)
        with self.assertRaises(FileExistsError):
            consume_fixture(self.root, self.verified, self.now)

    def test_concurrent_processes(self):
        ctx = multiprocessing.get_context("spawn")
        queue = ctx.Queue()
        workers = [ctx.Process(target=attempt, args=(self.root, self.verified, self.now, queue))
                   for _ in range(2)]
        try:
            for worker in workers:
                worker.start()
            self.assertEqual(sorted(queue.get(timeout=10) for _ in workers), [False, True])
            for worker in workers:
                worker.join(10)
                self.assertEqual(worker.exitcode, 0)
        finally:
            for worker in workers:
                if worker.is_alive():
                    worker.terminate()
                    worker.join()
            queue.close()

    def test_process_exit_after_consumption_blocks_replay(self):
        ctx = multiprocessing.get_context("spawn")
        worker = ctx.Process(target=consume_then_exit,
                             args=(self.root, self.verified, self.now))
        worker.start()
        try:
            worker.join(10)
            self.assertEqual(worker.exitcode, 23)
            self.assertTrue(self.receipt.is_file())
            with self.assertRaises(FileExistsError):
                consume_fixture(self.root, self.verified, self.now)
        finally:
            if worker.is_alive():
                worker.terminate()
                worker.join()

    def test_partial_receipt_blocks_replay(self):
        self.receipt.write_bytes(b"partial")
        with self.assertRaises(FileExistsError):
            consume_fixture(self.root, self.verified, self.now)
        self.assertEqual(self.receipt.read_bytes(), b"partial")

    def test_symlink_receipt_refused(self):
        other = self.root / "other"
        other.write_bytes(b"untouched")
        self.receipt.symlink_to(other)
        with self.assertRaises(OSError):
            consume_fixture(self.root, self.verified, self.now)
        self.assertEqual(other.read_bytes(), b"untouched")

    def test_expired_or_unverified_refused(self):
        for changes in ({"expiresAt": "2026-12-16T01:00:00.000Z"},
                        {"result": "UNVERIFIED"}, {"activationAllowed": True},
                        {"authorizationSha256": "../escape"}):
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                consume_fixture(self.root, self.verified | changes, self.now)
        self.assertFalse(self.receipt.exists())

    def test_nonfixture_root_refused(self):
        with tempfile.TemporaryDirectory() as root:
            with self.assertRaises(ValueError):
                consume_fixture(Path(root).resolve(), self.verified, self.now)


if __name__ == "__main__":
    unittest.main()
