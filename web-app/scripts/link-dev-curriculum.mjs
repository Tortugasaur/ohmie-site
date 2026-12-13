#!/usr/bin/env node
// Idempotent dev-only asset linker for Ohmie Web App.
// Symlinks Phase 0 curriculum JSON exports + iOS Lottie & Sounds into gitignored `public/curriculum/`.
// Never modifies or deletes any source files.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webAppRoot = path.resolve(__dirname, "..");
const targetDir = path.join(webAppRoot, "public", "curriculum");

const defaultExportDir =
  "/home/luigi/.gemini/antigravity-cli/brain/d92b72d9-5d87-4fd7-a7df-25ee23b33991/scratch/curriculum-export";
const exportDir = path.resolve(process.env.OHMIE_CURRICULUM_EXPORT_DIR || defaultExportDir);

const iosAppDir = path.join(os.homedir(), "Developer", "Ohmie-app", "OhmicDuolingoApp");

const links = [
  {
    name: "manifest.json",
    source: path.join(exportDir, "manifest.json"),
    required: true,
    type: "file",
  },
  {
    name: "assets-manifest.json",
    source: path.join(exportDir, "assets-manifest.json"),
    required: true,
    type: "file",
  },
  {
    name: "courses",
    source: path.join(exportDir, "courses"),
    required: true,
    type: "dir",
  },
  {
    name: "lottie",
    source: path.join(iosAppDir, "Lottie"),
    required: false,
    type: "dir",
  },
  {
    name: "sounds",
    source: path.join(iosAppDir, "Sounds"),
    required: false,
    type: "dir",
  },
];

fs.mkdirSync(targetDir, { recursive: true });

let linkedCount = 0;
let skippedCount = 0;

for (const item of links) {
  if (!fs.existsSync(item.source)) {
    if (item.required) {
      console.error(`[link-curriculum] Missing required source: ${item.source}`);
      process.exitCode = 1;
      continue;
    }
    console.log(`[link-curriculum] Skipping optional missing source: ${item.source}`);
    skippedCount += 1;
    continue;
  }

  const dest = path.join(targetDir, item.name);
  let existing = null;
  try {
    existing = fs.lstatSync(dest);
  } catch {
    existing = null;
  }

  if (existing) {
    if (existing.isSymbolicLink()) {
      const currentTarget = fs.readlinkSync(dest);
      if (path.resolve(path.dirname(dest), currentTarget) === path.resolve(item.source)) {
        console.log(`[link-curriculum] Up to date: ${item.name} -> ${item.source}`);
        linkedCount += 1;
        continue;
      }
      fs.unlinkSync(dest);
    } else {
      console.error(
        `[link-curriculum] Refusing to overwrite non-symlink path: ${dest}. Remove it manually if intended.`,
      );
      process.exitCode = 1;
      continue;
    }
  }

  fs.symlinkSync(item.source, dest, item.type);
  console.log(`[link-curriculum] Linked: ${item.name} -> ${item.source}`);
  linkedCount += 1;
}

console.log(
  `[link-curriculum] Done (${linkedCount} linked, ${skippedCount} optional skipped) in ${targetDir}`,
);
