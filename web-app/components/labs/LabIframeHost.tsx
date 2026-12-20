"use client";

import { useEffect, useState } from "react";
import { trackInteraction } from "@/lib/analytics/posthog";

export type LabId = "pcb-explorer" | "robot-arm" | "logic-lab";

export interface LabDefinition {
  id: LabId;
  title: string;
  tagline: string;
  description: string;
  defaultUrl: string;
  tags: readonly string[];
  modes: readonly string[];
  accentBg: string;
  accentBorder: string;
  accentText: string;
}

export const LAB_REGISTRY: readonly LabDefinition[] = [
  {
    id: "pcb-explorer",
    title: "3D PCB Explorer",
    tagline: "Inspect a 4-layer circuit board from copper planes to signal vias.",
    description:
      "Orbit, zoom, and peel apart a real 4-layer microcontroller PCB. Tap components, inspect power & ground planes, and trace live current paths from USB VBUS to the LED.",
    defaultUrl: "/labs/PCBExplorer.html?lang=en",
    tags: ["Three.js", "Hardware", "Interactive"],
    modes: ["Explore Hotspots", "4-Layer Stack", "Signal Flow"],
    accentBg: "var(--leaf-tint)",
    accentBorder: "var(--leaf)",
    accentText: "var(--leaf-text)",
  },
  {
    id: "robot-arm",
    title: "3D Robot Arm Explorer",
    tagline: "Dissect a 6-axis industrial robot arm down to motors and encoders.",
    description:
      "Manipulate a 3D UR-style robotic arm on a workbench. Toggle Explode View to inspect brushless motors, gearboxes, joint control boards, and internal cable routing.",
    defaultUrl: "/labs/RobotArmExplorer.html?lang=en",
    tags: ["Three.js", "Robotics", "Explode View"],
    modes: ["Orbit Workbench", "Explode View", "Joint Inspection"],
    accentBg: "var(--electric-tint)",
    accentBorder: "var(--electric)",
    accentText: "var(--electric-dk)",
  },
  {
    id: "logic-lab",
    title: "Ohmie Logic Lab",
    tagline: "Wire digital logic gates in freeform Sandbox or 10-Level Quest Mode.",
    description:
      "Build live digital circuits with switches, AND/OR/NOT/XOR gates, and LED outputs. Switch seamlessly between open Sandbox Mode and guided 10-Level Quest challenges.",
    defaultUrl: "/labs/logic-lab/index.html",
    tags: ["Digital Logic", "Sandbox", "10-Level Quest"],
    modes: ["Sandbox Mode", "10-Level Quest Mode"],
    accentBg: "var(--amber-tint)",
    accentBorder: "var(--amber)",
    accentText: "var(--amber-text)",
  },
] as const;

export function getLabById(labId: string): LabDefinition | undefined {
  return LAB_REGISTRY.find((lab) => lab.id === labId);
}

export interface LabIframeHostProps {
  labId: LabId;
  title: string;
  src: string;
  className?: string;
}

export function LabIframeHost({
  labId,
  title,
  src,
  className = "",
}: LabIframeHostProps) {
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    setStatus("loading");
  }, [src, retryCount]);

  const effectiveSrc =
    retryCount > 0
      ? `${src}${src.includes("?") ? "&" : "?"}retry=${retryCount}`
      : src;

  const handleLoad = () => {
    setStatus("ready");
    trackInteraction("labs", "iframe_loaded", { labId });
  };

  const handleError = () => {
    setStatus("error");
    trackInteraction("labs", "iframe_error", { labId });
  };

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[var(--base)] ${className}`}>
      {/* Loading Skeleton */}
      {status === "loading" && (
        <div
          role="status"
          aria-live="polite"
          aria-label={`Loading ${title}`}
          className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 bg-[var(--base)] p-6 text-center"
        >
          <div className="h-12 w-12 rounded-2xl border-2 border-[var(--electric)] bg-[var(--electric-tint)] flex items-center justify-center motion-safe:animate-pulse">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="var(--electric-dk)"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
              <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
              <line x1="12" y1="22.08" x2="12" y2="12" />
            </svg>
          </div>
          <div>
            <div className="text-base font-black text-[var(--navy)]">
              Loading {title}…
            </div>
            <p className="mt-1 text-xs font-bold text-[var(--ink-mid)]">
              Initializing interactive WebGL / lab canvas
            </p>
          </div>
          <div className="w-64 max-w-full space-y-2 pt-2">
            <div className="h-2.5 w-full rounded-full bg-[var(--cream-deep)] motion-safe:animate-pulse" />
            <div className="mx-auto h-2.5 w-2/3 rounded-full bg-[var(--cream-deep)] motion-safe:animate-pulse" />
          </div>
        </div>
      )}

      {/* Error Fallback */}
      {status === "error" && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[var(--base)] p-6 text-center"
        >
          <div className="ohmie-card max-w-md p-6">
            <div className="text-lg font-black text-[var(--navy)]">
              Could not load {title}
            </div>
            <p className="mt-2 text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
              The interactive lab bundle did not respond. Check that your browser supports WebGL 2 and try reloading the lab.
            </p>
            <button
              type="button"
              onClick={() => {
                trackInteraction("labs", "iframe_retry", { labId });
                setRetryCount((c) => c + 1);
              }}
              className="ohmie-btn-primary mt-5 px-5 py-2.5 text-sm"
            >
              Reload Lab
            </button>
          </div>
        </div>
      )}

      <iframe
        key={effectiveSrc}
        src={effectiveSrc}
        title={title}
        allow="fullscreen; pointer-lock"
        allowFullScreen
        onLoad={handleLoad}
        onError={handleError}
        className={`h-full w-full border-0 transition-opacity duration-200 ${
          status === "ready" ? "opacity-100" : "opacity-0"
        }`}
      />
    </div>
  );
}
