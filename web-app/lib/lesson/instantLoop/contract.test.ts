// Lesson 1 Instant Loop copy (item 564): one canonical JSON, pinned by SHA-256, built only from Leo's approved files
// (Gemini Neon High with Humanizer) kept byte for byte under ./source/provenance. These tests pin: every provenance
// file's SHA-256, the canonical file's SHA-256 (also exported by contract.ts), that the canonical values are exactly the
// approved values per source (overlays replace in place and record what they replaced), that contract.ts carries the
// canonical keys and nothing else, contract coverage (every key is used by the lesson or listed as unused with a
// reason), and that the card questions use the approved stems, options and answers.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { IL, IL_CANONICAL_SHA256 } from "./contract";
import { CARDS, CARRIED, type DiscoveryCard } from "./lesson";

interface Piece {
  id: string;
  role: string;
  new: string;
}
interface CanonicalPiece {
  id: string;
  role: string;
  text: string;
  source: string;
  replaces?: Array<{ source: string; text: string }>;
}
interface Question {
  id: string;
  stem: string;
  options: string[];
  correctIndex: number;
  source: string;
}
interface Canonical {
  sources: Array<{ file: string; sha256: string; layer: "base" | "overlay" | "supplement"; approval: string }>;
  pieces: CanonicalPiece[];
  questions: Question[];
}

const dir = join(process.cwd(), "lib/lesson/instantLoop");
const sha = (buf: Buffer | string) => createHash("sha256").update(buf).digest("hex");
const canonicalRaw = readFileSync(join(dir, "source/instant_loop_l1_canonical.json"));
const canonical = JSON.parse(canonicalRaw.toString("utf8")) as Canonical;
const read = (file: string) => readFileSync(join(dir, "source", file));
const piecesOf = (file: string) =>
  (JSON.parse(read(file).toString("utf8")) as { lessons: Array<{ pieces: Piece[] }> }).lessons.flatMap((l) => l.pieces);
const contract = IL as Record<string, string>;

/** Leo's r2 supplement as verified on item 564 (e5615). */
const SUPPLEMENT_SHA = "64f517fafe134209d5066e7d4e466be7a6640565662e0999f617111644a3203b";
/** Provenance pins: a source can change only by replacing it in full with a new approved file and SHA. */
const SOURCE_SHA: Record<string, string> = {
  "provenance/instant_loop_astra_recheck_v4_1.json": "5deedef365519621074f1f403928111ca5fd045400264451d518fa3405737683",
  "provenance/instant_loop_v4_1_canvas_addendum.json": "5d84eec6f0fcef32db3138c90f4b10e56d20c67bab511b73cd21d9946343cdfe",
  "provenance/instant_loop_v4_1_w1_w6_supplement.json": "c89db43b053af7771314e1e9b5d00efa469aa99688bdfca243b1e22ab8238734",
  "provenance/instant_loop_sheetbc_3keys.json": "59c3c46d078226b35b80c2f66fcb8001541056e8c6a5988b6707aa428750f1fa",
  "provenance/instant_loop_v4_1_final_copy_resolution.json": "ce1065abbcc56492df60d4ee7619a25615f15b14fe5a511efcd3d3ae6dfd867a",
  "provenance/instant_loop_1e5820d_conditional_supplement_v2.json": "728a02003d81b24fc8e5cf1bd99f5fe69191753be174cdb4316769e13a78b93c",
  "provenance/instant_loop_9bc0131_exhaustion_and_glow_supplement.json": SUPPLEMENT_SHA,
};

/**
 * Approved keys this build does not show, each with its reason. Coverage fails if a key is neither used nor listed here,
 * or if a listed key comes back into use without leaving this list.
 */
const UNUSED: Record<string, string> = {
  "l1.canvas.insulator": "Card 2 socket inset labels: the cutaway draws the socket with socketTitle and socketSub only.",
  "l1.canvas.leftContact": "Card 2 socket inset label, as above.",
  "l1.canvas.toBatteryPlus": "Card 2 socket inset label, as above.",
  "l1.canvas.rightContact": "Card 2 socket inset label, as above.",
  "l1.canvas.toBaseSwitch": "Card 2 socket inset label, as above.",
  "l1.canvas.insetTitle": "Card 2 socket inset title, as above.",
  "l1.canvas.lockChipClips": "Card 5 Predict uses l1.canvas.lockChipControls (clips and supply are both locked).",
  "l1.c3.chipHigh": "Superseded by the needed / tested chip pair (l1.c3.chipHighNeeded, l1.c3.chipHighTested).",
  "l1.c3.chipZero": "Superseded by the needed / tested chip pair (l1.c3.chipZeroNeeded, l1.c3.chipZeroTested).",
  "l1.c4.bulbCalloutGlow": "Superseded by l1.c4.bulbCalloutFirstGlow: Card 4 freezes the comparison at first glow (Leo r2).",
};

function lessonCode(): string {
  const files = [
    ...["InstantLoopLesson.tsx", "SupplyBench.tsx", "LampCutaway.tsx", "FortScene.tsx", "parts.tsx"].map((f) => join(process.cwd(), "components/lesson/instantLoop", f)),
    ...["bench.ts", "lesson.ts", "geometry.ts", "path.ts"].map((f) => join(dir, f)),
  ];
  return files.map((f) => readFileSync(f, "utf8")).join("\n");
}

describe("Instant Loop canonical copy (Lesson 1)", () => {
  it("pins every provenance file by SHA-256, the r2 supplement included", () => {
    expect(canonical.sources.map((s) => s.file).sort()).toEqual(
      [...Object.keys(SOURCE_SHA), "provenance/instant_loop_carried_9bc0131.json"].sort(),
    );
    for (const source of canonical.sources) {
      expect(sha(read(source.file)), source.file).toBe(source.sha256);
      if (SOURCE_SHA[source.file]) expect(source.sha256, source.file).toBe(SOURCE_SHA[source.file]);
    }
    expect(canonical.sources.at(-1)).toMatchObject({ layer: "supplement", sha256: SUPPLEMENT_SHA });
  });

  it("is the file contract.ts was generated from (SHA-256 match)", () => {
    expect(sha(canonicalRaw)).toBe(IL_CANONICAL_SHA256);
  });

  it("carries each approved value byte for byte from the source it names", () => {
    for (const piece of canonical.pieces) {
      const original = piecesOf(`provenance/${piece.source}`).find((p) => p.id === piece.id);
      expect(original, piece.id).toBeDefined();
      expect(piece.text, piece.id).toBe(original!.new);
      expect(piece.role, piece.id).toBe(original!.role);
      for (const replaced of piece.replaces ?? []) {
        expect(piecesOf(`provenance/${replaced.source}`).find((p) => p.id === piece.id)?.new, piece.id).toBe(replaced.text);
      }
    }
  });

  it("applies layers in order: base, then overlays in place, then supplement keys only", () => {
    const layerOf = new Map(canonical.sources.map((s) => [s.file.replace("provenance/", ""), s.layer]));
    const ids = new Set<string>();
    for (const source of canonical.sources) {
      const file = source.file.replace("provenance/", "");
      for (const piece of piecesOf(source.file)) {
        const final = canonical.pieces.find((p) => p.id === piece.id)!;
        if (source.layer === "supplement") expect(ids.has(piece.id), `${piece.id} supplement adds only`).toBe(false);
        // The last layer that carries a key wins; base duplicates must agree.
        const later = canonical.sources.slice(canonical.sources.indexOf(source) + 1).some((s) => piecesOf(s.file).some((p) => p.id === piece.id && layerOf.get(s.file.replace("provenance/", "")) !== "base"));
        if (!later && layerOf.get(file) !== "base") expect(final.source, piece.id).toBe(file);
        if (layerOf.get(file) === "base" && ids.has(piece.id) && !final.replaces) expect(piece.new, piece.id).toBe(final.text);
        ids.add(piece.id);
      }
    }
    expect(canonical.pieces.length).toBe(ids.size);
    expect(canonical.pieces.filter((p) => p.source === "instant_loop_9bc0131_exhaustion_and_glow_supplement.json").length).toBe(11);
  });

  it("keeps the fixed 12 ohm model wording on Card 3 (no optional heat-resistance rewrite)", () => {
    expect(IL["l1.c3.eng"]).toBe(
      "Supply voltage sets potential difference (0 to 3.0 V ideal). Using a fixed 12 ohm model resistance, 90% gives 2.70 V and 225 mA.",
    );
  });

  it("contract.ts carries exactly the canonical keys and values", () => {
    expect(Object.keys(contract)).toEqual(canonical.pieces.map((p) => p.id));
    for (const piece of canonical.pieces) expect(contract[piece.id], piece.id).toBe(piece.text);
  });

  it("CARRIED strings are aliases of their canonical keys", () => {
    for (const value of Object.values(CARRIED)) expect(Object.values(contract)).toContain(value);
  });

  it("covers the contract: every key is used by the lesson or listed as unused with a reason", () => {
    const code = lessonCode();
    const used = (id: string) => code.includes(JSON.stringify(id));
    for (const piece of canonical.pieces) {
      if (UNUSED[piece.id]) expect(used(piece.id), `${piece.id} is used again; drop it from UNUSED`).toBe(false);
      else expect(used(piece.id), `${piece.id} unused without a reason`).toBe(true);
    }
    for (const id of Object.keys(UNUSED)) expect(contract[id], id).toBeDefined();
  });

  it("ships no placeholder or designer annotation", () => {
    const allowed = new Set(["{pct}", "{V}", "{state}", "{name}", "{title}"]);
    for (const text of Object.values(contract)) {
      expect(text.trim(), text).not.toBe("");
      for (const token of text.match(/\{[^}]*\}/g) ?? []) expect(allowed.has(token), `${token} in ${text}`).toBe(true);
      expect(text).not.toMatch(/\b(TODO|TBD|lorem|placeholder|spec note|annotation)\b/i);
      expect(text).not.toMatch(/\[[^\]]*\]/);
    }
  });

  it("uses the contract questions on Cards 2-5 with the approved answers", () => {
    const byId = new Map(canonical.questions.map((question) => [question.id, question]));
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
