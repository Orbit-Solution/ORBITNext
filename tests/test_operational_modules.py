# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import re
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
SERVER_FILE = REPO_ROOT / "mcp_server" / "server.py"
MCP_APP_DIR = REPO_ROOT / "src" / "orbitnext" / "mcp"

ALL_11_MODULES = {
    "inventory",
    "sales_pos",
    "accounting",
    "crm",
    "hr",
    "procurement",
    "manufacturing",
    "projects",
    "analytics",
    "workflow",
    "customization",
}


def test_all_11_erp_modules_registered_in_mcp_server():
    source = SERVER_FILE.read_text(encoding="utf-8")
    found = set(re.findall(r'module_key="([a-z_]+)"', source))
    missing = ALL_11_MODULES - found
    assert not missing, f"Missing MCP module coverage in server.py: {missing}"


def test_safe_mode_no_submit_cancel_or_delete_in_mcp_tools():
    forbidden = (".submit(", ".cancel(", "frappe.delete_doc(")
    for py_file in sorted(MCP_APP_DIR.glob("*.py")):
        content = py_file.read_text(encoding="utf-8")
        for call in forbidden:
            assert call not in content, f"Unsafe call {call} found in {py_file.name}"
