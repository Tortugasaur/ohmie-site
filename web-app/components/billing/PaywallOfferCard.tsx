"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import type { Offering, Package } from "@revenuecat/purchases-js";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { configureWebBilling } from "@/lib/billing/revenuecat";

export interface PaywallOfferCardProps {
  variant: "modal" | "page";
  source?: string;
  courseName?: string;
  lessonId?: number;
  onUnlocked?: () => void;
  onDismiss?: () => void;
}

interface PreviewPlan {
  id: "annual" | "monthly";
  title: string;
  badge?: string;
  priceLabel: string;
  cadenceLabel: string;
  sublabel: string;
}

const PREVIEW_PLANS: PreviewPlan[] = [
  {
    id: "annual",
    title: "Annual Pro",
    badge: "Best Value",
    priceLabel: "Pricing pending",
    cadenceLabel: "billed yearly (D-1834)",
    sublabel: "Full desktop + iOS access all year with synced progress",
  },
  {
    id: "monthly",
    title: "Monthly Pro",
    priceLabel: "Pricing pending",
    cadenceLabel: "billed monthly (D-1834)",
    sublabel: "Flexible month-to-month access, cancel anytime",
  },
];

const VALUE_PROPS = [
  {
    title: "Full Web + iOS curriculum sync",
    detail: "Start a lesson on desktop and continue seamlessly on your iPhone or iPad.",
    accent: "var(--electric-tint)",
    iconColor: "var(--electric-dk)",
    icon: "sync",
  },
  {
    title: "Interactive 3D & Code benches",
    detail: "Explore 3D PCBs, robot arms, circuit benches, and hands-on coding exercises.",
    accent: "var(--leaf-tint)",
    iconColor: "var(--leaf-text)",
    icon: "cube",
  },
  {
    title: "Ask Ohmie AI tutor (13+)",
    detail: "Get step-by-step explanations whenever a circuit or formula needs clarity.",
    accent: "var(--amber-tint)",
    iconColor: "var(--amber-text)",
    icon: "spark",
  },
  {
    title: "Unlimited daily practice",
    detail: "Master electronics, embedded systems, and robotics at your own pace.",
    accent: "var(--cream)",
    iconColor: "var(--navy)",
    icon: "bolt",
  },
] as const;

const HAS_RC_WEB_KEY = Boolean(process.env.NEXT_PUBLIC_REVENUECAT_WEB_API_KEY);

function sortLivePackages(offering: Offering): Package[] {
  const packages = offering.availablePackages ?? [];
  return [...packages].sort((a, b) => {
    const score = (pkg: Package) => {
      if (pkg.packageType === "$rc_annual") return 0;
      if (pkg.packageType === "$rc_monthly") return 1;
      if (pkg.packageType === "$rc_lifetime") return 2;
      return 3;
    };
    return score(a) - score(b);
  });
}

function getLivePackageLabel(pkg: Package): {
  title: string;
  badge?: string;
  cadence: string;
} {
  if (pkg.packageType === "$rc_annual") {
    return { title: pkg.product.title || "Annual Pro", badge: "Best Value", cadence: "per year" };
  }
  if (pkg.packageType === "$rc_monthly") {
    return { title: pkg.product.title || "Monthly Pro", cadence: "per month" };
  }
  if (pkg.packageType === "$rc_lifetime") {
    return { title: pkg.product.title || "Lifetime Pro", badge: "One-Time", cadence: "lifetime" };
  }
  return {
    title: pkg.product.title || pkg.identifier,
    cadence: pkg.product.normalPeriodDuration ?? "subscription",
  };
}

function ValuePropIcon({ kind, color }: { kind: (typeof VALUE_PROPS)[number]["icon"]; color: string }) {
  if (kind === "sync") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
        <path d="M3 3v5h5" />
        <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
        <path d="M16 16h5v5" />
      </svg>
    );
  }
  if (kind === "cube") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
        <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
        <line x1="12" y1="22.08" x2="12" y2="12" />
      </svg>
    );
  }
  if (kind === "spark") {
    return (
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3z" />
      </svg>
    );
  }
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
    </svg>
  );
}

export function PaywallOfferCard({
  variant,
  source = "paywall",
  courseName,
  lessonId,
  onUnlocked,
  onDismiss,
}: PaywallOfferCardProps) {
  const { user, isSignedIn, refreshProEntitlement } = useAuth();
  const { openAuthModal } = useAuthModal();

  const [offering, setOffering] = useState<Offering | null>(null);
  const [loadingOffering, setLoadingOffering] = useState<boolean>(false);
  const [offeringUnavailable, setOfferingUnavailable] = useState<boolean>(false);
  const [selectedLiveId, setSelectedLiveId] = useState<string | null>(null);
  const [selectedPreviewId, setSelectedPreviewId] = useState<"annual" | "monthly">("annual");
  const [purchasing, setPurchasing] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ kind: "info" | "error" | "success"; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;

    if (!HAS_RC_WEB_KEY || !isSignedIn || !user?.id) {
      setOffering(null);
      setLoadingOffering(false);
      setOfferingUnavailable(false);
      return;
    }

    setLoadingOffering(true);
    setOfferingUnavailable(false);

    void (async () => {
      try {
        const session = configureWebBilling(user.id);
        const currentOffering = await session.getDefaultOffering();
        if (cancelled) return;
        if (currentOffering && currentOffering.availablePackages.length > 0) {
          const sorted = sortLivePackages(currentOffering);
          setOffering(currentOffering);
          setSelectedLiveId((prev) =>
            prev && sorted.some((pkg) => pkg.identifier === prev) ? prev : sorted[0].identifier,
          );
        } else {
          setOffering(null);
          setOfferingUnavailable(true);
        }
      } catch {
        if (!cancelled) {
          setOffering(null);
          setOfferingUnavailable(true);
        }
      } finally {
        if (!cancelled) {
          setLoadingOffering(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isSignedIn, user?.id]);

  const livePackages = useMemo(() => (offering ? sortLivePackages(offering) : []), [offering]);
  const isLiveMode = HAS_RC_WEB_KEY && livePackages.length > 0;
  const showPreviewBanner = !HAS_RC_WEB_KEY || offeringUnavailable || (!isSignedIn && !isLiveMode);

  const selectedLivePackage = useMemo(
    () => livePackages.find((pkg) => pkg.identifier === selectedLiveId) ?? livePackages[0] ?? null,
    [livePackages, selectedLiveId],
  );

  const handleSelectPlan = (planId: string) => {
    setFeedback(null);
    if (isLiveMode) {
      setSelectedLiveId(planId);
    } else if (planId === "annual" || planId === "monthly") {
      setSelectedPreviewId(planId);
    }
    trackInteraction("paywall", "select_plan", {
      variant,
      source,
      planId,
      mode: isLiveMode ? "live" : "preview",
      ...(lessonId !== undefined ? { lessonId } : {}),
    });
  };

  const handleUpgradeClick = async () => {
    setFeedback(null);

    if (!isSignedIn || !user) {
      trackInteraction("paywall", "upgrade_requires_auth", {
        variant,
        source,
        ...(lessonId !== undefined ? { lessonId } : {}),
      });
      openAuthModal({
        mode: "signup",
        reason: "general",
        nextPath: variant === "page" ? "/paywall" : "/home",
      });
      return;
    }

    if (!isLiveMode || !selectedLivePackage) {
      trackInteraction("paywall", "purchase_attempt_preview", {
        variant,
        source,
        planId: selectedPreviewId,
      });
      setFeedback({
        kind: "info",
        text: !HAS_RC_WEB_KEY
          ? `Local Dev Preview Mode: selected ${selectedPreviewId === "annual" ? "Annual Pro" : "Monthly Pro"}. Set NEXT_PUBLIC_REVENUECAT_WEB_API_KEY in .env.local to launch live Stripe / RevenueCat checkout.`
          : "Live RevenueCat Web Billing offering is not published yet (pending D-1834 pricing). Check back once the default offering is configured.",
      });
      return;
    }

    trackInteraction("paywall", "purchase_attempt", {
      variant,
      source,
      packageId: selectedLivePackage.identifier,
      ...(lessonId !== undefined ? { lessonId } : {}),
    });

    setPurchasing(true);
    try {
      const session = configureWebBilling(user.id);
      await session.purchasePackage(selectedLivePackage, user.email ?? undefined);
      const isNowPro = await refreshProEntitlement();
      if (isNowPro) {
        setFeedback({
          kind: "success",
          text: "Welcome to Ohmie Pro! Your desktop and iOS access is now unlocked.",
        });
        onUnlocked?.();
      } else {
        setFeedback({
          kind: "info",
          text: "Purchase submitted! If your Pro badge has not appeared yet, refresh in a moment.",
        });
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Checkout could not be completed.";
      const isCancelled = /cancel/i.test(message);
      setFeedback({
        kind: isCancelled ? "info" : "error",
        text: isCancelled ? "Checkout cancelled — no charge was made." : message,
      });
    } finally {
      setPurchasing(false);
    }
  };

  return (
    <div className={variant === "page" ? "ohmie-card p-6 sm:p-8" : "space-y-5"}>
      {/* Optional contextual subtitle */}
      {courseName && (
        <div className="inline-flex items-center gap-2 rounded-full border border-[var(--stroke)] bg-[var(--electric-tint)] px-3 py-1 text-xs font-extrabold text-[var(--electric-dk)]">
          <span>Unlock {courseName} &amp; all courses</span>
        </div>
      )}

      {/* Value Props */}
      <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 ${courseName ? "mt-4" : ""}`}>
        {VALUE_PROPS.map((item) => (
          <div
            key={item.title}
            className="flex items-start gap-3 rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-3.5"
          >
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--stroke)]"
              style={{ background: item.accent }}
            >
              <ValuePropIcon kind={item.icon} color={item.iconColor} />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[var(--navy)] leading-snug">
                {item.title}
              </div>
              <p className="mt-0.5 text-xs font-semibold text-[var(--ink-mid)] leading-relaxed">
                {item.detail}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Local Dev Preview Mode banner */}
      {showPreviewBanner && !loadingOffering && (
        <div className="mt-5 rounded-2xl border-2 border-[var(--amber)] bg-[var(--amber-tint)] px-4 py-3 text-xs font-bold text-[var(--amber-text)] leading-relaxed">
          <span className="inline-flex items-center rounded-md bg-[var(--amber)] px-1.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-[#14213D] mr-2">
            Local Dev Preview Mode
          </span>
          {!HAS_RC_WEB_KEY
            ? "RevenueCat Web Billing key is not configured locally. Showing preview plans (pending D-1834 web pricing)."
            : !isSignedIn
              ? "Sign in to load live RevenueCat Web Billing plans, or preview the plan structure below."
              : "No active RevenueCat Web Billing offering was returned. Showing preview plans (pending D-1834 pricing)."}
        </div>
      )}

      {/* Plan Cards */}
      <div className="mt-5">
        {loadingOffering ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="status" aria-label="Loading plans">
            <div className="h-32 rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] motion-safe:animate-pulse" />
            <div className="h-32 rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] motion-safe:animate-pulse" />
          </div>
        ) : isLiveMode ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Choose an Ohmie Pro plan">
            {livePackages.map((pkg) => {
              const meta = getLivePackageLabel(pkg);
              const selected = selectedLivePackage?.identifier === pkg.identifier;
              return (
                <button
                  key={pkg.identifier}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleSelectPlan(pkg.identifier)}
                  className={`relative flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition-all cursor-pointer ${
                    selected
                      ? "border-[var(--electric)] bg-[var(--electric-tint)] shadow-[0_3px_0_var(--electric-dk)]"
                      : "border-[var(--stroke)] bg-[var(--card)] hover:bg-[var(--cream)]"
                  }`}
                >
                  {meta.badge && (
                    <span className="absolute -top-2.5 right-3 rounded-full bg-[var(--amber)] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-[#14213D] shadow-xs">
                      {meta.badge}
                    </span>
                  )}
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-black text-[var(--navy)]">{meta.title}</span>
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                          selected
                            ? "border-[var(--electric)] bg-[var(--electric)] text-white"
                            : "border-[var(--stroke)] bg-[var(--base)]"
                        }`}
                        aria-hidden="true"
                      >
                        {selected && (
                          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                            <path d="M2.5 6.2L5 8.6L9.5 3.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                    </div>
                    <div className="mt-2 flex items-baseline gap-1.5">
                      <span className="text-2xl font-black text-[var(--navy)]">
                        {pkg.product.price.formattedPrice}
                      </span>
                      <span className="text-xs font-bold text-[var(--ink-mid)]">{meta.cadence}</span>
                    </div>
                  </div>
                  {pkg.product.description && (
                    <p className="mt-2 text-xs font-semibold text-[var(--ink-mid)] leading-snug">
                      {pkg.product.description}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Preview Ohmie Pro plans">
            {PREVIEW_PLANS.map((plan) => {
              const selected = selectedPreviewId === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => handleSelectPlan(plan.id)}
                  className={`relative flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition-all cursor-pointer ${
                    selected
                      ? "border-[var(--electric)] bg-[var(--electric-tint)] shadow-[0_3px_0_var(--electric-dk)]"
                      : "border-[var(--stroke)] bg-[var(--card)] hover:bg-[var(--cream)]"
                  }`}
                >
                  {plan.badge && (
                    <span className="absolute -top-2.5 right-3 rounded-full bg-[var(--amber)] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-[#14213D]">
                      {plan.badge}
                    </span>
                  )}
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-base font-black text-[var(--navy)]">{plan.title}</span>
                      <span
                        className={`inline-flex h-5 w-5 items-center justify-center rounded-full border-2 ${
                          selected
                            ? "border-[var(--electric)] bg-[var(--electric)] text-white"
                            : "border-[var(--stroke)] bg-[var(--base)]"
                        }`}
                        aria-hidden="true"
                      >
                        {selected && (
                          <svg width="11" height="11" viewBox="0 0 12 12" fill="none">
                            <path d="M2.5 6.2L5 8.6L9.5 3.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                          </svg>
                        )}
                      </span>
                    </div>
                    <div className="mt-2">
                      <span className="text-lg font-black text-[var(--navy)]">{plan.priceLabel}</span>
                      <div className="text-xs font-bold text-[var(--ink-mid)]">{plan.cadenceLabel}</div>
                    </div>
                  </div>
                  <p className="mt-2 text-xs font-semibold text-[var(--ink-mid)] leading-snug">
                    {plan.sublabel}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          role={feedback.kind === "error" ? "alert" : "status"}
          className={`mt-4 rounded-xl border-2 px-4 py-3 text-xs font-extrabold leading-relaxed ${
            feedback.kind === "error"
              ? "border-[var(--heart)] bg-[var(--heart-tint)] text-[var(--heart-dk)]"
              : feedback.kind === "success"
                ? "border-[var(--leaf)] bg-[var(--leaf-tint)] text-[var(--leaf-text)]"
                : "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--electric-dk)]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Primary Upgrade CTA */}
      <div className="mt-5 flex flex-col gap-3">
        <button
          type="button"
          disabled={purchasing || loadingOffering}
          onClick={() => void handleUpgradeClick()}
          className="ohmie-btn-amber w-full py-3.5 px-5 text-base"
        >
          {purchasing
            ? "Opening secure checkout…"
            : !isSignedIn
              ? "Sign up to unlock Ohmie Pro"
              : isLiveMode && selectedLivePackage
                ? `Upgrade to Ohmie Pro · ${selectedLivePackage.product.price.formattedPrice}`
                : "Upgrade to Ohmie Pro"}
        </button>

        {/* Secondary actions: Redeem link + non-blocking modal dismiss (D-1828) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Link
            href="/redeem"
            onClick={() => {
              trackInteraction("paywall", "redeem_link", { variant, source });
              if (variant === "modal") {
                onDismiss?.();
              }
            }}
            className="text-xs font-extrabold text-[var(--electric-dk)] underline decoration-2 underline-offset-2 hover:text-[var(--electric)]"
          >
            Redeem school or promo code
          </Link>

          {variant === "modal" && onDismiss && (
            <button
              type="button"
              onClick={() => {
                trackInteraction("paywall", "dismiss", {
                  variant,
                  source,
                  ...(lessonId !== undefined ? { lessonId } : {}),
                });
                onDismiss();
              }}
              className="text-xs font-extrabold text-[var(--ink-mid)] hover:text-[var(--navy)] cursor-pointer"
            >
              Keep browsing
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
