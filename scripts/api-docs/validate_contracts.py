#!/usr/bin/env python3
"""Validate Mudra OpenAPI contracts, method+path route coverage, breaking changes, and secret hygiene.

Uses Python stdlib for JSON specs and pinned PyYAML (scripts/api-docs/requirements.txt) for YAML.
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

# Expected HTTP methods verified directly from actual server router/boundary code.
SERVER_METHOD_ROUTE_SOURCES = (
    # Express direct route registrations (method + literal path)
    ("apps/server/src/app/createApp.ts", "express-direct", None),
    # Upload router uses router.post([firstPath, additionalPath])
    ("apps/server/src/app/upload-router.ts", "upload-router", None),
    # Identity router defines exact methods per path
    ("apps/server/src/domains/identity/http-router.ts", "identity-router", None),
    # Profile boundary supports GET, PATCH on /api/v1/me
    ("apps/server/src/domains/identity/profile-http-boundary.ts", "fixed", [
        ("GET", "/api/v1/me"),
        ("PATCH", "/api/v1/me"),
    ]),
    # Deletion boundary supports DELETE /api/v1/me and POST /api/v1/me/deletion/confirmation
    ("apps/server/src/domains/identity/deletion-http-boundary.ts", "fixed", [
        ("DELETE", "/api/v1/me"),
        ("POST", "/api/v1/me/deletion/confirmation"),
    ]),
    # Google boundary defines start (POST), link/start (POST), callback (GET)
    ("apps/server/src/domains/identity/google-http-boundary.ts", "fixed", [
        ("POST", "/api/auth/google/start"),
        ("POST", "/api/auth/google/link/start"),
        ("GET", "/api/auth/callback/google"),
    ]),
    # Runtime config read/admin routers
    ("apps/server/src/domains/runtime-config/read-router.ts", "read-router", None),
    ("apps/server/src/domains/runtime-config/admin-router.ts", "admin-router", None),
    # Isolated theme handler
    ("apps/server/src/domains/themes/theme-http-boundary.ts", "theme-handler", None),
)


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
    return path if not base else base + path


def dereference(doc: dict[str, Any], node: Any, _seen: set[str] | None = None) -> Any:
    """Resolve local JSON Pointer $ref chains safely with cycle detection."""
    seen = set() if _seen is None else set(_seen)
    cur = node
    while isinstance(cur, dict) and isinstance(cur.get("$ref"), str):
        ref = cur["$ref"]
        if not ref.startswith("#/") or ref in seen:
            return cur
        seen.add(ref)
        target: Any = doc
        for part in ref[2:].split("/"):
            key = part.replace("~1", "/").replace("~0", "~")
            if isinstance(target, dict) and key in target:
                target = target[key]
            else:
                return cur
        cur = target
    return cur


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
            target = dereference(doc, param)
            if not isinstance(target, dict):
                continue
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

        req_body = dereference(doc, op["requestBody"])
        if isinstance(req_body, dict):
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
                target_resp = dereference(doc, resp)
                if not isinstance(target_resp, dict) or str(code) in {"204", "302", "304"}:
                    continue
                content = target_resp.get("content")
                if isinstance(content, dict):
                    json_media = content.get("application/json")
                    if isinstance(json_media, dict) and "schema" not in json_media:
                        errors.append(f"{filename}: {key} response {code} application/json missing schema")
    errors.extend(check_secrets(filename, raw_text))
    return errors


def _normalize_types(schema: dict[str, Any]) -> set[str] | None:
    raw = schema.get("type")
    if isinstance(raw, str):
        return {raw}
    if isinstance(raw, list) and all(isinstance(t, str) for t in raw):
        return set(raw)
    return None


def check_schema_breaking(
    old_doc: dict[str, Any],
    new_doc: dict[str, Any],
    old_raw: Any,
    new_raw: Any,
    direction: str,
    location: str,
    depth: int = 0,
) -> list[str]:
    """Compare resolved request or response schemas for backward-incompatible changes."""
    if depth > 12:
        return []
    old = dereference(old_doc, old_raw)
    new = dereference(new_doc, new_raw)
    if not isinstance(old, dict) or not isinstance(new, dict):
        return []
    errors: list[str] = []

    old_types = _normalize_types(old)
    new_types = _normalize_types(new)
    if old_types is not None and new_types is not None:
        if direction == "request" and not old_types.issubset(new_types):
            errors.append(f"{location}: narrowed type {sorted(old_types)} -> {sorted(new_types)}")
        elif direction == "response" and not new_types.issubset(old_types):
            errors.append(f"{location}: broadened/changed response type {sorted(old_types)} -> {sorted(new_types)}")

    if "const" in old and ("const" not in new or old["const"] != new["const"]):
        errors.append(f"{location}: changed const {old['const']!r} -> {new.get('const')!r}")

    if "format" in old and old.get("format") != new.get("format"):
        errors.append(f"{location}: changed format {old.get('format')!r} -> {new.get('format')!r}")

    if isinstance(old.get("enum"), list) and isinstance(new.get("enum"), list):
        old_enum = {json.dumps(v, sort_keys=True) for v in old["enum"]}
        new_enum = {json.dumps(v, sort_keys=True) for v in new["enum"]}
        if direction == "request" and not old_enum.issubset(new_enum):
            errors.append(f"{location}: narrowed request enum values")
        elif direction == "response" and not new_enum.issubset(old_enum):
            errors.append(f"{location}: expanded/changed response enum values")

    if direction == "request":
        for key in ("minLength", "minimum"):
            if isinstance(old.get(key), (int, float)) and isinstance(new.get(key), (int, float)):
                if new[key] > old[key]:
                    errors.append(f"{location}: tightened {key} {old[key]} -> {new[key]}")
        for key in ("maxLength", "maximum"):
            if isinstance(old.get(key), (int, float)) and isinstance(new.get(key), (int, float)):
                if new[key] < old[key]:
                    errors.append(f"{location}: tightened {key} {old[key]} -> {new[key]}")

    old_props = old.get("properties") if isinstance(old.get("properties"), dict) else {}
    new_props = new.get("properties") if isinstance(new.get("properties"), dict) else {}
    old_req = set(old.get("required") or [])
    new_req = set(new.get("required") or [])

    if direction == "request":
        for prop in sorted(new_req - old_req):
            errors.append(f"{location}: newly required request property {prop!r}")
    else:
        for prop in sorted(set(old_props.keys()) - set(new_props.keys())):
            errors.append(f"{location}: removed response property {prop!r}")
        for prop in sorted(old_req - new_req):
            errors.append(f"{location}: response property {prop!r} is no longer required")

    for prop in sorted(set(old_props.keys()) & set(new_props.keys())):
        errors.extend(
            check_schema_breaking(
                old_doc, new_doc, old_props[prop], new_props[prop], direction, f"{location}.{prop}", depth + 1
            )
        )

    if "items" in old and "items" in new:
        errors.extend(
            check_schema_breaking(
                old_doc, new_doc, old["items"], new["items"], direction, f"{location}[]", depth + 1
            )
        )
    return errors


def param_signature(doc: dict[str, Any], param: dict[str, Any]) -> tuple[str, str, bool] | None:
    target = dereference(doc, param)
    if not isinstance(target, dict):
        return None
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

            old_body = dereference(old_doc, old_op["requestBody"]) or {}
            new_body = dereference(new_doc, new_op["requestBody"]) or {}
            if isinstance(old_body, dict) and isinstance(new_body, dict):
                if bool(new_body.get("required")) and not bool(old_body.get("required")):
                    errors.append(f"breaking[{spec_id}]: requestBody became required on {key}")
                old_content = old_body.get("content") if isinstance(old_body.get("content"), dict) else {}
                new_content = new_body.get("content") if isinstance(new_body.get("content"), dict) else {}
                for media_type in sorted(set(old_content.keys()) - set(new_content.keys())):
                    errors.append(f"breaking[{spec_id}]: removed request media type {media_type!r} on {key}")
                for media_type in sorted(set(old_content.keys()) & set(new_content.keys())):
                    errors.extend(
                        check_schema_breaking(
                            old_doc,
                            new_doc,
                            old_content[media_type].get("schema"),
                            new_content[media_type].get("schema"),
                            "request",
                            f"breaking[{spec_id}]: {key} request[{media_type}]",
                        )
                    )

            old_2xx = {str(c) for c in old_op["responses"] if str(c).startswith("2")}
            new_2xx = {str(c) for c in new_op["responses"] if str(c).startswith("2")}
            for code in sorted(old_2xx - new_2xx):
                errors.append(f"breaking[{spec_id}]: removed 2xx response {code} on {key}")
            for code in sorted(old_2xx & new_2xx):
                old_resp = dereference(old_doc, old_op["responses"][code]) or {}
                new_resp = dereference(new_doc, new_op["responses"][code]) or {}
                if not isinstance(old_resp, dict) or not isinstance(new_resp, dict):
                    continue
                old_content = old_resp.get("content") if isinstance(old_resp.get("content"), dict) else {}
                new_content = new_resp.get("content") if isinstance(new_resp.get("content"), dict) else {}
                for media_type in sorted(set(old_content.keys()) - set(new_content.keys())):
                    errors.append(f"breaking[{spec_id}]: removed response {code} media type {media_type!r} on {key}")
                for media_type in sorted(set(old_content.keys()) & set(new_content.keys())):
                    errors.extend(
                        check_schema_breaking(
                            old_doc,
                            new_doc,
                            old_content[media_type].get("schema"),
                            new_content[media_type].get("schema"),
                            "response",
                            f"breaking[{spec_id}]: {key} response[{code}][{media_type}]",
                        )
                    )
    return errors


def extract_server_routes(repo_root: pathlib.Path) -> tuple[list[tuple[str, str, str]], list[str]]:
    """Extract actual (method, path, source_file) registrations from server routers."""
    routes: list[tuple[str, str, str]] = []
    errors: list[str] = []

    for rel_path, kind, fixed_routes in SERVER_METHOD_ROUTE_SOURCES:
        file_path = repo_root / rel_path
        if not file_path.is_file():
            errors.append(f"route-coverage: expected server route file missing: {rel_path}")
            continue
        text = file_path.read_text(encoding="utf-8")

        if kind == "fixed":
            for method, path in fixed_routes or []:
                routes.append((method, path, rel_path))
        elif kind == "express-direct":
            for m in re.finditer(r"app\.(get|post|put|patch|delete)\(\s*['\"](/api/[^'\"]+)['\"]", text):
                routes.append((m.group(1).upper(), m.group(2), rel_path))
        elif kind == "upload-router":
            if "const firstPath = '/api/v1/documents/uploads'" in text and "router.post([firstPath, additionalPath]" in text:
                routes.append(("POST", "/api/v1/documents/uploads", rel_path))
                routes.append(("POST", "/api/v1/documents/{id}/uploads", rel_path))
            else:
                errors.append(f"route-coverage: unable to parse upload-router methods in {rel_path}")
        elif kind == "identity-router":
            for block_name in ("baseCorePaths", "recoveryPaths"):
                m = re.search(rf"{block_name}\s*=\s*(?:new Set\()?\[([^\]]+)\]", text)
                if not m:
                    errors.append(f"route-coverage: missing {block_name} in {rel_path}")
                    continue
                for path in re.findall(r"['\"](/api/auth/[^'\"]+)['\"]", m.group(1)):
                    method = "GET" if path == "/api/auth/get-session" else "POST"
                    routes.append((method, path, rel_path))
            if "'/api/auth/change-password'" in text:
                routes.append(("POST", "/api/auth/change-password", rel_path))
        elif kind == "read-router":
            pm = re.search(r"const path = ['\"](/api/[^'\"]+)['\"]", text)
            if pm and "req.method !== 'GET'" in text:
                routes.append(("GET", pm.group(1), rel_path))
            else:
                errors.append(f"route-coverage: unable to parse read-router in {rel_path}")
        elif kind == "admin-router":
            up = re.search(r"const updatePath = ['\"](/api/[^'\"]+)['\"]", text)
            hp = re.search(r"const historyPath = ['\"](/api/[^'\"]+)['\"]", text)
            if up and hp:
                routes.append(("PATCH", up.group(1), rel_path))
                routes.append(("GET", hp.group(1), rel_path))
            else:
                errors.append(f"route-coverage: unable to parse admin-router in {rel_path}")
        elif kind == "theme-handler":
            if "const collection = '/api/v1/themes'" in text:
                routes.extend([
                    ("GET", "/api/v1/themes", rel_path),
                    ("POST", "/api/v1/themes", rel_path),
                    ("PUT", "/api/v1/themes/{id}", rel_path),
                    ("DELETE", "/api/v1/themes/{id}", rel_path),
                    ("PUT", "/api/v1/themes/preference", rel_path),
                ])
            else:
                errors.append(f"route-coverage: unable to parse theme-http-boundary in {rel_path}")
    return routes, errors


def check_catalog_and_routes(
    repo_root: pathlib.Path,
    catalog: dict[str, Any],
    all_ops: dict[str, dict[str, Any]],
    loaded_specs: set[str],
    *,
    strict_routes: bool = True,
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

    # Verify exact (method, path) coverage for all server router registrations.
    catalog_method_paths = {(entry.get("method"), entry.get("path")): op_id for op_id, entry in entries.items()}
    if strict_routes:
        extracted, route_errors = extract_server_routes(repo_root)
        errors.extend(route_errors)
        for method, route, rel_path in extracted:
            if (method, route) not in catalog_method_paths:
                errors.append(f"route-coverage: undocumented server route {method} {route} found in {rel_path}")
            else:
                op_id = catalog_method_paths[(method, route)]
                if entries[op_id].get("status") == "planned":
                    errors.append(
                        f"route-coverage: implemented route {method} {route} ({rel_path}) is still marked 'planned' in catalog.json"
                    )
    return errors


def resolve_git_sha(repo_root: pathlib.Path, git_ref: str) -> str | None:
    proc = subprocess.run(
        ["git", "-C", str(repo_root), "rev-parse", "--verify", git_ref],
        capture_output=True,
        text=True,
    )
    return proc.stdout.strip() if proc.returncode == 0 else None


def load_baseline_from_git(repo_root: pathlib.Path, git_ref: str) -> tuple[dict[str, dict[str, Any]], str | None]:
    sha = resolve_git_sha(repo_root, git_ref)
    if not sha:
        return {}, None
    docs: dict[str, dict[str, Any]] = {}
    for spec_id, filename in SPEC_FILES:
        rel = f"docs/03-architecture/{filename}"
        proc = subprocess.run(
            ["git", "-C", str(repo_root), "show", f"{sha}:{rel}"],
            capture_output=True,
            text=True,
        )
        if proc.returncode != 0:
            continue
        doc = load_spec_text(filename, proc.stdout)
        if doc is not None:
            docs[spec_id] = doc
    return docs, sha


def validate_repository(
    repo_root: pathlib.Path,
    *,
    strict_yaml: bool = False,
    baseline_ref: str | None = None,
    allow_breaking: bool = False,
) -> tuple[list[str], dict[str, Any]]:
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

    baseline_sha: str | None = None
    if baseline_ref and not allow_breaking:
        baseline_docs, baseline_sha = load_baseline_from_git(repo_root, baseline_ref)
        if not baseline_docs:
            errors.append(f"breaking-check: unable to read baseline specs from git ref {baseline_ref!r}")
        else:
            errors.extend(check_breaking_changes(baseline_docs, current_docs))

    summary: dict[str, Any] = {
        "specsLoaded": len(current_docs),
        "operationsValidated": len(all_ops),
        "catalogEntries": len(catalog.get("operations", {})),
        "baselineSha": baseline_sha,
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
    baseline_note = f" baseline={summary['baselineSha'][:12]}" if summary["baselineSha"] else ""
    print(
        f"API_DOC_CONTRACTS_PASS: specs={summary['specsLoaded']} "
        f"ops={summary['operationsValidated']} catalog={summary['catalogEntries']}{baseline_note}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
