# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import json

import frappe
from frappe.utils import add_days, flt, get_url_to_form, today

from orbitnext.mcp.entitlements import _resolve_company, mcp_tool


@frappe.whitelist()
@mcp_tool("check_stock_balance", scope="read")
def check_stock_balance(
    item_code: str | None = None,
    warehouse: str | None = None,
    low_stock_only: bool | int = False,
    limit: int = 30,
) -> dict:
    """Check current stock quantities across warehouses, optionally filtering low stock."""
    if not frappe.has_permission("Bin", "read"):
        frappe.throw("You do not have permission to view stock balances.", frappe.PermissionError)

    limit = max(1, min(int(limit or 30), 100))
    filters = {}
    if item_code:
        filters["item_code"] = item_code
    if warehouse:
        filters["warehouse"] = warehouse

    bins = frappe.get_list(
        "Bin",
        filters=filters,
        fields=[
            "item_code",
            "warehouse",
            "actual_qty",
            "reserved_qty",
            "projected_qty",
            "valuation_rate",
        ],
        order_by="actual_qty asc" if low_stock_only else "item_code asc",
        limit_page_length=limit,
    )

    results = []
    for b in bins:
        if low_stock_only and flt(b.projected_qty) > 10:
            continue
        results.append(
            {
                "item_code": b.item_code,
                "warehouse": b.warehouse,
                "actual_qty": round(flt(b.actual_qty), 3),
                "reserved_qty": round(flt(b.reserved_qty), 3),
                "projected_qty": round(flt(b.projected_qty), 3),
                "valuation_rate": round(flt(b.valuation_rate), 2),
            }
        )

    return {
        "count": len(results),
        "items": results,
    }


@frappe.whitelist()
@mcp_tool("create_draft_material_request", scope="draft")
def create_draft_material_request(
    items: list | str,
    material_request_type: str = "Purchase",
    schedule_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft (docstatus=0) Material Request for human review & submission."""
    if not frappe.has_permission("Material Request", "create"):
        frappe.throw(
            "You do not have permission to create Material Requests.", frappe.PermissionError
        )

    parsed_items = json.loads(items) if isinstance(items, str) else items
    if not isinstance(parsed_items, list) or not parsed_items:
        frappe.throw("At least one item is required.", frappe.ValidationError)

    target_date = schedule_date or add_days(today(), 7)
    target_company = _resolve_company(company)

    doc = frappe.get_doc(
        {
            "doctype": "Material Request",
            "material_request_type": material_request_type,
            "company": target_company,
            "schedule_date": target_date,
            "items": [
                {
                    "item_code": item.get("item_code"),
                    "qty": flt(item.get("qty", 1)),
                    "warehouse": item.get("warehouse"),
                    "schedule_date": item.get("schedule_date") or target_date,
                }
                for item in parsed_items
            ],
        }
    )
    doc.insert()
    frappe.db.commit()

    return {
        "doctype": "Material Request",
        "name": doc.name,
        "status": "Draft",
        "material_request_type": doc.material_request_type,
        "url": get_url_to_form("Material Request", doc.name),
    }
