/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

import type { User } from "@supabase/supabase-js";
import {
  Activity,
  Blocks,
  Check,
  Copy,
  CreditCard,
  KeyRound,
  LayoutDashboard,
  LogOut,
  Play,
  Plug,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import {
  ERP_MODULES,
  INDUSTRY_PRESETS,
  PLANS,
  generateOrbitToken,
  sha256Hex,
} from "./lib/presets";
import { MCP_ENDPOINT, isSupabaseReady, supabase } from "./lib/supabase";

type TabKey = "dashboard" | "modules" | "tokens" | "connections" | "playground" | "billing";

interface Workspace {
  id: string;
  name: string;
  industry: string;
  environment: "sandbox" | "production";
  frappe_site_name: string;
  status: string;
}

interface WorkspaceModule {
  id?: string;
  workspace_id: string;
  module_key: string;
  enabled: boolean;
  access_level: string;
}

interface McpToken {
  id: string;
  label: string;
  token_prefix: string;
  mapped_erp_user: string;
  allowed_modules: string[];
  allowed_scopes: string[];
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

interface Subscription {
  plan: string;
  status: string;
  monthly_call_limit: number;
  max_tokens: number;
  allow_production: boolean;
  allow_draft_writes: boolean;
  allow_customization: boolean;
}

interface UsageLog {
  id: number;
  tool_name: string;
  module_key: string | null;
  scope: string;
  status: string;
  latency_ms: number;
  error_message: string | null;
  created_at: string;
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>("dashboard");

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWs, setActiveWs] = useState<Workspace | null>(null);
  const [modules, setModules] = useState<WorkspaceModule[]>([]);
  const [tokens, setTokens] = useState<McpToken[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [logs, setLogs] = useState<UsageLog[]>([]);

  // Auth form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authMsg, setAuthMsg] = useState("");

  // Workspace creation form
  const [wsName, setWsName] = useState("");
  const [wsIndustry, setWsIndustry] = useState("Automotive");

  // Token creation form
  const [tokLabel, setTokLabel] = useState("Claude Desktop");
  const [tokErpUser, setTokErpUser] = useState("");
  const [tokScopes, setTokScopes] = useState<string[]>(["read", "draft"]);
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Playground state
  const [pgToken, setPgToken] = useState("");
  const [pgMethod, setPgMethod] = useState("tools/list");
  const [pgParams, setPgParams] = useState("{}");
  const [pgOutput, setPgOutput] = useState("");
  const [pgRunning, setPgRunning] = useState(false);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }
    supabase.auth.getUser().then(({ data }) => {
      setUser(data.user ?? null);
      setTokErpUser(data.user?.email || "");
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setTokErpUser(session?.user?.email || "");
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (user && supabase) {
      void loadWorkspaces();
    }
  }, [user]);

  useEffect(() => {
    if (activeWs && supabase) {
      void loadWorkspaceDetails(activeWs.id);
    }
  }, [activeWs]);

  async function loadWorkspaces() {
    if (!supabase || !user) return;
    const { data } = await supabase
      .from("workspaces")
      .select("*")
      .order("created_at", { ascending: false });
    const list = (data as Workspace[]) || [];
    setWorkspaces(list);
    if (list.length > 0 && !activeWs) {
      setActiveWs(list[0]);
    }
  }

  async function loadWorkspaceDetails(workspaceId: string) {
    if (!supabase) return;
    const [modRes, tokRes, subRes, logRes] = await Promise.all([
      supabase.from("workspace_modules").select("*").eq("workspace_id", workspaceId),
      supabase
        .from("mcp_tokens")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false }),
      supabase.from("subscriptions").select("*").eq("workspace_id", workspaceId).maybeSingle(),
      supabase
        .from("mcp_usage_logs")
        .select("*")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(30),
    ]);
    setModules((modRes.data as WorkspaceModule[]) || []);
    setTokens((tokRes.data as McpToken[]) || []);
    setSubscription((subRes.data as Subscription) || null);
    setLogs((logRes.data as UsageLog[]) || []);
  }

  async function signInWithGoogle() {
    if (!supabase) return;
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
  }

  async function signInWithEmail(mode: "login" | "signup") {
    if (!supabase) return;
    setAuthMsg("");
    const res =
      mode === "login"
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password });
    if (res.error) setAuthMsg(res.error.message);
    else if (mode === "signup") setAuthMsg("Check your email to confirm your account.");
  }

  async function createWorkspace() {
    if (!supabase || !user || !wsName.trim()) return;
    const slug = wsName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24);
    const siteName = `sbx-${slug || "ws"}-${Date.now().toString(36)}.erp.orbitsolution.site`;
    const { data, error } = await supabase
      .from("workspaces")
      .insert({
        owner_id: user.id,
        name: wsName.trim(),
        industry: wsIndustry,
        environment: "sandbox",
        frappe_site_name: siteName,
        status: "active",
      })
      .select()
      .single();
    if (error || !data) {
      alert(error?.message || "Failed to create workspace");
      return;
    }

    const preset = INDUSTRY_PRESETS[wsIndustry] || INDUSTRY_PRESETS.Other;
    const modRows = ERP_MODULES.map((m) => ({
      workspace_id: data.id,
      module_key: m.key,
      enabled: preset.includes(m.key),
      access_level: m.key === "customization" ? "customize" : "draft",
    }));
    await supabase.from("workspace_modules").insert(modRows);
    await supabase.from("subscriptions").insert({
      workspace_id: data.id,
      plan: "beta_free",
      status: "active",
      monthly_call_limit: 1000,
      max_tokens: 3,
      max_workspaces: 1,
      allow_production: false,
      allow_draft_writes: true,
      allow_customization: true,
    });

    setWsName("");
    await loadWorkspaces();
    setActiveWs(data as Workspace);
  }

  async function toggleModule(moduleKey: string, enabled: boolean) {
    if (!supabase || !activeWs) return;
    await supabase.from("workspace_modules").upsert(
      {
        workspace_id: activeWs.id,
        module_key: moduleKey,
        enabled,
        access_level: moduleKey === "customization" ? "customize" : "draft",
      },
      { onConflict: "workspace_id,module_key" },
    );
    await loadWorkspaceDetails(activeWs.id);
  }

  async function mintToken() {
    if (!supabase || !user || !activeWs || !tokLabel.trim()) return;
    const { plaintext, prefix } = generateOrbitToken(activeWs.environment);
    const tokenHash = await sha256Hex(plaintext);
    const enabledKeys = modules.filter((m) => m.enabled).map((m) => m.module_key);
    const expires = new Date(Date.now() + 90 * 86400 * 1000).toISOString();

    const { error } = await supabase.from("mcp_tokens").insert({
      workspace_id: activeWs.id,
      created_by: user.id,
      label: tokLabel.trim(),
      token_prefix: prefix,
      token_hash: tokenHash,
      mapped_erp_user: tokErpUser.trim() || user.email || "user@orbitnext.io",
      allowed_modules: enabledKeys,
      allowed_scopes: tokScopes,
      expires_at: expires,
    });
    if (error) {
      alert(error.message);
      return;
    }
    setNewlyCreatedToken(plaintext);
    setPgToken(plaintext);
    await loadWorkspaceDetails(activeWs.id);
  }

  async function revokeToken(id: string) {
    if (!supabase || !activeWs) return;
    await supabase
      .from("mcp_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id);
    await loadWorkspaceDetails(activeWs.id);
  }

  async function startStripeCheckout(planId: string) {
    if (!supabase || !activeWs) return;
    const { data, error } = await supabase.functions.invoke("create-checkout-session", {
      body: { workspace_id: activeWs.id, plan: planId },
    });
    if (error || !data?.url) {
      alert(
        error?.message ||
          "Stripe Checkout Edge Function not deployed yet. Configure STRIPE_SECRET_KEY in Supabase Edge Functions.",
      );
      return;
    }
    window.location.href = data.url;
  }

  async function runPlayground() {
    setPgRunning(true);
    setPgOutput("");
    try {
      const parsed = JSON.parse(pgParams || "{}");
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      };
      if (pgToken.trim()) {
        headers.Authorization = pgToken.startsWith("Bearer ") || pgToken.startsWith("token ")
          ? pgToken.trim()
          : `Bearer ${pgToken.trim()}`;
      }
      const resp = await fetch("/mcp", {
        method: "POST",
        headers,
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: pgMethod, params: parsed }),
      });
      const text = await resp.text();
      setPgOutput(`HTTP ${resp.status}\n\n${text}`);
    } catch (err) {
      setPgOutput(String(err));
    } finally {
      setPgRunning(false);
    }
  }

  if (!isSupabaseReady) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-lg w-full bg-orbit-surface border border-white/10 rounded-2xl p-8">
          <h1 className="text-2xl font-bold text-white mb-2">
            Orbit<span className="text-orbit-cyan">Next</span> MCP Portal
          </h1>
          <p className="text-slate-400 text-sm mb-4">
            Set <code className="text-orbit-cyan">VITE_SUPABASE_URL</code> and{" "}
            <code className="text-orbit-cyan">VITE_SUPABASE_PUBLISHABLE_KEY</code> in{" "}
            <code>portal/.env</code> to connect to your Supabase project.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-400">
        Loading OrbitNext MCP Portal...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-orbit-surface border border-white/10 rounded-2xl p-8 shadow-2xl">
          <div className="text-xs uppercase tracking-widest text-orbit-cyan font-semibold mb-2">
            AI-Native ERP Infrastructure
          </div>
          <h1 className="text-3xl font-bold text-white mb-1">
            Orbit<span className="text-orbit-cyan">Next</span> MCP
          </h1>
          <p className="text-slate-400 text-sm mb-6">
            Your Business. Your ERP. Your Rules. Sign in to manage workspaces, ERP modules, and
            MCP credentials.
          </p>

          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full py-2.5 px-4 rounded-xl bg-orbit-primary hover:bg-blue-600 text-white font-semibold mb-5 transition"
          >
            Continue with Google
          </button>

          <div className="border-t border-white/10 pt-5 space-y-3">
            <input
              type="email"
              placeholder="Work email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-orbit-canvas border border-white/10 text-white text-sm"
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-orbit-canvas border border-white/10 text-white text-sm"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void signInWithEmail("login")}
                className="flex-1 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-white text-sm font-medium"
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => void signInWithEmail("signup")}
                className="flex-1 py-2 rounded-lg border border-white/15 hover:bg-white/5 text-slate-300 text-sm font-medium"
              >
                Sign Up
              </button>
            </div>
            {authMsg && <p className="text-xs text-orbit-cyan">{authMsg}</p>}
          </div>
        </div>
      </div>
    );
  }

  const navItems: { key: TabKey; label: string; icon: typeof LayoutDashboard }[] = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "modules", label: "ERP Modules", icon: Blocks },
    { key: "tokens", label: "MCP Tokens", icon: KeyRound },
    { key: "connections", label: "AI Connections", icon: Plug },
    { key: "playground", label: "MCP Playground", icon: Play },
    { key: "billing", label: "Activity & Billing", icon: CreditCard },
  ];

  const enabledCount = modules.filter((m) => m.enabled).length;
  const activeTokensCount = tokens.filter((t) => !t.revoked_at).length;

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className="w-64 bg-orbit-surface border-r border-white/10 p-5 flex flex-col justify-between">
        <div>
          <div className="text-xl font-bold text-white mb-6">
            Orbit<span className="text-orbit-cyan">Next</span>{" "}
            <span className="text-xs font-normal text-slate-400">MCP</span>
          </div>

          {workspaces.length > 0 && (
            <div className="mb-5">
              <label className="text-[11px] uppercase tracking-wider text-slate-500 block mb-1">
                Active Workspace
              </label>
              <select
                value={activeWs?.id || ""}
                onChange={(e) =>
                  setActiveWs(workspaces.find((w) => w.id === e.target.value) || null)
                }
                className="w-full px-3 py-2 rounded-lg bg-orbit-canvas border border-white/10 text-sm text-white"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.environment})
                  </option>
                ))}
              </select>
            </div>
          )}

          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                    active
                      ? "bg-orbit-primary/20 text-white border border-orbit-primary/40"
                      : "text-slate-400 hover:bg-white/5 hover:text-white"
                  }`}
                >
                  <Icon className="w-4 h-4 text-orbit-cyan" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10">
          <div className="text-xs text-slate-400 truncate mb-2">{user.email}</div>
          <button
            type="button"
            onClick={() => void supabase?.auth.signOut()}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-slate-300"
          >
            <LogOut className="w-3.5 h-3.5" /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8 overflow-y-auto">
        {tab === "dashboard" && (
          <div className="max-w-5xl space-y-6">
            <h2 className="text-2xl font-bold text-white">Workspace Overview</h2>

            {activeWs ? (
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div className="bg-orbit-surface border border-white/10 rounded-xl p-4">
                  <div className="text-xs text-slate-400">Plan</div>
                  <div className="text-xl font-bold text-white mt-1 uppercase">
                    {subscription?.plan || "beta_free"}
                  </div>
                </div>
                <div className="bg-orbit-surface border border-white/10 rounded-xl p-4">
                  <div className="text-xs text-slate-400">Enabled Modules</div>
                  <div className="text-xl font-bold text-orbit-cyan mt-1">{enabledCount} / 11</div>
                </div>
                <div className="bg-orbit-surface border border-white/10 rounded-xl p-4">
                  <div className="text-xs text-slate-400">Active MCP Tokens</div>
                  <div className="text-xl font-bold text-white mt-1">
                    {activeTokensCount} / {subscription?.max_tokens || 3}
                  </div>
                </div>
                <div className="bg-orbit-surface border border-white/10 rounded-xl p-4">
                  <div className="text-xs text-slate-400">Dedicated ERP Site</div>
                  <div className="text-xs font-mono text-orbit-cyan mt-2 truncate">
                    {activeWs.frappe_site_name}
                  </div>
                </div>
              </div>
            ) : null}

            <div className="bg-orbit-surface border border-white/10 rounded-xl p-6">
              <h3 className="text-lg font-semibold text-white mb-1 flex items-center gap-2">
                <Plus className="w-4 h-4 text-orbit-cyan" /> Create New Sandbox Workspace
              </h3>
              <p className="text-xs text-slate-400 mb-4">
                Pick your industry to auto-configure recommended ERP modules and a Free Beta
                subscription (1,000 calls/mo).
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Business / Workspace Name"
                  value={wsName}
                  onChange={(e) => setWsName(e.target.value)}
                  className="px-3.5 py-2.5 rounded-lg bg-orbit-canvas border border-white/10 text-sm text-white"
                />
                <select
                  value={wsIndustry}
                  onChange={(e) => setWsIndustry(e.target.value)}
                  className="px-3.5 py-2.5 rounded-lg bg-orbit-canvas border border-white/10 text-sm text-white"
                >
                  {Object.keys(INDUSTRY_PRESETS).map((ind) => (
                    <option key={ind} value={ind}>
                      {ind}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void createWorkspace()}
                  className="py-2.5 px-4 rounded-lg bg-orbit-primary hover:bg-blue-600 text-white text-sm font-semibold"
                >
                  Create Sandbox Workspace
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === "modules" && (
          <div className="max-w-5xl space-y-4">
            <h2 className="text-2xl font-bold text-white">ERP Module Management</h2>
            <p className="text-sm text-slate-400">
              Enable only the modules your business uses — AI agents only see tools for enabled
              modules.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {ERP_MODULES.map((m) => {
                const row = modules.find((x) => x.module_key === m.key);
                const enabled = Boolean(row?.enabled);
                return (
                  <div
                    key={m.key}
                    className={`p-4 rounded-xl border transition flex items-start justify-between gap-4 ${
                      enabled
                        ? "bg-orbit-elevated border-orbit-primary/50"
                        : "bg-orbit-surface border-white/10"
                    }`}
                  >
                    <div>
                      <div className="font-semibold text-white text-sm">{m.label}</div>
                      <div className="text-xs text-slate-400 mt-1">{m.description}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!activeWs}
                      onClick={() => void toggleModule(m.key, !enabled)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${
                        enabled
                          ? "bg-orbit-primary text-white"
                          : "bg-white/10 text-slate-300 hover:bg-white/15"
                      }`}
                    >
                      {enabled ? "Enabled" : "Disabled"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === "tokens" && (
          <div className="max-w-5xl space-y-6">
            <h2 className="text-2xl font-bold text-white">MCP Token Management</h2>

            {newlyCreatedToken && (
              <div className="p-4 rounded-xl bg-emerald-950/60 border border-emerald-500/40">
                <div className="text-xs font-semibold text-emerald-300 mb-1">
                  Copy your new MCP token now — it will never be shown again (stored SHA-256
                  hashed):
                </div>
                <div className="flex items-center gap-2">
                  <code className="flex-1 p-2 rounded bg-black/40 text-xs text-emerald-200 break-all">
                    {newlyCreatedToken}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(newlyCreatedToken);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                    className="px-3 py-2 rounded-lg bg-emerald-600 text-white text-xs flex items-center gap-1"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              </div>
            )}

            <div className="bg-orbit-surface border border-white/10 rounded-xl p-5 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Token Label (e.g. Claude Desktop)"
                  value={tokLabel}
                  onChange={(e) => setTokLabel(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-orbit-canvas border border-white/10 text-sm text-white"
                />
                <input
                  type="email"
                  placeholder="Mapped ERP User Email"
                  value={tokErpUser}
                  onChange={(e) => setTokErpUser(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-orbit-canvas border border-white/10 text-sm text-white"
                />
                <button
                  type="button"
                  disabled={!activeWs}
                  onClick={() => void mintToken()}
                  className="py-2 px-4 rounded-lg bg-orbit-primary hover:bg-blue-600 text-white text-sm font-semibold"
                >
                  Generate Scoped MCP Token
                </button>
              </div>
              <div className="flex items-center gap-4 text-xs text-slate-300">
                <span>Scopes:</span>
                {["read", "draft", "customize"].map((sc) => (
                  <label key={sc} className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tokScopes.includes(sc)}
                      onChange={(e) =>
                        setTokScopes(
                          e.target.checked
                            ? [...tokScopes, sc]
                            : tokScopes.filter((x) => x !== sc),
                        )
                      }
                    />
                    {sc}
                  </label>
                ))}
              </div>
            </div>

            <div className="bg-orbit-surface border border-white/10 rounded-xl overflow-hidden">
              <table className="w-full text-sm text-left">
                <thead className="bg-white/5 text-xs uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Label</th>
                    <th className="px-4 py-3">Prefix</th>
                    <th className="px-4 py-3">Scopes</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {tokens.map((t) => (
                    <tr key={t.id}>
                      <td className="px-4 py-3 text-white">{t.label}</td>
                      <td className="px-4 py-3 font-mono text-xs text-orbit-cyan">
                        {t.token_prefix}...
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-300">
                        {t.allowed_scopes.join(", ")}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        {t.revoked_at ? (
                          <span className="text-rose-400">Revoked</span>
                        ) : (
                          <span className="text-emerald-400">Active</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {!t.revoked_at && (
                          <button
                            type="button"
                            onClick={() => void revokeToken(t.id)}
                            className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Revoke
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === "connections" && (
          <div className="max-w-4xl space-y-5">
            <h2 className="text-2xl font-bold text-white">AI Agent Connections</h2>
            <p className="text-sm text-slate-400">
              Connect Claude, ChatGPT, Cursor, or VS Code to your OrbitNext MCP endpoint:
            </p>
            <div className="bg-orbit-surface border border-white/10 rounded-xl p-5 space-y-3">
              <div className="text-xs uppercase text-slate-400">Streamable HTTP MCP Endpoint</div>
              <pre className="p-3 rounded-lg bg-orbit-canvas text-orbit-cyan text-xs overflow-x-auto">
                {MCP_ENDPOINT}
              </pre>
              <div className="text-xs uppercase text-slate-400 pt-2">
                Cursor / Claude Desktop / VS Code JSON Config
              </div>
              <pre className="p-4 rounded-lg bg-orbit-canvas text-slate-200 text-xs overflow-x-auto">
{JSON.stringify(
  {
    mcpServers: {
      orbitnext: {
        url: MCP_ENDPOINT,
        headers: {
          Authorization: "Bearer <YOUR_ORBITNEXT_MCP_TOKEN>",
        },
      },
    },
  },
  null,
  2,
)}
              </pre>
            </div>
          </div>
        )}

        {tab === "playground" && (
          <div className="max-w-4xl space-y-4">
            <h2 className="text-2xl font-bold text-white">MCP Playground</h2>
            <div className="bg-orbit-surface border border-white/10 rounded-xl p-5 space-y-3">
              <input
                type="password"
                placeholder="Paste MCP Token (orb_sbx_... or Frappe token key:secret)"
                value={pgToken}
                onChange={(e) => setPgToken(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-orbit-canvas border border-white/10 text-sm text-white"
              />
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <select
                  value={pgMethod}
                  onChange={(e) => setPgMethod(e.target.value)}
                  className="px-3 py-2 rounded-lg bg-orbit-canvas border border-white/10 text-sm text-white"
                >
                  <option value="tools/list">tools/list</option>
                  <option value="tools/call">tools/call</option>
                </select>
                <input
                  type="text"
                  value={pgParams}
                  onChange={(e) => setPgParams(e.target.value)}
                  placeholder='{"name":"get_company_kpis","arguments":{}}'
                  className="md:col-span-2 px-3 py-2 rounded-lg bg-orbit-canvas border border-white/10 text-sm font-mono text-white"
                />
              </div>
              <button
                type="button"
                disabled={pgRunning}
                onClick={() => void runPlayground()}
                className="py-2 px-5 rounded-lg bg-orbit-primary hover:bg-blue-600 text-white text-sm font-semibold"
              >
                {pgRunning ? "Executing..." : "Run MCP Request"}
              </button>
              {pgOutput && (
                <pre className="p-4 rounded-lg bg-orbit-canvas border border-white/10 text-xs text-emerald-300 overflow-x-auto max-h-96">
                  {pgOutput}
                </pre>
              )}
            </div>
          </div>
        )}

        {tab === "billing" && (
          <div className="max-w-5xl space-y-6">
            <h2 className="text-2xl font-bold text-white">Subscriptions (Stripe) & Activity</h2>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              {PLANS.map((plan) => {
                const isCurrent = (subscription?.plan || "beta_free") === plan.id;
                return (
                  <div
                    key={plan.id}
                    className={`p-5 rounded-xl border flex flex-col justify-between ${
                      isCurrent
                        ? "bg-orbit-elevated border-orbit-primary"
                        : "bg-orbit-surface border-white/10"
                    }`}
                  >
                    <div>
                      <div className="text-sm font-bold text-white">{plan.name}</div>
                      <div className="text-2xl font-bold text-orbit-cyan mt-1">{plan.price}</div>
                      <div className="text-xs text-slate-400 mt-1">
                        {plan.calls} · {plan.tokens}
                      </div>
                      <ul className="mt-4 space-y-1.5 text-xs text-slate-300">
                        {plan.features.map((f) => (
                          <li key={f}>• {f}</li>
                        ))}
                      </ul>
                    </div>
                    <button
                      type="button"
                      disabled={isCurrent || plan.id === "beta_free"}
                      onClick={() => void startStripeCheckout(plan.id)}
                      className={`mt-5 w-full py-2 rounded-lg text-xs font-semibold ${
                        isCurrent
                          ? "bg-white/10 text-slate-400 cursor-default"
                          : "bg-orbit-primary hover:bg-blue-600 text-white"
                      }`}
                    >
                      {isCurrent ? "Current Plan" : `Upgrade via Stripe`}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="bg-orbit-surface border border-white/10 rounded-xl overflow-hidden">
              <div className="px-4 py-3 border-b border-white/10 flex items-center gap-2 text-sm font-semibold text-white">
                <Activity className="w-4 h-4 text-orbit-cyan" /> Recent MCP Tool Activity
              </div>
              <table className="w-full text-xs text-left">
                <thead className="bg-white/5 uppercase text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5">Tool</th>
                    <th className="px-4 py-2.5">Module</th>
                    <th className="px-4 py-2.5">Scope</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Latency</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2.5 font-mono text-white">{l.tool_name}</td>
                      <td className="px-4 py-2.5 text-slate-300">{l.module_key || "-"}</td>
                      <td className="px-4 py-2.5 text-slate-300">{l.scope}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={
                            l.status === "success" ? "text-emerald-400" : "text-rose-400"
                          }
                        >
                          {l.status}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-slate-400">{l.latency_ms} ms</td>
                    </tr>
                  ))}
                  {logs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                        No MCP tool calls recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
