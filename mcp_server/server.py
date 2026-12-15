# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import time

from auth import verify_and_meter
from chat_agent import list_available_models, run_playground_chat
from config import MCPConfig
from fastmcp import FastMCP
from fastmcp.server.dependencies import get_http_headers
from frappe_client import FrappeAPIError, call_frappe_method
from starlette.requests import Request
from starlette.responses import JSONResponse
from supabase_client import record_usage_log

mcp = FastMCP(
    name="OrbitNext ERP MCP",
    instructions=(
        "OrbitNext ERP AI Assistant. Always respect user permissions and workspace module limits. "
        "Write tools only create Draft documents (never auto-submitted); "
        "customization tools support dry_run previews and create workflows inactive. "
        "Always share the returned OrbitNext URL so the user can review and approve."
    ),
)


def _current_auth_header() -> str | None:
    headers = get_http_headers(include_all=True) or {}
    return headers.get("authorization") or headers.get("Authorization")


async def _invoke(
    tool_name: str,
    method: str,
    scope: str,
    module_key: str,
    params: dict | None = None,
) -> dict:
    started = time.perf_counter()
    auth_header = _current_auth_header()
    entitlement = None
    try:
        entitlement = await verify_and_meter(auth_header, scope=scope, module_key=module_key)
        clean_params = {k: v for k, v in (params or {}).items() if v is not None}
        frappe_auth = auth_header or ""
        if entitlement.get("source") == "supabase":
            if not MCPConfig.FRAPPE_SERVICE_AUTH:
                raise FrappeAPIError(
                    "OrbitNext Portal token verified, but FRAPPE_SERVICE_AUTH is not configured "
                    "on the MCP server. Add FRAPPE_SERVICE_AUTH='token <API_KEY>:<API_SECRET>' "
                    "to .env (or test directly with 'token <API_KEY>:<API_SECRET>')."
                )
            frappe_auth = MCPConfig.FRAPPE_SERVICE_AUTH
        result = await call_frappe_method(
            method,
            auth_header=frappe_auth,
            params=clean_params,
            site_name=entitlement.get("site_name"),
        )
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        if entitlement.get("workspace_id"):
            await record_usage_log(
                workspace_id=entitlement["workspace_id"],
                token_id=entitlement.get("token_id"),
                tool_name=tool_name,
                module_key=module_key,
                scope=scope,
                status="success",
                latency_ms=elapsed_ms,
            )
        return result
    except Exception as exc:
        elapsed_ms = int((time.perf_counter() - started) * 1000)
        if entitlement and entitlement.get("workspace_id"):
            await record_usage_log(
                workspace_id=entitlement["workspace_id"],
                token_id=entitlement.get("token_id"),
                tool_name=tool_name,
                module_key=module_key,
                scope=scope,
                status="error",
                latency_ms=elapsed_ms,
                error_message=str(exc),
            )
        raise


# --- Health & OAuth 2.1 Protected Resource Metadata (RFC 9728) ---


@mcp.custom_route("/health", methods=["GET"])
async def health_check(_request: Request) -> JSONResponse:
    return JSONResponse({"status": "ok", "service": "orbitnext-mcp"})


@mcp.custom_route("/.well-known/oauth-protected-resource", methods=["GET"])
async def oauth_protected_resource(_request: Request) -> JSONResponse:
    public = MCPConfig.PUBLIC_URL
    return JSONResponse(
        {
            "resource": f"{public}/mcp",
            "authorization_servers": [public],
            "scopes_supported": ["openid", "all"],
            "bearer_methods_supported": ["header"],
        }
    )


@mcp.custom_route("/mcp/models", methods=["GET"])
async def playground_models(_request: Request) -> JSONResponse:
    return JSONResponse({"models": list_available_models()})


@mcp.custom_route("/mcp/chat", methods=["POST"])
async def playground_chat(request: Request) -> JSONResponse:
    try:
        body = await request.json()
    except Exception:
        return JSONResponse({"error": "Invalid JSON body."}, status_code=400)

    auth_header = request.headers.get("authorization") or request.headers.get("Authorization")
    model_id = str(body.get("model") or "gemini-3.5-flash-lite")
    messages = body.get("messages") or []
    attachment = body.get("attachment")
    try:
        result = await run_playground_chat(
            model_id=model_id,
            messages=messages,
            auth_header=auth_header,
            attachment=attachment,
        )
        return JSONResponse(result)
    except FrappeAPIError as exc:
        return JSONResponse({"error": str(exc)}, status_code=400)
    except Exception as exc:
        return JSONResponse({"error": f"Chat execution failed: {exc}"}, status_code=500)


# --- Read-Only Tools (Starter, Pro, Enterprise, Beta) ---


@mcp.tool()
async def get_company_kpis(company: str | None = None, days: int = 30) -> dict:
    """Get invoiced revenue, open receivables, and open payables for the past N days."""
    return await _invoke(
        "get_company_kpis",
        "orbitnext.mcp.finance.get_company_kpis",
        scope="read",
        module_key="accounting",
        params={"company": company, "days": days},
    )


@mcp.tool()
async def list_overdue_invoices(company: str | None = None, limit: int = 20) -> dict:
    """List submitted Sales Invoices past their due date with unpaid balances."""
    return await _invoke(
        "list_overdue_invoices",
        "orbitnext.mcp.finance.list_overdue_invoices",
        scope="read",
        module_key="accounting",
        params={"company": company, "limit": limit},
    )


@mcp.tool()
async def check_stock_balance(
    item_code: str | None = None,
    warehouse: str | None = None,
    low_stock_only: bool = False,
    limit: int = 30,
) -> dict:
    """Check current item stock quantities across warehouses, optionally filtering low stock."""
    return await _invoke(
        "check_stock_balance",
        "orbitnext.mcp.inventory.check_stock_balance",
        scope="read",
        module_key="inventory",
        params={
            "item_code": item_code,
            "warehouse": warehouse,
            "low_stock_only": int(low_stock_only),
            "limit": limit,
        },
    )


@mcp.tool()
async def get_customer_summary(customer: str) -> dict:
    """Get a 360-degree summary of a customer: recent invoices, open orders, and balance."""
    return await _invoke(
        "get_customer_summary",
        "orbitnext.mcp.crm.get_customer_summary",
        scope="read",
        module_key="crm",
        params={"customer": customer},
    )


@mcp.tool()
async def search_documents(doctype: str, query: str = "", limit: int = 15) -> dict:
    """Search allowed ERPNext DocTypes (Customer, Supplier, Item, Sales Invoice, etc.)."""
    return await _invoke(
        "search_documents",
        "orbitnext.mcp.crm.search_documents",
        scope="read",
        module_key="crm",
        params={"doctype": doctype, "query": query, "limit": limit},
    )


@mcp.tool()
async def get_pending_approvals(limit: int = 20) -> dict:
    """List Draft Quotations, Purchase Invoices, and Material Requests awaiting human review."""
    return await _invoke(
        "get_pending_approvals",
        "orbitnext.mcp.crm.get_pending_approvals",
        scope="read",
        module_key="workflow",
        params={"limit": limit},
    )


# --- Safe Draft-Only Write Tools (Pro, Enterprise, Beta Sandbox) ---


@mcp.tool()
async def create_draft_quotation(
    customer: str,
    items: list[dict],
    valid_till: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft Quotation (docstatus=0). Each item needs item_code and qty."""
    return await _invoke(
        "create_draft_quotation",
        "orbitnext.mcp.crm.create_draft_quotation",
        scope="draft",
        module_key="sales_pos",
        params={
            "customer": customer,
            "items": items,
            "valid_till": valid_till,
            "company": company,
        },
    )


@mcp.tool()
async def create_draft_purchase_invoice(
    supplier: str,
    items: list[dict],
    bill_no: str | None = None,
    bill_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft Purchase Invoice (docstatus=0) for human review & submission."""
    return await _invoke(
        "create_draft_purchase_invoice",
        "orbitnext.mcp.finance.create_draft_purchase_invoice",
        scope="draft",
        module_key="accounting",
        params={
            "supplier": supplier,
            "items": items,
            "bill_no": bill_no,
            "bill_date": bill_date,
            "company": company,
        },
    )


@mcp.tool()
async def create_draft_material_request(
    items: list[dict],
    material_request_type: str = "Purchase",
    schedule_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft Material Request (docstatus=0) for low-stock or requested items."""
    return await _invoke(
        "create_draft_material_request",
        "orbitnext.mcp.inventory.create_draft_material_request",
        scope="draft",
        module_key="inventory",
        params={
            "items": items,
            "material_request_type": material_request_type,
            "schedule_date": schedule_date,
            "company": company,
        },
    )


@mcp.tool()
async def create_lead(
    lead_name: str,
    company_name: str | None = None,
    email_id: str | None = None,
    mobile_no: str | None = None,
    source: str | None = None,
) -> dict:
    """Create a new CRM Lead in OrbitNext."""
    return await _invoke(
        "create_lead",
        "orbitnext.mcp.crm.create_lead",
        scope="draft",
        module_key="crm",
        params={
            "lead_name": lead_name,
            "company_name": company_name,
            "email_id": email_id,
            "mobile_no": mobile_no,
            "source": source,
        },
    )


# --- Phase 3A: AI ERP Customization, Analytics & Workflow Tools ---


@mcp.tool()
async def get_doctype_schema(doctype: str) -> dict:
    """Inspect fields and metadata of an ERPNext DocType before adding custom fields."""
    return await _invoke(
        "get_doctype_schema",
        "orbitnext.mcp.customization.get_doctype_schema",
        scope="read",
        module_key="customization",
        params={"doctype": doctype},
    )


@mcp.tool()
async def list_custom_fields(doctype: str | None = None, limit: int = 50) -> dict:
    """List existing Custom Fields on OrbitNext, optionally filtered by DocType."""
    return await _invoke(
        "list_custom_fields",
        "orbitnext.mcp.customization.list_custom_fields",
        scope="read",
        module_key="customization",
        params={"doctype": doctype, "limit": limit},
    )


@mcp.tool()
async def add_custom_field(
    doctype: str,
    fieldname: str,
    label: str,
    fieldtype: str = "Data",
    insert_after: str | None = None,
    options: str | None = None,
    reqd: bool = False,
    dry_run: bool = False,
) -> dict:
    """Add a custom_* field to an ERPNext DocType (protected DocTypes blocked; supports dry_run)."""
    return await _invoke(
        "add_custom_field",
        "orbitnext.mcp.customization.add_custom_field",
        scope="customize",
        module_key="customization",
        params={
            "doctype": doctype,
            "fieldname": fieldname,
            "label": label,
            "fieldtype": fieldtype,
            "insert_after": insert_after,
            "options": options,
            "reqd": int(reqd),
            "dry_run": int(dry_run),
        },
    )


@mcp.tool()
async def create_dashboard_chart(
    chart_name: str,
    document_type: str,
    based_on: str = "creation",
    chart_type: str = "Count",
    timespan: str = "Last Month",
    time_interval: str = "Weekly",
    visual_type: str = "Line",
    value_based_on: str | None = None,
    dry_run: bool = False,
) -> dict:
    """Create a live KPI Dashboard Chart in OrbitNext (supports dry_run preview)."""
    return await _invoke(
        "create_dashboard_chart",
        "orbitnext.mcp.customization.create_dashboard_chart",
        scope="customize",
        module_key="analytics",
        params={
            "chart_name": chart_name,
            "document_type": document_type,
            "based_on": based_on,
            "chart_type": chart_type,
            "timespan": timespan,
            "time_interval": time_interval,
            "visual_type": visual_type,
            "value_based_on": value_based_on,
            "dry_run": int(dry_run),
        },
    )


@mcp.tool()
async def create_number_card(
    label: str,
    document_type: str,
    function: str = "Count",
    aggregate_function_based_on: str | None = None,
    filters_json: str = "[]",
    dry_run: bool = False,
) -> dict:
    """Create a live KPI Number Card for OrbitNext dashboards (supports dry_run preview)."""
    return await _invoke(
        "create_number_card",
        "orbitnext.mcp.customization.create_number_card",
        scope="customize",
        module_key="analytics",
        params={
            "label": label,
            "document_type": document_type,
            "function": function,
            "aggregate_function_based_on": aggregate_function_based_on,
            "filters_json": filters_json,
            "dry_run": int(dry_run),
        },
    )


@mcp.tool()
async def create_approval_workflow(
    workflow_name: str,
    document_type: str,
    approver_role: str = "Accounts Manager",
    condition: str | None = None,
    dry_run: bool = True,
) -> dict:
    """Create a safe Approval Workflow (dry_run=True by default; created inactive for review)."""
    return await _invoke(
        "create_approval_workflow",
        "orbitnext.mcp.customization.create_approval_workflow",
        scope="customize",
        module_key="workflow",
        params={
            "workflow_name": workflow_name,
            "document_type": document_type,
            "approver_role": approver_role,
            "condition": condition,
            "dry_run": int(dry_run),
        },
    )


# --- Phase 3B: Sales & POS, HR, Procurement, Manufacturing & Projects Tools ---


@mcp.tool()
async def list_sales_orders(
    company: str | None = None,
    status: str | None = None,
    limit: int = 20,
) -> dict:
    """List Sales Orders visible to the authenticated user."""
    return await _invoke(
        "list_sales_orders",
        "orbitnext.mcp.operations.list_sales_orders",
        scope="read",
        module_key="sales_pos",
        params={"company": company, "status": status, "limit": limit},
    )


@mcp.tool()
async def create_draft_sales_order(
    customer: str,
    items: list[dict],
    delivery_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft Sales Order (docstatus=0) for human review & submission."""
    return await _invoke(
        "create_draft_sales_order",
        "orbitnext.mcp.operations.create_draft_sales_order",
        scope="draft",
        module_key="sales_pos",
        params={
            "customer": customer,
            "items": items,
            "delivery_date": delivery_date,
            "company": company,
        },
    )


@mcp.tool()
async def get_attendance_summary(days: int = 7, company: str | None = None) -> dict:
    """Get employee attendance summary grouped by status for the past N days."""
    return await _invoke(
        "get_attendance_summary",
        "orbitnext.mcp.operations.get_attendance_summary",
        scope="read",
        module_key="hr",
        params={"days": days, "company": company},
    )


@mcp.tool()
async def list_leave_applications(status: str = "Open", limit: int = 20) -> dict:
    """List HR Leave Applications visible to the authenticated user."""
    return await _invoke(
        "list_leave_applications",
        "orbitnext.mcp.operations.list_leave_applications",
        scope="read",
        module_key="hr",
        params={"status": status, "limit": limit},
    )


@mcp.tool()
async def create_leave_application(
    employee: str,
    leave_type: str,
    from_date: str,
    to_date: str,
    description: str | None = None,
) -> dict:
    """Create a Draft Leave Application for manager approval."""
    return await _invoke(
        "create_leave_application",
        "orbitnext.mcp.operations.create_leave_application",
        scope="draft",
        module_key="hr",
        params={
            "employee": employee,
            "leave_type": leave_type,
            "from_date": from_date,
            "to_date": to_date,
            "description": description,
        },
    )


@mcp.tool()
async def list_open_purchase_orders(company: str | None = None, limit: int = 20) -> dict:
    """List open submitted Purchase Orders awaiting receipt or billing."""
    return await _invoke(
        "list_open_purchase_orders",
        "orbitnext.mcp.operations.list_open_purchase_orders",
        scope="read",
        module_key="procurement",
        params={"company": company, "limit": limit},
    )


@mcp.tool()
async def create_draft_purchase_order(
    supplier: str,
    items: list[dict],
    schedule_date: str | None = None,
    company: str | None = None,
) -> dict:
    """Create a Draft Purchase Order (docstatus=0) for human review & submission."""
    return await _invoke(
        "create_draft_purchase_order",
        "orbitnext.mcp.operations.create_draft_purchase_order",
        scope="draft",
        module_key="procurement",
        params={
            "supplier": supplier,
            "items": items,
            "schedule_date": schedule_date,
            "company": company,
        },
    )


@mcp.tool()
async def get_work_orders(status: str | None = None, limit: int = 20) -> dict:
    """List Manufacturing Work Orders and their production progress."""
    return await _invoke(
        "get_work_orders",
        "orbitnext.mcp.operations.get_work_orders",
        scope="read",
        module_key="manufacturing",
        params={"status": status, "limit": limit},
    )


@mcp.tool()
async def create_draft_work_order(
    production_item: str,
    bom_no: str,
    qty: float = 1,
    company: str | None = None,
) -> dict:
    """Create a Draft Work Order (docstatus=0) for production planning review."""
    return await _invoke(
        "create_draft_work_order",
        "orbitnext.mcp.operations.create_draft_work_order",
        scope="draft",
        module_key="manufacturing",
        params={
            "production_item": production_item,
            "bom_no": bom_no,
            "qty": qty,
            "company": company,
        },
    )


@mcp.tool()
async def list_projects(status: str = "Open", limit: int = 20) -> dict:
    """List Projects and their completion percentages."""
    return await _invoke(
        "list_projects",
        "orbitnext.mcp.operations.list_projects",
        scope="read",
        module_key="projects",
        params={"status": status, "limit": limit},
    )


@mcp.tool()
async def create_task(
    subject: str,
    project: str | None = None,
    priority: str = "Medium",
    exp_end_date: str | None = None,
    description: str | None = None,
) -> dict:
    """Create a new Project Task in OrbitNext."""
    return await _invoke(
        "create_task",
        "orbitnext.mcp.operations.create_task",
        scope="draft",
        module_key="projects",
        params={
            "subject": subject,
            "project": project,
            "priority": priority,
            "exp_end_date": exp_end_date,
            "description": description,
        },
    )


# ---------------------------------------------------------------------------
# Native MCP Prompt Templates (surfaced automatically in Claude/Cursor/Inspector)
# ---------------------------------------------------------------------------


@mcp.prompt()
def executive_business_dashboard(days: int = 30) -> str:
    """Generate an executive revenue, receivables, and KPI briefing."""
    return (
        f"Show me an executive summary of my business over the last {days} days, "
        "including revenue, overdue customer invoices, pending approvals, and the "
        "top 3 things I should focus on this week."
    )


@mcp.prompt()
def inventory_reorder_analysis(warehouse: str = "") -> str:
    """Analyze warehouse stock balances and propose supplier reorders."""
    wh_note = f" in {warehouse}" if warehouse else " across all warehouses"
    return (
        f"Check my current inventory{wh_note}, find any products running low or out of "
        "stock, compare them against open supplier orders, and suggest what we need to reorder."
    )


@mcp.prompt()
def automotive_service_workflow(doctype: str = "Sales Invoice") -> str:
    """Safely preview adding automotive service fields and check spare parts."""
    return (
        f"I run an automotive service business. Inspect my {doctype} and show me a "
        "safe preview of adding a Vehicle Plate Number field and a Service Mileage field "
        "before saving any changes."
    )


@mcp.prompt()
def manufacturing_production_overview() -> str:
    """Summarize active manufacturing work orders and raw material readiness."""
    return (
        "Give me a quick manufacturing update showing active production work orders, "
        "raw material stock levels, and any upcoming supplier deliveries."
    )


@mcp.prompt()
def monthly_financial_performance(days: int = 30) -> str:
    """Generate a monthly financial performance and overdue aging report."""
    return (
        f"Give me a financial performance summary for the last {days} days, including "
        "total sales, unpaid customer invoices, and which overdue accounts need follow-up first."
    )


@mcp.prompt()
def customize_sales_invoice_safe(field_label: str = "Delivery Priority") -> str:
    """Safely inspect Sales Invoice and preview a new custom field."""
    return (
        f"Show me a safe preview of adding a new '{field_label}' field to my Sales Invoice "
        "so I can review how it will look before applying it."
    )


@mcp.prompt()
def purchase_order_approval_workflow(approver_role: str = "Purchase Manager") -> str:
    """Safely preview a Purchase Order approval workflow before applying."""
    return (
        "Show me a safe preview of setting up a Purchase Order approval workflow "
        f"so orders require {approver_role} approval before being submitted."
    )


@mcp.prompt()
def hr_and_projects_briefing(days: int = 7) -> str:
    """Briefing covering team attendance, pending leave requests, and open projects."""
    return (
        f"Give me a weekly team briefing covering attendance over the last {days} days, "
        "open leave requests waiting for approval, and the status of our active projects."
    )


if __name__ == "__main__":
    mcp.run(
        transport="streamable-http",
        host=MCPConfig.MCP_HOST,
        port=MCPConfig.MCP_PORT,
        path="/mcp",
        stateless_http=True,
    )
