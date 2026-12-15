/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

export type PromptCategory =
  | "Dashboards"
  | "Inventory"
  | "Finance"
  | "Sales & CRM"
  | "ERP Customization"
  | "Workflow Automation"
  | "Operations";

export type SafetyBadge = "Read Only" | "Draft Safe" | "Safe Dry-Run";

export interface PromptTemplate {
  id: string;
  title: string;
  industry: string;
  category: PromptCategory;
  safety: SafetyBadge;
  summary: string;
  prompt: string;
  toolsUsed: string[];
  playgroundTool: string;
  playgroundArgs: Record<string, unknown>;
}

export interface ToolParamSpec {
  name: string;
  label: string;
  type: "text" | "number" | "boolean" | "select";
  placeholder?: string;
  defaultValue?: string | number | boolean;
  options?: string[];
  required?: boolean;
}

export interface ToolCatalogItem {
  name: string;
  module: string;
  scope: "read" | "draft" | "customize";
  description: string;
  examplePrompt: string;
  params: ToolParamSpec[];
}

export const PROMPT_CATEGORIES: PromptCategory[] = [
  "Dashboards",
  "Inventory",
  "Finance",
  "Sales & CRM",
  "ERP Customization",
  "Workflow Automation",
  "Operations",
];

export const PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: "exec-dashboard",
    title: "Daily Business Summary",
    industry: "All",
    category: "Dashboards",
    safety: "Read Only",
    summary: "Quick overview of revenue, unpaid invoices, and top priorities.",
    prompt:
      "Give me a quick summary of my business for the last 30 days, including total sales, overdue customer invoices, and what needs my attention this week.",
    toolsUsed: [],
    playgroundTool: "get_company_kpis",
    playgroundArgs: { days: 30 },
  },
  {
    id: "inventory-reorder",
    title: "Check Low Stock & Reorder List",
    industry: "Retail & Wholesale",
    category: "Inventory",
    safety: "Read Only",
    summary: "Find products running low across your warehouses.",
    prompt:
      "Check my current inventory across all warehouses and tell me which products are running low and need to be reordered.",
    toolsUsed: [],
    playgroundTool: "check_stock_balance",
    playgroundArgs: { limit: 20 },
  },
  {
    id: "automotive-service-field",
    title: "Add Vehicle Plate Field to Invoices",
    industry: "Automotive",
    category: "ERP Customization",
    safety: "Safe Dry-Run",
    summary: "Safely preview adding a Vehicle Plate Number field to Sales Invoice.",
    prompt:
      "Show me a safe preview of adding a 'Vehicle Plate Number' field to my Sales Invoice before saving any changes.",
    toolsUsed: [],
    playgroundTool: "add_custom_field",
    playgroundArgs: {
      doctype: "Sales Invoice",
      fieldname: "vehicle_plate_number",
      label: "Vehicle Plate Number",
      fieldtype: "Data",
      dry_run: true,
    },
  },
  {
    id: "automotive-service-workflow",
    title: "Automotive Morning Briefing",
    industry: "Automotive",
    category: "Operations",
    safety: "Read Only",
    summary: "Check spare parts stock, recent customer orders, and active jobs.",
    prompt:
      "Give our service team a morning briefing: check spare parts stock levels, recent customer orders, and active service jobs.",
    toolsUsed: [],
    playgroundTool: "list_sales_orders",
    playgroundArgs: { limit: 15 },
  },
  {
    id: "po-approval-workflow",
    title: "Set Up Purchase Order Approvals",
    industry: "All",
    category: "Workflow Automation",
    safety: "Safe Dry-Run",
    summary: "Preview a manager approval flow for supplier purchase orders.",
    prompt:
      "Show me a safe preview of setting up an approval workflow for Purchase Orders so a manager has to approve them before they are sent.",
    toolsUsed: [],
    playgroundTool: "create_approval_workflow",
    playgroundArgs: {
      doctype: "Purchase Order",
      workflow_name: "PO Manager Approval",
      approver_role: "Purchase Manager",
      dry_run: true,
    },
  },
  {
    id: "monthly-finance-report",
    title: "Who Owes Us Money?",
    industry: "All",
    category: "Finance",
    safety: "Read Only",
    summary: "List overdue customer invoices sorted by unpaid amount.",
    prompt:
      "List all overdue customer invoices sorted by the highest unpaid amount and tell me which customers we should follow up with today.",
    toolsUsed: [],
    playgroundTool: "list_overdue_invoices",
    playgroundArgs: { limit: 20 },
  },
  {
    id: "manufacturing-production",
    title: "Factory Production Update",
    industry: "Manufacturing",
    category: "Operations",
    safety: "Read Only",
    summary: "See active work orders and raw material stock levels.",
    prompt:
      "Give me a quick factory update showing all active production work orders and whether we have enough raw materials in stock.",
    toolsUsed: [],
    playgroundTool: "get_work_orders",
    playgroundArgs: { limit: 20 },
  },
  {
    id: "tea-agriculture-supply",
    title: "Tea & Agriculture Supply Check",
    industry: "Tea & Agriculture",
    category: "Inventory",
    safety: "Read Only",
    summary: "Review open supplier orders, warehouse stock, and production batches.",
    prompt:
      "Summarize our supply chain today: show open supplier purchase orders, current warehouse stock, and active production batches.",
    toolsUsed: [],
    playgroundTool: "list_open_purchase_orders",
    playgroundArgs: { limit: 20 },
  },
  {
    id: "crm-customer-lookup",
    title: "Find Customer Account Details",
    industry: "Retail & Wholesale",
    category: "Sales & CRM",
    safety: "Read Only",
    summary: "Look up customers and review their recent orders and balance.",
    prompt:
      "Show me our top customer accounts and summarize their recent orders and any unpaid balances.",
    toolsUsed: [],
    playgroundTool: "search_documents",
    playgroundArgs: { doctype: "Customer", query: "", limit: 15 },
  },
  {
    id: "crm-new-lead",
    title: "Add a New Sales Lead",
    industry: "Professional Services",
    category: "Sales & CRM",
    safety: "Draft Safe",
    summary: "Turn a quick note or inquiry into a saved CRM Lead.",
    prompt:
      "Create a new CRM lead for a prospective client named 'Nimal Perera' from 'Ceylon Exports' (nimal@ceylonexports.lk) who inquired about our services.",
    toolsUsed: [],
    playgroundTool: "search_documents",
    playgroundArgs: { doctype: "Lead", query: "", limit: 15 },
  },
  {
    id: "custom-kpi-card",
    title: "Add a Revenue KPI Card",
    industry: "All",
    category: "Dashboards",
    safety: "Safe Dry-Run",
    summary: "Preview a new KPI card showing total submitted sales.",
    prompt:
      "Show me a safe preview of adding a new dashboard KPI card that tracks our total submitted Sales Invoices.",
    toolsUsed: [],
    playgroundTool: "create_number_card",
    playgroundArgs: {
      label: "Submitted Sales Invoices",
      document_type: "Sales Invoice",
      function: "Sum",
      aggregate_function_based_on: "grand_total",
      dry_run: true,
    },
  },
  {
    id: "custom-dashboard-chart",
    title: "Build a Monthly Sales Chart",
    industry: "All",
    category: "Dashboards",
    safety: "Safe Dry-Run",
    summary: "Preview a monthly sales bar chart on your dashboard.",
    prompt:
      "Show me a safe preview of creating a Monthly Sales Bar Chart for my dashboard so I can review it before saving.",
    toolsUsed: [],
    playgroundTool: "create_dashboard_chart",
    playgroundArgs: {
      chart_name: "Monthly Sales Trend",
      document_type: "Sales Invoice",
      based_on: "posting_date",
      value_based_on: "grand_total",
      type: "Bar",
      dry_run: true,
    },
  },
  {
    id: "hospitality-procurement",
    title: "Pending Approvals & Deliveries",
    industry: "Hospitality",
    category: "Operations",
    safety: "Read Only",
    summary: "Check open supplier orders and items waiting for approval.",
    prompt:
      "Show me all open supplier orders and any pending approvals so our team can confirm weekend deliveries.",
    toolsUsed: [],
    playgroundTool: "get_pending_approvals",
    playgroundArgs: { limit: 20 },
  },
  {
    id: "construction-projects",
    title: "Active Projects Progress",
    industry: "Construction",
    category: "Operations",
    safety: "Read Only",
    summary: "Track open project sites and their completion percentage.",
    prompt:
      "Give me a quick status update on all our active projects, their completion progress, and any open material purchase orders.",
    toolsUsed: [],
    playgroundTool: "list_projects",
    playgroundArgs: { status: "Open", limit: 20 },
  },
  {
    id: "hr-attendance-leave",
    title: "Team Attendance & Leave Requests",
    industry: "All",
    category: "Operations",
    safety: "Read Only",
    summary: "See this week's attendance summary and pending leave requests.",
    prompt:
      "Summarize our team's attendance over the last 7 days and list any open leave requests waiting for approval.",
    toolsUsed: [],
    playgroundTool: "get_attendance_summary",
    playgroundArgs: { days: 7 },
  },
  {
    id: "inspect-invoice-schema",
    title: "See What Fields Are on Sales Invoice",
    industry: "All",
    category: "ERP Customization",
    safety: "Read Only",
    summary: "View existing Sales Invoice fields before customizing.",
    prompt:
      "Show me the current fields on my Sales Invoice form so I can decide what extra business information to add.",
    toolsUsed: [],
    playgroundTool: "get_doctype_schema",
    playgroundArgs: { doctype: "Sales Invoice" },
  },
];

export const TOOL_CATALOG: ToolCatalogItem[] = [
  {
    name: "get_company_kpis",
    module: "Accounting",
    scope: "read",
    description: "Fetch high-level revenue, receivable, and invoice KPIs over N days.",
    examplePrompt: "Show my OrbitNext company KPIs for the last 30 days.",
    params: [
      { name: "days", label: "Lookback Days", type: "number", defaultValue: 30 },
      { name: "company", label: "Company (optional)", type: "text", placeholder: "Default company" },
    ],
  },
  {
    name: "list_overdue_invoices",
    module: "Accounting",
    scope: "read",
    description: "List overdue customer Sales Invoices with outstanding amounts.",
    examplePrompt: "Which customer invoices are overdue right now?",
    params: [{ name: "limit", label: "Limit", type: "number", defaultValue: 20 }],
  },
  {
    name: "get_pending_approvals",
    module: "Workflow",
    scope: "read",
    description: "List draft or pending documents awaiting manager approval.",
    examplePrompt: "What documents are waiting for approval today?",
    params: [{ name: "limit", label: "Limit", type: "number", defaultValue: 20 }],
  },
  {
    name: "check_stock_balance",
    module: "Inventory",
    scope: "read",
    description: "Check item stock balances and valuation across warehouses.",
    examplePrompt: "Show current inventory levels across all warehouses.",
    params: [
      { name: "item_code", label: "Item Code (optional)", type: "text", placeholder: "Leave blank for all" },
      { name: "warehouse", label: "Warehouse (optional)", type: "text", placeholder: "Leave blank for all" },
      { name: "limit", label: "Limit", type: "number", defaultValue: 20 },
    ],
  },
  {
    name: "search_documents",
    module: "CRM",
    scope: "read",
    description: "Search any permitted ERPNext DocType (Customer, Item, Lead, Supplier).",
    examplePrompt: "Search for all customers in OrbitNext.",
    params: [
      { name: "doctype", label: "DocType", type: "text", defaultValue: "Customer", required: true },
      { name: "query", label: "Search Query", type: "text", placeholder: "Optional keyword..." },
      { name: "limit", label: "Limit", type: "number", defaultValue: 15 },
    ],
  },
  {
    name: "get_customer_summary",
    module: "CRM",
    scope: "read",
    description: "Retrieve billing history and outstanding balance for one Customer.",
    examplePrompt: "Summarize account status for customer Ceylon Tea Traders.",
    params: [
      { name: "customer", label: "Customer Name", type: "text", placeholder: "Exact customer name", required: true },
    ],
  },
  {
    name: "get_doctype_schema",
    module: "Customization",
    scope: "read",
    description: "Inspect all standard & custom fields on an ERPNext DocType.",
    examplePrompt: "Inspect the Sales Invoice fields in OrbitNext.",
    params: [
      { name: "doctype", label: "DocType Name", type: "text", defaultValue: "Sales Invoice", required: true },
    ],
  },
  {
    name: "list_custom_fields",
    module: "Customization",
    scope: "read",
    description: "List all existing Custom Fields attached to a DocType.",
    examplePrompt: "List custom fields currently on Sales Invoice.",
    params: [
      { name: "doctype", label: "DocType (optional)", type: "text", defaultValue: "Sales Invoice" },
      { name: "limit", label: "Limit", type: "number", defaultValue: 50 },
    ],
  },
  {
    name: "add_custom_field",
    module: "Customization",
    scope: "customize",
    description: "Safely preview (dry_run=true) or add a custom_ field to a business DocType.",
    examplePrompt: "Preview adding a Vehicle Plate Number field to Sales Invoice.",
    params: [
      { name: "doctype", label: "DocType", type: "text", defaultValue: "Sales Invoice", required: true },
      { name: "fieldname", label: "Fieldname", type: "text", defaultValue: "vehicle_plate_number", required: true },
      { name: "label", label: "Display Label", type: "text", defaultValue: "Vehicle Plate Number", required: true },
      {
        name: "fieldtype",
        label: "Field Type",
        type: "select",
        defaultValue: "Data",
        options: ["Data", "Int", "Float", "Currency", "Date", "Select", "Check", "Small Text"],
      },
      { name: "dry_run", label: "Dry Run Preview (Safe)", type: "boolean", defaultValue: true },
    ],
  },
  {
    name: "create_number_card",
    module: "Analytics",
    scope: "customize",
    description: "Create or preview a native ERPNext KPI Number Card.",
    examplePrompt: "Preview a Number Card for total submitted Sales Invoices.",
    params: [
      { name: "label", label: "Card Label", type: "text", defaultValue: "Submitted Sales Invoices", required: true },
      { name: "document_type", label: "DocType", type: "text", defaultValue: "Sales Invoice", required: true },
      {
        name: "function",
        label: "Aggregation",
        type: "select",
        defaultValue: "Sum",
        options: ["Count", "Sum", "Average", "Minimum", "Maximum"],
      },
      { name: "aggregate_function_based_on", label: "Field", type: "text", defaultValue: "grand_total" },
      { name: "dry_run", label: "Dry Run Preview (Safe)", type: "boolean", defaultValue: true },
    ],
  },
  {
    name: "create_dashboard_chart",
    module: "Analytics",
    scope: "customize",
    description: "Create or preview a native ERPNext Dashboard Chart.",
    examplePrompt: "Preview a Monthly Sales Bar Chart.",
    params: [
      { name: "chart_name", label: "Chart Name", type: "text", defaultValue: "Monthly Sales Trend", required: true },
      { name: "document_type", label: "DocType", type: "text", defaultValue: "Sales Invoice", required: true },
      { name: "based_on", label: "Date Field", type: "text", defaultValue: "posting_date" },
      { name: "value_based_on", label: "Value Field", type: "text", defaultValue: "grand_total" },
      {
        name: "type",
        label: "Chart Style",
        type: "select",
        defaultValue: "Bar",
        options: ["Bar", "Line", "Pie", "Percentage"],
      },
      { name: "dry_run", label: "Dry Run Preview (Safe)", type: "boolean", defaultValue: true },
    ],
  },
  {
    name: "create_approval_workflow",
    module: "Workflow",
    scope: "customize",
    description: "Create or preview a multi-state approval workflow for a DocType.",
    examplePrompt: "Preview a Manager Approval Workflow for Purchase Orders.",
    params: [
      { name: "doctype", label: "DocType", type: "text", defaultValue: "Purchase Order", required: true },
      { name: "workflow_name", label: "Workflow Name", type: "text", defaultValue: "PO Manager Approval", required: true },
      { name: "approver_role", label: "Approver Role", type: "text", defaultValue: "Purchase Manager" },
      { name: "dry_run", label: "Dry Run Preview (Safe)", type: "boolean", defaultValue: true },
    ],
  },
  {
    name: "list_sales_orders",
    module: "Sales & POS",
    scope: "read",
    description: "List recent Sales Orders with customer, grand total, and status.",
    examplePrompt: "List our 15 most recent Sales Orders.",
    params: [{ name: "limit", label: "Limit", type: "number", defaultValue: 15 }],
  },
  {
    name: "list_open_purchase_orders",
    module: "Procurement",
    scope: "read",
    description: "List open submitted Purchase Orders awaiting receipt or billing.",
    examplePrompt: "Show open supplier Purchase Orders.",
    params: [{ name: "limit", label: "Limit", type: "number", defaultValue: 20 }],
  },
  {
    name: "get_attendance_summary",
    module: "HR",
    scope: "read",
    description: "Summarize employee attendance counts over the last N days.",
    examplePrompt: "Summarize team attendance over the last 7 days.",
    params: [{ name: "days", label: "Days", type: "number", defaultValue: 7 }],
  },
  {
    name: "list_leave_applications",
    module: "HR",
    scope: "read",
    description: "List employee leave applications filtered by status.",
    examplePrompt: "Show open employee leave requests.",
    params: [
      {
        name: "status",
        label: "Status",
        type: "select",
        defaultValue: "Open",
        options: ["Open", "Approved", "Rejected"],
      },
      { name: "limit", label: "Limit", type: "number", defaultValue: 20 },
    ],
  },
  {
    name: "get_work_orders",
    module: "Manufacturing",
    scope: "read",
    description: "List manufacturing Work Orders and production progress.",
    examplePrompt: "Show open manufacturing Work Orders.",
    params: [{ name: "limit", label: "Limit", type: "number", defaultValue: 20 }],
  },
  {
    name: "list_projects",
    module: "Projects",
    scope: "read",
    description: "List active Projects with completion percentages and status.",
    examplePrompt: "Show all open projects and completion progress.",
    params: [
      {
        name: "status",
        label: "Status",
        type: "select",
        defaultValue: "Open",
        options: ["Open", "Completed", "Cancelled"],
      },
      { name: "limit", label: "Limit", type: "number", defaultValue: 20 },
    ],
  },
];
