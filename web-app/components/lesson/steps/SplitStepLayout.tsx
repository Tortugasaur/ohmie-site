"use client";

import type { ReactNode } from "react";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";

export interface SplitStepLayoutProps {
  stage: ReactNode;
  stageLabel?: string;
  ohmieMood?: "idle" | "celebrate" | "sad" | "thumbsup";
  title?: string;
  prompt: string;
  controls?: ReactNode;
  feedback?: { kind: "correct" | "wrong"; title: string; body?: string } | null;
  primaryAction: {
    label: string;
    onClick: () => void;
    disabled?: boolean;
    variant?: "primary" | "leaf";
    shortcut?: string;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
  };
}

export function SplitStepLayout({
  stage,
  stageLabel,
  ohmieMood = "idle",
  title,
  prompt,
  controls,
  feedback,
  primaryAction,
  secondaryAction,
}: SplitStepLayoutProps) {
  const primaryBtnClass =
    primaryAction.variant === "leaf" ? "ohmie-btn-leaf" : "ohmie-btn-primary";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch w-full">
      {/* Left 60% Stage Panel */}
      <section
        aria-label={stageLabel ?? "Interactive stage"}
        className="lg:col-span-7 ohmie-card min-h-[420px] lg:min-h-[540px] flex flex-col items-center justify-center p-6 bg-[var(--card)] relative overflow-hidden"
      >
        {stageLabel && (
          <div className="absolute top-3.5 left-4 z-10 pointer-events-none">
            <span className="inline-flex items-center rounded-full border border-[var(--stroke)] bg-[var(--cream)] px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-[var(--ink-mid)]">
              {stageLabel}
            </span>
          </div>
        )}
        <div className="w-full h-full flex flex-col items-center justify-center">
          {stage}
        </div>
      </section>

      {/* Right 40% Prompt, Controls & Action Panel */}
      <section className="lg:col-span-5 min-h-[420px] lg:min-h-[540px] flex flex-col justify-between gap-4">
        {/* Top: Ohmie + Speech Bubble */}
        <div className="flex flex-col gap-4 flex-1 min-h-0">
          <div className="flex items-start gap-3">
            <div className="pt-0.5 shrink-0">
              <OhmieAvatar mood={ohmieMood} size={56} />
            </div>
            <div className="relative flex-1 rounded-2xl border-2 border-[var(--stroke)] bg-[var(--card)] px-4 py-3.5 shadow-[0_2px_0_var(--stroke)]">
              {title && (
                <div className="mb-1 text-xs font-extrabold uppercase tracking-wider text-[var(--electric-dk)]">
                  {title}
                </div>
              )}
              <p className="text-[17px] leading-relaxed font-bold text-[var(--navy)] whitespace-pre-line">
                {prompt}
              </p>
            </div>
          </div>

          {/* Middle: Scrollable Interactive Controls */}
          {controls && (
            <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-3">
              {controls}
            </div>
          )}
        </div>

        {/* Bottom: Feedback Banner + Sticky Action Bar */}
        <div className="space-y-3 pt-2 border-t border-[var(--hair)]">
          {feedback && (
            <div
              role="status"
              aria-live="polite"
              className={
                feedback.kind === "correct"
                  ? "rounded-2xl border-2 border-[var(--leaf)] bg-[var(--leaf-tint)] px-4 py-3 text-[var(--navy)]"
                  : "rounded-2xl border-2 border-[var(--heart)] bg-[var(--heart-tint)] px-4 py-3 text-[var(--navy)]"
              }
            >
              <div className="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={
                    feedback.kind === "correct"
                      ? "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--leaf)] text-white text-xs font-black"
                      : "inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--heart)] text-white text-xs font-black"
                  }
                >
                  {feedback.kind === "correct" ? "✓" : "!"}
                </span>
                <span
                  className={
                    feedback.kind === "correct"
                      ? "text-sm font-black text-[var(--leaf-text)]"
                      : "text-sm font-black text-[var(--heart-dk)]"
                  }
                >
                  {feedback.title}
                </span>
              </div>
              {feedback.body && (
                <p className="mt-1.5 text-[14.5px] leading-relaxed font-semibold text-[var(--ink)]">
                  {feedback.body}
                </p>
              )}
            </div>
          )}

          <div className="flex items-center gap-3">
            {secondaryAction && (
              <button
                type="button"
                onClick={secondaryAction.onClick}
                className="ohmie-btn-outline px-4 py-3 text-sm shrink-0"
              >
                {secondaryAction.label}
              </button>
            )}
            <button
              type="button"
              onClick={primaryAction.onClick}
              disabled={primaryAction.disabled}
              className={`${primaryBtnClass} flex-1 px-5 py-3 text-[15px] tracking-wide`}
            >
              <span>{primaryAction.label}</span>
              {primaryAction.shortcut && !primaryAction.disabled && (
                <kbd className="ohmie-kbd ml-1 border-white/30 bg-black/15 text-white shadow-none">
                  {primaryAction.shortcut}
                </kbd>
              )}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

export default SplitStepLayout;
