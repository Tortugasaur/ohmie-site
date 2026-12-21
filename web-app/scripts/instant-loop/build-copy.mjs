// Instant Loop (Lesson 1) copy: builds the one canonical copy JSON from Leo's approved files (Gemini Neon High with
// Humanizer) kept unchanged under lib/lesson/instantLoop/source/provenance, then regenerates contract.ts from it.
//   node scripts/instant-loop/build-copy.mjs          write canonical JSON + contract.ts
//   node scripts/instant-loop/build-copy.mjs --check  exit 1 if either file is out of date
// Layer order: the four v4.1 base files and the carried strings, then Leo's 1e5820d overlays (replace in place), then
// Leo's 9bc0131 exhaustion and glow supplement (SHA-256 64f517fa…203b, new keys only). Values are copied byte for byte.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "../../lib/lesson/instantLoop");
const prov = join(root, "source/provenance");
const LAYERS = [
  { layer: "base", file: "instant_loop_astra_recheck_v4_1.json", approval: "Leo v4.1 contract (Astra recheck), Luigi approval Dec 21 e5560" },
  { layer: "base", file: "instant_loop_v4_1_canvas_addendum.json", approval: "Leo v4.1 canvas addendum" },
  { layer: "base", file: "instant_loop_v4_1_w1_w6_supplement.json", approval: "Leo v4.1 W1-W6 supplement" },
  { layer: "base", file: "instant_loop_sheetbc_3keys.json", approval: "Leo Sheet B-C three-key update" },
  { layer: "base", file: "instant_loop_carried_9bc0131.json", approval: "Strings carried from earlier Leo and Neon High passes, confirmed unchanged in Leo's 1e5820d copy resolution (Teaching.md 4)" },
  { layer: "overlay", file: "instant_loop_v4_1_final_copy_resolution.json", approval: "Leo 1e5820d final copy resolution" },
  { layer: "overlay", file: "instant_loop_1e5820d_conditional_supplement_v2.json", approval: "Leo 1e5820d conditional supplement v2" },
  { layer: "supplement", file: "instant_loop_9bc0131_exhaustion_and_glow_supplement.json", approval: "Leo r2 (Leo-r2.md), item 564 e5615, verified SHA-256 64f517fafe134209d5066e7d4e466be7a6640565662e0999f617111644a3203b" },
];

const sha = (buf) => createHash("sha256").update(buf).digest("hex");

export function buildCanonical() {
  const sources = [];
  const pieces = new Map();
  const questions = [];
  for (const { layer, file, approval } of LAYERS) {
    const raw = readFileSync(join(prov, file));
    sources.push({ file: `provenance/${file}`, sha256: sha(raw), layer, approval });
    const doc = JSON.parse(raw.toString("utf8"));
    for (const lesson of doc.lessons) {
      for (const q of lesson.questions ?? []) questions.push({ ...q, source: file });
      for (const piece of lesson.pieces) {
        const prior = pieces.get(piece.id);
        if (prior && layer === "base") {
          if (prior.text !== piece.new) throw new Error(`conflicting base duplicate ${piece.id}`);
          continue;
        }
        if (prior && layer === "supplement") throw new Error(`supplement may only add keys: ${piece.id}`);
        const next = { id: piece.id, role: piece.role, text: piece.new, source: file };
        if (prior) next.replaces = [...(prior.replaces ?? []), { source: prior.source, text: prior.text }];
        pieces.set(piece.id, next);
      }
    }
  }
  return {
    lesson: 1,
    title: "Instant Loop",
    canonical: "One canonical copy file for Lesson 1 (item 564). Replace in full by SHA-256; never stack supplements on top.",
    sources,
    pieces: [...pieces.values()],
    questions,
  };
}

const jsonString = (value) => JSON.stringify(value);

export function renderContract(canonical, canonicalSha) {
  const lines = [
    "// GENERATED from source/instant_loop_l1_canonical.json by scripts/instant-loop/build-copy.mjs. Do not edit by hand.",
    `// Canonical copy SHA-256 ${canonicalSha}. Leo's approved wording (Gemini Neon High with Humanizer), byte for byte;`,
    "// per-key provenance (source file, replaced values) lives in the canonical JSON.",
    "",
    "export const IL = {",
    ...canonical.pieces.map((p) => `  ${jsonString(p.id)}: ${jsonString(p.text)},`),
    "} as const;",
    "",
    "export type IlKey = keyof typeof IL;",
    "",
    `export const IL_CANONICAL_SHA256 = ${jsonString(canonicalSha)};`,
    "",
  ];
  return lines.join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const canonical = buildCanonical();
  const text = `${JSON.stringify(canonical, null, 2)}\n`;
  const canonicalSha = sha(Buffer.from(text, "utf8"));
  const contract = renderContract(canonical, canonicalSha);
  const canonicalPath = join(root, "source/instant_loop_l1_canonical.json");
  const contractPath = join(root, "contract.ts");
  if (process.argv.includes("--check")) {
    const stale = [];
    if (readFileSync(canonicalPath, "utf8") !== text) stale.push(canonicalPath);
    if (readFileSync(contractPath, "utf8") !== contract) stale.push(contractPath);
    if (stale.length) {
      console.error(`stale: ${stale.join(", ")}`);
      process.exit(1);
    }
  } else {
    writeFileSync(canonicalPath, text);
    writeFileSync(contractPath, contract);
  }
  console.log(`canonical ${canonical.pieces.length} keys, ${canonical.questions.length} questions, sha256 ${canonicalSha}`);
}
