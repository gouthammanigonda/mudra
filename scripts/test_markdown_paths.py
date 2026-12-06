import subprocess
import tempfile
import unittest
from pathlib import Path

from markdown_paths import tracked_markdown


class MarkdownPathsTest(unittest.TestCase):
    def test_tracked_project_docs_only(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            subprocess.run(["git", "init", "-q", str(root)], check=True)
            for name in ["README.md", "docs/guide.md", "node_modules/vendor/Readme.md"]:
                p = root / name
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text("[missing](Contributing.md)")
            subprocess.run(["git", "add", "README.md", "docs/guide.md"], cwd=root, check=True)
            self.assertEqual(
                {p.relative_to(root).as_posix() for p in tracked_markdown(root)},
                {"README.md", "docs/guide.md"},
            )


if __name__ == "__main__":
    unittest.main()
