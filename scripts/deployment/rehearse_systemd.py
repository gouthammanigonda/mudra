"""Real systemd restart/recovery rehearsal on a disposable GitHub-hosted VM.

Only synthetic identities, a randomly named transient fixture unit and a private
temporary directory. Never run against Oracle, a self-hosted runner or real data.
"""
import json
import multiprocessing
import os
import re
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from durable_activation import ACTIVE, JOURNAL, activate_fixture, recover_fixture
from isolated_rehearsal import require

WORKER = """import json, os, signal, sys
from pathlib import Path
root = Path(sys.argv[1])
release = json.loads((root / 'active.json').read_bytes())
if (root / 'reject-image').exists() and (root / 'reject-image').read_text() == release['imageId']:
    sys.exit(42)
tmp = root / 'ready.tmp'
tmp.write_text(json.dumps({'pid': os.getpid(), 'release': release}))
os.replace(tmp, root / 'ready.json')
while True:
    signal.pause()
"""


def run(args, required=True):
    result = subprocess.run(args, capture_output=True, text=True, timeout=20)
    if required:
        require(result.returncode == 0, "fixture systemd command failed")
    return result


def systemctl(*args, required=True):
    return run(["sudo", "-n", "/usr/bin/systemctl", *args], required)


def release(image, web):
    return {"imageId": "sha256:" + image * 64, "frontendManifestSha256": web * 64,
            "apiContractSha256": "3" * 64, "routeConfigSha256": "4" * 64,
            "migrationPlan": "none"}


def ready(root, unit, expected):
    deadline = time.monotonic() + 8
    while time.monotonic() < deadline:
        try:
            marker = json.loads((root / "ready.json").read_text())
            pid = systemctl("show", "--property=MainPID", "--value", unit).stdout.strip()
            if (pid.isdigit() and int(pid) > 0 and marker ==
                    {"pid": int(pid), "release": expected} and
                    systemctl("is-active", "--quiet", unit, required=False).returncode == 0):
                return True
        except (FileNotFoundError, ValueError):
            pass
        if systemctl("is-failed", "--quiet", unit, required=False).returncode == 0:
            return False
        time.sleep(0.2)
    return False


def restart_and_check(root, unit, expected):
    # Clear stale readiness before requesting a real process restart.
    (root / "ready.json").unlink(missing_ok=True)
    (root / "ready.tmp").unlink(missing_ok=True)
    result = systemctl("restart", unit, required=False)
    return result.returncode == 0 and ready(root, unit, expected)


def crash(root, unit, previous, candidate):
    def check(expected):
        result = restart_and_check(root, unit, expected)
        if expected == candidate and result:
            # Leave the actual candidate service running and durable intent on disk.
            os._exit(91)
        return result
    activate_fixture(root, previous, candidate, check)


def exercise(root, unit):
    previous, candidate = release("1", "2"), release("5", "6")
    active = root / ACTIVE
    old = json.dumps(previous, indent=2).encode() + b"\n"
    active.write_bytes(old)
    check = lambda expected: restart_and_check(root, unit, expected)
    require(check(previous), "initial prior service readiness")
    (root / "reject-image").write_text(candidate["imageId"])
    try:
        activate_fixture(root, previous, candidate, check)
    except ValueError as exc:
        require(str(exc) == "candidate readiness failed", "unexpected activation failure")
    else:
        raise ValueError("candidate should have failed")
    require(active.read_bytes() == old and not (root / JOURNAL).exists() and
            ready(root, unit, previous), "normal failure recovery")
    print("SYSTEMD_STARTUP_FAILURE_ROLLBACK_PASS", flush=True)
    (root / "reject-image").unlink()

    ctx = multiprocessing.get_context("spawn")
    child = ctx.Process(target=crash, args=(root, unit, previous, candidate))
    child.start()
    child.join(60)
    if child.is_alive():
        child.kill()
        child.join()
        raise ValueError("fixture crash timeout")
    require(child.exitcode == 91 and (root / JOURNAL).is_file() and
            json.loads(active.read_bytes()) == candidate and ready(root, unit, candidate),
            "candidate service not active at injected exit")
    recover_fixture(root, check)
    require(active.read_bytes() == old and not (root / JOURNAL).exists() and
            ready(root, unit, previous), "interrupted activation recovery")
    print("SYSTEMD_INTERRUPTED_ACTIVATION_RECOVERY_PASS", flush=True)

    activate_fixture(root, previous, candidate, check)
    require(ready(root, unit, candidate), "forward switch")
    activate_fixture(root, candidate, previous, check)
    require(ready(root, unit, previous) and not (root / JOURNAL).exists(), "reverse switch")
    print("SYSTEMD_FORWARD_REVERSE_PASS activationAllowed=false", flush=True)


def main():
    require(os.environ.get("GITHUB_ACTIONS") == "true" and
            os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted" and
            os.environ.get("RUNNER_OS") == "Linux" and
            os.getuid() != 0 and Path("/proc/1/comm").read_text().strip() == "systemd",
            "disposable GitHub-hosted Linux VM required")
    with tempfile.TemporaryDirectory(prefix="mudra-deploy-rehearsal-", dir="/tmp") as temp:
        root = Path(temp).resolve()
        require(re.fullmatch(r"/tmp/mudra-deploy-rehearsal-[a-z0-9_]+", str(root)),
                "unexpected fixture path")
        unit = root.name + ".service"
        destination = Path("/run/systemd/system") / unit
        require(not os.path.lexists(destination), "fixture unit already exists")
        (root / "worker.py").write_text(WORKER)
        unit_file = root / unit
        unit_file.write_text(
            "[Unit]\nDescription=Mudra disposable CI rehearsal only\nStartLimitIntervalSec=0\n"
            "[Service]\nType=exec\nRestart=no\n"
            f"User={os.getuid()}\nGroup={os.getgid()}\n"
            f"ExecStart=/usr/bin/python3 -I {root}/worker.py {root}\n"
            "TimeoutStartSec=10s\nTimeoutStopSec=5s\nNoNewPrivileges=yes\n"
            "PrivateNetwork=yes\nProtectSystem=strict\n"
            f"ReadWritePaths={root}\n"
            "MemoryMax=64M\nTasksMax=16\n"
        )
        installed = False
        try:
            run(["sudo", "-n", "/usr/bin/install", "-m", "0644",
                 str(unit_file), str(destination)])
            installed = True
            systemctl("daemon-reload")
            exercise(root, unit)
        finally:
            if installed:
                systemctl("stop", unit, required=False)
                systemctl("reset-failed", unit, required=False)
                run(["sudo", "-n", "/usr/bin/rm", "--", str(destination)])
                systemctl("daemon-reload")
                require(not destination.exists(), "fixture cleanup failed")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        print("SYSTEMD_FIXTURE_REFUSED_OR_FAILED: no production activation.", file=sys.stderr)
        sys.exit(1)
