// Opening Night (Section 1 lesson 5, five screens) copy: one copy JSON kept byte for byte at
// lib/lesson/openingNight5/source and pinned by SHA-256; this script regenerates contract.ts from it.
//   node scripts/opening-night/build-copy.mjs          write contract.ts
//   node scripts/opening-night/build-copy.mjs --check  exit 1 if the JSON digest moved or contract.ts is out of date
//
// THE FILE PINNED HERE IS AN ENGINEERING SCAFFOLD ("status": "scaffold"), not approved wording. When the Gemini Neon
// High + Humanizer canonical copy arrives: replace the JSON in full (same shape, same keys or a reviewed key change),
// set COPY_FILE and PINNED_SHA256 together, and never stack supplements on top.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const COPY_FILE = "opening_night_5screen_scaffold.json";
export const PINNED_SHA256 = "d4c4a86ae1d746e918c5c5c47aae5017955d99ea280417ab03bfda48c226023a";
const root = join(dirname(fileURLToPath(import.meta.url)), "../../lib/lesson/openingNight5");
export const canonicalPath = join(root, "source", COPY_FILE);
export const contractPath = join(root, "contract.ts");

export function readCanonical() {
  const raw = readFileSync(canonicalPath);
  const digest = createHash("sha256").update(raw).digest("hex");
  if (digest !== PINNED_SHA256) throw new Error(`copy digest ${digest} is not the pinned ${PINNED_SHA256}`);
  const doc = JSON.parse(raw.toString("utf8"));
  const lesson = doc.lessons[0];
  const ids = new Set();
  for (const piece of lesson.pieces) {
    if (ids.has(piece.id)) throw new Error(`duplicate copy key ${piece.id}`);
    if (typeof piece.new !== "string" || piece.new.trim() === "") throw new Error(`empty copy for ${piece.id}`);
    ids.add(piece.id);
  }
  return { digest, status: doc.status === "scaffold" ? "scaffold" : "canonical", pieces: lesson.pieces, questions: lesson.questions };
}

export function renderContract({ digest, status, pieces, questions }) {
  return [
    `// GENERATED from source/${COPY_FILE} by scripts/opening-night/build-copy.mjs. Do not edit by hand.`,
    `// Copy SHA-256 ${digest}. Status: ${status}${status === "scaffold" ? " (engineering placeholder wording, not approved copy)" : ""}.`,
    "",
    "export const ON5 = {",
    ...pieces.map((p) => `  ${JSON.stringify(p.id)}: ${JSON.stringify(p.new)},`),
    "} as const;",
    "",
    "export type On5Key = keyof typeof ON5;",
    "",
    `export const ON5_COPY_SHA256 = ${JSON.stringify(digest)};`,
    "",
    "/** \"scaffold\": placeholder wording, the lesson shows a Draft copy tag. \"canonical\": the approved copy file. */",
    `export const ON5_COPY_STATUS: "scaffold" | "canonical" = ${JSON.stringify(status)};`,
    "",
    "/** Machine-readable questions (answer keys). The lesson never grades Predict or Explain; the keys pick feedback. */",
    `export const ON5_QUESTIONS = ${JSON.stringify(Object.fromEntries(questions.map((q) => [q.id, { correctIndex: q.correctIndex, options: q.options.length }])))} as const;`,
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
  console.log(`copy ${canonical.status}: ${canonical.pieces.length} keys, ${canonical.questions.length} questions, sha256 ${canonical.digest}`);
}
