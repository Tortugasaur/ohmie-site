// Instant Loop v4 wire geometry, shared by the art layers and pinned by geometry.test.ts. Every track is listed in
// electron order (− to +), so a positive drift moves electrons from supply − through the switch and the bulb to +.

import type { ClipId } from "./bench";
import type { Pt } from "./path";

/** Card 2 cutaway (LampCutaway, 600 × 612): two AA cells in series, + to bulb left contact, right contact to switch. */
export const LAMP = {
  pivot: { x: 372, y: 446 },
  contact: { x: 448, y: 446 },
  rocker: { x: 410, y: 512 },
  /** Battery − (bottom cell, right end) → bottom run → switch contact. */
  toSwitch: [
    { x: 258, y: 502 },
    { x: 300, y: 502 },
    { x: 300, y: 554 },
    { x: 484, y: 554 },
    { x: 484, y: 446 },
    { x: 448, y: 446 },
  ] as Pt[],
  /** Switch pivot → right stem → bulb right contact. */
  toBulb: [
    { x: 372, y: 446 },
    { x: 320, y: 446 },
    { x: 320, y: 230 },
  ] as Pt[],
  /** Bulb left contact → left stem → battery + (top cell, right end). */
  toPlus: [
    { x: 280, y: 230 },
    { x: 280, y: 460 },
    { x: 254, y: 460 },
  ] as Pt[],
} as const;

export const LAMP_TRACKS: Pt[][] = [LAMP.toSwitch, LAMP.toBulb, LAMP.toPlus];

/** Cards 3-8 bench (SupplyBench, 640 × 450): supply − → switch → bulb → supply +. */
export const BENCH = {
  pivot: { x: 540, y: 262 },
  switchContact: { x: 540, y: 178 },
  switchCenter: { x: 540, y: 220 },
  bladeLength: 84,
  supplyMinus: { x: 196, y: 318 },
  supplyPlus: { x: 196, y: 252 },
  bulbRight: { x: 340, y: 106 },
  bulbLeft: { x: 300, y: 106 },
  /** Supply − → bottom run → switch pivot. */
  toSwitch: [
    { x: 196, y: 318 },
    { x: 250, y: 318 },
    { x: 250, y: 400 },
    { x: 540, y: 400 },
    { x: 540, y: 262 },
  ] as Pt[],
  /** Switch contact → top run → bulb right contact. */
  toBulb: [
    { x: 540, y: 178 },
    { x: 540, y: 120 },
    { x: 340, y: 120 },
    { x: 340, y: 106 },
  ] as Pt[],
  /** Bulb left contact → left run → supply +. */
  toPlus: [
    { x: 300, y: 106 },
    { x: 300, y: 120 },
    { x: 250, y: 120 },
    { x: 250, y: 252 },
    { x: 196, y: 252 },
  ] as Pt[],
} as const;

export const BENCH_TRACKS: Pt[][] = [BENCH.toSwitch, BENCH.toBulb, BENCH.toPlus];

/** Six clips on the bench wire, each centered on its track. */
export const CLIP_POINTS: Record<ClipId, Pt & { vertical: boolean }> = {
  supplyPlus: { x: 222, y: 252, vertical: false },
  lampIn: { x: 274, y: 120, vertical: false },
  lampOut: { x: 368, y: 120, vertical: false },
  switchBulb: { x: 540, y: 150, vertical: true },
  switchSupply: { x: 540, y: 330, vertical: true },
  supplyMinus: { x: 222, y: 318, vertical: false },
};

/** Half the copper missing at an open clip, along the wire (no electron is drawn inside). */
export const CLIP_GAP = 11;
