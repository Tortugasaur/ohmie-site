"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuthModal } from "@/components/auth/AuthModalContext";
import { usePaywallModal } from "@/components/billing/PaywallModalContext";
import { trackInteraction } from "@/lib/analytics/posthog";
import { useAuth } from "@/lib/auth/session";
import { useSfxMuted } from "@/lib/curriculum/sfx";
import { useProgress } from "@/lib/sync/progressContext";

export interface DesktopShellProps {
  children: ReactNode;
  maxWidthClass?: string;
  hideNav?: boolean;
}

interface NavItem {
  label: string;
  href: string;
  match: (pathname: string) => boolean;
}

const NAV_ITEMS: NavItem[] = [
  {
    label: "Home",
    href: "/",
    match: (pathname) => pathname === "/" || pathname === "/home",
  },
  {
    label: "Courses",
    href: "/courses",
    match: (pathname) => pathname === "/courses" || pathname.startsWith("/course/"),
  },
  {
    label: "3D Labs",
    href: "/labs",
    match: (pathname) => pathname === "/labs" || pathname.startsWith("/labs/"),
  },
  {
    label: "Redeem",
    href: "/redeem",
    match: (pathname) => pathname === "/redeem" || pathname.startsWith("/redeem/"),
  },
];

function getUserInitial(email?: string | null, name?: string | null): string {
  const source = (name?.trim() || email?.trim() || "O").toUpperCase();
  return source.charAt(0);
}

export function DesktopShell({
  children,
  maxWidthClass = "max-w-[1360px]",
  hideNav = false,
}: DesktopShellProps) {
  const pathname = usePathname() ?? "/";
  const { user, isSignedIn, isPro, loading: authLoading, signOut } = useAuth();
  const progress = useProgress();
  const [sfxMuted] = useSfxMuted();
  const { openAuthModal } = useAuthModal();
  const { openPaywall } = usePaywallModal();

  const [logoError, setLogoError] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handlePointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const userName =
    typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user?.user_metadata?.name === "string"
        ? user.user_metadata.name
        : null;
  const userInitial = getUserInitial(user?.email, userName);

  const handleToggleSound = () => {
    progress.toggleSound();
    trackInteraction("desktop_nav", "sfx_toggle", { nextMuted: !sfxMuted });
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    trackInteraction("desktop_nav", "sign_out");
    await signOut();
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--base)] text-[var(--ink)]">
      {!hideNav && (
        <header className="sticky top-0 z-40 h-16 border-b-2 border-[var(--stroke)] bg-[var(--card)]/95 backdrop-blur-md">
          <div className="mx-auto flex h-full w-full max-w-[1360px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
            {/* Left: Brand + Primary Nav */}
            <div className="flex items-center gap-6 lg:gap-8 min-w-0">
              <Link
                href="/"
                className="inline-flex items-center gap-2.5 shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--electric)]"
              >
                {!logoError ? (
                  <img
                    src="/brand/app-icon-128.png"
                    alt=""
                    width={34}
                    height={34}
                    onError={() => setLogoError(true)}
                    className="h-[34px] w-[34px] rounded-[10px] border border-[var(--stroke)] object-cover shadow-xs"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="inline-flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-[var(--electric)] text-white shadow-xs"
                  >
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <circle cx="12" cy="12" r="7.5" stroke="currentColor" strokeWidth="2.4" />
                      <path d="M13 7.5L9.5 12.5H13L11 16.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  </span>
                )}
                <span className="text-xl font-black tracking-tight text-[var(--navy)]">
                  Ohmie
                </span>
              </Link>

              <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
                {NAV_ITEMS.map((item) => {
                  const active = item.match(pathname);
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      aria-current={active ? "page" : undefined}
                      className={`rounded-xl px-3.5 py-2 text-sm font-extrabold transition-colors ${
                        active
                          ? "bg-[var(--electric-tint)] text-[var(--electric-dk)]"
                          : "text-[var(--ink-mid)] hover:bg-[var(--cream)] hover:text-[var(--navy)]"
                      }`}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>
            </div>

            {/* Right: Stats, Sound, Pro/Upgrade, Account */}
            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {/* Live Streak Pill */}
              <div
                title={`Current streak: ${progress.snapshot.streak} ${progress.snapshot.streak === 1 ? "day" : "days"}`}
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--stroke)] bg-[var(--cream)] px-2.5 py-1 text-xs font-black text-[var(--navy)]"
              >
                <svg
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="var(--amber)"
                  stroke="var(--amber-dk)"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M12 2c.7 3.2-1.2 5.4-2.8 7.1-1.8 1.9-3.2 3.6-3.2 6.2a6 6 0 0 0 12 0c0-3.4-2-6.1-3.4-7.8-.4 1.3-1.2 2.1-2.1 2.4.5-2.1.5-4.7-.5-7.9Z" />
                </svg>
                <span className="tabular-nums">{progress.snapshot.streak}</span>
              </div>

              {/* Live XP Pill */}
              <div
                title={`Total earned XP: ${progress.snapshot.xp.toLocaleString()} XP`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border-2 border-[var(--stroke)] bg-[var(--electric-tint)] px-2.5 py-1 text-xs font-black text-[var(--electric-dk)]"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="var(--electric)"
                  aria-hidden="true"
                >
                  <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                </svg>
                <span className="tabular-nums">{progress.snapshot.xp.toLocaleString()} XP</span>
              </div>

              {/* SFX Mute Toggle */}
              <button
                type="button"
                onClick={handleToggleSound}
                aria-pressed={sfxMuted}
                aria-label={sfxMuted ? "Unmute sound effects" : "Mute sound effects"}
                title={sfxMuted ? "Sound effects muted (click to unmute)" : "Sound effects on (click to mute)"}
                className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 transition-colors cursor-pointer ${
                  sfxMuted
                    ? "border-[var(--stroke)] bg-[var(--cream)] text-[var(--ink-soft)] hover:text-[var(--navy)]"
                    : "border-[var(--stroke)] bg-[var(--card)] text-[var(--ink-mid)] hover:bg-[var(--cream)] hover:text-[var(--navy)]"
                }`}
              >
                {sfxMuted ? (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <line x1="22" y1="9" x2="16" y2="15" />
                    <line x1="16" y1="9" x2="22" y2="15" />
                  </svg>
                ) : (
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                )}
              </button>

              {/* Pro Badge OR Upgrade Button */}
              {isPro ? (
                <Link
                  href="/settings/billing"
                  onClick={() => trackInteraction("desktop_nav", "pro_badge")}
                  className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[var(--amber)] bg-[var(--amber-tint)] px-3 py-1.5 text-xs font-black uppercase tracking-wide text-[var(--amber-text)] hover:brightness-95 transition-all"
                >
                  <span aria-hidden="true">★</span>
                  <span>Pro</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    trackInteraction("desktop_nav", "upgrade_button");
                    openPaywall({ source: "nav_upgrade" });
                  }}
                  className="ohmie-btn-amber px-3.5 py-1.5 text-xs sm:text-sm"
                >
                  Upgrade
                </button>
              )}

              {/* Account Menu / Sign In */}
              {authLoading ? (
                <div
                  aria-hidden="true"
                  className="h-9 w-9 rounded-full border-2 border-[var(--stroke)] bg-[var(--cream)] motion-safe:animate-pulse"
                />
              ) : !isSignedIn ? (
                <button
                  type="button"
                  onClick={() => {
                    trackInteraction("desktop_nav", "sign_in_button");
                    openAuthModal({ mode: "signin", reason: "general" });
                  }}
                  className="ohmie-btn-outline px-3.5 py-1.5 text-xs sm:text-sm"
                >
                  Sign in
                </button>
              ) : (
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((prev) => !prev)}
                    aria-expanded={menuOpen}
                    aria-haspopup="menu"
                    aria-label="Account menu"
                    className="inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-[var(--electric-dk)] bg-[var(--electric)] text-sm font-black text-white shadow-[0_2px_0_var(--electric-dk)] hover:brightness-105 cursor-pointer transition-all"
                  >
                    {userInitial}
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      aria-label="Account options"
                      className="ohmie-card absolute right-0 mt-2 w-60 overflow-hidden p-1.5 shadow-lg z-50"
                    >
                      <div className="border-b border-[var(--stroke)] px-3 py-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black uppercase tracking-wider text-[var(--ink-soft)]">
                            Signed in
                          </span>
                          {isPro && (
                            <span className="rounded-full bg-[var(--amber-tint)] px-2 py-0.5 text-[10px] font-black uppercase text-[var(--amber-text)]">
                              Ohmie Pro
                            </span>
                          )}
                        </div>
                        <div className="mt-1 truncate text-sm font-extrabold text-[var(--navy)]">
                          {user?.email ?? "Ohmie Learner"}
                        </div>
                      </div>

                      <div className="py-1">
                        <Link
                          href="/settings/billing"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-[var(--ink)] hover:bg-[var(--cream)] hover:text-[var(--navy)]"
                        >
                          <span>Billing &amp; Plan</span>
                        </Link>
                        <Link
                          href="/redeem"
                          role="menuitem"
                          onClick={() => setMenuOpen(false)}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-bold text-[var(--ink)] hover:bg-[var(--cream)] hover:text-[var(--navy)]"
                        >
                          <span>Redeem Code</span>
                        </Link>
                      </div>

                      <div className="border-t border-[var(--stroke)] pt-1">
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => void handleSignOut()}
                          className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-extrabold text-[var(--heart-dk)] hover:bg-[var(--heart-tint)] cursor-pointer"
                        >
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </header>
      )}

      <main className="flex-1 w-full">
        <div className={`mx-auto w-full ${maxWidthClass} px-4 sm:px-6 lg:px-8 py-8 sm:py-10`}>
          {children}
        </div>
      </main>
    </div>
  );
}
