// The One-Way Light (Section 1 lesson 3, item 642) copy: Leo's one canonical copy JSON (Gemini Neon High with
// Humanizer) is kept byte for byte at lib/lesson/oneWayLight/source and pinned by SHA-256; this script regenerates
// contract.ts from it.
//   node scripts/one-way-light/build-copy.mjs          write contract.ts
//   node scripts/one-way-light/build-copy.mjs --check  exit 1 if the JSON digest moved or contract.ts is out of date
// Replace the JSON in full and update PINNED_SHA256 together; never stack supplements on top.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const COPY_FILE = "the_one_way_light_5screen_canonical.json";
export const PINNED_SHA256 = "7732f0c8be7b33b59b201bb2599248c6ef3c01576073c26fcdf9a2edb00c2bcd";
const root = join(dirname(fileURLToPath(import.meta.url)), "../../lib/lesson/oneWayLight");
export const canonicalPath = join(root, "source", COPY_FILE);
export const contractPath = join(root, "contract.ts");

export function readCanonical() {
  const raw = readFileSync(canonicalPath);
  const digest = createHash("sha256").update(raw).digest("hex");
  if (digest !== PINNED_SHA256) throw new Error(`canonical copy digest ${digest} is not the pinned ${PINNED_SHA256}`);
  const lesson = JSON.parse(raw.toString("utf8")).lessons[0];
  const ids = new Set();
  for (const piece of lesson.pieces) {
    if (ids.has(piece.id)) throw new Error(`duplicate copy key ${piece.id}`);
    if (typeof piece.new !== "string" || piece.new.trim() === "") throw new Error(`empty copy for ${piece.id}`);
    ids.add(piece.id);
  }
  return { digest, pieces: lesson.pieces, questions: lesson.questions };
}

export function renderContract({ digest, pieces, questions }) {
  return [
    `// GENERATED from source/${COPY_FILE} by scripts/one-way-light/build-copy.mjs. Do not edit by hand.`,
    `// Canonical copy SHA-256 ${digest}. Leo's approved wording (Gemini Neon High with Humanizer), byte for byte.`,
    "",
    "export const L3 = {",
    ...pieces.map((p) => `  ${JSON.stringify(p.id)}: ${JSON.stringify(p.new)},`),
    "} as const;",
    "",
    "export type L3Key = keyof typeof L3;",
    "",
    `export const L3_CANONICAL_SHA256 = ${JSON.stringify(digest)};`,
    "",
    "/** Leo's machine-readable questions (answer keys). The lesson never grades Predict or Why; the keys pick feedback. */",
    `export const L3_QUESTIONS = ${JSON.stringify(Object.fromEntries(questions.map((q) => [q.id, { correctIndex: q.correctIndex, options: q.options.length }])))} as const;`,
    "",
  ].join("\n");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const canonical = readCanonical();
  const contract = renderContract(canonical);
  if (process.argv.includes("--check")) {
    if (readFileSync(contractPath, "utf8") !== contract) {
      console.error(`stale: ${contractPath}`);
      process.exit(1);
    }
  } else {
    writeFileSync(contractPath, contract);
  }
  console.log(`canonical ${canonical.pieces.length} keys, ${canonical.questions.length} questions, sha256 ${canonical.digest}`);
}
