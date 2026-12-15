"""Check the reviewed loopback fixture logs without printing request data."""

import argparse
import re
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--proxy-only", action="store_true")
    parser.add_argument("logs", nargs=3, type=Path)
    args = parser.parse_args()
    access, proxy_errors, app = [path.read_text() for path in args.logs]
    rows = access.splitlines()
    required = (
        "GET /fixture/ready 204",
        "GET /fixture/ready 421",
        "GET /other 404",
        "OTHER /other 400",
        "POST /api/auth/sign-in/email 403",
        "GET /api/auth/get-session 400",
    )
    if args.proxy_only:
        required += ("POST /other 502",)
    else:
        required += (
            "POST /api/auth/sign-up/email 200",
            "GET /api/auth/get-session 200",
            "GET /api/auth/callback/google 303",
            "POST /api/auth/verification/confirm 200",
            "POST /api/auth/recovery/confirm 200",
        )
    if any(row not in rows for row in required):
        raise SystemExit("Expected hosted identity access rows missing")
    if any(not re.fullmatch(r"(?:GET|HEAD|OPTIONS|PATCH|POST|OTHER) /[a-z0-9/.-]* [0-9]{3}", row) for row in rows):
        raise SystemExit("Unexpected fields in hosted identity access log")
    prohibited = (
        "MUDRA_LOG_QUERY_CANARY",
        "MUDRA_LOG_PATH_CANARY",
        "MUDRALOGMETHODCANARY",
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
