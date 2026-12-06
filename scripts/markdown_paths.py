"""Select repository-owned Markdown, not installed or generated dependencies."""
import subprocess
from pathlib import Path


def tracked_markdown(root: Path):
    paths = subprocess.check_output(
        ["git", "ls-files", "-z", "--", "*.md"], cwd=root
    ).decode("utf-8").split("\0")
    for name in paths:
        if name:
            yield root / name
