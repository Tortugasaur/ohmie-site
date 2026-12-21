"use client";

// Screen 1 (Sheet A v4.2 Row 1): Student Ohmie (Classic v7 still) reads in a dark blanket fort beside the all-in-one
// fort lamp: tapered shade, straight stem, base with a sealed battery bay and a recessed rocker. No circuit, no
// diagram, no quiz. The rocker is a real HTML switch laid over the art. FortArt is also the restored book-light
// vignette on Screen 5.

import { IL5 } from "@/lib/lesson/instantLoop5/contract";
import { Rocker, Stage, at } from "./art";

export const FORT_W = 800;
export const FORT_H = 620;
/** The lamp's rocker and the point Continue magnifies into (Screen 2 opens on the same lamp). */
export const FORT_ROCKER = { x: 606, y: 482 };
export const FORT_LAMP_FOCUS = { x: 566, y: 400 };
/** The fort walls, valance and floor run past the frame so a letterboxed stage shows drape, not bars. */
const BLEED = 640;

const STUDENT_SRC = "/lesson/instant-loop/student-ohmie-rest-scene.png";

/** The fort drawing. `lit`: the lamp glows and the book is bright. `on`: the rocker's position. */
export function FortArt({ lit, on = lit }: { lit: boolean; on?: boolean }) {
  return (
    <>
      <defs>
        <linearGradient id="il-fort-wall" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={FORT_H}>
          <stop offset="0%" stopColor="#1E2742" />
          <stop offset="100%" stopColor="#33416A" />
        </linearGradient>
        <radialGradient id="il-fort-light" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#FFF3C9" stopOpacity="0.95" />
          <stop offset="38%" stopColor="#F7E2A6" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#F2D891" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="il-shade-lit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFE9A6" />
          <stop offset="100%" stopColor="#F7C552" />
        </linearGradient>
        <linearGradient id="il-cone" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFF0BE" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#FFF0BE" stopOpacity="0" />
        </linearGradient>
        {/* Reading light: a beam from the shade's book side and a warm pool on the open pages. */}
        <linearGradient id="il-beam" gradientUnits="userSpaceOnUse" x1="520" y1="356" x2="262" y2="470">
          <stop offset="0%" stopColor="#FFF0BE" stopOpacity="0.5" />
          <stop offset="100%" stopColor="#FFF0BE" stopOpacity="0.16" />
        </linearGradient>
        {/* CSS brightness(0.6) saturate(0.75) as an SVG filter */}
        <filter id="il-student-dim" colorInterpolationFilters="sRGB">
          <feColorMatrix type="saturate" values="0.75" />
          <feComponentTransfer>
            <feFuncR type="linear" slope="0.6" />
            <feFuncG type="linear" slope="0.6" />
            <feFuncB type="linear" slope="0.6" />
          </feComponentTransfer>
        </filter>
        <filter id="il-beam-soft" x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="7" />
        </filter>
        <radialGradient id="il-book-light" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#FFF6D6" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#FFF6D6" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Fort: draped blanket walls, valance and floor */}
      <rect x={-BLEED} y={-BLEED} width={FORT_W + 2 * BLEED} height={FORT_H + 2 * BLEED} fill="url(#il-fort-wall)" />
      {[-380, -270, -160, -50, 60, 150, 250, 360, 470, 580, 690, 800, 910, 1020, 1130].map((x, i) => (
        <path key={x} d={`M ${x} 48 C ${x - 14} 200 ${x + 12} 330 ${x - 6} 452`} stroke="#18203A" strokeOpacity={0.45 + (i % 2) * 0.15} strokeWidth={10} fill="none" />
      ))}
      <path
        d={`M ${-BLEED} ${-BLEED} H ${FORT_W + BLEED} V 46 ${Array.from({ length: (FORT_W + 2 * BLEED) / 80 }, (_, i) => `Q ${FORT_W + BLEED - i * 80 - 40} 78 ${FORT_W + BLEED - (i + 1) * 80} 46`).join(" ")} Z`}
        fill="#2C3860"
        stroke="#1A2240"
        strokeWidth={2}
      />
      <rect x={-BLEED} y={448} width={FORT_W + 2 * BLEED} height={FORT_H - 448} fill="#3E4766" />
      <path d={`M ${-BLEED} 448 H ${FORT_W + BLEED}`} stroke="#28304B" strokeWidth={3} />
      <rect x={-BLEED} y={575} width={FORT_W + 2 * BLEED} height={45 + BLEED} fill="#252C45" />

      {/* Warm light, only when lit */}
      <g className="il-fade" opacity={lit ? 1 : 0}>
        <ellipse cx={566} cy={347} rx={496} ry={384} fill="url(#il-fort-light)" />
        <path d="M 512 352 L 622 352 L 760 575 L 370 575 Z" fill="url(#il-cone)" opacity={0.6} />
        <rect x={-BLEED} y={448} width={FORT_W + 2 * BLEED} height={127} fill="#EADCB8" opacity={0.55} />
      </g>

      {/* Armchair */}
      <g className="il-fade-fill">
        <rect x={140} y={300} width={232} height={210} rx={46} fill={lit ? "#9B4F45" : "#6C3D45"} />
        <rect x={124} y={392} width={60} height={120} rx={24} fill={lit ? "#8A443B" : "#5E343D"} />
        <rect x={328} y={392} width={60} height={120} rx={24} fill={lit ? "#8A443B" : "#5E343D"} />
        <rect x={168} y={470} width={176} height={44} rx={16} fill={lit ? "#A65A4F" : "#73424A"} />
      </g>

      <path className="il-fade" opacity={lit ? 1 : 0} d="M 482 354 L 548 358 L 336 478 L 186 468 Z" fill="url(#il-beam)" filter="url(#il-beam-soft)" />

      {/* Student Ohmie, Classic v7 still. The unlit look is a dimmed copy (SVG filter, so transparent pixels stay
          transparent; a CSS filter on <image> can paint a dark box) that fades out when the lamp lights. */}
      <image href={STUDENT_SRC} x={170} y={268} width={172} height={194} preserveAspectRatio="xMidYMid meet" className="il-student" />
      <image
        href={STUDENT_SRC}
        x={170}
        y={268}
        width={172}
        height={194}
        preserveAspectRatio="xMidYMid meet"
        className="il-student-dim il-fade"
        opacity={lit ? 0 : 1}
        filter="url(#il-student-dim)"
      />

      {/* Open book held in front */}
      <g transform="translate(256 448)">
        <path d="M -78 -30 L -4 -22 L -4 26 L -78 18 Z" fill={lit ? "#7A2E2A" : "#4B2A34"} />
        <path d="M 78 -30 L 4 -22 L 4 26 L 78 18 Z" fill={lit ? "#7A2E2A" : "#4B2A34"} />
        <path d="M -72 -26 L -2 -18 L -2 22 L -72 14 Z" fill={lit ? "#FFFDF5" : "#8C93A8"} className="il-fade-fill" />
        <path d="M 72 -26 L 2 -18 L 2 22 L 72 14 Z" fill={lit ? "#FFFDF5" : "#8C93A8"} className="il-fade-fill" />
        {[-12, -4, 4, 12].map((y) => (
          <g key={y} stroke={lit ? "#3C3C3C" : "#5B6178"} strokeWidth={1.6}>
            <line x1={-62} y1={y - 4} x2={-12} y2={y + 2} />
            <line x1={12} y1={y + 2} x2={62} y2={y - 4} />
          </g>
        ))}
        <line x1={0} y1={-20} x2={0} y2={24} stroke="#3A1E1E" strokeWidth={2} />
        <ellipse className="il-fade" opacity={lit ? 1 : 0} cx={0} cy={-2} rx={100} ry={48} fill="url(#il-book-light)" />
      </g>

      {/* Fort lamp: tapered shade, straight stem, base with sealed battery bay and rocker */}
      <ellipse cx={566} cy={530} rx={118} ry={12} fill="#141A2E" opacity={0.5} />
      <rect x={558} y={356} width={16} height={104} rx={4} fill={lit ? "#B8B2A6" : "#7E7B78"} stroke="#3F3D3A" strokeWidth={2} />
      <rect x={548} y={346} width={36} height={16} rx={5} fill={lit ? "#9F9A90" : "#6A6764"} stroke="#3F3D3A" strokeWidth={2} />
      <path
        d="M 474 524 L 488 470 Q 492 456 506 456 L 626 456 Q 640 456 644 470 L 658 524 Z"
        fill={lit ? "#7A766F" : "#56534F"}
        stroke="#2E2C2A"
        strokeWidth={3}
        strokeLinejoin="round"
      />
      {/* Sealed battery bay: a closed panel, no screws or opening */}
      <rect x={500} y={470} width={64} height={38} rx={9} fill={lit ? "#68645E" : "#4A4744"} stroke="#2E2C2A" strokeWidth={2} />
      <Rocker x={FORT_ROCKER.x} y={FORT_ROCKER.y} scale={1} on={on} muted={!lit} />
      <path
        d="M 520 240 L 612 240 Q 620 240 622 248 L 660 346 Q 662 356 650 356 L 482 356 Q 470 356 472 346 L 510 248 Q 512 240 520 240 Z"
        fill={lit ? "url(#il-shade-lit)" : "#7C7A76"}
        stroke={lit ? "#C98E1E" : "#3F3D3A"}
        strokeWidth={3}
        strokeLinejoin="round"
        className="il-fade-fill"
      />
      <path d="M 472 352 Q 566 368 662 352" fill="none" stroke={lit ? "#E7B547" : "#4A4845"} strokeWidth={3} />
    </>
  );
}

export function FortScene({ on, onToggle, zooming }: { on: boolean; onToggle: () => void; zooming: boolean }) {
  const origin = `${(FORT_LAMP_FOCUS.x / FORT_W) * 100}% ${(FORT_LAMP_FOCUS.y / FORT_H) * 100}%`;
  return (
    <Stage
      width={FORT_W}
      height={FORT_H}
      label={on ? IL5["il5.s1.sceneAriaLit"] : IL5["il5.s1.sceneAriaOff"]}
      className={`il-fort ${zooming ? "il-zooming" : ""}`}
      style={{ transformOrigin: origin }}
      overlay={
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={IL5["il5.s1.switchAria"]}
          className="il-hit il-hit-rocker"
          data-control="switch"
          style={at(FORT_ROCKER.x, FORT_ROCKER.y, FORT_W, FORT_H, 70, 52)}
          onClick={onToggle}
        />
      }
    >
      <FortArt lit={on} />
    </Stage>
  );
}
