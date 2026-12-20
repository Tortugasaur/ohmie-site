"use client";

import Link from "next/link";
import { PaywallOfferCard } from "@/components/billing/PaywallOfferCard";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { useAuth } from "@/lib/auth/session";

const PAYWALL_FAQ = [
  {
    q: "Does Ohmie Pro work on both desktop and iOS?",
    a: "Yes. Sign in with the same Ohmie account on desktop and the iOS app — your Pro membership, streaks, XP, and completed lessons stay in sync automatically.",
  },
  {
    q: "I already subscribed on my iPhone or iPad. Do I need to pay again?",
    a: "Never. Just sign in with the same account you use on iOS and your Ohmie Pro access unlocks automatically on desktop.",
  },
  {
    q: "Can my school or university cover Ohmie Pro?",
    a: "Yes! If your instructor or department gave you a school or promo code, redeem it anytime on the Redeem page to attach your seat.",
  },
  {
    q: "How do I manage or cancel a web subscription?",
    a: "Web subscriptions can be managed or cancelled anytime from Billing & Plan in your account menu. App Store subscriptions are managed directly in iOS Settings.",
  },
] as const;

export default function PaywallPage() {
  const { isPro, proSource, orgName, subscriptionStore, loading } = useAuth();

  return (
    <DesktopShell maxWidthClass="max-w-4xl">
      <div className="space-y-8">
        {/* Hero Header */}
        <section className="flex flex-col items-center text-center">
          <div className="flex h-24 w-24 items-center justify-center rounded-3xl border-2 border-[var(--stroke)] bg-[var(--amber-tint)] shadow-[0_4px_0_var(--stroke)]">
            <OhmieAvatar mood="celebrate" size={82} alt="Ohmie celebrating" />
          </div>

          <span className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-[var(--amber)] bg-[var(--amber-tint)] px-3.5 py-1 text-xs font-black uppercase tracking-wider text-[var(--amber-text)]">
            <span aria-hidden="true">★</span>
            <span>Ohmie Pro</span>
          </span>

          <h1 className="mt-3 text-3xl sm:text-4xl font-black tracking-tight text-[var(--navy)]">
            Build real hardware intuition — on desktop &amp; iOS.
          </h1>
          <p className="mt-2.5 max-w-2xl text-base font-semibold text-[var(--ink-mid)] leading-relaxed">
            Unlock every electronics, embedded systems, and robotics course with synchronized progress, interactive 3D labs, and Ask Ohmie AI tutoring.
          </p>
        </section>

        {/* Already-Pro Status Card OR Offer Card */}
        {loading ? (
          <div className="ohmie-card p-8 space-y-4" role="status" aria-label="Checking subscription status">
            <div className="h-6 w-48 rounded-lg bg-[var(--cream-deep)] motion-safe:animate-pulse" />
            <div className="h-32 w-full rounded-2xl bg-[var(--cream)] motion-safe:animate-pulse" />
          </div>
        ) : isPro ? (
          <section className="ohmie-card border-[var(--leaf)] bg-[var(--leaf-tint)]/55 p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--leaf)] text-white text-xl font-black shadow-[0_3px_0_var(--leaf-dk)]">
                  ✓
                </div>
                <div>
                  <span className="inline-flex items-center rounded-full bg-[var(--leaf-tint)] px-2.5 py-0.5 text-xs font-black uppercase tracking-wider text-[var(--leaf-text)] border border-[var(--leaf)]">
                    Active Membership
                  </span>
                  <h2 className="mt-1.5 text-2xl font-black text-[var(--navy)]">
                    You already have Ohmie Pro!
                  </h2>
                  <p className="mt-1 text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
                    {proSource === "organization"
                      ? `Covered by your school or organization seat${orgName ? ` (${orgName})` : ""}.`
                      : subscriptionStore?.toUpperCase() === "APP_STORE"
                        ? "Synced from your Apple App Store subscription."
                        : "Every desktop & iOS course, 3D lab, and practice bench is unlocked for your account."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <Link href="/home" className="ohmie-btn-leaf px-5 py-2.5 text-sm">
                  Back to Courses
                </Link>
                <Link href="/settings/billing" className="ohmie-btn-outline px-4 py-2.5 text-sm">
                  Billing &amp; Plan
                </Link>
              </div>
            </div>
          </section>
        ) : (
          <PaywallOfferCard variant="page" source="paywall_page" />
        )}

        {/* Cross-Device Sync Callout */}
        <section className="rounded-3xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-6 sm:p-7">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--electric-tint)] text-[var(--electric-dk)]">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="2" y="4" width="14" height="10" rx="2" />
                <path d="M6 18h6" />
                <rect x="16" y="8" width="6" height="12" rx="1.5" />
              </svg>
            </div>
            <div>
              <h2 className="text-lg font-black text-[var(--navy)]">
                One Ohmie account across Web &amp; iOS
              </h2>
              <p className="mt-1 text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
                ProgressSync v2 merges your XP, daily streaks, completed lessons, and Pro entitlement between desktop browsers and the Ohmie iOS app without overwriting device preferences.
              </p>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section aria-labelledby="paywall-faq-heading" className="space-y-4">
          <h2
            id="paywall-faq-heading"
            className="text-xl font-black tracking-tight text-[var(--navy)]"
          >
            Frequently asked questions
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {PAYWALL_FAQ.map((item) => (
              <div
                key={item.q}
                className="ohmie-card p-5"
              >
                <h3 className="text-sm font-black text-[var(--navy)] leading-snug">
                  {item.q}
                </h3>
                <p className="mt-2 text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
                  {item.a}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </DesktopShell>
  );
}
