"""Run the combined adapter on disposable systemd units and stopped Docker fixtures."""

import os
import re
import tempfile
import time
from pathlib import Path

from oracle_service import (API, CONTAINER, INTENT, PRIVATE, PUBLIC, CombinedSwitch, OracleService,
                            checked_command, container_name, require)
from rehearse_systemd import run, systemctl


class DisposableOracle(OracleService):
    def __init__(self, root):
        super().__init__(run=self.command, static_root=root)
        self.prefix = root.name
        self.units = {unit: f"{self.prefix}-{unit}" for unit in (API, PRIVATE, PUBLIC)}

    def fixture_container(self, name):
        return name.replace(CONTAINER, self.prefix)

    def command(self, *args):
        if args[0] == "systemctl":
            mapped = [self.units.get(arg, arg) for arg in args[1:]]
            return checked_command("sudo", "-n", "/usr/bin/systemctl", *mapped)
        require(args[0] == "docker", "fixture command outside service scope")
        mapped = [self.fixture_container(arg) for arg in args]
        output = checked_command(*mapped)
        return output.replace(self.prefix, CONTAINER) if args[1] == "ps" else output

    def host_preflight(self, _):
        require(not self.static_root.is_symlink() and self.static_root.name.startswith("mudra-oracle-fixture-"),
                "disposable host boundary")

    def ledger(self):
        # There is no database in the fixture and the service runs network-none.
        require((self.static_root / "no-migrations").is_file(), "fixture compatibility marker missing")

    def ready(self, expected):
        for _ in range(20):
            try:
                for unit in self.units:
                    self.run("systemctl", "is-active", "--quiet", unit)
                # Running can be true before the process exits. Require a fresh marker from this start.
                self.run("docker", "exec", CONTAINER, "test", "-f", "/tmp/mudra-fixture-ready")
                return (self.image("current") == expected["imageId"] and
                        self.frontend("current") == expected["frontendManifestSha256"])
            except ValueError:
                pass
            time.sleep(0.2)
        return False


def install_units(ops):
    root = ops.static_root
    running_name = ops.fixture_container(CONTAINER)
    for unit, name in ops.units.items():
        if unit == API:
            command = (f"ExecStart=/usr/bin/docker start -a {running_name}\n"
                       f"ExecStop=/usr/bin/docker stop -t 1 {running_name}\n")
        else:
            command = f"ExecStart=/usr/bin/sleep 300\n"
        dependency = "" if unit == API else f"BindsTo={ops.units[API]}\nAfter={ops.units[API]}\n"
        source = root / name
        source.write_text(f"[Unit]\n{dependency}StartLimitIntervalSec=0\n[Service]\nType=simple\n"
                          f"{command}TimeoutStopSec=10\nRestart=no\n")
        target = Path("/run/systemd/system") / name
        require(not os.path.lexists(target), "fixture unit already exists")
        run(["sudo", "-n", "/usr/bin/install", "-m", "0644", str(source), str(target)])
    systemctl("daemon-reload")


def fixture_image(ops, slot, label):
    name = f"{ops.prefix}-seed-{slot}"
    checked_command("docker", "create", "--name", name, "--network", "none", "mysql:8.4")
    try:
        return checked_command("docker", "commit", "--change", f"LABEL mudra.fixture={label}", name).strip()
    finally:
        checked_command("docker", "rm", "-v", name)


def make_container(ops, slot, image, succeeds):
    command = "touch /tmp/mudra-fixture-ready && exec sleep 300" if succeeds else "exit 42"
    checked_command("docker", "create", "--pull", "never", "--name", ops.fixture_container(container_name(slot)),
                    "--network", "none", "--read-only", "--tmpfs", "/tmp:rw,nosuid,nodev,noexec,size=1m",
                    "--entrypoint", "/bin/sh", image, "-c", command)


def exercise(ops, images):
    for slot in ("current", "candidate"):
        web = ops.web_path(slot)
        web.mkdir()
        (web / "index.html").write_text(slot)
        (web / "fixture.js").write_text("synthetic")
        make_container(ops, slot, images[slot], succeeds=slot == "current")
    (ops.static_root / "no-migrations").touch()
    previous, candidate = [dict(imageId=images[slot], frontendManifestSha256=ops.frontend(slot),
                                apiContractSha256="3" * 64, routeConfigSha256="4" * 64, migrationPlan="none")
                           for slot in ("current", "candidate")]
    adapter = CombinedSwitch(ops, ops.static_root)
    ops.start()
    require(ops.ready(previous), "fixture previous runtime did not start")
    try:
        adapter.activate(previous, candidate)
    except ValueError as exc:
        require(str(exc) in {"candidate readiness failed", "host command failed"},
                "unexpected systemd fixture failure")
    else:
        raise ValueError("failed candidate unexpectedly active")
    require(ops.ready(previous) and not (ops.static_root / INTENT).exists(), "real pair rollback failed")
    require(ops.run("docker", "inspect", "--format", "{{.State.ExitCode}}", container_name("candidate")).strip()
            == "42", "candidate startup failure was not injected")
    print("ORACLE_ADAPTER_CANDIDATE_FAILURE_ROLLBACK_PASS", flush=True)
    checked_command("docker", "rm", "-v", ops.fixture_container(container_name("candidate")))
    make_container(ops, "candidate", images["candidate"], succeeds=True)
    adapter.activate(previous, candidate)
    require(ops.ready(candidate) and ops.image("previous") == images["current"] and
            ops.frontend("previous") == previous["frontendManifestSha256"], "real pair forward switch failed")
    print("ORACLE_ADAPTER_REAL_SYSTEMD_DOCKER_RENAME_ROLLBACK_PASS activationAllowed=false", flush=True)


def main():
    require(os.environ.get("GITHUB_ACTIONS") == "true" and os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
            and os.environ.get("RUNNER_OS") == "Linux" and os.getuid() != 0
            and Path("/proc/1/comm").read_text().strip() == "systemd", "disposable GitHub-hosted VM required")
    with tempfile.TemporaryDirectory(prefix="mudra-oracle-fixture-", dir="/tmp") as temp:
        root = Path(temp).resolve()
        require(re.fullmatch(r"/tmp/mudra-oracle-fixture-[a-z0-9_]+", str(root)), "fixture path")
        ops = DisposableOracle(root)
        images = {}
        try:
            for slot in ("current", "candidate"):
                images[slot] = fixture_image(ops, slot, root.name + slot)
            install_units(ops)
            exercise(ops, images)
        finally:
            for unit in (PUBLIC, PRIVATE, API):
                name = ops.units[unit]
                destination = Path("/run/systemd/system") / name
                if destination.is_file():
                    systemctl("stop", name, required=False)
                    systemctl("reset-failed", name, required=False)
                    run(["sudo", "-n", "/usr/bin/rm", "--", str(destination)])
            systemctl("daemon-reload")
            for slot in ("current", "candidate", "previous"):
                run(["docker", "rm", "-f", "-v", ops.fixture_container(container_name(slot))], required=False)
            for image in images.values():
                run(["docker", "image", "rm", image], required=False)


if __name__ == "__main__":
    main()
