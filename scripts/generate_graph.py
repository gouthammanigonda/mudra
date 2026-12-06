"""Generate the graph from explicitly declared Markdown records (DOC-003 v0.2)."""
import argparse
import json
import re
from pathlib import Path
from graphlib import TopologicalSorter

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = "docs/04-planning/graph.json"
EDGE_TYPES = {"contains", "depends_on", "specifies", "implements", "verifies", "governs", "relates_to"}
NODE_TYPES = {"plan", "phase", "work_package", "document", "feature", "requirement", "screen", "flow", "decision", "task", "test", "api", "database", "component", "bug", "rule"}
BLOCK = re.compile(r"^<!-- mudra-graph\n(.*?)^-->[ \t]*$", re.M | re.S)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique_keys(pairs):
    obj = {}
    for key, value in pairs:
        require(key not in obj, f"Duplicate JSON key: {key}")
        obj[key] = value
    return obj


def generate(root):
    paths = sorted((root / "docs").rglob("*.md"))
    paths += [root / name for name in ("AGENTS.md", "README.md") if (root / name).is_file()]
    nodes, edges = [], []
    for path in paths:
        body = path.read_text(encoding="utf-8")
        matches = list(BLOCK.finditer(body))
        require(len(matches) == len(re.findall(r"^<!-- mudra-graph[ \t]*$", body, re.M)), f"Malformed declaration: {path}")
        for match in matches:
            records = json.loads(match.group(1), object_pairs_hook=unique_keys)
            require(isinstance(records, list), f"Expected array: {path}")
            for record in records:
                require(isinstance(record, dict) and {"id", "type", "title", "edges"} <= record.keys() <= {"id", "type", "title", "edges", "anchor"}, f"Invalid record: {path}")
                ident = record["id"]
                require(isinstance(ident, str) and re.fullmatch(r"[A-Z][A-Z0-9]*-[A-Z0-9]+(?:-[A-Z0-9]+)*", ident), f"Invalid ID: {ident}")
                require(record["type"] in NODE_TYPES, f"Invalid node type: {ident}")
                require(isinstance(record["title"], str) and record["title"].strip(), f"Missing title: {ident}")
                node = {"id": ident, "type": record["type"], "title": record["title"], "path": path.relative_to(root).as_posix()}
                if "anchor" in record:
                    anchor = record["anchor"]
                    require(isinstance(anchor, str) and anchor and f'id="{anchor}"' in body, f"Missing anchor: {ident}")
                    node["anchor"] = anchor
                nodes.append(node)
                require(isinstance(record["edges"], list), f"Invalid edges: {ident}")
                for edge in record["edges"]:
                    require(isinstance(edge, dict) and set(edge) == {"to", "type"} and isinstance(edge["to"], str) and edge["type"] in EDGE_TYPES, f"Invalid edge: {ident}")
                    edges.append({"from": ident, "to": edge["to"], "type": edge["type"]})
    ids = {n["id"] for n in nodes}
    require(len(ids) == len(nodes), "Duplicate node IDs")
    require("PLAN-000" in ids, "Missing root PLAN-000")
    keys = {(e["from"], e["to"], e["type"]) for e in edges}
    require(len(keys) == len(edges), "Duplicate edges")
    parents = {}
    for e in edges:
        a, b, kind = e["from"], e["to"], e["type"]
        require(a in ids and b in ids and a != b, f"Invalid endpoint/self edge: {e}")
        if kind == "contains":
            require(b not in parents, f"Multiple parents: {b}")
            parents[b] = a
    require(set(parents) == ids - {"PLAN-000"}, "Every non-root node needs exactly one containment parent")
    for kind in ("contains", "depends_on"):
        sorter = TopologicalSorter()
        for ident in ids:
            sorter.add(ident)
        for e in edges:
            if e["type"] == kind:
                sorter.add(e["from"], e["to"])
        tuple(sorter.static_order())
    return {"nodes": sorted(nodes, key=lambda n: n["id"]), "edges": sorted(edges, key=lambda e: (e["from"], e["to"], e["type"]))}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    graph = generate(ROOT)
    expected = json.dumps(graph, ensure_ascii=False, indent=2) + "\n"
    path = ROOT / OUTPUT
    if args.check:
        require(path.is_file() and path.read_text(encoding="utf-8") == expected, "Stale graph.json; run python3 scripts/generate_graph.py")
    else:
        path.write_text(expected, encoding="utf-8")
    print(f'PASS: {len(graph["nodes"])} nodes, {len(graph["edges"])} edges')


if __name__ == "__main__":
    main()
