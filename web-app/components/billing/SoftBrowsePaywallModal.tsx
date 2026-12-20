"use client";

import { useEffect, useId, useRef } from "react";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import type { OpenPaywallOptions } from "./PaywallModalContext";
import { PaywallOfferCard } from "./PaywallOfferCard";

interface SoftBrowsePaywallModalProps {
  options: OpenPaywallOptions;
  onClose: () => void;
}

export function SoftBrowsePaywallModal({ options, onClose }: SoftBrowsePaywallModalProps) {
  const { isPro } = useAuth();
  const titleId = useId();
  const unlockedHandledRef = useRef(false);

  // If Pro activates while modal is open (e.g. purchase completed), notify caller and close.
  useEffect(() => {
    if (isPro && !unlockedHandledRef.current) {
      unlockedHandledRef.current = true;
      options.onUnlocked?.();
      onClose();
    }
  }, [isPro, onClose, options]);

  // Escape to close & body scroll lock.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        trackInteraction("paywall", "dismiss_escape", {
          source: options.source,
          ...(options.lessonId !== undefined ? { lessonId: options.lessonId } : {}),
        });
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, options.lessonId, options.source]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14213D]/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          trackInteraction("paywall", "dismiss_backdrop", {
            source: options.source,
            ...(options.lessonId !== undefined ? { lessonId: options.lessonId } : {}),
          });
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="ohmie-card relative w-full max-w-[600px] max-h-[92vh] overflow-y-auto p-6 sm:p-7"
      >
        <button
          type="button"
          onClick={() => {
            trackInteraction("paywall", "dismiss_close", {
              source: options.source,
              ...(options.lessonId !== undefined ? { lessonId: options.lessonId } : {}),
            });
            onClose();
          }}
          aria-label="Close Ohmie Pro dialog"
          className="absolute right-4 top-4 inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[var(--stroke)] bg-[var(--cream)] text-[var(--ink-mid)] hover:bg-[var(--cream-deep)] hover:text-[var(--navy)] cursor-pointer transition-colors"
        >
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
            <path
              d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {/* Header */}
        <div className="flex items-center gap-4 pr-10">
          <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--amber-tint)]">
            <OhmieAvatar mood="celebrate" size={56} alt="Ohmie mascot" />
          </div>
          <div>
            <span className="inline-flex items-center rounded-full bg-[var(--amber-tint)] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[var(--amber-text)]">
              Ohmie Pro
            </span>
            <h2
              id={titleId}
              className="mt-1 text-xl sm:text-2xl font-black tracking-tight text-[var(--navy)] leading-tight"
            >
              Unlock every interactive lesson &amp; lab
            </h2>
          </div>
        </div>

        <div className="mt-5">
          <PaywallOfferCard
            variant="modal"
            source={options.source}
            courseName={options.courseName}
            lessonId={options.lessonId}
            onUnlocked={() => {
              if (!unlockedHandledRef.current) {
                unlockedHandledRef.current = true;
                options.onUnlocked?.();
                onClose();
              }
            }}
            onDismiss={onClose}
          />
        </div>
      </div>
    </div>
  );
}
