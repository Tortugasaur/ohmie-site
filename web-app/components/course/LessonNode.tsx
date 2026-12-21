"use client";

import type { LessonNodeState } from "@/components/home/catalogHelpers";
import { IOS_ONLY_BADGE_LABEL } from "@/lib/curriculum/types";

export interface LessonNodeProps {
  state: LessonNodeState;
  /** Shown in the badge and the "Lesson n" line. */
  position: number;
  title: string;
  /** Label on the Up Next pill ("Free Preview" or "Start"). */
  startLabel: string;
  onOpen: () => void;
}

const CHECK = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 6L9 17l-5-5" />
  </svg>
);

const CHEVRON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 6l6 6-6 6" />
  </svg>
);

/** One lesson on a course roadmap: completed, up next, playable, or a disabled Coming soon step. */
export function LessonNode({ state, position, title, startLabel, onOpen }: LessonNodeProps) {
  if (state === "completed") {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="group w-full text-left rounded-2xl border-2 border-[var(--leaf)] bg-[var(--leaf-tint)]/45 hover:bg-[var(--leaf-tint)] px-4 py-3.5 flex items-center gap-3.5 transition-all cursor-pointer"
      >
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--leaf)] text-white ring-4 ring-[var(--leaf-tint)]">
          {CHECK}
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-extrabold text-[var(--leaf-text)]">Lesson {position} · Completed</div>
          <div className="text-sm sm:text-base font-extrabold text-[var(--navy)] leading-snug">{title}</div>
        </div>
        <span className="shrink-0 rounded-full bg-[var(--card)] border border-[var(--leaf)]/40 px-2.5 py-1 text-xs font-extrabold text-[var(--leaf-text)]">
          Review
        </span>
      </button>
    );
  }

  if (state === "next_up") {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="group w-full text-left rounded-2xl border-2 border-[var(--cta)] bg-[var(--electric-tint)]/75 hover:bg-[var(--electric-tint)] px-4 py-3.5 flex items-center gap-3.5 shadow-[0_3px_0_var(--cta)] active:translate-y-0.5 transition-all cursor-pointer"
      >
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--cta)] text-white font-black text-sm ring-4 ring-[var(--electric-tint)]">
          {position}
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-extrabold text-[var(--cta-dk)]">Lesson {position} · Up Next</div>
          <div className="text-sm sm:text-base font-black text-[var(--navy)] leading-snug">{title}</div>
        </div>
        <span className="shrink-0 rounded-xl bg-[var(--cta)] px-3 py-1.5 text-xs font-extrabold text-white shadow-[0_2px_0_var(--cta-dk)]">
          {startLabel}
        </span>
      </button>
    );
  }

  if (state === "playable") {
    return (
      <button
        type="button"
        onClick={onOpen}
        className="group w-full text-left rounded-2xl border-2 border-[var(--stroke)] bg-[var(--card)] hover:border-[var(--electric)] hover:-translate-y-0.5 px-4 py-3.5 flex items-center gap-3.5 shadow-[0_2px_0_var(--stroke)] transition-all cursor-pointer"
      >
        <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--cream)] border-2 border-[var(--stroke)] text-sm font-black text-[var(--navy)] group-hover:border-[var(--electric)] group-hover:text-[var(--electric-dk)] transition-colors">
          {position}
        </span>
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold text-[var(--ink-soft)]">Lesson {position}</div>
          <div className="text-sm sm:text-base font-extrabold text-[var(--navy)] group-hover:text-[var(--electric-dk)] transition-colors leading-snug">
            {title}
          </div>
        </div>
        <span className="text-[var(--ink-soft)] group-hover:text-[var(--electric-dk)] transition-colors">{CHEVRON}</span>
      </button>
    );
  }

  // Coming soon: focusable and announced, but disabled. No click, key, resume or handoff opens it
  // (lib/readiness/webReadiness.ts). A neutral step number, not a phone: it is an upcoming desktop lesson.
  return (
    <button
      type="button"
      aria-disabled="true"
      aria-label={`Lesson ${position}. ${title}. ${IOS_ONLY_BADGE_LABEL}`}
      data-readiness="coming-soon"
      onClick={(event) => event.preventDefault()}
      className="group w-full text-left rounded-2xl border-2 border-dashed border-[var(--stroke)] bg-[var(--cream)] px-4 py-3.5 flex items-center gap-3.5 cursor-not-allowed"
    >
      <span
        className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-dashed border-[var(--stroke)] bg-[var(--card)] text-sm font-black text-[var(--ink-soft)]"
        aria-hidden="true"
      >
        {position}
      </span>
      <div className="flex-1 min-w-0 space-y-1">
        <div className="text-sm font-extrabold text-[var(--ink-mid)] leading-snug">{title}</div>
        <span className="inline-flex items-center rounded-full bg-[var(--card)] border border-[var(--stroke)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--ink-mid)]">
          {IOS_ONLY_BADGE_LABEL}
        </span>
      </div>
    </button>
  );
}
