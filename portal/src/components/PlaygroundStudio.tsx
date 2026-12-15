/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

import { type ChangeEvent, type FormEvent, useEffect, useRef, useState } from "react";
import {
  Bot,
  Check,
  Code2,
  Copy,
  Cpu,
  FileSpreadsheet,
  Loader2,
  MessageSquare,
  Paperclip,
  Play,
  Search,
  Send,
  Sparkles,
  User as UserIcon,
  Wrench,
  X,
  Zap,
} from "lucide-react";

import {
  PROMPT_TEMPLATES,
  TOOL_CATALOG,
  type ToolCatalogItem,
} from "../lib/prompts";

interface PlaygroundStudioProps {
  token: string;
  onTokenChange: (val: string) => void;
  selectedToolName?: string;
  selectedToolArgs?: Record<string, unknown>;
  incomingPrompt?: { id: number; text: string };
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  modelLabel?: string;
  attachmentName?: string;
  toolsUsed?: string[];
  statusCode?: number;
  latencyMs?: number;
  rawJson?: string;
  isError?: boolean;
}

interface ModelOption {
  id: string;
  label: string;
  provider: string;
  configured: boolean;
}

interface AttachedFile {
  name: string;
  size: number;
  rows: number;
  content: string;
}

const DEFAULT_MODELS: ModelOption[] = [
  { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite", provider: "Google AI Studio (Free)", configured: false },
  { id: "gemini-3-flash-preview", label: "Gemini 3 Flash", provider: "Google AI Studio (Free)", configured: false },
  { id: "openai/gpt-oss-120b", label: "GPT-OSS 120B", provider: "Groq (Ultra-Fast Free)", configured: false },
  { id: "qwen/qwen3.8-27b", label: "Qwen 3.8 27B", provider: "Groq (Tool-Calling Free)", configured: false },
  { id: "openai/gpt-oss-20b", label: "GPT-OSS 20B", provider: "Groq (Fast Free)", configured: false },
  { id: "nvidia/nemotron-3.5-lightning:free", label: "Nemotron 3.5 Lightning", provider: "OpenRouter (Free)", configured: false },
  { id: "orbitnext-router", label: "OrbitNext Smart Router", provider: "Built-in (No API Key)", configured: true },
];

function buildDefaultArgs(tool: ToolCatalogItem): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const p of tool.params) {
    if (p.defaultValue !== undefined) {
      out[p.name] = p.defaultValue;
    }
  }
  return out;
}

/** Route a plain-English user prompt to the matching live OrbitNext MCP tool. */
function matchPromptToTool(prompt: string): {
  method: "tools/call" | "tools/list";
  toolName?: string;
  args?: Record<string, unknown>;
} {
  const q = prompt.toLowerCase();

  if (q.includes("list tools") || q.includes("what tools") || q.includes("capabilities")) {
    return { method: "tools/list" };
  }
  if (q.includes("overdue") || q.includes("unpaid") || q.includes("owe")) {
    return { method: "tools/call", toolName: "list_overdue_invoices", args: { limit: 20 } };
  }
  if (q.includes("stock") || q.includes("inventory") || q.includes("reorder") || q.includes("warehouse")) {
    return { method: "tools/call", toolName: "check_stock_balance", args: { limit: 20 } };
  }
  if (q.includes("approval workflow") || q.includes("workflow")) {
    return {
      method: "tools/call",
      toolName: "create_approval_workflow",
      args: {
        doctype: "Purchase Order",
        workflow_name: "PO Manager Approval",
        approver_role: "Purchase Manager",
        dry_run: true,
      },
    };
  }
  if (q.includes("custom field") || q.includes("plate") || q.includes("add field") || q.includes("add a")) {
    return {
      method: "tools/call",
      toolName: "add_custom_field",
      args: {
        doctype: "Sales Invoice",
        fieldname: "vehicle_plate_number",
        label: "Vehicle Plate Number",
        fieldtype: "Data",
        dry_run: true,
      },
    };
  }
  if (q.includes("number card") || q.includes("kpi card")) {
    return {
      method: "tools/call",
      toolName: "create_number_card",
      args: {
        label: "Submitted Sales Invoices",
        document_type: "Sales Invoice",
        function: "Sum",
        aggregate_function_based_on: "grand_total",
        dry_run: true,
      },
    };
  }
  if (q.includes("chart") || q.includes("bar chart") || q.includes("graph")) {
    return {
      method: "tools/call",
      toolName: "create_dashboard_chart",
      args: {
        chart_name: "Monthly Sales Trend",
        document_type: "Sales Invoice",
        based_on: "posting_date",
        value_based_on: "grand_total",
        type: "Bar",
        dry_run: true,
      },
    };
  }
  if (q.includes("schema") || q.includes("what fields") || q.includes("inspect")) {
    return { method: "tools/call", toolName: "get_doctype_schema", args: { doctype: "Sales Invoice" } };
  }
  if (q.includes("pending approval") || q.includes("approvals")) {
    return { method: "tools/call", toolName: "get_pending_approvals", args: { limit: 20 } };
  }
  if (q.includes("purchase order") || q.includes("supplier")) {
    return { method: "tools/call", toolName: "list_open_purchase_orders", args: { limit: 20 } };
  }
  if (q.includes("sales order")) {
    return { method: "tools/call", toolName: "list_sales_orders", args: { limit: 15 } };
  }
  if (q.includes("work order") || q.includes("factory") || q.includes("manufacturing") || q.includes("production")) {
    return { method: "tools/call", toolName: "get_work_orders", args: { limit: 20 } };
  }
  if (q.includes("project") || q.includes("site")) {
    return { method: "tools/call", toolName: "list_projects", args: { status: "Open", limit: 20 } };
  }
  if (q.includes("attendance")) {
    return { method: "tools/call", toolName: "get_attendance_summary", args: { days: 7 } };
  }
  if (q.includes("leave")) {
    return { method: "tools/call", toolName: "list_leave_applications", args: { status: "Open", limit: 20 } };
  }
  if (q.includes("customer") || q.includes("lead")) {
    return {
      method: "tools/call",
      toolName: "search_documents",
      args: { doctype: q.includes("lead") ? "Lead" : "Customer", query: "", limit: 15 },
    };
  }
  return { method: "tools/call", toolName: "get_company_kpis", args: { days: 30 } };
}

function formatNum(val: unknown): string {
  const n = Number(val);
  if (Number.isNaN(n)) return String(val ?? 0);
  return n.toLocaleString();
}

/** Convert raw MCP JSON tool responses into a friendly conversational chatbot reply. */
function formatConversationalReply(toolName: string, rawText: string): string {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(rawText) as Record<string, unknown>;
  } catch {
    return rawText;
  }

  const company = data.company ? ` for ${String(data.company)}` : "";

  if (toolName === "list_overdue_invoices") {
    const count = Number(data.count ?? 0);
    const total = formatNum(data.total_overdue_amount ?? 0);
    if (count === 0) {
      return `Great news! There are currently 0 overdue customer invoices${company}. All customer accounts are up to date.`;
    }
    const items = (Array.isArray(data.invoices) ? data.invoices : []) as Record<string, unknown>[];
    const lines = items
      .slice(0, 5)
      .map(
        (inv) =>
          `• ${String(inv.name || "Invoice")} — ${String(inv.customer || "Customer")} (Outstanding: ${formatNum(inv.outstanding_amount ?? inv.grand_total)})`,
      )
      .join("\n");
    return `You have ${count} overdue invoice${count === 1 ? "" : "s"}${company} totaling ${total}:\n\n${lines}`;
  }

  if (toolName === "get_company_kpis") {
    const days = data.period_days ?? 30;
    return [
      `Here is your ${days}-day business summary${company}:`,
      `• Total Sales Revenue: ${formatNum(data.total_sales ?? data.sales_revenue ?? 0)}`,
      `• Sales Invoices: ${formatNum(data.sales_invoice_count ?? data.invoice_count ?? 0)}`,
      `• Outstanding Receivables: ${formatNum(data.outstanding_receivables ?? data.total_outstanding ?? 0)}`,
      `• Overdue Invoices: ${formatNum(data.overdue_invoice_count ?? 0)}`,
    ].join("\n");
  }

  if (toolName === "check_stock_balance") {
    const items = (Array.isArray(data.items) ? data.items : []) as Record<string, unknown>[];
    if (items.length === 0) {
      return `I checked your warehouses${company}, and there are currently no stock balance records yet. Once you receive or add inventory items in OrbitNext ERP, they will appear here.`;
    }
    const lines = items
      .slice(0, 6)
      .map(
        (it) =>
          `• ${String(it.item_code || it.item_name)} — ${formatNum(it.actual_qty)} units (${String(it.warehouse || "Warehouse")})`,
      )
      .join("\n");
    return `Here is your current stock summary (${items.length} item record${items.length === 1 ? "" : "s"} found):\n\n${lines}`;
  }

  if (
    toolName === "add_custom_field" ||
    toolName === "create_approval_workflow" ||
    toolName === "create_number_card" ||
    toolName === "create_dashboard_chart"
  ) {
    const dryRun = Boolean(data.dry_run);
    const title = String(
      data.label || data.workflow_name || data.chart_name || data.fieldname || "customization",
    );
    const doctype = data.doctype || data.document_type ? ` on ${String(data.doctype || data.document_type)}` : "";
    if (dryRun) {
      return `Safe Dry-Run Preview ready! I simulated creating "${title}"${doctype}. No changes were saved to your ERP yet — expand the JSON below to inspect the exact configuration before applying.`;
    }
    return `Done! "${title}"${doctype} has been created in OrbitNext ERP.`;
  }

  if (toolName === "get_doctype_schema") {
    const fields = Array.isArray(data.fields) ? data.fields : [];
    const sample = (fields as Record<string, unknown>[])
      .slice(0, 8)
      .map((f) => `${String(f.label || f.fieldname)} (${String(f.fieldtype)})`)
      .join(", ");
    return `I inspected ${String(data.doctype || "this form")} — it has ${fields.length} fields. Key fields include: ${sample}${fields.length > 8 ? ", and more." : "."}`;
  }

  if (toolName === "get_pending_approvals") {
    const count = Number(data.count ?? (Array.isArray(data.items) ? data.items.length : 0));
    if (count === 0) {
      return "You're all caught up! There are currently 0 pending approvals waiting in OrbitNext ERP.";
    }
    return `You have ${count} item${count === 1 ? "" : "s"} waiting for approval in OrbitNext ERP. Expand the JSON below for full document details.`;
  }

  // Generic readable summary for list/search tools
  const listKey = Object.keys(data).find((k) => Array.isArray(data[k]));
  if (listKey) {
    const arr = data[listKey] as Record<string, unknown>[];
    if (arr.length === 0) {
      return `I checked your OrbitNext ERP${company} and found 0 ${listKey.replace(/_/g, " ")} right now.`;
    }
    const preview = arr
      .slice(0, 5)
      .map((row) => {
        const name = row.name || row.title || row.customer || row.project_name || row.item_code || "Record";
        const extra = row.status || row.grand_total || row.employee_name || "";
        return `• ${String(name)}${extra ? ` — ${String(extra)}` : ""}`;
      })
      .join("\n");
    return `Found ${arr.length} ${listKey.replace(/_/g, " ")}${company}:\n\n${preview}`;
  }

  // Fallback key-value summary
  const pairs = Object.entries(data)
    .slice(0, 6)
    .map(([k, v]) => `• ${k.replace(/_/g, " ")}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
    .join("\n");
  return `Here is what OrbitNext ERP returned:\n\n${pairs}`;
}

export function PlaygroundStudio({
  token,
  onTokenChange,
  selectedToolName,
  selectedToolArgs,
  incomingPrompt,
  copiedId,
  onCopy,
}: PlaygroundStudioProps) {
  const [mode, setMode] = useState<"chat" | "guided" | "raw">("chat");
  const [models, setModels] = useState<ModelOption[]>(DEFAULT_MODELS);
  const [selectedModel, setSelectedModel] = useState<string>("orbitnext-router");
  const [chatInput, setChatInput] = useState("");
  const [attachedFile, setAttachedFile] = useState<AttachedFile | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Hi! Choose your preferred AI model above, upload a CSV/JSON file if you'd like, and ask me anything about your OrbitNext ERP in plain English.",
    },
  ]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch("/mcp/models")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { models?: ModelOption[] } | null) => {
        if (!data?.models?.length) return;
        setModels(data.models);
        const firstReady = data.models.find((m) => m.configured && m.id !== "orbitnext-router");
        if (firstReady) setSelectedModel(firstReady.id);
      })
      .catch(() => {
        // Keep default fallback list if offline
      });
  }, []);

  // Guided Tool Form state
  const [toolSearch, setToolSearch] = useState("");
  const [activeTool, setActiveTool] = useState<ToolCatalogItem>(TOOL_CATALOG[0]);
  const [formValues, setFormValues] = useState<Record<string, unknown>>(
    buildDefaultArgs(TOOL_CATALOG[0]),
  );

  // Raw mode state
  const [rawMethod, setRawMethod] = useState("tools/list");
  const [rawParams, setRawParams] = useState("{}");

  // Execution state
  const [running, setRunning] = useState(false);
  const [statusInfo, setStatusInfo] = useState<{ code: number; latencyMs: number } | null>(null);
  const [output, setOutput] = useState("");

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    if (!selectedToolName) return;
    const found = TOOL_CATALOG.find((t) => t.name === selectedToolName);
    if (found) {
      setActiveTool(found);
      setFormValues({ ...buildDefaultArgs(found), ...(selectedToolArgs || {}) });
    }
  }, [selectedToolName, selectedToolArgs]);

  useEffect(() => {
    if (!incomingPrompt?.text) return;
    setMode("chat");
    setChatInput(incomingPrompt.text);
  }, [incomingPrompt]);

  async function callMcpRaw(method: string, params: Record<string, unknown>) {
    const started = performance.now();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (token.trim()) {
      headers.Authorization =
        token.startsWith("Bearer ") || token.startsWith("token ")
          ? token.trim()
          : `Bearer ${token.trim()}`;
    }
    const resp = await fetch("/mcp", {
      method: "POST",
      headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
    });
    const text = await resp.text();
    const latencyMs = Math.round(performance.now() - started);

    const dataLine = text
      .split("\n")
      .find((line) => line.startsWith("data:"))
      ?.replace(/^data:\s*/, "");

    let parsed: Record<string, unknown> | null = null;
    let pretty = text;
    try {
      parsed = JSON.parse(dataLine || text) as Record<string, unknown>;
      pretty = JSON.stringify(parsed, null, 2);
    } catch {
      pretty = text;
    }
    return { status: resp.status, latencyMs, parsed, pretty };
  }

  function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 512 * 1024) {
      setMessages((prev) => [
        ...prev,
        {
          id: `f-err-${Date.now()}`,
          role: "assistant",
          text: "Please upload a CSV, JSON, or text file smaller than 512 KB.",
          isError: true,
        },
      ]);
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      const rows = content
        .split(/\r?\n/)
        .filter((line) => line.trim().length > 0).length;
      setAttachedFile({ name: file.name, size: file.size, rows, content });
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  async function sendChatPrompt(promptText: string) {
    const trimmed = promptText.trim();
    if ((!trimmed && !attachedFile) || running) return;

    const effectivePrompt =
      trimmed || `Analyze the uploaded file (${attachedFile?.name}) and summarize key insights.`;
    const fileSnapshot = attachedFile;

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: effectivePrompt,
      attachmentName: fileSnapshot?.name,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setChatInput("");
    setAttachedFile(null);
    setRunning(true);

    try {
      // Path A: Real Free LLM via /mcp/chat (Gemini, Groq, OpenRouter)
      if (selectedModel !== "orbitnext-router") {
        const started = performance.now();
        const headers: Record<string, string> = { "Content-Type": "application/json" };
        if (token.trim()) {
          headers.Authorization =
            token.startsWith("Bearer ") || token.startsWith("token ")
              ? token.trim()
              : `Bearer ${token.trim()}`;
        }
        const resp = await fetch("/mcp/chat", {
          method: "POST",
          headers,
          body: JSON.stringify({
            model: selectedModel,
            messages: nextHistory
              .filter((m) => m.id !== "welcome")
              .map((m) => ({ role: m.role, content: m.text })),
            attachment: fileSnapshot
              ? { name: fileSnapshot.name, content: fileSnapshot.content }
              : null,
          }),
        });
        const latencyMs = Math.round(performance.now() - started);
        const data = (await resp.json()) as {
          reply?: string;
          model?: string;
          tools_called?: { name: string }[];
          error?: string;
        };
        if (!resp.ok || data.error) {
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: "assistant",
              text: data.error || `LLM request failed (HTTP ${resp.status}).`,
              statusCode: resp.status,
              latencyMs,
              isError: true,
            },
          ]);
        } else {
          const usedTools = (data.tools_called || []).map((t) => t.name);
          setMessages((prev) => [
            ...prev,
            {
              id: `a-${Date.now()}`,
              role: "assistant",
              text: data.reply || "Done.",
              modelLabel: data.model,
              toolsUsed: usedTools,
              statusCode: resp.status,
              latencyMs,
              rawJson: JSON.stringify(data, null, 2),
              isError: false,
            },
          ]);
        }
        return;
      }

      // Path B: Built-in OrbitNext Smart Router (Zero API Key)
      if (fileSnapshot && !trimmed) {
        const lines = fileSnapshot.content.split(/\r?\n/).filter((l) => l.trim());
        const header = lines[0] || "";
        const dataRows = Math.max(0, lines.length - 1);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            modelLabel: "OrbitNext Smart Router",
            text: `I read "${fileSnapshot.name}" (${dataRows} data row${dataRows === 1 ? "" : "s"}).\n• Columns / First line: ${header.slice(0, 140)}\n\nSelect Gemini 2.5 Flash or Llama 3.3 70B in the model dropdown above to analyze this CSV deeply or import rows directly into OrbitNext ERP!`,
          },
        ]);
        return;
      }

      const route = matchPromptToTool(effectivePrompt);
      const res =
        route.method === "tools/list"
          ? await callMcpRaw("tools/list", {})
          : await callMcpRaw("tools/call", {
              name: route.toolName,
              arguments: route.args || {},
            });

      const resultObj = (res.parsed?.result || {}) as {
        isError?: boolean;
        content?: { text?: string }[];
        tools?: unknown[];
      };
      const isErr = Boolean(resultObj.isError) || res.status >= 400;
      let summary = "";

      if (route.method === "tools/list" && Array.isArray(resultObj.tools)) {
        summary = `Connected to OrbitNext MCP! ${resultObj.tools.length} live ERP tools are ready to assist you.`;
      } else if (Array.isArray(resultObj.content) && resultObj.content[0]?.text) {
        const rawText = resultObj.content[0].text;
        summary = isErr ? rawText : formatConversationalReply(route.toolName || "", rawText);
      } else {
        summary = isErr
          ? `Request failed with HTTP ${res.status}.`
          : "Completed live OrbitNext MCP request.";
      }

      if (fileSnapshot && !isErr) {
        summary += `\n\n(Attached file "${fileSnapshot.name}" with ${fileSnapshot.rows} lines received — switch to Gemini 2.5 Flash or Groq Llama 3.3 70B above for full AI file analysis.)`;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          text: summary,
          modelLabel: "OrbitNext Smart Router",
          toolsUsed: route.toolName ? [route.toolName] : [],
          statusCode: res.status,
          latencyMs: res.latencyMs,
          rawJson: res.pretty,
          isError: isErr,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          text: `Could not reach MCP gateway: ${String(err)}`,
          isError: true,
        },
      ]);
    } finally {
      setRunning(false);
    }
  }

  function handleChatSubmit(e: FormEvent) {
    e.preventDefault();
    void sendChatPrompt(chatInput);
  }

  async function executeToolOutput(method: string, params: Record<string, unknown>) {
    setRunning(true);
    setOutput("");
    setStatusInfo(null);
    try {
      const res = await callMcpRaw(method, params);
      setStatusInfo({ code: res.status, latencyMs: res.latencyMs });
      setOutput(res.pretty);
    } catch (err) {
      setOutput(String(err));
    } finally {
      setRunning(false);
    }
  }

  function runGuidedTool() {
    const cleanedArgs: Record<string, unknown> = {};
    for (const p of activeTool.params) {
      const val = formValues[p.name];
      if (val === "" || val === undefined) continue;
      if (p.type === "number") cleanedArgs[p.name] = Number(val);
      else if (p.type === "boolean") cleanedArgs[p.name] = Boolean(val);
      else cleanedArgs[p.name] = val;
    }
    void executeToolOutput("tools/call", { name: activeTool.name, arguments: cleanedArgs });
  }

  function runRawRequest() {
    try {
      const parsed = JSON.parse(rawParams || "{}");
      void executeToolOutput(rawMethod, parsed);
    } catch (err) {
      setOutput(`Invalid JSON params: ${String(err)}`);
    }
  }

  const filteredTools = TOOL_CATALOG.filter(
    (t) =>
      t.name.toLowerCase().includes(toolSearch.toLowerCase()) ||
      t.module.toLowerCase().includes(toolSearch.toLowerCase()) ||
      t.description.toLowerCase().includes(toolSearch.toLowerCase()),
  );

  const starterPrompts = PROMPT_TEMPLATES.slice(0, 6);

  return (
    <div className="max-w-6xl space-y-5">
      {/* Top Credential & Mode Switcher */}
      <section className="rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-4 sm:p-5 shadow-sm space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex-1">
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1">
              MCP Token or Frappe API Key
            </label>
            <div className="relative">
              <input
                type="password"
                value={token}
                onChange={(e) => onTokenChange(e.target.value)}
                placeholder="Paste orb_sbx_... or Frappe 'token API_KEY:API_SECRET'"
                className="w-full pl-3.5 pr-9 py-2 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
              />
              {token && (
                <button
                  type="button"
                  onClick={() => onTokenChange("")}
                  title="Clear token / API key"
                  aria-label="Clear token / API key"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-500 hover:text-rose-500 transition"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:pt-5">
            <button
              type="button"
              disabled={running}
              onClick={() => {
                if (mode === "chat") {
                  void sendChatPrompt("List available tools and capabilities");
                } else {
                  void executeToolOutput("tools/list", {});
                }
              }}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-60"
            >
              <Zap className="w-3.5 h-3.5" />
              Test Connection
            </button>

            <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10">
              {(
                [
                  { id: "chat", label: "Chat", icon: MessageSquare },
                  { id: "guided", label: "Tool Form", icon: Wrench },
                  { id: "raw", label: "Raw JSON", icon: Code2 },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`px-3 py-1 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                      mode === m.id
                        ? "bg-white dark:bg-orbit-elevated text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {m.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* MODE 1: Interactive Prompt Chat Interface */}
      {mode === "chat" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Chat Window */}
          <section className="lg:col-span-8 rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 shadow-sm flex flex-col h-[560px] overflow-hidden">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-orbit-primary dark:text-orbit-cyan" />
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  OrbitNext AI Playground
                </span>
              </div>

              {/* LLM Model Selector Dropdown */}
              <div className="flex items-center gap-2">
                <Cpu className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <select
                  aria-label="Select AI Model"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
                >
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.configured ? "● " : "○ "}
                      {m.label} — {m.provider}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  {msg.role === "assistant" && (
                    <div className="w-8 h-8 rounded-xl bg-orbit-primary/15 dark:bg-orbit-primary/25 text-orbit-primary dark:text-orbit-cyan flex items-center justify-center shrink-0 mt-0.5">
                      <Bot className="w-4 h-4" />
                    </div>
                  )}

                  <div
                    className={`max-w-[85%] rounded-2xl p-3.5 text-xs sm:text-sm space-y-2 ${
                      msg.role === "user"
                        ? "bg-orbit-primary text-white"
                        : msg.isError
                          ? "bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/40 text-rose-900 dark:text-rose-200"
                          : "bg-slate-100 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10 text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {msg.attachmentName && (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/15 text-[11px] font-semibold">
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        <span>{msg.attachmentName}</span>
                      </div>
                    )}
                    <p className="leading-relaxed whitespace-pre-wrap break-words">{msg.text}</p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {msg.role === "user" && (
                        <button
                          type="button"
                          onClick={() => onCopy(`chat-u-${msg.id}`, msg.text)}
                          className="text-[11px] text-blue-100 hover:text-white inline-flex items-center gap-1 font-medium"
                        >
                          {copiedId === `chat-u-${msg.id}` ? (
                            <Check className="w-3 h-3" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          {copiedId === `chat-u-${msg.id}` ? "Copied" : "Copy prompt"}
                        </button>
                      )}
                      {msg.modelLabel && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 dark:bg-orbit-primary/20 text-blue-900 dark:text-orbit-glow">
                          {msg.modelLabel}
                        </span>
                      )}
                      {msg.statusCode !== undefined && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            msg.statusCode < 400 && !msg.isError
                              ? "bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                              : "bg-rose-100 dark:bg-rose-500/20 text-rose-800 dark:text-rose-300"
                          }`}
                        >
                          HTTP {msg.statusCode} · {msg.latencyMs} ms
                        </span>
                      )}
                    </div>

                    {msg.rawJson && (
                      <details className="pt-1">
                        <summary className="cursor-pointer text-[11px] font-semibold text-orbit-primary dark:text-orbit-cyan">
                          View raw JSON response
                        </summary>
                        <pre className="mt-2 p-3 rounded-xl bg-slate-950 text-emerald-300 text-[11px] font-mono overflow-x-auto max-h-56">
                          {msg.rawJson}
                        </pre>
                      </details>
                    )}
                  </div>

                  {msg.role === "user" && (
                    <div className="w-8 h-8 rounded-xl bg-slate-200 dark:bg-white/10 text-slate-800 dark:text-white flex items-center justify-center shrink-0 mt-0.5">
                      <UserIcon className="w-4 h-4" />
                    </div>
                  )}
                </div>
              ))}

              {running && (
                <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <Loader2 className="w-4 h-4 animate-spin text-orbit-primary dark:text-orbit-cyan" />
                  <span>Running against OrbitNext ERP...</span>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Chat Input Box + CSV/File Upload */}
            <div className="border-t border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-orbit-canvas/60">
              {attachedFile && (
                <div className="px-4 pt-3 flex items-center gap-2">
                  <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 dark:bg-orbit-primary/20 border border-blue-200 dark:border-orbit-primary/40 text-xs font-semibold text-blue-900 dark:text-orbit-glow">
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>{attachedFile.name}</span>
                    <span className="text-[10px] opacity-80">({attachedFile.rows} lines)</span>
                    <button
                      type="button"
                      onClick={() => setAttachedFile(null)}
                      aria-label="Remove attached file"
                      className="hover:text-rose-500"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </span>
                </div>
              )}
              <form
                onSubmit={handleChatSubmit}
                className="p-3 sm:p-4 flex items-center gap-2"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.tsv,.json,.txt,.md"
                  onChange={handleFileSelect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Upload CSV, JSON, or text file"
                  aria-label="Upload CSV, JSON, or text file"
                  className="p-2.5 rounded-xl bg-white dark:bg-orbit-surface border border-slate-300 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:border-orbit-primary hover:text-orbit-primary transition shrink-0"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Write your prompt or upload a CSV... (e.g. 'Who owes us money?')"
                  className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-orbit-surface border border-slate-300 dark:border-white/15 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
                />
                <button
                  type="submit"
                  disabled={running || (!chatInput.trim() && !attachedFile)}
                  className="px-4 py-2.5 rounded-xl bg-orbit-primary hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 shadow-sm transition disabled:opacity-50 shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Send</span>
                </button>
              </form>
            </div>
          </section>

          {/* Right: Clickable & Copyable Prompt Suggestions */}
          <aside className="lg:col-span-4 rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-4 shadow-sm flex flex-col max-h-[560px]">
            <div className="mb-3">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Starter Prompts
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                Click <strong>Try</strong> to send in chat, or <strong>Copy</strong> to paste into
                your AI client.
              </p>
            </div>
            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
              {starterPrompts.map((tpl) => {
                const isCopied = copiedId === `pg-tpl-${tpl.id}`;
                return (
                  <div
                    key={tpl.id}
                    className="p-3 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10 space-y-2"
                  >
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {tpl.title}
                    </div>
                    <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                      &ldquo;{tpl.prompt}&rdquo;
                    </p>
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={running}
                        onClick={() => void sendChatPrompt(tpl.prompt)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-orbit-primary hover:bg-blue-700 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition disabled:opacity-50"
                      >
                        <Play className="w-3 h-3" /> Try
                      </button>
                      <button
                        type="button"
                        onClick={() => onCopy(`pg-tpl-${tpl.id}`, tpl.prompt)}
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300/80 dark:hover:bg-white/15 text-slate-900 dark:text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition"
                      >
                        {isCopied ? (
                          <Check className="w-3 h-3 text-emerald-500" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        {isCopied ? "Copied" : "Copy"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </aside>
        </div>
      )}

      {/* MODE 2: Visual Tool Form */}
      {mode === "guided" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-5 rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-4 shadow-sm flex flex-col max-h-[520px]">
            <div className="relative mb-3">
              <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={toolSearch}
                onChange={(e) => setToolSearch(e.target.value)}
                placeholder="Search tools or modules..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {filteredTools.map((tool) => {
                const selected = activeTool.name === tool.name;
                return (
                  <button
                    key={tool.name}
                    type="button"
                    onClick={() => {
                      setActiveTool(tool);
                      setFormValues(buildDefaultArgs(tool));
                    }}
                    className={`w-full text-left p-3 rounded-xl border transition ${
                      selected
                        ? "bg-blue-50 dark:bg-orbit-primary/20 border-orbit-primary text-slate-900 dark:text-white shadow-sm"
                        : "bg-slate-50/70 dark:bg-orbit-canvas/70 border-slate-200/80 dark:border-white/5 hover:border-orbit-primary/40"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-xs font-mono font-bold text-orbit-primary dark:text-orbit-cyan truncate">
                        {tool.name}
                      </code>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-300 shrink-0">
                        {tool.module}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                      {tool.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-5 shadow-sm space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <code className="text-sm font-mono font-bold text-orbit-primary dark:text-orbit-cyan">
                  {activeTool.name}
                </code>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {activeTool.description}
                </p>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                scope: {activeTool.scope}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {activeTool.params.map((p) => (
                <div key={p.name} className={p.type === "boolean" ? "sm:col-span-2" : ""}>
                  {p.type === "boolean" ? (
                    <label className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formValues[p.name])}
                        onChange={(e) =>
                          setFormValues({ ...formValues, [p.name]: e.target.checked })
                        }
                        className="w-4 h-4 accent-orbit-primary"
                      />
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {p.label}
                      </span>
                    </label>
                  ) : p.type === "select" ? (
                    <label className="block">
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {p.label}
                      </span>
                      <select
                        value={String(formValues[p.name] ?? p.defaultValue ?? "")}
                        onChange={(e) =>
                          setFormValues({ ...formValues, [p.name]: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-xs sm:text-sm text-slate-900 dark:text-white"
                      >
                        {(p.options || []).map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="block">
                      <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {p.label}
                      </span>
                      <input
                        type={p.type === "number" ? "number" : "text"}
                        value={String(formValues[p.name] ?? "")}
                        placeholder={p.placeholder}
                        onChange={(e) =>
                          setFormValues({ ...formValues, [p.name]: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-xs sm:text-sm text-slate-900 dark:text-white"
                      />
                    </label>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={running}
              onClick={runGuidedTool}
              className="py-2.5 px-5 rounded-xl bg-orbit-primary hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 shadow-sm transition disabled:opacity-60"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
              <span>{running ? "Executing..." : `Run ${activeTool.name}`}</span>
            </button>
          </div>
        </div>
      )}

      {/* MODE 3: Raw JSON-RPC */}
      {mode === "raw" && (
        <div className="rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-5 shadow-sm space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={rawMethod}
              onChange={(e) => setRawMethod(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-sm text-slate-900 dark:text-white"
            >
              <option value="tools/list">tools/list</option>
              <option value="prompts/list">prompts/list</option>
              <option value="tools/call">tools/call</option>
            </select>
            <input
              type="text"
              value={rawParams}
              onChange={(e) => setRawParams(e.target.value)}
              placeholder='{"name":"get_company_kpis","arguments":{"days":30}}'
              className="md:col-span-2 px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-sm font-mono text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="button"
            disabled={running}
            onClick={runRawRequest}
            className="py-2.5 px-5 rounded-xl bg-orbit-primary hover:bg-blue-700 text-white text-sm font-semibold inline-flex items-center gap-2 transition disabled:opacity-60"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            {running ? "Executing..." : "Run Raw JSON-RPC"}
          </button>
        </div>
      )}

      {/* Formatted Output Panel (for Tool Form & Raw JSON modes) */}
      {mode !== "chat" && output && (
        <section className="rounded-2xl bg-slate-950 border border-slate-800 dark:border-white/10 overflow-hidden shadow-lg">
          <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-white">Live MCP Response</span>
              {statusInfo && (
                <>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      statusInfo.code < 400
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "bg-rose-500/20 text-rose-300"
                    }`}
                  >
                    HTTP {statusInfo.code}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {statusInfo.latencyMs} ms
                  </span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => onCopy("pg-out", output)}
              className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-semibold inline-flex items-center gap-1"
            >
              {copiedId === "pg-out" ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedId === "pg-out" ? "Copied" : "Copy JSON"}</span>
            </button>
          </div>
          <pre className="p-4 text-xs text-emerald-300 font-mono overflow-x-auto max-h-96 leading-relaxed">
            {output}
          </pre>
        </section>
      )}
    </div>
  );
}
