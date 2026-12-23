#!/usr/bin/env python3
"""Unit tests for validate_contracts.py (passing repo and deliberately invalid fixtures)."""
from __future__ import annotations

import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import validate_contracts as vc  # noqa: E402

REPO_ROOT = pathlib.Path(__file__).resolve().parents[2]


def minimal_doc(
    *,
    op_id: str = "getHealth",
    path: str = "/health",
    method: str = "get",
    responses: dict | None = None,
    parameters: list | None = None,
    request_body: dict | None = None,
) -> dict:
    op: dict = {
        "operationId": op_id,
        "responses": responses or {
            "200": {
                "description": "OK",
                "content": {"application/json": {"schema": {"type": "object"}}},
            }
        },
    }
    if parameters is not None:
        op["parameters"] = parameters
    if request_body is not None:
        op["requestBody"] = request_body
    return {
        "openapi": "3.1.0",
        "info": {"title": "Test API", "version": "1.0.0"},
        "servers": [{"url": "/api/v1"}],
        "paths": {path: {method: op}},
    }


class ValidateContractsTest(unittest.TestCase):
    def test_repository_contracts_pass(self) -> None:
        errors, summary = vc.validate_repository(REPO_ROOT)
        self.assertEqual(errors, [])
        self.assertGreaterEqual(summary["operationsValidated"], 60)
        self.assertEqual(summary["catalogEntries"], 63)

    def test_rejects_unresolved_ref_and_missing_path_param(self) -> None:
        doc = minimal_doc(
            path="/documents/{id}",
            responses={"200": {"$ref": "#/components/responses/Missing"}},
        )
        errors = vc.validate_doc("domain", "openapi.json", doc, json.dumps(doc))
        self.assertTrue(any("unresolved $ref" in e for e in errors))
        self.assertTrue(any("missing path parameter" in e for e in errors))

    def test_rejects_missing_json_response_schema(self) -> None:
        doc = minimal_doc(responses={"200": {"description": "OK", "content": {"application/json": {}}}})
        errors = vc.validate_doc("domain", "openapi.json", doc, json.dumps(doc))
        self.assertTrue(any("missing schema" in e for e in errors))

    def test_rejects_secrets_and_nonsynthetic_emails(self) -> None:
        fake_key = "ghp_" + ("A1b2C3d4" * 5)
        fake_email = "realperson@company-prod.io"
        errors = vc.check_secrets("fixture.json", f'{{"token":"{fake_key}","email":"{fake_email}"}}')
        self.assertTrue(any("github-token" in e for e in errors))
        self.assertTrue(any("non-synthetic email" in e for e in errors))

    def test_allows_synthetic_example_email(self) -> None:
        errors = vc.check_secrets("fixture.json", '{"email":"demo@example.invalid"}')
        self.assertEqual(errors, [])

    def test_detects_breaking_changes(self) -> None:
        old = minimal_doc(
            op_id="listItems",
            path="/items",
            parameters=[{"name": "q", "in": "query", "required": False, "schema": {"type": "string"}}],
            responses={
                "200": {"description": "OK", "content": {"application/json": {"schema": {"type": "object"}}}},
                "201": {"description": "Created", "content": {"application/json": {"schema": {"type": "object"}}}},
            },
        )
        # Case 1: removed operation
        removed = minimal_doc(op_id="otherOp", path="/other")
        self.assertTrue(any("removed operation" in e for e in vc.check_breaking_changes({"d": old}, {"d": removed})))

        # Case 2: renamed operationId, removed 201, newly required query param, newly required body
        changed = minimal_doc(
            op_id="listItemsV2",
            path="/items",
            parameters=[{"name": "q", "in": "query", "required": True, "schema": {"type": "string"}}],
            request_body={"required": True, "content": {"application/json": {"schema": {"type": "object"}}}},
            responses={"200": {"description": "OK", "content": {"application/json": {"schema": {"type": "object"}}}}},
        )
        errs = vc.check_breaking_changes({"d": old}, {"d": changed})
        self.assertTrue(any("operationId changed" in e for e in errs))
        self.assertTrue(any("removed 2xx response 201" in e for e in errs))
        self.assertTrue(any("newly required query parameter 'q'" in e for e in errs))
        self.assertTrue(any("requestBody became required" in e for e in errs))

    def test_detects_undocumented_server_route_and_stale_catalog(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            router = root / "apps/server/src/app/createApp.ts"
            router.parent.mkdir(parents=True, exist_ok=True)
            router.write_text("app.get('/api/v1/health/live', () => {});", encoding="utf-8")
            catalog = {
                "schemaVersion": 1,
                "statuses": {s: {"interactive": False} for s in vc.VALID_STATUSES},
                "operations": {
                    "staleOp": {"spec": "domain", "method": "GET", "path": "/api/v1/stale", "status": "planned"}
                },
            }
            errors = vc.check_catalog_and_routes(root, catalog, {}, {"domain"})
            self.assertTrue(any("stale entry staleOp" in e for e in errors))
            self.assertTrue(any("undocumented server route /api/v1/health/live" in e for e in errors))


if __name__ == "__main__":
    unittest.main()
