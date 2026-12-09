# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import json

import frappe
from frappe.utils import add_days, flt, get_url_to_form, today

from orbitnext.mcp.entitlements import _resolve_company, mcp_tool

SEARCHABLE_DOCTYPES = {
    "Customer": ["name", "customer_name", "customer_group", "territory"],
    "Supplier": ["name", "supplier_name", "supplier_group"],
    "Item": ["name", "item_name", "item_group", "stock_uom"],
    "Sales Invoice": ["name", "customer", "posting_date", "status", "grand_total"],
    "Purchase Invoice": ["name", "supplier", "posting_date", "status", "grand_total"],
    "Sales Order": ["name", "customer", "transaction_date", "status", "grand_total"],
    "Quotation": ["name", "party_name", "transaction_date", "status", "grand_total"],
    "Lead": ["name", "lead_name", "company_name", "status", "email_id"],
    "Material Request": ["name", "material_request_type", "status", "schedule_date"],
}


@frappe.whitelist()
@mcp_tool("get_customer_summary", scope="read")
def get_customer_summary(customer: str) -> dict:
    """Return customer profile, recent invoices, open orders, and outstanding balance."""
    if not frappe.has_permission("Customer", "read"):
        frappe.throw("You do not have permission to read Customers.", frappe.PermissionError)

    cust = frappe.get_doc("Customer", customer)
    cust.check_permission("read")

    invoices = []
    outstanding = 0.0
    if frappe.has_permission("Sales Invoice", "read"):
        invoices = frappe.get_list(
            "Sales Invoice",
            filters={"customer": cust.name, "docstatus": 1},
            fields=["name", "posting_date", "due_date", "grand_total", "outstanding_amount"],
            order_by="posting_date desc",
            limit_page_length=10,
        )
        outstanding = sum(flt(i.outstanding_amount) for i in invoices)

    orders = []
    if frappe.has_permission("Sales Order", "read"):
        orders = frappe.get_list(
            "Sales Order",
            filters={"customer": cust.name, "docstatus": 1, "status": ["!=", "Completed"]},
            fields=["name", "transaction_date", "status", "grand_total"],
            order_by="transaction_date desc",
            limit_page_length=10,
        )

    return {
        "customer": cust.name,
        "customer_name": cust.customer_name,
        "customer_group": cust.customer_group,
        "territory": cust.territory,
        "outstanding_balance": round(outstanding, 2),
        "recent_invoices": invoices,
        "open_sales_orders": orders,
        "url": get_url_to_form("Customer", cust.name),
    }


@frappe.whitelist()
@mcp_tool("search_documents", scope="read")
def search_documents(doctype: str, query: str = "", limit: int = 15) -> dict:
    """Search allowed ERPNext DocTypes using the logged-in user's RBAC permissions."""
    if doctype not in SEARCHABLE_DOCTYPES:
        allowed = ", ".join(sorted(SEARCHABLE_DOCTYPES))
        frappe.throw(
            f"Unsupported DocType '{doctype}'. Allowed DocTypes: {allowed}",
            frappe.ValidationError,
        )
    if not frappe.has_permission(doctype, "read"):
        frappe.throw(f"You do not have permission to read {doctype}.", frappe.PermissionError)

    limit = max(1, min(int(limit or 15), 50))
    fields = SEARCHABLE_DOCTYPES[doctype]
    or_filters = None
    if query and query.strip():
        like = f"%{query.strip()}%"
        or_filters = [[doctype, fields[0], "like", like], [doctype, fields[1], "like", like]]

    records = frappe.get_list(
        doctype,
        fields=fields,
        or_filters=or_filters,
        order_by="modified desc",
        limit_page_length=limit,
    )
    return {
        "doctype": doctype,
        "count": len(records),
        "records": records,
    }


@frappe.whitelist()
@mcp_tool("get_pending_approvals", scope="read")
def get_pending_approvals(limit: int = 20) -> dict:
    """Return draft Quotations, Purchase Invoices, and Material Requests awaiting review."""
    limit = max(1, min(int(limit or 20), 50))
    pending = {}

    for doctype, extra_field in [
        ("Quotation", "party_name"),
        ("Purchase Invoice", "supplier"),
        ("Material Request", "material_request_type"),
    ]:
        if frappe.has_permission(doctype, "read"):
            rows = frappe.get_list(
                doctype,
                filters={"docstatus": 0},
                fields=["name", extra_field, "modified"],
                order_by="modified desc",
                limit_page_length=limit,
            )
            pending[doctype] = [
                {
                    "name": r.name,
                    "party_or_type": r.get(extra_field),
                    "modified": str(r.modified),
                    "url": get_url_to_form(doctype, r.name),
                }
                for r in rows
            ]

    return {"pending": pending}


@frappe.whitelist()
@mcp_tool("create_draft_quotation", scope="draft")
def create_draft_quotation(
    customer: str,
    items: list | str,
    valid_till: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft (docstatus=0) Quotation for human review & submission."""
    if not frappe.has_permission("Quotation", "create"):
        frappe.throw("You do not have permission to create Quotations.", frappe.PermissionError)

    parsed_items = json.loads(items) if isinstance(items, str) else items
    if not isinstance(parsed_items, list) or not parsed_items:
        frappe.throw("At least one quotation item is required.", frappe.ValidationError)

    target_company = _resolve_company(company)
    doc = frappe.get_doc(
        {
            "doctype": "Quotation",
            "quotation_to": "Customer",
            "party_name": customer,
            "company": target_company,
            "valid_till": valid_till or add_days(today(), 30),
            "items": [
                {
                    "item_code": item.get("item_code"),
                    "qty": flt(item.get("qty", 1)),
                    "rate": flt(item.get("rate", 0)) if item.get("rate") is not None else None,
                    "discount_percentage": flt(item.get("discount_percentage", 0)),
                }
                for item in parsed_items
            ],
        }
    )
    doc.insert()
    frappe.db.commit()

    return {
        "doctype": "Quotation",
        "name": doc.name,
        "status": "Draft",
        "customer": doc.party_name,
        "grand_total": round(flt(doc.grand_total), 2),
        "currency": doc.currency,
        "url": get_url_to_form("Quotation", doc.name),
    }


@frappe.whitelist()
@mcp_tool("create_lead", scope="draft")
def create_lead(
    lead_name: str,
    company_name: str | None = None,
    email_id: str | None = None,
    mobile_no: str | None = None,
    source: str | None = None,
) -> dict:
    """Create a new CRM Lead in OrbitNext."""
    if not frappe.has_permission("Lead", "create"):
        frappe.throw("You do not have permission to create Leads.", frappe.PermissionError)

    payload = {
        "doctype": "Lead",
        "first_name": lead_name,
        "lead_name": lead_name,
    }
    if company_name:
        payload["company_name"] = company_name
    if email_id:
        payload["email_id"] = email_id
    if mobile_no:
        payload["mobile_no"] = mobile_no
    if source:
        payload["source"] = source

    doc = frappe.get_doc(payload)
    doc.insert()
    frappe.db.commit()

    return {
        "doctype": "Lead",
        "name": doc.name,
        "lead_name": doc.lead_name,
        "url": get_url_to_form("Lead", doc.name),
    }
