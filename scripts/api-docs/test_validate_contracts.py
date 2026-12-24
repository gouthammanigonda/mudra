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
    components: dict | None = None,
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
    doc: dict = {
        "openapi": "3.1.0",
        "info": {"title": "Test API", "version": "1.0.0"},
        "servers": [{"url": "/api/v1"}],
        "paths": {path: {method: op}},
    }
    if components is not None:
        doc["components"] = components
    return doc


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

    def test_detects_breaking_operation_and_schema_changes(self) -> None:
        old = minimal_doc(
            op_id="updateItem",
            path="/items",
            method="post",
            parameters=[{"name": "q", "in": "query", "required": False, "schema": {"type": "string"}}],
            request_body={
                "required": False,
                "content": {
                    "application/json": {
                        "schema": {"$ref": "#/components/schemas/ItemReq"},
                    }
                },
            },
            responses={
                "200": {
                    "description": "OK",
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "required": ["id", "state"],
                                "properties": {
                                    "id": {"type": "string"},
                                    "state": {"type": "string", "enum": ["DRAFT", "SENT"]},
                                },
                            }
                        }
                    },
                },
                "201": {"description": "Created", "content": {"application/json": {"schema": {"type": "object"}}}},
            },
            components={
                "schemas": {
                    "ItemReq": {
                        "type": "object",
                        "required": ["name"],
                        "properties": {
                            "name": {"type": "string", "maxLength": 100},
                            "mode": {"type": "string", "enum": ["A", "B"]},
                        },
                    }
                }
            },
        )
        changed = minimal_doc(
            op_id="updateItemV2",
            path="/items",
            method="post",
            parameters=[{"name": "q", "in": "query", "required": True, "schema": {"type": "string"}}],
            request_body={
                "required": True,
                "content": {
                    "application/json": {
                        "schema": {"$ref": "#/components/schemas/ItemReq"},
                    }
                },
            },
            responses={
                "200": {
                    "description": "OK",
                    "content": {
                        "application/json": {
                            "schema": {
                                "type": "object",
                                "required": ["id"],
                                "properties": {
                                    "id": {"type": "integer"},
                                    "state": {"type": "string", "enum": ["DRAFT", "SENT", "ARCHIVED"]},
                                },
                            }
                        }
                    },
                }
            },
            components={
                "schemas": {
                    "ItemReq": {
                        "type": "object",
                        "required": ["name", "mode"],
                        "properties": {
                            "name": {"type": "string", "maxLength": 50},
                            "mode": {"type": "string", "enum": ["A"]},
                        },
                    }
                }
            },
        )
        errs = vc.check_breaking_changes({"d": old}, {"d": changed})
        for expected in (
            "operationId changed",
            "removed 2xx response 201",
            "newly required query parameter 'q'",
            "requestBody became required",
            "newly required request property 'mode'",
            "tightened maxLength 100 -> 50",
            "narrowed request enum values",
            "broadened/changed response type ['string'] -> ['integer']",
            "response property 'state' is no longer required",
            "expanded/changed response enum values",
        ):
            self.assertTrue(any(expected in e for e in errs), f"Missing expected error: {expected} in {errs}")

    def test_detects_method_mismatch_undocumented_route_and_stale_catalog(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = pathlib.Path(tmp)
            app_file = root / "apps/server/src/app/createApp.ts"
            app_file.parent.mkdir(parents=True, exist_ok=True)
            app_file.write_text("app.post('/api/v1/health/live', () => {});", encoding="utf-8")
            # Test just createApp.ts extraction directly + catalog mismatch
            catalog = {
                "schemaVersion": 1,
                "statuses": {s: {"interactive": False} for s in vc.VALID_STATUSES},
                "operations": {
                    "staleOp": {"spec": "domain", "method": "GET", "path": "/api/v1/stale", "status": "planned"},
                    "getHealthLive": {"spec": "domain", "method": "GET", "path": "/api/v1/health/live", "status": "mounted-dev", "source": "apps/server/src/app/createApp.ts"},
                },
            }
            orig_sources = vc.SERVER_METHOD_ROUTE_SOURCES
            try:
                vc.SERVER_METHOD_ROUTE_SOURCES = (("apps/server/src/app/createApp.ts", "express-direct", None),)
                errors = vc.check_catalog_and_routes(root, catalog, {}, {"domain"})
            finally:
                vc.SERVER_METHOD_ROUTE_SOURCES = orig_sources
            self.assertTrue(any("stale entry staleOp" in e for e in errors))
            self.assertTrue(any("undocumented server route POST /api/v1/health/live" in e for e in errors))


if __name__ == "__main__":
    unittest.main()
