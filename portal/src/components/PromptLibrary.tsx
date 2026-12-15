/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

import { useState } from "react";
import { Check, Copy, Play, Search, Sparkles } from "lucide-react";

import { INDUSTRY_PRESETS } from "../lib/presets";
import {
  PROMPT_CATEGORIES,
  PROMPT_TEMPLATES,
  type PromptCategory,
  type PromptTemplate,
} from "../lib/prompts";

interface PromptLibraryProps {
  defaultIndustry?: string;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onTryInPlayground: (tpl: PromptTemplate) => void;
}

export function PromptLibrary({
  defaultIndustry,
  copiedId,
  onCopy,
  onTryInPlayground,
}: PromptLibraryProps) {
  const [industry, setIndustry] = useState<string>(defaultIndustry || "All");
  const [category, setCategory] = useState<PromptCategory | "All">("All");
  const [query, setQuery] = useState("");

  const industries = ["All", ...Object.keys(INDUSTRY_PRESETS).filter((x) => x !== "Other")];

  const filtered = PROMPT_TEMPLATES.filter((t) => {
    const matchInd = industry === "All" || t.industry === "All" || t.industry === industry;
    const matchCat = category === "All" || t.category === category;
    const q = query.trim().toLowerCase();
    const matchQ =
      !q ||
      t.title.toLowerCase().includes(q) ||
      t.summary.toLowerCase().includes(q) ||
      t.prompt.toLowerCase().includes(q) ||
      t.toolsUsed.some((tool) => tool.toLowerCase().includes(q));
    return matchInd && matchCat && matchQ;
  });

  function badgeClass(safety: PromptTemplate["safety"]) {
    if (safety === "Read Only") {
      return "bg-emerald-100 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30";
    }
    if (safety === "Safe Dry-Run") {
      return "bg-blue-100 dark:bg-orbit-primary/20 text-blue-800 dark:text-orbit-glow border-blue-200 dark:border-orbit-primary/40";
    }
    return "bg-amber-100 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30";
  }

  return (
    <div className="max-w-6xl space-y-6">
      <div className="rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-orbit-primary dark:text-orbit-cyan mb-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Copy-Ready AI Prompts</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
              What to ask Claude, Cursor, VS Code, ChatGPT or Antigravity
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              Just copy any plain-English prompt into your AI assistant — it automatically picks
              the right OrbitNext actions for you. Or click{" "}
              <strong className="text-slate-900 dark:text-white">Try Live in Playground</strong> to
              test it right here.
            </p>
          </div>
          <div className="relative w-full sm:w-64 shrink-0">
            <Search className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search prompts or tools..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-300 dark:border-white/15 text-sm text-slate-900 dark:text-white placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orbit-primary/40"
            />
          </div>
        </div>

        {/* Industry Filter Pills */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Filter by Industry
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {industries.map((ind) => {
              const active = industry === ind;
              return (
                <button
                  key={ind}
                  type="button"
                  onClick={() => setIndustry(ind)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    active
                      ? "bg-orbit-primary text-white shadow-sm"
                      : "bg-slate-100 dark:bg-white/5 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10"
                  }`}
                >
                  {ind}
                </button>
              );
            })}
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-400">
            Filter by Goal
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {(["All", ...PROMPT_CATEGORIES] as const).map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap border transition ${
                    active
                      ? "bg-blue-50 dark:bg-orbit-primary/20 border-orbit-primary text-orbit-primary dark:text-orbit-glow"
                      : "bg-white dark:bg-orbit-canvas border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-orbit-primary/40"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Prompt Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((tpl) => {
          const isCopied = copiedId === `prompt-${tpl.id}`;
          return (
            <article
              key={tpl.id}
              className="rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-5 shadow-sm hover:border-orbit-primary/50 transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-slate-200">
                      {tpl.category}
                    </span>
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      {tpl.industry}
                    </span>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${badgeClass(tpl.safety)}`}
                  >
                    {tpl.safety}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">{tpl.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">{tpl.summary}</p>
                </div>

                <div className="rounded-xl bg-slate-50 dark:bg-orbit-canvas border border-slate-200 dark:border-white/10 p-3.5 text-xs text-slate-800 dark:text-slate-200 leading-relaxed font-medium">
                  &ldquo;{tpl.prompt}&rdquo;
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => onCopy(`prompt-${tpl.id}`, tpl.prompt)}
                  className="flex-1 py-2 px-3 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-900 dark:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                >
                  {isCopied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{isCopied ? "Prompt Copied!" : "Copy Prompt"}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTryInPlayground(tpl)}
                  className="flex-1 py-2 px-3 rounded-xl bg-orbit-primary hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm transition active:scale-[0.99]"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>Try Live in Playground</span>
                </button>
              </div>
            </article>
          );
        })}

        {filtered.length === 0 && (
          <div className="md:col-span-2 rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-10 text-center text-sm text-slate-600 dark:text-slate-400">
            No prompt templates match your filter. Try clearing the search or choosing{" "}
            <strong className="text-slate-900 dark:text-white">All</strong>.
          </div>
        )}
      </div>
    </div>
  );
}
