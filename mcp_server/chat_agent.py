# ==============================================================================
# Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
# Proprietary and confidential. Unauthorized copying or distribution is prohibited.
# ==============================================================================

import json
import time
from typing import Any

import httpx
from auth import verify_and_meter
from config import MCPConfig
from frappe_client import FrappeAPIError, call_frappe_method
from supabase_client import record_usage_log

# Free-tier LLM providers exposed in the Playground Model Selector.
# All three expose an OpenAI-compatible /chat/completions endpoint with tool calling.
MODEL_CATALOG: list[dict[str, Any]] = [
    {
        "id": "gemini-3.5-flash-lite",
        "label": "Gemini 3.5 Flash-Lite",
        "provider": "Google AI Studio (Free)",
        "api_url": "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        "api_model": "gemini-3.5-flash-lite",
        "env_attr": "GEMINI_API_KEY",
    },
    {
        "id": "gemini-3-flash-preview",
        "label": "Gemini 3 Flash",
        "provider": "Google AI Studio (Free)",
        "api_url": "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        "api_model": "gemini-3-flash-preview",
        "env_attr": "GEMINI_API_KEY",
    },
    {
        "id": "openai/gpt-oss-120b",
        "label": "GPT-OSS 120B",
        "provider": "Groq (Ultra-Fast Free)",
        "api_url": "https://api.groq.com/openai/v1/chat/completions",
        "api_model": "openai/gpt-oss-120b",
        "env_attr": "GROQ_API_KEY",
    },
    {
        "id": "qwen/qwen3.8-27b",
        "label": "Qwen 3.8 27B",
        "provider": "Groq (Tool-Calling Free)",
        "api_url": "https://api.groq.com/openai/v1/chat/completions",
        "api_model": "qwen/qwen3.8-27b",
        "env_attr": "GROQ_API_KEY",
    },
    {
        "id": "openai/gpt-oss-20b",
        "label": "GPT-OSS 20B",
        "provider": "Groq (Fast Free)",
        "api_url": "https://api.groq.com/openai/v1/chat/completions",
        "api_model": "openai/gpt-oss-20b",
        "env_attr": "GROQ_API_KEY",
    },
    {
        "id": "nvidia/nemotron-3.5-lightning:free",
        "label": "Nemotron 3.5 Lightning",
        "provider": "OpenRouter (Free)",
        "api_url": "https://openrouter.ai/api/v1/chat/completions",
        "api_model": "nvidia/nemotron-3.5-lightning:free",
        "env_attr": "OPENROUTER_API_KEY",
    },
]

# Core ERP tools exposed to the Playground LLM agent (mapped to Frappe methods).
AGENT_TOOLS: dict[str, dict[str, Any]] = {
    "get_company_kpis": {
        "method": "orbitnext.mcp.finance.get_company_kpis",
        "scope": "read",
        "module": "accounting",
        "description": "Get company revenue, invoice counts, and receivables KPIs over N days.",
        "parameters": {
            "type": "object",
            "properties": {
                "days": {"type": "integer", "description": "Lookback period in days (default 30)"},
                "company": {"type": "string", "description": "Optional company name"},
            },
        },
    },
    "list_overdue_invoices": {
        "method": "orbitnext.mcp.finance.list_overdue_invoices",
        "scope": "read",
        "module": "accounting",
        "description": "List overdue customer Sales Invoices with outstanding amounts.",
        "parameters": {
            "type": "object",
            "properties": {
                "limit": {"type": "integer", "description": "Max rows (default 20)"},
            },
        },
    },
    "check_stock_balance": {
        "method": "orbitnext.mcp.inventory.check_stock_balance",
        "scope": "read",
        "module": "inventory",
        "description": "Check warehouse item stock quantities and valuation.",
        "parameters": {
            "type": "object",
            "properties": {
                "item_code": {"type": "string"},
                "warehouse": {"type": "string"},
                "limit": {"type": "integer"},
            },
        },
    },
    "search_documents": {
        "method": "orbitnext.mcp.crm.search_documents",
        "scope": "read",
        "module": "crm",
        "description": "Search records in Customer, Item, Lead, Supplier, or Sales Invoice.",
        "parameters": {
            "type": "object",
            "properties": {
                "doctype": {"type": "string", "description": "ERPNext DocType name"},
                "query": {"type": "string", "description": "Optional search keyword"},
                "limit": {"type": "integer"},
            },
            "required": ["doctype"],
        },
    },
    "get_pending_approvals": {
        "method": "orbitnext.mcp.crm.get_pending_approvals",
        "scope": "read",
        "module": "workflow",
        "description": "List draft or pending documents awaiting manager approval.",
        "parameters": {
            "type": "object",
            "properties": {"limit": {"type": "integer"}},
        },
    },
    "create_lead": {
        "method": "orbitnext.mcp.crm.create_lead",
        "scope": "draft",
        "module": "crm",
        "description": "Create a new CRM Lead record in OrbitNext.",
        "parameters": {
            "type": "object",
            "properties": {
                "lead_name": {"type": "string"},
                "company_name": {"type": "string"},
                "email_id": {"type": "string"},
                "mobile_no": {"type": "string"},
                "notes": {"type": "string"},
            },
            "required": ["lead_name"],
        },
    },
    "get_doctype_schema": {
        "method": "orbitnext.mcp.customization.get_doctype_schema",
        "scope": "read",
        "module": "customization",
        "description": "Inspect standard and custom fields on an ERPNext DocType.",
        "parameters": {
            "type": "object",
            "properties": {"doctype": {"type": "string"}},
            "required": ["doctype"],
        },
    },
    "add_custom_field": {
        "method": "orbitnext.mcp.customization.add_custom_field",
        "scope": "customize",
        "module": "customization",
        "description": "Preview (dry_run=true) or add a custom_ field to a business DocType.",
        "parameters": {
            "type": "object",
            "properties": {
                "doctype": {"type": "string"},
                "fieldname": {"type": "string"},
                "label": {"type": "string"},
                "fieldtype": {"type": "string"},
                "dry_run": {"type": "boolean"},
            },
            "required": ["doctype", "fieldname", "label"],
        },
    },
    "create_approval_workflow": {
        "method": "orbitnext.mcp.customization.create_approval_workflow",
        "scope": "customize",
        "module": "workflow",
        "description": "Preview (dry_run=true) or create a multi-step approval workflow.",
        "parameters": {
            "type": "object",
            "properties": {
                "doctype": {"type": "string"},
                "workflow_name": {"type": "string"},
                "approver_role": {"type": "string"},
                "dry_run": {"type": "boolean"},
            },
            "required": ["doctype", "workflow_name"],
        },
    },
    "list_sales_orders": {
        "method": "orbitnext.mcp.operations.list_sales_orders",
        "scope": "read",
        "module": "sales_pos",
        "description": "List recent Sales Orders with totals and status.",
        "parameters": {"type": "object", "properties": {"limit": {"type": "integer"}}},
    },
    "list_open_purchase_orders": {
        "method": "orbitnext.mcp.operations.list_open_purchase_orders",
        "scope": "read",
        "module": "procurement",
        "description": "List open supplier Purchase Orders.",
        "parameters": {"type": "object", "properties": {"limit": {"type": "integer"}}},
    },
    "get_work_orders": {
        "method": "orbitnext.mcp.operations.get_work_orders",
        "scope": "read",
        "module": "manufacturing",
        "description": "List manufacturing Work Orders and production progress.",
        "parameters": {"type": "object", "properties": {"limit": {"type": "integer"}}},
    },
    "list_projects": {
        "method": "orbitnext.mcp.operations.list_projects",
        "scope": "read",
        "module": "projects",
        "description": "List active Projects and completion percentages.",
        "parameters": {
            "type": "object",
            "properties": {
                "status": {"type": "string"},
                "limit": {"type": "integer"},
            },
        },
    },
    "get_attendance_summary": {
        "method": "orbitnext.mcp.operations.get_attendance_summary",
        "scope": "read",
        "module": "hr",
        "description": "Summarize employee attendance counts over N days.",
        "parameters": {"type": "object", "properties": {"days": {"type": "integer"}}},
    },
    "list_leave_applications": {
        "method": "orbitnext.mcp.operations.list_leave_applications",
        "scope": "read",
        "module": "hr",
        "description": "List employee leave applications by status.",
        "parameters": {
            "type": "object",
            "properties": {
                "status": {"type": "string"},
                "limit": {"type": "integer"},
            },
        },
    },
}


def list_available_models() -> list[dict[str, Any]]:
    """Return all Playground models with live configuration status."""
    models = []
    for item in MODEL_CATALOG:
        key = getattr(MCPConfig, item["env_attr"], "")
        models.append(
            {
                "id": item["id"],
                "label": item["label"],
                "provider": item["provider"],
                "configured": bool(key),
            }
        )
    models.append(
        {
            "id": "orbitnext-router",
            "label": "OrbitNext Smart Router",
            "provider": "Built-in (No API Key)",
            "configured": True,
        }
    )
    return models


def _build_openai_tools(allowed_modules: list[str] | None) -> list[dict[str, Any]]:
    tools = []
    for name, spec in AGENT_TOOLS.items():
        if allowed_modules is not None and spec["module"] not in allowed_modules:
            continue
        tools.append(
            {
                "type": "function",
                "function": {
                    "name": name,
                    "description": spec["description"],
                    "parameters": spec["parameters"],
                },
            }
        )
    return tools


async def run_playground_chat(
    *,
    model_id: str,
    messages: list[dict[str, Any]],
    auth_header: str | None,
    attachment: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Run a multi-turn tool-calling chat using a configured free LLM against live OrbitNext ERP."""
    spec = next((m for m in MODEL_CATALOG if m["id"] == model_id), None)
    if not spec:
        raise FrappeAPIError(f"Unknown model '{model_id}'.")

    api_key = getattr(MCPConfig, spec["env_attr"], "")
    if not api_key:
        raise FrappeAPIError(
            f"{spec['label']} requires {spec['env_attr']} in .env. "
            "Add the free API key or switch to OrbitNext Smart Router."
        )

    entitlement = await verify_and_meter(auth_header, scope="read")
    frappe_auth = auth_header or ""
    if entitlement.get("source") == "supabase":
        if not MCPConfig.FRAPPE_SERVICE_AUTH:
            raise FrappeAPIError(
                "FRAPPE_SERVICE_AUTH is not configured on the MCP server. "
                "Add FRAPPE_SERVICE_AUTH=\"token <API_KEY>:<API_SECRET>\" to .env."
            )
        frappe_auth = MCPConfig.FRAPPE_SERVICE_AUTH

    system_prompt = (
        "You are OrbitNext AI, a friendly, executive-ready ERP assistant connected to the user's "
        "live OrbitNext ERP via MCP tools. Answer clearly in plain English with bullet points. "
        "When modifying ERP forms or workflows, ALWAYS pass dry_run=true first unless the user "
        "explicitly confirms applying changes. If the user uploads a CSV or text file, analyze it "
        "carefully and combine it with live ERP data when helpful."
    )

    llm_messages: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    for msg in messages[-10:]:
        role = msg.get("role")
        content = str(msg.get("content") or "").strip()
        if role in {"user", "assistant"} and content:
            llm_messages.append({"role": role, "content": content})

    if attachment and attachment.get("content"):
        fname = str(attachment.get("name") or "uploaded_file.csv")
        file_text = str(attachment["content"])[:20000]
        llm_messages.append(
            {
                "role": "user",
                "content": (
                    f"[Attached file: {fname}]\n```\n{file_text}\n```\n"
                    "Use this uploaded file data alongside OrbitNext ERP tools to answer."
                ),
            }
        )

    tools_schema = _build_openai_tools(entitlement.get("allowed_modules"))
    tools_called: list[dict[str, Any]] = []

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    if "openrouter.ai" in spec["api_url"]:
        headers["HTTP-Referer"] = MCPConfig.PUBLIC_URL
        headers["X-Title"] = "OrbitNext MCP Playground"

    async with httpx.AsyncClient(timeout=45.0) as client:
        for _round in range(3):
            payload: dict[str, Any] = {
                "model": spec["api_model"],
                "messages": llm_messages,
                "temperature": 0.2,
            }
            if tools_schema:
                payload["tools"] = tools_schema
                payload["tool_choice"] = "auto"

            resp = await client.post(spec["api_url"], headers=headers, json=payload)
            if resp.status_code >= 400:
                detail = resp.text[:300]
                raise FrappeAPIError(
                    f"{spec['label']} API error (HTTP {resp.status_code}): {detail}"
                )

            data = resp.json()
            choice = (data.get("choices") or [{}])[0]
            assistant_msg = choice.get("message") or {}
            tool_calls = assistant_msg.get("tool_calls") or []

            if not tool_calls:
                reply_text = str(assistant_msg.get("content") or "Done.").strip()
                return {
                    "reply": reply_text,
                    "model": spec["label"],
                    "tools_called": tools_called,
                }

            llm_messages.append(
                {
                    "role": "assistant",
                    "content": assistant_msg.get("content") or "",
                    "tool_calls": tool_calls,
                }
            )

            for tc in tool_calls:
                fn = tc.get("function") or {}
                t_name = fn.get("name", "")
                raw_args = fn.get("arguments") or "{}"
                try:
                    t_args = json.loads(raw_args) if isinstance(raw_args, str) else dict(raw_args)
                except Exception:
                    t_args = {}

                t_spec = AGENT_TOOLS.get(t_name)
                if not t_spec:
                    tool_output: Any = {"error": f"Tool '{t_name}' is not available."}
                else:
                    t_start = time.perf_counter()
                    try:
                        await verify_and_meter(
                            auth_header, scope=t_spec["scope"], module_key=t_spec["module"]
                        )
                        tool_output = await call_frappe_method(
                            t_spec["method"],
                            auth_header=frappe_auth,
                            params=t_args,
                            site_name=entitlement.get("site_name"),
                        )
                        elapsed = int((time.perf_counter() - t_start) * 1000)
                        if entitlement.get("workspace_id"):
                            await record_usage_log(
                                workspace_id=entitlement["workspace_id"],
                                token_id=entitlement.get("token_id"),
                                tool_name=t_name,
                                module_key=t_spec["module"],
                                scope=t_spec["scope"],
                                status="success",
                                latency_ms=elapsed,
                            )
                    except Exception as exc:
                        tool_output = {"error": str(exc)}

                tools_called.append({"name": t_name, "arguments": t_args, "result": tool_output})
                llm_messages.append(
                    {
                        "role": "tool",
                        "tool_call_id": tc.get("id", t_name),
                        "content": json.dumps(tool_output, default=str)[:12000],
                    }
                )

    return {
        "reply": "Completed live ERP tool calls. Expand the details below to inspect the results.",
        "model": spec["label"],
        "tools_called": tools_called,
    }
