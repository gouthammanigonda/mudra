#!/usr/bin/env python3
"""Validate Mudra OpenAPI contracts, catalog coverage, breaking changes, and secret hygiene.

Zero external packages are required for JSON specs. When PyYAML / openapi-spec-validator
are installed (as in CI via /tmp/mudra-contracts), YAML specs are also parsed and validated.
"""
from __future__ import annotations

import argparse
import json
import pathlib
import re
import subprocess
import sys
from typing import Any

try:
    import yaml  # type: ignore[import-untyped]
except ImportError:
    yaml = None

HTTP_METHODS = {"get", "post", "put", "patch", "delete", "head", "options"}
STATUS_CODE_RE = re.compile(r"^(?:[1-5][0-9]{2}|default)$")
PATH_PARAM_RE = re.compile(r"\{([^{}]+)\}")
VALID_STATUSES = {"mounted-dev", "controlled-composition", "unmounted", "planned"}
SAFE_EMAIL_DOMAINS = {"example.invalid", "example.com", "example.org", "example.net"}

SPEC_FILES = (
    ("domain", "openapi.json"),
    ("core", "auth-core.openapi.json"),
    ("recovery", "auth-recovery.openapi.json"),
    ("google", "auth-google.openapi.json"),
    ("configuration", "runtime-configuration.openapi.yaml"),
)

# High-signal secret/token patterns that must never appear in OpenAPI specs or examples.
SECRET_PATTERNS = (
    ("aws-access-key", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("github-token", re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b|\bgithub_pat_[A-Za-z0-9_]{20,}\b")),
    ("resend-api-key", re.compile(r"\bre_[A-Za-z0-9_]{20,}\b")),
    ("oci-ocid", re.compile(r"\bocid1\.[a-z0-9]+\.[a-z0-9-]+\.[a-z0-9-]*\.[a-z0-9]{20,}\b")),
    ("private-key-block", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    ("jwt-token", re.compile(r"\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b")),
    ("live-bearer-token", re.compile(r"Bearer\s+(?!<|example|synthetic|token|redacted)[A-Za-z0-9._-]{24,}", re.IGNORECASE)),
)
EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})\b")

# Static route source extraction rules tied to actual server routers/boundaries.
SERVER_ROUTE_SOURCES = (
    ("apps/server/src/app/createApp.ts", re.compile(r"['\"](/api/v1/health/(?:live|ready))['\"]")),
    ("apps/server/src/app/upload-router.ts", re.compile(r"['\"](/api/v1/documents/uploads)['\"]")),
    ("apps/server/src/domains/identity/http-router.ts", re.compile(r"['\"](/api/auth/[a-z0-9/-]+)['\"]")),
    ("apps/server/src/domains/identity/profile-http-boundary.ts", re.compile(r"['\"](/api/v1/me)['\"]")),
    ("apps/server/src/domains/identity/deletion-http-boundary.ts", re.compile(r"['\"](/api/v1/me/deletion/confirmation)['\"]")),
    ("apps/server/src/domains/identity/google-http-boundary.ts", re.compile(r"['\"](/api/auth/(?:google|callback)/[a-z0-9/-]+)['\"]")),
    ("apps/server/src/domains/runtime-config/admin-router.ts", re.compile(r"['\"](/api/v1/admin/config/[a-z0-9/-]+)['\"]")),
    ("apps/server/src/domains/themes/theme-http-boundary.ts", re.compile(r"['\"](/api/v1/themes)['\"]")),
)
# Internal Better Auth callback targets invoked inside server boundaries, not public routes.
IGNORED_INTERNAL_PATHS = {"/api/auth/sign-in/social"}


def load_spec_text(path: str, text: str) -> dict[str, Any] | None:
    if path.endswith(".json"):
        data = json.loads(text)
    elif path.endswith((".yaml", ".yml")):
        if yaml is None:
            return None
        data = yaml.safe_load(text)
    else:
        raise ValueError(f"Unsupported spec format: {path}")
    if not isinstance(data, dict):
        raise ValueError(f"Spec root must be an object: {path}")
    return data


def join_server_path(base_url: str, path: str) -> str:
    base = base_url.rstrip("/")
    if not base or base == "":
        return path
    if base.startswith(("http://", "https://")):
        return base + path
    return base + path


def resolve_ref(doc: dict[str, Any], ref: str) -> bool:
    if not ref.startswith("#/"):
        return False
    cur: Any = doc
    for part in ref[2:].split("/"):
        key = part.replace("~1", "/").replace("~0", "~")
        if isinstance(cur, dict) and key in cur:
            cur = cur[key]
        else:
            return False
    return True


def iter_refs(node: Any):
    if isinstance(node, dict):
        ref = node.get("$ref")
        if isinstance(ref, str):
            yield ref
        for value in node.values():
            yield from iter_refs(value)
    elif isinstance(node, list):
        for item in node:
            yield from iter_refs(item)


def extract_operations(spec_id: str, doc: dict[str, Any]) -> dict[str, dict[str, Any]]:
    servers = doc.get("servers") or [{}]
    base_url = servers[0].get("url", "") if isinstance(servers[0], dict) else ""
    ops: dict[str, dict[str, Any]] = {}
    paths = doc.get("paths") or {}
    for path, path_item in paths.items():
        if not isinstance(path_item, dict):
            continue
        path_params = path_item.get("parameters") or []
        for method, op in path_item.items():
            if method.lower() not in HTTP_METHODS or not isinstance(op, dict):
                continue
            op_id = op.get("operationId")
            full_path = join_server_path(base_url, path)
            combined_params = list(path_params) + list(op.get("parameters") or [])
            ops[f"{method.upper()} {full_path}"] = {
                "spec": spec_id,
                "method": method.upper(),
                "path": path,
                "fullPath": full_path,
                "operationId": op_id,
                "parameters": combined_params,
                "requestBody": op.get("requestBody"),
                "responses": op.get("responses") or {},
            }
    return ops


def check_secrets(label: str, text: str) -> list[str]:
    errors: list[str] = []
    for name, pattern in SECRET_PATTERNS:
        if pattern.search(text):
            errors.append(f"{label}: potential secret/token pattern detected ({name})")
    for match in EMAIL_RE.finditer(text):
        domain = match.group(1).lower()
        if domain not in SAFE_EMAIL_DOMAINS:
            errors.append(f"{label}: non-synthetic email domain in contract/example ({domain})")
    return errors


def validate_doc(spec_id: str, filename: str, doc: dict[str, Any], raw_text: str) -> list[str]:
    errors: list[str] = []
    openapi_version = str(doc.get("openapi", ""))
    if not openapi_version.startswith("3."):
        errors.append(f"{filename}: openapi version must be 3.x (got {openapi_version!r})")
    if not isinstance(doc.get("info"), dict) or not doc["info"].get("title"):
        errors.append(f"{filename}: missing info.title")
    if not isinstance(doc.get("paths"), dict) or not doc["paths"]:
        errors.append(f"{filename}: missing or empty paths")

    for ref in iter_refs(doc):
        if not resolve_ref(doc, ref):
            errors.append(f"{filename}: unresolved $ref {ref!r}")

    ops = extract_operations(spec_id, doc)
    for key, op in ops.items():
        if not isinstance(op["operationId"], str) or not op["operationId"].strip():
            errors.append(f"{filename}: {key} missing operationId")
        declared_path_params: set[str] = set()
        for param in op["parameters"]:
            if not isinstance(param, dict):
                continue
            target = param
            if "$ref" in param and resolve_ref(doc, param["$ref"]):
                cur: Any = doc
                for part in param["$ref"][2:].split("/"):
                    cur = cur[part.replace("~1", "/").replace("~0", "~")]
                target = cur
            if target.get("in") == "path":
                name = target.get("name")
                if name:
                    declared_path_params.add(name)
                if target.get("required") is not True:
                    errors.append(f"{filename}: {key} path parameter {name!r} must be required: true")
        expected_path_params = set(PATH_PARAM_RE.findall(op["path"]))
        missing = expected_path_params - declared_path_params
        if missing:
            errors.append(f"{filename}: {key} missing path parameter declarations: {sorted(missing)}")

        req_body = op["requestBody"]
        if isinstance(req_body, dict) and "$ref" not in req_body:
            content = req_body.get("content")
            if not isinstance(content, dict) or not content:
                errors.append(f"{filename}: {key} requestBody missing content")
            else:
                for media_type, media in content.items():
                    if not isinstance(media, dict) or "schema" not in media:
                        errors.append(f"{filename}: {key} requestBody {media_type} missing schema")

        responses = op["responses"]
        if not isinstance(responses, dict) or not responses:
            errors.append(f"{filename}: {key} missing responses")
        else:
            for code, resp in responses.items():
                if not STATUS_CODE_RE.match(str(code)):
                    errors.append(f"{filename}: {key} invalid HTTP status code {code!r}")
                if not isinstance(resp, dict) or "$ref" in resp:
                    continue
                if str(code) in {"204", "302", "304"}:
                    continue
                content = resp.get("content")
                if isinstance(content, dict):
                    json_media = content.get("application/json")
                    if isinstance(json_media, dict) and "schema" not in json_media:
                        errors.append(f"{filename}: {key} response {code} application/json missing schema")
    errors.extend(check_secrets(filename, raw_text))
    return errors


def param_signature(doc: dict[str, Any], param: dict[str, Any]) -> tuple[str, str, bool] | None:
    target = param
    if "$ref" in param:
        if not resolve_ref(doc, param["$ref"]):
            return None
        cur: Any = doc
        for part in param["$ref"][2:].split("/"):
            cur = cur[part.replace("~1", "/").replace("~0", "~")]
        target = cur
    name = target.get("name")
    location = target.get("in")
    if not isinstance(name, str) or not isinstance(location, str):
        return None
    return (location, name, bool(target.get("required")))


def check_breaking_changes(
    baseline_docs: dict[str, dict[str, Any]],
    current_docs: dict[str, dict[str, Any]],
) -> list[str]:
    errors: list[str] = []
    for spec_id, old_doc in baseline_docs.items():
        new_doc = current_docs.get(spec_id)
        if new_doc is None:
            errors.append(f"breaking[{spec_id}]: specification file was removed")
            continue
        old_ops = extract_operations(spec_id, old_doc)
        new_ops = extract_operations(spec_id, new_doc)
        for key, old_op in old_ops.items():
            new_op = new_ops.get(key)
            if new_op is None:
                errors.append(f"breaking[{spec_id}]: removed operation {key}")
                continue
            if old_op["operationId"] != new_op["operationId"]:
                errors.append(
                    f"breaking[{spec_id}]: operationId changed for {key} "
                    f"({old_op['operationId']!r} -> {new_op['operationId']!r})"
                )
            old_2xx = {c for c in old_op["responses"] if str(c).startswith("2")}
            new_2xx = {c for c in new_op["responses"] if str(c).startswith("2")}
            for code in sorted(old_2xx - new_2xx):
                errors.append(f"breaking[{spec_id}]: removed 2xx response {code} on {key}")
            old_req_params = {
                (loc, name)
                for p in old_op["parameters"]
                if (sig := param_signature(old_doc, p)) is not None
                for (loc, name, req) in [sig]
                if req
            }
            new_req_params = {
                (loc, name)
                for p in new_op["parameters"]
                if (sig := param_signature(new_doc, p)) is not None
                for (loc, name, req) in [sig]
                if req
            }
            for loc, name in sorted(new_req_params - old_req_params):
                errors.append(f"breaking[{spec_id}]: newly required {loc} parameter {name!r} on {key}")
            old_body_req = bool((old_op["requestBody"] or {}).get("required")) if isinstance(old_op["requestBody"], dict) else False
            new_body_req = bool((new_op["requestBody"] or {}).get("required")) if isinstance(new_op["requestBody"], dict) else False
            if new_body_req and not old_body_req:
                errors.append(f"breaking[{spec_id}]: requestBody became required on {key}")
    return errors


def check_catalog_and_routes(
    repo_root: pathlib.Path,
    catalog: dict[str, Any],
    all_ops: dict[str, dict[str, Any]],
    loaded_specs: set[str],
) -> list[str]:
    errors: list[str] = []
    if catalog.get("schemaVersion") != 1:
        errors.append("catalog.json: schemaVersion must be 1")
    statuses = catalog.get("statuses") or {}
    if set(statuses.keys()) != VALID_STATUSES:
        errors.append(f"catalog.json: statuses must be exactly {sorted(VALID_STATUSES)}")
    entries = catalog.get("operations")
    if not isinstance(entries, dict):
        return errors + ["catalog.json: operations must be an object"]

    # Every loaded OpenAPI operation must exist in catalog.json with matching metadata.
    seen_ids: set[str] = set()
    for key, op in all_ops.items():
        op_id = op["operationId"]
        if not isinstance(op_id, str):
            continue
        seen_ids.add(op_id)
        entry = entries.get(op_id)
        if not isinstance(entry, dict):
            errors.append(f"catalog.json: missing entry for OpenAPI operation {op_id} ({key})")
            continue
        if entry.get("spec") != op["spec"]:
            errors.append(f"catalog.json: {op_id} spec mismatch ({entry.get('spec')} != {op['spec']})")
        if entry.get("method") != op["method"]:
            errors.append(f"catalog.json: {op_id} method mismatch ({entry.get('method')} != {op['method']})")
        if entry.get("path") != op["fullPath"]:
            errors.append(f"catalog.json: {op_id} path mismatch ({entry.get('path')} != {op['fullPath']})")
        if entry.get("status") not in VALID_STATUSES:
            errors.append(f"catalog.json: {op_id} invalid status {entry.get('status')!r}")
        if entry.get("status") in {"mounted-dev", "controlled-composition", "unmounted"}:
            src = entry.get("source")
            if not isinstance(src, str) or not (repo_root / src).is_file():
                errors.append(f"catalog.json: {op_id} missing valid source file {src!r}")

    # Detect stale catalog entries for specs that were actually parsed.
    for op_id, entry in entries.items():
        if entry.get("spec") in loaded_specs and op_id not in seen_ids:
            errors.append(f"catalog.json: stale entry {op_id} not found in OpenAPI spec {entry.get('spec')!r}")

    # Verify every static API path in actual server router files is documented in catalog/OpenAPI.
    catalog_paths = {entry.get("path") for entry in entries.values()}
    for rel_path, pattern in SERVER_ROUTE_SOURCES:
        file_path = repo_root / rel_path
        if not file_path.is_file():
            errors.append(f"route-coverage: expected server route file missing: {rel_path}")
            continue
        text = file_path.read_text(encoding="utf-8")
        for match in pattern.finditer(text):
            route = match.group(1)
            if route in IGNORED_INTERNAL_PATHS:
                continue
            if route not in catalog_paths:
                errors.append(f"route-coverage: undocumented server route {route} found in {rel_path}")
    return errors


def load_baseline_from_git(repo_root: pathlib.Path, git_ref: str) -> dict[str, dict[str, Any]]:
    docs: dict[str, dict[str, Any]] = {}
    for spec_id, filename in SPEC_FILES:
        rel = f"docs/03-architecture/{filename}"
        proc = subprocess.run(
            ["git", "-C", str(repo_root), "show", f"{git_ref}:{rel}"],
            capture_output=True,
            text=True,
        )
        if proc.returncode != 0:
            continue
        doc = load_spec_text(filename, proc.stdout)
        if doc is not None:
            docs[spec_id] = doc
    return docs


def validate_repository(
    repo_root: pathlib.Path,
    *,
    strict_yaml: bool = False,
    baseline_ref: str | None = None,
    allow_breaking: bool = False,
) -> tuple[list[str], dict[str, int]]:
    spec_dir = repo_root / "docs" / "03-architecture"
    catalog_path = repo_root / "scripts" / "api-docs" / "catalog.json"
    catalog_text = catalog_path.read_text(encoding="utf-8")
    catalog = json.loads(catalog_text)

    errors: list[str] = []
    errors.extend(check_secrets("catalog.json", catalog_text))
    current_docs: dict[str, dict[str, Any]] = {}
    all_ops: dict[str, dict[str, Any]] = {}
    global_op_ids: dict[str, str] = {}

    for spec_id, filename in SPEC_FILES:
        path = spec_dir / filename
        raw_text = path.read_text(encoding="utf-8")
        doc = load_spec_text(filename, raw_text)
        if doc is None:
            if strict_yaml:
                errors.append(f"{filename}: PyYAML required for --strict-yaml validation")
            else:
                errors.extend(check_secrets(filename, raw_text))
            continue
        current_docs[spec_id] = doc
        errors.extend(validate_doc(spec_id, filename, doc, raw_text))
        ops = extract_operations(spec_id, doc)
        for key, op in ops.items():
            op_id = op["operationId"]
            if isinstance(op_id, str):
                if op_id in global_op_ids:
                    errors.append(
                        f"duplicate operationId {op_id!r}: {global_op_ids[op_id]} and {filename} ({key})"
                    )
                else:
                    global_op_ids[op_id] = f"{filename} ({key})"
            if key in all_ops:
                errors.append(f"duplicate method+path {key}: {all_ops[key]['spec']} and {spec_id}")
            else:
                all_ops[key] = op

    errors.extend(check_catalog_and_routes(repo_root, catalog, all_ops, set(current_docs.keys())))

    if baseline_ref and not allow_breaking:
        baseline_docs = load_baseline_from_git(repo_root, baseline_ref)
        if not baseline_docs:
            errors.append(f"breaking-check: unable to read baseline specs from git ref {baseline_ref!r}")
        else:
            errors.extend(check_breaking_changes(baseline_docs, current_docs))

    summary = {
        "specsLoaded": len(current_docs),
        "operationsValidated": len(all_ops),
        "catalogEntries": len(catalog.get("operations", {})),
    }
    return errors, summary


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate Mudra OpenAPI contracts and catalog")
    parser.add_argument("--repo-root", type=pathlib.Path, default=pathlib.Path(__file__).resolve().parents[2])
    parser.add_argument("--strict-yaml", action="store_true", help="Fail if PyYAML is unavailable")
    parser.add_argument("--baseline", help="Git ref to compare for breaking contract changes (e.g. HEAD^1)")
    parser.add_argument("--allow-breaking", action="store_true", help="Skip breaking-change check")
    args = parser.parse_args(argv)

    errors, summary = validate_repository(
        args.repo_root,
        strict_yaml=args.strict_yaml,
        baseline_ref=args.baseline,
        allow_breaking=args.allow_breaking,
    )
    if errors:
        for err in errors:
            print(f"FAIL: {err}", file=sys.stderr)
        print(f"Contract validation failed with {len(errors)} error(s).", file=sys.stderr)
        return 1
    print(
        f"API_DOC_CONTRACTS_PASS: specs={summary['specsLoaded']} "
        f"ops={summary['operationsValidated']} catalog={summary['catalogEntries']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
