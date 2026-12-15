#!/usr/bin/env python3
"""Read-only verification of the existing Oracle preview credential switch."""

import argparse
import json
import os
import re
import stat
import subprocess

ACTIVE = "mudra-preview-api"
RUNTIME_ENV = "/etc/mudra-preview/runtime.env"
DOCKER = ("docker", "--host", "unix:///var/run/docker.sock")
GOOGLE_KEYS = {"MUDRA_GOOGLE_ID", "MUDRA_GOOGLE_SECRET"}
PROVIDER_KEYS = GOOGLE_KEYS | {"MUDRA_RESEND_KEY", "MUDRA_RESEND_FROM"}
CONTAINER_ID = r"[0-9a-f]{64}"


class CheckFailed(Exception):
    """Only fixed reason labels reach the terminal."""


def require(condition, reason):
    if not condition:
        raise CheckFailed(reason)


def output(command):
    return subprocess.check_output(command, text=True, stderr=subprocess.DEVNULL, timeout=15)


def inspect(container):
    document = json.loads(output((*DOCKER, "container", "inspect", container)))
    require(isinstance(document, list) and len(document) == 1, "INSPECT_RESULT")
    return document[0]


def env_map(lines):
    values = {}
    for line in lines:
        if not line.strip() or line.lstrip().startswith("#"):
            continue
        name, separator, value = line.lstrip().partition("=")
        require(
            separator and re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", name) and name not in values,
            "ENV_FORMAT",
        )
        values[name] = value
    return values


def runtime_env():
    # Open without following symlinks and inspect the exact file being read.
    flags = os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK
    with os.fdopen(os.open(RUNTIME_ENV, flags), encoding="utf-8") as runtime:
        metadata = os.fstat(runtime.fileno())
        require(
            stat.S_ISREG(metadata.st_mode) and metadata.st_uid == 0 and not metadata.st_mode & 0o077,
            "ENV_FILE_PERMISSIONS",
        )
        return env_map(runtime.read().splitlines())


def host_config(container):
    config = dict(container["HostConfig"])
    # Docker treated null and false equivalently during the recorded recreation.
    if config.get("OomKillDisable") is None:
        config["OomKillDisable"] = False
    return config


def verify_active():
    require(os.geteuid() == 0, "ROOT_REQUIRED")
    require(
        output(("systemctl", "is-active", "mudra-preview-api.service")).strip() == "active",
        "API_UNIT_INACTIVE",
    )
    active = inspect(ACTIVE)
    require(active["Name"] == "/" + ACTIVE and active["State"]["Running"], "ACTIVE_CONTAINER")
    require(re.fullmatch(CONTAINER_ID, active["Id"]), "ACTIVE_ID")
    expected = runtime_env()
    actual = env_map(active["Config"]["Env"])
    require(all(expected.get(key) for key in PROVIDER_KEYS), "PROVIDER_CONFIG_MISSING")
    require(all(actual.get(key) == value for key, value in expected.items()), "RUNTIME_ENV_MISMATCH")
    return active, actual


def verify_rollback(active, actual, rollback_id):
    require(rollback_id != active["Id"], "ROLLBACK_IS_ACTIVE")
    rollback = inspect(rollback_id)
    require(
        rollback["Id"] == rollback_id
        and rollback["State"]["Status"] == "exited"
        and not rollback["State"]["Running"],
        "ROLLBACK_NOT_STOPPED",
    )
    require(rollback["Image"] == active["Image"], "ROLLBACK_IMAGE_MISMATCH")
    require(rollback["Mounts"] == active["Mounts"], "ROLLBACK_MOUNT_MISMATCH")
    require(host_config(rollback) == host_config(active), "ROLLBACK_HOST_CONFIG_MISMATCH")
    compared = ("User", "WorkingDir", "Entrypoint", "Cmd", "Healthcheck", "StopSignal", "Labels")
    require(
        all(rollback["Config"].get(key) == active["Config"].get(key) for key in compared),
        "ROLLBACK_CONTAINER_CONFIG_MISMATCH",
    )
    prior = env_map(rollback["Config"]["Env"])
    require(
        {key: value for key, value in prior.items() if key not in GOOGLE_KEYS}
        == {key: value for key, value in actual.items() if key not in GOOGLE_KEYS},
        "ROLLBACK_NON_GOOGLE_ENV_MISMATCH",
    )
    require(all(prior.get(key) for key in GOOGLE_KEYS), "ROLLBACK_GOOGLE_CONFIG_MISSING")
    require(any(prior[key] != actual[key] for key in GOOGLE_KEYS), "ROLLBACK_GOOGLE_CONFIG_EQUAL")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--rollback-id", help="Full ID of the recorded stopped rollback container")
    args = parser.parse_args()

    try:
        if args.rollback_id is not None:
            require(re.fullmatch(CONTAINER_ID, args.rollback_id), "ROLLBACK_ID_FORMAT")
        active, actual = verify_active()
        if args.rollback_id is not None:
            verify_rollback(active, actual, args.rollback_id)
        current = inspect(ACTIVE)
        require(current["Id"] == active["Id"] and current["State"]["Running"], "ACTIVE_CHANGED")
    except CheckFailed as error:
        print(f"PREVIEW_CREDENTIAL_READBACK_FAIL {error}")
        return 1
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        print("PREVIEW_CREDENTIAL_READBACK_FAIL HOST_READ")
        return 1

    print("PREVIEW_CREDENTIAL_READBACK_PASS ACTIVE_RUNTIME_ENV")
    if args.rollback_id is not None:
        print("PREVIEW_ROLLBACK_READBACK_PASS STOPPED IMAGE MOUNTS HOST_CONFIG GOOGLE_ONLY_DELTA")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
