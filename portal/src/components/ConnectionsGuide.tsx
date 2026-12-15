/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

import { useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  FolderOpen,
  KeyRound,
  Monitor,
  Sparkles,
  X,
} from "lucide-react";

import {
  type OsType,
  PLATFORM_GUIDES,
  type PlatformId,
} from "../lib/platforms";

interface ConnectionsGuideProps {
  endpoint: string;
  sessionToken: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onOpenPrompts: () => void;
}

export function ConnectionsGuide({
  endpoint,
  sessionToken,
  copiedId,
  onCopy,
  onOpenPrompts,
}: ConnectionsGuideProps) {
  const [platformId, setPlatformId] = useState<PlatformId>("claude");
  const [os, setOs] = useState<OsType>("macos");
  const [authKind, setAuthKind] = useState<"portal" | "frappe">("portal");
  const [customToken, setCustomToken] = useState(sessionToken);

  const guide = PLATFORM_GUIDES.find((g) => g.id === platformId) || PLATFORM_GUIDES[0];

  const effectiveToken = customToken.trim();
  const authHeader = effectiveToken
    ? effectiveToken.startsWith("Bearer ") || effectiveToken.startsWith("token ")
      ? effectiveToken
      : authKind === "frappe"
        ? `token ${effectiveToken}`
        : `Bearer ${effectiveToken}`
    : authKind === "frappe"
      ? "token <API_KEY>:<API_SECRET>"
      : "Bearer <YOUR_ORBITNEXT_MCP_TOKEN>";

  const configSnippet = guide.buildConfig(endpoint, authHeader);

  function downloadConfig() {
    const blob = new Blob([configSnippet], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = guide.downloadFilename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="max-w-5xl space-y-6">
      {/* Live Endpoint + Token Auto-Fill Card */}
      <section className="rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-orbit-primary dark:text-orbit-cyan">
              Step 1 · Your OrbitNext MCP Endpoint & Credentials
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              Connect any MCP-compatible AI agent in under 2 minutes
            </h2>
          </div>

          {/* OS Toggle */}
          <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10 self-start">
            {(
              [
                { id: "macos", label: "macOS" },
                { id: "windows", label: "Windows" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setOs(item.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition ${
                  os === item.id
                    ? "bg-white dark:bg-orbit-elevated text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                }`}
              >
                <Monitor className="w-3.5 h-3.5" />
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Endpoint copy bar */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 shrink-0">
            MCP URL
          </span>
          <code className="flex-1 text-xs font-mono text-orbit-primary dark:text-orbit-cyan break-all">
            {endpoint}
          </code>
          <button
            type="button"
            onClick={() => onCopy("endpoint-url", endpoint)}
            className="px-3 py-1.5 rounded-lg bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300/80 dark:hover:bg-white/15 text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto transition"
          >
            {copiedId === "endpoint-url" ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedId === "endpoint-url" ? "Copied" : "Copy URL"}</span>
          </button>
        </div>

        {/* Optional Auto-Fill Token Input */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
          <div className="md:col-span-4 flex gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={() => setAuthKind("portal")}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition ${
                authKind === "portal"
                  ? "bg-white dark:bg-orbit-elevated text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Portal Token (orb_*)
            </button>
            <button
              type="button"
              onClick={() => setAuthKind("frappe")}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition ${
                authKind === "frappe"
                  ? "bg-white dark:bg-orbit-elevated text-slate-900 dark:text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-400"
              }`}
            >
              Frappe API Key
            </button>
          </div>
          <div className="md:col-span-8 relative">
            <KeyRound className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              value={customToken}
              onChange={(e) => setCustomToken(e.target.value)}
              placeholder={
                authKind === "portal"
                  ? "Optional: paste orb_sbx_... here to auto-fill all JSON snippets below"
                  : "Optional: paste API_KEY:API_SECRET here to auto-fill all JSON snippets below"
              }
              className="w-full pl-10 pr-9 py-2 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
            />
            {customToken && (
              <button
                type="button"
                onClick={() => setCustomToken("")}
                title="Clear token / API key"
                aria-label="Clear token / API key"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-500 hover:text-rose-500 transition"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Platform Selector Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {PLATFORM_GUIDES.map((p) => {
          const active = p.id === platformId;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => setPlatformId(p.id)}
              className={`px-4 py-2.5 rounded-xl border text-left transition whitespace-nowrap shrink-0 ${
                active
                  ? "bg-orbit-primary text-white border-orbit-primary shadow-sm"
                  : "bg-white dark:bg-orbit-surface border-slate-200 dark:border-white/10 text-slate-800 dark:text-slate-200 hover:border-orbit-primary/50"
              }`}
            >
              <div className="text-xs font-bold">{p.name}</div>
              <div
                className={`text-[10px] mt-0.5 ${
                  active ? "text-blue-100" : "text-slate-500 dark:text-slate-400"
                }`}
              >
                {p.badge}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Platform Step-by-Step Guide */}
      <section className="rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{guide.name}</h3>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-100 dark:bg-orbit-primary/20 text-blue-800 dark:text-orbit-glow">
                {guide.transport}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              {guide.tagline}
            </p>
          </div>
        </div>

        {/* Exact Config File Location */}
        <div className="rounded-xl bg-blue-50/80 dark:bg-orbit-primary/10 border border-blue-200 dark:border-orbit-primary/30 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <FolderOpen className="w-4 h-4 text-orbit-primary dark:text-orbit-cyan shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-900 dark:text-orbit-glow">
                Where to paste this config ({os === "macos" ? "macOS" : "Windows"})
              </div>
              <code className="text-xs font-mono text-slate-900 dark:text-white break-all">
                {guide.configPath[os]}
              </code>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onCopy("cfg-path", guide.configPath[os])}
            className="px-2.5 py-1 rounded-lg bg-white dark:bg-orbit-elevated border border-blue-200 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-white self-start sm:self-auto shrink-0"
          >
            {copiedId === "cfg-path" ? "Copied Path" : "Copy Path"}
          </button>
        </div>

        {/* Numbered Setup Steps */}
        <div className="space-y-2.5">
          <div className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
            Step-by-Step Setup
          </div>
          <ol className="space-y-2">
            {guide.steps[os].map((step, idx) => (
              <li key={step} className="flex items-start gap-3 text-xs sm:text-sm text-slate-800 dark:text-slate-200">
                <span className="w-5 h-5 rounded-full bg-orbit-primary/15 dark:bg-orbit-primary/30 text-orbit-primary dark:text-orbit-glow font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                  {idx + 1}
                </span>
                <span className="leading-relaxed">{step}</span>
              </li>
            ))}
          </ol>
        </div>

        {/* JSON Snippet with Copy + Download */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
              Configuration JSON ({guide.downloadFilename})
            </span>
            <div className="flex items-center gap-2">
              {guide.id !== "inspector" && (
                <button
                  type="button"
                  onClick={downloadConfig}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download
                </button>
              )}
              <button
                type="button"
                onClick={() => onCopy(`cfg-${guide.id}`, configSnippet)}
                className="px-3.5 py-1.5 rounded-lg bg-orbit-primary hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm transition"
              >
                {copiedId === `cfg-${guide.id}` ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === `cfg-${guide.id}` ? "Copied Config!" : "Copy JSON"}</span>
              </button>
            </div>
          </div>
          <pre className="p-4 rounded-xl bg-slate-900 dark:bg-orbit-canvas border border-slate-800 dark:border-white/10 text-slate-100 text-xs overflow-x-auto leading-relaxed">
            {configSnippet}
          </pre>
        </div>

        {/* Verification Checklist + Starter Prompt */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10 p-4 space-y-2">
            <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              How to Verify It Works
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
              {guide.verifySteps.map((vs) => (
                <li key={vs} className="leading-relaxed">
                  • {vs}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-500/30 p-4 flex flex-col justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-emerald-900 dark:text-emerald-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                First Prompt to Paste in {guide.name}
              </div>
              <p className="text-xs text-slate-800 dark:text-slate-200 mt-1.5 italic leading-relaxed">
                &ldquo;{guide.starterPrompt}&rdquo;
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onCopy(`starter-${guide.id}`, guide.starterPrompt)}
                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition"
              >
                {copiedId === `starter-${guide.id}` ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedId === `starter-${guide.id}` ? "Copied!" : "Copy Test Prompt"}</span>
              </button>
              <button
                type="button"
                onClick={onOpenPrompts}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-white/10 border border-emerald-300 dark:border-white/15 text-emerald-900 dark:text-white text-xs font-semibold hover:bg-emerald-100/60 dark:hover:bg-white/15 transition"
              >
                Explore All 16+ Prompts →
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
