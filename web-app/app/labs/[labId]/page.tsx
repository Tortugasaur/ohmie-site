"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  getLabById,
  LabIframeHost,
  type LabDefinition,
} from "@/components/labs/LabIframeHost";
import { ComingSoonPanel } from "@/components/shell/ComingSoonPanel";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { isLabOpenOnWeb } from "@/lib/readiness/webReadiness";
import { trackInteraction } from "@/lib/analytics/posthog";

function buildLabIframeUrl(
  lab: LabDefinition,
  options: {
    explode: boolean;
    logicMode: "sandbox" | "quest";
    resetNonce: number;
  },
): string {
  if (lab.id === "robot-arm") {
    if (options.explode) {
      return options.resetNonce > 0
        ? `/labs/RobotArmExplorer.html?lang=en&explode=1&t=${options.resetNonce}`
        : "/labs/RobotArmExplorer.html?lang=en&explode=1";
    }
    if (options.resetNonce > 0) {
      return `/labs/RobotArmExplorer.html?lang=en&reset=1&t=${options.resetNonce}`;
    }
    return "/labs/RobotArmExplorer.html?lang=en";
  }

  if (lab.id === "logic-lab") {
    const base =
      options.logicMode === "quest"
        ? "/labs/logic-lab/index.html?quest=1"
        : "/labs/logic-lab/index.html";
    if (options.resetNonce > 0) {
      return `${base}${base.includes("?") ? "&" : "?"}t=${options.resetNonce}`;
    }
    return base;
  }

  // pcb-explorer
  if (options.resetNonce > 0) {
    return `/labs/PCBExplorer.html?lang=en&t=${options.resetNonce}`;
  }
  return "/labs/PCBExplorer.html?lang=en";
}

function LabWorkspaceContent() {
  const params = useParams<{ labId?: string }>();
  const searchParams = useSearchParams();
  const labIdParam = typeof params?.labId === "string" ? params.labId : "";
  const lab = getLabById(labIdParam);

  const initialQuest = searchParams?.get("mode") === "quest" || searchParams?.get("quest") === "1";

  const [explodeView, setExplodeView] = useState(false);
  const [logicMode, setLogicMode] = useState<"sandbox" | "quest">(
    initialQuest ? "quest" : "sandbox",
  );
  const [resetNonce, setResetNonce] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const workspaceRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  const labOpen = lab ? isLabOpenOnWeb(lab.id) : false;

  useEffect(() => {
    if (lab && labOpen) {
      trackInteraction("labs", "workspace_opened", { labId: lab.id });
    }
  }, [lab, labOpen]);

  const iframeSrc = useMemo(() => {
    if (!lab) return "";
    return buildLabIframeUrl(lab, {
      explode: explodeView,
      logicMode,
      resetNonce,
    });
  }, [explodeView, lab, logicMode, resetNonce]);

  // Readiness gate: a lab the readiness source does not open never loads its iframe.
  if (lab && !labOpen) {
    return (
      <DesktopShell>
        <ComingSoonPanel
          title={lab.title}
          body="This lab is not on Ohmie Desktop yet. It opens here once it has been checked."
          backHref="/labs"
          backLabel="Back to 3D Labs"
        />
      </DesktopShell>
    );
  }

  if (!lab) {
    return (
      <DesktopShell maxWidthClass="max-w-2xl">
        <div className="ohmie-card p-8 text-center">
          <h1 className="text-2xl font-black text-[var(--navy)]">Lab not found</h1>
          <p className="mt-2 text-sm font-semibold text-[var(--ink-mid)]">
            We couldn&apos;t find an interactive lab matching{" "}
            <code className="rounded bg-[var(--cream)] px-1.5 py-0.5 text-xs font-extrabold">
              {labIdParam || "(empty)"}
            </code>
            .
          </p>
          <div className="mt-6">
            <Link href="/labs" className="ohmie-btn-primary px-5 py-2.5 text-sm">
              ← Back to 3D Labs Hub
            </Link>
          </div>
        </div>
      </DesktopShell>
    );
  }

  const handleReset = () => {
    const nextNonce = Date.now();
    if (lab.id === "robot-arm") {
      setExplodeView(false);
    }
    setResetNonce(nextNonce);
    trackInteraction("labs", "reset_view", { labId: lab.id });
  };

  const handleToggleExplode = () => {
    const next = !explodeView;
    setExplodeView(next);
    trackInteraction("labs", "toggle_explode", { labId: lab.id, explode: next });
  };

  const handleSwitchLogicMode = (mode: "sandbox" | "quest") => {
    if (mode === logicMode) return;
    setLogicMode(mode);
    trackInteraction("labs", "switch_logic_mode", { labId: lab.id, mode });
  };

  const handleToggleFullscreen = async () => {
    trackInteraction("labs", "toggle_fullscreen", { labId: lab.id, next: !isFullscreen });
    try {
      if (!document.fullscreenElement) {
        await workspaceRef.current?.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore browser fullscreen restrictions.
    }
  };

  return (
    <div
      ref={workspaceRef}
      className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--base)] text-[var(--ink)]"
    >
      {/* Full-bleed Desktop Workspace Header */}
      <header className="flex min-h-15 shrink-0 flex-wrap items-center justify-between gap-3 border-b-2 border-[var(--stroke)] bg-[var(--card)] px-4 sm:px-6 py-2">
        {/* Left: Back to Labs + Lab Title */}
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/labs"
            onClick={() => trackInteraction("labs", "back_to_labs", { labId: lab.id })}
            className="ohmie-btn-outline px-3 py-1.5 text-xs shrink-0"
          >
            <span aria-hidden="true">←</span>
            <span>Back to Labs</span>
          </Link>

          <div className="h-6 w-px bg-[var(--stroke)] hidden sm:block" aria-hidden="true" />

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm sm:text-base font-black text-[var(--navy)]">
                {lab.title}
              </h1>
              <span
                className="hidden md:inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-black"
                style={{
                  background: lab.accentBg,
                  color: lab.accentText,
                }}
              >
                {lab.tags[0]}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Lab-Specific Toolbar Controls + Reset + Fullscreen */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Robot Arm Controls */}
          {lab.id === "robot-arm" && (
            <>
              <button
                type="button"
                aria-pressed={explodeView}
                onClick={handleToggleExplode}
                className={`px-3.5 py-1.5 text-xs ${
                  explodeView ? "ohmie-btn-primary" : "ohmie-btn-outline"
                }`}
              >
                {explodeView ? "Explode View: On" : "Explode View"}
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="ohmie-btn-outline px-3.5 py-1.5 text-xs"
              >
                Reset View
              </button>
            </>
          )}

          {/* Logic Lab Mode Switcher */}
          {lab.id === "logic-lab" && (
            <div
              role="group"
              aria-label="Logic Lab mode"
              className="inline-flex items-center rounded-xl border-2 border-[var(--stroke)] bg-[var(--cream)] p-0.5"
            >
              <button
                type="button"
                aria-pressed={logicMode === "sandbox"}
                onClick={() => handleSwitchLogicMode("sandbox")}
                className={`rounded-lg px-3 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                  logicMode === "sandbox"
                    ? "bg-[var(--electric)] text-white shadow-xs"
                    : "text-[var(--ink-mid)] hover:text-[var(--navy)]"
                }`}
              >
                Sandbox Mode
              </button>
              <button
                type="button"
                aria-pressed={logicMode === "quest"}
                onClick={() => handleSwitchLogicMode("quest")}
                className={`rounded-lg px-3 py-1 text-xs font-extrabold transition-colors cursor-pointer ${
                  logicMode === "quest"
                    ? "bg-[var(--amber)] text-[#14213D] shadow-xs"
                    : "text-[var(--ink-mid)] hover:text-[var(--navy)]"
                }`}
              >
                10-Level Quest Mode
              </button>
            </div>
          )}

          {/* Generic Reset for non-robot-arm labs (robot-arm already has Reset View above) */}
          {lab.id !== "robot-arm" && (
            <button
              type="button"
              onClick={handleReset}
              className="ohmie-btn-outline px-3.5 py-1.5 text-xs"
            >
              Reset
            </button>
          )}

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => void handleToggleFullscreen()}
            aria-pressed={isFullscreen}
            className="ohmie-btn-outline px-3.5 py-1.5 text-xs"
            title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {isFullscreen ? (
                <>
                  <polyline points="4 14 10 14 10 20" />
                  <polyline points="20 10 14 10 14 4" />
                  <line x1="14" y1="10" x2="21" y2="3" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </>
              ) : (
                <>
                  <polyline points="15 3 21 3 21 9" />
                  <polyline points="9 21 3 21 3 15" />
                  <line x1="21" y1="3" x2="14" y2="10" />
                  <line x1="3" y1="21" x2="10" y2="14" />
                </>
              )}
            </svg>
            <span className="hidden sm:inline">{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
          </button>
        </div>
      </header>

      {/* Full-bleed Interactive Lab Canvas */}
      <main className="relative flex-1 min-h-0 w-full">
        <LabIframeHost labId={lab.id} title={lab.title} src={iframeSrc} />
      </main>
    </div>
  );
}

export default function LabWorkspacePage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-screen items-center justify-center bg-[var(--base)]">
          <div className="h-10 w-10 rounded-2xl border-2 border-[var(--electric)] bg-[var(--electric-tint)] motion-safe:animate-pulse" />
        </div>
      }
    >
      <LabWorkspaceContent />
    </Suspense>
  );
}
