"""Check the reviewed loopback fixture logs without printing request data."""

import re
import sys
from pathlib import Path


def main():
    access, proxy_errors, app = [Path(path).read_text() for path in sys.argv[1:]]
    rows = access.splitlines()
    required = (
        "GET /fixture/ready 204",
        "POST /api/auth/sign-in/email 403",
        "POST /api/auth/sign-up/email 200",
        "GET /api/auth/get-session 200",
        "GET /api/auth/get-session 400",
        "GET /api/auth/callback/google 303",
        "POST /api/auth/verification/confirm 200",
        "POST /api/auth/recovery/confirm 200",
    )
    if any(row not in rows for row in required):
        raise SystemExit("Expected hosted identity access rows missing")
    if any(not re.fullmatch(r"[A-Z]+ /[A-Za-z0-9/.-]* [0-9]{3}", row) for row in rows):
        raise SystemExit("Unexpected fields in hosted identity access log")
    prohibited = (
        "MUDRA_LOG_QUERY_CANARY",
        "MUDRA_LOG_COOKIE_CANARY",
        "MUDRA_LOG_HEADER_CANARY",
        "MUDRA_LOG_BODY_CANARY",
        "MUDRA_LOG_AUTH_CANARY",
        "session_token=",
        "Synthetic-browser-",
        "browser-owner@example.invalid",
        "browser-frontend@example.invalid",
        "synthetic-browser-access",
    )
    if any(value in access + proxy_errors + app for value in prohibited):
        raise SystemExit("Sensitive field appeared in hosted identity fixture logs")
    print("Hosted identity fixture log checks passed")


if __name__ == "__main__":
    main()
