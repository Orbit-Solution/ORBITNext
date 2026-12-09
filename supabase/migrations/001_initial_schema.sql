-- ==============================================================================
-- Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
-- Proprietary and confidential. Unauthorized copying or distribution is prohibited.
-- ==============================================================================

-- OrbitNext MCP Developer Portal — Initial PostgreSQL Schema + RLS

create extension if not exists "pgcrypto";

-- 1. Workspaces (each founder's Sandbox or Production ERP workspace)
create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  industry text not null check (industry in (
    'Automotive', 'Retail & Wholesale', 'Tea & Agriculture',
    'Manufacturing', 'Hospitality', 'Construction',
    'Professional Services', 'Other'
  )),
  company_size text default '1-10',
  environment text not null default 'sandbox' check (environment in ('sandbox', 'production')),
  frappe_site_name text not null unique,
  status text not null default 'provisioning' check (status in ('provisioning', 'active', 'suspended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_workspaces_owner on public.workspaces(owner_id);

-- 2. Workspace Modules (modular ERP toggles per workspace)
create table if not exists public.workspace_modules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  module_key text not null check (module_key in (
    'inventory', 'sales_pos', 'accounting', 'crm', 'hr',
    'procurement', 'manufacturing', 'projects',
    'analytics', 'workflow', 'customization'
  )),
  enabled boolean not null default false,
  access_level text not null default 'read' check (access_level in ('read', 'draft', 'customize')),
  updated_at timestamptz not null default now(),
  unique (workspace_id, module_key)
);

create index if not exists idx_workspace_modules_ws on public.workspace_modules(workspace_id);

-- 3. MCP Tokens (SHA-256 hashed only — plaintext shown ONCE on creation)
create table if not exists public.mcp_tokens (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  label text not null,
  token_prefix text not null,
  token_hash text not null unique,
  mapped_erp_user text not null,
  allowed_modules text[] not null default '{}',
  allowed_scopes text[] not null default '{read}',
  expires_at timestamptz,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_mcp_tokens_ws on public.mcp_tokens(workspace_id);
create index if not exists idx_mcp_tokens_hash on public.mcp_tokens(token_hash) where revoked_at is null;

-- 4. Subscriptions & Plan Quotas (Stripe billing)
create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null unique references public.workspaces(id) on delete cascade,
  plan text not null default 'beta_free' check (plan in ('beta_free', 'starter', 'pro', 'enterprise')),
  status text not null default 'active' check (status in ('active', 'past_due', 'canceled', 'suspended')),
  monthly_call_limit integer not null default 1000,
  max_tokens integer not null default 3,
  max_workspaces integer not null default 1,
  allow_production boolean not null default false,
  allow_draft_writes boolean not null default true,
  allow_customization boolean not null default true,
  billing_provider text not null default 'none' check (billing_provider in ('none', 'stripe')),
  stripe_customer_id text,
  stripe_subscription_id text,
  current_period_end timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 5. MCP Usage & Audit Logs
create table if not exists public.mcp_usage_logs (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  token_id uuid references public.mcp_tokens(id) on delete set null,
  tool_name text not null,
  module_key text,
  scope text not null default 'read' check (scope in ('read', 'draft', 'customize')),
  status text not null check (status in ('success', 'denied', 'error')),
  latency_ms integer not null default 0,
  error_message text,
  created_at timestamptz not null default now()
);

create index if not exists idx_mcp_usage_ws_time on public.mcp_usage_logs(workspace_id, created_at desc);

-- Auto updated_at trigger
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_workspaces_updated on public.workspaces;
create trigger trg_workspaces_updated before update on public.workspaces
  for each row execute function public.set_updated_at();

drop trigger if exists trg_workspace_modules_updated on public.workspace_modules;
create trigger trg_workspace_modules_updated before update on public.workspace_modules
  for each row execute function public.set_updated_at();

drop trigger if exists trg_subscriptions_updated on public.subscriptions;
create trigger trg_subscriptions_updated before update on public.subscriptions
  for each row execute function public.set_updated_at();

-- Row Level Security (RLS)
alter table public.workspaces enable row level security;
alter table public.workspace_modules enable row level security;
alter table public.mcp_tokens enable row level security;
alter table public.subscriptions enable row level security;
alter table public.mcp_usage_logs enable row level security;

drop policy if exists "owners_manage_workspaces" on public.workspaces;
create policy "owners_manage_workspaces" on public.workspaces
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "owners_manage_modules" on public.workspace_modules;
create policy "owners_manage_modules" on public.workspace_modules
  for all
  using (
    exists (select 1 from public.workspaces w where w.id = workspace_modules.workspace_id and w.owner_id = auth.uid())
  )
  with check (
    exists (select 1 from public.workspaces w where w.id = workspace_modules.workspace_id and w.owner_id = auth.uid())
  );

drop policy if exists "owners_manage_tokens" on public.mcp_tokens;
create policy "owners_manage_tokens" on public.mcp_tokens
  for all
  using (
    exists (select 1 from public.workspaces w where w.id = mcp_tokens.workspace_id and w.owner_id = auth.uid())
  )
  with check (
    exists (select 1 from public.workspaces w where w.id = mcp_tokens.workspace_id and w.owner_id = auth.uid())
  );

drop policy if exists "owners_read_subscriptions" on public.subscriptions;
create policy "owners_read_subscriptions" on public.subscriptions
  for select using (
    exists (select 1 from public.workspaces w where w.id = subscriptions.workspace_id and w.owner_id = auth.uid())
  );

-- Auto-create a Free Beta subscription whenever a new workspace is created
-- (runs as SECURITY DEFINER so users cannot spoof paid plans from the browser)
create or replace function public.create_default_beta_subscription()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.subscriptions (
    workspace_id, plan, status, monthly_call_limit, max_tokens,
    max_workspaces, allow_production, allow_draft_writes, allow_customization
  )
  values (
    new.id, 'beta_free', 'active', 1000, 3, 1, false, true, true
  )
  on conflict (workspace_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_workspaces_default_sub on public.workspaces;
create trigger trg_workspaces_default_sub
  after insert on public.workspaces
  for each row execute function public.create_default_beta_subscription();

drop policy if exists "owners_read_usage_logs" on public.mcp_usage_logs;
create policy "owners_read_usage_logs" on public.mcp_usage_logs
  for select using (
    exists (select 1 from public.workspaces w where w.id = mcp_usage_logs.workspace_id and w.owner_id = auth.uid())
  );
