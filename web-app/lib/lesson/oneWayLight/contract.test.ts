// The One-Way Light copy: Leo's one canonical JSON is kept byte for byte, pinned by SHA-256, and contract.ts is
// generated from it. These tests pin the digest, that contract.ts is exactly the generated file, that every key is
// used by the lesson (or listed as unused with a reason), that no learner-facing words live outside the contract,
// that nothing forbidden (voltage, values, meters, schematics, electrons) is in the words or the code, and the screen
// count line for each of the five screens.
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { L3, L3_CANONICAL_SHA256, L3_QUESTIONS } from "./contract";
import { PREDICT_OPTIONS, RECONCILE_OPTIONS, SCREENS, WHY_OPTIONS } from "./lesson";

const APPROVED_SHA256 = "1ea63d6ade3d8d982ccba4f7525e560bf3f21af0f7b5f73350c6d43cf0cbaefa";
const root = process.cwd();
const libDir = join(root, "lib/lesson/oneWayLight");
const uiDir = join(root, "components/lesson/oneWayLight");
const raw = readFileSync(join(libDir, "source/the_one_way_light_5screen_canonical.json"));
const canonical = JSON.parse(raw.toString("utf8")) as { lessons: Array<{ pieces: Array<{ id: string; new: string }>; questions: Array<{ id: string; stem: string; options: string[]; correctIndex: number }> }> };
const { pieces, questions } = canonical.lessons[0];

/** Keys the lesson does not show, each with its reason. */
const UNUSED: Record<string, string> = {
  "l3.clip.liveConnected": "A reconnected clip always says what the LED did: liveConnectedLit or liveConnectedDark.",
  "l3.clip.liveOpened": "An opened clip always says what the LED did: liveOpenedDark (it was lit) or liveOpenedStillDark.",
  "l3.runner.nextLockedAria": "The locked next-lesson button is already named by its own words and is aria-disabled; a description repeating the name was heard twice (independent review of 522a0d2).",
  "l3.s3.liveFlippedDark": "Screen 3's tester is always powered and closed, so a flip to reversed always turns a lit LED dark (liveFlippedWentDark). No dark-to-dark flip exists there.",
};

const sources = [
  ...readdirSync(libDir).filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "contract.ts").map((f) => join(libDir, f)),
  ...readdirSync(uiDir).filter((f) => f.endsWith(".tsx")).map((f) => join(uiDir, f)),
].map((file) => ({ file, text: readFileSync(file, "utf8") }));

/** Never in this lesson: voltage, resistor values, meters, schematic symbols, electrons. */
const FORBIDDEN = /\bvolts?\b|voltage|\b\d+(\.\d+)?\s?(V|mA|A|Ω|ohms?|k)\b|\bohms?\b|Ω|resist|\bmeters?\b|multimeter|ammeter|schematic|\belectrons?\b|\bdrift|\bsliders?\b|adjustable/i;

describe("canonical copy", () => {
  it("is the approved file, byte for byte", () => {
    expect(createHash("sha256").update(raw).digest("hex")).toBe(APPROVED_SHA256);
    expect(L3_CANONICAL_SHA256).toBe(APPROVED_SHA256);
    expect(readFileSync(join(root, "scripts/one-way-light/build-copy.mjs"), "utf8")).toContain(`PINNED_SHA256 = "${APPROVED_SHA256}"`);
  });

  it("generates contract.ts key for key and value for value", () => {
    expect(pieces).toHaveLength(264);
    expect(Object.keys(L3)).toEqual(pieces.map((p) => p.id));
    for (const piece of pieces) expect((L3 as Record<string, string>)[piece.id], piece.id).toBe(piece.new);
  });

  it("carries the three questions with their approved options and keys", () => {
    const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
    expect(Object.keys(L3_QUESTIONS).sort()).toEqual(Object.keys(byId).sort());
    expect(byId.L3_S2_Predict.options).toEqual([...PREDICT_OPTIONS]);
    expect(byId.L3_S2_Why.options).toEqual([...WHY_OPTIONS]);
    expect(byId.L3_S2_Reconcile.options).toEqual([...RECONCILE_OPTIONS]);
    expect(byId.L3_S2_Predict.stem).toBe(L3["l3.s2.predict.stem"]);
    expect(byId.L3_S2_Why.stem).toBe(L3["l3.s2.why.stem"]);
    expect(byId.L3_S2_Reconcile.stem).toBe(L3["l3.s2.reconcile.stem"]);
    expect(questions.map((q) => q.correctIndex)).toEqual([2, 1, 0]);
    for (const q of questions) expect(L3_QUESTIONS[q.id as keyof typeof L3_QUESTIONS].correctIndex, q.id).toBe(q.correctIndex);
  });

  it("uses every key in the lesson, or lists it as unused with a reason", () => {
    const used = new Set(sources.flatMap(({ text }) => [...text.matchAll(/"(l3\.[A-Za-z0-9.]+)"/g)].map((m) => m[1])));
    const keys = Object.keys(L3);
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

  it("has no voltage, resistor value, meter, schematic or electron in its words or its code", () => {
    expect(Object.entries(L3).filter(([, text]) => FORBIDDEN.test(text)).map(([key]) => key)).toEqual([]);
    for (const { file, text } of sources) {
      // Comments may name what is left out; strings, names and markup may not.
      const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(code.match(FORBIDDEN)?.[0] ?? null, file).toBeNull();
    }
  });

  it("names each of the five screens in the progress line", () => {
    expect(SCREENS).toHaveLength(5);
    const line = (n: number) => L3["l3.runner.progressAria"].replace("{current}", String(n)).replace("{total}", String(SCREENS.length));
    expect(SCREENS.map((_, i) => line(i + 1))).toEqual(["Screen 1 of 5", "Screen 2 of 5", "Screen 3 of 5", "Screen 4 of 5", "Screen 5 of 5"]);
  });
});
