# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import ast
from pathlib import Path

CUSTOMIZATION_FILE = (
    Path(__file__).resolve().parent.parent / "src" / "orbitnext" / "mcp" / "customization.py"
)


def _extract_constant_set(name: str) -> set[str]:
    tree = ast.parse(CUSTOMIZATION_FILE.read_text(encoding="utf-8"))
    for node in tree.body:
        if isinstance(node, ast.Assign):
            for target in node.targets:
                if isinstance(target, ast.Name) and target.id == name:
                    return ast.literal_eval(node.value)
    raise AssertionError(f"Constant {name} not found in customization.py")


def test_critical_system_doctypes_are_protected():
    protected = _extract_constant_set("PROTECTED_DOCTYPES")
    for critical in {
        "User",
        "Role",
        "Has Role",
        "GL Entry",
        "Stock Ledger Entry",
        "MCP Subscription",
        "MCP Audit Log",
        "System Settings",
    }:
        assert critical in protected, f"{critical} must be protected from MCP customization"


def test_allowed_fieldtypes_exclude_code_injection_types():
    allowed = _extract_constant_set("ALLOWED_FIELDTYPES")
    for dangerous in {"Code", "HTML", "HTML Editor", "Password"}:
        assert dangerous not in allowed, f"Dangerous fieldtype {dangerous} must not be allowed"


def test_no_init_py_files_in_repo():
    repo_root = Path(__file__).resolve().parent.parent
    init_files = [
        p
        for p in repo_root.rglob("__init__.py")
        if ".git" not in p.parts and ".venv" not in p.parts
    ]
    assert init_files == [], f"Unexpected __init__.py files found: {init_files}"
