# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import json
import re

import frappe
from frappe.utils import get_url_to_form

from orbitnext.mcp.entitlements import mcp_tool

PROTECTED_DOCTYPES = {
    "User",
    "Role",
    "Has Role",
    "DocType",
    "GL Entry",
    "Stock Ledger Entry",
    "MCP Subscription",
    "MCP Audit Log",
    "OAuth Client",
    "OAuth Bearer Token",
    "System Settings",
}

ALLOWED_FIELDTYPES = {
    "Data",
    "Int",
    "Float",
    "Currency",
    "Date",
    "Datetime",
    "Select",
    "Small Text",
    "Text",
    "Check",
    "Link",
    "Section Break",
    "Column Break",
}

ALLOWED_CHART_TYPES = {"Count", "Sum", "Average", "Group By"}
ALLOWED_VISUAL_TYPES = {"Line", "Bar", "Percentage", "Pie", "Donut"}
ALLOWED_TIMESPANS = {"Last Week", "Last Month", "Last Quarter", "Last Year"}
ALLOWED_INTERVALS = {"Daily", "Weekly", "Monthly", "Quarterly", "Yearly"}


def _validate_target_doctype(doctype: str) -> None:
    if not doctype or doctype in PROTECTED_DOCTYPES:
        frappe.throw(
            f"Customization of protected DocType '{doctype}' is blocked via MCP.",
            frappe.PermissionError,
        )
    if not frappe.db.exists("DocType", doctype):
        frappe.throw(f"DocType '{doctype}' does not exist.", frappe.ValidationError)


def _normalize_custom_fieldname(fieldname: str) -> str:
    clean = re.sub(r"[^a-z0-9_]", "_", (fieldname or "").strip().lower()).strip("_")
    if not clean:
        frappe.throw("A valid fieldname is required.", frappe.ValidationError)
    if not clean.startswith("custom_"):
        clean = f"custom_{clean}"
    return clean


@frappe.whitelist()
@mcp_tool("get_doctype_schema", scope="read")
def get_doctype_schema(doctype: str) -> dict:
    """Return fields and metadata of an ERPNext DocType for safe customization planning."""
    if not frappe.db.exists("DocType", doctype):
        frappe.throw(f"DocType '{doctype}' does not exist.", frappe.ValidationError)
    if not frappe.has_permission(doctype, "read"):
        frappe.throw(f"You do not have permission to inspect {doctype}.", frappe.PermissionError)

    meta = frappe.get_meta(doctype)
    fields = [
        {
            "fieldname": df.fieldname,
            "label": df.label,
            "fieldtype": df.fieldtype,
            "options": df.options,
            "reqd": bool(df.reqd),
        }
        for df in meta.fields
        if df.fieldname
    ]
    return {
        "doctype": doctype,
        "module": meta.module,
        "is_submittable": bool(meta.is_submittable),
        "field_count": len(fields),
        "fields": fields[:120],
    }


@frappe.whitelist()
@mcp_tool("list_custom_fields", scope="read")
def list_custom_fields(doctype: str | None = None, limit: int = 50) -> dict:
    """List existing Custom Fields, optionally filtered by target DocType."""
    if not frappe.has_permission("Custom Field", "read"):
        frappe.throw("You do not have permission to read Custom Fields.", frappe.PermissionError)

    limit = max(1, min(int(limit or 50), 100))
    filters = {"dt": doctype} if doctype else {}
    rows = frappe.get_list(
        "Custom Field",
        filters=filters,
        fields=["name", "dt", "fieldname", "label", "fieldtype", "insert_after", "reqd"],
        order_by="modified desc",
        limit_page_length=limit,
    )
    return {"count": len(rows), "custom_fields": rows}


@frappe.whitelist()
@mcp_tool("add_custom_field", scope="customize")
def add_custom_field(
    doctype: str,
    fieldname: str,
    label: str,
    fieldtype: str = "Data",
    insert_after: str | None = None,
    options: str | None = None,
    reqd: bool | int = False,
    dry_run: bool | int = False,
) -> dict:
    """Safely add a custom_* field to an allowed ERPNext DocType (supports dry_run preview)."""
    _validate_target_doctype(doctype)
    if not frappe.has_permission("Custom Field", "create"):
        frappe.throw("You do not have permission to create Custom Fields.", frappe.PermissionError)

    if fieldtype not in ALLOWED_FIELDTYPES:
        allowed = ", ".join(sorted(ALLOWED_FIELDTYPES))
        frappe.throw(
            f"Unsupported fieldtype '{fieldtype}'. Allowed: {allowed}",
            frappe.ValidationError,
        )

    safe_fieldname = _normalize_custom_fieldname(fieldname)
    if fieldtype in {"Select", "Link"} and not options:
        frappe.throw(
            f"Fieldtype '{fieldtype}' requires 'options' (newline-separated choices or DocType).",
            frappe.ValidationError,
        )

    payload = {
        "doctype": "Custom Field",
        "dt": doctype,
        "fieldname": safe_fieldname,
        "label": label.strip(),
        "fieldtype": fieldtype,
        "insert_after": insert_after or "",
        "options": options or "",
        "reqd": 1 if reqd else 0,
    }

    if dry_run:
        return {
            "dry_run": True,
            "status": "Preview",
            "planned_custom_field": payload,
            "message": "Dry run succeeded. Re-run with dry_run=false to apply this Custom Field.",
        }

    if frappe.db.exists("Custom Field", {"dt": doctype, "fieldname": safe_fieldname}):
        frappe.throw(
            f"Custom Field '{safe_fieldname}' already exists on '{doctype}'.",
            frappe.DuplicateEntryError,
        )

    doc = frappe.get_doc(payload)
    doc.insert()
    frappe.db.commit()

    return {
        "doctype": "Custom Field",
        "name": doc.name,
        "target_doctype": doctype,
        "fieldname": safe_fieldname,
        "label": doc.label,
        "fieldtype": doc.fieldtype,
        "url": get_url_to_form("Custom Field", doc.name),
    }


@frappe.whitelist()
@mcp_tool("create_dashboard_chart", scope="customize")
def create_dashboard_chart(
    chart_name: str,
    document_type: str,
    based_on: str = "creation",
    chart_type: str = "Count",
    timespan: str = "Last Month",
    time_interval: str = "Weekly",
    visual_type: str = "Line",
    value_based_on: str | None = None,
    dry_run: bool | int = False,
) -> dict:
    """Create a live ERPNext Dashboard Chart for business KPI visualization."""
    _validate_target_doctype(document_type)
    if not frappe.has_permission("Dashboard Chart", "create"):
        frappe.throw(
            "You do not have permission to create Dashboard Charts.", frappe.PermissionError
        )

    if chart_type not in ALLOWED_CHART_TYPES:
        frappe.throw(f"Invalid chart_type '{chart_type}'.", frappe.ValidationError)
    if visual_type not in ALLOWED_VISUAL_TYPES:
        frappe.throw(f"Invalid visual_type '{visual_type}'.", frappe.ValidationError)
    if timespan not in ALLOWED_TIMESPANS:
        frappe.throw(f"Invalid timespan '{timespan}'.", frappe.ValidationError)
    if time_interval not in ALLOWED_INTERVALS:
        frappe.throw(f"Invalid time_interval '{time_interval}'.", frappe.ValidationError)

    payload = {
        "doctype": "Dashboard Chart",
        "chart_name": chart_name.strip(),
        "document_type": document_type,
        "based_on": based_on,
        "chart_type": chart_type,
        "timespan": timespan,
        "time_interval": time_interval,
        "type": visual_type,
        "is_public": 1,
        "timeseries": 1,
        "filters_json": "[]",
    }
    if value_based_on:
        payload["value_based_on"] = value_based_on

    if dry_run:
        return {
            "dry_run": True,
            "status": "Preview",
            "planned_chart": payload,
        }

    doc = frappe.get_doc(payload)
    doc.insert()
    frappe.db.commit()

    return {
        "doctype": "Dashboard Chart",
        "name": doc.name,
        "chart_name": doc.chart_name,
        "document_type": doc.document_type,
        "url": get_url_to_form("Dashboard Chart", doc.name),
    }


@frappe.whitelist()
@mcp_tool("create_number_card", scope="customize")
def create_number_card(
    label: str,
    document_type: str,
    function: str = "Count",
    aggregate_function_based_on: str | None = None,
    filters_json: str | list = "[]",
    dry_run: bool | int = False,
) -> dict:
    """Create a live KPI Number Card for OrbitNext business dashboards."""
    _validate_target_doctype(document_type)
    if not frappe.has_permission("Number Card", "create"):
        frappe.throw("You do not have permission to create Number Cards.", frappe.PermissionError)

    if function not in {"Count", "Sum", "Average", "Minimum", "Maximum"}:
        frappe.throw(f"Invalid function '{function}'.", frappe.ValidationError)

    filters_str = filters_json if isinstance(filters_json, str) else json.dumps(filters_json)
    payload = {
        "doctype": "Number Card",
        "label": label.strip(),
        "document_type": document_type,
        "type": "Document Type",
        "function": function,
        "is_public": 1,
        "show_percentage_stats": 1,
        "stats_time_interval": "Monthly",
        "filters_json": filters_str,
    }
    if aggregate_function_based_on:
        payload["aggregate_function_based_on"] = aggregate_function_based_on

    if dry_run:
        return {"dry_run": True, "status": "Preview", "planned_number_card": payload}

    doc = frappe.get_doc(payload)
    doc.insert()
    frappe.db.commit()

    return {
        "doctype": "Number Card",
        "name": doc.name,
        "label": doc.label,
        "document_type": doc.document_type,
        "url": get_url_to_form("Number Card", doc.name),
    }


@frappe.whitelist()
@mcp_tool("create_approval_workflow", scope="customize")
def create_approval_workflow(
    workflow_name: str,
    document_type: str,
    approver_role: str = "Accounts Manager",
    condition: str | None = None,
    dry_run: bool | int = True,
) -> dict:
    """Create a Draft -> Pending Approval -> Approved/Rejected Workflow (dry_run default)."""
    _validate_target_doctype(document_type)
    if not frappe.has_permission("Workflow", "create"):
        frappe.throw("You do not have permission to create Workflows.", frappe.PermissionError)

    if not frappe.db.exists("Role", approver_role):
        frappe.throw(f"Role '{approver_role}' does not exist.", frappe.ValidationError)

    states = [
        {"state": "Draft", "doc_status": "0", "allow_edit": "All"},
        {"state": "Pending Approval", "doc_status": "0", "allow_edit": approver_role},
        {"state": "Approved", "doc_status": "1", "allow_edit": approver_role},
        {"state": "Rejected", "doc_status": "0", "allow_edit": approver_role},
    ]
    transitions = [
        {
            "state": "Draft",
            "action": "Submit for Approval",
            "next_state": "Pending Approval",
            "allowed": "All",
            "condition": condition or "",
        },
        {
            "state": "Pending Approval",
            "action": "Approve",
            "next_state": "Approved",
            "allowed": approver_role,
        },
        {
            "state": "Pending Approval",
            "action": "Reject",
            "next_state": "Rejected",
            "allowed": approver_role,
        },
    ]

    if dry_run:
        return {
            "dry_run": True,
            "status": "Preview",
            "workflow_name": workflow_name,
            "document_type": document_type,
            "approver_role": approver_role,
            "states": states,
            "transitions": transitions,
            "message": (
                "Preview generated (not yet saved). Review states & transitions, "
                "then re-run with dry_run=false to create the Workflow."
            ),
        }

    # Ensure required Workflow State & Workflow Action Master records exist
    for st in states:
        if not frappe.db.exists("Workflow State", st["state"]):
            frappe.get_doc(
                {"doctype": "Workflow State", "workflow_state_name": st["state"]}
            ).insert(ignore_permissions=True)
    for tr in transitions:
        if not frappe.db.exists("Workflow Action Master", tr["action"]):
            frappe.get_doc(
                {"doctype": "Workflow Action Master", "workflow_action_name": tr["action"]}
            ).insert(ignore_permissions=True)

    doc = frappe.get_doc(
        {
            "doctype": "Workflow",
            "workflow_name": workflow_name.strip(),
            "document_type": document_type,
            "is_active": 0,  # Created inactive so an admin reviews & activates safely
            "send_email_alert": 0,
            "workflow_state_field": "workflow_state",
            "states": states,
            "transitions": transitions,
        }
    )
    doc.insert()
    frappe.db.commit()

    return {
        "doctype": "Workflow",
        "name": doc.name,
        "document_type": doc.document_type,
        "is_active": False,
        "message": "Workflow created in inactive mode. Review and activate it in OrbitNext.",
        "url": get_url_to_form("Workflow", doc.name),
    }
