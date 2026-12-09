# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import json

import frappe
from frappe.utils import add_days, date_diff, flt, get_url_to_form, today

from orbitnext.mcp.entitlements import _resolve_company, mcp_tool


@frappe.whitelist()
@mcp_tool("get_company_kpis", scope="read")
def get_company_kpis(company: str | None = None, days: int = 30) -> dict:
    """Return high-level revenue, receivables, and payables KPIs for a company."""
    target_company = _resolve_company(company)
    days = max(1, min(int(days or 30), 365))
    since_date = add_days(today(), -days)

    if not frappe.has_permission("Sales Invoice", "read"):
        frappe.throw("You do not have permission to read Sales Invoices.", frappe.PermissionError)

    sales_filters = {
        "docstatus": 1,
        "posting_date": [">=", since_date],
    }
    if target_company:
        sales_filters["company"] = target_company

    recent_sales = frappe.get_list(
        "Sales Invoice",
        filters=sales_filters,
        fields=["base_grand_total", "outstanding_amount"],
        limit_page_length=500,
    )
    revenue_period = sum(flt(row.base_grand_total) for row in recent_sales)

    ar_filters = {"docstatus": 1, "outstanding_amount": [">", 0]}
    if target_company:
        ar_filters["company"] = target_company
    open_ar = frappe.get_list(
        "Sales Invoice",
        filters=ar_filters,
        fields=["outstanding_amount"],
        limit_page_length=500,
    )
    total_receivables = sum(flt(row.outstanding_amount) for row in open_ar)

    total_payables = None
    open_ap_count = None
    if frappe.has_permission("Purchase Invoice", "read"):
        ap_filters = {"docstatus": 1, "outstanding_amount": [">", 0]}
        if target_company:
            ap_filters["company"] = target_company
        open_ap = frappe.get_list(
            "Purchase Invoice",
            filters=ap_filters,
            fields=["outstanding_amount"],
            limit_page_length=500,
        )
        total_payables = sum(flt(row.outstanding_amount) for row in open_ap)
        open_ap_count = len(open_ap)

    return {
        "company": target_company,
        "period_days": days,
        "since_date": since_date,
        "invoiced_revenue": round(revenue_period, 2),
        "sales_invoice_count": len(recent_sales),
        "total_receivables": round(total_receivables, 2),
        "open_receivables_count": len(open_ar),
        "total_payables": round(total_payables, 2) if total_payables is not None else None,
        "open_payables_count": open_ap_count,
    }


@frappe.whitelist()
@mcp_tool("list_overdue_invoices", scope="read")
def list_overdue_invoices(company: str | None = None, limit: int = 20) -> dict:
    """List submitted Sales Invoices past their due date with unpaid balances."""
    if not frappe.has_permission("Sales Invoice", "read"):
        frappe.throw("You do not have permission to read Sales Invoices.", frappe.PermissionError)

    target_company = _resolve_company(company)
    limit = max(1, min(int(limit or 20), 100))
    filters = {
        "docstatus": 1,
        "outstanding_amount": [">", 0],
        "due_date": ["<", today()],
    }
    if target_company:
        filters["company"] = target_company

    rows = frappe.get_list(
        "Sales Invoice",
        filters=filters,
        fields=[
            "name",
            "customer",
            "posting_date",
            "due_date",
            "currency",
            "grand_total",
            "outstanding_amount",
        ],
        order_by="due_date asc",
        limit_page_length=limit,
    )

    current_day = today()
    invoices = []
    for row in rows:
        invoices.append(
            {
                "name": row.name,
                "customer": row.customer,
                "posting_date": str(row.posting_date),
                "due_date": str(row.due_date),
                "days_overdue": int(date_diff(current_day, row.due_date)),
                "currency": row.currency,
                "grand_total": round(flt(row.grand_total), 2),
                "outstanding_amount": round(flt(row.outstanding_amount), 2),
                "url": get_url_to_form("Sales Invoice", row.name),
            }
        )

    return {
        "company": target_company,
        "count": len(invoices),
        "total_overdue_amount": round(sum(i["outstanding_amount"] for i in invoices), 2),
        "invoices": invoices,
    }


@frappe.whitelist()
@mcp_tool("create_draft_purchase_invoice", scope="draft")
def create_draft_purchase_invoice(
    supplier: str,
    items: list | str,
    bill_no: str | None = None,
    bill_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft (docstatus=0) Purchase Invoice for human review & submission."""
    if not frappe.has_permission("Purchase Invoice", "create"):
        frappe.throw(
            "You do not have permission to create Purchase Invoices.", frappe.PermissionError
        )

    parsed_items = json.loads(items) if isinstance(items, str) else items
    if not isinstance(parsed_items, list) or not parsed_items:
        frappe.throw("At least one line item is required.", frappe.ValidationError)

    target_company = _resolve_company(company)
    doc_payload = {
        "doctype": "Purchase Invoice",
        "supplier": supplier,
        "company": target_company,
        "items": [
            {
                "item_code": item.get("item_code"),
                "item_name": item.get("item_name"),
                "qty": flt(item.get("qty", 1)),
                "rate": flt(item.get("rate", 0)),
            }
            for item in parsed_items
        ],
    }
    if bill_no:
        doc_payload["bill_no"] = bill_no
    if bill_date:
        doc_payload["bill_date"] = bill_date

    doc = frappe.get_doc(doc_payload)
    doc.insert()
    frappe.db.commit()

    return {
        "doctype": "Purchase Invoice",
        "name": doc.name,
        "status": "Draft",
        "supplier": doc.supplier,
        "grand_total": round(flt(doc.grand_total), 2),
        "currency": doc.currency,
        "url": get_url_to_form("Purchase Invoice", doc.name),
    }
