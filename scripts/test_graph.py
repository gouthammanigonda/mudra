"""Regression tests for explicit graph extraction and validation."""
import json
import tempfile
import unittest
from pathlib import Path
from graphlib import CycleError
from generate_graph import generate


class GraphTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        (self.root / "docs").mkdir()
        self.root_node = {"id": "PLAN-000", "type": "plan", "title": "Root", "edges": [{"to": "TASK-001", "type": "contains"}]}
        self.task = {"id": "TASK-001", "type": "task", "title": "Task", "edges": []}

    def write(self, records):
        (self.root / "docs" / "sample.md").write_text("<!-- mudra-graph\n" + json.dumps(records) + "\n-->\n", encoding="utf-8")

    def test_extract_and_add_node(self):
        self.write([self.root_node, self.task])
        self.assertEqual(len(generate(self.root)["nodes"]), 2)
        self.task["edges"].append({"to": "TEST-001", "type": "contains"})
        self.write([self.root_node, self.task, {"id": "TEST-001", "type": "test", "title": "Test", "edges": [{"to": "TASK-001", "type": "verifies"}]}])
        result = generate(self.root)
        self.assertEqual((len(result["nodes"]), len(result["edges"])), (3, 3))
        self.assertEqual(result, generate(self.root))

    def test_duplicate_node(self):
        self.write([self.root_node, self.task, self.task])
        with self.assertRaises(ValueError):
            generate(self.root)

    def test_invalid_edge(self):
        for edge in [{"to": "ABSENT-001", "type": "relates_to"}, {"to": "PLAN-000", "type": "unknown"}, {"to": "TASK-001", "type": "relates_to"}]:
            self.task["edges"] = [edge]
            self.write([self.root_node, self.task])
            with self.assertRaises(ValueError):
                generate(self.root)

    def test_duplicate_edge(self):
        self.root_node["edges"] *= 2
        self.write([self.root_node, self.task])
        with self.assertRaises(ValueError):
            generate(self.root)

    def test_missing_parent(self):
        self.root_node["edges"] = []
        self.write([self.root_node, self.task])
        with self.assertRaises(ValueError):
            generate(self.root)

    def test_cycle(self):
        self.root_node["edges"].append({"to": "TASK-001", "type": "depends_on"})
        self.task["edges"] = [{"to": "PLAN-000", "type": "depends_on"}]
        self.write([self.root_node, self.task])
        with self.assertRaises(CycleError):
            generate(self.root)

    def test_anchor(self):
        self.task["anchor"] = "missing"
        self.write([self.root_node, self.task])
        with self.assertRaises(ValueError):
            generate(self.root)

    def test_malformed(self):
        (self.root / "docs" / "sample.md").write_text("<!-- mudra-graph\n[]", encoding="utf-8")
        with self.assertRaises(ValueError):
            generate(self.root)


if __name__ == "__main__":
    unittest.main()
