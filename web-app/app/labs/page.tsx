"use client";

import Link from "next/link";
import { LAB_REGISTRY, type LabId } from "@/components/labs/LabIframeHost";
import { OhmieAvatar } from "@/components/mascot/OhmieAvatar";
import { DesktopShell } from "@/components/shell/DesktopShell";
import { trackInteraction } from "@/lib/analytics/posthog";
import { COMING_SOON_LABEL, isLabOpenOnWeb } from "@/lib/readiness/webReadiness";

function LabPreviewIllustration({ labId }: { labId: LabId }) {
  if (labId === "pcb-explorer") {
    return (
      <svg viewBox="0 0 280 130" className="h-full w-full" aria-hidden="true">
        <rect x="26" y="18" width="228" height="94" rx="14" fill="#1D5E3A" stroke="#134229" strokeWidth="3" />
        <rect x="38" y="30" width="204" height="70" rx="8" fill="#237246" />
        {/* Copper traces */}
        <path d="M58 65 H112 M168 65 H216 M140 42 V50 M140 80 V92 M90 48 L112 58 M168 72 L196 84" stroke="#F4C150" strokeWidth="3" strokeLinecap="round" />
        {/* MCU chip */}
        <rect x="114" y="47" width="52" height="36" rx="6" fill="#1B2434" stroke="#E8E2D2" strokeWidth="2" />
        <circle cx="123" cy="56" r="2.5" fill="#2EA8E6" />
        {/* Vias & Pads */}
        <circle cx="58" cy="65" r="6" fill="#FFB020" stroke="#14213D" strokeWidth="2" />
        <circle cx="216" cy="65" r="6" fill="#58CC02" stroke="#14213D" strokeWidth="2" />
        <circle cx="196" cy="84" r="5" fill="#FFB020" stroke="#14213D" strokeWidth="2" />
        <rect x="64" y="80" width="22" height="10" rx="3" fill="#2EA8E6" />
      </svg>
    );
  }

  if (labId === "robot-arm") {
    return (
      <svg viewBox="0 0 280 130" className="h-full w-full" aria-hidden="true">
        {/* Workbench */}
        <rect x="30" y="102" width="220" height="12" rx="6" fill="#D8CEB8" />
        {/* Base */}
        <rect x="64" y="84" width="44" height="18" rx="5" fill="#14213D" />
        {/* Link 1 */}
        <path d="M86 84 L126 38" stroke="#2EA8E6" strokeWidth="14" strokeLinecap="round" />
        {/* Link 2 */}
        <path d="M126 38 L194 52" stroke="#14213D" strokeWidth="12" strokeLinecap="round" />
        {/* Wrist + Gripper */}
        <path d="M194 52 L212 72" stroke="#2EA8E6" strokeWidth="8" strokeLinecap="round" />
        <path d="M206 72 L222 72 M208 72 L204 86 M220 72 L224 86" stroke="#14213D" strokeWidth="3.5" strokeLinecap="round" />
        {/* Joints */}
        <circle cx="86" cy="84" r="10" fill="#FFB020" stroke="#14213D" strokeWidth="3" />
        <circle cx="126" cy="38" r="10" fill="#FFB020" stroke="#14213D" strokeWidth="3" />
        <circle cx="194" cy="52" r="8" fill="#58CC02" stroke="#14213D" strokeWidth="3" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 280 130" className="h-full w-full" aria-hidden="true">
      {/* Inputs */}
      <rect x="30" y="34" width="38" height="24" rx="7" fill="#58CC02" stroke="#2F7A00" strokeWidth="2.5" />
      <text x="49" y="51" textAnchor="middle" fill="#FFFFFF" fontSize="13" fontWeight="900">1</text>
      <rect x="30" y="72" width="38" height="24" rx="7" fill="#FFFFFF" stroke="#E8E2D2" strokeWidth="2.5" />
      <text x="49" y="89" textAnchor="middle" fill="#14213D" fontSize="13" fontWeight="900">0</text>
      {/* Wires */}
      <path d="M68 46 H108 M68 84 H108 M168 65 H210" stroke="#2EA8E6" strokeWidth="4" strokeLinecap="round" />
      {/* Gate body */}
      <path d="M108 34 H138 A31 31 0 0 1 138 96 H108 Z" fill="#14213D" stroke="#2EA8E6" strokeWidth="3" />
      <text x="134" y="70" textAnchor="middle" fill="#FFFFFF" fontSize="12" fontWeight="900">XOR</text>
      {/* Output LED */}
      <circle cx="226" cy="65" r="17" fill="#FFF4DC" stroke="#FFB020" strokeWidth="3" />
      <circle cx="226" cy="65" r="9" fill="#FFB020" />
    </svg>
  );
}

export default function LabsHubPage() {
  return (
    <DesktopShell>
      <div className="space-y-6">
        {/* Hero Header */}
        <section className="ohmie-card overflow-hidden p-5 sm:p-6 bg-gradient-to-br from-[var(--card)] via-[var(--card)] to-[var(--cream)]">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border-2 border-[var(--stroke)] bg-[var(--electric-tint)]">
                <OhmieAvatar mood="thumbsup" size={54} alt="Ohmie mascot" />
              </div>
              <div>
                <span className="inline-flex items-center rounded-full border border-[var(--electric)] bg-[var(--electric-tint)] px-3 py-0.5 text-xs font-black uppercase tracking-wider text-[var(--electric-dk)]">
                  Interactive 3D Labs Hub
                </span>
                <h1 className="mt-1.5 text-2xl sm:text-3xl font-black tracking-tight text-[var(--navy)]">
                  Hands-on engineering workbenches
                </h1>
                <p className="mt-1.5 max-w-2xl text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
                  Explore full-screen Three.js hardware models and interactive circuit sandboxes built for wide desktop displays — inspect real PCB layers, explode a 6-axis robot arm, or complete 10 digital logic quests.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 md:flex-col md:items-end shrink-0">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--stroke)] bg-[var(--card)] px-3 py-1 text-xs font-extrabold text-[var(--navy)]">
                <span className="h-2 w-2 rounded-full bg-[var(--leaf)]" aria-hidden="true" />
                3 Live Desktop Labs
              </span>
              <span className="text-xs font-bold text-[var(--ink-soft)]">
                WebGL 2 · Fullscreen Ready
              </span>
            </div>
          </div>
        </section>

        {/* Labs Gallery Grid */}
        <section aria-label="Available interactive labs" className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
          {LAB_REGISTRY.map((lab) => (
            <article
              key={lab.id}
              className="ohmie-card flex flex-col h-full overflow-hidden transition-transform duration-150 hover:-translate-y-0.5"
            >
              {/* Visual Preview Banner */}
              <div
                className="relative h-36 w-full shrink-0 border-b-2 border-[var(--stroke)] p-3.5 flex items-center justify-center"
                style={{ background: lab.accentBg }}
              >
                <LabPreviewIllustration labId={lab.id} />
              </div>

              {/* Body */}
              <div className="flex-1 flex flex-col p-5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {lab.tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center rounded-full border border-[var(--stroke)] bg-[var(--cream)] px-2.5 py-0.5 text-[11px] font-extrabold text-[var(--ink-mid)]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>

                <h2 className="mt-2.5 text-xl font-black tracking-tight text-[var(--navy)]">
                  {lab.title}
                </h2>
                <p className="mt-1 text-sm font-bold text-[var(--ink)] leading-snug">
                  {lab.tagline}
                </p>
                <p className="mt-1.5 text-xs sm:text-sm font-semibold text-[var(--ink-mid)] leading-relaxed">
                  {lab.description}
                </p>

                {/* Mode Highlights */}
                <div className="mt-auto pt-4">
                  <div className="pt-3.5 border-t border-[var(--stroke)]">
                    <div className="text-[11px] font-black uppercase tracking-wider text-[var(--ink-soft)]">
                      Included Modes
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {lab.modes.map((mode) => (
                        <span
                          key={mode}
                          className="inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-extrabold"
                          style={{
                            background: lab.accentBg,
                            color: lab.accentText,
                          }}
                        >
                          {mode}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Footer Launch CTA (readiness-gated: closed labs are a disabled Coming soon button) */}
              <div className="mt-auto px-5 pb-5 pt-1 flex flex-col gap-2 lg:min-h-[96px]">
                {isLabOpenOnWeb(lab.id) ? (
                  <>
                    <Link
                      href={`/labs/${lab.id}`}
                      onClick={() => trackInteraction("labs", "launch_from_hub", { labId: lab.id })}
                      className="ohmie-btn-primary w-full py-3 px-4 text-sm"
                    >
                      <span>Launch {lab.title}</span>
                      <span aria-hidden="true">→</span>
                    </Link>

                    {lab.id === "logic-lab" && (
                      <Link
                        href="/labs/logic-lab?mode=quest"
                        onClick={() =>
                          trackInteraction("labs", "launch_logic_quest_from_hub", { labId: lab.id })
                        }
                        className="ohmie-btn-outline w-full py-2 px-4 text-xs"
                      >
                        Jump straight to 10-Level Quest Mode
                      </Link>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    aria-disabled="true"
                    aria-label={`${lab.title}. ${COMING_SOON_LABEL}`}
                    data-readiness="coming-soon"
                    onClick={(event) => event.preventDefault()}
                    className="w-full rounded-xl border-2 border-dashed border-[var(--stroke)] bg-[var(--cream)] py-3 px-4 text-sm font-extrabold text-[var(--ink-mid)] cursor-not-allowed"
                  >
                    {COMING_SOON_LABEL}
                  </button>
                )}
              </div>
            </article>
          ))}
        </section>
      </div>
    </DesktopShell>
  );
}
