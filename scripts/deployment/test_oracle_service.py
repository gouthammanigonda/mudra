import hashlib
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import deploy_all
from durable_activation import atomic_write
from oracle_service import API, INTENT, PRIVATE, PUBLIC, CombinedSwitch, OracleService, create_arguments


def release(image, web):
    return {"imageId": "sha256:" + image * 64, "frontendManifestSha256": web * 64,
            "apiContractSha256": "3" * 64, "routeConfigSha256": "4" * 64, "migrationPlan": "none"}


class Fixture:
    def __init__(self, previous, candidate):
        self.images = {"current": previous["imageId"], "candidate": candidate["imageId"]}
        self.web = {"current": previous["frontendManifestSha256"], "candidate": candidate["frontendManifestSha256"]}
        self.running = True
        self.events = []
        self.fail_once = None
        self.reject_rollback = False
        self.previous = previous

    def event(self, name):
        self.events.append(name)
        if self.fail_once == name:
            self.fail_once = None
            raise OSError("synthetic service interruption")

    def image(self, slot):
        return self.images.get(slot)

    def frontend(self, slot):
        return self.web.get(slot)

    def stop(self):
        self.running = False
        self.event("stop")

    def start(self):
        self.running = True
        self.event("start")

    def move_container(self, old, new):
        self.images[new] = self.images.pop(old)
        self.event(f"container:{old}:{new}")

    def move_frontend(self, old, new):
        self.web[new] = self.web.pop(old)
        self.event(f"web:{old}:{new}")

    def ready(self, expected):
        self.event("prior-ready" if expected == self.previous else "candidate-ready")
        return (self.running and self.image("current") == expected["imageId"] and
                self.frontend("current") == expected["frontendManifestSha256"] and
                not (self.reject_rollback and expected == self.previous))

    def host_preflight(self, _):
        self.event("host-preflight")

    def ledger(self):
        self.event("ledger")


class OracleSwitchTests(unittest.TestCase):
    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.root = Path(scratch.name).resolve()
        self.previous, self.candidate = release("1", "2"), release("5", "6")

    def fixture(self):
        ops = Fixture(self.previous, self.candidate)
        return ops, CombinedSwitch(ops, self.root)

    def assert_prior(self, ops):
        self.assertTrue(ops.running)
        self.assertEqual(ops.image("current"), self.previous["imageId"])
        self.assertEqual(ops.frontend("current"), self.previous["frontendManifestSha256"])
        self.assertFalse((self.root / INTENT).exists())

    def test_forward_retains_previous_container_and_web(self):
        ops, adapter = self.fixture()
        adapter.activate(self.previous, self.candidate)
        self.assertEqual(ops.image("previous"), self.previous["imageId"])
        self.assertEqual(ops.frontend("previous"), self.previous["frontendManifestSha256"])
        self.assertTrue(ops.ready(self.candidate))
        self.assertFalse((self.root / INTENT).exists())

    def test_failure_at_each_mutating_boundary_restores_prior(self):
        boundaries = ["stop", "container:current:previous", "container:candidate:current",
                      "web:current:previous", "web:candidate:current", "start", "candidate-ready"]
        for boundary in boundaries:
            with self.subTest(boundary=boundary):
                ops, adapter = self.fixture()
                ops.fail_once = boundary
                with self.assertRaisesRegex(OSError, "interruption"):
                    adapter.activate(self.previous, self.candidate)
                self.assert_prior(ops)

    def test_recovery_retries_after_failed_readiness(self):
        ops, adapter = self.fixture()
        atomic_write(self.root, INTENT, json.dumps({"previous": self.previous, "candidate": self.candidate}).encode())
        ops.move_container("current", "previous")
        ops.move_container("candidate", "current")
        ops.move_frontend("current", "previous")
        ops.reject_rollback = True
        with self.assertRaisesRegex(ValueError, "intent retained"):
            adapter.recover()
        self.assertTrue((self.root / INTENT).exists())
        with self.assertRaisesRegex(ValueError, "pending recovery"):
            adapter.activate(self.previous, self.candidate)
        ops.reject_rollback = False
        adapter.recover()
        self.assert_prior(ops)

    def test_unknown_state_and_ledger_failure_refuse_stop(self):
        ops, adapter = self.fixture()
        ops.fail_once = "ledger"
        with self.assertRaises(OSError):
            adapter.activate(self.previous, self.candidate)
        self.assertNotIn("stop", ops.events)
        atomic_write(self.root, INTENT, json.dumps({"previous": self.previous, "candidate": self.candidate}).encode())
        ops.web["current"] = "f" * 64
        with self.assertRaisesRegex(ValueError, "unknown rollback slot"):
            adapter.recover()
        self.assertNotIn("stop", ops.events)

    def test_migrations_incompatible_api_and_identical_images_refused(self):
        for override in ({"migrationPlan": "apply"}, {"apiContractSha256": "f" * 64},
                         {"imageId": self.previous["imageId"]}):
            ops, adapter = self.fixture()
            with self.assertRaises(ValueError):
                adapter.activate(self.previous, self.candidate | override)
            self.assertEqual(ops.events, [])

    def test_service_command_order_and_staged_recipe(self):
        calls = []

        def run(*args):
            calls.append(args)
            return ""

        ops = OracleService(run=run)
        ops.stop()
        ops.start()
        self.assertEqual([call for call in calls if call[0] == "systemctl"], [
            ("systemctl", "stop", PUBLIC, PRIVATE), ("systemctl", "stop", API),
            ("systemctl", "start", API), ("systemctl", "start", PRIVATE, PUBLIC),
        ])
        argv = create_arguments(self.candidate["imageId"])
        self.assertEqual(argv[-1], self.candidate["imageId"])
        self.assertIn("/etc/mudra-preview/runtime.env", argv)
        self.assertNotIn("--privileged", argv)
        self.assertNotIn("--publish", argv)
        with self.assertRaises(ValueError):
            create_arguments("mudra-preview:latest")

    def test_real_frontend_slot_rename_preserves_digest_and_refuses_overwrite(self):
        web = self.root / "web"
        web.mkdir()
        (web / "index.html").write_text("fixture index")
        (web / "app.js").write_text("fixture script")
        ops = OracleService(static_root=self.root)
        old = ops.frontend("current")
        self.assertRegex(old, r"^[a-f0-9]{64}$")
        ops.move_frontend("current", "previous")
        self.assertIsNone(ops.frontend("current"))
        self.assertEqual(ops.frontend("previous"), old)
        web.mkdir()
        with self.assertRaisesRegex(ValueError, "destination occupied"):
            ops.move_frontend("previous", "current")

    def test_inventory_is_pinned_to_existing_host_and_public_mutation_has_no_mode(self):
        key = self.root / "fixture-key"
        key.write_bytes(hashlib.sha256(b"fixture only").digest())
        key.chmod(0o600)
        with patch.object(deploy_all, "checked_command", return_value="inventory") as run:
            self.assertEqual(deploy_all.inventory(str(key)), "inventory")
        self.assertIn("StrictHostKeyChecking=yes", run.call_args.args)
        self.assertIn(deploy_all.ORACLE, run.call_args.args)
        self.assertNotIn(b"systemctl stop", run.call_args.kwargs["stdin"])
        with patch("sys.stderr"), self.assertRaises(SystemExit):
            deploy_all.main(["apply"])

    def test_stale_loaded_unit_blocks_preflight_before_any_service_action(self):
        commands = []

        def run(*argv):
            commands.append(argv)
            if argv == ("uname", "-m"):
                return "aarch64\n"
            return (f"FragmentPath=/etc/systemd/system/{API}\nDropInPaths=\nNeedDaemonReload=yes\n")

        with patch("oracle_service.os.geteuid", return_value=0), patch("oracle_service.file_digest") as digest:
            from oracle_service import UNIT_DIGESTS

            digest.return_value = UNIT_DIGESTS[API]
            with self.assertRaisesRegex(ValueError, "loaded systemd definition"):
                OracleService(run=run).host_preflight(self.previous)
        self.assertEqual([command[:2] for command in commands], [("uname", "-m"), ("systemctl", "show")])

    def test_frontend_readiness_uses_served_asset_bytes(self):
        web = self.root / "web"
        (web / "assets").mkdir(parents=True)
        (web / "index.html").write_text("fixture index")
        (web / "assets" / "fixture.js").write_text("fixture script")
        ops = OracleService(static_root=self.root)

        def fetch(route, *options):
            if route == "/sign-in":
                return "fixture index"
            self.assertEqual(route, "/assets/fixture.js")
            Path(options[-1]).write_text("fixture script")

        with patch.object(ops, "public_get", side_effect=fetch):
            ops.check_public_frontend()
        (web / "assets" / "fixture.js").write_text("unexpected script")
        with patch.object(ops, "public_get", side_effect=fetch), self.assertRaisesRegex(ValueError, "JavaScript mismatch"):
            ops.check_public_frontend()
