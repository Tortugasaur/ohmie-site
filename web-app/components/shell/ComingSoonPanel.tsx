"use client";

import Link from "next/link";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { COMING_SOON_LABEL } from "@/lib/readiness/webReadiness";

export interface ComingSoonPanelProps {
  title: string;
  body?: string;
  backHref?: string;
  backLabel?: string;
}

/** What a direct URL to anything the readiness source keeps closed shows instead of the old runner or lab. */
export function ComingSoonPanel({
  title,
  body = "This part of Ohmie Desktop is still being built. It opens here when it is ready.",
  backHref = "/courses",
  backLabel = "Browse courses",
}: ComingSoonPanelProps) {
  return (
    <div className="mx-auto max-w-xl py-8 sm:py-12" data-readiness="coming-soon">
      <section aria-labelledby="coming-soon-title" className="ohmie-card p-7 sm:p-9 text-center space-y-5">
        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
          <OhmieAvatar mood="idle" size={84} alt="" />
        </div>
        <div className="space-y-2">
          <span className="inline-flex items-center rounded-full border border-[var(--stroke)] bg-[var(--cream)] px-3 py-1 text-xs font-black tracking-wide text-[var(--ink-mid)]">
            {COMING_SOON_LABEL}
          </span>
          <h1 id="coming-soon-title" className="text-2xl sm:text-3xl font-black text-[var(--navy)]">
            {title}
          </h1>
          <p className="text-sm sm:text-base font-semibold text-[var(--ink-mid)] leading-relaxed">{body}</p>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
          <Link href={backHref} className="ohmie-btn-primary px-6 py-3 text-sm no-underline">
            {backLabel}
          </Link>
          <Link href="/" className="ohmie-btn-outline px-6 py-3 text-sm no-underline">
            Home
          </Link>
        </div>
      </section>
    </div>
  );
}

export default ComingSoonPanel;
