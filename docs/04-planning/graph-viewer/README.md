# Mudra graph explorer

DOC-003 v0.2, GRAPH-01–07. The source of graph declarations is Markdown. Generate and validate from the repository root:

    python3 scripts/generate_graph.py
    python3 scripts/generate_graph.py --check
    python3 scripts/test_graph.py
    python3 scripts/validate_graph.py

To browse locally, run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root and open http://127.0.0.1:8000/docs/04-planning/graph-viewer/ . No external packages are required. Do not use file:// because browsers restrict local fetch.

Hosted: in repository Settings > Pages, choose GitHub Actions as the source if not already configured. The publish workflow validates the graph and deploys only the three viewer files, graph.json and revision.json. It runs on public main pushes and manual dispatch. The expected address is https://gouthammanigonda.github.io/mudra/ after successful deployment. No application deployment is implied. If Pages is unavailable, use the local viewer. Never add sensitive information to graph titles or public documentation.

Impact mode is an undirected traversal of explicitly declared relationships to the selected depth; it is not a guarantee of all affected records. Use the inspector to distinguish direction and edge type. Node positions are presentation only. The accessible record list provides keyboard navigation independent of canvas.
