"""Keep the pipeline split honest (issue #21): each module does one job."""
import ast
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODULES = [m for m in ["fetch", "clean", "write", "seasons", "metrics", "pipeline"]
           if (ROOT / f"{m}.py").exists()]


def _imports(name: str) -> set:
    tree = ast.parse((ROOT / f"{name}.py").read_text(encoding="utf-8"))
    found = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            found |= {a.name.split(".")[0] for a in node.names}
        elif isinstance(node, ast.ImportFrom) and node.module:
            found.add(node.module.split(".")[0])
    return found


def test_clean_has_no_network_or_file_paths():
    assert not _imports("clean") & {"requests", "pathlib", "os", "write", "fetch"}


def test_only_fetch_imports_requests():
    assert [m for m in MODULES if "requests" in _imports(m)] == ["fetch"]


def test_imports_point_one_way_into_pipeline():
    """Nothing but pipeline.py may import pipeline (no cycles)."""
    assert [m for m in MODULES if "pipeline" in _imports(m)] == []
