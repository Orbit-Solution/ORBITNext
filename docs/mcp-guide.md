# OrbitNext MCP Server Guide

OrbitNext includes a **Hybrid Model Context Protocol (MCP)** server enabling clients to connect **Claude, ChatGPT, Cursor, Antigravity, or n8n** directly to their live ERPNext data with **Frappe RBAC**, **subscription quota gating**, **Draft-only Safe Mode**, and **full audit logging**.

---

## 1. Architecture

- **`src/orbitnext/mcp/`** (inside Frappe `backend:8000`):
  - `MCP Subscription` DocType — controls per-company plan (`None`, `Starter`, `Pro`, `Enterprise`), status (`Active`, `Past Due`, `Suspended`), monthly call limit, and Draft-write entitlement.
  - `MCP Audit Log` DocType — logs every tool call (`user`, `tool_name`, `scope`, `status`, redacted arguments, latency).
  - Curated Frappe whitelisted APIs (`finance.py`, `inventory.py`, `crm.py`) enforcing Frappe RBAC.
- **`mcp_server/`** (thin `FastMCP` Stateless Streamable HTTP container on port `8001`):
  - Exposes `/mcp`, `/health`, and `/.well-known/oauth-protected-resource` (RFC 9728 OAuth 2.1 metadata).
  - Enforces Redis-cached entitlement checks, per-minute rate limiting, and monthly call quotas before forwarding calls to `backend:8000`.

---

## 2. Available MCP Tools

### Read-Only Tools (`Starter`, `Pro`, `Enterprise`)
1. `get_company_kpis(company?, days=30)` — Invoiced revenue, open receivables, and open payables.
2. `list_overdue_invoices(company?, limit=20)` — Overdue unpaid Sales Invoices with days overdue and links.
3. `check_stock_balance(item_code?, warehouse?, low_stock_only=False, limit=30)` — Warehouse stock quantities.
4. `get_customer_summary(customer)` — Customer 360 (recent invoices, open orders, outstanding balance).
5. `search_documents(doctype, query="", limit=15)` — RBAC-checked search across core ERPNext DocTypes.
6. `get_pending_approvals(limit=20)` — Draft Quotations, Purchase Invoices, and Material Requests awaiting review.

### Draft-Only Write Tools (`Pro` & `Enterprise` Only — Never Auto-Submitted)
7. `create_draft_quotation(customer, items, valid_till?, company?)`
8. `create_draft_purchase_invoice(supplier, items, bill_no?, bill_date?, company?)`
9. `create_draft_material_request(items, material_request_type="Purchase", schedule_date?, company?)`
10. `create_lead(lead_name, company_name?, email_id?, mobile_no?, source?)`

### AI ERP Customization, Analytics & Workflow Tools (`customization`, `analytics`, `workflow`)
11. `get_doctype_schema(doctype)` / `list_custom_fields(doctype?, limit=50)`
12. `add_custom_field(doctype, fieldname, label, fieldtype="Data", ..., dry_run=False)`
13. `create_dashboard_chart(...)` / `create_number_card(...)`
14. `create_approval_workflow(workflow_name, document_type, approver_role, dry_run=True)`

### Additional Operational Modules (`sales_pos`, `hr`, `procurement`, `manufacturing`, `projects`)
15. `list_sales_orders` / `create_draft_sales_order`
16. `get_attendance_summary` / `list_leave_applications` / `create_leave_application`
17. `list_open_purchase_orders` / `create_draft_purchase_order`
18. `get_work_orders` / `create_draft_work_order`
19. `list_projects` / `create_task`

---

## 2.5 Running the MCP Developer Portal (`portal/`)

```bash
cd portal
cp .env.example .env   # Fill in VITE_SUPABASE_URL & VITE_SUPABASE_PUBLISHABLE_KEY
npm install
npm run dev            # Opens at http://localhost:5173
```

---

## 2.6 Deploying Stripe Edge Functions (Supabase)

```bash
supabase secrets set \
  STRIPE_SECRET_KEY=sk_live_... \
  STRIPE_WEBHOOK_SECRET=whsec_... \
  STRIPE_PRICE_STARTER=price_... \
  STRIPE_PRICE_PRO=price_... \
  STRIPE_PRICE_ENTERPRISE=price_... \
  PORTAL_PUBLIC_URL=https://portal.orbitsolution.site

supabase functions deploy create-checkout-session
supabase functions deploy stripe-webhook --no-verify-jwt
```

---

## 3. Activating a Client Subscription

1. Log in to OrbitNext as a **System Manager**.
2. Search for **MCP Subscription** in the awesome bar and click **+ Add MCP Subscription**.
3. Select the **Company**, set **Plan** (`Starter`, `Pro`, or `Enterprise`), set **Status** = `Active`, and click **Save**.

---

## 4. Connecting an AI Client

### Local Testing
- **Endpoint:** `http://localhost:8090/mcp`
- **Health check:** `curl http://localhost:8090/health`
- **Authentication header:** Use either a Frappe OAuth 2.0 `Bearer <access_token>` or a user's personal API key:
  ```text
  Authorization: token <api_key>:<api_secret>
  ```
  *(Never use the `Administrator` key in production — always use an individual user's token so Frappe RBAC applies.)*

### Production (AWS Lightsail Nginx Reverse Proxy)
Add these two location blocks inside your Lightsail Nginx `server {}` block for `erp.orbitsolution.site`:

```nginx
location /mcp {
    proxy_pass http://127.0.0.1:8090/mcp;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_buffering off;
}

location = /.well-known/oauth-protected-resource {
    proxy_pass http://127.0.0.1:8090/.well-known/oauth-protected-resource;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```
Reload Nginx (`sudo nginx -t && sudo systemctl reload nginx`), and clients can connect using **`https://erp.orbitsolution.site/mcp`**.


---

## 5. Hosting the MCP Developer Portal on Lightsail (`/portal/`)

The React + Supabase MCP Developer Portal (`portal/`) is packaged as a lightweight Nginx Alpine container (`docker/Dockerfile.portal`, ~15 MB RAM) and deployed automatically by `scripts/deploy.sh` on `127.0.0.1:8095`.

### Lightsail `.env` Variables
```dotenv
SUPABASE_PUBLISHABLE_KEY=<your-sb_publishable_key>
PORTAL_PUBLISH_PORT=8095
PORTAL_BASE_PATH=/portal/
MCP_PORTAL_URL=/portal/
```

### Lightsail Nginx Route (`/etc/nginx/sites-available/erp.orbitsolution.site`)
```nginx
location = /portal {
    return 301 /portal/;
}

location /portal/ {
    proxy_pass http://127.0.0.1:8095/;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```
Reload Nginx (`sudo nginx -t && sudo systemctl reload nginx`), whitelist `https://erp.orbitsolution.site/portal/**` in Supabase Auth Redirect URLs, and click the **"MCP Portal"** button in the OrbitNext ERP navbar or App Chooser.
