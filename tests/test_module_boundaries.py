"""Keep the pipeline split honest (issue #21): each module does one job."""
import ast
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODULES = ["fetch", "clean", "write", "seasons", "metrics", "pipeline"]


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


def test_path_and_clock_names_are_read_through_their_module():
    """`from write import RAW_DIR` would freeze the path before a test patches it,
    and the test would then write into the real data/ folder."""
    patched = {"RAW_DIR", "CLEAN_DIR", "METRICS_DIR", "TEAMS_DIR", "CACHE_DIR", "_today"}
    bad = []
    for name in MODULES:
        tree = ast.parse((ROOT / f"{name}.py").read_text(encoding="utf-8"))
        for node in ast.walk(tree):
            if isinstance(node, ast.ImportFrom) and node.module in MODULES:
                bad += [f"{name}: from {node.module} import {a.name}"
                        for a in node.names if a.name in patched]
    assert bad == []


def test_pipeline_holds_no_file_paths():
    """Prose (docstring, --help text) may mention files; code may not name one."""
    tree = ast.parse((ROOT / "pipeline.py").read_text(encoding="utf-8"))
    names = [n.value for n in ast.walk(tree) if isinstance(n, ast.Constant)
             and isinstance(n.value, str) and re.fullmatch(r"[\w{}./-]*(\.csv|\.txt|data/.*)", n.value)]
    assert names == []
    assert "pathlib" not in _imports("pipeline")
