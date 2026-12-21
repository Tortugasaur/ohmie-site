"use client";

// The blanket fort entrance on opening night: dark on Screen 1 (the beacon's switch is the one control), relit after
// the Screen 5 rescue. One 880 x 560 drawing; the stacked stage crops it, so everything that matters sits in the
// middle 520 px. Student Ohmie is the only face: the arriving friends are faceless back-view shapes (Darren's
// proposal, waiting on Luigi's sign-off). Also the two-lamp tease for Section 2.

import type { KeyboardEvent } from "react";
import { L5 } from "@/lib/lesson/openingNight5/contract";

const STUDENT = "/lesson/instant-loop/student-ohmie-rest-scene.png";

export function FortEntrance({ lit, switchOn, onSwitch, label, switchLabel }: { lit: boolean; switchOn: boolean; onSwitch?: () => void; label: string; switchLabel: string }) {
  const key = (e: KeyboardEvent<SVGGElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSwitch?.();
    }
  };
  const friend = (x: number, y: number, s: number, carry: "pillow" | "book" | "blanket") => (
    <g transform={`translate(${x} ${y}) scale(${s})`} className="on5-friend">
      <path d="M-26 96C-30 50-22 22 0 22s30 28 26 74Z" />
      <circle cy={4} r={19} />
      {carry === "pillow" ? <rect x={14} y={40} width={30} height={22} rx={8} className="on5-carry" /> : carry === "book" ? <rect x={-40} y={46} width={22} height={28} rx={3} className="on5-carry" /> : <path d="M-30 30q30 -14 60 0v16q-30 -12 -60 0Z" className="on5-carry" />}
    </g>
  );
  return (
    <svg className="on5-svg on5-fort" viewBox="0 0 880 560" preserveAspectRatio="xMidYMid slice" role="group" aria-label={label} data-stage="fort" data-lit={lit ? "true" : "false"}>
      <rect width={880} height={560} className="on5-night" />
      {/* The scene sits 36 units up, so the crate and the beacon clear the Inspect button along the bottom. */}
      <g aria-hidden="true" transform="translate(0 -36)">
        {[[210, 96], [300, 70], [470, 84], [600, 66], [660, 114], [250, 146]].map(([x, y], i) => (
          <circle key={i} cx={x} cy={y} r={2} className="on5-star" />
        ))}
        {/* The fort: a blanket over a line, with the flap pulled open. */}
        <path d="M150 470L440 96L730 470Z" className="on5-blanket" />
        <path d="M150 470L440 96L400 470Z" className="on5-blanket-side" />
        <path d="M352 470L440 214L528 470Z" className="on5-flap" />
        <path d="M190 150Q440 210 690 150" className="on5-string" />
        {[250, 315, 380, 440, 500, 565, 630].map((x, i) => (
          <circle key={x} cx={x} cy={164 + 22 * Math.sin((Math.PI * (i + 1)) / 8)} r={6} className="on5-bulb" />
        ))}
        <rect x={0} y={470} width={880} height={130} className="on5-floor" />
        <image href={STUDENT} x={286} y={356} width={104} height={104} className="on5-student" />
        {friend(590, 418, 1, "pillow")}
        {friend(650, 436, 0.86, "book")}
        {friend(536, 444, 0.78, "blanket")}
        {/* The entrance beacon on its crate. */}
        <rect x={398} y={478} width={132} height={58} rx={6} className="on5-crate" />
        <rect x={470} y={452} width={52} height={26} rx={4} className="on5-mini-board" />
        <line x1={496} y1={452} x2={496} y2={436} className="on5-leg" />
        {lit ? Array.from({ length: 8 }, (_, i) => <line key={i} x1={496} y1={404} x2={496} y2={392} transform={`rotate(${i * 45 + 22.5} 496 424)`} className="on5-ray" />) : null}
        <circle cx={496} cy={424} r={13} className="on5-led-dome" data-led={lit ? "lit" : "dark"} />
        {lit ? <circle cx={496} cy={424} r={6} className="on5-led-core" /> : null}
        {lit ? <circle cx={496} cy={424} r={120} className="on5-glow" /> : null}
      </g>
      {onSwitch ? (
        <g transform="translate(0 -36)" className="on5-hit" data-control="switch" role="switch" aria-checked={switchOn} aria-label={switchLabel} tabIndex={0} onClick={onSwitch} onKeyDown={key}>
          <rect x={402} y={424} width={56} height={56} rx={10} className="on5-hit-box" />
          <g transform="translate(430 452)" className="on5-rocker" data-on={switchOn ? "true" : "false"}>
            <rect x={-22} y={-15} width={44} height={30} rx={7} />
            <rect x={switchOn ? 0 : -20} y={-13} width={20} height={26} rx={5} className="on5-rocker-key" />
            <text x={-10} y={4} textAnchor="middle" className="on5-label">
              O
            </text>
            <text x={10} y={4} textAnchor="middle" className="on5-label">
              I
            </text>
            <title>{switchOn ? L5["l5.canvas.switchOn"] : L5["l5.canvas.switchOff"]}</title>
          </g>
          <rect x={399} y={421} width={62} height={62} rx={12} className="on5-ring" />
        </g>
      ) : null}
    </svg>
  );
}

/** Two complete lamp loops side by side, one bright and one dim. The cell holders are closed, so the cause stays
 * open for Section 2. Bright and dim read by their word labels, ray count, ray length and filament weight, not by colour. */
export function TwoLampTease() {
  const lamp = (x: number, bright: boolean) => (
    <g transform={`translate(${x} 0)`} data-lamp={bright ? "bright" : "dim"} role="img" aria-label={bright ? L5["l5.s5.teaserBrightAria"] : L5["l5.s5.teaserDimAria"]}>
      <text x={42} y={38} textAnchor="middle" className="on5-tease-label">
        {bright ? L5["l5.s5.teaserBrightLabel"] : L5["l5.s5.teaserDimLabel"]}
      </text>
      <rect x={10} y={84} width={54} height={26} rx={6} className="on5-cell" />
      <text x={37} y={101} textAnchor="middle" className="on5-label">
        {L5["l5.canvas.cellGlyph"]}
      </text>
      <text x={16} y={81} textAnchor="middle" className="on5-label">
        {L5["l5.canvas.symbolPlus"]}
      </text>
      <text x={58} y={81} textAnchor="middle" className="on5-label">
        {L5["l5.canvas.symbolMinus"]}
      </text>
      <path d="M10 97H4V66H40M68 66H110V61M122 61V66H140V97H64" className="on5-tease-wire" />
      <rect x={40} y={60} width={28} height={12} rx={3} className="on5-rocker-key" />
      <g transform="translate(116 40)">
        {Array.from({ length: bright ? 12 : 4 }, (_, i) => {
          const n = bright ? 12 : 4;
          const len = bright ? (i % 2 ? 12 : 18) : 7;
          return <line key={i} x1={0} y1={-17} x2={0} y2={-17 - len} transform={`rotate(${(i * 360) / n + (bright ? 0 : 45)})`} className="on5-ray" data-ray="true" />;
        })}
        <circle r={13} className="on5-lamp-glass" data-bright={bright ? "true" : "false"} />
        <path d="M-6 6L-3 -4L0 4L3 -4L6 6" className="on5-filament" strokeWidth={bright ? 3 : 1.5} />
        <rect x={-6} y={13} width={12} height={8} className="on5-lamp-base" />
      </g>
    </g>
  );
  return (
    <svg className="on5-tease" viewBox="0 0 300 116" width={300} height={116} role="group" aria-label={L5["l5.s5.teaserCompareAria"]} data-tease="true">
      {lamp(4, true)}
      {lamp(154, false)}
    </svg>
  );
}
