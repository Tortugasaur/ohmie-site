// Inside the Wire (five screens, private Section 1 lesson 2, item 641) copy: Leo's one canonical copy JSON (Gemini Neon
// High with Humanizer) is kept
// byte for byte at lib/lesson/insideWire5/source and pinned by SHA-256; this script regenerates contract.ts from it.
//   node scripts/inside-wire/build-copy.mjs          write contract.ts
//   node scripts/inside-wire/build-copy.mjs --check  exit 1 if the JSON digest moved or contract.ts is out of date
// Replace the JSON in full and update PINNED_SHA256 together; never stack supplements on top.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const PINNED_SHA256 = "b95919e8321a709582df4439e00d8aefbb8afb93106a98706e70bdb6db20f8cc";
const root = join(dirname(fileURLToPath(import.meta.url)), "../../lib/lesson/insideWire5");
export const canonicalPath = join(root, "source/inside_the_wire_5screen_canonical.json");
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
    "// GENERATED from source/inside_the_wire_5screen_canonical.json by scripts/inside-wire/build-copy.mjs. Do not edit by hand.",
    `// Canonical copy SHA-256 ${digest}. Leo's approved wording (Gemini Neon High with Humanizer), byte for byte.`,
    "",
    "export const L2 = {",
    ...pieces.map((p) => `  ${JSON.stringify(p.id)}: ${JSON.stringify(p.new)},`),
    "} as const;",
    "",
    "export type L2Key = keyof typeof L2;",
    "",
    `export const L2_CANONICAL_SHA256 = ${JSON.stringify(digest)};`,
    "",
    "/** Leo's machine-readable questions (answer keys). The lesson never grades Predict or Why; the keys pick feedback. */",
    `export const L2_QUESTIONS = ${JSON.stringify(Object.fromEntries(questions.map((q) => [q.id, { correctIndex: q.correctIndex, options: q.options.length }])))} as const;`,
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
