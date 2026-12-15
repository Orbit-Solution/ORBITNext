/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

import { type FormEvent, useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import {
  Activity,
  ArrowRight,
  Blocks,
  BookOpen,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Mail,
  Menu,
  Moon,
  PanelLeft,
  Play,
  Plug,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  Terminal,
  Trash2,
  X,
  Zap,
} from "lucide-react";

import { ConnectionsGuide } from "./components/ConnectionsGuide";
import { OnboardingChecklist } from "./components/OnboardingChecklist";
import { PlaygroundStudio } from "./components/PlaygroundStudio";
import { PromptLibrary } from "./components/PromptLibrary";
import { ScrollToTop } from "./components/ScrollToTop";
import { ERP_MODULES, INDUSTRY_PRESETS, PLANS } from "./lib/presets";
import type { PromptTemplate } from "./lib/prompts";
import {
  generateOrbitToken,
  isSecretKeyMisconfigured,
  isSupabaseReady,
  MCP_ENDPOINT,
  sha256Hex,
  supabase,
} from "./lib/supabase";

type TabKey =
  | "dashboard"
  | "modules"
  | "tokens"
  | "connections"
  | "prompts"
  | "playground"
  | "billing";
type ThemeMode = "dark" | "light";

interface Workspace {
  id: string;
  name: string;
  industry: string;
  environment: "sandbox" | "production";
  frappe_site_name: string;
  status: string;
}

interface WorkspaceModule {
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
}

interface Subscription {
  plan: string;
  status: string;
  monthly_call_limit: number;
  max_tokens: number;
  allow_production: boolean;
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

const INDUSTRY_PROMPTS: Record<string, string> = {
  Automotive:
    "Create a vehicle service workflow tracking plate number, service history, spare parts, and invoice payment.",
  "Retail & Wholesale":
    "Analyze stock across all warehouses and draft purchase orders for every item below reorder level.",
  "Tea & Agriculture":
    "Build a factory dashboard comparing raw leaf intake, production yield, and weekly batch costs.",
  Manufacturing:
    "Show daily production output, active work orders, material consumption, and scrap wastage.",
  Hospitality:
    "Summarize monthly procurement spend by supplier and flag invoices awaiting approval.",
  Construction:
    "Track active project budgets, open tasks, and material procurement costs per site.",
  "Professional Services":
    "List overdue customer invoices and draft a follow-up summary for each account manager.",
  Other:
    "Build an executive KPI dashboard showing monthly revenue, expenses, and cash flow.",
};

function GoogleIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function ThemeToggle({
  theme,
  onToggle,
}: {
  theme: ThemeMode;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold border border-slate-300 dark:border-white/15 bg-white dark:bg-white/10 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/15 shadow-sm transition-all active:scale-95"
    >
      {theme === "dark" ? (
        <>
          <Sun className="w-3.5 h-3.5 text-amber-400" />
          <span>Light</span>
        </>
      ) : (
        <>
          <Moon className="w-3.5 h-3.5 text-indigo-600" />
          <span>Dark</span>
        </>
      )}
    </button>
  );
}

const VALID_TABS: TabKey[] = [
  "dashboard",
  "modules",
  "tokens",
  "connections",
  "prompts",
  "playground",
  "billing",
];

function getInitialTabFromHash(): TabKey {
  const raw = window.location.hash.replace(/^#/, "").trim() as TabKey;
  return VALID_TABS.includes(raw) ? raw : "dashboard";
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => {
    const queryTheme = new URLSearchParams(window.location.search).get("theme");
    if (queryTheme === "light" || queryTheme === "dark") return queryTheme;
    const saved = localStorage.getItem("orbitnext-theme");
    return saved === "light" ? "light" : "dark";
  });

  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabKey>(getInitialTabFromHash);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toast, setToast] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWs, setActiveWs] = useState<Workspace | null>(null);
  const [modules, setModules] = useState<WorkspaceModule[]>([]);
  const [tokens, setTokens] = useState<McpToken[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [logs, setLogs] = useState<UsageLog[]>([]);

  // Auth form state
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authMsg, setAuthMsg] = useState<{ type: "error" | "success"; text: string } | null>(null);
  const [previewIndustry, setPreviewIndustry] = useState("Automotive");

  // Workspace creation form
  const [wsName, setWsName] = useState("");
  const [wsIndustry, setWsIndustry] = useState("Automotive");
  const [wsBusy, setWsBusy] = useState(false);

  // Module search
  const [moduleSearch, setModuleSearch] = useState("");

  // Token creation form
  const [tokLabel, setTokLabel] = useState("Claude Desktop");
  const [tokErpUser, setTokErpUser] = useState("");
  const [tokScopes, setTokScopes] = useState<string[]>(["read", "draft"]);
  const [tokExpiryDays, setTokExpiryDays] = useState<number>(90);
  const [newlyCreatedToken, setNewlyCreatedToken] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Playground handoff state
  const [pgToken, setPgToken] = useState("");
  const [pgToolName, setPgToolName] = useState<string | undefined>(undefined);
  const [pgToolArgs, setPgToolArgs] = useState<Record<string, unknown> | undefined>(undefined);
  const [pgPromptHandoff, setPgPromptHandoff] = useState<{ id: number; text: string } | undefined>(
    undefined,
  );

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    localStorage.setItem("orbitnext-theme", theme);
  }, [theme]);

  useEffect(() => {
    function onHashChange() {
      const next = getInitialTabFromHash();
      if (window.location.hash && VALID_TABS.includes(window.location.hash.slice(1) as TabKey)) {
        setTab(next);
      }
    }
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    const searchParams = new URLSearchParams(window.location.search);
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const oauthErr =
      searchParams.get("error_description") ||
      hashParams.get("error_description") ||
      searchParams.get("error") ||
      hashParams.get("error");
    if (oauthErr) {
      setAuthMsg({
        type: "error",
        text: `Google sign-in error: ${decodeURIComponent(oauthErr.replace(/\+/g, " "))}`,
      });
      window.history.replaceState({}, "", window.location.pathname);
    }

    if (isSecretKeyMisconfigured) {
      setAuthMsg({
        type: "error",
        text: "portal/.env is using a Secret key (sb_secret_...). Replace VITE_SUPABASE_PUBLISHABLE_KEY with your Publishable key (sb_publishable_...) and restart npm run dev.",
      });
    }

    let mounted = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!mounted) return;
      if (error) {
        setAuthMsg({ type: "error", text: error.message });
      }
      setUser(data.session?.user ?? null);
      setTokErpUser(data.session?.user?.email || "");
      setLoading(false);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      setUser(session?.user ?? null);
      setTokErpUser(session?.user?.email || "");
      setLoading(false);
      if (event === "SIGNED_IN" && (window.location.search || window.location.hash.includes("access_token"))) {
        window.history.replaceState({}, "", `${window.location.pathname}#${getInitialTabFromHash()}`);
      }
    });

    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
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

  function showToast(text: string, type: "success" | "error" = "success") {
    setToast({ type, text });
    setTimeout(() => setToast(null), type === "error" ? 5000 : 3000);
  }

  function copyText(id: string, value: string) {
    void navigator.clipboard.writeText(value);
    setCopiedId(id);
    showToast("Copied to clipboard");
    setTimeout(() => setCopiedId(null), 2000);
  }

  function toggleTheme() {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }

  function navigateTab(next: TabKey) {
    setTab(next);
    setMobileMenuOpen(false);
    if (window.location.hash !== `#${next}`) {
      window.history.replaceState(null, "", `#${next}`);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function handleTryPromptInPlayground(tpl: PromptTemplate) {
    setPgToolName(tpl.playgroundTool);
    setPgToolArgs(tpl.playgroundArgs);
    setPgPromptHandoff({ id: Date.now(), text: tpl.prompt });
    navigateTab("playground");
    showToast(`Loaded "${tpl.title}" in MCP Playground`);
  }

  async function loadWorkspaces() {
    if (!supabase || !user) return;
    const { data, error } = await supabase
      .from("workspaces")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) {
      showToast(`Failed to load workspaces: ${error.message}`, "error");
      return;
    }
    const list = (data as Workspace[]) || [];
    setWorkspaces(list);
    if (list.length > 0 && !activeWs) {
      setActiveWs(list[0]);
    }
  }

  async function loadWorkspaceDetails(wsId: string) {
    if (!supabase) return;
    const [modRes, tokRes, subRes, logRes] = await Promise.all([
      supabase.from("workspace_modules").select("*").eq("workspace_id", wsId),
      supabase
        .from("mcp_tokens")
        .select("*")
        .eq("workspace_id", wsId)
        .order("created_at", { ascending: false }),
      supabase.from("subscriptions").select("*").eq("workspace_id", wsId).maybeSingle(),
      supabase
        .from("mcp_usage_logs")
        .select("*")
        .eq("workspace_id", wsId)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);
    setModules((modRes.data as WorkspaceModule[]) || []);
    setTokens((tokRes.data as McpToken[]) || []);
    setSubscription((subRes.data as Subscription) || null);
    setLogs((logRes.data as UsageLog[]) || []);
  }

  async function signInWithGoogle() {
    if (!supabase) return;
    if (isSecretKeyMisconfigured) {
      setAuthMsg({
        type: "error",
        text: "Cannot sign in with a Secret key in browser. Set VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... in portal/.env and restart npm run dev.",
      });
      return;
    }
    setGoogleBusy(true);
    setAuthMsg(null);
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}`,
        queryParams: { prompt: "select_account" },
      },
    });
    if (error) {
      setAuthMsg({ type: "error", text: error.message });
      setGoogleBusy(false);
      return;
    }
    if (!data?.url) {
      setAuthMsg({
        type: "error",
        text: "Supabase did not return a Google OAuth URL. Check Authentication → Providers → Google.",
      });
      setGoogleBusy(false);
    }
  }

  async function handleEmailSubmit(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !email.trim() || !password) return;
    setAuthBusy(true);
    setAuthMsg(null);
    const res =
      authMode === "login"
        ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
        : await supabase.auth.signUp({ email: email.trim(), password });

    setAuthBusy(false);
    if (res.error) {
      const hint = res.error.message.includes("secret API key")
        ? " — Use your Publishable key (sb_publishable_...) in portal/.env, not the Secret key."
        : "";
      setAuthMsg({ type: "error", text: `${res.error.message}${hint}` });
    } else if (authMode === "signup") {
      setAuthMsg({
        type: "success",
        text: "Account created! Check your email to confirm your address before signing in.",
      });
    }
  }

  async function createWorkspaceWithValues(name: string, industry: string) {
    if (!supabase || !user || !name.trim()) return;
    setWsBusy(true);
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 24);
    const siteName = `sbx-${slug || "ws"}-${Date.now().toString(36)}.erp.orbitsolution.site`;
    const { data, error } = await supabase
      .from("workspaces")
      .insert({
        owner_id: user.id,
        name: name.trim(),
        industry,
        environment: "sandbox",
        frappe_site_name: siteName,
        status: "active",
      })
      .select()
      .single();
    setWsBusy(false);
    if (error || !data) {
      showToast(error?.message || "Failed to create workspace", "error");
      return;
    }

    const preset = INDUSTRY_PRESETS[industry] || INDUSTRY_PRESETS.Other;
    const modRows = ERP_MODULES.map((m) => ({
      workspace_id: data.id,
      module_key: m.key,
      enabled: preset.includes(m.key),
      access_level: m.key === "customization" ? "customize" : "draft",
    }));
    const { error: modErr } = await supabase.from("workspace_modules").insert(modRows);
    if (modErr) {
      showToast(`Workspace created, but module setup failed: ${modErr.message}`, "error");
    }

    setWsName("");
    await loadWorkspaces();
    setActiveWs(data as Workspace);
    showToast(`Workspace "${data.name}" created with ${industry} preset`);
  }

  async function createWorkspace(e: FormEvent) {
    e.preventDefault();
    await createWorkspaceWithValues(wsName, wsIndustry);
  }

  async function toggleModule(moduleKey: string, enabled: boolean) {
    if (!supabase || !activeWs) {
      showToast("Create or select a workspace first to toggle modules.", "error");
      return;
    }
    const previous = modules;
    const exists = modules.some((m) => m.module_key === moduleKey);
    const nextModules = exists
      ? modules.map((m) => (m.module_key === moduleKey ? { ...m, enabled } : m))
      : [
          ...modules,
          {
            module_key: moduleKey,
            enabled,
            access_level: moduleKey === "customization" ? "customize" : "draft",
          },
        ];
    setModules(nextModules);

    const { error } = await supabase.from("workspace_modules").upsert(
      {
        workspace_id: activeWs.id,
        module_key: moduleKey,
        enabled,
        access_level: moduleKey === "customization" ? "customize" : "draft",
      },
      { onConflict: "workspace_id,module_key" },
    );
    if (error) {
      setModules(previous);
      showToast(`Failed to update module: ${error.message}`, "error");
      return;
    }
    await loadWorkspaceDetails(activeWs.id);
    showToast(`${moduleKey.replace("_", " ")} ${enabled ? "enabled" : "disabled"}`);
  }

  async function applyIndustryPreset() {
    if (!supabase || !activeWs) return;
    const preset = INDUSTRY_PRESETS[activeWs.industry] || INDUSTRY_PRESETS.Other;
    const rows = ERP_MODULES.map((m) => ({
      workspace_id: activeWs.id,
      module_key: m.key,
      enabled: preset.includes(m.key),
      access_level: m.key === "customization" ? "customize" : "draft",
    }));
    const { error } = await supabase.from("workspace_modules").upsert(rows, {
      onConflict: "workspace_id,module_key",
    });
    if (error) {
      showToast(`Failed to apply preset: ${error.message}`, "error");
      return;
    }
    await loadWorkspaceDetails(activeWs.id);
    showToast(`Applied ${activeWs.industry} module preset`);
  }

  async function createTokenRecord(
    label: string,
    erpUser: string,
    scopes: string[],
    allowedModules: string[],
    expiryDays: number,
  ) {
    if (!supabase || !user || !activeWs) return null;
    const { plaintext, prefix } = generateOrbitToken(activeWs.environment);
    const tokenHash = await sha256Hex(plaintext);
    const expires =
      expiryDays > 0 ? new Date(Date.now() + expiryDays * 86400 * 1000).toISOString() : null;

    const { error } = await supabase.from("mcp_tokens").insert({
      workspace_id: activeWs.id,
      created_by: user.id,
      label: label.trim(),
      token_prefix: prefix,
      token_hash: tokenHash,
      mapped_erp_user: erpUser.trim() || user.email || "user@orbitnext.io",
      allowed_modules: allowedModules,
      allowed_scopes: scopes,
      expires_at: expires,
    });
    if (error) {
      showToast(`Failed to generate token: ${error.message}`, "error");
      return null;
    }
    setNewlyCreatedToken(plaintext);
    setPgToken(plaintext);
    await loadWorkspaceDetails(activeWs.id);
    return plaintext;
  }

  async function mintToken(e: FormEvent) {
    e.preventDefault();
    if (!activeWs || !tokLabel.trim()) {
      showToast("Create or select a workspace first to generate MCP tokens.", "error");
      return;
    }
    const enabledKeys = modules.filter((m) => m.enabled).map((m) => m.module_key);
    const created = await createTokenRecord(
      tokLabel,
      tokErpUser,
      tokScopes,
      enabledKeys,
      tokExpiryDays,
    );
    if (created) showToast("New MCP token generated");
  }

  async function rotateToken(old: McpToken) {
    if (!supabase || !activeWs) return;
    const { error } = await supabase
      .from("mcp_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", old.id);
    if (error) {
      showToast(`Failed to revoke old token: ${error.message}`, "error");
      return;
    }
    const created = await createTokenRecord(
      `${old.label} (Rotated)`,
      old.mapped_erp_user,
      old.allowed_scopes,
      old.allowed_modules,
      tokExpiryDays,
    );
    if (created) showToast("Token rotated — copy your replacement token above");
  }

  async function revokeToken(id: string) {
    if (!supabase || !activeWs) return;
    const { error } = await supabase
      .from("mcp_tokens")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", id);
    if (error) {
      showToast(`Failed to revoke token: ${error.message}`, "error");
      return;
    }
    await loadWorkspaceDetails(activeWs.id);
    showToast("MCP token revoked");
  }

  async function deleteToken(id: string) {
    if (!supabase || !activeWs) return;
    const { error } = await supabase.from("mcp_tokens").delete().eq("id", id);
    if (error) {
      showToast(`Failed to remove token: ${error.message}`, "error");
      return;
    }
    await loadWorkspaceDetails(activeWs.id);
    showToast("MCP token removed permanently");
  }

  async function startStripeCheckout(planId: string) {
    if (!supabase || !activeWs) {
      showToast("Create a workspace first before upgrading your plan.", "error");
      return;
    }
    const { data, error } = await supabase.functions.invoke("create-checkout-session", {
      body: { workspace_id: activeWs.id, plan: planId },
    });
    if (error || !data?.url) {
      showToast(
        error?.message ||
          "Stripe Checkout Edge Function not deployed yet. Configure STRIPE_SECRET_KEY in Supabase.",
        "error",
      );
      return;
    }
    window.location.href = data.url;
  }

  if (!isSupabaseReady) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-orbit-canvas text-slate-900 dark:text-slate-100 bg-orbit-grid flex items-center justify-center p-6">
        <div className="fixed top-5 right-5">
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
        <div className="max-w-lg w-full bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-2xl p-8 shadow-orbit-card">
          <h1 className="text-2xl font-bold mb-2 text-slate-900 dark:text-white">
            Orbit<span className="text-orbit-primary dark:text-orbit-cyan">Next</span> MCP Portal
          </h1>
          <p className="text-slate-700 dark:text-slate-300 text-sm">
            Set <code className="text-orbit-primary dark:text-orbit-cyan">VITE_SUPABASE_URL</code>{" "}
            and{" "}
            <code className="text-orbit-primary dark:text-orbit-cyan">
              VITE_SUPABASE_PUBLISHABLE_KEY
            </code>{" "}
            in <code>portal/.env</code> to connect to your Supabase project.
          </p>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-orbit-canvas text-slate-800 dark:text-slate-200 bg-orbit-grid flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-orbit-primary dark:text-orbit-cyan" />
        <span className="text-sm font-semibold">Loading OrbitNext MCP Portal...</span>
      </div>
    );
  }

  if (!user) {
    const previewModules = INDUSTRY_PRESETS[previewIndustry] || INDUSTRY_PRESETS.Other;
    return (
      <div className="min-h-screen bg-slate-100 dark:bg-orbit-canvas text-slate-900 dark:text-slate-100 bg-orbit-grid relative overflow-x-hidden flex flex-col transition-colors duration-200">
        <div className="pointer-events-none absolute -top-32 -left-32 w-96 h-96 rounded-full bg-blue-500/15 dark:bg-orbit-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-cyan-400/15 dark:bg-orbit-cyan/15 blur-3xl" />

        {/* Top Navigation Bar */}
        <header className="relative z-10 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-orbit-primary to-orbit-cyan flex items-center justify-center text-white font-bold shadow-orbit-glow">
              O
            </div>
            <div>
              <div className="text-lg font-bold leading-none text-slate-900 dark:text-white">
                Orbit<span className="text-orbit-primary dark:text-orbit-cyan">Next</span>{" "}
                <span className="text-xs font-semibold px-1.5 py-0.5 rounded bg-blue-100 dark:bg-orbit-primary/25 text-blue-800 dark:text-orbit-glow align-middle">
                  MCP
                </span>
              </div>
              <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-0.5">
                AI-Native ERP Infrastructure
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="https://erp.orbitsolution.site"
              target="_blank"
              rel="noopener noreferrer"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border border-slate-300 dark:border-white/15 bg-white dark:bg-white/5 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-white/10 transition"
            >
              <span>OrbitNext ERP</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </div>
        </header>

        {/* Main Split Hero + Auth Card */}
        <div className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
          {/* Left Interactive Showcase */}
          <div className="lg:col-span-7 min-w-0 space-y-6">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-blue-100/90 dark:bg-orbit-primary/20 text-blue-900 dark:text-orbit-glow border border-blue-200 dark:border-orbit-primary/30">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Your Business. Your ERP. Your Rules.</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight leading-tight text-slate-900 dark:text-white">
              Customize your ERP with{" "}
              <span className="bg-gradient-to-r from-orbit-primary to-cyan-600 dark:to-orbit-cyan bg-clip-text text-transparent">
                natural language.
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-700 dark:text-slate-300 max-w-xl leading-relaxed">
              Connect Claude, ChatGPT, Cursor, VS Code, or Antigravity to your dedicated OrbitNext
              ERP workspace via the Model Context Protocol — with scoped tokens, guided setup, and
              Safe Mode guardrails.
            </p>

            {/* Interactive Industry Preview */}
            <div className="rounded-2xl bg-white dark:bg-orbit-surface/90 backdrop-blur border border-slate-200 dark:border-white/10 p-5 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                  Interactive Industry Preview
                </span>
                <span className="text-xs text-orbit-primary dark:text-orbit-cyan font-semibold">
                  {previewModules.length} modules auto-enabled
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {Object.keys(INDUSTRY_PRESETS)
                  .slice(0, 6)
                  .map((ind) => {
                    const selected = previewIndustry === ind;
                    return (
                      <button
                        key={ind}
                        type="button"
                        onClick={() => setPreviewIndustry(ind)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                          selected
                            ? "bg-orbit-primary text-white shadow-sm scale-[1.02]"
                            : "bg-slate-100 dark:bg-white/10 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-white/15"
                        }`}
                      >
                        {ind}
                      </button>
                    );
                  })}
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10 p-3.5 text-xs">
                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 mb-1.5 font-semibold">
                  <Terminal className="w-3.5 h-3.5 text-orbit-primary dark:text-orbit-cyan" />
                  <span>Example AI Agent Prompt ({previewIndustry})</span>
                </div>
                <p className="text-slate-900 dark:text-slate-100 italic leading-relaxed">
                  &ldquo;{INDUSTRY_PROMPTS[previewIndustry]}&rdquo;
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              {[
                { icon: ShieldCheck, title: "Safe Mode", desc: "Drafts only, zero silent deletes" },
                { icon: KeyRound, title: "SHA-256 Tokens", desc: "Scoped per module & role" },
                { icon: Zap, title: "27 Tools · 8 Prompts", desc: "11 modular ERP toolpacks" },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="rounded-xl bg-white dark:bg-orbit-surface/80 border border-slate-200 dark:border-white/10 p-3.5 shadow-sm"
                  >
                    <Icon className="w-4 h-4 text-orbit-primary dark:text-orbit-cyan mb-1.5" />
                    <div className="text-xs font-bold text-slate-900 dark:text-white">
                      {item.title}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                      {item.desc}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Auth Card */}
          <div className="lg:col-span-5 min-w-0 w-full">
            <div className="w-full max-w-md mx-auto bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-orbit-card">
              <div className="grid grid-cols-2 p-1 rounded-xl bg-slate-100 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10 mb-6">
                {(["login", "signup"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setAuthMode(mode);
                      setAuthMsg(null);
                    }}
                    className={`py-2 text-xs font-bold rounded-lg transition-all ${
                      authMode === mode
                        ? "bg-white dark:bg-orbit-elevated text-slate-900 dark:text-white shadow-sm"
                        : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {mode === "login" ? "Sign In" : "Create Account"}
                  </button>
                ))}
              </div>

              <div className="mb-5">
                <h2 className="text-2xl font-bold text-slate-900 dark:text-white">
                  {authMode === "login" ? "Welcome back" : "Create your workspace"}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {authMode === "login"
                    ? "Sign in to manage ERP modules, MCP tokens, and AI agents."
                    : "Start with a free OrbitNext Beta sandbox (1,000 calls/month)."}
                </p>
              </div>

              <form onSubmit={(e) => void handleEmailSubmit(e)} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    Work Email
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="email"
                      required
                      placeholder="founder@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/50 focus:border-orbit-primary transition"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200 mb-1.5">
                    Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      minLength={6}
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full pl-10 pr-10 py-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/50 focus:border-orbit-primary transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white transition"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-orbit-primary to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white text-sm font-semibold shadow-orbit-glow flex items-center justify-center gap-2 transition-all active:scale-[0.99] disabled:opacity-60"
                >
                  {authBusy ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>{authMode === "login" ? "Sign In" : "Create Free Account"}</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-slate-200 dark:border-white/10" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="px-3 bg-white dark:bg-orbit-surface text-slate-600 dark:text-slate-400 font-semibold">
                    or continue with
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={googleBusy}
                onClick={() => void signInWithGoogle()}
                className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-orbit-elevated hover:bg-slate-50 dark:hover:bg-white/10 border border-slate-300 dark:border-white/15 text-slate-900 dark:text-white text-sm font-semibold flex items-center justify-center gap-3 shadow-sm transition-all active:scale-[0.99] disabled:opacity-60"
              >
                {googleBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <GoogleIcon className="w-5 h-5" />
                )}
                <span>Sign in with Google</span>
              </button>

              {authMsg && (
                <div
                  className={`mt-4 p-3 rounded-xl text-xs leading-relaxed border font-medium ${
                    authMsg.type === "error"
                      ? "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-500/40 text-rose-800 dark:text-rose-200"
                      : "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-500/40 text-emerald-800 dark:text-emerald-200"
                  }`}
                >
                  {authMsg.text}
                </div>
              )}
            </div>
          </div>
        </div>

        <ScrollToTop />
      </div>
    );
  }

  const navItems: { key: TabKey; label: string; icon: typeof LayoutDashboard }[] = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "modules", label: "ERP Modules", icon: Blocks },
    { key: "tokens", label: "MCP Tokens", icon: KeyRound },
    { key: "connections", label: "AI Connections", icon: Plug },
    { key: "prompts", label: "Prompt Templates", icon: BookOpen },
    { key: "playground", label: "MCP Playground", icon: Play },
    { key: "billing", label: "Activity & Billing", icon: CreditCard },
  ];

  const enabledCount = modules.filter((m) => m.enabled).length;
  const activeTokensCount = tokens.filter((t) => !t.revoked_at).length;
  const callLimit = subscription?.monthly_call_limit || 1000;
  const callsUsed = logs.length;
  const quotaPct = Math.min(100, Math.round((callsUsed / Math.max(callLimit, 1)) * 100));
  const successCalls = logs.filter((l) => l.status === "success").length;
  const successRate = callsUsed > 0 ? Math.round((successCalls / callsUsed) * 100) : 100;
  const avgLatency =
    callsUsed > 0
      ? Math.round(logs.reduce((acc, l) => acc + (l.latency_ms || 0), 0) / callsUsed)
      : 0;

  const filteredModules = ERP_MODULES.filter(
    (m) =>
      m.label.toLowerCase().includes(moduleSearch.toLowerCase()) ||
      m.description.toLowerCase().includes(moduleSearch.toLowerCase()),
  );

  const sidebarContent = (isMobile: boolean) => (
    <div className="flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-6">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-orbit-primary to-orbit-cyan flex items-center justify-center text-white text-sm font-bold shrink-0">
              O
            </div>
            {(!sidebarCollapsed || isMobile) && (
              <div className="text-lg font-bold text-slate-900 dark:text-white truncate">
                Orbit<span className="text-orbit-primary dark:text-orbit-cyan">Next</span>{" "}
                <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                  MCP
                </span>
              </div>
            )}
          </div>
          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {workspaces.length > 0 && (!sidebarCollapsed || isMobile) && (
          <div className="mb-5">
            <label className="text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-400 block mb-1.5 font-bold">
              Active Workspace
            </label>
            <select
              value={activeWs?.id || ""}
              onChange={(e) =>
                setActiveWs(workspaces.find((w) => w.id === e.target.value) || null)
              }
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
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
                title={item.label}
                onClick={() => navigateTab(item.key)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-semibold transition-all ${
                  active
                    ? "bg-blue-50 dark:bg-orbit-primary/25 text-blue-900 dark:text-white border border-blue-200 dark:border-orbit-primary/50 shadow-sm"
                    : "text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active
                      ? "text-orbit-primary dark:text-orbit-cyan"
                      : "text-slate-500 dark:text-slate-400"
                  }`}
                />
                {(!sidebarCollapsed || isMobile) && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>
      </div>

      <div className="pt-4 border-t border-slate-200 dark:border-white/10 space-y-3">
        {(!sidebarCollapsed || isMobile) && (
          <a
            href="https://erp.orbitsolution.site"
            target="_blank"
            rel="noopener noreferrer"
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl bg-blue-50 dark:bg-orbit-primary/15 border border-blue-200 dark:border-orbit-primary/30 text-xs font-semibold text-blue-900 dark:text-orbit-glow hover:bg-blue-100 dark:hover:bg-orbit-primary/25 transition"
          >
            <span>Open OrbitNext ERP</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-orbit-primary/25 text-orbit-primary dark:text-orbit-glow flex items-center justify-center text-xs font-bold uppercase shrink-0">
            {(user.email || "U")[0]}
          </div>
          {(!sidebarCollapsed || isMobile) && (
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                {user.email}
              </div>
              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Connected
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => void supabase?.auth.signOut()}
          className="w-full flex items-center justify-center gap-2 py-2 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-xs font-semibold text-slate-800 dark:text-slate-200 transition"
        >
          <LogOut className="w-3.5 h-3.5" />
          {(!sidebarCollapsed || isMobile) && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-100 dark:bg-orbit-canvas text-slate-900 dark:text-slate-100 transition-colors duration-200">
      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 right-5 z-50 max-w-md px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl flex items-center gap-2 border ${
            toast.type === "error"
              ? "bg-rose-600 text-white border-rose-500"
              : "bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent"
          }`}
        >
          <Check
            className={`w-3.5 h-3.5 shrink-0 ${
              toast.type === "error" ? "text-white" : "text-emerald-400 dark:text-emerald-600"
            }`}
          />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-sm md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Slide-Over Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-white dark:bg-orbit-surface border-r border-slate-200 dark:border-white/10 p-5 transform transition-transform duration-200 md:hidden ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {sidebarContent(true)}
      </aside>

      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-white dark:bg-orbit-surface border-r border-slate-200 dark:border-white/10 p-4 transition-all duration-200 sticky top-0 h-screen ${
          sidebarCollapsed ? "w-[74px]" : "w-64"
        }`}
      >
        {sidebarContent(false)}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Sticky Responsive Topbar */}
        <header className="h-16 px-4 sm:px-8 border-b border-slate-200 dark:border-white/10 bg-white/90 dark:bg-orbit-surface/90 backdrop-blur flex items-center justify-between gap-3 sticky top-0 z-20">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 md:hidden"
            >
              <Menu className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label="Toggle sidebar"
              title="Toggle sidebar"
              className="hidden md:inline-flex p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition"
            >
              <PanelLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
                  {navItems.find((n) => n.key === tab)?.label}
                </h1>
                {activeWs && (
                  <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    {activeWs.name} · {activeWs.industry}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {activeWs && (
              <button
                type="button"
                onClick={() => void loadWorkspaceDetails(activeWs.id)}
                title="Refresh workspace data"
                className="p-2 rounded-full border border-slate-300 dark:border-white/15 bg-white dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/15 transition"
              >
                <RefreshCw className="w-3.5 h-3.5" />
              </button>
            )}
            <ThemeToggle theme={theme} onToggle={toggleTheme} />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 overflow-x-hidden">
          {tab === "dashboard" && (
            <div className="max-w-6xl space-y-6">
              <OnboardingChecklist
                hasWorkspace={Boolean(activeWs)}
                enabledModulesCount={enabledCount}
                activeTokensCount={activeTokensCount}
                totalCallsCount={callsUsed}
                onNavigate={(next) => navigateTab(next)}
              />

              {activeWs && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm hover:border-orbit-primary/50 transition">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Monthly MCP Quota
                    </div>
                    <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
                      {callsUsed} / {callLimit}
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 mt-2.5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-orbit-primary to-orbit-cyan"
                        style={{ width: `${quotaPct}%` }}
                      />
                    </div>
                    <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-1.5 uppercase">
                      Plan: {subscription?.plan || "beta_free"}
                    </div>
                  </div>

                  <div className="bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm hover:border-orbit-primary/50 transition">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Enabled ERP Modules
                    </div>
                    <div className="text-xl font-extrabold text-orbit-primary dark:text-orbit-cyan mt-1.5">
                      {enabledCount} / 11
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTab("modules")}
                      className="text-xs font-semibold text-orbit-primary dark:text-orbit-glow hover:underline mt-2"
                    >
                      Configure modules →
                    </button>
                  </div>

                  <div className="bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm hover:border-orbit-primary/50 transition">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Active MCP Tokens
                    </div>
                    <div className="text-xl font-extrabold text-slate-900 dark:text-white mt-1.5">
                      {activeTokensCount} / {subscription?.max_tokens || 3}
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTab("tokens")}
                      className="text-xs font-semibold text-orbit-primary dark:text-orbit-glow hover:underline mt-2"
                    >
                      Manage credentials →
                    </button>
                  </div>

                  <div className="bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-2xl p-5 shadow-sm hover:border-orbit-primary/50 transition">
                    <div className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                      Gateway Performance
                    </div>
                    <div className="text-xl font-extrabold text-emerald-600 dark:text-emerald-400 mt-1.5">
                      {successRate}% OK
                    </div>
                    <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400 mt-1.5 truncate">
                      Avg latency: {avgLatency} ms · 27 tools live
                    </div>
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => void createWorkspace(e)}
                className="bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-2xl p-5 sm:p-6 shadow-sm"
              >
                <h3 className="text-base font-bold text-slate-900 dark:text-white mb-1 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-orbit-primary dark:text-orbit-cyan" /> Create New
                  Sandbox Workspace
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 mb-4">
                  Pick your industry to auto-configure recommended ERP modules and a Free Beta
                  subscription (1,000 calls/mo).
                </p>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Business / Workspace Name"
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
                  />
                  <select
                    value={wsIndustry}
                    onChange={(e) => setWsIndustry(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
                  >
                    {Object.keys(INDUSTRY_PRESETS).map((ind) => (
                      <option key={ind} value={ind}>
                        {ind}
                      </option>
                    ))}
                  </select>
                  <button
                    type="submit"
                    disabled={wsBusy}
                    className="py-2.5 px-4 rounded-xl bg-orbit-primary hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition active:scale-[0.99] disabled:opacity-60"
                  >
                    {wsBusy ? "Creating..." : "Create Sandbox Workspace"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === "modules" && (
            <div className="max-w-5xl space-y-5">
              {!activeWs && (
                <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-amber-950 dark:text-amber-200">
                      Create a workspace first to unlock ERP module toggles
                    </div>
                    <div className="text-xs text-amber-900 dark:text-amber-300 mt-0.5">
                      Each workspace has its own isolated ERP modules and MCP tokens.
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={wsBusy}
                      onClick={() =>
                        void createWorkspaceWithValues("My OrbitNext Sandbox", "Automotive")
                      }
                      className="px-4 py-2 rounded-xl bg-orbit-primary hover:bg-blue-700 text-white text-xs font-semibold transition"
                    >
                      {wsBusy ? "Creating..." : "Quick-Create Sandbox"}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTab("dashboard")}
                      className="px-3.5 py-2 rounded-xl border border-amber-400 dark:border-amber-500/40 text-amber-950 dark:text-amber-200 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-500/10 transition"
                    >
                      Go to Dashboard
                    </button>
                  </div>
                </div>
              )}

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    placeholder="Filter ERP modules..."
                    value={moduleSearch}
                    onChange={(e) => setModuleSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-orbit-surface border border-slate-300 dark:border-white/15 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
                  />
                </div>
                {activeWs && (
                  <button
                    type="button"
                    onClick={() => void applyIndustryPreset()}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-300 dark:border-white/15 bg-white dark:bg-orbit-surface text-slate-800 dark:text-white hover:bg-slate-50 dark:hover:bg-white/5 transition"
                  >
                    Reset to {activeWs.industry} Preset
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredModules.map((m) => {
                  const row = modules.find((x) => x.module_key === m.key);
                  const enabled = Boolean(row?.enabled);
                  return (
                    <div
                      key={m.key}
                      className={`p-5 rounded-2xl border transition-all flex items-center justify-between gap-4 ${
                        enabled
                          ? "bg-blue-50/70 dark:bg-orbit-elevated border-orbit-primary/50 shadow-sm"
                          : "bg-white dark:bg-orbit-surface border-slate-200 dark:border-white/10"
                      }`}
                    >
                      <div>
                        <div className="font-bold text-sm text-slate-900 dark:text-white">
                          {m.label}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                          {m.description}
                        </div>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        disabled={!activeWs}
                        onClick={() => void toggleModule(m.key, !enabled)}
                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 disabled:opacity-45 disabled:cursor-not-allowed ${
                          enabled ? "bg-orbit-primary" : "bg-slate-300 dark:bg-white/15"
                        }`}
                      >
                        <span
                          className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition duration-200 ${
                            enabled ? "translate-x-5" : "translate-x-0"
                          }`}
                        />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {tab === "tokens" && (
            <div className="max-w-5xl space-y-6">
              {!activeWs && (
                <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-bold text-amber-950 dark:text-amber-200">
                      Create a workspace first to generate MCP tokens
                    </div>
                    <div className="text-xs text-amber-900 dark:text-amber-300 mt-0.5">
                      MCP tokens are scoped to a specific workspace and its enabled ERP modules.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={wsBusy}
                    onClick={() =>
                      void createWorkspaceWithValues("My OrbitNext Sandbox", "Automotive")
                    }
                    className="px-4 py-2 rounded-xl bg-orbit-primary hover:bg-blue-700 text-white text-xs font-semibold shrink-0 transition"
                  >
                    {wsBusy ? "Creating..." : "Quick-Create Sandbox"}
                  </button>
                </div>
              )}

              {newlyCreatedToken && (
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-500/40 space-y-2.5">
                  <div className="text-xs font-bold text-emerald-900 dark:text-emerald-300">
                    Copy your new MCP token now — it will never be shown again (stored SHA-256
                    hashed):
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="flex-1 p-2.5 rounded-xl bg-white dark:bg-black/40 border border-emerald-300 dark:border-white/10 text-xs text-emerald-900 dark:text-emerald-200 break-all">
                      {newlyCreatedToken}
                    </code>
                    <button
                      type="button"
                      onClick={() => copyText("new-tok", newlyCreatedToken)}
                      className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 transition"
                    >
                      {copiedId === "new-tok" ? (
                        <Check className="w-3.5 h-3.5" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      {copiedId === "new-tok" ? "Copied" : "Copy"}
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTab("connections")}
                      className="px-3.5 py-2 rounded-xl bg-orbit-primary hover:bg-blue-700 text-white text-xs font-semibold transition"
                    >
                      Connect AI Agent →
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTab("playground")}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold transition"
                    >
                      Test in Playground →
                    </button>
                  </div>
                </div>
              )}

              <form
                onSubmit={(e) => void mintToken(e)}
                className="bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-2xl p-5 space-y-4 shadow-sm"
              >
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <input
                    type="text"
                    required
                    placeholder="Token Label (e.g. Claude Desktop)"
                    value={tokLabel}
                    onChange={(e) => setTokLabel(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
                  />
                  <input
                    type="email"
                    required
                    placeholder="Mapped ERP User Email"
                    value={tokErpUser}
                    onChange={(e) => setTokErpUser(e.target.value)}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
                  />
                  <select
                    value={tokExpiryDays}
                    onChange={(e) => setTokExpiryDays(Number(e.target.value))}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
                  >
                    <option value={30}>Expires in 30 days</option>
                    <option value={90}>Expires in 90 days</option>
                    <option value={365}>Expires in 1 year</option>
                    <option value={0}>No expiration</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!activeWs}
                    className="py-2.5 px-4 rounded-xl bg-orbit-primary hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition active:scale-[0.99] disabled:opacity-50"
                  >
                    Generate Token
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-slate-700 dark:text-slate-300 font-semibold mr-1">
                    Allowed Scopes:
                  </span>
                  {["read", "draft", "customize"].map((sc) => {
                    const active = tokScopes.includes(sc);
                    return (
                      <button
                        key={sc}
                        type="button"
                        onClick={() =>
                          setTokScopes(
                            active ? tokScopes.filter((x) => x !== sc) : [...tokScopes, sc],
                          )
                        }
                        className={`px-3 py-1 rounded-full font-semibold border transition ${
                          active
                            ? "bg-blue-100 dark:bg-orbit-primary/25 border-orbit-primary text-blue-900 dark:text-orbit-glow"
                            : "bg-slate-100 dark:bg-white/5 border-slate-300 dark:border-white/10 text-slate-700 dark:text-slate-400"
                        }`}
                      >
                        {sc}
                      </button>
                    );
                  })}
                </div>
              </form>

              <div className="bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-2xl overflow-x-auto shadow-sm">
                <table className="w-full text-sm text-left min-w-[600px]">
                  <thead className="bg-slate-50 dark:bg-white/5 text-xs uppercase text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-3">Label</th>
                      <th className="px-4 py-3">Prefix</th>
                      <th className="px-4 py-3">Scopes</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {tokens.map((t) => (
                      <tr key={t.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02]">
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-white">
                          {t.label}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs text-orbit-primary dark:text-orbit-cyan">
                          {t.token_prefix}...
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
                          {t.allowed_scopes.join(", ")}
                        </td>
                        <td className="px-4 py-3 text-xs font-bold">
                          {t.revoked_at ? (
                            <span className="text-rose-600 dark:text-rose-400">Revoked</span>
                          ) : (
                            <span className="text-emerald-700 dark:text-emerald-400">Active</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {!t.revoked_at && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void rotateToken(t)}
                                  className="text-xs text-orbit-primary dark:text-orbit-glow hover:underline flex items-center gap-1 font-semibold"
                                >
                                  <RotateCw className="w-3.5 h-3.5" /> Rotate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void revokeToken(t.id)}
                                  className="text-xs text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 font-semibold"
                                >
                                  Revoke
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => void deleteToken(t.id)}
                              className="text-xs text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 font-semibold"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Remove
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {tokens.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-xs text-slate-600 dark:text-slate-400"
                        >
                          No MCP tokens created yet. Generate one above to connect your AI agent.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === "connections" && (
            <ConnectionsGuide
              endpoint={MCP_ENDPOINT}
              sessionToken={newlyCreatedToken || pgToken}
              copiedId={copiedId}
              onCopy={copyText}
              onOpenPrompts={() => navigateTab("prompts")}
            />
          )}

          {tab === "prompts" && (
            <PromptLibrary
              defaultIndustry={activeWs?.industry}
              copiedId={copiedId}
              onCopy={copyText}
              onTryInPlayground={handleTryPromptInPlayground}
            />
          )}

          {tab === "playground" && (
            <PlaygroundStudio
              token={pgToken}
              onTokenChange={setPgToken}
              selectedToolName={pgToolName}
              selectedToolArgs={pgToolArgs}
              incomingPrompt={pgPromptHandoff}
              copiedId={copiedId}
              onCopy={copyText}
            />
          )}

          {tab === "billing" && (
            <div className="max-w-5xl space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {PLANS.map((plan) => {
                  const isCurrent = (subscription?.plan || "beta_free") === plan.id;
                  return (
                    <div
                      key={plan.id}
                      className={`p-5 rounded-2xl border flex flex-col justify-between transition ${
                        isCurrent
                          ? "bg-blue-50/80 dark:bg-orbit-elevated border-orbit-primary shadow-sm"
                          : "bg-white dark:bg-orbit-surface border-slate-200 dark:border-white/10"
                      }`}
                    >
                      <div>
                        <div className="text-sm font-bold text-slate-900 dark:text-white">
                          {plan.name}
                        </div>
                        <div className="text-2xl font-extrabold text-orbit-primary dark:text-orbit-cyan mt-1">
                          {plan.price}
                        </div>
                        <div className="text-xs font-medium text-slate-600 dark:text-slate-400 mt-1">
                          {plan.calls} · {plan.tokens}
                        </div>
                        <ul className="mt-4 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                          {plan.features.map((f) => (
                            <li key={f}>• {f}</li>
                          ))}
                        </ul>
                      </div>
                      <button
                        type="button"
                        disabled={isCurrent || plan.id === "beta_free"}
                        onClick={() => void startStripeCheckout(plan.id)}
                        className={`mt-5 w-full py-2 rounded-xl text-xs font-semibold transition ${
                          isCurrent
                            ? "bg-slate-200 dark:bg-white/10 text-slate-600 dark:text-slate-300 cursor-default"
                            : "bg-orbit-primary hover:bg-blue-700 text-white"
                        }`}
                      >
                        {isCurrent ? "Current Plan" : "Upgrade via Stripe"}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 rounded-2xl overflow-x-auto shadow-sm">
                <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
                  <Activity className="w-4 h-4 text-orbit-primary dark:text-orbit-cyan" /> Recent
                  MCP Tool Activity
                </div>
                <table className="w-full text-xs text-left min-w-[540px]">
                  <thead className="bg-slate-50 dark:bg-white/5 uppercase text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="px-4 py-2.5">Tool</th>
                      <th className="px-4 py-2.5">Module</th>
                      <th className="px-4 py-2.5">Scope</th>
                      <th className="px-4 py-2.5">Status</th>
                      <th className="px-4 py-2.5">Latency</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-white/5">
                    {logs.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-900 dark:text-white">
                          {l.tool_name}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                          {l.module_key || "-"}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700 dark:text-slate-300">
                          {l.scope}
                        </td>
                        <td className="px-4 py-2.5 font-bold">
                          <span
                            className={
                              l.status === "success"
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }
                          >
                            {l.status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-400">
                          {l.latency_ms} ms
                        </td>
                      </tr>
                    ))}
                    {logs.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-4 py-8 text-center text-slate-600 dark:text-slate-400"
                        >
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

      <ScrollToTop />
    </div>
  );
}
