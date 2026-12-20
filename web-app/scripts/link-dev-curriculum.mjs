#!/usr/bin/env node
// Idempotent dev-only asset linker for Ohmie Web App.
// Symlinks Phase 0 curriculum JSON exports, iOS Lottie/Sounds/Images, brand art, and
// HTML/Logic-Lab explorers into gitignored `public/curriculum/`, `public/brand/`, and `public/labs/`.
// Never modifies or deletes any source files.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const webAppRoot = path.resolve(__dirname, "..");

const curriculumDir = path.join(webAppRoot, "public", "curriculum");
const curriculumImagesDir = path.join(curriculumDir, "images");
const brandDir = path.join(webAppRoot, "public", "brand");
const labsDir = path.join(webAppRoot, "public", "labs");

const defaultExportDir =
  "/home/luigi/.gemini/antigravity-cli/brain/d92b72d9-5d87-4fd7-a7df-25ee23b33991/scratch/curriculum-export";
const exportDir = path.resolve(process.env.OHMIE_CURRICULUM_EXPORT_DIR || defaultExportDir);

const ohmieAppRoot = path.join(os.homedir(), "Developer", "Ohmie-app");
const iosAppDir = path.join(ohmieAppRoot, "OhmicDuolingoApp");
const assetsXcassetsDir = path.join(iosAppDir, "Assets.xcassets");
const explorerLessonsDir = path.join(iosAppDir, "ExplorerLessons");
const logicLabDistDir = path.join(ohmieAppRoot, "games", "logic-lab", "dist");
const brandAssetsSourceDir = path.join(os.homedir(), "Developer", "ohmie-site", "assets");

const DEFAULT_CURRICULUM_IMAGES = [
  "bucket_lineup",
  "fk_hero",
  "laptop_inside_adobe_hl_cpu",
  "mcu_board_closeup",
  "photo_arduino_family",
  "photo_arduino_family_specs",
  "photo_arduino_leonardo",
  "photo_arduino_mega",
  "photo_arduino_micro",
  "photo_arduino_nano",
  "photo_arduino_uno",
  "photo_dimmer_knob",
  "photo_led_breadboard",
  "photo_multimeter",
  "ser_analyzer_hero",
  "ser_hero",
];

const BRAND_FILES = [
  "ohmie-happy.webp",
  "ohmie-neutral.webp",
  "app-icon-128.png",
  "favicon.png",
  "ohmie-205.webp",
];

const EXPLORER_FILES = ["PCBExplorer.html", "RobotArmExplorer.html"];

let linkedCount = 0;
let skippedCount = 0;

function ensureSymlink({ label, source, dest, type = "file", required = false }) {
  if (!fs.existsSync(source)) {
    if (required) {
      console.error(`[link-curriculum] Missing required source: ${source}`);
      process.exitCode = 1;
      return;
    }
    console.log(`[link-curriculum] Skipping optional missing source: ${source}`);
    skippedCount += 1;
    return;
  }

  fs.mkdirSync(path.dirname(dest), { recursive: true });

  let existing = null;
  try {
    existing = fs.lstatSync(dest);
  } catch {
    existing = null;
  }

  if (existing) {
    if (existing.isSymbolicLink()) {
      const currentTarget = fs.readlinkSync(dest);
      if (path.resolve(path.dirname(dest), currentTarget) === path.resolve(source)) {
        console.log(`[link-curriculum] Up to date: ${label} -> ${source}`);
        linkedCount += 1;
        return;
      }
      fs.unlinkSync(dest);
    } else {
      console.error(
        `[link-curriculum] Refusing to overwrite non-symlink path: ${dest}. Remove it manually if intended.`,
      );
      process.exitCode = 1;
      return;
    }
  }

  fs.symlinkSync(source, dest, type);
  console.log(`[link-curriculum] Linked: ${label} -> ${source}`);
  linkedCount += 1;
}

function resolveImagesetFile(imageName) {
  const imagesetDir = path.join(assetsXcassetsDir, `${imageName}.imageset`);
  if (!fs.existsSync(imagesetDir)) return null;

  const entries = fs
    .readdirSync(imagesetDir)
    .filter((file) => /\.(png|jpg|jpeg|webp)$/i.test(file));
  if (entries.length === 0) return null;

  // Prefer @2x asset, then exact base name, then first available image.
  const twoX = entries.find((file) => new RegExp(`^${imageName}@2x\\.(png|jpg|jpeg|webp)$`, "i").test(file));
  const base = entries.find((file) => new RegExp(`^${imageName}\\.(png|jpg|jpeg|webp)$`, "i").test(file));
  const picked = twoX ?? base ?? entries[0];
  const ext = path.extname(picked).toLowerCase();
  return {
    source: path.join(imagesetDir, picked),
    destFileName: `${imageName}${ext}`,
  };
}

function loadCurriculumImageNames() {
  const assetsManifestPath = path.join(exportDir, "assets-manifest.json");
  try {
    const parsed = JSON.parse(fs.readFileSync(assetsManifestPath, "utf8"));
    if (Array.isArray(parsed.images) && parsed.images.length > 0) {
      return parsed.images.filter((name) => typeof name === "string");
    }
  } catch {
    // Fall back to default list if assets-manifest.json is unavailable.
  }
  return DEFAULT_CURRICULUM_IMAGES;
}

// 1. Core curriculum exports + Lottie + Sounds
const coreLinks = [
  {
    label: "curriculum/manifest.json",
    source: path.join(exportDir, "manifest.json"),
    dest: path.join(curriculumDir, "manifest.json"),
    required: true,
    type: "file",
  },
  {
    label: "curriculum/assets-manifest.json",
    source: path.join(exportDir, "assets-manifest.json"),
    dest: path.join(curriculumDir, "assets-manifest.json"),
    required: true,
    type: "file",
  },
  {
    label: "curriculum/courses",
    source: path.join(exportDir, "courses"),
    dest: path.join(curriculumDir, "courses"),
    required: true,
    type: "dir",
  },
  {
    label: "curriculum/lottie",
    source: path.join(iosAppDir, "Lottie"),
    dest: path.join(curriculumDir, "lottie"),
    required: false,
    type: "dir",
  },
  {
    label: "curriculum/sounds",
    source: path.join(iosAppDir, "Sounds"),
    dest: path.join(curriculumDir, "sounds"),
    required: false,
    type: "dir",
  },
];

for (const item of coreLinks) {
  ensureSymlink(item);
}

// 2. Referenced curriculum images from Assets.xcassets/<name>.imageset/
for (const imageName of loadCurriculumImageNames()) {
  const resolved = resolveImagesetFile(imageName);
  if (!resolved) {
    console.log(
      `[link-curriculum] Skipping optional missing imageset: ${path.join(assetsXcassetsDir, `${imageName}.imageset`)}`,
    );
    skippedCount += 1;
    continue;
  }
  ensureSymlink({
    label: `curriculum/images/${resolved.destFileName}`,
    source: resolved.source,
    dest: path.join(curriculumImagesDir, resolved.destFileName),
    type: "file",
    required: false,
  });
}

// 3. Brand art into public/brand/
for (const fileName of BRAND_FILES) {
  ensureSymlink({
    label: `brand/${fileName}`,
    source: path.join(brandAssetsSourceDir, fileName),
    dest: path.join(brandDir, fileName),
    type: "file",
    required: false,
  });
}

// 4. Interactive HTML explorers & Logic Lab dist into public/labs/
for (const fileName of EXPLORER_FILES) {
  ensureSymlink({
    label: `labs/${fileName}`,
    source: path.join(explorerLessonsDir, fileName),
    dest: path.join(labsDir, fileName),
    type: "file",
    required: false,
  });
}

ensureSymlink({
  label: "labs/logic-lab",
  source: logicLabDistDir,
  dest: path.join(labsDir, "logic-lab"),
  type: "dir",
  required: false,
});

console.log(
  `[link-curriculum] Done (${linkedCount} linked, ${skippedCount} optional skipped) in ${path.join(webAppRoot, "public")}`,
);
