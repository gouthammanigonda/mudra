"""Validate static fixture payloads against the existing OpenAPI documents (CI venv)."""
import json
from pathlib import Path

import yaml
from jsonschema import Draft202012Validator, FormatChecker, RefResolver

root = Path(__file__).resolve().parents[2]
specs = root / "docs/03-architecture"
fixtures = json.loads((Path(__file__).parent / "fixtures.json").read_text())
domain = json.loads((specs / "openapi.json").read_text())
auth = json.loads((specs / "auth-core.openapi.json").read_text())
config = yaml.safe_load((specs / "runtime-configuration.openapi.yaml").read_text())

def validate(spec, path, fixture, response="200", method="get"):
    response_object = spec["paths"][path][method]["responses"][response]
    if "$ref" in response_object:
        response_object = spec["components"]["responses"][response_object["$ref"].split("/")[-1]]
    schema = response_object["content"]["application/json"]["schema"]
    Draft202012Validator(
        schema, resolver=RefResolver.from_schema(spec), format_checker=FormatChecker()
    ).validate(fixture)

for path, key in [
    ("/me", "profile"),
    ("/dashboard", "dashboard"),
    ("/documents", "list"),
    ("/documents/{id}", "detail"),
    ("/documents/{id}/draft", "draft"),
]:
    validate(domain, path, fixtures[key])
validate(auth, "/get-session", fixtures["session"])
validate(auth, "/get-session", {"data": None})
validate(config, "/api/v1/config/limits", fixtures["limits"])
validate(domain, "/dashboard", {"data": {"drafts": 0, "active": 0, "completed": 0, "actionRequired": 0, "recent": []}})
validate(domain, "/documents", {"data": [], "meta": {"page": 1, "pageSize": 10, "total": 0}})
for path, method, status, key in [
    ("/documents/uploads", "post", "201", "upload"),
    ("/documents/{id}/uploads", "post", "201", "appendUpload"),
    ("/documents/{id}/draft", "put", "200", "draftUpdate"),
    ("/documents/{id}/files/order", "put", "200", "revisionResult"),
    ("/documents/{id}/files/{fileId}", "delete", "200", "revisionResult"),
    ("/documents/{id}", "delete", "202", "deleteDraft"),
]:
    validate(domain, path, fixtures[key], status, method)
    validate(domain, path, fixtures["uploadConflict" if method == "post" else "conflict"], "409", method)
    validate(domain, path, fixtures["validation"], "422", method)
print("API_MOCK_FIXTURE_CONTRACT_PASS")
