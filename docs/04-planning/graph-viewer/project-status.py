"""Project explicit status lines; never infer progress from relationships."""
import json
import re
import sys
from pathlib import Path

source, graph, output = map(Path, sys.argv[1:])
ids = {n["id"] for n in json.loads(graph.read_text())["nodes"]}
status = {}
for line in source.read_text().splitlines():
    match = re.match(r"^- ((?:PHASE|WP)-\d+): (Done(?: for contract direction)?|In progress|Blocked|Pending)\b", line, re.I)
    if match and match[1] in ids:
        state = match[2].lower()
        status[match[1]] = {"done":"Done","done for contract direction":"Direction only","in progress":"In progress","blocked":"Blocked","pending":"Pending"}[state]
    if line.startswith("- Phase: "):
        current = re.search(r"PHASE-\d+", line)
        if current and current[0] in ids:
            status[current[0]] = "In progress"
        for wp, state in re.findall(r"(WP-\d+) (complete|in progress)\b", line):
            if wp in ids:
                status[wp] = "Done" if state == "complete" else "In progress"
Path(output).write_text(json.dumps(status, sort_keys=True) + "\n")
