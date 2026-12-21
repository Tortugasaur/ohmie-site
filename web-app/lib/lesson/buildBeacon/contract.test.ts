// Build a Beacon copy: Leo's one canonical JSON is kept byte for byte, pinned by SHA-256, and contract.ts is generated
// from it. These tests pin the digest, that contract.ts is exactly the generated file, that every key is used by the
// lesson (or listed as unused with a reason), that no learner-facing words live outside the contract, that nothing in
// the copy names a voltage, a resistance value, a meter or a schematic, and the screen count line for each screen.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { L4, L4_CANONICAL_SHA256, L4_QUESTIONS } from "./contract";
import { PREDICT_OPTIONS, RECONCILE_OPTIONS, SCREENS, WHY_OPTIONS } from "./lesson";

const APPROVED_SHA256 = "1459e7549dcaea3c28b8b0532d80bb63df86f175e0c370783e61f15a1ac9a43b";
const root = process.cwd();
const libDir = join(root, "lib/lesson/buildBeacon");
const uiDir = join(root, "components/lesson/buildBeacon");
const raw = readFileSync(join(libDir, "source/build_a_beacon_5screen_canonical.json"));
const canonical = JSON.parse(raw.toString("utf8")) as { lessons: Array<{ pieces: Array<{ id: string; new: string }>; questions: Array<{ id: string; stem: string; options: string[]; correctIndex: number }> }> };
const { pieces, questions } = canonical.lessons[0];

/** Keys the lesson does not show, each with its reason. */
const UNUSED: Record<string, string> = {
  "l4.char.student": "Student Ohmie's card is headed by l4.s2.studentGuessLabel, which already names the character.",
  "l4.canvas.centerTrench": "The trench is named inside the hole, caption and live lines; the drawn trench carries only row numbers.",
  "l4.canvas.plusRail": "Each rail hole is named by its own l4.canvas.holeRail* line; the drawn rails carry the + mark only.",
  "l4.canvas.minusRail": "Each rail hole is named by its own l4.canvas.holeRail* line; the drawn rails carry the − mark only.",
  "l4.s5.hint2Cutoff": "More help names the fault itself: l4.s5.hint2Short for a rail short, l4.s5.hint2Unprotected for a missing protection path.",
};

const sources = [
  ...readdirSync(libDir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "contract.ts").map((f) => join(libDir, f)),
  ...readdirSync(uiDir).filter((f) => f.endsWith(".tsx")).map((f) => join(uiDir, f)),
  join(root, "app/qa/section1-l4/page.tsx"),
].map((file) => ({ file, text: readFileSync(file, "utf8") }));

describe("canonical copy", () => {
  it("is the approved file, byte for byte", () => {
    expect(createHash("sha256").update(raw).digest("hex")).toBe(APPROVED_SHA256);
    expect(L4_CANONICAL_SHA256).toBe(APPROVED_SHA256);
    expect(readFileSync(join(root, "scripts/build-beacon/build-copy.mjs"), "utf8")).toContain(`PINNED_SHA256 = "${APPROVED_SHA256}"`);
  });

  it("generates contract.ts key for key and value for value", () => {
    expect(pieces).toHaveLength(278);
    expect(Object.keys(L4)).toEqual(pieces.map((p) => p.id));
    for (const piece of pieces) expect((L4 as Record<string, string>)[piece.id], piece.id).toBe(piece.new);
  });

  it("carries the three questions with their approved options and keys", () => {
    const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
    expect(Object.keys(L4_QUESTIONS).sort()).toEqual(Object.keys(byId).sort());
    expect(byId.L4_S2_Predict.options).toEqual([...PREDICT_OPTIONS]);
    expect(byId.L4_S2_Why.options).toEqual([...WHY_OPTIONS]);
    expect(byId.L4_S2_Reconcile.options).toEqual([...RECONCILE_OPTIONS]);
    expect(byId.L4_S2_Predict.stem).toBe(L4["l4.s2.predict.stem"]);
    expect(byId.L4_S2_Why.stem).toBe(L4["l4.s2.why.stem"]);
    expect(byId.L4_S2_Reconcile.stem).toBe(L4["l4.s2.reconcile.stem"]);
    expect(questions.map((q) => q.correctIndex)).toEqual([2, 1, 0]);
    for (const q of questions) expect(L4_QUESTIONS[q.id as keyof typeof L4_QUESTIONS].correctIndex, q.id).toBe(q.correctIndex);
  });

  it("uses every key in the lesson, or lists it as unused with a reason", () => {
    const used = new Set(sources.flatMap(({ text }) => [...text.matchAll(/"(l4\.[A-Za-z0-9.]+)"/g)].map((m) => m[1])));
    const keys = Object.keys(L4);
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
      const worded = [...code.matchAll(/(?:aria-label|aria-description|title|alt|placeholder|backLabel)="([^"]*[A-Za-z]{2,}[^"]*)"/g)].map((m) => m[0]);
      // The production fallback (Coming soon) on the QA route is the shared shell's own Home link, not lesson copy.
      expect(worded.filter((w) => w !== 'backLabel="Home"'), file).toEqual([]);
    }
  });

  it("names no voltage, resistance value, meter, schematic or moving charge", () => {
    const banned = /volt|\b\d+(\.\d+)?\s?(V|mA|A|k|kΩ|Ω)\b|\bohms?\b|Ω|\bmA\b|\bmeters?\b|multimeter|schematic|\belectrons?\b|\bdrift|slider|colou?r.?code/i;
    expect(Object.entries(L4).filter(([, text]) => banned.test(text)).map(([key]) => key)).toEqual([]);
    // The battery is two AA cells with plus and minus marks only.
    expect([L4["l4.canvas.cellGlyph"], L4["l4.canvas.symbolPlus"], L4["l4.canvas.symbolMinus"]]).toEqual(["AA", "+", "−"]);
    // The rendered DOM, SVG and accessible names are scanned by scripts/build-beacon/gates.mjs.
  });

  it("names each of the five screens in the progress line", () => {
    expect(SCREENS).toHaveLength(5);
    const line = (n: number) => L4["l4.runner.progressAria"].replace("{current}", String(n)).replace("{total}", String(SCREENS.length));
    expect(SCREENS.map((_, i) => line(i + 1))).toEqual(["Screen 1 of 5", "Screen 2 of 5", "Screen 3 of 5", "Screen 4 of 5", "Screen 5 of 5"]);
  });
});
