import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { L5, L5_COPY_SHA256, L5_QUESTIONS } from "./contract";

const here = __dirname;
const root = join(here, "../../..");
const CANONICAL = "3b0c791d5e8efc536f11f28b647465641b54ddafb17083af9f6e6194c6e71e95";
const sources = [
  ...["lesson.ts", "geometry.ts"].map((f) => join(here, f)),
  ...readdirSync(join(root, "components/lesson/openingNight5")).map((f) => join(root, "components/lesson/openingNight5", f)),
  join(root, "app/qa/section1-l5/page.tsx"),
];
const text = sources.map((f) => readFileSync(f, "utf8")).join("\n");

describe("Opening Night copy contract", () => {
  it("is generated from the canonical copy, byte for byte", () => {
    const raw = readFileSync(join(here, "source/opening_night_5screen_canonical.json"));
    expect(createHash("sha256").update(raw).digest("hex")).toBe(CANONICAL);
    expect(L5_COPY_SHA256).toBe(CANONICAL);
    const doc = JSON.parse(raw.toString("utf8"));
    const pieces: { id: string; new: string }[] = doc.lessons[0].pieces;
    expect(pieces).toHaveLength(253);
    expect(Object.keys(L5)).toHaveLength(253);
    for (const p of pieces) expect(L5[p.id as keyof typeof L5]).toBe(p.new);
    expect(L5_QUESTIONS).toEqual({ L5_S2_Predict: { correctIndex: 2, options: 4 }, L5_S2_Why: { correctIndex: 1, options: 4 }, L5_S2_Reconcile: { correctIndex: 0, options: 2 } });
  });

  it("every copy key is used by the lesson", () => {
    // Retired by review e5914: the dark first fix now speaks the flip line and the second-fault nudge only.
    const retired = ["l5.s2.liveOneFixedDark"];
    const unused = Object.keys(L5).filter((key) => !text.includes(`"${key}"`) && !retired.includes(key));
    for (const key of retired) expect(text.includes(`"${key}"`)).toBe(false);
    expect(unused).toEqual([]);
  });

  it("the lesson uses no key the copy lacks", () => {
    const used = new Set([...text.matchAll(/"(l5\.[A-Za-z0-9.]+)"/g)].map((m) => m[1]));
    expect([...used].filter((key) => !(key in L5))).toEqual([]);
  });

  it("no voltage, values, meters or schematics in the copy or the lesson sources", () => {
    const all = `${Object.values(L5).join("\n")}\n${text.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "")}`;
    expect(all).not.toMatch(/\d(\.\d)?\s*V\b/);
    expect(all).not.toMatch(/Ω|\bohms?\b|\bmA\b|\bvolts?\b|\bvoltage\b|multimeter|\bmeter\b|schematic|e⁻/i);
  });
});
