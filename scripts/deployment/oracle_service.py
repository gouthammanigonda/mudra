"""Concrete combined-service operations for the existing Oracle auth host.

This module has no public CLI. A separate reviewed authorization boundary must
admit a provenance-verified candidate before staging or invoking these operations.
"""

import hashlib
import json
import os
import shutil
import stat
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.parse import quote

from component_readback import DIGEST, MAX_FRONTEND, frontend_digest
from durable_activation import atomic_write, compatible, read_record, sync_dir
from provenance import matches, regular_file, require, stream_hash
from isolated_rehearsal import lock

API = "mudra-preview-api.service"
PUBLIC = "mudra-auth-release.service"
PRIVATE = "mudra-preview-nginx.service"
GUARD = "mudra-preview-ingress.service"
SERVICES = (API, PUBLIC, PRIVATE, GUARD)
CONTAINER = "mudra-preview-api"
ORIGIN = "mudra-goutham.duckdns.org"
STATIC = Path("/srv/mudra-auth-release")
ENV_FILE = Path("/etc/mudra-preview/runtime.env")
CA_FILE = Path("/etc/mudra-preview-db/db-ca.pem")
ROUTE_FILE = Path("/etc/mudra-auth-release/nginx.conf")
INTENT = "oracle-combined-intent.json"
SLOTS = ("current", "previous", "candidate")
UNIT_DIGESTS = {
    API: "7f8271baa28a9be7fb160084199c36738a89e1286400d6fa3d78dadb70bb3abc",
    PUBLIC: "115664d6992ab1fc0ac5cf592652eafc883d42f2e9e6f6033501780489dce733",
    PRIVATE: "8d2a04e1ada3efa37d3917f4f830944bd5d6b6f3c2202643746acb92bdf591de",
    GUARD: "16f6c0a219f63aa6b12920c3520911f31a223d6f78e42848f5a07ca05d461cc2",
}
HOST_DIGESTS = {
    CA_FILE: "b5acadab54fe20ffbbead72d80d302e3381dba25f291d42a043d0fb836a9df3d",
    Path("/usr/local/sbin/mudra-preview-guard-check"):
        "08503f1a09e1b3cca0cd787fad1117c8718c8682281ce0d3fd1ff9dffd8197b0",
    Path("/etc/mudra-preview-ingress/guard.nft"):
        "80108332f1c23c2e69d2059a81017614a4caeb28cb195880ae4123d093b5cc08",
    Path("/etc/mudra-preview/nginx.conf"):
        "6505b8e52743057ec4f06af47a52cd2634f76c036271d5d179a7dcdeb1034114",
}
EFFECTIVE_GUARD = "eea8f1f52866f679435448af903d7e8d5021b59367eda6c70ba9afe934a8eb79"
MIGRATIONS = ["0001_identity_user", "0002_identity_account", "0003_identity_session",
              "0004_identity_verification", "0005_rate_limit_counter", "0006_identity_token_gate"]
LEDGER_QUERY = """import {createPool} from 'mysql2/promise';
import {loadConfig} from './dist/app/config.js';
import {databasePoolOptions} from './dist/infrastructure/database/database.js';
const pool=createPool(databasePoolOptions(loadConfig()));
try {const [rows]=await pool.query('SELECT name FROM kysely_migration ORDER BY name');
console.log(JSON.stringify(rows.map(row=>row.name)));} finally {await pool.end();}
"""


def checked_command(*argv, timeout=60, stdin=None):
    result = subprocess.run(argv, input=stdin, capture_output=True, timeout=timeout, check=False)
    require(result.returncode == 0 and len(result.stdout) <= 1024**2, "host command failed")
    return result.stdout.decode()


def file_digest(path):
    with regular_file(path, 1024**2) as handle:
        return stream_hash(handle, 1024**2)[0]


def sha256_digest(path):
    with regular_file(path, MAX_FRONTEND) as handle:
        return stream_hash(handle, MAX_FRONTEND)[0]


def container_name(slot):
    require(slot in SLOTS, "unknown container slot")
    return CONTAINER if slot == "current" else CONTAINER + ".dep-auto-" + slot


def create_arguments(image_id):
    require(matches(image_id, DIGEST), "immutable image required")
    return ("docker", "create", "--name", container_name("candidate"), "--network", "host",
            "--user", "1000:1000", "--read-only", "--security-opt", "no-new-privileges:true",
            "--cap-drop", "ALL", "--memory", "192m", "--memory-swap", "192m", "--cpus", "0.5",
            "--pids-limit", "64", "--init", "--restart", "no", "--log-driver", "json-file",
            "--log-opt", "max-size=5m", "--log-opt", "max-file=2", "--env-file", str(ENV_FILE),
            "--volume", f"{CA_FILE}:/run/mudra/db-ca.pem:ro", image_id)


class OracleService:
    def __init__(self, run=checked_command, static_root=STATIC):
        self.run = run
        self.static_root = static_root

    def web_path(self, slot):
        require(slot in SLOTS, "unknown frontend slot")
        return self.static_root / ("web" if slot == "current" else "web.dep-auto-" + slot)

    def image(self, slot):
        name = container_name(slot)
        found = self.run("docker", "ps", "-a", "--filter", f"name=^/{name.replace('.', '[.]')}$",
                         "--format", "{{.Names}}")
        if not found.strip():
            return None
        require(found.strip() == name, "unexpected container identity")
        image = self.run("docker", "inspect", "--type", "container", "--format", "{{.Image}}", name).strip()
        require(matches(image, DIGEST), "invalid loaded image identity")
        return image

    def frontend(self, slot):
        path = self.web_path(slot)
        return frontend_digest(path)[0] if os.path.lexists(path) else None

    def move_container(self, old, new):
        require(self.image(new) is None, "container destination occupied")
        self.run("docker", "rename", container_name(old), container_name(new))

    def move_frontend(self, old, new):
        require(not os.path.lexists(self.web_path(new)), "frontend destination occupied")
        os.rename(self.web_path(old), self.web_path(new))
        sync_dir(self.static_root)

    def stop(self):
        self.run("systemctl", "stop", PUBLIC, PRIVATE)
        self.run("systemctl", "stop", API)
        if self.image("current"):
            require(self.run("docker", "inspect", "--format", "{{.State.Running}}", CONTAINER).strip()
                    == "false", "API container still running")

    def start(self):
        self.run("systemctl", "start", API)
        self.run("systemctl", "start", PRIVATE, PUBLIC)

    def ready(self, release):
        for _ in range(8):
            try:
                for service in SERVICES:
                    self.run("systemctl", "is-active", "--quiet", service)
                require(self.image("current") == release["imageId"] and
                        self.frontend("current") == release["frontendManifestSha256"], "component drift")
                health = self.run("runuser", "-u", "mudra-nginx", "--", "curl", "-fsS", "--noproxy", "*",
                                  "--max-time", "3", "http://127.0.0.1:13001/api/v1/health/ready")
                require(json.loads(health).get("status") == "OK", "private readiness failed")
                session = self.public_get("/api/auth/get-session", "-H", "X-Mudra-CSRF: bootstrap")
                body = json.loads(session)
                require(isinstance(body, dict) and "data" in body and body["data"] is None,
                        "public session bootstrap failed")
                self.check_public_frontend()
                return True
            except (ValueError, OSError, subprocess.TimeoutExpired):
                time.sleep(0.5)
        return False

    def public_get(self, route, *options):
        return self.run("curl", "-fsS", "--noproxy", "*", "--max-time", "3", "--resolve",
                        f"{ORIGIN}:443:127.0.0.1", *options, f"https://{ORIGIN}{route}")

    def check_public_frontend(self):
        root = self.web_path("current")
        with regular_file(root / "index.html", 1024**2) as page:
            require(self.public_get("/sign-in").encode() == page.read(), "served index mismatch")
        assets = sorted((root / "assets").glob("*.js"))
        require(bool(assets), "missing public JavaScript")
        asset = assets[0]
        with tempfile.TemporaryDirectory(prefix="mudra-asset-probe-") as directory:
            fetched = Path(directory).resolve() / "asset"
            self.public_get("/assets/" + quote(asset.name, safe=""), "--max-filesize", str(MAX_FRONTEND),
                            "--output", str(fetched))
            require(sha256_digest(fetched) == sha256_digest(asset), "served JavaScript mismatch")

    def host_preflight(self, release):
        require(os.geteuid() == 0 and self.run("uname", "-m").strip() == "aarch64", "Oracle ARM64 root required")
        for unit, expected in UNIT_DIGESTS.items():
            path = Path("/etc/systemd/system") / unit
            require(file_digest(path) == expected, "unit digest drift")
            props = self.run("systemctl", "show", unit, "-p", "FragmentPath", "-p", "DropInPaths",
                             "-p", "NeedDaemonReload")
            require(set(props.splitlines()) == {f"FragmentPath={path}", "DropInPaths=", "NeedDaemonReload=no"},
                    "loaded systemd definition needs review")
        for path, expected in HOST_DIGESTS.items():
            require(file_digest(path) == expected, "guard or private proxy file drift")
        guard = self.run("nft", "-s", "list", "table", "inet", "mudra_preview_guard")
        require(hashlib.sha256(guard.encode()).hexdigest() == EFFECTIVE_GUARD, "effective guard drift")
        require(file_digest(ROUTE_FILE) == release["routeConfigSha256"], "public route drift")
        for path, mode in ((ENV_FILE, 0o600), (CA_FILE, 0o644)):
            info = path.lstat()
            require(path.resolve() == path and stat.S_ISREG(info.st_mode) and info.st_uid == 0
                    and info.st_gid == 0 and stat.S_IMODE(info.st_mode) == mode, "private input metadata drift")
        require(self.run("systemctl", "show", "mudra-information.service", "-p", "ActiveState", "--value")
                .strip() == "inactive", "information listener already active")
        for slot in SLOTS:
            if self.image(slot):
                self.check_container_launch(slot)

    def check_container_launch(self, slot):
        name = container_name(slot)
        config = json.loads(self.run("docker", "inspect", "--format", "{{json .HostConfig}}", name))
        expected = {"NetworkMode": "host", "PortBindings": {}, "ReadonlyRootfs": True,
                    "Privileged": False, "AutoRemove": False, "Init": True,
                    "SecurityOpt": ["no-new-privileges:true"], "CapDrop": ["ALL"],
                    "Memory": 201326592, "MemorySwap": 201326592, "NanoCpus": 500000000,
                    "PidsLimit": 64, "RestartPolicy": {"Name": "no", "MaximumRetryCount": 0},
                    "Binds": [f"{CA_FILE}:/run/mudra/db-ca.pem:ro"],
                    "LogConfig": {"Type": "json-file", "Config": {"max-file": "2", "max-size": "5m"}}}
        require(all(config.get(k) == v for k, v in expected.items()) and
                not any(config.get(k) for k in ("CapAdd", "Devices", "DeviceRequests", "Mounts", "Tmpfs",
                                                "GroupAdd", "Sysctls", "Ulimits", "Links", "VolumesFrom")),
                "container launch sandbox drift")
        launch = self.run("docker", "inspect", "--format",
                          "{{.Config.User}} {{.Config.WorkingDir}} {{json .Config.Cmd}} {{json .Config.Entrypoint}}", name)
        require(launch.strip() == '1000:1000 /app ["node","dist/entrypoints/identity-preview.js"] ["docker-entrypoint.sh"]',
                "container entrypoint drift")
        # Compare the private env file to runtime without returning values or key names.
        with regular_file(ENV_FILE, 64 * 1024) as stream:
            lines = [line.lstrip() for line in stream.read().decode().splitlines()
                     if line.strip() and not line.lstrip().startswith("#")]
        env = json.loads(self.run("docker", "inspect", "--format", "{{json .Config.Env}}", name))
        require(bool(lines) and all("=" in line and line in env for line in lines), "runtime environment drift")
        if slot != "current":
            require(self.run("docker", "inspect", "--format", "{{.State.Running}}", name).strip() == "false",
                    "staged or retained container running")

    def ledger(self):
        output = self.run("docker", "exec", "-i", CONTAINER, "node", "--input-type=module", stdin=LEDGER_QUERY.encode())
        require(json.loads(output) == MIGRATIONS, "identity migration ledger drift")

    def stage(self, release):
        """Use only an already loaded, independently verified immutable image."""
        require(self.image("candidate") is None and self.frontend("candidate") is None, "candidate slot occupied")
        require(shutil.disk_usage(self.static_root).free >= 512 * 1024**2, "insufficient staging space")
        self.run(*create_arguments(release["imageId"]))
        # Preparation never starts the container or touches the served frontend.
        with tempfile.TemporaryDirectory(dir=self.static_root, prefix=".dep-auto-") as temp:
            web = Path(temp) / "web"
            web.mkdir(mode=0o755)
            self.run("docker", "cp", f"{container_name('candidate')}:/app/preview-web/.", str(web))
            require(frontend_digest(web)[0] == release["frontendManifestSha256"], "staged frontend mismatch")
            for path in [*web.rglob("*"), web]:
                fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
                try:
                    os.fsync(fd)
                finally:
                    os.close(fd)
            os.rename(web, self.web_path("candidate"))
            sync_dir(self.static_root)


class CombinedSwitch:
    """Durable restart and recovery across Docker and frontend rename boundaries."""

    def __init__(self, ops, journal_root):
        self.ops = ops
        self.root = Path(journal_root)
        info = self.root.lstat()
        require(self.root.resolve() == self.root and self.root.is_dir() and info.st_uid == os.getuid()
                and stat.S_IMODE(info.st_mode) == 0o700, "private journal directory required")

    def records(self, previous, candidate):
        compatible(previous, candidate)
        require(previous["imageId"] != candidate["imageId"], "distinct backend images required")
        return ((self.ops.image, self.ops.move_container, previous["imageId"], candidate["imageId"]),
                (self.ops.frontend, self.ops.move_frontend, previous["frontendManifestSha256"],
                 candidate["frontendManifestSha256"]))

    def stage(self, previous, candidate):
        with lock(self.root):
            require(not os.path.lexists(self.root / INTENT), "pending recovery required")
            for read, _, old, _ in self.records(previous, candidate):
                require((read("current"), read("previous"), read("candidate")) == (old, None, None),
                        "stage requires an empty candidate and rollback slot")
            self.ops.host_preflight(previous)
            require(self.ops.ready(previous), "previous release not ready")
            self.ops.ledger()
            self.ops.stage(candidate)

    def activate(self, previous, candidate):
        with lock(self.root):
            require(not os.path.lexists(self.root / INTENT), "pending recovery required")
            for read, _, old, new in self.records(previous, candidate):
                require((read("current"), read("previous"), read("candidate")) == (old, None, new),
                        "unexpected staged state")
            self.ops.host_preflight(previous)
            require(self.ops.ready(previous), "previous release not ready")
            self.ops.ledger()
            atomic_write(self.root, INTENT, json.dumps({"previous": previous, "candidate": candidate}).encode())
            try:
                self.ops.stop()
                for _, move, _, _ in self.records(previous, candidate):
                    move("current", "previous")
                    move("candidate", "current")
                self.ops.start()
                require(self.ops.ready(candidate), "candidate readiness failed")
                self.ops.ledger()
            except BaseException:
                self.recover_locked()
                raise
            self.clear()

    def clear(self):
        (self.root / INTENT).unlink()
        sync_dir(self.root)

    def recover(self):
        with lock(self.root):
            self.recover_locked()

    def recover_locked(self):
        record = json.loads(read_record(self.root / INTENT, 16384))
        require(set(record) == {"previous", "candidate"}, "invalid combined intent")
        previous, candidate = record["previous"], record["candidate"]
        records = self.records(previous, candidate)
        for read, _, old, new in records:
            state = read("current"), read("previous"), read("candidate")
            require(state in {(old, None, new), (None, old, new), (new, old, None)}, "unknown rollback slot state")
        self.ops.host_preflight(previous)
        self.ops.stop()
        for read, move, _, _ in records:
            if read("previous") is not None:
                if read("current") is not None:
                    move("current", "candidate")
                move("previous", "current")
        self.ops.start()
        require(self.ops.ready(previous), "rollback readiness failed; intent retained")
        self.ops.ledger()
        self.clear()
