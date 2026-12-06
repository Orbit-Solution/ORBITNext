# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import frappe


def supported_fields(doctype: str, fields: dict) -> dict:
    """Return only fields that exist on the target Frappe DocType."""
    meta = frappe.get_meta(doctype)
    return {
        fieldname: value
        for fieldname, value in fields.items()
        if meta.has_field(fieldname)
    }
