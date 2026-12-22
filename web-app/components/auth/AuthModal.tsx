"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import {
  signInWithEmail,
  signInWithOAuthProvider,
  signUpWithEmail,
} from "@/lib/supabase/client";
import type { OpenAuthModalOptions } from "./AuthModalContext";

interface AuthModalProps {
  options: OpenAuthModalOptions;
  onClose: () => void;
}

const HAS_SUPABASE_CONFIG = Boolean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

function getModalCopy(
  mode: "signin" | "signup",
  reason: OpenAuthModalOptions["reason"],
): { title: string; subtitle: string } {
  if (reason === "guest_preview_complete") {
    return {
      title: mode === "signup" ? "Save your progress" : "Welcome back",
      subtitle: "Create a free Ohmie account to keep your streak, XP, and lesson progress synced.",
    };
  }
  if (reason === "signup_required") {
    return {
      title: mode === "signup" ? "Create a free account to continue" : "Sign in to continue",
      subtitle: "You completed your free guest preview. Sign in or create an account to keep learning.",
    };
  }
  if (reason === "redeem") {
    return {
      title: mode === "signup" ? "Create an account to redeem" : "Sign in to redeem your code",
      subtitle: "We attach your school seat or promo code directly to your Ohmie account.",
    };
  }
  if (reason === "ask_ohmie") {
    return {
      title: mode === "signup" ? "Sign up to chat with Ohmie" : "Sign in to Ask Ohmie",
      subtitle: "Sign in to unlock step-by-step circuit and code explanations on desktop and iOS.",
    };
  }
  return {
    title: mode === "signup" ? "Create your Ohmie account" : "Sign in to Ohmie",
    subtitle: "Sync your lessons, streak, and Pro access across desktop and iOS.",
  };
}

export function AuthModal({ options, onClose }: AuthModalProps) {
  const { isSignedIn } = useAuth();
  const titleId = useId();
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const handledSuccessRef = useRef(false);

  const [mode, setMode] = useState<"signin" | "signup">(
    options.mode ?? (options.reason === "guest_preview_complete" || options.reason === "signup_required" ? "signup" : "signin"),
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<"google" | "apple" | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(null);

  const nextPath = options.nextPath ?? "/home";
  const reason = options.reason ?? "general";
  const showXpHighlight = reason === "guest_preview_complete" || typeof options.xpToSave === "number";
  const xpAmount = options.xpToSave ?? 25;
  const { title, subtitle } = getModalCopy(mode, reason);

  // Automatically close and fire onSuccess when auth state transitions to signed in.
  useEffect(() => {
    if (isSignedIn && !handledSuccessRef.current) {
      handledSuccessRef.current = true;
      options.onSuccess?.();
      onClose();
    }
  }, [isSignedIn, onClose, options]);

  // Escape to close & prevent background scroll while dialog is mounted.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        trackInteraction("auth_modal", "dismiss_escape", { reason });
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [onClose, reason]);

  const handleOAuth = async (provider: "google" | "apple") => {
    setErrorMessage(null);
    trackInteraction("auth_modal", `oauth_${provider}`, { mode, reason });

    if (!HAS_SUPABASE_CONFIG) {
      setErrorMessage(
        "Local preview mode: NEXT_PUBLIC_SUPABASE_ANON_KEY is not configured in .env.local, so OAuth sign-in is disabled locally.",
      );
      return;
    }

    setOauthLoading(provider);
    try {
      const { error } = await signInWithOAuthProvider(provider, nextPath);
      if (error) {
        setErrorMessage(error.message || `Could not start ${provider} sign-in.`);
        setOauthLoading(null);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : `Could not start ${provider} sign-in.`);
      setOauthLoading(null);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage("Please enter a valid email address.");
      emailInputRef.current?.focus();
      return;
    }

    if (mode === "signup" && password.length < 6) {
      setErrorMessage("Please choose a password of at least 6 characters.");
      return;
    }

    if (mode === "signin" && !password) {
      setErrorMessage("Please enter your password.");
      return;
    }

    trackInteraction("auth_modal", mode === "signup" ? "email_signup_submit" : "email_signin_submit", {
      reason,
    });

    if (!HAS_SUPABASE_CONFIG) {
      setErrorMessage(
        "Local preview mode: set NEXT_PUBLIC_SUPABASE_ANON_KEY in web-app/.env.local to enable real Supabase authentication.",
      );
      return;
    }

    setSubmitting(true);
    try {
      if (mode === "signin") {
        const { error } = await signInWithEmail(trimmedEmail, password);
        if (error) {
          setErrorMessage(error.message || "Invalid email or password.");
          return;
        }
        // AuthProvider listener will flip isSignedIn -> true and trigger onSuccess + close.
      } else {
        const { data, error } = await signUpWithEmail(trimmedEmail, password, nextPath);
        if (error) {
          setErrorMessage(error.message || "Could not create your account.");
          return;
        }
        if (data.user && !data.session) {
          setConfirmationEmail(trimmedEmail);
        }
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : "Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleMode = () => {
    const nextMode = mode === "signin" ? "signup" : "signin";
    setMode(nextMode);
    setErrorMessage(null);
    setConfirmationEmail(null);
    trackInteraction("auth_modal", "mode_toggle", { mode: nextMode, reason });
  };

  const busy = submitting || oauthLoading !== null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#14213D]/55 p-4 backdrop-blur-[2px]"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          trackInteraction("auth_modal", "dismiss_backdrop", { reason });
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="ohmie-card relative w-full max-w-[440px] max-h-[92vh] overflow-y-auto p-6 sm:p-7"
      >
        <button
          type="button"
          onClick={() => {
            trackInteraction("auth_modal", "dismiss_close", { reason });
            onClose();
          }}
          aria-label="Close sign in dialog"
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

        {/* Header + Ohmie mascot */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-20 w-20 items-center justify-center rounded-2xl bg-[var(--cream)] border-2 border-[var(--stroke)]">
            <OhmieAvatar
              mood={showXpHighlight ? "celebrate" : "idle"}
              size={68}
              alt="Ohmie mascot"
            />
          </div>

          <h2
            id={titleId}
            className="mt-4 text-2xl font-black tracking-tight text-[var(--navy)]"
          >
            {title}
          </h2>
          <p className="mt-1.5 text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
            {subtitle}
          </p>
        </div>

        {/* XP save highlight banner */}
        {showXpHighlight && (
          <div className="mt-4 flex items-center gap-3 rounded-2xl border-2 border-[var(--amber)] bg-[var(--amber-tint)] px-4 py-3 text-left">
            <span
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--amber)] text-[#14213D] font-black text-base"
              aria-hidden="true"
            >
              ⚡
            </span>
            <p className="text-sm font-extrabold text-[var(--amber-text)] leading-snug">
              Save your +{xpAmount} XP and keep learning across desktop &amp; iOS
            </p>
          </div>
        )}

        {/* Local dev notice when Supabase anon key is absent */}
        {!HAS_SUPABASE_CONFIG && (
          <div className="mt-4 rounded-2xl border border-[var(--stroke)] bg-[var(--cream)] px-3.5 py-2.5 text-xs font-bold text-[var(--ink-mid)] leading-relaxed">
            <span className="font-black text-[var(--navy)]">Local dev mode:</span>{" "}
            <code className="rounded bg-[var(--cream-deep)] px-1 py-0.5 text-[11px]">
              NEXT_PUBLIC_SUPABASE_ANON_KEY
            </code>{" "}
            is not set. Add it in <code className="rounded bg-[var(--cream-deep)] px-1 py-0.5 text-[11px]">.env.local</code> to test real sign-in.
          </div>
        )}

        {/* Email confirmation notice */}
        {confirmationEmail ? (
          <div className="mt-5 rounded-2xl border-2 border-[var(--leaf)] bg-[var(--leaf-tint)] p-4 text-center">
            <div className="text-base font-black text-[var(--leaf-text)]">
              Check your inbox!
            </div>
            <p className="mt-1.5 text-sm font-semibold text-[var(--ink)] leading-relaxed">
              We sent a confirmation link to{" "}
              <span className="font-extrabold text-[var(--navy)]">{confirmationEmail}</span>.
              Click the link to finish creating your Ohmie account.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="ohmie-btn-leaf mt-4 w-full py-2.5 text-sm"
            >
              Done
            </button>
          </div>
        ) : (
          <>
            {/* OAuth Providers */}
            <div className="mt-5 grid grid-cols-1 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleOAuth("google")}
                className="ohmie-btn-outline w-full py-2.5 px-4 text-sm"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                  />
                  <path
                    fill="#34A853"
                    d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                  />
                </svg>
                <span>{oauthLoading === "google" ? "Redirecting to Google…" : "Continue with Google"}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={() => void handleOAuth("apple")}
                className="ohmie-btn-outline w-full py-2.5 px-4 text-sm"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.53 4.08zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z" />
                </svg>
                <span>{oauthLoading === "apple" ? "Redirecting to Apple…" : "Continue with Apple"}</span>
              </button>
            </div>

            {/* Divider */}
            <div className="my-4 flex items-center gap-3">
              <div className="h-px flex-1 bg-[var(--stroke)]" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--ink-soft)]">
                or with email
              </span>
              <div className="h-px flex-1 bg-[var(--stroke)]" />
            </div>

            {/* Email / Password Form */}
            <form onSubmit={handleSubmit} className="space-y-3" noValidate>
              <div>
                <label
                  htmlFor="auth-modal-email"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[var(--ink-mid)]"
                >
                  Email
                </label>
                <input
                  ref={emailInputRef}
                  id="auth-modal-email"
                  type="email"
                  autoComplete="email"
                  required
                  disabled={busy}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="mt-1 w-full rounded-xl border-2 border-[var(--stroke)] bg-[var(--base)] px-3.5 py-2.5 text-sm font-bold text-[var(--navy)] placeholder:text-[var(--ink-soft)] focus:border-[var(--electric)] focus:outline-none disabled:opacity-60"
                />
              </div>

              <div>
                <label
                  htmlFor="auth-modal-password"
                  className="block text-xs font-extrabold uppercase tracking-wide text-[var(--ink-mid)]"
                >
                  Password
                </label>
                <input
                  id="auth-modal-password"
                  type="password"
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  required
                  minLength={mode === "signup" ? 6 : 1}
                  disabled={busy}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "signup" ? "At least 6 characters" : "Enter your password"}
                  className="mt-1 w-full rounded-xl border-2 border-[var(--stroke)] bg-[var(--base)] px-3.5 py-2.5 text-sm font-bold text-[var(--navy)] placeholder:text-[var(--ink-soft)] focus:border-[var(--electric)] focus:outline-none disabled:opacity-60"
                />
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-xl border-2 border-[var(--heart)] bg-[var(--heart-tint)] px-3.5 py-2.5 text-xs font-extrabold text-[var(--heart-dk)] leading-snug"
                >
                  {errorMessage}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="ohmie-btn-primary mt-1 w-full py-3 text-sm"
              >
                {submitting
                  ? mode === "signup"
                    ? "Creating account…"
                    : "Signing in…"
                  : mode === "signup"
                    ? "Create Free Account"
                    : "Sign In"}
              </button>
            </form>

            {/* Sign In / Sign Up Mode Toggle */}
            <div className="mt-4 text-center text-sm font-bold text-[var(--ink-mid)]">
              {mode === "signin" ? "New to Ohmie?" : "Already have an account?"}{" "}
              <button
                type="button"
                onClick={handleToggleMode}
                disabled={busy}
                className="font-black text-[var(--electric-dk)] underline decoration-2 underline-offset-2 hover:text-[var(--electric)] cursor-pointer disabled:opacity-60"
              >
                {mode === "signin" ? "Create an account" : "Sign in"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
