"use client";

import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import {
  guessRedeemKind,
  normalizeRedeemCode,
  parsePromoQueryParam,
  redeemOrgInviteCode,
  redeemPromoCode,
  type OrgRedeemFailure,
  type OrgRedeemRpcClient,
  type OrgRedeemSuccess,
  type PromoRedeemResult,
  type RedeemKind,
} from "@/lib/billing/redeem";
import { getSupabaseBrowserClient } from "@/lib/supabase/client";

type PromoSuccessResult = Extract<PromoRedeemResult, { ok: true }>;
type PromoFailureResult = Extract<PromoRedeemResult, { ok: false }>;

type RedeemOutcome =
  | { kind: "org"; result: OrgRedeemSuccess }
  | { kind: "promo"; result: PromoSuccessResult };

type RedeemErrorState =
  | { kind: "org"; error: OrgRedeemFailure }
  | { kind: "promo"; error: PromoFailureResult };

interface PendingSubmission {
  code: string;
  kind: RedeemKind;
}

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

function formatRoleLabel(role: string): string {
  const cleaned = role.trim();
  if (!cleaned) return "Student";
  return cleaned
    .split(/[_\s-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(" ");
}

function getPromoErrorDetails(error: PromoFailureResult): {
  title: string;
  body: string;
  hint?: string;
  showSignIn?: boolean;
} {
  switch (error.status) {
    case "invalid":
      return {
        title: "Code not recognized",
        body: error.message,
        hint: "Promo codes usually start with OHMIE- (for example, OHMIE-SPRING26). If you have a classroom code, switch to the School / Classroom tab above.",
      };
    case "expired":
      return {
        title: "This promo code has expired",
        body: error.message,
        hint: "Reach out to the partner or team who shared it if you think this is unexpected.",
      };
    case "used_up":
      return {
        title: "Redemption limit reached",
        body: error.message,
        hint: "All available redemptions for this campaign code have already been claimed.",
      };
    case "unauthorized":
      return {
        title: "Confirmed Ohmie account required",
        body: error.message,
        hint: "Make sure you've clicked the confirmation link in your Ohmie welcome email, then sign in and try again.",
        showSignIn: true,
      };
    case "rate_limited":
      return {
        title: "Too many attempts",
        body: error.message,
        hint: "Wait a few minutes before submitting another code.",
      };
    case "failed":
    default:
      return {
        title: "Couldn't redeem code right now",
        body: error.message,
        hint: "Check your internet connection and try again in a moment.",
      };
  }
}

function getOrgErrorDetails(error: OrgRedeemFailure): {
  title: string;
  body: string;
  showSignIn?: boolean;
} {
  switch (error.code) {
    case "unauthorized":
      return {
        title: "Sign in required",
        body: error.message,
        showSignIn: true,
      };
    case "not_found":
      return {
        title: "School invite code not found",
        body: error.message,
      };
    case "expired":
      return {
        title: "Invite code expired",
        body: error.message,
      };
    case "org_inactive":
      return {
        title: "School license inactive",
        body: error.message,
      };
    case "usage_limit":
      return {
        title: "Invite code usage limit reached",
        body: error.message,
      };
    case "seat_limit":
      return {
        title: "School seat limit reached",
        body: error.message,
      };
    case "invalid":
      return {
        title: "Enter a valid invite code",
        body: error.message,
      };
    case "failed":
    default:
      return {
        title: "Couldn't redeem school code",
        body: error.message,
      };
  }
}

function RedeemContent() {
  const { user, session, isSignedIn, isPro, loading: authLoading, refreshProEntitlement } = useAuth();
  const { openAuthModal } = useAuthModal();

  const inputId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Keep initial SSR + client hydration state deterministic; read `?promo=` on mount.
  const [code, setCode] = useState<string>("");
  const [kind, setKind] = useState<RedeemKind>("org");
  const [manualTabOverride, setManualTabOverride] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [outcome, setOutcome] = useState<RedeemOutcome | null>(null);
  const [errorState, setErrorState] = useState<RedeemErrorState | null>(null);
  const [pendingSubmission, setPendingSubmission] = useState<PendingSubmission | null>(null);

  // Read `?promo=` deterministically after mount (never reads `?code=`) to avoid SSR hydration mismatches.
  useEffect(() => {
    const syncFromLocation = () => {
      const queryPromo = parsePromoQueryParam(window.location.search);
      if (queryPromo) {
        setCode(queryPromo);
        if (!manualTabOverride) {
          setKind(guessRedeemKind(queryPromo));
        }
      }
    };

    syncFromLocation();
    window.addEventListener("popstate", syncFromLocation);
    return () => window.removeEventListener("popstate", syncFromLocation);
  }, [manualTabOverride]);

  const executeRedemption = useCallback(
    async (rawCode: string, targetKind: RedeemKind) => {
      const normalized = normalizeRedeemCode(rawCode);
      setErrorState(null);
      setOutcome(null);

      if (!normalized) {
        setErrorState(
          targetKind === "promo"
            ? {
                kind: "promo",
                error: {
                  ok: false,
                  status: "invalid",
                  message: "Please enter a promo code.",
                },
              }
            : {
                kind: "org",
                error: {
                  ok: false,
                  code: "invalid",
                  message: "Please enter a school or classroom invite code.",
                },
              },
        );
        inputRef.current?.focus();
        return;
      }

      setSubmitting(true);
      trackInteraction("redeem", "submit", { kind: targetKind });

      try {
        if (targetKind === "org") {
          let supabase;
          try {
            supabase = getSupabaseBrowserClient();
          } catch {
            const failure: OrgRedeemFailure = {
              ok: false,
              code: "failed",
              message:
                "Supabase is not configured in this local preview environment. Set NEXT_PUBLIC_SUPABASE_ANON_KEY to redeem school invite codes.",
            };
            setErrorState({ kind: "org", error: failure });
            trackInteraction("redeem", "org_error", { code: failure.code });
            return;
          }

          const rpcClient: OrgRedeemRpcClient = {
            rpc: async (fn, args) => {
              const { data, error } = await supabase.rpc(fn, args);
              return { data, error };
            },
          };

          const res = await redeemOrgInviteCode(rpcClient, normalized);
          if (res.ok) {
            await refreshProEntitlement();
            setOutcome({ kind: "org", result: res });
            trackInteraction("redeem", "org_success", {
              alreadyMember: res.alreadyMember,
              grantsRcPromo: res.grantsRcPromo,
            });
          } else {
            setErrorState({ kind: "org", error: res });
            trackInteraction("redeem", "org_error", { code: res.code });
          }
          return;
        }

        const res = await redeemPromoCode({
          rawCode: normalized,
          accessToken: session?.access_token ?? null,
        });

        if (res.ok) {
          await refreshProEntitlement();
          setOutcome({ kind: "promo", result: res });
          trackInteraction("redeem", "promo_success", {
            status: res.status,
            renewing: res.status === "granted" ? res.renewing : false,
          });
        } else {
          setErrorState({ kind: "promo", error: res });
          trackInteraction("redeem", "promo_error", { status: res.status });
        }
      } finally {
        setSubmitting(false);
      }
    },
    [refreshProEntitlement, session?.access_token],
  );

  // Auto-resume pending submission as soon as the learner finishes signing in.
  useEffect(() => {
    if (!pendingSubmission || !isSignedIn) return;
    if (pendingSubmission.kind === "promo" && !session?.access_token) return;

    const toRun = pendingSubmission;
    setPendingSubmission(null);
    void executeRedemption(toRun.code, toRun.kind);
  }, [pendingSubmission, isSignedIn, session?.access_token, executeRedemption]);

  const handleTabSelect = (nextKind: RedeemKind) => {
    if (nextKind === kind) return;
    setKind(nextKind);
    setManualTabOverride(true);
    setErrorState(null);
    setOutcome(null);
    trackInteraction("redeem", "tab_switch", { kind: nextKind });
  };

  const handleCodeChange = (nextValue: string) => {
    setCode(nextValue);
    setErrorState(null);
    if (!manualTabOverride && nextValue.trim().length > 0) {
      setKind(guessRedeemKind(nextValue));
    }
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;

    const normalized = normalizeRedeemCode(code);
    if (!normalized) {
      void executeRedemption(code, kind);
      return;
    }

    if (!isSignedIn) {
      setErrorState(null);
      setPendingSubmission({ code: normalized, kind });
      trackInteraction("redeem", "auth_required", { kind });
      openAuthModal({
        mode: "signin",
        reason: "redeem",
        nextPath: normalized ? `/redeem?promo=${encodeURIComponent(normalized)}` : "/redeem",
      });
      return;
    }

    void executeRedemption(normalized, kind);
  };

  const handleReset = () => {
    setCode("");
    setOutcome(null);
    setErrorState(null);
    setManualTabOverride(false);
    trackInteraction("redeem", "redeem_another");
    requestAnimationFrame(() => inputRef.current?.focus());
  };

  const isPromoTab = kind === "promo";
  const normalizedPreview = normalizeRedeemCode(code);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-[var(--electric-dk)]">
            Access &amp; Licensing
          </p>
          <h1 className="mt-1 text-3xl sm:text-4xl font-black tracking-tight text-[var(--navy)]">
            Redeem a Code
          </h1>
          <p className="mt-1.5 text-sm sm:text-base font-semibold text-[var(--ink-mid)]">
            Join your school or classroom license, or activate an Ohmie Pro promo code.
          </p>
        </div>

        <div className="hidden sm:flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)]">
          <OhmieAvatar
            mood={outcome ? "celebrate" : errorState ? "sad" : "idle"}
            size={56}
            alt="Ohmie mascot"
          />
        </div>
      </div>

      {/* Account Context Strip */}
      <section className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        {authLoading ? (
          <div className="h-5 w-48 rounded-md bg-[var(--cream-deep)] motion-safe:animate-pulse" />
        ) : isSignedIn ? (
          <>
            <div className="min-w-0">
              <div className="text-[11px] font-black uppercase tracking-wider text-[var(--ink-soft)]">
                Redeeming for account
              </div>
              <div className="truncate text-sm font-black text-[var(--navy)]">
                {user?.email ?? "Signed-in Ohmie learner"}
              </div>
            </div>
            <span
              className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-black uppercase tracking-wide ${
                isPro
                  ? "bg-[var(--amber-tint)] text-[var(--amber-text)] border border-[var(--amber)]"
                  : "bg-[var(--card)] text-[var(--ink-mid)] border border-[var(--stroke)]"
              }`}
            >
              {isPro ? "★ Ohmie Pro Active" : "Free Plan"}
            </span>
          </>
        ) : (
          <>
            <div className="min-w-0">
              <div className="text-sm font-extrabold text-[var(--navy)]">
                Sign in required to attach your code
              </div>
              <p className="text-xs font-semibold text-[var(--ink-mid)]">
                Enter your code below — we&apos;ll prompt you to sign in and redeem it automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                trackInteraction("redeem", "header_sign_in");
                openAuthModal({
                  mode: "signin",
                  reason: "redeem",
                  nextPath: normalizedPreview
                    ? `/redeem?promo=${encodeURIComponent(normalizedPreview)}`
                    : "/redeem",
                });
              }}
              className="ohmie-btn-outline px-3.5 py-2 text-xs shrink-0"
            >
              Sign in
            </button>
          </>
        )}
      </section>

      {/* Success Confirmation Cards */}
      {outcome?.kind === "org" && (
        <section
          role="status"
          aria-live="polite"
          className="ohmie-card overflow-hidden border-[var(--leaf)]"
        >
          <div className="border-b-2 border-[var(--stroke)] bg-[var(--leaf-tint)] px-6 py-5 sm:px-7">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--leaf)] bg-[var(--card)]">
                <OhmieAvatar mood="celebrate" size={54} alt="Ohmie celebrating" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center rounded-full border border-[var(--leaf)] bg-[var(--card)] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[var(--leaf-text)]">
                  {outcome.result.alreadyMember ? "Already Enrolled" : "School Seat Activated"}
                </span>
                <h2 className="mt-1.5 text-2xl font-black tracking-tight text-[var(--navy)]">
                  {outcome.result.alreadyMember
                    ? `You're already in ${outcome.result.orgName}`
                    : `Welcome to ${outcome.result.orgName}!`}
                </h2>
                <p className="mt-1 text-sm font-semibold text-[var(--ink)]">
                  {outcome.result.alreadyMember
                    ? "Your account is already connected to this school license and synced across desktop & iOS."
                    : "Your school license is active and Ohmie Pro has been synced to your account."}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-7 space-y-5">
            <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                <dt className="text-[11px] font-black uppercase tracking-wider text-[var(--ink-soft)]">
                  Organization
                </dt>
                <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                  {outcome.result.orgName}
                </dd>
              </div>

              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                <dt className="text-[11px] font-black uppercase tracking-wider text-[var(--ink-soft)]">
                  Role
                </dt>
                <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                  {formatRoleLabel(outcome.result.role)}
                </dd>
              </div>

              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                <dt className="text-[11px] font-black uppercase tracking-wider text-[var(--ink-soft)]">
                  Access Through
                </dt>
                <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                  {formatDateLabel(outcome.result.expiresAt) ?? "Active (managed by school)"}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/home"
                onClick={() => trackInteraction("redeem", "go_to_courses", { kind: "org" })}
                className="ohmie-btn-leaf px-6 py-3 text-sm"
              >
                Go to My Courses
              </Link>
              <button
                type="button"
                onClick={handleReset}
                className="ohmie-btn-outline px-4 py-3 text-sm"
              >
                Redeem Another Code
              </button>
            </div>
          </div>
        </section>
      )}

      {outcome?.kind === "promo" && (
        <section
          role="status"
          aria-live="polite"
          className="ohmie-card overflow-hidden border-[var(--leaf)]"
        >
          <div className="border-b-2 border-[var(--stroke)] bg-[var(--leaf-tint)] px-6 py-5 sm:px-7">
            <div className="flex flex-wrap items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--leaf)] bg-[var(--card)]">
                <OhmieAvatar mood="celebrate" size={54} alt="Ohmie celebrating" />
              </div>
              <div className="min-w-0 flex-1">
                <span className="inline-flex items-center rounded-full border border-[var(--leaf)] bg-[var(--card)] px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wider text-[var(--leaf-text)]">
                  {outcome.result.status === "already" ? "Already Active" : "Ohmie Pro Unlocked"}
                </span>
                <h2 className="mt-1.5 text-2xl font-black tracking-tight text-[var(--navy)]">
                  {outcome.result.status === "already"
                    ? "Promo code already applied"
                    : "Ohmie Pro is now active!"}
                </h2>
                <p className="mt-1 text-sm font-semibold text-[var(--ink)]">
                  {outcome.result.status === "granted" && outcome.result.renewing
                    ? "Your promotional Ohmie Pro access has been added to your account."
                    : outcome.result.message}
                </p>
              </div>
            </div>
          </div>

          <div className="p-6 sm:p-7 space-y-5">
            {/* Prominent renewing subscription warning */}
            {outcome.result.status === "granted" && outcome.result.renewing && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-[var(--amber)] bg-[var(--amber-tint)] p-4 sm:p-5"
              >
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--amber)] text-sm font-black text-[#14213D]"
                  >
                    !
                  </span>
                  <div className="space-y-1.5">
                    <h3 className="text-sm font-black text-[var(--amber-text)]">
                      Action recommended: cancel your existing renewing subscription
                    </h3>
                    <p className="text-sm font-bold text-[var(--ink)] leading-relaxed">
                      We noticed an active auto-renewing store subscription on your account. Promo
                      codes don&apos;t automatically pause App Store or web renewals — please cancel
                      or manage your existing subscription so you aren&apos;t billed while your promo
                      access is active.
                    </p>
                    <div className="pt-1">
                      <Link
                        href="/settings/billing"
                        onClick={() => trackInteraction("redeem", "manage_renewing_billing")}
                        className="inline-flex items-center gap-1 text-xs font-black uppercase tracking-wide text-[var(--amber-text)] underline decoration-2 underline-offset-2 hover:opacity-80"
                      >
                        Review Billing &amp; Subscription Settings →
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                <dt className="text-[11px] font-black uppercase tracking-wider text-[var(--ink-soft)]">
                  Plan
                </dt>
                <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                  ★ Ohmie Pro (Desktop &amp; iOS)
                </dd>
              </div>

              <div className="rounded-2xl border border-[var(--stroke)] bg-[var(--base)] p-4">
                <dt className="text-[11px] font-black uppercase tracking-wider text-[var(--ink-soft)]">
                  Granted Until
                </dt>
                <dd className="mt-1 text-sm font-black text-[var(--navy)]">
                  {formatDateLabel(outcome.result.grantedUntil) ?? "Active on your account"}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/home"
                onClick={() => trackInteraction("redeem", "go_to_courses", { kind: "promo" })}
                className="ohmie-btn-leaf px-6 py-3 text-sm"
              >
                Go to My Courses
              </Link>
              <button
                type="button"
                onClick={handleReset}
                className="ohmie-btn-outline px-4 py-3 text-sm"
              >
                Redeem Another Code
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Unified Redemption Form Card */}
      {!outcome && (
        <section className="ohmie-card p-6 sm:p-8 space-y-6">
          {/* Segmented Tabs */}
          <div>
            <div
              role="tablist"
              aria-label="Code type"
              className="grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-2xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-1.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={kind === "org"}
                onClick={() => handleTabSelect("org")}
                className={`rounded-xl px-4 py-3 text-left transition-all cursor-pointer ${
                  kind === "org"
                    ? "bg-[var(--card)] text-[var(--navy)] shadow-[0_2px_0_var(--stroke)] ring-2 ring-[var(--electric)]"
                    : "text-[var(--ink-mid)] hover:text-[var(--navy)]"
                }`}
              >
                <div className="text-sm font-black">School / Classroom Invite</div>
                <div className="mt-0.5 text-xs font-semibold text-[var(--ink-mid)]">
                  e.g. MIT-EE101 or instructor code
                </div>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={kind === "promo"}
                onClick={() => handleTabSelect("promo")}
                className={`rounded-xl px-4 py-3 text-left transition-all cursor-pointer ${
                  kind === "promo"
                    ? "bg-[var(--card)] text-[var(--navy)] shadow-[0_2px_0_var(--stroke)] ring-2 ring-[var(--electric)]"
                    : "text-[var(--ink-mid)] hover:text-[var(--navy)]"
                }`}
              >
                <div className="text-sm font-black">Ohmie Promo Code</div>
                <div className="mt-0.5 text-xs font-semibold text-[var(--ink-mid)]">
                  e.g. OHMIE-SPRING26
                </div>
              </button>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={inputId}
                  className="text-xs font-black uppercase tracking-wider text-[var(--ink-mid)]"
                >
                  {isPromoTab ? "Ohmie Promo Code" : "School or Classroom Invite Code"}
                </label>
                {!manualTabOverride && normalizedPreview.length > 0 && (
                  <span className="text-[11px] font-extrabold text-[var(--electric-dk)]">
                    Auto-detected: {isPromoTab ? "Promo code" : "School invite"}
                  </span>
                )}
              </div>

              <input
                ref={inputRef}
                id={inputId}
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={64}
                disabled={submitting}
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                placeholder={isPromoTab ? "OHMIE-SPRING26" : "SCHOOL-CODE"}
                className="mt-2 w-full rounded-2xl border-2 border-[var(--stroke)] bg-[var(--base)] px-4 py-3.5 text-lg font-black tracking-wider uppercase text-[var(--navy)] placeholder:font-bold placeholder:tracking-normal placeholder:normal-case placeholder:text-[var(--ink-soft)] focus:border-[var(--electric)] focus:outline-none disabled:opacity-60"
              />

              <p className="mt-2 text-xs font-semibold text-[var(--ink-mid)]">
                {isPromoTab
                  ? "Spaces and letter casing are ignored. Promo codes unlock Ohmie Pro across desktop and iOS."
                  : "Enter the invite code from your teacher, syllabus, or school administrator."}
              </p>
            </div>

            {/* Pending auth-resume notice */}
            {pendingSubmission && !isSignedIn && (
              <div
                role="status"
                className="rounded-2xl border-2 border-[var(--electric)] bg-[var(--electric-tint)] px-4 py-3 text-xs font-extrabold text-[var(--electric-dk)]"
              >
                Finish signing in — we&apos;ll automatically redeem{" "}
                <span className="font-black">{pendingSubmission.code}</span> as soon as you&apos;re
                signed in.
              </div>
            )}

            {/* Tailored Error Banner */}
            {errorState && (
              <div
                role="alert"
                className="rounded-2xl border-2 border-[var(--heart)] bg-[var(--heart-tint)] p-4 space-y-2"
              >
                {errorState.kind === "promo" ? (
                  (() => {
                    const details = getPromoErrorDetails(errorState.error);
                    return (
                      <>
                        <div className="text-sm font-black text-[var(--heart-dk)]">
                          {details.title}
                        </div>
                        <p className="text-sm font-bold text-[var(--ink)] leading-snug">
                          {details.body}
                        </p>
                        {details.hint && (
                          <p className="text-xs font-semibold text-[var(--ink-mid)] leading-relaxed">
                            {details.hint}
                          </p>
                        )}
                        {details.showSignIn && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                trackInteraction("redeem", "error_sign_in_cta", { kind: "promo" });
                                openAuthModal({
                                  mode: "signin",
                                  reason: "redeem",
                                  nextPath: normalizedPreview
                                    ? `/redeem?promo=${encodeURIComponent(normalizedPreview)}`
                                    : "/redeem",
                                });
                              }}
                              className="ohmie-btn-outline px-4 py-2 text-xs"
                            >
                              Sign In / Switch Account
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()
                ) : (
                  (() => {
                    const details = getOrgErrorDetails(errorState.error);
                    return (
                      <>
                        <div className="text-sm font-black text-[var(--heart-dk)]">
                          {details.title}
                        </div>
                        <p className="text-sm font-bold text-[var(--ink)] leading-snug">
                          {details.body}
                        </p>
                        {details.showSignIn && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                trackInteraction("redeem", "error_sign_in_cta", { kind: "org" });
                                openAuthModal({
                                  mode: "signin",
                                  reason: "redeem",
                                  nextPath: normalizedPreview
                                    ? `/redeem?promo=${encodeURIComponent(normalizedPreview)}`
                                    : "/redeem",
                                });
                              }}
                              className="ohmie-btn-outline px-4 py-2 text-xs"
                            >
                              Sign In to Continue
                            </button>
                          </div>
                        )}
                      </>
                    );
                  })()
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="submit"
                disabled={submitting || normalizedPreview.length === 0}
                className="ohmie-btn-primary px-6 py-3.5 text-sm sm:text-base"
              >
                {submitting
                  ? "Redeeming…"
                  : isSignedIn
                    ? isPromoTab
                      ? "Redeem Promo Code"
                      : "Join School / Classroom"
                    : "Sign In & Redeem"}
              </button>

              <Link href="/home" className="ohmie-btn-outline px-5 py-3.5 text-sm">
                Back to Courses
              </Link>
            </div>
          </form>
        </section>
      )}

      {/* Helpful Footer Info */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--card)] p-4">
          <h2 className="text-sm font-black text-[var(--navy)]">School &amp; Campus Seats</h2>
          <p className="mt-1 text-xs font-semibold text-[var(--ink-mid)] leading-relaxed">
            School invite codes add you to your instructor&apos;s roster and unlock Ohmie Pro for
            the duration of your term on both desktop and iOS.
          </p>
        </div>
        <div className="rounded-2xl border-2 border-[var(--stroke)] bg-[var(--card)] p-4">
          <h2 className="text-sm font-black text-[var(--navy)]">Need help with a code?</h2>
          <p className="mt-1 text-xs font-semibold text-[var(--ink-mid)] leading-relaxed">
            Make sure you&apos;re signed into the Ohmie account you want unlocked. You can always
            check your active plan in{" "}
            <Link
              href="/settings/billing"
              className="font-extrabold text-[var(--electric-dk)] underline underline-offset-2"
            >
              Billing &amp; Plan
            </Link>
            .
          </p>
        </div>
      </section>
    </div>
  );
}

export default function RedeemPage() {
  return (
    <DesktopShell maxWidthClass="max-w-3xl">
      <RedeemContent />
    </DesktopShell>
  );
}
