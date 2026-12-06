"""Apply compact chrome to pinned generated HTML without changing SVG geometry."""
from pathlib import Path
import sys

style = """<style id="mudra-compact-chrome">
html:not([data-embed="true"]) .header {margin-bottom: .65rem;}
html:not([data-embed="true"]) .header h1 {font-size: 1.125rem; line-height: 1.4;}
html:not([data-embed="true"]) .header-row {gap: .5rem;}
html:not([data-embed="true"]) .cards {gap: .5rem; margin-top: .65rem;}
html:not([data-embed="true"]) .card {padding: .65rem;}
html:not([data-embed="true"]) .card-header {margin-bottom: .35rem;}
html:not([data-embed="true"]) .card h3 {font-size: .875rem;}
html:not([data-embed="true"]) .card ul {font-size: .8125rem; line-height: 1.5;}
</style>"""
for path in Path(sys.argv[1]).glob("*.architecture.html"):
    html = path.read_text()
    if html.count("</head>") != 1 or 'name="generator" content="archify 3.3.5"' not in html:
        raise ValueError(f"Unexpected Archify output: {path}")
    path.write_text(html.replace("</head>", style + "\n</head>", 1))
