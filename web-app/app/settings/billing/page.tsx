"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { configureWebBilling } from "@/lib/billing/revenuecat";

function formatDateLabel(isoString: string | null | undefined): string | null {
  if (!isoString) return null;
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(parsed);
}

function formatStatusLabel(status: string | null | undefined): string {
  if (!status) return "Active";
  const normalized = status.trim().toLowerCase();
  if (normalized === "active") return "Active";
  if (normalized === "trialing") return "Free Trial";
  if (normalized === "cancelled" || normalized === "canceled") return "Cancelled (Active Until Period End)";
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export default function BillingSettingsPage() {
  const {
    user,
    isSignedIn,
    isPro,
    proSource,
    subscriptionStore,
    subscriptionStatus,
    currentPeriodEnd,
    willRenew,
    orgName,
    orgExpiresAt,
    loading,
    refreshProEntitlement,
  } = useAuth();
  const { openAuthModal } = useAuthModal();

  const [portalLoading, setPortalLoading] = useState(false);
  const [portalNotice, setPortalNotice] = useState<{ kind: "info" | "error"; text: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const store = (subscriptionStore ?? "").trim().toUpperCase();
  const isOrgSeat = isPro && proSource === "organization";
  const isAppStoreSub = isPro && !isOrgSeat && store === "APP_STORE";
  const isPlayStoreSub = isPro && !isOrgSeat && store === "PLAY_STORE";
  const isPromotionalSub = isPro && !isOrgSeat && store === "PROMOTIONAL";
  const isWebBillingSub =
    isPro &&
    !isOrgSeat &&
    !isAppStoreSub &&
    !isPlayStoreSub &&
    !isPromotionalSub &&
    (store === "STRIPE" ||
      store === "RC_BILLING" ||
      proSource === "revenuecat" ||
      (proSource === "subscription" && !store));
  const isOtherProSub =
    isPro &&
    !isOrgSeat &&
    !isAppStoreSub &&
    !isPlayStoreSub &&
    !isPromotionalSub &&
    !isWebBillingSub;

  const handleOpenCustomerPortal = async () => {
    if (!user?.id) return;
    setPortalNotice(null);
    trackInteraction("billing_settings", "manage_subscription");

    if (!process.env.NEXT_PUBLIC_REVENUECAT_WEB_API_KEY) {
      setPortalNotice({
        kind: "info",
        text: "Local Dev Preview Mode: NEXT_PUBLIC_REVENUECAT_WEB_API_KEY is not configured locally, so the Stripe / RevenueCat Customer Portal URL cannot be fetched here.",
      });
      return;
    }

    setPortalLoading(true);
    try {
      const session = configureWebBilling(user.id);
      const managementUrl = await session.getManagementURL();
      if (managementUrl) {
        window.open(managementUrl, "_blank", "noopener,noreferrer");
      } else {
        setPortalNotice({
          kind: "info",
          text: "No web billing portal link was returned for this account yet. If you subscribed recently, wait a moment and try again, or contact support@ohmie.io.",
        });
      }
    } catch (err) {
      setPortalNotice({
        kind: "error",
        text:
          err instanceof Error
            ? err.message
            : "Could not open the subscription management portal. Please try again.",
      });
    } finally {
      setPortalLoading(false);
    }
  };

  const handleRefreshStatus = async () => {
    setRefreshing(true);
    setPortalNotice(null);
    trackInteraction("billing_settings", "refresh_entitlement");
    try {
      await refreshProEntitlement();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <DesktopShell maxWidthClass="max-w-3xl">
      <div className="space-y-6">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-[var(--ink-soft)]">
              Account Settings
            </p>
            <h1 className="mt-1 text-3xl font-black tracking-tight text-[var(--navy)]">
              Billing &amp; Plan
            </h1>
          </div>

          {isSignedIn && (
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefreshStatus()}
              className="ohmie-btn-outline px-4 py-2 text-xs"
            >
              {refreshing ? "Refreshing…" : "Refresh Status"}
            </button>
          )}
        </div>

        {/* Loading State */}
        {loading ? (
          <div className="ohmie-card p-7 space-y-4" role="status" aria-label="Loading billing information">
            <div className="h-5 w-40 rounded-md bg-[var(--cream-deep)] motion-safe:animate-pulse" />
            <div className="h-20 w-full rounded-2xl bg-[var(--cream)] motion-safe:animate-pulse" />
          </div>
        ) : !isSignedIn ? (
          /* Signed-out Prompt */
          <section className="ohmie-card p-7 sm:p-8 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
              <OhmieAvatar mood="idle" size={68} alt="Ohmie mascot" />
            </div>
            <h2 className="mt-4 text-2xl font-black text-[var(--navy)]">
              Sign in to manage billing
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
              Sign in with your Ohmie account to view your active plan, school seat, or manage your Ohmie Pro subscription.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  trackInteraction("billing_settings", "sign_in_cta");
                  openAuthModal({
                    mode: "signin",
                    reason: "general",
                    nextPath: "/settings/billing",
                  });
                }}
                className="ohmie-btn-primary px-6 py-3 text-sm"
              >
                Sign in to manage billing
              </button>
              <Link href="/paywall" className="ohmie-btn-outline px-5 py-3 text-sm">
                View Ohmie Pro
              </Link>
            </div>
          </section>
        ) : (
          <>
            {/* Signed-in Account Summary */}
            <section className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                  Ohmie Account
                </div>
                <div className="mt-0.5 text-sm font-black text-[var(--navy)]">
                  {user?.email ?? "Signed-in learner"}
                </div>
              </div>
              <span
                className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide ${
                  isPro
                    ? "bg-[var(--amber-tint)] text-[var(--amber-text)] border border-[var(--amber)]"
                    : "bg-[var(--card)] text-[var(--ink-mid)] border border-[var(--stroke)]"
                }`}
              >
                {isPro ? "★ Ohmie Pro" : "Free Plan"}
              </span>
            </section>

            {/* 1. School / Organization Seat */}
            {isOrgSeat && (
              <section className="ohmie-card p-6 sm:p-7 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <span className="inline-flex items-center rounded-full bg-[var(--leaf-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--leaf-text)] border border-[var(--leaf)]">
                      School / Organization Seat
                    </span>
                    <h2 className="mt-2.5 text-2xl font-black text-[var(--navy)]">
                      {orgName || "Organization Pro Access"}
                    </h2>
                    <p className="mt-1 text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
                      Your Ohmie Pro access is provided by your school or organization — no personal billing is required.
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                  <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                    <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                      Organization
                    </dt>
                    <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                      {orgName || "Active Organization"}
                    </dd>
                  </div>
                  <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                    <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                      Seat Expiration
                    </dt>
                    <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                      {formatDateLabel(orgExpiresAt) ?? "Active (managed by organization)"}
                    </dd>
                  </div>
                </dl>
              </section>
            )}

            {/* 2. Apple App Store Subscription (Read-Only — NEVER show web cancel button) */}
            {isAppStoreSub && (
              <section className="ohmie-card p-6 sm:p-7 space-y-4">
                <span className="inline-flex items-center rounded-full bg-[var(--electric-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--electric-dk)] border border-[var(--electric)]">
                  App Store Subscription (Read-Only)
                </span>

                <h2 className="text-2xl font-black text-[var(--navy)]">
                  Ohmie Pro via Apple App Store
                </h2>

                <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-4 text-sm font-bold text-[var(--ink)] leading-relaxed">
                  Your Ohmie Pro subscription is billed through the Apple App Store. Manage or cancel anytime in{" "}
                  <span className="font-black text-[var(--navy)]">
                    iOS Settings → Apple Account → Subscriptions
                  </span>
                  .
                </div>

                {(subscriptionStatus || currentPeriodEnd) && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                      <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                        Status
                      </dt>
                      <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                        {formatStatusLabel(subscriptionStatus)}
                      </dd>
                    </div>
                    {formatDateLabel(currentPeriodEnd) && (
                      <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                        <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                          {willRenew === false ? "Access Ends" : "Current Period Ends"}
                        </dt>
                        <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                          {formatDateLabel(currentPeriodEnd)}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              </section>
            )}

            {/* 3. Google Play Subscription (Read-Only — NEVER show Stripe portal button) */}
            {isPlayStoreSub && (
              <section className="ohmie-card p-6 sm:p-7 space-y-4">
                <span className="inline-flex items-center rounded-full bg-[var(--electric-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--electric-dk)] border border-[var(--electric)]">
                  Google Play Subscription (Read-Only)
                </span>

                <h2 className="text-2xl font-black text-[var(--navy)]">
                  Ohmie Pro via Google Play
                </h2>

                <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-4 text-sm font-bold text-[var(--ink)] leading-relaxed">
                  Your Ohmie Pro subscription is billed through Google Play. Manage or cancel anytime in{" "}
                  <span className="font-black text-[var(--navy)]">
                    Google Play → Subscriptions
                  </span>
                  .
                </div>

                {(subscriptionStatus || currentPeriodEnd) && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                      <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                        Status
                      </dt>
                      <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                        {formatStatusLabel(subscriptionStatus)}
                      </dd>
                    </div>
                    {formatDateLabel(currentPeriodEnd) && (
                      <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                        <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                          {willRenew === false ? "Access Ends" : "Current Period Ends"}
                        </dt>
                        <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                          {formatDateLabel(currentPeriodEnd)}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              </section>
            )}

            {/* 4. Promotional Ohmie Pro Access (Read-Only — does not auto-renew) */}
            {isPromotionalSub && (
              <section className="ohmie-card p-6 sm:p-7 space-y-4">
                <span className="inline-flex items-center rounded-full bg-[var(--leaf-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--leaf-text)] border border-[var(--leaf)]">
                  Promotional Access
                </span>

                <h2 className="text-2xl font-black text-[var(--navy)]">
                  Promotional Ohmie Pro Access
                </h2>

                <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-4 text-sm font-bold text-[var(--ink)] leading-relaxed">
                  Your account has complimentary promotional Ohmie Pro access across desktop and iOS. Promotional access does not auto-renew and requires no billing management.
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                    <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                      Auto-Renew
                    </dt>
                    <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                      Off (promotional access does not auto-renew)
                    </dd>
                  </div>
                  {formatDateLabel(currentPeriodEnd) && (
                    <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                      <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                        Access Expires
                      </dt>
                      <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                        {formatDateLabel(currentPeriodEnd)}
                      </dd>
                    </div>
                  )}
                </dl>
              </section>
            )}

            {/* 5. Web Billing Subscription (Stripe / RevenueCat Web Billing) */}
            {isWebBillingSub && (
              <section className="ohmie-card p-6 sm:p-7 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <span className="inline-flex items-center rounded-full bg-[var(--amber-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--amber-text)] border border-[var(--amber)]">
                      Web Subscription
                    </span>
                    <h2 className="mt-2.5 text-2xl font-black text-[var(--navy)]">
                      Ohmie Pro
                    </h2>
                    <p className="mt-1 text-sm font-semibold text-[var(--ink-mid)]">
                      Full desktop and iOS access managed through Ohmie Web Billing.
                    </p>
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                    <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                      Plan Status
                    </dt>
                    <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                      {formatStatusLabel(subscriptionStatus)}
                    </dd>
                  </div>

                  <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                    <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                      {willRenew === false ? "Access Until" : "Renewal Date"}
                    </dt>
                    <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                      {formatDateLabel(currentPeriodEnd) ?? "Synced in portal"}
                    </dd>
                  </div>

                  <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                    <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                      Auto-Renew
                    </dt>
                    <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                      {willRenew === true
                        ? "On"
                        : willRenew === false
                          ? "Off (will not renew)"
                          : "Managed in portal"}
                    </dd>
                  </div>
                </dl>

                {portalNotice && (
                  <div
                    role={portalNotice.kind === "error" ? "alert" : "status"}
                    className={`rounded-xl border-2 px-4 py-3 text-xs font-extrabold leading-relaxed ${
                      portalNotice.kind === "error"
                        ? "border-[var(--heart)] bg-[var(--heart-tint)] text-[var(--heart-dk)]"
                        : "border-[var(--electric)] bg-[var(--electric-tint)] text-[var(--electric-dk)]"
                    }`}
                  >
                    {portalNotice.text}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={portalLoading}
                    onClick={() => void handleOpenCustomerPortal()}
                    className="ohmie-btn-primary px-5 py-3 text-sm"
                  >
                    {portalLoading ? "Opening billing portal…" : "Manage Subscription"}
                  </button>
                  <Link href="/redeem" className="ohmie-btn-outline px-4 py-3 text-sm">
                    Redeem a Code
                  </Link>
                </div>
              </section>
            )}

            {/* 6. Fallback Active Pro (Unrecognized Store — Read-Only, never show broken portal CTA) */}
            {isOtherProSub && (
              <section className="ohmie-card p-6 sm:p-7 space-y-4">
                <span className="inline-flex items-center rounded-full bg-[var(--amber-tint)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--amber-text)] border border-[var(--amber)]">
                  Ohmie Pro Active
                </span>

                <h2 className="text-2xl font-black text-[var(--navy)]">
                  Ohmie Pro
                </h2>

                <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-4 text-sm font-bold text-[var(--ink)] leading-relaxed">
                  Your Ohmie Pro access is active across desktop and iOS. If you need help managing this plan, contact{" "}
                  <a
                    href="mailto:support@ohmie.io"
                    className="font-black text-[var(--electric-dk)] underline underline-offset-2"
                  >
                    support@ohmie.io
                  </a>
                  .
                </div>

                {(subscriptionStatus || currentPeriodEnd) && (
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                      <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                        Status
                      </dt>
                      <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                        {formatStatusLabel(subscriptionStatus)}
                      </dd>
                    </div>
                    {formatDateLabel(currentPeriodEnd) && (
                      <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                        <dt className="text-xs font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                          {willRenew === false ? "Access Ends" : "Current Period Ends"}
                        </dt>
                        <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                          {formatDateLabel(currentPeriodEnd)}
                        </dd>
                      </div>
                    )}
                  </dl>
                )}
              </section>
            )}

            {/* 7. Free User */}
            {!isPro && (
              <section className="ohmie-card p-6 sm:p-7 space-y-5">
                <div className="flex items-start gap-4">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
                    <OhmieAvatar mood="idle" size={56} alt="Ohmie mascot" />
                  </div>
                  <div>
                    <span className="inline-flex items-center rounded-full bg-[var(--cream)] px-3 py-1 text-xs font-black uppercase tracking-wider text-[var(--ink-mid)] border border-[var(--stroke)]">
                      Free Plan
                    </span>
                    <h2 className="mt-2 text-2xl font-black text-[var(--navy)]">
                      You&apos;re on the Free plan
                    </h2>
                    <p className="mt-1 text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
                      Upgrade to Ohmie Pro to unlock every interactive lesson, 3D bench, and Ask Ohmie across desktop and iOS — or redeem a school or promo code.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    href="/paywall"
                    onClick={() => trackInteraction("billing_settings", "upgrade_cta")}
                    className="ohmie-btn-amber px-5 py-3 text-sm"
                  >
                    Upgrade to Ohmie Pro
                  </Link>
                  <Link
                    href="/redeem"
                    onClick={() => trackInteraction("billing_settings", "redeem_cta")}
                    className="ohmie-btn-outline px-5 py-3 text-sm"
                  >
                    Redeem School or Promo Code
                  </Link>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </DesktopShell>
  );
}
