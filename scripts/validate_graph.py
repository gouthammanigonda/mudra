import json, re
from generate_graph import generate
from pathlib import Path
from graphlib import TopologicalSorter
root = Path(__file__).resolve().parents[1]
g = json.loads((root/'docs/04-planning/graph.json').read_text())
assert g == generate(root), 'Generated graph differs from declarations'
ids = [n['id'] for n in g['nodes']]
assert len(ids) == len(set(ids)), 'Duplicate IDs'
parents = {}
for e in g['edges']:
    assert e['from'] in ids and e['to'] in ids, e
    if e['type'] == 'contains':
        assert e['to'] not in parents, e
        parents[e['to']] = e['from']
for kind in ('contains','depends_on'):
    t = TopologicalSorter()
    for n in ids: t.add(n)
    for e in g['edges']:
        if e['type'] == kind: t.add(e['from'],e['to'])
    tuple(t.static_order())
for n in g['nodes']:
    p = root/n['path']
    assert p.is_file(), p
    if n.get('anchor'): assert f'id="{n["anchor"]}"' in p.read_text(), n
from markdown_paths import tracked_markdown
for p in tracked_markdown(root):
    for link in re.findall(r'\]\(([^)]+)\)',p.read_text()):
        if '://' in link or link.startswith('#'): continue
        assert (p.parent/link.split('#')[0]).exists(), (p,link)
print(f'PASS: {len(ids)} nodes, {len(g["edges"])} edges; IDs, endpoints, hierarchy, cycles, paths, anchors and local Markdown links.')
