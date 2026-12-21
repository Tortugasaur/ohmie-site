// Inside the Wire five screens copy: Leo's one canonical JSON is kept byte for byte, pinned by SHA-256, and contract.ts is
// generated from it. These tests pin the digest, that contract.ts is exactly the generated file, that every key is
// used by the lesson (or listed as unused with a reason), that no learner-facing words live outside the contract, and
// the screen count line for each of the five screens.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { L2, L2_CANONICAL_SHA256, L2_QUESTIONS } from "./contract";
import { PREDICT_OPTIONS, RECONCILE_OPTIONS, SCREENS, WHY_OPTIONS } from "./lesson";

const APPROVED_SHA256 = "5a2709338856535c1d1ec143732df9a87b392d07c6abe7a507dd9d8caf1ff6f9";
const root = process.cwd();
const libDir = join(root, "lib/lesson/insideWire5");
const uiDir = join(root, "components/lesson/insideWire5");
const raw = readFileSync(join(libDir, "source/inside_the_wire_5screen_canonical.json"));
const canonical = JSON.parse(raw.toString("utf8")) as { lessons: Array<{ pieces: Array<{ id: string; new: string }>; questions: Array<{ id: string; stem: string; options: string[]; correctIndex: number }> }> };
const { pieces, questions } = canonical.lessons[0];

/** Keys the lesson does not show, each with its reason. */
const UNUSED: Record<string, string> = {
  "l2.char.student": "Student Ohmie's strip is headed by l2.s2.studentGuessLabel, which already names the character.",
};

const sources = [
  ...readdirSync(libDir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "contract.ts").map((f) => join(libDir, f)),
  ...readdirSync(uiDir).filter((f) => f.endsWith(".tsx")).map((f) => join(uiDir, f)),
].map((file) => ({ file, text: readFileSync(file, "utf8") }));

describe("canonical copy", () => {
  it("is the approved file, byte for byte", () => {
    expect(createHash("sha256").update(raw).digest("hex")).toBe(APPROVED_SHA256);
    expect(L2_CANONICAL_SHA256).toBe(APPROVED_SHA256);
    expect(readFileSync(join(root, "scripts/inside-wire/build-copy.mjs"), "utf8")).toContain(`PINNED_SHA256 = "${APPROVED_SHA256}"`);
  });

  it("generates contract.ts key for key and value for value", () => {
    expect(pieces).toHaveLength(237);
    expect(Object.keys(L2)).toEqual(pieces.map((p) => p.id));
    for (const piece of pieces) expect((L2 as Record<string, string>)[piece.id], piece.id).toBe(piece.new);
  });

  it("carries the three questions with their approved options and keys", () => {
    const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
    expect(Object.keys(L2_QUESTIONS).sort()).toEqual(Object.keys(byId).sort());
    expect(byId.L2_S2_Predict.options).toEqual([...PREDICT_OPTIONS]);
    expect(byId.L2_S2_Why.options).toEqual([...WHY_OPTIONS]);
    expect(byId.L2_S2_Reconcile.options).toEqual([...RECONCILE_OPTIONS]);
    expect(byId.L2_S2_Predict.stem).toBe(L2["l2.s2.predict.stem"]);
    expect(byId.L2_S2_Why.stem).toBe(L2["l2.s2.why.stem"]);
    expect(byId.L2_S2_Reconcile.stem).toBe(L2["l2.s2.reconcile.stem"]);
    for (const q of questions) expect(L2_QUESTIONS[q.id as keyof typeof L2_QUESTIONS].correctIndex, q.id).toBe(q.correctIndex);
  });

  it("uses every key in the lesson, or lists it as unused with a reason", () => {
    const used = new Set(sources.flatMap(({ text }) => [...text.matchAll(/"(l2\.[A-Za-z0-9.]+)"/g)].map((m) => m[1])));
    const keys = Object.keys(L2);
    expect([...used].filter((key) => !keys.includes(key))).toEqual([]);
    expect(keys.filter((key) => !used.has(key) && !(key in UNUSED))).toEqual([]);
    expect(Object.keys(UNUSED).filter((key) => used.has(key) || !keys.includes(key))).toEqual([]);
  });

  it("keeps learner-facing words out of the components: no JSX text and no worded string props", () => {
    for (const { file, text } of sources.filter((s) => s.file.endsWith(".tsx"))) {
      const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      // JSX text nodes: letters between a tag close and the next tag open.
      const jsxText = [...code.matchAll(/>\s*([A-Za-z][A-Za-z ,.'!?-]{2,})\s*<\//g)].map((m) => m[1].trim());
      expect(jsxText, file).toEqual([]);
      const worded = [...code.matchAll(/(?:aria-label|aria-description|title|alt|placeholder)="([^"]*[A-Za-z]{2,}[^"]*)"/g)].map((m) => m[0]);
      expect(worded, file).toEqual([]);
    }
  });

  it("has no voltage, meter, resistance or schematic words anywhere in its copy", () => {
    const banned = /\d(\.\d)?\s*V\b|\bvolt|\bmeters?\b|\bmA\b|\bohms?\b|Ω|\bresist|schematic|\be⁻|multimeter|\bamps?\b|—/i;
    expect(Object.entries(L2).filter(([key, text]) => banned.test(text) && key !== "l2.char.professor" && key !== "l2.char.student").map(([key]) => key)).toEqual([]);
    // The cell holder and the probe's cell carry these three glyphs and nothing else.
    expect([L2["l2.canvas.cellGlyph"], L2["l2.canvas.symbolPlus"], L2["l2.canvas.symbolMinus"]]).toEqual(["AA", "+", "−"]);
  });

  it("keeps verdict words out of the Screen 5 geometry and clip labels", () => {
    const neutral = Object.entries(L2).filter(([key]) => /^l2\.s5\.(geom|clipState|liveClip|liveWire|wireLabel)/.test(key));
    expect(neutral.length).toBeGreaterThanOrEqual(16);
    expect(neutral.filter(([key, text]) => /safe|correct|wrong|bad|fault|conduct|insulat|trap|valid/i.test(text) || (key !== "l2.s5.clipStateCopper" && /bare copper/i.test(text))).map(([key]) => key)).toEqual([]);
  });

  it("names each of the five screens in the progress line", () => {
    expect(SCREENS).toHaveLength(5);
    const line = (n: number) => L2["l2.runner.progressAria"].replace("{current}", String(n)).replace("{total}", String(SCREENS.length));
    expect(SCREENS.map((_, i) => line(i + 1))).toEqual(["Screen 1 of 5", "Screen 2 of 5", "Screen 3 of 5", "Screen 4 of 5", "Screen 5 of 5"]);
  });
});
