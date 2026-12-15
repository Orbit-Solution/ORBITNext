/* ============================================================================
 * Copyright (c) 2026 OrbitNext (Pvt) Ltd. All rights reserved.
 * Proprietary and confidential. Unauthorized copying or distribution is prohibited.
 * ============================================================================ */

import { ArrowRight, CheckCircle2, Circle, Sparkles } from "lucide-react";

interface OnboardingChecklistProps {
  hasWorkspace: boolean;
  enabledModulesCount: number;
  activeTokensCount: number;
  totalCallsCount: number;
  onNavigate: (
    tab: "dashboard" | "modules" | "tokens" | "connections" | "prompts" | "playground",
  ) => void;
}

export function OnboardingChecklist({
  hasWorkspace,
  enabledModulesCount,
  activeTokensCount,
  totalCallsCount,
  onNavigate,
}: OnboardingChecklistProps) {
  const steps = [
    {
      num: 1,
      title: "Create your sandbox workspace",
      desc: "Pick your industry to auto-enable recommended ERP modules.",
      done: hasWorkspace,
      actionLabel: "Create below",
      target: "dashboard" as const,
    },
    {
      num: 2,
      title: "Choose your ERP modules",
      desc: "AI agents only see tools for modules you enable.",
      done: enabledModulesCount > 0,
      actionLabel: "Configure modules",
      target: "modules" as const,
    },
    {
      num: 3,
      title: "Generate a scoped MCP token",
      desc: "Mint a SHA-256 hashed orb_sbx_ credential for your AI client.",
      done: activeTokensCount > 0,
      actionLabel: "Generate token",
      target: "tokens" as const,
    },
    {
      num: 4,
      title: "Connect Claude, Cursor, VS Code or Antigravity",
      desc: "Follow the copy-paste setup guide for macOS or Windows.",
      done: activeTokensCount > 0 && totalCallsCount > 0,
      actionLabel: "Setup guide",
      target: "connections" as const,
    },
    {
      num: 5,
      title: "Run your first business prompt",
      desc: "Copy a ready-made prompt or run it live in MCP Playground.",
      done: totalCallsCount > 0,
      actionLabel: "Browse prompts",
      target: "prompts" as const,
    },
  ];

  const completed = steps.filter((s) => s.done).length;
  const pct = Math.round((completed / steps.length) * 100);

  return (
    <section className="rounded-2xl bg-white dark:bg-orbit-surface border border-slate-200 dark:border-white/10 p-5 sm:p-6 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-orbit-primary dark:text-orbit-cyan mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Guided Quick-Start</span>
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
            Go from sign-in to live AI ERP in 5 steps
          </h3>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {completed} / {steps.length} complete
          </div>
          <div className="w-28 h-2 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-orbit-primary to-orbit-cyan transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        {steps.map((s) => (
          <div
            key={s.num}
            className={`rounded-xl p-3.5 border flex flex-col justify-between gap-3 transition-all ${
              s.done
                ? "bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-500/30"
                : "bg-slate-50 dark:bg-orbit-canvas/80 border-slate-200 dark:border-white/10 hover:border-orbit-primary/50"
            }`}
          >
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                  Step {s.num}
                </span>
                {s.done ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                )}
              </div>
              <div className="text-xs font-bold text-slate-900 dark:text-white leading-snug">
                {s.title}
              </div>
              <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
                {s.desc}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(s.target)}
              className={`inline-flex items-center gap-1 text-[11px] font-semibold transition ${
                s.done
                  ? "text-emerald-700 dark:text-emerald-300 hover:underline"
                  : "text-orbit-primary dark:text-orbit-glow hover:underline"
              }`}
            >
              <span>{s.done ? "View" : s.actionLabel}</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}
