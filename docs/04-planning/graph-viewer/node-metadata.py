"""Project only explicit revision and text directly below a node's source heading."""
import json
import re
import sys
from pathlib import Path

graph = json.loads(Path(sys.argv[1]).read_text())
result = {}
for node in graph["nodes"]:
    source = Path(node["path"]).read_text()
    entry = {}
    revision = re.search(r"^- (?:Version|Revision):\s*(v?\d+(?:\.\d+)+)\b", source, re.M)
    if revision:
        entry["revision"] = revision[1]
    anchor = node.get("anchor")
    if anchor:
        marker = re.search(r'<a\s+id=["\']' + re.escape(anchor) + r'["\'][^>]*>\s*</a>', source)
        if marker:
            lines = source[marker.end():].splitlines()
            heading_seen = False
            for line in lines:
                line = line.strip()
                if not line:
                    continue
                if line.startswith("#"):
                    if heading_seen:
                        break
                    heading_seen = True
                    continue
                if not heading_seen or line.startswith(("<", "|", "-", "*", "`", ">")):
                    break
                entry["description"] = line[:280] + ("…" if len(line) > 280 else "")
                break
    if entry:
        result[node["id"]] = entry
Path(sys.argv[2]).write_text(json.dumps(result, sort_keys=True) + "\n")
