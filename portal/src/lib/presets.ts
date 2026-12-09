/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

export interface ModuleDef {
  key: string;
  label: string;
  description: string;
}

export const ERP_MODULES: ModuleDef[] = [
  { key: "inventory", label: "Inventory Management", description: "Stock balances, warehouses, reorder alerts & material requests" },
  { key: "sales_pos", label: "Sales & POS", description: "Quotations, sales orders, invoicing & retail transactions" },
  { key: "accounting", label: "Accounting & Finance", description: "Revenue KPIs, overdue receivables, purchase invoices & P&L" },
  { key: "crm", label: "CRM", description: "Customers, leads, opportunities & account summaries" },
  { key: "hr", label: "Human Resources", description: "Attendance summaries, leave applications & employee directory" },
  { key: "procurement", label: "Procurement", description: "Suppliers, open purchase orders & draft PO creation" },
  { key: "manufacturing", label: "Manufacturing", description: "Work orders, BOMs & production tracking" },
  { key: "projects", label: "Project Management", description: "Projects, tasks & progress tracking" },
  { key: "analytics", label: "Analytics & Reporting", description: "Custom KPI dashboard charts & number cards" },
  { key: "workflow", label: "Workflow Automation", description: "Pending approvals & AI-generated approval workflows" },
  { key: "customization", label: "ERP Customization", description: "DocType schemas & safe custom_* fields with dry-run preview" },
];

export const INDUSTRY_PRESETS: Record<string, string[]> = {
  Automotive: ["inventory", "sales_pos", "crm", "accounting", "workflow", "customization"],
  "Retail & Wholesale": ["inventory", "sales_pos", "procurement", "accounting", "analytics"],
  "Tea & Agriculture": ["manufacturing", "inventory", "procurement", "accounting", "analytics"],
  Manufacturing: ["manufacturing", "inventory", "procurement", "accounting", "analytics"],
  Hospitality: ["procurement", "accounting", "hr", "inventory", "analytics"],
  Construction: ["projects", "procurement", "hr", "accounting", "analytics"],
  "Professional Services": ["crm", "projects", "accounting", "analytics"],
  Other: ["accounting", "crm", "inventory", "analytics"],
};

export const PLANS = [
  {
    id: "beta_free",
    name: "Early Access Beta",
    price: "Free",
    calls: "1,000 calls/mo",
    tokens: "3 MCP tokens",
    features: ["1 Sandbox Workspace", "Up to 4 ERP Modules", "Read + Sandbox Drafts & Customization"],
  },
  {
    id: "starter",
    name: "Starter",
    price: "$29 / mo",
    calls: "3,000 calls/mo",
    tokens: "5 MCP tokens",
    features: ["1 Production + 1 Sandbox", "Up to 5 ERP Modules", "Read-Only Business Insights"],
  },
  {
    id: "pro",
    name: "Pro",
    price: "$79 / mo",
    calls: "15,000 calls/mo",
    tokens: "20 MCP tokens",
    features: ["2 Production + 1 Sandbox", "All 11 ERP Modules", "Draft-Only Writes + Sandbox Customization"],
  },
  {
    id: "enterprise",
    name: "Enterprise",
    price: "$199+ / mo",
    calls: "Unlimited calls",
    tokens: "Unlimited tokens",
    features: ["Unlimited Workspaces", "All 11 Modules + Custom Tools", "Production AI Customization & SLA"],
  },
];

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function generateOrbitToken(env: "sandbox" | "production"): {
  plaintext: string;
  prefix: string;
} {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const tag = env === "production" ? "orb_live_" : "orb_sbx_";
  const plaintext = `${tag}${hex}`;
  return { plaintext, prefix: plaintext.slice(0, 14) };
}
