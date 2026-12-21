// Leo's v4.1 Instant Loop copy (item 564, Luigi approval Dec 21) ships verbatim: every key in the four approved JSONs
// under ./source matches contract.ts exactly, nothing else is in the contract, and the card questions use the
// contract's stems, options and correct answers.
import { describe, expect, it } from "vitest";
import astra from "./source/instant_loop_astra_recheck_v4_1.json";
import canvas from "./source/instant_loop_v4_1_canvas_addendum.json";
import supplement from "./source/instant_loop_v4_1_w1_w6_supplement.json";
import sheetBC from "./source/instant_loop_sheetbc_3keys.json";
import finalCopy from "./source/instant_loop_v4_1_final_copy_resolution.json";
import conditional from "./source/instant_loop_1e5820d_conditional_supplement_v2.json";
import { IL } from "./contract";
import { CARDS, CARRIED, type DiscoveryCard } from "./lesson";

interface Piece {
  id: string;
  new: string;
}
interface Question {
  id: string;
  stem: string;
  options: string[];
  correctIndex: number;
}
interface Source {
  lessons: Array<{ pieces: Piece[]; questions?: Question[] }>;
}

const SOURCES = [astra, canvas, supplement, sheetBC] as unknown as Source[];
// Leo's 1e5820d overlays apply last and replace a base key when they share an id.
const OVERLAYS = [finalCopy, conditional] as unknown as Source[];
const overlayPieces = OVERLAYS.flatMap((source) => source.lessons.flatMap((lesson) => lesson.pieces));
const overlayIds = new Set(overlayPieces.map((piece) => piece.id));
const basePieces = SOURCES.flatMap((source) => source.lessons.flatMap((lesson) => lesson.pieces));
const pieces = [...basePieces.filter((piece) => !overlayIds.has(piece.id)), ...overlayPieces];
const questions = SOURCES.flatMap((source) => source.lessons.flatMap((lesson) => lesson.questions ?? []));
const contract = IL as Record<string, string>;

describe("Instant Loop v4.1 copy contract", () => {
  it("carries every approved key verbatim", () => {
    for (const piece of pieces) expect(contract[piece.id], piece.id).toBe(piece.new);
  });

  it("has no key the approved JSONs do not carry", () => {
    const ids = new Set(pieces.map((piece) => piece.id));
    expect(Object.keys(contract).filter((key) => !ids.has(key))).toEqual([]);
    expect(Object.keys(contract)).toHaveLength(ids.size);
  });

  it("has no conflicting duplicates across the four base JSONs or within the overlays", () => {
    for (const group of [basePieces, overlayPieces]) {
      const seen = new Map<string, string>();
      for (const piece of group) {
        if (seen.has(piece.id)) expect(piece.new, piece.id).toBe(seen.get(piece.id));
        seen.set(piece.id, piece.new);
      }
    }
  });

  it("applies the overlays over the base keys they replace", () => {
    expect(overlayPieces.length).toBe(35);
    for (const piece of overlayPieces) expect(contract[piece.id], piece.id).toBe(piece.new);
  });

  it("keeps base duplicates consistent", () => {
    const seen = new Map<string, string>();
    for (const piece of basePieces) {
      if (seen.has(piece.id)) expect(piece.new, piece.id).toBe(seen.get(piece.id));
      seen.set(piece.id, piece.new);
    }
  });

  it("ships no placeholder or designer annotation", () => {
    const allowed = new Set(["{pct}", "{V}", "{state}", "{name}", "{title}"]);
    const strings = [...Object.values(contract), ...Object.values(CARRIED)];
    for (const text of strings) {
      expect(text.trim(), text).not.toBe("");
      for (const token of text.match(/\{[^}]*\}/g) ?? []) expect(allowed.has(token), `${token} in ${text}`).toBe(true);
      expect(text).not.toMatch(/\b(TODO|TBD|lorem|placeholder|spec note|annotation)\b/i);
      expect(text).not.toMatch(/\[[^\]]*\]/);
    }
  });

  it("uses the contract questions on Cards 2-5 with the approved answers", () => {
    const byId = new Map(questions.map((question) => [question.id, question]));
    const discovery = CARDS.filter((card): card is DiscoveryCard => card.kind === "discovery");
    expect(discovery.map((card) => card.id)).toEqual(["c2", "c3", "c4", "c5"]);
    for (const card of discovery) {
      const n = card.id.toUpperCase();
      const predict = byId.get(`${n}_Predict`)!;
      expect(card.predict.stem).toBe(predict.stem);
      expect(card.predict.options).toEqual(predict.options);
      expect(card.predict.correct).toBe(predict.correctIndex);
      const why = byId.get(`${n}_Why`);
      if (why) {
        expect(card.flow).toBe("PEOE");
        expect(card.why?.stem).toBe(why.stem);
        expect(card.why?.options).toEqual(why.options);
        expect(card.why?.correct).toBe(why.correctIndex);
      } else {
        expect(card.flow).toBe("POE");
        expect(card.why).toBeNull();
      }
      const reconcile = byId.get(`${n}_Reconcile`)!;
      expect(card.reconcile.stem).toBe(reconcile.stem);
      expect(card.reconcile.options).toEqual(reconcile.options);
      expect(card.reconcile.correct).toBe(reconcile.correctIndex);
    }
  });
});
