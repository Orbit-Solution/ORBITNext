# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import json

import frappe
from frappe.utils import add_days, flt, get_url_to_form, today

from orbitnext.mcp.entitlements import _resolve_company, mcp_tool

# --- Sales & POS ---


@frappe.whitelist()
@mcp_tool("list_sales_orders", scope="read")
def list_sales_orders(
    company: str | None = None,
    status: str | None = None,
    limit: int = 20,
) -> dict:
    """List Sales Orders visible to the authenticated user."""
    if not frappe.has_permission("Sales Order", "read"):
        frappe.throw("You do not have permission to read Sales Orders.", frappe.PermissionError)

    limit = max(1, min(int(limit or 20), 100))
    filters: dict = {}
    target_company = _resolve_company(company)
    if target_company:
        filters["company"] = target_company
    if status:
        filters["status"] = status

    rows = frappe.get_list(
        "Sales Order",
        filters=filters,
        fields=[
            "name",
            "customer",
            "transaction_date",
            "delivery_date",
            "status",
            "currency",
            "grand_total",
        ],
        order_by="transaction_date desc",
        limit_page_length=limit,
    )
    return {
        "count": len(rows),
        "sales_orders": [
            {**dict(r), "url": get_url_to_form("Sales Order", r.name)} for r in rows
        ],
    }


@frappe.whitelist()
@mcp_tool("create_draft_sales_order", scope="draft")
def create_draft_sales_order(
    customer: str,
    items: list | str,
    delivery_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft (docstatus=0) Sales Order for human review & submission."""
    if not frappe.has_permission("Sales Order", "create"):
        frappe.throw("You do not have permission to create Sales Orders.", frappe.PermissionError)

    parsed = json.loads(items) if isinstance(items, str) else items
    if not isinstance(parsed, list) or not parsed:
        frappe.throw("At least one Sales Order item is required.", frappe.ValidationError)

    target_date = delivery_date or add_days(today(), 7)
    doc = frappe.get_doc(
        {
            "doctype": "Sales Order",
            "customer": customer,
            "company": _resolve_company(company),
            "delivery_date": target_date,
            "items": [
                {
                    "item_code": i.get("item_code"),
                    "qty": flt(i.get("qty", 1)),
                    "rate": flt(i.get("rate", 0)) if i.get("rate") is not None else None,
                    "delivery_date": i.get("delivery_date") or target_date,
                }
                for i in parsed
            ],
        }
    )
    doc.insert()
    frappe.db.commit()
    return {
        "doctype": "Sales Order",
        "name": doc.name,
        "status": "Draft",
        "customer": doc.customer,
        "grand_total": round(flt(doc.grand_total), 2),
        "url": get_url_to_form("Sales Order", doc.name),
    }


# --- Human Resources ---


@frappe.whitelist()
@mcp_tool("get_attendance_summary", scope="read")
def get_attendance_summary(days: int = 7, company: str | None = None) -> dict:
    """Return attendance counts grouped by status for the past N days."""
    if not frappe.has_permission("Attendance", "read"):
        frappe.throw("You do not have permission to read Attendance.", frappe.PermissionError)

    days = max(1, min(int(days or 7), 90))
    since_date = add_days(today(), -days)
    filters: dict = {"attendance_date": [">=", since_date], "docstatus": 1}
    target_company = _resolve_company(company)
    if target_company:
        filters["company"] = target_company

    rows = frappe.get_list(
        "Attendance",
        filters=filters,
        fields=["status"],
        limit_page_length=1000,
    )
    counts: dict[str, int] = {}
    for row in rows:
        counts[row.status] = counts.get(row.status, 0) + 1
    return {"since_date": since_date, "total_records": len(rows), "by_status": counts}


@frappe.whitelist()
@mcp_tool("list_leave_applications", scope="read")
def list_leave_applications(status: str = "Open", limit: int = 20) -> dict:
    """List Leave Applications visible to the authenticated user."""
    if not frappe.has_permission("Leave Application", "read"):
        frappe.throw(
            "You do not have permission to read Leave Applications.", frappe.PermissionError
        )

    limit = max(1, min(int(limit or 20), 100))
    filters = {"status": status} if status else {}
    rows = frappe.get_list(
        "Leave Application",
        filters=filters,
        fields=[
            "name",
            "employee",
            "employee_name",
            "leave_type",
            "from_date",
            "to_date",
            "status",
        ],
        order_by="from_date desc",
        limit_page_length=limit,
    )
    return {
        "count": len(rows),
        "leave_applications": [
            {**dict(r), "url": get_url_to_form("Leave Application", r.name)} for r in rows
        ],
    }


@frappe.whitelist()
@mcp_tool("create_leave_application", scope="draft")
def create_leave_application(
    employee: str,
    leave_type: str,
    from_date: str,
    to_date: str,
    description: str | None = None,
) -> dict:
    """Create a Draft (docstatus=0) Leave Application for manager approval."""
    if not frappe.has_permission("Leave Application", "create"):
        frappe.throw(
            "You do not have permission to create Leave Applications.", frappe.PermissionError
        )

    doc = frappe.get_doc(
        {
            "doctype": "Leave Application",
            "employee": employee,
            "leave_type": leave_type,
            "from_date": from_date,
            "to_date": to_date,
            "description": description or "",
            "status": "Open",
        }
    )
    doc.insert()
    frappe.db.commit()
    return {
        "doctype": "Leave Application",
        "name": doc.name,
        "status": "Open (Draft)",
        "employee": doc.employee,
        "url": get_url_to_form("Leave Application", doc.name),
    }


# --- Procurement ---


@frappe.whitelist()
@mcp_tool("list_open_purchase_orders", scope="read")
def list_open_purchase_orders(company: str | None = None, limit: int = 20) -> dict:
    """List open submitted Purchase Orders awaiting receipt or billing."""
    if not frappe.has_permission("Purchase Order", "read"):
        frappe.throw("You do not have permission to read Purchase Orders.", frappe.PermissionError)

    limit = max(1, min(int(limit or 20), 100))
    filters: dict = {"docstatus": 1, "status": ["not in", ["Completed", "Closed", "Cancelled"]]}
    target_company = _resolve_company(company)
    if target_company:
        filters["company"] = target_company

    rows = frappe.get_list(
        "Purchase Order",
        filters=filters,
        fields=["name", "supplier", "transaction_date", "schedule_date", "status", "grand_total"],
        order_by="schedule_date asc",
        limit_page_length=limit,
    )
    return {
        "count": len(rows),
        "purchase_orders": [
            {**dict(r), "url": get_url_to_form("Purchase Order", r.name)} for r in rows
        ],
    }


@frappe.whitelist()
@mcp_tool("create_draft_purchase_order", scope="draft")
def create_draft_purchase_order(
    supplier: str,
    items: list | str,
    schedule_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft (docstatus=0) Purchase Order for human review & submission."""
    if not frappe.has_permission("Purchase Order", "create"):
        frappe.throw(
            "You do not have permission to create Purchase Orders.", frappe.PermissionError
        )

    parsed = json.loads(items) if isinstance(items, str) else items
    if not isinstance(parsed, list) or not parsed:
        frappe.throw("At least one Purchase Order item is required.", frappe.ValidationError)

    target_date = schedule_date or add_days(today(), 7)
    doc = frappe.get_doc(
        {
            "doctype": "Purchase Order",
            "supplier": supplier,
            "company": _resolve_company(company),
            "schedule_date": target_date,
            "items": [
                {
                    "item_code": i.get("item_code"),
                    "qty": flt(i.get("qty", 1)),
                    "rate": flt(i.get("rate", 0)) if i.get("rate") is not None else None,
                    "schedule_date": i.get("schedule_date") or target_date,
                }
                for i in parsed
            ],
        }
    )
    doc.insert()
    frappe.db.commit()
    return {
        "doctype": "Purchase Order",
        "name": doc.name,
        "status": "Draft",
        "supplier": doc.supplier,
        "grand_total": round(flt(doc.grand_total), 2),
        "url": get_url_to_form("Purchase Order", doc.name),
    }


# --- Manufacturing ---


@frappe.whitelist()
@mcp_tool("get_work_orders", scope="read")
def get_work_orders(status: str | None = None, limit: int = 20) -> dict:
    """List Manufacturing Work Orders with production progress."""
    if not frappe.has_permission("Work Order", "read"):
        frappe.throw("You do not have permission to read Work Orders.", frappe.PermissionError)

    limit = max(1, min(int(limit or 20), 100))
    filters = {"status": status} if status else {}
    rows = frappe.get_list(
        "Work Order",
        filters=filters,
        fields=["name", "production_item", "qty", "produced_qty", "status", "planned_start_date"],
        order_by="modified desc",
        limit_page_length=limit,
    )
    return {
        "count": len(rows),
        "work_orders": [{**dict(r), "url": get_url_to_form("Work Order", r.name)} for r in rows],
    }


@frappe.whitelist()
@mcp_tool("create_draft_work_order", scope="draft")
def create_draft_work_order(
    production_item: str,
    bom_no: str,
    qty: float = 1,
    company: str | None = None,
) -> dict:
    """Create a Draft (docstatus=0) Work Order for production planning review."""
    if not frappe.has_permission("Work Order", "create"):
        frappe.throw("You do not have permission to create Work Orders.", frappe.PermissionError)

    doc = frappe.get_doc(
        {
            "doctype": "Work Order",
            "production_item": production_item,
            "bom_no": bom_no,
            "qty": flt(qty),
            "company": _resolve_company(company),
        }
    )
    doc.insert()
    frappe.db.commit()
    return {
        "doctype": "Work Order",
        "name": doc.name,
        "status": "Draft",
        "production_item": doc.production_item,
        "qty": flt(doc.qty),
        "url": get_url_to_form("Work Order", doc.name),
    }


# --- Projects ---


@frappe.whitelist()
@mcp_tool("list_projects", scope="read")
def list_projects(status: str = "Open", limit: int = 20) -> dict:
    """List Projects and completion percentages."""
    if not frappe.has_permission("Project", "read"):
        frappe.throw("You do not have permission to read Projects.", frappe.PermissionError)

    limit = max(1, min(int(limit or 20), 100))
    filters = {"status": status} if status else {}
    rows = frappe.get_list(
        "Project",
        filters=filters,
        fields=["name", "project_name", "status", "percent_complete", "expected_end_date"],
        order_by="modified desc",
        limit_page_length=limit,
    )
    return {
        "count": len(rows),
        "projects": [{**dict(r), "url": get_url_to_form("Project", r.name)} for r in rows],
    }


@frappe.whitelist()
@mcp_tool("create_task", scope="draft")
def create_task(
    subject: str,
    project: str | None = None,
    priority: str = "Medium",
    exp_end_date: str | None = None,
    description: str | None = None,
) -> dict:
    """Create a new Project Task in OrbitNext."""
    if not frappe.has_permission("Task", "create"):
        frappe.throw("You do not have permission to create Tasks.", frappe.PermissionError)

    payload = {
        "doctype": "Task",
        "subject": subject.strip(),
        "priority": priority,
        "status": "Open",
    }
    if project:
        payload["project"] = project
    if exp_end_date:
        payload["exp_end_date"] = exp_end_date
    if description:
        payload["description"] = description

    doc = frappe.get_doc(payload)
    doc.insert()
    frappe.db.commit()
    return {
        "doctype": "Task",
        "name": doc.name,
        "subject": doc.subject,
        "project": doc.project,
        "url": get_url_to_form("Task", doc.name),
    }
