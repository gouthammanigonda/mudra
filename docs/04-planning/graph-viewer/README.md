# Mudra graph explorer

DOC-003 v0.2, GRAPH-01–07. The source of graph declarations is Markdown. Generate and validate from the repository root:

    python3 scripts/generate_graph.py
    python3 scripts/generate_graph.py --check
    python3 scripts/test_graph.py
    python3 scripts/validate_graph.py

To browse locally, run `python3 -m http.server 8000 --bind 127.0.0.1` from the repository root and open http://127.0.0.1:8000/docs/04-planning/graph-viewer/ . Install the pinned Cytoscape distribution as described below. Do not use file:// because browsers restrict local fetch.

Hosted: in repository Settings > Pages, choose GitHub Actions as the source if not already configured. The publish workflow validates the graph and deploys only the viewer files, public graph/status/revision JSON, pinned renderer assets and generated diagrams. It runs on public main pushes and manual dispatch. The expected address is https://gouthammanigonda.github.io/mudra/ after successful deployment. No application deployment is implied. If Pages is unavailable, use the local viewer. Never add sensitive information to graph titles or public documentation.

Impact mode is an undirected traversal of explicitly declared relationships to the selected depth; it is not a guarantee of all affected records. Use the inspector to distinguish direction and edge type. Node positions are presentation only. The accessible record list provides keyboard navigation independent of canvas.

## Hybrid viewer (GRAPH-08–10)
Cytoscape.js 3.35.0 is a documentation-only pinned candidate; install locally into a temporary directory with `npm install --prefix /tmp/mudra-graph-deps --ignore-scripts --no-save cytoscape@3.35.0`, then copy its dist/cytoscape.min.js into graph-viewer/vendor/ (untracked local asset). The Pages build stages the asset and license independently of application dependencies. Archify source is pinned to fb0725dfe2e5d9d43155c09e78d1cc6f4ab2ac0f (3.3.5); system.architecture.json is authored from DOC-013, not source-code runtime analysis. Rendering and browser verification are required before publishing. Default overview has only root and phase nodes; expand on demand. Dependency arrows point from dependent to prerequisite.

## Compact presentation
Owner requested compact text and denser UI on 2026-12-07 IST. Explorer chrome uses 11–13px labels, 16px heading, 30px desktop controls, larger touch targets and a viewport-height graph. Architecture index uses compact cards; generated Archify diagrams use compact surrounding chrome while retaining upstream diagram geometry. No product design-reference changes or graph semantic changes.

## Approved workspace revision (2026-12-07 IST)
Owner selected workspace and UI-01–05, UI-07–10, UI-14–15; Graphite default. Panel width sliders provide keyboard resizing; minimap pans on click. Focus direction is explicit. Grouped layout uses containment ancestors, not inferred dependencies. Status projection reads explicit canonical status lines only; unmatched records remain Unknown. Compact Archify chrome is applied after rendering and tested on the staged output. Browser validation pending. No application or canonical HTML changes.

## Node and edge refinement (DOC-003 v0.5)
GV-01–08 approved 2026-12-07 IST. Type-tinted nodes, separate status glyphs, curved Cytoscape edges with contextual labels, 250ms source-backed hover preview, temporary connection highlighting, grouped domain bounds and zoom-dependent labels. Source metadata is optional; omitted when not explicitly extractable. Existing inspector remains the keyboard/touch selection path. No graph semantic changes. CI and visual inspection pending.

## Publication CI reliability
Run #47712807241 stalled in Browser regression checks after graph generation, tests and validation succeeded. Live job logs were unavailable at investigation time; exact stalled statement is unverified. Browser waits are bounded (15s default, 30s navigation), diagnostic phase markers identify the last check, and the browser step/build have 6/15-minute limits. PR checks use a separate per-PR concurrency group; main Pages publication stays serialized. No assertions are removed and publication still requires successful browser verification. Existing runs keep their original workflow configuration and may need manual cancellation. Validation of this repair is pending CI.

Diagnostic run #47714488723 reached edge styling and zoom after passing pointer preview, then hit the browser-step time limit. The precise stalled operation is not yet confirmed. Follow-up coalesces viewport rendering outside synchronous Cytoscape event handlers, updates labels only when their detail level changes, and adds a two-minute process watchdog and separate edge/zoom diagnostics. Existing assertions remain; asynchronous viewport assertions wait for the actual state. Verification pending.
