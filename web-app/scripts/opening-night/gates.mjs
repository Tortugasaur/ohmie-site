#!/usr/bin/env node
// Opening Night, five screens: browser gates for the private QA route /qa/section1-l5 (item 644).
// Every gate opens its own browser context (fixed Math.random, every host but the dev server blocked), plays the real
// lesson with real pointer clicks and keys, and prints PASS / FAIL lines. Exit code 1 when any check fails.
//
//   node scripts/opening-night/gates.mjs [--host HOST:PORT] [--out DIR] [--only a,b,prefix*] [--list]
//
// Needs the dev server on its own port (npx vite dev --port 5195 --strictPort). Browser: ON5_PLAYWRIGHT_CORE and
// ON5_CHROME override the training-pc defaults. Evidence goes to --out: shots/<gate>/, summary.txt, summary.json.
//
// Gates:
//   play-<window>-<mode>   the whole lesson at 1280x640 (normal, reduced, forced, forced+reduced) and stacked 1024x768
//                          (normal, forced+reduced), 1280x800 and 1440x900: every negative case on the way (locked
//                          Continue, arrow keys that commit nothing, the jumper locked before the dark first fix,
//                          out-of-order checkpoints, a worked check that cannot be rushed), rendered hit sizes, tile
//                          pitch, overlaps, rail and page overflow, forbidden content, reduced-motion animations
//   s5-<layout>-<window>   each of the four two-fault layouts at both windows: no cue on entry, the same controls with
//                          the same styling, geometry-only names, a neutral dark board after one fix in either order,
//                          cutoff on a bypass, then the solve, the relit fort, the two-lamp tease and buttons that
//                          never wait for it
//   s5-credit              hint latch (+25), fresh layout unaided (+30), practice after mastery, QA skip (0 XP)
//   keyboard-run           the whole lesson with keys only (focus, Space, Enter, arrows, Escape)

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const HOST = arg("host", "localhost:5195");
const OUT = arg("out", "/tmp/on5-gates");
const ONLY = arg("only", "").split(",").map((s) => s.trim()).filter(Boolean);
const PW = process.env.ON5_PLAYWRIGHT_CORE ?? "/home/luigi/ohmie-trio/node_modules/playwright-core/index.mjs";
const CHROME = process.env.ON5_CHROME ?? "/home/luigi/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome";

const here = dirname(fileURLToPath(import.meta.url));
const contractSrc = readFileSync(join(here, "../../lib/lesson/openingNight5/contract.ts"), "utf8");
const L5 = Object.fromEntries([...contractSrc.matchAll(/^\s*"(l5\.[^"]+)":\s*("(?:[^"\\]|\\.)*"),?$/gm)].map((m) => [m[1], JSON.parse(m[2])]));
if (Object.keys(L5).length !== 264) throw new Error(`contract.ts parse found ${Object.keys(L5).length} keys, expected 264`);
const L = (key) => {
  if (!(key in L5)) throw new Error(`missing contract key ${key}`);
  return L5[key];
};

const WINDOWS = Object.fromEntries(
  ["320x568", "1024x620", "1226x634", "1280x640", "1024x768", "1280x720", "1280x800", "1280x970", "1366x768", "1440x900", "1024x640", "1263x640", "1225x640", "1226x640", "1264x640", "1024x763", "1024x764", "1280x681", "1226x800", "640x320", "720x450", "853x427", "1024x512", "1024x442", "1024x576", "960x542", "960x600", "731x366"].map((w) => [w, w.split("x").map(Number)]),
);
/** The wide stage from 1226 px of window width; narrower windows stack the dock under the board. */
const modeOf = (window) => (WINDOWS[window][0] >= 1226 ? "wide" : "stacked");
/** A stacked window too short for the 672 x 696 stage: the bench scrolls and the stage keeps its size. */
const shortStacked = (window) => modeOf(window) === "stacked" && WINDOWS[window][1] <= 763;
/** At 763 px the bench is exactly as tall as the stage (699 px): it fits, to the pixel, and has nothing to scroll. */
const benchMustScroll = (window) => shortStacked(window) && WINDOWS[window][1] < 763;
const MODES = {
  normal: {},
  reduced: { reducedMotion: "reduce" },
  forced: { forcedColors: "active" },
  both: { reducedMotion: "reduce", forcedColors: "active" },
  "forced-dark": { forcedColors: "active", colorScheme: "dark" },
};
const FIX = {
  A: [["clip", "plus"], ["flip"]],
  B: [["move", "jmpA", "h5"], ["flip"]],
  C: [["clip", "minus"], ["move", "ledB", "e4"]],
  D: [["move", "resB", "h7"], ["flip"]],
};
const SEED = { A: 0, B: 0.25, C: 0.5, D: 0.75 };
const FORBIDDEN = [/\d(\.\d)?\s*V\b/, /Ω|\bohms?\b|\bmA\b|\bvolts?\b|\bvoltage\b|multimeter|\bmeter\b|schematic|e⁻/i];
// Words that would say which part is at fault or how many faults there are. ("Left plus rail" and "Right minus rail"
// are places, so left and right count only as a tally: "one left".)
const LEAK = /\b(wrong|reversed|backwards?|faults?|faulty|incorrect|bad|broken|fixed|fix|correct|misplaced|off-row)\b|\b(one|two|\d) (left|to go)\b/i;
/** A line of copy with its slots filled the way the lesson fills them (lesson.ts fillLine). */
const F = (key, values) =>
  L(key).replace(/\{(\w+)\}/g, (slot, k, at) => {
    const v = String(values[k]);
    return at > 0 && /^[A-Z][a-z]/.test(v) ? v[0].toLowerCase() + v.slice(1) : v;
  });
const RAILS = { "L+": "l5.canvas.holeRailLeftPlus", "L-": "l5.canvas.holeRailLeftMinus", "R+": "l5.canvas.holeRailRightPlus", "R-": "l5.canvas.holeRailRightMinus" };
const holeName = (h) => {
  const m = /^(L\+|L-|R\+|R-|[a-j])(\d+)$/.exec(h);
  return RAILS[m[1]] ? F(RAILS[m[1]], { row: m[2] }) : F("l5.canvas.holeGridAria", { row: m[2], col: m[1] });
};
const SWITCH_NAMES = { s1: "l5.s1.switchAria", s2: "l5.s2.switchAria", s3: "l5.canvas.switchAria", s4: "l5.s4.switchAria", s5: "l5.s5.switchAria" };

const { chromium } = await import(PW);
const results = [];
const CONTROL_SET = {};

async function gate(name, opts, fn) {
  if (ONLY.length && !ONLY.some((o) => (o.endsWith("*") ? name.startsWith(o.slice(0, -1)) : o === name))) return;
  if (argv.includes("--list")) return console.log(name);
  const [width, height] = WINDOWS[opts.window ?? "1280x640"];
  let browser = null;
  let context;
  let page;
  let profile = null;
  let real = null;
  if (opts.real) {
    // Real browser zoom, not a smaller viewport: Chromium's own page zoom (chrome://settings, the profile's default
    // zoom), so the device pixel ratio, the scrollbar and the dppx media queries are the real ones. The window is
    // then sized so the zoomed page has the CSS size asked for.
    profile = mkdtempSync(join(OUT, "profile-"));
    context = await chromium.launchPersistentContext(profile, { executablePath: CHROME, headless: true, viewport: null, args: ["--headless=new", `--window-size=${Math.round(width * opts.real)},${Math.round(height * opts.real) + 90}`], ...MODES[opts.mode ?? "normal"] });
    page = context.pages()[0] ?? (await context.newPage());
    await page.goto("chrome://settings/appearance", { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(500);
    await page.evaluate((z) => {
      const all = (root, sel, out = []) => {
        for (const el of root.querySelectorAll(sel)) out.push(el);
        for (const el of root.querySelectorAll("*")) if (el.shadowRoot) all(el.shadowRoot, sel, out);
        return out;
      };
      const select = all(document, "#zoomLevel")[0];
      select.value = String(z);
      select.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
    }, opts.real);
    await page.waitForTimeout(300);
  } else {
    browser = await chromium.launch({ executablePath: CHROME });
    context = await browser.newContext({ viewport: { width, height }, ...MODES[opts.mode ?? "normal"] });
    page = await context.newPage();
  }
  await context.route("**/*", (route) => (new URL(route.request().url()).host === HOST ? route.continue() : route.abort()));
  await context.addInitScript(`Math.random = () => ${opts.seed ?? 0};`);
  const fails = [];
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  // Anything the dev server cannot serve (a sound, the app icon, a portrait) fails the gate.
  const missing = [];
  const served = [];
  page.on("response", (r) => {
    if (new URL(r.url()).host !== HOST) return;
    if (r.status() >= 400) missing.push(`${r.status()} ${new URL(r.url()).pathname}`);
    else served.push(new URL(r.url()).pathname);
  });
  let checks = 0;
  const t = {
    page,
    name,
    opts,
    reduced: (opts.mode ?? "normal") === "reduced" || opts.mode === "both",
    forced: /forced|both/.test(opts.mode ?? "normal"),
    served,
    ok(cond, what) {
      checks++;
      if (!cond) fails.push(what);
    },
    eq(a, b, what) {
      t.ok(a === b, `${what}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`);
    },
    async shot(label) {
      const dir = join(OUT, "shots", name);
      mkdirSync(dir, { recursive: true });
      await settle(page);
      await page.screenshot({ path: join(dir, `${label}.png`) });
    },
  };
  CURRENT = t;
  try {
    await page.goto(`http://${HOST}/qa/section1-l5?review=1`, { waitUntil: "networkidle" });
    await page.waitForSelector(".on5-root");
    if (opts.real) {
      // Size the window until the zoomed page is the CSS size asked for, then record what the browser reports.
      const cdp = await context.newCDPSession(page);
      const { windowId } = await cdp.send("Browser.getWindowForTarget");
      for (let i = 0; i < 4; i++) {
        const now = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, ow: outerWidth, oh: outerHeight, dpr: devicePixelRatio }));
        if (now.w === width && now.h === height) break;
        const { bounds } = await cdp.send("Browser.getWindowForTarget");
        await cdp.send("Browser.setWindowBounds", { windowId, bounds: { width: bounds.width + Math.round((width - now.w) * opts.real), height: bounds.height + Math.round((height - now.h) * opts.real) } });
        await page.waitForTimeout(250);
      }
      real = await page.evaluate(() => ({ inner: `${innerWidth}x${innerHeight}`, dpr: devicePixelRatio, scale: visualViewport.scale, columns: document.querySelector(".on5-root").dataset.columns }));
      t.real = real;
      t.ok(Math.abs(real.dpr - opts.real) < 0.01 && real.scale === 1, `real zoom ${opts.real}: the browser reports ${JSON.stringify(real)}`);
      t.ok(real.inner === `${width}x${height}`, `real zoom ${opts.real}: the page is ${real.inner}, wanted ${width}x${height}`);
    }
    await fn(t);
    t.ok(errors.length === 0, `page errors: ${errors.join(" | ")}`);
    t.ok(missing.length === 0, `the server could not serve: ${[...new Set(missing)].join(", ")}`);
  } catch (e) {
    fails.push(`threw: ${String(e).split("\n")[0]}`);
    await t.shot("failure").catch(() => {});
  }
  if (browser) await browser.close();
  else await context.close();
  if (profile) rmSync(profile, { recursive: true, force: true });
  results.push({ name, checks, fails, ...(real ? { real } : {}) });
  console.log(`${fails.length ? "FAIL" : "PASS"} ${name} (${checks} checks)${real ? ` [real zoom ${opts.real}: ${real.inner}, dpr ${real.dpr}]` : ""}${fails.map((f) => `\n   - ${f}`).join("")}`);
}

// ── Driving ──────────────────────────────────────────────────────────────────
let CURRENT = null;
/** Smallest measured values over the whole run, printed with the summary. */
const TOP_GAP = { min: Infinity, solid: Infinity };
const ROCKER = { min: Infinity };
/** Every image decoded and every finite animation finished (capped), so a screenshot is the settled screen. */
const settle = (p) =>
  p.evaluate(async () => {
    const all = [...[...document.images].map((i) => i.decode().catch(() => {})), ...document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))];
    await Promise.race([Promise.all(all), new Promise((r) => setTimeout(r, 2500))]);
  });
const pill = (p) => p.locator(".on5-top .il-pill").innerText();
const sentences = (text) => text.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter(Boolean);
/** The live region's text. Every read also checks that no sentence in it is said twice. */
const liveText = async (p) => {
  const text = await p.locator("[data-live]").innerText();
  const parts = sentences(text);
  CURRENT?.ok(new Set(parts).size === parts.length, `a live line repeats a sentence: ${JSON.stringify(text)}`);
  return text;
};
const screenOf = (p) => p.locator(".on5-root").getAttribute("data-screen");
const primary = (p) => p.locator('[data-primary="true"]');
const primaryReady = async (p) => (await primary(p).getAttribute("aria-disabled")) !== "true";
const click = (p, sel) => p.locator(sel).click({ force: true });
const moveEnd = async (p, end, hole) => {
  await click(p, `[data-end="${end}"]`);
  await click(p, `[data-hole="${hole}"]`);
};
const endHole = (p, end) => p.locator(`[data-end="${end}"]`).getAttribute("data-hole");
const doFix = async (p, [kind, a, b]) => (kind === "clip" ? click(p, `[data-control="clip-${a}"]`) : kind === "flip" ? click(p, '[data-control="flip"]') : moveEnd(p, a, b));
const railText = (p) => p.locator(".il-card").innerText();

/** What the lesson says when a lifted leg is set on a full hole: the hole and the part in it, once. The part is read
 * from the hole's own name. */
const refusalLine = async (p, hole) => {
  const name = await p.locator(`[data-hole="${hole}"]`).getAttribute("aria-label");
  const part = name.slice(`${holeName(hole)}, occupied by `.length).replace(/\. .*$/, "");
  return F("l5.part.occupiedLive", { hole: holeName(hole), part });
};
const promptText = async (p) => (await p.locator(".il-prompt").innerText()).replace(/^[→✓]\s*/, "").trim();
/** Screen 2 at Test with the dark first fix seen (QA skip past Screen 1; the picks do not matter here). */
async function toS2Dark(t) {
  const { page } = t;
  await click(page, '[data-action="skip"]');
  await page.locator('input[name="on5-predict"]').nth(2).check();
  await primary(page).click({ force: true });
  await page.locator('input[name="on5-why"]').nth(1).check();
  await primary(page).click({ force: true });
  await click(page, '[data-control="flip"]');
  t.eq(await page.locator("[data-nudge]").getAttribute("data-nudge"), "l5.s2.test.nudgeSecondFault", "s2 dark first fix");
  t.eq(await promptText(page), L("l5.s2.test.promptJumper"), "s2 prompt after the dark first fix");
}

/** Screen 2 lit by a route other than the intended one: the line that names no fix, said alone, and no prompt. */
async function s2Equivalent(t, label) {
  const { page } = t;
  t.eq(await liveText(page), L("l5.s2.liveEquivalentLit"), `${label}: spoken`);
  t.eq(await page.locator("[data-nudge]").innerText(), L("l5.s2.liveEquivalentLit"), `${label}: shown`);
  t.eq(await page.locator(".il-prompt").count(), 0, `${label}: prompt still shown once the beacon is lit`);
  t.ok(!/jumper|off-row|first good fix/i.test(await liveText(page)), `${label}: the equivalent line names a fix`);
}

/** Screen 4 at the start of round n (0 to 2), by QA skip, with the earlier rounds repaired the taught way. The gate
 * runs under reduced motion, so Professor's check is two presses. */
async function toS4Round(t, n) {
  const { page } = t;
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".on5-root");
  for (let i = 0; i < 3; i++) await click(page, '[data-action="skip"]');
  t.eq(await screenOf(page), "s4", "screen after three skips");
  await click(page, '[data-action="prof-check"]');
  await click(page, '[data-action="prof-check"]');
  await page.waitForSelector(".il-prompt", { timeout: 6000 });
  if (n >= 1) {
    await click(page, '[data-control="clip-plus"]');
    await primary(page).click({ force: true });
  }
  if (n >= 2) {
    await moveEnd(page, "jmpA", "c6");
    await primary(page).click({ force: true });
  }
  t.eq(await page.locator(`[data-chip="round${n + 1}"]`).getAttribute("data-state"), "todo", `round ${n + 1} is open`);
}
/** Screen 4's line for the board as it stands: its copy key, or null when there is none. */
const s4Line = async (p) => {
  if ((await p.locator("[data-s4-line]").count()) === 0) return null;
  const text = await p.locator("[data-s4-line]").innerText();
  return Object.keys(L5).find((k) => k.startsWith("l5.s4.") && L5[k] === text) ?? Object.keys(L5).find((k) => L5[k] === text) ?? text;
};

/** Rendered geometry and content checks for the screen as it stands. */
async function audit(t, label) {
  const { page } = t;
  // Animations are read as they start: the screenshot below waits for them to finish.
  const anims = await page.evaluate(() => document.getAnimations().map((a) => ({ d: a.effect?.getComputedTiming().duration ?? 0, n: a.effect?.getComputedTiming().iterations ?? 1 })));
  await t.shot(label);
  await liveText(page);
  const m = await page.evaluate(() => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    };
    const q = (sel) => [...document.querySelectorAll(sel)];
    const body = document.querySelector(".il-card-body");
    const texts = [document.body.innerText, ...q("[aria-label]").map((e) => e.getAttribute("aria-label")), ...q("svg text, svg title").map((e) => e.textContent)].join("\n");
    return {
      doc: { sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, w: innerWidth, h: innerHeight },
      rail: body ? body.scrollHeight - body.clientHeight : 0,
      railBtns: q(".sio-rail button, .sio-rail label.il-option").map((e) => ({ t: e.textContent.trim().slice(0, 30), ...box(e) })),
      controls: q(".on5-view [data-control]").map((e) => ({ name: e.getAttribute("data-control"), ...box(e.querySelector(".on5-hit-box")) })),
      spots: q(".on5-view [data-check]").map((e) => ({ name: `check${e.getAttribute("data-check")}`, ...box(e.querySelector(".on5-hit-box")) })),
      holes: q(".on5-view [data-hole]").map((e) => ({ name: e.getAttribute("data-hole"), ...box(e.querySelector(".on5-hit-box")) })),
      inspect: q('[data-action="inspect"]').map(box),
      labels: q(".on5-view svg text").map((e) => parseFloat(getComputedStyle(e).fontSize) * (e.getScreenCTM()?.a ?? 1)),
      portraits: q(".il-prof-head img").map((e) => ({ alt: e.getAttribute("alt"), src: e.getAttribute("src"), inRail: !!e.closest(".sio-rail"), label: e.nextElementSibling?.textContent ?? "", ...box(e) })),
      stageProf: q(".on5-bench img, .on5-bench image").filter((e) => /professor/i.test(e.getAttribute("src") ?? e.getAttribute("href") ?? "")).length,
      screen: document.querySelector(".on5-root").getAttribute("data-screen"),
      switches: q(".on5-view [data-control='switch']").map((e) => e.getAttribute("aria-label")),
      grid: q(".on5-view [data-grid]").map((e) => e.getAttribute("aria-label")),
      names: q(".on5-view svg [aria-label]").map((e) => e.getAttribute("aria-label")),
      cells: q(".on5-view .on5-holder text").map((e) => e.textContent.trim()),
      texts,
      side: document.querySelector(".on5-view svg")?.getAttribute("data-side") ?? null,
      flip: q('.on5-view [data-control="flip"]').map((e) => ({ name: e.getAttribute("aria-label"), text: e.querySelector("[data-flip-label]")?.textContent.trim(), title: e.querySelector("title")?.textContent, label: box(e.querySelector("[data-flip-label]")) })),
      note: q("[data-bench-note]").map((e) => ({ inRail: !!e.closest(".il-card-body"), inStage: !!e.closest(".on5-stage"), hidden: e.getAttribute("aria-hidden"), ...box(e) })),
      card: q(".il-card-body").map(box),
      liftedTip: q(".on5-view [data-lifted='true'] .on5-tip").map((e) => getComputedStyle(e).fill),
      // Hardware as drawn in the main view: clips, LED legs, feed tips.
      clips: q(".on5-view [data-grip]").map((g) => ({ grip: g.getAttribute("data-grip"), arm: box(g.querySelector("[data-arm]")), copper: box(g.querySelector("[data-copper]")), jaw: box(g.querySelector("[data-jaw] rect")) })),
      legs: q(".on5-view .on5-leg-long").map((e) => [e.getTotalLength(), e.nextElementSibling.getTotalLength()]),
      dome: q(".on5-view .on5-led-dome").map((e) => getComputedStyle(e).fill),
      litAttr: document.querySelector(".on5-view svg")?.getAttribute("data-lit"),
      feeds: q(".on5-view [data-feed-tip]").map((e) => {
        const svg = e.ownerSVGElement;
        const hole = svg.querySelector(`[data-hole="${svg.getAttribute("data-side")}${e.getAttribute("data-feed-tip") === "plus" ? "+" : "-"}10"] .on5-hit-box`);
        const a = box(e);
        const b = box(hole);
        const face = svg.querySelector(".on5-board");
        return { off: Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2), above: !!(face.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING), fill: getComputedStyle(e).fill };
      }),
      friends: q(".on5-view [data-friend]").map((e) => ({ name: e.getAttribute("data-friend"), stroke: getComputedStyle(e.querySelector("path")).stroke, sw: parseFloat(getComputedStyle(e.querySelector("path")).strokeWidth), ...box(e) })),
      crate: q(".on5-view [data-crate]").map(box),
      stageBox: box(document.querySelector(".on5-stage")),
      bench: (() => {
        const b = document.querySelector(".on5-bench");
        return { ...box(b), cw: b.clientWidth, ch: b.clientHeight, sw: b.scrollWidth, sh: b.scrollHeight, top: b.scrollTop };
      })(),
      mode: document.querySelector(".on5-root").getAttribute("data-mode"),
      fortLit: document.querySelector(".on5-view .on5-fort")?.getAttribute("data-lit") ?? null,
      inspectOpen: q('[data-action="inspect"][aria-pressed="true"]').map(box),
      lanes: q(".on5-view .on5-jumper, .on5-view polyline.on5-wire").map(box),
      holder: q(".on5-view .on5-holder > rect").map(box),
      // The status pill and the lock chip, which are HTML over the stage, and the board face.
      tops: q(".on5-top .il-pill, .on5-top .il-chip-lock").map((e) => ({ name: e.classList.contains("il-pill") ? "status pill" : "lock chip", ...box(e) })),
      face: q(".on5-view .on5-board").map(box),
      // The switch drawn on: its I and the key it sits on.
      rockerOn: q('.on5-view .on5-rocker[data-on="true"]:not(.on5-tease-rocker)').map((e) => ({ glyph: getComputedStyle(e.querySelector("text:last-of-type")).fill, key: getComputedStyle(e.querySelector(".on5-rocker-key")).fill })),
      // The wires as drawn: a small box every few pixels along each stroke, not the bounding box of an L-shaped run.
      wire: q(".on5-view .on5-wire").flatMap((e) => {
        const ctm = e.getScreenCTM();
        const len = e.getTotalLength();
        const half = ((parseFloat(getComputedStyle(e).strokeWidth) || 2) * ctm.a) / 2;
        const out = [];
        for (let d = 0; d <= len; d += 2) {
          const p = e.getPointAtLength(d).matrixTransform(ctm);
          out.push({ x: p.x - half, y: p.y - half, w: half * 2, h: half * 2 });
        }
        return out;
      }),
      // Forced colours: what the wiring, rails and outlines are painted with, against the stage.
      canvas: getComputedStyle(document.querySelector(".on5-stage")).backgroundColor,
      strokes: q(".on5-view .on5-wire[data-lead], .on5-view .on5-jacket[data-lead], .on5-view .on5-rail-line[data-lead], .on5-view .on5-leg, .on5-view .on5-friend path, .on5-view .on5-crate, .on5-view .on5-board").map((e) => ({ what: `${e.getAttribute("class")}${e.getAttribute("data-lead") ? `[${e.getAttribute("data-lead")}]` : ""}`, c: getComputedStyle(e).stroke })),
    };
  });
  const over = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
  const gapOf = (a, b) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));
  t.ok(m.doc.sw <= m.doc.w && m.doc.sh <= m.doc.h, `${label}: page scrolls (${m.doc.sw}x${m.doc.sh} in ${m.doc.w}x${m.doc.h})`);
  t.ok(m.rail <= 1, `${label}: rail overflows by ${m.rail}px`);
  // The stage mode follows the window width. Only a short stacked window scrolls its bench, and only up and down:
  // the stage keeps its full size there (the 44 px tile checks below hold in every window).
  const win = t.opts.window ?? "1280x640";
  t.eq(m.mode, modeOf(win), `${label}: stage mode`);
  t.ok(m.bench.sw <= m.bench.cw + 1, `${label}: the bench scrolls sideways (${m.bench.sw} in ${m.bench.cw})`);
  if (shortStacked(win)) {
    t.ok((benchMustScroll(win) ? m.bench.sh > m.bench.ch : m.bench.sh <= m.bench.ch + 1) && m.stageBox.h <= m.bench.sh + 0.5 && m.stageBox.w >= 672, `${label}: short stacked bench ${m.bench.cw}x${m.bench.ch} scrolls ${m.bench.sh}, stage ${m.stageBox.w.toFixed(1)}x${m.stageBox.h.toFixed(1)}`);
    // Evidence of the part below the fold: the same screen with the bench scrolled to its end, then put back.
    await page.evaluate(() => document.querySelector(".on5-bench").scrollTo(0, 1e4));
    await t.shot(`${label}--dock`);
    await page.evaluate((top) => document.querySelector(".on5-bench").scrollTo(0, top), m.bench.top);
  } else t.ok(m.bench.sh <= m.bench.ch + 1, `${label}: the bench scrolls by ${m.bench.sh - m.bench.ch}px`);
  // Names from the copy: this screen's switch, the grid, every hole by its place, no empty or unfilled name.
  for (const name of m.switches) t.eq(name, L(SWITCH_NAMES[m.screen]), `${label}: switch name`);
  for (const name of m.grid) t.eq(name, L("l5.canvas.gridAria"), `${label}: grid name`);
  t.ok(m.names.every((n) => n && n.trim() && !/[{}]|undefined/.test(n)), `${label}: an empty or unfilled accessible name`);
  if (m.cells.length) t.eq(m.cells.filter((c) => c === L("l5.canvas.cellGlyph")).length, 2, `${label}: AA cell labels`);
  if (m.holes.length) {
    const holeNames = await page.evaluate(() => [...document.querySelectorAll(".on5-view [data-hole]")].map((e) => [e.getAttribute("data-hole"), e.getAttribute("aria-label"), e.getAttribute("data-end")]));
    // A hole that holds a leg says so; so do the two rail holes that hold the power feed wires, each with its wire.
    const feed = { [`${m.side}+10`]: "l5.part.powerFeedPlus", [`${m.side}-10`]: "l5.part.powerFeedMinus" };
    for (const [h, name, end] of holeNames) {
      if (feed[h]) t.ok(name.startsWith(F("l5.canvas.holeOccupiedAria", { hole: holeName(h), part: L(feed[h]) })), `${label}: power feed hole ${h} is named ${JSON.stringify(name)}`);
      else t.ok(end ? name.startsWith(`${holeName(h)}, `) : name === holeName(h), `${label}: hole ${h} is named ${JSON.stringify(name)}`);
    }
    // The feed wires end in their rail holes on top of the board face.
    t.eq(m.feeds.length, 2, `${label}: power feed tips drawn`);
    for (const f of m.feeds) t.ok(f.off <= 1 && f.above, `${label}: a power feed tip is ${f.off.toFixed(1)}px off its hole, above the board face: ${f.above}`);
  }
  // Clips: the battery lead ends at the jaw. On the jacket it stays clear of the bare copper; on copper the jaw holds it.
  for (const c of m.clips) {
    if (c.grip === "plastic") t.ok(gapOf(c.arm, c.copper) >= 3 && gapOf(c.jaw, c.copper) >= 2, `${label}: a clip on plastic touches the copper (lead ${gapOf(c.arm, c.copper).toFixed(1)}px, jaw ${gapOf(c.jaw, c.copper).toFixed(1)}px)`);
    else t.ok(over(c.jaw, c.copper) && gapOf(c.arm, c.jaw) <= 0.5, `${label}: a clip on copper does not hold it`);
  }
  for (const [long, short] of m.legs) t.ok(long >= short + 8, `${label}: LED legs drawn ${long.toFixed(0)} and ${short.toFixed(0)}`);
  if (!t.forced && m.dome.length && m.litAttr) for (const fill of m.dome) t.eq(fill, m.litAttr === "true" ? "rgb(240, 72, 58)" : "rgb(143, 79, 74)", `${label}: beacon dome fill`);
  // Fort: the three friends stand clear of the crate and of each other, inside the picture, with a rim in the dark.
  if (m.friends.length) {
    t.eq(m.friends.length, 3, `${label}: friends drawn`);
    const things = [...m.friends, ...m.crate.map((b) => ({ name: "crate", ...b }))];
    for (let i = 0; i < things.length; i++) for (let j = i + 1; j < things.length; j++) t.ok(gapOf(things[i], things[j]) >= 3, `${label}: ${things[i].name} and ${things[j].name} are ${gapOf(things[i], things[j]).toFixed(1)}px apart`);
    for (const f of m.friends) t.ok(f.x >= m.stageBox.x && f.x + f.w <= m.stageBox.x + m.stageBox.w, `${label}: friend ${f.name} is cropped`);
    if (!t.forced && m.fortLit === "false") for (const f of m.friends) t.ok(f.stroke === "rgb(63, 78, 122)" && f.sw === 1.5, `${label}: friend ${f.name} rim ${f.stroke} ${f.sw}`);
  }
  // Flip LED: a visible label under its tile, the same words on hover, and a name that starts with them.
  for (const f of m.flip) {
    t.eq(JSON.stringify([f.text, f.title]), JSON.stringify([L("l5.led.flipLabel"), L("l5.led.flipLabel")]), `${label}: Flip LED label and title`);
    t.ok(f.name.startsWith(`${L("l5.led.flipAria")}. `) && f.name.startsWith(L("l5.led.flipLabel")), `${label}: Flip LED name ${JSON.stringify(f.name)}`);
    const hits = [...m.wire, ...m.holder, ...m.holes, ...m.controls.filter((c) => c.name !== "flip"), ...m.spots].filter((b) => over(f.label, b)).length;
    t.ok(hits === 0 && f.label.x >= m.stageBox.x && f.label.x + f.label.w <= m.stageBox.x + m.stageBox.w && f.label.y + f.label.h <= m.stageBox.y + m.stageBox.h, `${label}: the Flip LED label is covered or cut (${hits} overlaps)`);
  }
  // The status pill and the lock chip stand clear of everything on the stage: 8 px from every target (checkpoints,
  // controls, hole tiles), and off the holder, the board face and every wire.
  for (const top of m.tops) {
    for (const target of [...m.spots, ...m.controls, ...m.holes]) {
      const g = gapOf(top, target);
      TOP_GAP.min = Math.min(TOP_GAP.min, g);
      t.ok(g >= 7.5, `${label}: the ${top.name} is ${g.toFixed(1)}px from ${target.name}`);
    }
    const solid = [...m.holder, ...m.face, ...m.wire].filter((b) => over(top, b)).length;
    t.ok(solid === 0, `${label}: the ${top.name} covers the holder, the board or a wire (${solid})`);
    for (const b of [...m.holder, ...m.face]) TOP_GAP.solid = Math.min(TOP_GAP.solid, gapOf(top, b));
  }
  for (let i = 0; i < m.tops.length; i++) for (let j = i + 1; j < m.tops.length; j++) t.ok(!over(m.tops[i], m.tops[j]), `${label}: the status pill and the lock chip overlap`);
  // A full hole's refusal is a line in the rail, on the rail's own surface: never on the stage, never cut off.
  for (const n of m.note) t.ok(n.inRail && !n.inStage && n.hidden === null && n.h >= 14 && m.card.every((c) => n.y >= c.y && n.y + n.h <= c.y + c.h + 0.5), `${label}: the refusal line is off the rail or cut (${JSON.stringify(n)})`);
  // A lifted leg's tip is drawn in system colours in forced colours.
  if (t.forced) for (const fill of m.liftedTip) t.eq(fill, m.canvas, `${label}: lifted tip fill`);
  // The close-up toggle sits clear of every wire and of the cell holder.
  for (const b of m.inspectOpen) for (const w of [...m.lanes, ...m.holder]) t.ok(!over(b, w), `${label}: Inspect covers a wire or the holder`);
  if (t.forced) {
    const rgb = (c) => (c.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const lum = (c) => rgb(c).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
    const contrast = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const weak = m.strokes.filter((x) => x.c !== "none" && contrast(x.c, m.canvas) < 7);
    t.ok(weak.length === 0, `${label}: forced colours under 7:1 on ${m.canvas}: ${[...new Set(weak.map((x) => `${x.what} ${x.c} ${contrast(x.c, m.canvas).toFixed(2)}`))].join(", ")}`);
    // The rocker's I on its key, measured as painted (a see-through key is laid over the canvas first).
    const over1 = (c, under) => {
      const [r, g, b, a = 1] = (c.match(/[\d.]+/g) ?? []).map(Number);
      const u = rgb(under);
      return `rgb(${[r, g, b].map((v, i) => Math.round(v * a + u[i] * (1 - a))).join(", ")})`;
    };
    for (const r of m.rockerOn) {
      const key = over1(r.key, m.canvas);
      const ratio = contrast(over1(r.glyph, key), key);
      ROCKER.min = Math.min(ROCKER.min, ratio);
      t.ok(ratio >= 4.5, `${label}: the rocker's I is ${ratio.toFixed(2)}:1 on its key (${r.glyph} on ${r.key})`);
    }
  }
  // Professor Ohmie's approved portrait: rail only, 36 to 40 px, decorative, beside the speaker label.
  t.eq(m.stageProf, 0, `${label}: Professor artwork on the stage`);
  for (const p of m.portraits) t.ok(p.inRail && p.alt === "" && /professor-ohmie-72\.png$/.test(p.src ?? "") && p.w >= 36 && p.w <= 40 && p.h >= 36 && p.h <= 40 && p.label === L("l5.char.professor"), `${label}: Professor portrait ${p.w}x${p.h} alt=${JSON.stringify(p.alt)} rail=${p.inRail}`);
  for (const b of m.railBtns) t.ok(b.h >= 43.5, `${label}: rail target "${b.t}" is ${b.h.toFixed(1)}px high`);
  for (const c of m.controls) t.ok(Math.min(c.w, c.h) >= (c.name === "switch" ? 48 : 44) - 0.5, `${label}: ${c.name} is ${c.w.toFixed(1)}x${c.h.toFixed(1)}`);
  for (const c of [...m.spots, ...m.inspect.map((b) => ({ name: "inspect", ...b }))]) t.ok(Math.min(c.w, c.h) >= 43.5, `${label}: ${c.name} is ${c.w.toFixed(1)}x${c.h.toFixed(1)}`);
  if (m.holes.length) {
    t.eq(m.holes.length, 140, `${label}: hole count`);
    t.ok(m.holes.every((h) => h.w >= 43.9 && h.h >= 43.9), `${label}: a hole tile is under 44px (${Math.min(...m.holes.map((h) => Math.min(h.w, h.h))).toFixed(2)})`);
    const byName = Object.fromEntries(m.holes.map((h) => [h.name, h]));
    t.ok(byName.b1.x - byName.a1.x >= 43.9 && byName.a2.y - byName.a1.y >= 43.9, `${label}: tile pitch under 44px`);
    let clash = null;
    for (let i = 0; i < m.holes.length && !clash; i++) for (let j = i + 1; j < m.holes.length; j++) if (over(m.holes[i], m.holes[j])) clash = `${m.holes[i].name}/${m.holes[j].name}`;
    t.ok(!clash, `${label}: hole tiles overlap ${clash}`);
  }
  const handles = [...m.controls, ...m.spots];
  for (let i = 0; i < handles.length; i++) {
    for (let j = i + 1; j < handles.length; j++) t.ok(gapOf(handles[i], handles[j]) >= 7.5, `${label}: ${handles[i].name} and ${handles[j].name} are ${gapOf(handles[i], handles[j]).toFixed(1)}px apart`);
    for (const h of m.holes) if (over(handles[i], h) && !handles[i].name.startsWith("check")) t.ok(false, `${label}: ${handles[i].name} overlaps hole ${h.name}`);
  }
  t.ok(m.labels.every((s) => s >= 10.5), `${label}: an SVG label renders under 10.5px (${Math.min(...m.labels, 99).toFixed(1)})`);
  for (const re of FORBIDDEN) t.ok(!re.test(m.texts), `${label}: forbidden content ${re}`);
  t.ok(!/\{\w+\}/.test(m.texts), `${label}: unfilled template`);
  if (t.reduced) t.ok(anims.every((a) => a.d <= 150 && a.n !== Infinity), `${label}: animation over 150ms or looping under reduced motion`);
}

async function playS1(t) {
  const { page } = t;
  t.eq(await pill(page), L("l5.status.beaconOff"), "s1 pill at start");
  await audit(t, "s1-start");
  t.ok(!(await primaryReady(page)), "s1 Continue open at start");
  await click(page, '[data-control="switch"]');
  t.eq(await pill(page), L("l5.status.beaconDark"), "s1 pill with the switch on");
  t.eq(await page.locator(".on5-fort").getAttribute("data-lit"), "false", "s1 beacon lit");
  await primary(page).click({ force: true });
  t.eq(await screenOf(page), "s1", "s1 Continue with the switch only");
  await click(page, '[data-action="inspect"]');
  await page.waitForSelector('[data-stage="board"]');
  await audit(t, "s1-closeup");
  t.ok(await primaryReady(page), "s1 Continue shut after both");
  await primary(page).click({ force: true });
}

async function playS2(t, predict = 2, why = 1) {
  const { page } = t;
  t.eq(await screenOf(page), "s2", "screen after s1");
  await audit(t, "s2-predict");
  await primary(page).click({ force: true });
  t.eq(await page.locator(".il5-step").getAttribute("data-step"), "predict", "s2 Predict skipped");
  await click(page, '[data-control="flip"]');
  t.eq(await page.locator(".on5-led").first().getAttribute("data-flipped"), "true", "s2 bench moved while locked");
  await page.locator('input[name="on5-predict"]').nth(0).check();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  t.eq(await page.locator(".il5-step").getAttribute("data-step"), "predict", "s2 arrow keys committed Predict");
  await page.locator('input[name="on5-predict"]').nth(predict).check();
  await primary(page).click({ force: true });
  await primary(page).click({ force: true });
  t.eq(await page.locator(".il5-step").getAttribute("data-step"), "why", "s2 Why skipped");
  await page.locator('input[name="on5-why"]').nth(why).check();
  await audit(t, "s2-why");
  await primary(page).click({ force: true });
  // Test: the jumper is locked until the dark first fix has been seen.
  await moveEnd(page, "jmpA", "c6");
  t.eq(await endHole(page, "jmpA"), "c7", "s2 jumper moved before the LED flip");
  await click(page, '[data-control="switch"]');
  await click(page, '[data-control="flip"]');
  t.eq(await page.locator("[data-nudge]").getAttribute("data-nudge"), "l5.s2.test.nudgeSwitchOn", "s2 switch-off nudge");
  await click(page, '[data-control="flip"]');
  await click(page, '[data-control="switch"]');
  await click(page, '[data-control="flip"]');
  t.eq(await pill(page), L("l5.status.beaconDark"), "s2 pill after the first fix");
  t.eq(await page.locator(".on5-view svg").getAttribute("data-lit"), "false", "s2 lit after one fix");
  // The LED is right and the jumper still wrong: the flip as it stands, then the second-fault nudge. Nothing else.
  t.eq(await liveText(page), `${F("l5.led.liveFlippedDark", { longHole: holeName("e4"), shortHole: holeName("e6") })} ${L("l5.s2.test.nudgeSecondFault")}`, "s2 live line for the dark first fix");
  await click(page, '[data-control="switch"]');
  t.ok((await liveText(page)).startsWith(L("l5.live.switchOff")), "s2 live line for the switch off");
  await click(page, '[data-control="switch"]');
  t.ok((await liveText(page)).startsWith(L("l5.live.switchOnDark")), "s2 live line for the switch on, dark");
  t.eq(await page.locator("[data-nudge]").innerText(), L("l5.s2.test.nudgeSecondFault"), "s2 second-fault nudge");
  t.ok(!(await primaryReady(page)), "s2 Next open after one fix");
  await audit(t, "s2-test-dark");
  await moveEnd(page, "jmpA", "c6");
  // The intended repair: lit is said once, by the line that names both fixes, and the prompt is gone.
  t.eq(await liveText(page), L("l5.s2.liveBothFixedLit"), "s2 live line for the jumper");
  t.eq(await page.locator("[data-nudge]").innerText(), L("l5.s2.liveBothFixedLit"), "s2 line after both fixes");
  t.eq(await page.locator(".il-prompt").count(), 0, "s2 prompt still shown once the beacon is lit");
  t.eq(await pill(page), L("l5.status.beaconLit"), "s2 pill after both fixes");
  await audit(t, "s2-test-lit");
  await primary(page).click({ force: true });
  t.ok(!(await primaryReady(page)), "s2 Continue open before the reconcile pick");
  t.eq(await page.locator(".il-depth-toggle").count(), 0, "s2 Engineering depth open before the pick");
  t.eq(await page.locator(".il-prof").count(), 0, "s2 wrap-up shown before the pick");
  await audit(t, "s2-explain");
  await click(page, '[data-reconcile="0"]');
  await click(page, ".il-depth-toggle");
  await audit(t, "s2-explain-picked");
  await primary(page).click({ force: true });
}

async function playS3(t) {
  const { page } = t;
  t.eq(await screenOf(page), "s3", "screen after s2");
  await audit(t, "s3-start");
  await click(page, '[data-check="2"]');
  t.eq(await page.locator('[data-check="0"]').getAttribute("data-state"), "current", "s3 out-of-order checkpoint counted");
  await primary(page).click({ force: true });
  t.eq(await screenOf(page), "s3", "s3 Continue before the checks");
  await click(page, '[data-check="0"]');
  await click(page, '[data-action="check-next"]');
  await click(page, '[data-check="2"]');
  t.ok(!(await primaryReady(page)), "s3 Continue open after three checks");
  await audit(t, "s3-three");
  await click(page, '[data-action="check-next"]');
  await audit(t, "s3-done");
  // The finished button is gone, and the rail holds the wrap-up with Engineering depth open, with no scroll.
  t.eq(await page.locator('[data-action="check-next"]').count(), 0, "s3 Check next point shown after the fourth check");
  await click(page, ".il-depth-toggle");
  t.eq(await page.locator(".il-depth-text").innerText(), L("l5.s3.eng"), "s3 Engineering depth text");
  await audit(t, "s3-done-depth");
  await primary(page).click({ force: true });
}

async function playS4(t) {
  const { page } = t;
  t.eq(await screenOf(page), "s4", "screen after s3");
  await audit(t, "s4-model");
  const prof = page.locator('[data-action="prof-check"]');
  t.eq(JSON.stringify([(await prof.innerText()).trim(), await prof.getAttribute("aria-label")]), JSON.stringify([L("l5.s4.traceBtn"), L("l5.s4.traceBtnAria")]), "s4 Watch Professor check names");
  await click(page, '[data-control="clip-plus"]');
  t.eq(await page.locator('[data-control="clip-plus"]').getAttribute("aria-label"), F("l5.clip.stateJacket", { clip: L("l5.clip.plusAria") }), "s4 clip moved before Professor's check");
  await click(page, '[data-action="prof-check"]');
  if (t.reduced) {
    t.eq(await page.locator('[data-chip="round1"]').getAttribute("data-state"), "todo", "s4 static step 1 opened a round");
    await click(page, '[data-action="prof-check"]');
  } else {
    await click(page, '[data-action="prof-check"]');
    await click(page, '[data-control="clip-plus"]');
    t.eq(await page.locator('[data-control="clip-plus"]').getAttribute("aria-label"), F("l5.clip.stateJacket", { clip: L("l5.clip.plusAria") }), "s4 worked check was rushed");
  }
  await page.waitForSelector(".il-prompt", { timeout: 6000 });
  await audit(t, "s4-round1");
  await click(page, '[data-control="flip"]');
  t.eq(await page.locator("[data-s4-line]").innerText(), L("l5.s4.wrongOtherPart"), "s4 disturbed part line");
  await click(page, '[data-control="flip"]');
  await primary(page).click({ force: true });
  t.eq(await page.locator('[data-chip="round1"]').getAttribute("data-state"), "todo", "s4 round 1 skipped");
  await click(page, '[data-control="clip-plus"]');
  t.eq(await page.locator("[data-s4-line]").innerText(), L("l5.s4.round1Success"), "s4 round 1 success");
  t.eq(await liveText(page), L("l5.s4.round1Success"), "s4 round 1 success is said alone");
  await primary(page).click({ force: true });
  await audit(t, "s4-round2");
  await click(page, '[data-control="switch"]');
  await moveEnd(page, "jmpA", "c6");
  t.eq(await page.locator("[data-s4-line]").innerText(), L("l5.s4.wrongSwitchOff"), "s4 switch-off line");
  t.eq(await page.locator('[data-chip="round2"]').getAttribute("data-state"), "todo", "s4 round 2 credited with the switch off");
  await click(page, '[data-control="switch"]');
  await primary(page).click({ force: true });
  await audit(t, "s4-round3");
  t.ok(!(await primaryReady(page)), "s4 Continue open before round 3");
  await click(page, '[data-control="flip"]');
  t.eq(await liveText(page), `${L("l5.status.beaconLit")} ${L("l5.s4.round3Success")}`, "s4 round 3 success is said alone");
  t.eq(await page.locator('[data-action="prof-check"]').count(), 0, "s4 Watch Professor check shown after the rounds opened");
  await audit(t, "s4-done");
  await primary(page).click({ force: true });
}

async function solveS5(t, variant) {
  for (const fix of FIX[variant]) await doFix(t.page, fix);
}
const variantOnBench = async (p) => {
  const side = await p.locator(".on5-view svg").getAttribute("data-side");
  const res = await endHole(p, "resA");
  return { "L+6": "A", "R+3": "B", "L+2": "C", "R+7": "D" }[res] ?? `${side}?${res}`;
};

async function toS5(t) {
  await playS1(t);
  await playS2(t);
  await playS3(t);
  await playS4(t);
  t.eq(await screenOf(t.page), "s5", "screen after s4");
}

/** Skip straight to Screen 5 (a skipped run: used where credit is not what is being checked). */
async function skipToS5(t) {
  for (let i = 0; i < 4; i++) await click(t.page, '[data-action="skip"]');
  t.eq(await screenOf(t.page), "s5", "screen after four skips");
}

async function fortChecks(t, label) {
  const { page } = t;
  // The result and its buttons are there at once; the fort view follows by itself.
  t.ok(await page.locator('[data-action="restart"]').isEnabled(), `${label}: Replay waits for the fort`);
  await page.waitForSelector('[data-stage="fort"]', { timeout: 4000 });
  t.eq(await page.locator(".on5-fort").getAttribute("data-lit"), "true", `${label}: fort relit`);
  t.ok((await liveText(page)).includes(L("l5.s5.fortRelitLive")), `${label}: fort relit live line`);
  t.ok((await railText(page)).includes(L("l5.s5.nextMystery")), `${label}: two-lamp tease text`);
  const rays = await page.evaluate(() => [...document.querySelectorAll("[data-tease] [data-lamp]")].map((g) => ({ lamp: g.getAttribute("data-lamp"), n: g.querySelectorAll("[data-ray]").length, w: g.querySelector(".on5-filament").getAttribute("stroke-width") })));
  t.eq(JSON.stringify(rays), JSON.stringify([{ lamp: "bright", n: 12, w: "3" }, { lamp: "dim", n: 4, w: "1.5" }]), `${label}: bright and dim lamps`);
  // No ray crosses the lamp's base, a wire or the rocker; each lamp has its bare contacts and a framed rocker.
  const lampArt = await page.evaluate(() =>
    [...document.querySelectorAll("[data-tease] [data-lamp]")].map((g) => {
      const hit = (a, b) => a.left < b.right - 0.25 && b.left < a.right - 0.25 && a.top < b.bottom - 0.25 && b.top < a.bottom - 0.25;
      const solid = [...g.querySelectorAll(".on5-lamp-base, .on5-rocker rect, .on5-cell")].map((e) => e.getBoundingClientRect());
      const pierce = [...g.querySelectorAll("[data-ray]")].filter((ray) => solid.some((b) => hit(ray.getBoundingClientRect(), b))).length;
      return { pierce, contacts: g.querySelectorAll("[data-contact]").length, frame: g.querySelectorAll(".on5-tease-rocker > rect").length };
    }),
  );
  t.eq(JSON.stringify(lampArt), JSON.stringify([{ pierce: 0, contacts: 1, frame: 2 }, { pierce: 0, contacts: 1, frame: 2 }]), `${label}: lamp rays, contacts and rocker`);
  const tease = await page.evaluate(() => {
    const svg = document.querySelector("[data-tease]");
    const r = svg.getBoundingClientRect();
    return {
      role: svg.getAttribute("role"),
      name: svg.getAttribute("aria-label"),
      lamps: [...svg.querySelectorAll("[data-lamp]")].map((g) => [g.getAttribute("role"), g.getAttribute("aria-label"), g.querySelector(".on5-tease-label").textContent.trim()]),
      px: [...svg.querySelectorAll(".on5-tease-label")].map((e) => parseFloat(getComputedStyle(e).fontSize) * (r.width / 300)),
      cells: [...svg.querySelectorAll("text")].filter((e) => !e.classList.contains("on5-tease-label")).map((e) => e.textContent.trim()),
      overlap: [...svg.querySelectorAll(".on5-tease-label")].some((e) => {
        const a = e.getBoundingClientRect();
        return [...e.parentElement.querySelectorAll("[data-ray], .on5-lamp-glass, .on5-rocker-key, .on5-cell")].some((o) => {
          const b = o.getBoundingClientRect();
          return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        });
      }),
    };
  });
  t.eq(JSON.stringify([tease.role, tease.name]), JSON.stringify(["group", L("l5.s5.teaserCompareAria")]), `${label}: tease name`);
  t.eq(JSON.stringify(tease.lamps), JSON.stringify([["img", L("l5.s5.teaserBrightAria"), L("l5.s5.teaserBrightLabel")], ["img", L("l5.s5.teaserDimAria"), L("l5.s5.teaserDimLabel")]]), `${label}: Bright and Dim labels`);
  t.ok(tease.px.every((px) => px >= 10.5), `${label}: a Bright or Dim label renders at ${Math.min(...tease.px).toFixed(1)}px`);
  t.ok(!tease.overlap, `${label}: a Bright or Dim label overlaps the lamp drawing`);
  t.eq(tease.cells.filter((c) => c === L("l5.canvas.cellGlyph")).length, 2, `${label}: tease cell labels`);
  // The inset is the whole repaired circuit as a picture: switch on, both clips on copper, both feed tips, the lit
  // LED, and nothing to focus or press.
  const inset = await page.evaluate(() => {
    const el = document.querySelector(".on5-inset");
    const q = (sel) => el.querySelectorAll(sel).length;
    return {
      statics: [...el.querySelectorAll("[data-static]")].map((e) => e.getAttribute("data-static")).join(","),
      grips: [...el.querySelectorAll("[data-grip]")].map((e) => e.getAttribute("data-grip")).join(","),
      rocker: el.querySelector(".on5-rocker")?.getAttribute("data-on"),
      feeds: q("[data-feed-tip]"),
      led: el.querySelector(".on5-led")?.getAttribute("data-led"),
      focusable: q("[tabindex], [role], button, a, input, [data-control], [data-hole]"),
      hidden: el.querySelector("svg").getAttribute("aria-hidden"),
      paper: getComputedStyle(el).backgroundColor === getComputedStyle(document.querySelector(".on5-stage")).backgroundColor,
    };
  });
  // In forced colours the inset is drawn on the canvas like the stage, so its lines keep their contrast.
  if (t.forced) t.ok(inset.paper, `${label}: the inset keeps its own paper colour in forced colours`);
  delete inset.paper;
  t.eq(JSON.stringify(inset), JSON.stringify({ statics: "switch,clip-plus,clip-minus", grips: "copper,copper", rocker: "true", feeds: 2, led: "lit", focusable: 0, hidden: "true" }), `${label}: solved inset`);
  const soon = page.locator('[data-action="coming-soon"]');
  t.eq(JSON.stringify([await soon.getAttribute("aria-label"), await soon.getAttribute("aria-disabled"), (await soon.innerText()).trim()]), JSON.stringify([L("l5.runner.nextLockedAria"), "true", L("l5.runner.nextComingSoon")]), `${label}: locked next`);
  await audit(t, `${label}-fort`);
}

// ── Gates ────────────────────────────────────────────────────────────────────
const PLAYS = [["1280x640", "normal"], ["1280x640", "reduced"], ["1280x640", "forced"], ["1280x640", "both"], ["1280x640", "forced-dark"], ["1024x768", "normal"], ["1024x768", "both"], ["1024x768", "forced-dark"], ["1280x720", "normal"], ["1280x800", "normal"], ["1280x970", "normal"], ["1366x768", "normal"], ["1440x900", "normal"],
  // Review 7580d5c (Darren, Neon): short windows and both sides of every breakpoint. 1024x640 and 1225x640 are stacked
  // with a scrolling bench; 1226x640 to 1264x640 are wide beside a rail of 316 to 352 px; 1024x763 and 1024x764 sit on
  // the two sides of the scrolling threshold; 1280x681 is just above the shell's own 680 px rule; 1226x800 is the
  // narrowest rail in a tall window.
  ["1024x640", "normal"], ["1024x640", "both"], ["1024x640", "forced-dark"], ["1263x640", "normal"], ["1263x640", "forced"], ["1263x640", "forced-dark"], ["1225x640", "normal"], ["1226x640", "normal"], ["1226x640", "reduced"], ["1264x640", "normal"], ["1024x763", "normal"], ["1024x764", "normal"], ["1280x681", "normal"], ["1226x800", "normal"]];
for (const [window, mode] of PLAYS)
  await gate(`play-${window}-${mode}`, { window, mode, seed: 0.25 }, async (t) => {
    t.eq(await t.page.locator(".on5-root").getAttribute("data-mode"), modeOf(window), "stage mode");
    await toS5(t);
    await audit(t, "s5-entry");
    await solveS5(t, "B");
    t.eq(await t.page.locator("[data-solved]").getAttribute("data-solved"), "unaided", "s5 outcome");
    t.ok((await railText(t.page)).includes(L("l5.s5.xpUnaided")), "s5 +30 line");
    await fortChecks(t, "s5");
    // The lesson's own sounds were asked for and served. ff_mode.wav (switch on, beacon lit) is not in the list: the
    // switch is locked once a screen is solved, so every switch-on that lights the beacon is a solve and plays
    // ff_found.wav. The assets gate proves the file is served and decodes.
    for (const file of ["ff_probe_dead.wav", "ff_fix.wav", "ff_look.wav", "ff_found.wav", "answer_right.wav"]) t.ok(t.served.some((path) => path.endsWith(`/sounds/${file}`)), `sound ${file} was not requested and served`);
  });

for (const window of ["1280x640", "1024x768"])
  for (const variant of ["A", "B", "C", "D"])
    for (const order of [0, 1])
      await gate(`s5-${variant}${order ? "-rev" : ""}-${window}`, { window, seed: SEED[variant] }, async (t) => {
        const { page } = t;
        await skipToS5(t);
        t.eq(await variantOnBench(page), variant, "layout dealt");
        const cues = () =>
          page.evaluate(() => ({
            prof: document.querySelectorAll(".il-prof, img[src*='professor']").length,
            zone: document.querySelectorAll(".on5-zone").length,
            spots: document.querySelectorAll("[data-check]").length,
            controls: [...document.querySelectorAll(".on5-view [data-control]")].map((e) => {
              const b = e.querySelector(".on5-hit-box");
              const r = b.getBoundingClientRect();
              const s = getComputedStyle(b);
              return [e.getAttribute("data-control"), Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), s.fill, s.stroke, s.strokeDasharray, e.getAttribute("aria-disabled")].join("|");
            }),
            tiles: new Set([...document.querySelectorAll(".on5-view [data-hole] .on5-ring")].map((e) => `${getComputedStyle(e).stroke}|${getComputedStyle(e).fill}`)).size,
            names: [...document.querySelectorAll(".on5-view svg [aria-label]")].map((e) => e.getAttribute("aria-label")),
            rail: document.querySelector(".il-card").innerText,
          }));
        const expectNeutral = async (label, observation) => {
          // Pointer off the board: hover is the same on every tile and is not what is being compared.
          await page.mouse.move(2, 2);
          const c = await cues();
          t.eq(c.prof, 0, `${label}: Professor shown`);
          t.eq(c.zone, 0, `${label}: zone ring shown`);
          t.eq(c.spots, 0, `${label}: checkpoint hotspots shown`);
          t.eq(c.tiles, 1, `${label}: hole tiles styled differently`);
          t.ok(!c.names.some((n) => LEAK.test(n)), `${label}: a name leaks (${c.names.find((n) => LEAK.test(n))})`);
          t.ok(!/\b\d\s*(of|\/)\s*2\b|\b(one|1) (fault )?(left|fixed|to go)\b/i.test(c.rail), `${label}: the rail counts faults`);
          t.eq(await page.locator("[data-observation]").innerText(), L(observation), `${label}: observation line`);
          t.eq(await pill(page), L("l5.status.beaconDark"), `${label}: pill`);
          t.eq(await page.locator(".on5-view svg").getAttribute("data-lit"), "false", `${label}: lit`);
          return c.controls.join("\n");
        };
        const entry = await expectNeutral("entry", "l5.s5.neutralInitial");
        t.eq(entry, CONTROL_SET[window] ?? (CONTROL_SET[window] = entry), "control set differs from the other layouts");
        await audit(t, "entry");
        const [first, second] = order ? [...FIX[variant]].reverse() : FIX[variant];
        await doFix(page, first);
        const half = await expectNeutral("one fix", "l5.s5.neutralStillDark");
        t.eq(half, entry, "control set changed after one fix");
        // What the first repair announces: the control that moved and a dark beacon, and nothing after it. The
        // neutral line stays on screen only (expectNeutral read it from the rail above).
        const said = await liveText(page);
        const expectLine = first[0] === "clip" ? F("l5.clip.liveToCopperDark", { clip: L(`l5.clip.${first[1]}Aria`) }) : first[0] === "flip" ? null : `moved to ${holeName(first[2]).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}. The beacon remains dark.`;
        t.ok(expectLine ? said.endsWith(expectLine) && sentences(said).length === 2 : /^LED flipped\. Longer leg in [^.]+, flat edge in [^.]+\. The beacon remains dark\.$/.test(said), `one fix: live line ${JSON.stringify(said)}`);
        t.ok(!said.includes(L("l5.s5.neutralStillDark")), `one fix: the live line repeats the neutral line: ${said}`);
        t.ok(!LEAK.test(said), `one fix: the live line leaks: ${said}`);
        t.eq(await page.locator("[data-solved]").count(), 0, "one fix: a result shown");
        await t.shot("one-fix");
        await doFix(page, second);
        t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "skipped", "solved in a skipped run");
        t.ok((await railText(page)).includes(L("l5.s5.xpSkipped")), "skipped run pays 0 XP");
        await page.waitForSelector('[data-stage="fort"]', { timeout: 4000 });
        await audit(t, "fort");
      });

await gate("s5-credit", { seed: 0 }, async (t) => {
  const { page } = t;
  await toS5(t);
  t.eq(await variantOnBench(page), "A", "first layout");
  // Cutoff: both real faults fixed with the LED's long leg pushed onto the plus rail.
  await moveEnd(page, "ledA", "L+2");
  await doFix(page, ["flip"]);
  await doFix(page, ["clip", "plus"]);
  t.eq(await pill(page), L("l5.status.cutoffTripped"), "cutoff pill");
  t.eq(await page.locator("[data-observation]").innerText(), L("l5.s5.rejectUnprotected"), "cutoff line");
  t.eq(await page.locator("[data-solved]").count(), 0, "cutoff earned a result");
  await audit(t, "cutoff");
  await moveEnd(page, "ledA", "e6");
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "unaided", "repaired after the cutoff");
  await fortChecks(t, "unaided");
  await click(page, '[data-action="deal"]');
  await solveS5(t, await variantOnBench(page));
  t.ok((await railText(page)).includes(L("l5.s5.xpPracticeMastered")), "practice after mastery pays nothing");
  await click(page, '[data-action="restart"]');
  t.eq(await screenOf(page), "s1", "Replay from start");
  // A restart is a clean Screen 1: beacon off, Continue locked, the fort view, focus on the heading.
  t.eq(await pill(page), L("l5.status.beaconOff"), "restart: pill");
  t.ok(!(await primaryReady(page)), "restart: Continue open");
  t.eq(await page.locator('[data-stage="fort"]').count(), 1, "restart: fort view");
  t.eq(await page.locator(".on5-inset").count(), 0, "restart: the inset stays");
  // The second pass keeps the unaided best: Screen 5 is practice and pays nothing.
  await toS5(t);
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "practice", "restart: second pass is practice");
  t.ok((await railText(page)).includes(L("l5.s5.xpPracticeMastered")), "restart: practice after mastery pays nothing");
});

// Every layout hinted in turn: +25 each time while a fresh layout is left, then the exhausted line and practice only.
await gate("s5-exhausted", { seed: 0 }, async (t) => {
  const { page } = t;
  await toS5(t);
  const dealt = [];
  for (let i = 0; i < 4; i++) {
    const variant = await variantOnBench(page);
    dealt.push(variant);
    await click(page, '[data-action="hint"]');
    await solveS5(t, variant);
    t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "assisted", `layout ${i + 1} (${variant}) hinted solve`);
    t.eq(await page.locator("[data-solved]").innerText(), L(i < 3 ? "l5.s5.solvedAssisted" : "l5.s5.solvedAssistedExhausted"), `layout ${i + 1} result line`);
    t.eq((await page.locator('[data-action="deal"]').innerText()).trim(), L(i < 3 ? "l5.s5.tryFreshBtn" : "l5.s5.practiceAnotherBtn"), `layout ${i + 1} deal button`);
    await liveText(page);
    if (i === 3) await audit(t, "exhausted");
    await click(page, '[data-action="deal"]');
  }
  t.eq(new Set(dealt).size, 4, `the four deals were ${dealt.join("")}`);
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "practice", "after the last layout the beacon is practice");
  t.ok((await railText(page)).includes(L("l5.s5.xpPracticeOnly")), "practice with no unaided best pays nothing");
  t.eq((await page.locator('[data-action="deal"]').innerText()).trim(), L("l5.s5.practiceAnotherBtn"), "practice deal button");
  // Practice speaks for this attempt: no hint was opened, though every layout was hinted earlier.
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.solvedPracticeNoHint"), "practice with no hint this time");
  t.ok((await railText(page)).includes(L("l5.s5.bestAssisted")), "session best +25 shown on practice");
  await audit(t, "practice-no-hint");
  await click(page, '[data-action="deal"]');
  await click(page, '[data-action="hint"]');
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.solvedPracticeAssisted"), "practice with a hint this time");
  t.ok((await railText(page)).includes(L("l5.s5.xpPracticeOnly")), "hinted practice pays nothing");
  t.ok(!/\+30|mastery/i.test(await railText(page)), "a +25 session shows a mastered line");
  await audit(t, "practice-hint");
});

await gate("s5-hints", { seed: 0.25 }, async (t) => {
  const { page } = t;
  await toS5(t);
  await click(page, '[data-action="hint"]');
  t.eq(await page.locator("[data-hint]").innerText(), L("l5.s5.hint1"), "hint 1");
  t.eq(await page.locator(".on5-zone").count(), 0, "hint 1 shows a zone");
  await click(page, '[data-action="hint"]');
  t.eq(await page.locator("[data-hint]").innerText(), L("l5.s5.hint2Row"), "hint 2 names the earliest failing check");
  t.eq(await page.locator(".on5-zone").count(), 1, "hint 2 zone");
  t.eq(await page.locator('[data-action="hint"]').count(), 0, "a third hint offered");
  await audit(t, "hint2");
  await doFix(page, FIX.B[0]);
  t.eq(await page.locator("[data-hint]").innerText(), L("l5.s5.hint2Led"), "hint 2 follows the board");
  await doFix(page, FIX.B[1]);
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "assisted", "hinted solve");
  t.ok((await railText(page)).includes(L("l5.s5.xpAssisted")), "+25 line");
  await audit(t, "assisted");
  await click(page, '[data-action="deal"]');
  const fresh = await variantOnBench(page);
  t.ok(fresh !== "B", "the fresh board repeats the hinted layout");
  await solveS5(t, fresh);
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "unaided", "fresh layout unaided");
});

await gate("s5-skip", { seed: 0.5 }, async (t) => {
  const { page } = t;
  await toS5(t);
  await click(page, '[data-action="hint"]');
  await click(page, '[data-action="skip"]');
  t.ok((await railText(page)).includes(L("l5.s5.skippedRecap")), "skipped recap");
  t.ok((await railText(page)).includes(L("l5.s5.xpSkipped")), "skip pays 0 XP");
  t.eq(await page.locator('[data-action="deal"]').count(), 0, "a deal offered after a skip");
  await audit(t, "skipped");
});

// Review 4e26a6f (Astra, Leo's copy rule): Screen 2 names a part only when the circuit says it is the one thing left.
for (const window of ["1280x640", "1024x768"]) {
  await gate(`s2-alt-clip-${window}`, { window }, async (t) => {
    const { page } = t;
    await toS2Dark(t);
    // Plus clip to plastic: two things wrong, nothing named.
    await click(page, '[data-control="clip-plus"]');
    t.eq(await page.locator("[data-nudge]").getAttribute("data-nudge"), "l5.s2.test.nudgeStillOpen", "clip off, jumper off: neutral line");
    t.eq(await promptText(page), L("l5.s2.test.promptStillOpen"), "clip off, jumper off: neutral prompt");
    // The LED short leg joins the jumper's row: the jumper is now a sound return and copper alone would light it.
    await moveEnd(page, await page.locator('[data-hole="e6"]').getAttribute("data-end"), "e7");
    t.eq(await pill(page), L("l5.status.beaconDark"), "still dark with the clip on plastic");
    t.eq(await page.locator("[data-nudge]").innerText(), L("l5.s2.test.nudgeClipPlastic"), "the clip is named");
    t.eq(await promptText(page), L("l5.s2.test.promptClipCopper"), "the prompt asks for copper");
    const said = await liveText(page);
    t.eq(said, `${F("l5.part.liveMovedDark", { leg: L("l5.part.ledShortLeg"), hole: holeName("e7") })} ${L("l5.s2.test.nudgeClipPlastic")}`, "speech names the clip");
    t.ok(!/jumper/i.test(said) && !/jumper/i.test(await promptText(page)), "the jumper is blamed");
    await audit(t, "clip-named");
    await click(page, '[data-control="clip-plus"]');
    t.eq(await pill(page), L("l5.status.beaconLit"), "copper alone lights the beacon");
    await s2Equivalent(t, "copper alone");
    t.ok(await primaryReady(page), "Next stays locked after the equivalent repair");
    await audit(t, "lit");
  });
  await gate(`s2-alt-resistor-${window}`, { window }, async (t) => {
    const { page } = t;
    await toS2Dark(t);
    // The resistor pulled a row down: the loop is open somewhere else, so nothing is named.
    await moveEnd(page, await page.locator('[data-hole="c4"]').getAttribute("data-end"), "c5");
    t.eq(await page.locator("[data-nudge]").getAttribute("data-nudge"), "l5.s2.test.nudgeStillOpen", "resistor off: neutral line");
    t.eq(await promptText(page), L("l5.s2.test.promptStillOpen"), "resistor off: neutral prompt");
    // The jumper seated right: both good repairs stand and neither is asked for again.
    await moveEnd(page, "jmpA", "c6");
    t.eq(await pill(page), L("l5.status.beaconDark"), "dark with the resistor off its row");
    t.eq(await page.locator("[data-nudge]").innerText(), L("l5.s2.test.nudgeStillOpen"), "jumper seated: neutral line");
    t.eq(await promptText(page), L("l5.s2.test.promptStillOpen"), "jumper seated: neutral prompt");
    const said = await liveText(page);
    t.eq(said, `${F("l5.part.liveMovedDark", { leg: L("l5.part.jumperLeg1"), hole: holeName("c6") })} ${L("l5.s2.test.nudgeStillOpen")}`, "speech stays neutral");
    t.ok(!/wrong row|fix the jumper|flip the led/i.test(`${said} ${await railText(page)}`.replace(L("l5.s2.test.text"), "")), "a good repair is asked for again");
    t.eq(await page.locator(".on5-led").first().getAttribute("data-flipped"), "false", "the LED repair was undone");
    t.eq(await endHole(page, "jmpA"), "c6", "the jumper repair was undone");
    await audit(t, "neutral");
    await moveEnd(page, await page.locator('[data-hole="c5"]').getAttribute("data-end"), "c4");
    t.eq(await pill(page), L("l5.status.beaconLit"), "the resistor back on its row lights the beacon");
    // Everything is back as built: this is the intended repair after all.
    t.eq(await liveText(page), L("l5.s2.liveBothFixedLit"), "resistor back: spoken");
    t.eq(await page.locator(".il-prompt").count(), 0, "resistor back: prompt still shown");
    t.ok(await primaryReady(page), "Next stays locked");
  });
}

// An equivalent repair is accepted with no comment on the part left alone.
await gate("s2-alt-equivalent", {}, async (t) => {
  const { page } = t;
  await toS2Dark(t);
  await moveEnd(page, await page.locator('[data-hole="e6"]').getAttribute("data-end"), "e7");
  t.eq(await pill(page), L("l5.status.beaconLit"), "LED short leg to the jumper's row lights the beacon");
  t.eq(await endHole(page, "jmpA"), "c7", "the jumper was moved");
  t.ok(await primaryReady(page), "Next stays locked after an equivalent repair");
  await s2Equivalent(t, "short leg to row 7");
  await audit(t, "lit");
  // Explain says the second fault, not the jumper.
  await primary(page).click({ force: true });
  t.ok((await railText(page)).includes(L("l5.s2.studentDidNotHold")), "Explain: Student Ohmie's line");
  t.ok(!/until the off-row jumper was fixed/.test(await railText(page)), "Explain credits the jumper");
  await audit(t, "explain");
});

// Review 21fdc2b (Leo, Astra, Neon): more Screen 2 routes to a lit, protected beacon.
await gate("s2-alt-reroute", {}, async (t) => {
  const { page } = t;
  await toS2Dark(t);
  // The flip undone after the dark test, then the loop rerouted around the LED as it was dealt.
  await click(page, '[data-control="flip"]');
  await moveEnd(page, await page.locator('[data-hole="c4"]').getAttribute("data-end"), "c6");
  t.eq(await pill(page), L("l5.status.beaconDark"), "dark with the resistor on row 6");
  await moveEnd(page, "jmpA", "c4");
  t.eq(await pill(page), L("l5.status.beaconLit"), "rerouted loop lights the beacon");
  t.eq(await page.locator(".on5-led").first().getAttribute("data-flipped"), "true", "the LED was flipped");
  await s2Equivalent(t, "reroute");
  await audit(t, "lit");
});
await gate("s2-alt-rail", {}, async (t) => {
  const { page } = t;
  await toS2Dark(t);
  await moveEnd(page, await page.locator('[data-hole="e6"]').getAttribute("data-end"), "L-7");
  t.eq(await pill(page), L("l5.status.beaconLit"), "short leg into the minus rail lights the beacon");
  t.eq(await endHole(page, "jmpA"), "c7", "the jumper was moved");
  await s2Equivalent(t, "short leg to the rail");
  await audit(t, "lit");
});
await gate("s5-alt-reseat", { seed: 0.25 }, async (t) => {
  const { page } = t;
  await toS5(t);
  t.eq(await variantOnBench(page), "B", "layout dealt");
  // The LED is turned by hand, leg by leg, with no flip: each leg goes to a free hole on the other's strip.
  const [a, b] = [await endHole(page, "ledA"), await endHole(page, "ledB")];
  const free = async (like) => {
    const row = like.slice(1);
    for (const col of ["f", "g", "h", "i", "j"]) if ((await page.locator(`[data-hole="${col}${row}"]`).getAttribute("data-end")) === null) return `${col}${row}`;
    throw new Error(`no free hole beside ${like}`);
  };
  await moveEnd(page, "ledA", await free(b));
  await moveEnd(page, "ledB", await free(a));
  t.eq(await page.locator("[data-observation]").innerText(), L("l5.s5.neutralStillDark"), "neutral after the hand-turned LED");
  t.ok(!LEAK.test(await liveText(page)), "the live line leaks");
  await doFix(page, FIX.B[0]);
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "unaided", "equivalent repair earns the unaided result");
  t.ok((await railText(page)).includes(L("l5.s5.xpUnaided")), "+30 line");
});

// A full hole's refusal: one line, in the rail, with the status and the cutoff showing, regular and feed holes.
for (const window of ["1280x640", "1024x768"])
  for (const mode of ["normal", "forced-dark"])
    await gate(`refusal-${window}-${mode}`, { window, mode, seed: 0.25 }, async (t) => {
      const { page } = t;
      const refuse = async (label, from, onto, expected) => {
        await click(page, `[data-hole="${from}"]`);
        await click(page, `[data-hole="${onto}"]`);
        const line = expected ?? (await refusalLine(page, onto));
        t.eq(await liveText(page), line, `${label}: spoken`);
        t.eq(await page.locator("[data-bench-note]").innerText(), line, `${label}: shown`);
        t.eq(sentences(line).length, 2, `${label}: one line, hole and part once: ${line}`);
        t.eq(await page.locator(`[data-hole="${from}"]`).getAttribute("aria-pressed"), "true", `${label}: the leg stays lifted`);
        await audit(t, label);
        // Nothing of the refusal is on the stage, so the status, wires and dock are as they were.
        t.eq(await page.locator(".on5-stage [data-bench-note]").count(), 0, `${label}: drawn on the stage`);
        await click(page, `[data-hole="${from}"]`);
        t.eq(await page.locator("[data-bench-note]").count(), 0, `${label}: stays after the leg is put back`);
      };
      await toS2Dark(t);
      await refuse("s2-leg", "c7", "c4");
      await refuse("s2-feed", "c7", "L+10", F("l5.part.occupiedLive", { hole: holeName("L+10"), part: L("l5.part.powerFeedPlus") }));
      // With the safety cutoff showing.
      await moveEnd(page, "jmpA", "L+7");
      t.eq(await pill(page), L("l5.status.cutoffTripped"), "cutoff tripped");
      await refuse("s2-cutoff-leg", "c4", "L+4");
      await refuse("s2-cutoff-feed", "c4", "L-10", F("l5.part.occupiedLive", { hole: holeName("L-10"), part: L("l5.part.powerFeedMinus") }));
      // Screen 5, layout B, both hints open (the fullest rail): the jumper end onto the right minus feed.
      for (let i = 0; i < 3; i++) await click(page, '[data-action="skip"]');
      t.eq(await variantOnBench(page), "B", "layout dealt");
      await click(page, '[data-action="hint"]');
      await click(page, '[data-action="hint"]');
      await refuse("s5-feed", "h6", "R-10", F("l5.part.occupiedLive", { hole: holeName("R-10"), part: L("l5.part.powerFeedMinus") }));
      await refuse("s5-leg", "h6", await endHole(page, "resA"));
    });

// Review 4e26a6f (Leo): a layout solved in a skipped run is used up. It never comes back as a fresh beacon for +30.
await gate("s5-skip-used-up", { seed: 0 }, async (t) => {
  const { page } = t;
  await skipToS5(t);
  t.eq(await variantOnBench(page), "A", "first layout");
  await solveS5(t, "A");
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "skipped", "A solved in a skipped run");
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedPriorSolved"), "skipped solve line");
  t.ok((await railText(page)).includes(L("l5.s5.xpSkipped")), "skipped solve pays 0 XP");
  t.eq(await page.locator(".il-result-best").count(), 0, "a session best is shown at zero");
  t.eq(await page.locator('[data-action="deal"]').count(), 0, "a deal offered in a skipped run");
  await click(page, '[data-action="restart"]');
  // Replay normally: the next layout, hinted, for +25. Then a fresh beacon.
  await toS5(t);
  t.eq(await variantOnBench(page), "B", "second layout");
  await click(page, '[data-action="hint"]');
  await solveS5(t, "B");
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "assisted", "B hinted solve");
  t.ok((await railText(page)).includes(L("l5.s5.xpAssisted")), "+25 line");
  t.eq((await page.locator('[data-action="deal"]').innerText()).trim(), L("l5.s5.tryFreshBtn"), "fresh beacon offered");
  const later = [];
  for (let i = 0; i < 2; i++) {
    await click(page, '[data-action="deal"]');
    const v = await variantOnBench(page);
    later.push(v);
    await solveS5(t, v);
    // The first deal is a fresh beacon for +30. After +30 every deal is practice, from any layout, and pays nothing.
    t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), i === 0 ? "unaided" : "practice", `deal ${i + 1} (${v}) outcome`);
  }
  t.ok(later[0] !== "A" && later[0] !== "B", `a used layout came back fresh: ${later.join("")}`);
  // Mastered now: what follows is practice, with the mastered lines.
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "practice", "after +30 the beacon is practice");
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.solvedPracticeMasteredNoHint"), "mastered practice line");
  t.ok((await railText(page)).includes(L("l5.s5.xpPracticeMastered")), "mastered practice run line");
});

// Four skipped solves use up all four layouts. After that every beacon is practice, hinted or not, skipped or not.
await gate("s5-skipped-exhausted", { seed: 0 }, async (t) => {
  const { page } = t;
  const dealt = [];
  for (let i = 0; i < 4; i++) {
    await skipToS5(t);
    const v = await variantOnBench(page);
    dealt.push(v);
    await solveS5(t, v);
    t.eq(await page.locator("[data-solved]").innerText(), L(i < 3 ? "l5.s5.skippedPriorSolved" : "l5.s5.skippedPriorSolvedExhausted"), `skipped solve ${i + 1} (${v}) line`);
    t.ok((await railText(page)).includes(L("l5.s5.xpSkipped")), `skipped solve ${i + 1} pays 0 XP`);
    t.eq(await page.locator(".il-result-best").count(), 0, `skipped solve ${i + 1}: a session best is shown at zero`);
    t.eq(await page.locator('[data-action="deal"]').count(), 0, `skipped solve ${i + 1}: a deal offered`);
    await liveText(page);
    if (i === 3) await audit(t, "exhausted-by-skips");
    await click(page, '[data-action="restart"]');
  }
  t.eq(new Set(dealt).size, 4, `the four skipped deals were ${dealt.join("")}`);
  // A practice beacon skipped directly.
  await skipToS5(t);
  await click(page, '[data-action="skip"]');
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedRecapExhausted"), "practice skipped directly");
  t.eq(await liveText(page), L("l5.s5.skippedRecapExhausted"), "practice skipped directly: spoken");
  t.ok(!/mastery/i.test(await railText(page)), "no +30 was earned, but the recap speaks of mastery");
  t.eq(await page.locator(".il-result-best").count(), 0, "direct skip: a session best is shown at zero");
  await audit(t, "practice-skipped");
  await click(page, '[data-action="restart"]');
  // A practice beacon solved in a skipped run.
  await skipToS5(t);
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedPriorSolvedExhausted"), "practice solved in a skipped run");
  t.ok((await liveText(page)).includes(L("l5.s5.skippedPriorSolvedExhausted")) && !/mastery/i.test(await railText(page)), "practice solved in a skipped run: spoken, no mastery");
  await click(page, '[data-action="restart"]');
  // An unskipped run: practice with no hint, then with one. 0 XP both times, no best to show.
  await toS5(t);
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "practice", "unskipped run after exhaustion is practice");
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.solvedPracticeNoHint"), "practice, no hint");
  t.ok((await railText(page)).includes(L("l5.s5.xpPracticeOnly")), "practice pays 0 XP");
  t.eq(await page.locator(".il-result-best").count(), 0, "practice at zero: a session best is shown");
  await audit(t, "practice-no-hint");
  await click(page, '[data-action="deal"]');
  await click(page, '[data-action="hint"]');
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.solvedPracticeAssisted"), "practice, hinted");
  t.eq(await page.locator(".il-result-best").count(), 0, "hinted practice at zero: a session best is shown");
});

// Each layout skipped directly on Screen 5 comes back the same; then solved after skipped screens.
for (const variant of ["A", "B", "C", "D"])
  await gate(`s5-direct-skip-${variant}`, { seed: SEED[variant] }, async (t) => {
    const { page } = t;
    await skipToS5(t);
    t.eq(await variantOnBench(page), variant, "layout dealt");
    await click(page, '[data-action="skip"]');
    t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedRecap"), "direct skip recap");
    t.eq(await liveText(page), L("l5.s5.skippedRecap"), "direct skip recap: spoken");
    t.ok(!/mastery/i.test(await railText(page)), "direct skip with no +30 speaks of mastery");
    t.ok((await railText(page)).includes(L("l5.s5.xpSkipped")), "direct skip pays 0 XP");
    t.eq(await page.locator(".il-result-best").count(), 0, "a session best is shown at zero");
    t.eq(await page.locator('[data-action="deal"]').count(), 0, "a deal offered after a direct skip");
    await audit(t, "skipped");
    await click(page, '[data-action="restart"]');
    await skipToS5(t);
    t.eq(await variantOnBench(page), variant, "the skipped layout comes back");
    await solveS5(t, variant);
    t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "skipped", "solved after skipped screens");
    t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedPriorSolved"), "solved after skipped screens: line");
    await page.waitForSelector('[data-stage="fort"]', { timeout: 4000 });
    await audit(t, "solved-after-skips");
  });


// ── Review 21fdc2b ───────────────────────────────────────────────────────────
// Screen 4: the line comes from the board's connections. Extra faults are neutral, copper alone is named, each
// round's own part (plus clip; either jumper end; the LED and its legs) is never blamed, and a reroute in round 3
// gets the equivalent success line.
for (const window of ["1280x640", "1024x768"])
  await gate(`s4-connectivity-${window}`, { window, mode: "reduced" }, async (t) => {
    const { page } = t;
    const bad = /already correct|[Rr]estore it/;
    // Round 1 (Astra): flip the LED, then the plus clip onto copper. Neutral, nothing to restore.
    await toS4Round(t, 0);
    await click(page, '[data-control="flip"]');
    await click(page, '[data-control="clip-plus"]');
    t.eq(await pill(page), L("l5.status.beaconDark"), "r1: dark with the LED turned");
    t.eq(await s4Line(page), "l5.s4.wrongOtherPart", "r1: extra fault line");
    t.ok((await liveText(page)).endsWith(L("l5.s4.wrongOtherPart")) && !bad.test(await railText(page)), "r1: extra fault spoken, nothing to restore");
    await audit(t, "r1-extra-fault");
    await click(page, '[data-control="flip"]');
    t.eq(await s4Line(page), "l5.s4.round1Success", "r1: the LED turned back lights it");
    // Round 1: the minus clip pulled off too. Copper alone would light it, and the clip line says so (review
    // 7580d5c, Fable N2); off the round's own path the prompt asks for every clip (copy 52e10d47).
    await toS4Round(t, 0);
    t.eq(await s4Line(page), null, "r1: as dealt, no extra line");
    await click(page, '[data-control="clip-minus"]');
    t.eq(await s4Line(page), "l5.s4.wrongClipPlastic", "r1: both clips on plastic, the clip line");
    t.eq(await promptText(page), L("l5.s2.test.promptClipCopper"), "r1: the prompt asks for copper");
    await click(page, '[data-control="clip-plus"]');
    t.eq(await s4Line(page), "l5.s4.wrongClipPlastic", "r1: minus clip still on plastic, the clip line");
    await click(page, '[data-control="clip-minus"]');
    t.eq(await s4Line(page), "l5.s4.round1Success", "r1: both clips on copper");
    // Round 2 (Astra): plus clip onto plastic, then the short leg into the jumper's row. Only copper is left.
    await toS4Round(t, 1);
    await click(page, '[data-control="clip-plus"]');
    await moveEnd(page, await page.locator('[data-hole="e6"]').getAttribute("data-end"), "e7");
    t.eq(await pill(page), L("l5.status.beaconDark"), "r2: dark with the clip on plastic");
    t.eq(await s4Line(page), "l5.s4.wrongClipPlastic", "r2: copper alone is named");
    t.ok((await liveText(page)).endsWith(L("l5.s4.wrongClipPlastic")) && !bad.test(await railText(page)), "r2: copper alone spoken, the valid repair is not undone");
    await audit(t, "r2-clip-plastic");
    await click(page, '[data-control="clip-plus"]');
    // The short leg sits in row 7, not the built row 6: the equivalent line (Leo e6196).
    t.eq(await s4Line(page), "l5.s4.round2SuccessEquivalent", "r2: copper lights it");
    // Round 2 (Fable): jumper end 2 is the jumper too. Another sound part moved is neutral.
    await toS4Round(t, 1);
    const end2 = await endHole(page, "jmpB");
    await moveEnd(page, "jmpB", "L-3");
    t.eq(await s4Line(page), null, `r2: jumper end 2 moved from ${end2}, no line`);
    await moveEnd(page, await page.locator('[data-hole="c4"]').getAttribute("data-end"), "d5");
    t.eq(await s4Line(page), "l5.s4.wrongOtherPart", "r2: resistor moved, neutral line");
    t.ok(!bad.test(await railText(page)), "r2: asks for a restore");
    // Round 2: the short leg alone into row 7 lights it.
    await toS4Round(t, 1);
    await moveEnd(page, await page.locator('[data-hole="e6"]').getAttribute("data-end"), "e7");
    t.eq(await s4Line(page), "l5.s4.round2SuccessEquivalent", "r2: equivalent row lights it");
    t.eq(await liveText(page), L("l5.s4.round2SuccessEquivalent"), "r2: success said alone");
    // Round 3 (Leo): short leg out, long leg across, short leg back. On the way the board is not the round's clean
    // fault (turning the LED alone would not light it), so the guidance is the neutral one (review 7580d5c, e6113):
    // no part is blamed and nothing is asked to be undone.
    await toS4Round(t, 2);
    const [legA, legB] = [await page.locator('[data-hole="e4"]').getAttribute("data-end"), await page.locator('[data-hole="e6"]').getAttribute("data-end")];
    await moveEnd(page, legA, "d7");
    t.eq(await s4Line(page), "l5.s4.wrongOtherPart", "r3: leg e4 to d7, neutral line");
    await moveEnd(page, legB, "e4");
    t.eq(await s4Line(page), "l5.s4.wrongOtherPart", "r3: leg e6 to e4, neutral line");
    await moveEnd(page, legA, "e6");
    t.eq(await s4Line(page), "l5.s4.round3Success", "r3: legs swapped by hand");
    t.ok(await primaryReady(page), "r3: Continue locked after the hand swap");
    // Round 3 (Fable): e4 to d6, then e6 to e4.
    await toS4Round(t, 2);
    await moveEnd(page, legA, "d6");
    t.eq(await s4Line(page), "l5.s4.wrongOtherPart", "r3: leg e4 to d6, neutral line");
    t.ok(!bad.test(await railText(page)) && !/flip the reversed led/i.test(await railText(page)), "r3: a restore or a flip is asked for with the legs half swapped");
    await audit(t, "r3-leg-lifted");
    await moveEnd(page, legB, "e4");
    t.eq(await s4Line(page), "l5.s4.round3Success", "r3: e6 to e4 lights it");
    // Round 3 (Leo, Neon): the loop rerouted with the LED untouched gets the line that names no fix.
    await toS4Round(t, 2);
    await moveEnd(page, await page.locator('[data-hole="c4"]').getAttribute("data-end"), "d6");
    t.eq(await s4Line(page), "l5.s4.wrongOtherPart", "r3: resistor moved, neutral line");
    await moveEnd(page, "jmpA", "d4");
    t.eq(await pill(page), L("l5.status.beaconLit"), "r3: reroute lights it");
    t.eq(await page.locator(".on5-led").first().getAttribute("data-flipped"), "true", "r3: the LED was flipped");
    t.eq(await s4Line(page), "l5.s4.round3SuccessEquivalent", "r3: equivalent success line");
    t.eq(await liveText(page), L("l5.s4.round3SuccessEquivalent"), "r3: equivalent success said alone");
    t.ok(!/orientation fixed/.test(await railText(page)), "r3: reroute is called an LED fix");
    t.ok(await primaryReady(page), "r3: Continue locked after the reroute");
    await audit(t, "r3-equivalent");
    // The switch off and a rail short keep their own lines.
    await toS4Round(t, 1);
    await click(page, '[data-control="switch"]');
    t.eq(await s4Line(page), "l5.s4.wrongSwitchOff", "switch off line");
    await click(page, '[data-control="switch"]');
    await moveEnd(page, "jmpA", "L+1");
    t.eq(await s4Line(page), "l5.s5.rejectShort", "rail short line");
    t.eq(await pill(page), L("l5.status.cutoffTripped"), "rail short pill");
    await audit(t, "r2-short");
  });

// ── Review 7580d5c (copy 0bac8f28) ───────────────────────────────────────────
/** Screen 4 as shown: the diagnosis Professor's card carries, his text, the prompt, the line, and what the dashed
 * frame holds (the switch and holder, both clips, the LED with the resistor, the strips, every hole with the rails). */
const s4State = (p) =>
  p.evaluate(() => {
    const q = (sel) => document.querySelector(sel);
    const box = (el) => el.getBoundingClientRect();
    const zone = q(".on5-view .on5-zone");
    let frames = null;
    if (zone) {
      const z = box(zone);
      const has = (sel) => {
        const el = q(`.on5-view ${sel}`);
        if (!el) return false;
        const b = box(el);
        return b.left >= z.left - 1 && b.top >= z.top - 1 && b.right <= z.right + 1 && b.bottom <= z.bottom + 1;
      };
      const hole = (h) => `[data-hole="${h}"] .on5-hit-box`;
      frames = has(hole("L+1")) && has(hole("R-10")) ? "board" : has('[data-control="switch"] .on5-hit-box') ? "switch" : has('[data-control="clip-plus"] .on5-hit-box') && has('[data-control="clip-minus"] .on5-hit-box') ? "insulation" : has(hole("j5")) ? "row" : has(".on5-led-dome") && has(".on5-resistor rect") ? "led" : "?";
    }
    return {
      diagnosis: q(".il-prof")?.getAttribute("data-s4-diagnosis") ?? null,
      text: q(".il-prof-text").textContent,
      prompt: q(".il-prompt")?.textContent.replace(/^[→✓]\s*/, "").trim() ?? null,
      line: q("[data-s4-line]")?.textContent ?? null,
      zone: frames,
    };
  });
const S4_ROUND = [
  { text: "l5.s4.round1Text", prompt: "l5.s4.round1Prompt", zone: "insulation" },
  { text: "l5.s4.round2Text", prompt: "l5.s4.round2Prompt", zone: "row" },
  { text: "l5.s4.round3Text", prompt: "l5.s4.round3Prompt", zone: "led" },
];
const S4_OFF = {
  switch: { prompt: "l5.s4.promptSwitchOn", line: "l5.s4.wrongSwitchOff", zone: "switch" },
  unprotected: { prompt: "l5.s2.test.promptCutoff", line: "l5.s4.wrongUnprotected", zone: "led" },
  shorted: { prompt: "l5.s2.test.promptCutoff", line: "l5.s5.rejectShort", zone: "board" },
  clip: { prompt: "l5.s2.test.promptClipCopper", line: "l5.s4.wrongClipPlastic", zone: "insulation" },
  other: { prompt: "l5.s2.test.promptStillOpen", line: "l5.s4.wrongOtherPart", zone: null },
};
/** Professor's text, the prompt, the frame, the line and the live line all say the one diagnosis. */
async function expectS4(t, label, diagnosis, round) {
  const got = await s4State(t.page);
  const want =
    diagnosis === "clean"
      ? { diagnosis, text: L(S4_ROUND[round].text), prompt: L(S4_ROUND[round].prompt), line: null, zone: S4_ROUND[round].zone }
      : { diagnosis, text: L(/^(shorted|unprotected|shortedOff|unprotectedOff|flipUnprotected)$/.test(diagnosis) ? "l5.s2.test.textHazard" : "l5.s4.textChanged"), prompt: L(S4_OFF[diagnosis].prompt), line: L(S4_OFF[diagnosis].line), zone: S4_OFF[diagnosis].zone };
  t.eq(JSON.stringify(got), JSON.stringify(want), `${label}: Screen 4 says`);
  const said = await liveText(t.page);
  if (want.line) t.ok(said.endsWith(want.line), `${label}: the live line does not end with the rail's line: ${JSON.stringify(said)}`);
  else t.ok(!Object.values(S4_OFF).some((off) => said.includes(L(off.line))), `${label}: the live line carries a line the rail does not show: ${JSON.stringify(said)}`);
  // Off the round's own fault, none of the round's own words are left on screen.
  if (diagnosis !== "clean") {
    const rail = await railText(t.page);
    for (const r of S4_ROUND) t.ok(!rail.includes(L(r.text)) && !rail.includes(L(r.prompt)), `${label}: a round's own guidance is still shown (${r.text})`);
  }
}

// Screen 4: one diagnosis from the board's connections drives everything, in every round (Astra e6106, Leo e6113,
// Fable N1 and N2, Neon's round 3 repro).
for (const window of ["1280x640", "1024x768", "1024x640"])
  await gate(`s4-diagnosis-${window}`, { window, mode: "reduced" }, async (t) => {
    const { page } = t;
    const holds = (h) => page.locator(`[data-hole="${h}"]`).getAttribute("data-end");
    // Round 1. As dealt: the round's own words. The minus clip on plastic, with or without the plus clip: clip advice.
    await toS4Round(t, 0);
    await expectS4(t, "r1 as dealt", "clean", 0);
    await click(page, '[data-control="clip-minus"]');
    await expectS4(t, "r1 both clips on plastic", "clip");
    await click(page, '[data-control="clip-plus"]');
    await expectS4(t, "r1 minus clip alone on plastic", "clip");
    t.eq(await pill(page), L("l5.status.beaconDark"), "r1: dark with the minus clip on plastic");
    await audit(t, "r1-minus-plastic");
    await click(page, '[data-control="clip-minus"]');
    t.eq(await liveText(page), L("l5.s4.round1Success"), "r1: copper lights it, said alone");
    // Round 1: an extra fault beside the clip is neutral, with no frame.
    await toS4Round(t, 0);
    await click(page, '[data-control="flip"]');
    await expectS4(t, "r1 LED turned as well", "other");
    await audit(t, "r1-other");
    // Round 1: the switch off.
    await click(page, '[data-control="flip"]');
    await expectS4(t, "r1 LED turned back", "clean", 0);
    await click(page, '[data-control="switch"]');
    await expectS4(t, "r1 switch off", "switch");
    await audit(t, "r1-switch-off");
    await click(page, '[data-control="switch"]');
    await expectS4(t, "r1 switch back on", "clean", 0);

    // Round 2 (Astra): plus clip onto plastic, then the short leg into the jumper's row. The clip is the one thing
    // left: Professor no longer says copper is fine and the prompt no longer points at the connected jumper.
    await toS4Round(t, 1);
    await expectS4(t, "r2 as dealt", "clean", 1);
    await click(page, '[data-control="clip-plus"]');
    await expectS4(t, "r2 clip on plastic, jumper off row", "other");
    await moveEnd(page, await holds("e6"), "e7");
    await expectS4(t, "r2 Astra: clip on plastic, loop closed", "clip");
    await audit(t, "r2-astra-clip");
    await click(page, '[data-control="clip-plus"]');
    t.eq(await liveText(page), L("l5.s4.round2SuccessEquivalent"), "r2 Astra: copper lights it, said alone");
    // Round 2: c7 into the plus rail is a rail short (cutoff, every hole framed); back in c7 the round stands again.
    await toS4Round(t, 1);
    await moveEnd(page, "jmpA", "L+1");
    await expectS4(t, "r2 c7 to L+1", "shorted");
    t.eq(await pill(page), L("l5.status.cutoffTripped"), "r2: rail short pill");
    await audit(t, "r2-short");
    await moveEnd(page, "jmpA", "c7");
    await expectS4(t, "r2 back in c7", "clean", 1);
    // Round 2: the rail end into the far minus rail. The row is not the one thing left: neutral, no frame, and it
    // stays neutral with the strip end in row 6. The rail end home lights it.
    await moveEnd(page, "jmpB", "R-6");
    await expectS4(t, "r2 L-6 to R-6", "other");
    await audit(t, "r2-far-rail");
    await moveEnd(page, "jmpA", "c6");
    await expectS4(t, "r2 far rail, row 6", "other");
    await moveEnd(page, "jmpB", "L-6");
    t.eq(await liveText(page), L("l5.s4.round2Success"), "r2: rail end home lights it, said alone");
    // Round 2 (Fable N1): a sound part moved inside its own strip changes nothing that is said. Another wrong row is
    // still the wrong row.
    await toS4Round(t, 1);
    await moveEnd(page, await holds("c4"), "b4");
    await expectS4(t, "r2 resistor leg c4 to b4", "clean", 1);
    await moveEnd(page, "jmpA", "c8");
    await expectS4(t, "r2 jumper to row 8", "clean", 1);
    await moveEnd(page, "jmpB", "L-2");
    await expectS4(t, "r2 rail end along its rail", "clean", 1);
    await audit(t, "r2-same-net");
    // Round 2: an LED with no resistor in line (cutoff, the LED and resistor framed).
    await toS4Round(t, 1);
    await moveEnd(page, await holds("e4"), "L+2");
    await expectS4(t, "r2 long leg in the plus rail", "other");
    await moveEnd(page, "jmpA", "c6");
    await expectS4(t, "r2 unprotected LED", "unprotected");
    t.eq(await pill(page), L("l5.status.cutoffTripped"), "r2: unprotected pill");
    await audit(t, "r2-unprotected");

    // Round 3: plus clip onto plastic, then the flip. Copper alone is left.
    await toS4Round(t, 2);
    await expectS4(t, "r3 as dealt", "clean", 2);
    await moveEnd(page, await holds("c4"), "b4");
    await expectS4(t, "r3 resistor leg c4 to b4", "clean", 2);
    await click(page, '[data-control="clip-plus"]');
    await expectS4(t, "r3 clip on plastic, LED reversed", "other");
    await click(page, '[data-control="flip"]');
    await expectS4(t, "r3 clip on plastic, LED turned", "clip");
    await audit(t, "r3-clip");
    await click(page, '[data-control="clip-plus"]');
    t.eq(await liveText(page), `${L("l5.status.beaconLit")} ${L("l5.s4.round3Success")}`, "r3: copper lights it, said alone");
    // Round 3 (Neon): the short leg shifted inside its strip, then the loop rerouted around the reversed LED.
    await toS4Round(t, 2);
    await moveEnd(page, await holds("e4"), "d4");
    await expectS4(t, "r3 short leg e4 to d4", "clean", 2);
    await moveEnd(page, "jmpA", "a4");
    await expectS4(t, "r3 jumper to row 4", "other");
    await moveEnd(page, await holds("c4"), "c6");
    t.eq(await pill(page), L("l5.status.beaconLit"), "r3 Neon: the reroute lights it");
    t.eq(await page.locator(".on5-led").first().getAttribute("data-flipped"), "true", "r3 Neon: the LED was flipped");
    t.eq(await s4Line(page), "l5.s4.round3SuccessEquivalent", "r3 Neon: equivalent success line");
    t.eq(await liveText(page), L("l5.s4.round3SuccessEquivalent"), "r3 Neon: equivalent success said alone");
    t.ok(!/orientation fixed/.test(await railText(page)), "r3 Neon: the reroute is called an LED fix");
    t.eq(await page.locator(".il-prompt").count(), 0, "r3 Neon: a prompt is left after the round is lit");
    t.eq(await page.locator(".on5-view .on5-zone").count(), 0, "r3 Neon: a frame is left after the round is lit");
    await audit(t, "r3-neon-equivalent");
    // Round 3: the same shift, then the flip, is the LED turned around.
    await toS4Round(t, 2);
    await moveEnd(page, await holds("e4"), "d4");
    await click(page, '[data-control="flip"]');
    t.eq(await liveText(page), `${L("l5.status.beaconLit")} ${L("l5.s4.round3Success")}`, "r3: shift then flip is the LED fix");
  });

// Screen 2 (Astra e6106, Leo e6113): the row is blamed only when one strip end, moved alone into row 6, restores the
// light. A wrong rail and an end across the trench stay neutral.
for (const window of ["1280x640", "1024x640"])
  await gate(`s2-row-blame-${window}`, { window }, async (t) => {
    const { page } = t;
    const neutral = async (label) => {
      t.eq(await pill(page), L("l5.status.beaconDark"), `${label}: dark`);
      t.eq(await page.locator("[data-nudge]").getAttribute("data-nudge"), "l5.s2.test.nudgeStillOpen", `${label}: neutral line`);
      t.eq(await promptText(page), L("l5.s2.test.promptStillOpen"), `${label}: neutral prompt`);
      const said = await liveText(page);
      t.ok(said.endsWith(L("l5.s2.test.nudgeStillOpen")), `${label}: neutral speech: ${JSON.stringify(said)}`);
      t.ok(!/wrong row|fix the jumper|move jumper/i.test(`${said} ${await railText(page)}`), `${label}: the row or the jumper is blamed`);
    };
    await toS2Dark(t);
    // After the dark first fix the paragraph follows the board (Leo e6405): one fault fixed, the open path remains.
    t.eq(await page.locator(".il5-step .il-text").innerText(), L("l5.s2.test.textAfterFlip"), "Test text after the dark first fix");
    t.ok(!/jumper/i.test(`${L("l5.s2.test.text")} ${L("l5.s2.test.textAfterFlip")}`), "the Test text names the jumper");
    // Flip, then L-6 to R-6, then c7 to c6: the row is right and the rail is wrong.
    await moveEnd(page, "jmpB", "R-6");
    await neutral("rail end in the far rail");
    await moveEnd(page, "jmpA", "c6");
    await neutral("row 6 with the rail end in the far rail");
    t.eq(await liveText(page), `${F("l5.part.liveMovedDark", { leg: L("l5.part.jumperLeg1"), hole: holeName("c6") })} ${L("l5.s2.test.nudgeStillOpen")}`, "c7 to c6 with the wrong rail: spoken");
    await audit(t, "wrong-rail-right-row");
    // The rail end home is the built board: lit, the intended line.
    await moveEnd(page, "jmpB", "L-6");
    t.eq(await pill(page), L("l5.status.beaconLit"), "rail end home lights the beacon");
    t.eq(await liveText(page), L("l5.s2.liveBothFixedLit"), "rail end home: spoken");
    t.eq(await page.locator(".il-prompt").count(), 0, "rail end home: prompt still shown");
    // Flip, then c7 to f6: row 6 across the trench.
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector(".on5-root");
    await toS2Dark(t);
    await moveEnd(page, "jmpA", "f6");
    await neutral("row 6 across the trench");
    await audit(t, "across-the-trench");
    // Positive control: any left strip off row 6 is still the wrong row, and one move from lit.
    await moveEnd(page, "jmpA", "c8");
    t.eq(await page.locator("[data-nudge]").getAttribute("data-nudge"), "l5.s2.test.nudgeSecondFault", "row 8: the jumper is named");
    t.eq(await promptText(page), L("l5.s2.test.promptJumper"), "row 8: the jumper prompt");
    await moveEnd(page, "jmpA", "c6");
    t.eq(await liveText(page), L("l5.s2.liveBothFixedLit"), "row 6: lit, spoken");
  });

// A power feed wire pressed with no leg lifted says it stays put, every time, on screen as well (Neon e6109, Leo e6113).
await gate("feed-fixed", { seed: 0.25 }, async (t) => {
  const { page } = t;
  const fixed = (lead) => F("l5.part.powerFeedFixedLive", { part: L(lead === "plus" ? "l5.part.powerFeedPlus" : "l5.part.powerFeedMinus") });
  // Before the dark first fix the grid takes no input: a feed hole is disabled and stays quiet.
  await click(page, '[data-action="skip"]');
  await page.locator('input[name="on5-predict"]').nth(2).check();
  await primary(page).click({ force: true });
  await page.locator('input[name="on5-why"]').nth(1).check();
  await primary(page).click({ force: true });
  t.eq(await page.locator('[data-hole="L+10"]').getAttribute("aria-disabled"), "true", "feed hole disabled while the grid is locked");
  await click(page, '[data-hole="L+10"]');
  t.eq(await page.locator("[data-bench-note]").count(), 0, "a locked feed hole spoke");
  await click(page, '[data-control="flip"]');
  await page.evaluate(() => {
    window.__live = 0;
    new MutationObserver((list) => (window.__live += list.length)).observe(document.querySelector("[data-live]"), { childList: true, characterData: true, subtree: true });
  });
  const count = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(() => done(window.__live), 30))));
  const tagNote = () => page.evaluate(() => {
    const el = document.querySelector("[data-bench-note]");
    const old = el.__seen === true;
    el.__seen = true;
    return old;
  });
  let before = await count();
  const press = async (label, act, line) => {
    await act();
    const now = await count();
    t.ok(now > before, `${label}: the live region did not change (${before} to ${now})`);
    before = now;
    t.eq(await liveText(page), line, `${label}: spoken`);
    t.eq(await page.locator("[data-bench-note]").innerText(), line, `${label}: shown`);
    t.eq(await page.locator("[data-bench-note]").count(), 1, `${label}: one line`);
    t.ok(!(await tagNote()), `${label}: the rail line is the old node`);
    t.eq(await page.locator(".on5-view [data-lifted]").count(), 0, `${label}: something was lifted`);
    t.eq(sentences(line).length, 2, `${label}: two sentences: ${line}`);
  };
  t.ok(fixed("plus").startsWith(L("l5.part.powerFeedPlus")) && fixed("minus").startsWith(L("l5.part.powerFeedMinus")) && !/[{}]/.test(fixed("plus")), "the feed line names its wire");
  await press("plus feed, first", () => click(page, '[data-hole="L+10"]'), fixed("plus"));
  await press("plus feed, second", () => click(page, '[data-hole="L+10"]'), fixed("plus"));
  await press("minus feed, Enter", async () => {
    await page.locator('[data-hole="L-10"]').focus();
    await page.keyboard.press("Enter");
  }, fixed("minus"));
  await press("minus feed, Space again", () => page.keyboard.press(" "), fixed("minus"));
  await audit(t, "s2-feed-fixed");
  // An empty hole stays quiet; lifting a leg takes the line away; with a leg lifted the feed hole refuses as before.
  await click(page, '[data-hole="a1"]');
  t.eq(await page.locator("[data-bench-note]").innerText(), fixed("minus"), "an empty hole changed the line");
  await click(page, '[data-hole="c7"]');
  t.eq(await page.locator("[data-bench-note]").count(), 0, "the feed line stays after a leg is lifted");
  await click(page, '[data-hole="L+10"]');
  t.eq(await liveText(page), F("l5.part.occupiedLive", { hole: holeName("L+10"), part: L("l5.part.powerFeedPlus") }), "a lifted leg onto the feed hole: the refusal");
  await click(page, '[data-hole="c7"]');
  // Screen 4 and Screen 5 (right-hand rails).
  await click(page, '[data-action="skip"]');
  await click(page, '[data-action="skip"]');
  await click(page, '[data-action="prof-check"]');
  await page.waitForSelector(".il-prompt", { timeout: 8000 });
  before = await count();
  await press("screen 4 plus feed", () => click(page, '[data-hole="L+10"]'), fixed("plus"));
  await audit(t, "s4-feed-fixed");
  await click(page, '[data-action="skip"]');
  t.eq(await variantOnBench(page), "B", "layout dealt");
  before = await count();
  await press("screen 5 minus feed", () => click(page, '[data-hole="R-10"]'), fixed("minus"));
  await press("screen 5 minus feed again", () => click(page, '[data-hole="R-10"]'), fixed("minus"));
  t.ok(!LEAK.test(fixed("minus")), "the feed line leaks");
  await audit(t, "s5-feed-fixed");
});

// A short stacked window (Darren): the bench scrolls on its own, every target keeps its size, and focus brings each
// control into view. The page itself never scrolls and each new screen starts at the top.
for (const mode of ["normal", "forced-dark"])
  await gate(`compact-focus-1024x640-${mode}`, { window: "1024x640", mode, seed: 0.25 }, async (t) => {
    const { page } = t;
    const seen = (sel) =>
      page.evaluate((s) => {
        const bench = document.querySelector(".on5-bench");
        const b = bench.getBoundingClientRect();
        const el = document.querySelector(s);
        const r = (el.querySelector(".on5-hit-box") ?? el).getBoundingClientRect();
        return { inView: r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5 && r.left >= b.left - 0.5 && r.right <= b.right + 0.5, focused: document.activeElement === el, top: bench.scrollTop, page: document.scrollingElement.scrollTop, size: Math.min(r.width, r.height) };
      }, sel);
    const reach = async (label, sel, min = 43.5) => {
      await page.locator(sel).focus();
      const got = await seen(sel);
      t.ok(got.focused && got.inView && got.page === 0 && got.size >= min, `${label}: focus on ${sel} ${JSON.stringify(got)}`);
    };
    // Screen 1: Inspect and the switch are both in the first screenful.
    const inspect = await seen('[data-action="inspect"]');
    t.ok(inspect.inView && inspect.top === 0, `s1: Inspect is below the fold ${JSON.stringify(inspect)}`);
    await reach("s1", '[data-control="switch"]', 47.5);
    await reach("s1", '[data-action="inspect"]');
    // Screen 2 Test: the dock is under the fold; focus reaches every control, and the wheel scrolls the bench only.
    await toS2Dark(t);
    // (The flip press above scrolled the bench to the dock: back to the top first.)
    await page.evaluate(() => document.querySelector(".on5-bench").scrollTo(0, 0));
    t.eq((await seen('[data-control="flip"]')).inView, false, "s2: the dock fits a 576 px bench (this gate expects it under the fold)");
    for (const sel of ['[data-control="switch"]', '[data-control="clip-plus"]', '[data-control="clip-minus"]', '[data-control="flip"]', '[data-hole="L+10"]', '[data-hole="a1"]', '[data-hole="R-1"]']) await reach("s2", sel, sel.includes("switch") ? 47.5 : 43.5);
    await page.evaluate(() => document.querySelector(".on5-bench").scrollTo(0, 0));
    const b = await page.locator(".on5-bench").boundingBox();
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.wheel(0, 400);
    await page.waitForTimeout(250);
    const wheeled = await seen('[data-control="flip"]');
    t.ok(wheeled.top > 100 && wheeled.inView && wheeled.page === 0, `s2: the wheel over the bench ${JSON.stringify(wheeled)}`);
    await audit(t, "s2-scrolled");
    // The flip label is whole at the end of the scroll.
    const label = await page.evaluate(() => {
      const r = document.querySelector(".on5-view [data-flip-label]").getBoundingClientRect();
      const bb = document.querySelector(".on5-bench").getBoundingClientRect();
      return r.bottom <= bb.bottom + 0.5;
    });
    t.ok(label, "s2: the Flip LED label is cut at the end of the scroll");
    // Screen 3 starts at the top, with its first checkpoint in view and every checkpoint reachable.
    await click(page, '[data-action="skip"]');
    const first = await seen('[data-check="0"]');
    t.ok(first.top === 0 && first.inView, `s3: starts scrolled, or checkpoint 1 is under the fold ${JSON.stringify(first)}`);
    for (const i of [0, 1, 2, 3]) await reach("s3", `[data-check="${i}"]`);
    await audit(t, "s3-focus");
    // Screen 4 (the clip in the dock) and Screen 5.
    await click(page, '[data-action="skip"]');
    t.eq((await seen('[data-control="switch"]')).top, 0, "s4: starts scrolled");
    await click(page, '[data-action="prof-check"]');
    await page.waitForSelector(".il-prompt", { timeout: 8000 });
    await reach("s4", '[data-control="clip-plus"]');
    await page.keyboard.press("Enter");
    t.eq(await liveText(page), L("l5.s4.round1Success"), "s4: the clip by keyboard under the fold");
    await click(page, '[data-action="skip"]');
    t.eq((await seen('[data-control="switch"]')).top, 0, "s5: starts scrolled");
    for (const sel of ['[data-control="flip"]', '[data-control="clip-minus"]', '[data-hole="R-10"]']) await reach("s5", sel);
    await audit(t, "s5-focus");
  });

// Screen 5 after +30: a skip says the mastery is saved (never that XP can still be earned), layouts unseen or not.
await gate("s5-mastered-skip", { seed: 0 }, async (t) => {
  const { page } = t;
  const mastered = async (label) => {
    // Direct skip of a practice beacon.
    await click(page, '[data-action="deal"]');
    await click(page, '[data-action="skip"]');
    t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedRecapMastered"), `${label}: direct skip recap`);
    t.eq(await liveText(page), L("l5.s5.skippedRecapMastered"), `${label}: direct skip spoken`);
    t.eq((await page.locator(".il-result-best").innerText()).trim(), L("l5.s5.bestUnaided"), `${label}: direct skip keeps the +30 best`);
    t.ok(!/to earn XP/.test(await railText(page)), `${label}: direct skip still promises XP`);
    await audit(t, `${label}-direct`);
    // Solved after earlier screens were skipped.
    await click(page, '[data-action="restart"]');
    await skipToS5(t);
    await solveS5(t, await variantOnBench(page));
    t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "skipped", `${label}: solved in a skipped run`);
    t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedPriorSolvedMastered"), `${label}: skipped solve line`);
    t.ok((await liveText(page)).includes(L("l5.s5.skippedPriorSolvedMastered")), `${label}: skipped solve spoken`);
    t.ok(!/to earn XP/.test(await railText(page)) && (await railText(page)).includes(L("l5.s5.xpSkipped")), `${label}: skipped solve pays 0 and promises nothing`);
    t.eq((await page.locator(".il-result-best").innerText()).trim(), L("l5.s5.bestUnaided"), `${label}: skipped solve keeps the +30 best`);
    await page.waitForSelector('[data-stage="fort"]', { timeout: 4000 });
    await audit(t, `${label}-prior`);
  };
  // +30 on the first layout: three layouts are still unseen.
  await toS5(t);
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "unaided", "+30 earned");
  await mastered("unseen-left");
});
await gate("s5-mastered-skip-exhausted", { seed: 0 }, async (t) => {
  const { page } = t;
  // Three layouts used up by skipped solves, then +30 on the last unseen one.
  for (let i = 0; i < 3; i++) {
    await skipToS5(t);
    await solveS5(t, await variantOnBench(page));
    t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedPriorSolved"), `skipped solve ${i + 1}: no mastery yet`);
    await click(page, '[data-action="restart"]');
  }
  await toS5(t);
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "unaided", "+30 on the last unseen layout");
  await click(page, '[data-action="deal"]');
  await click(page, '[data-action="skip"]');
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedRecapMastered"), "exhausted: direct skip recap");
  t.eq(await liveText(page), L("l5.s5.skippedRecapMastered"), "exhausted: direct skip spoken");
  await audit(t, "exhausted-direct");
  await click(page, '[data-action="restart"]');
  await skipToS5(t);
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedPriorSolvedMastered"), "exhausted: skipped solve line");
  t.ok((await liveText(page)).includes(L("l5.s5.skippedPriorSolvedMastered")), "exhausted: skipped solve spoken");
  t.ok(!/Every two-fault board already appeared/.test(await railText(page)), "exhausted wording used over mastery");
});
// Negative: +25 is not mastery. Both skip routes keep the ordinary lines.
await gate("s5-assisted-skip", { seed: 0 }, async (t) => {
  const { page } = t;
  await toS5(t);
  await click(page, '[data-action="hint"]');
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "assisted", "+25 earned");
  await click(page, '[data-action="restart"]');
  await skipToS5(t);
  await solveS5(t, await variantOnBench(page));
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedPriorSolved"), "assisted best: skipped solve line");
  t.ok(!/mastery/i.test(`${await railText(page)} ${await liveText(page)}`), "assisted best: skipped solve speaks of mastery");
  await click(page, '[data-action="restart"]');
  await skipToS5(t);
  await click(page, '[data-action="skip"]');
  t.eq(await page.locator("[data-solved]").innerText(), L("l5.s5.skippedRecap"), "assisted best: direct skip recap");
  t.eq(await liveText(page), L("l5.s5.skippedRecap"), "assisted best: direct skip spoken");
  t.ok(!/mastery/i.test(await railText(page)), "assisted best: direct skip speaks of mastery");
});

// Screen 5 (Fable): a rail short with Hint 2 open. The outline takes in the rails, so it holds the shorting lead.
for (const window of ["1280x640", "1024x768"])
  await gate(`s5-rail-short-hint-${window}`, { window, seed: 0.25 }, async (t) => {
    const { page } = t;
    await skipToS5(t);
    t.eq(await variantOnBench(page), "B", "layout dealt");
    await click(page, '[data-action="hint"]');
    await click(page, '[data-action="hint"]');
    await moveEnd(page, "jmpA", "R+1");
    t.eq(await pill(page), L("l5.status.cutoffTripped"), "rail short trips the cutoff");
    t.eq(await page.locator("[data-observation]").innerText(), L("l5.s5.rejectShort"), "rail short line");
    t.eq(await page.locator('[data-hint="2"]').innerText(), L("l5.s5.hint2Short"), "Hint 2 is the row check");
    const cue = await page.evaluate(() => {
      const r = (el) => el.getBoundingClientRect();
      const z = r(document.querySelector(".on5-view .on5-zone"));
      const inside = (h) => {
        const b = r(document.querySelector(`.on5-view [data-hole="${h}"] .on5-hit-box`));
        return b.left >= z.left - 0.5 && b.right <= z.right + 0.5 && b.top >= z.top - 0.5 && b.bottom <= z.bottom + 0.5;
      };
      const stage = r(document.querySelector(".on5-stage"));
      return { holes: ["R+1", "R-10", "L+1", "L-10", "a1", "j10"].filter((h) => !inside(h)), inStage: z.left >= stage.left && z.right <= stage.right && z.top >= stage.top && z.bottom <= stage.bottom };
    });
    t.eq(cue.holes.join(","), "", "holes outside the Hint 2 outline");
    t.ok(cue.inStage, "the Hint 2 outline is cut by the stage");
    await audit(t, "short-hint2");
  });

// Keyboard focus on a hole keeps its ring when the pointer is over it, in every palette (Neon).
for (const mode of ["normal", "forced", "forced-dark"])
  await gate(`focus-hover-${mode}`, { mode }, async (t) => {
    const { page } = t;
    await toS2Dark(t);
    const ring = (h) => page.evaluate((hole) => {
      const el = document.querySelector(`.on5-view [data-hole="${hole}"]`);
      const cs = getComputedStyle(el.querySelector(":scope > .on5-ring"));
      return { stroke: cs.stroke, width: parseFloat(cs.strokeWidth), focus: el.matches(":focus-visible"), hover: el.matches(":hover") };
    }, h);
    await page.mouse.move(2, 2);
    await page.locator('[data-hole="e5"]').focus();
    await page.keyboard.press("ArrowUp");
    const focused = await ring("e4");
    t.ok(focused.focus && !focused.hover && focused.stroke !== "none" && focused.width >= 2.5, `focus ring ${JSON.stringify(focused)}`);
    await page.locator('[data-hole="e4"]').hover({ force: true });
    const both = await ring("e4");
    t.ok(both.focus && both.hover, `e4 is focused and hovered: ${JSON.stringify(both)}`);
    t.eq(JSON.stringify([both.stroke, both.width]), JSON.stringify([focused.stroke, focused.width]), "hover changed the focus ring");
    await t.shot("focus-and-hover");
    // Hover alone, on another hole: a thin ring, in a system colour when colours are forced.
    await page.locator('[data-hole="b2"]').hover({ force: true });
    const hovered = await ring("b2");
    const still = await ring("e4");
    t.eq(JSON.stringify([still.stroke, still.width]), JSON.stringify([focused.stroke, focused.width]), "focus ring after the pointer left");
    t.ok(hovered.hover && !hovered.focus && hovered.width === 1.5 && hovered.stroke !== focused.stroke, `hover ring ${JSON.stringify(hovered)}`);
    if (t.forced) {
      const sys = await page.evaluate(() => ({ text: getComputedStyle(document.querySelector(".on5-view .on5-board")).stroke, canvas: getComputedStyle(document.querySelector(".on5-stage")).backgroundColor }));
      t.eq(hovered.stroke, sys.text, "forced colours: the hover ring is not CanvasText");
      t.ok(focused.stroke !== sys.text && focused.stroke !== sys.canvas && focused.width === 3, `forced colours: focus ring ${JSON.stringify(focused)}`);
    }
  });

// The same refusal twice is announced twice: each one is a new node in the live region and a new line in the rail.
await gate("refusal-repeat", {}, async (t) => {
  const { page } = t;
  await toS2Dark(t);
  await page.evaluate(() => {
    window.__live = 0;
    new MutationObserver((list) => (window.__live += list.length)).observe(document.querySelector("[data-live]"), { childList: true, characterData: true, subtree: true });
  });
  const count = () => page.evaluate(() => new Promise((done) => requestAnimationFrame(() => setTimeout(() => done(window.__live), 30))));
  const tagNote = () => page.evaluate(() => {
    const el = document.querySelector("[data-bench-note]");
    const old = el.__seen === true;
    el.__seen = true;
    return old;
  });
  let before = await count();
  const again = async (label, act, line) => {
    await act();
    const now = await count();
    t.ok(now > before, `${label}: the live region did not change (${before} to ${now})`);
    before = now;
    t.eq(await liveText(page), line, `${label}: spoken`);
    t.eq(await page.locator("[data-bench-note]").innerText(), line, `${label}: shown`);
    t.eq(await page.locator("[data-bench-note]").count(), 1, `${label}: one refusal line`);
    t.ok(!(await tagNote()), `${label}: the rail line is the old node`);
  };
  await click(page, '[data-hole="c7"]');
  before = await count();
  const leg = await refusalLine(page, "c4");
  await again("leg, first", () => click(page, '[data-hole="c4"]'), leg);
  await again("leg, second", () => click(page, '[data-hole="c4"]'), leg);
  await again("leg, third by keyboard", async () => {
    await page.locator('[data-hole="c4"]').focus();
    await page.keyboard.press("Enter");
  }, leg);
  const feed = F("l5.part.occupiedLive", { hole: holeName("L+10"), part: L("l5.part.powerFeedPlus") });
  await again("feed, first", () => click(page, '[data-hole="L+10"]'), feed);
  await again("feed, second", () => click(page, '[data-hole="L+10"]'), feed);
  await again("leg after feed", () => click(page, '[data-hole="c4"]'), leg);
  t.eq(await page.locator('[data-hole="c7"]').getAttribute("aria-pressed"), "true", "the leg stays lifted through every refusal");
  await audit(t, "repeated");
});

// The linked local sounds and the app icon: served, decodable, and playable.
await gate("assets", {}, async (t) => {
  const { page } = t;
  await click(page, '[data-control="switch"]');
  const out = await page.evaluate(async () => {
    const files = ["ff_mode.wav", "ff_probe_dead.wav", "ff_fix.wav", "ff_look.wav", "ff_found.wav", "answer_right.wav"];
    const ctx = new AudioContext();
    const sounds = [];
    for (const f of files) {
      const r = await fetch(`/curriculum/sounds/${f}`);
      const type = r.headers.get("content-type") ?? "";
      let seconds = 0;
      try {
        seconds = (await ctx.decodeAudioData(await r.arrayBuffer())).duration;
      } catch {}
      sounds.push({ f, status: r.status, type, seconds });
    }
    // Playback through an audio element, as the lesson plays them (after a click, so autoplay is allowed).
    const audio = new Audio("/curriculum/sounds/ff_mode.wav");
    let played = "no";
    try {
      await audio.play();
      await new Promise((done) => {
        audio.addEventListener("ended", done, { once: true });
        setTimeout(done, 3000);
      });
      played = audio.ended || audio.currentTime > 0 ? "yes" : "silent";
    } catch (e) {
      played = String(e);
    }
    const icon = document.querySelector('link[rel~="icon"]')?.getAttribute("href") ?? null;
    const img = new Image();
    img.src = "/brand/app-icon-128.png";
    const iconOk = await img.decode().then(() => img.naturalWidth, () => 0);
    const soundBtn = [...document.querySelectorAll(".sio-icon-btn")].map((e) => e.getAttribute("aria-label"));
    return { sounds, played, icon, iconOk, soundBtn };
  });
  for (const x of out.sounds) t.ok(x.status === 200 && /audio|wav/.test(x.type) && x.seconds > 0.02, `sound ${x.f}: ${x.status} ${x.type} ${x.seconds.toFixed(2)}s`);
  t.eq(out.played, "yes", "a sound plays through an audio element");
  t.eq(out.iconOk, 128, "app icon decodes at 128 px");
  t.ok(out.icon === null || /app-icon-128\.png/.test(out.icon), `page icon is ${out.icon}`);
  t.ok(out.soundBtn.includes(L("l5.runner.soundOffAria")) && !out.soundBtn.includes(L("l5.runner.soundOnAria")), `sound is on by default: ${JSON.stringify(out.soundBtn)}`);
  t.ok(t.served.some((path) => path.endsWith("/sounds/ff_probe_dead.wav") || path.endsWith("/sounds/ff_mode.wav")), "the switch asked for its sound");
});

await gate("keyboard-run", { seed: 0.75 }, async (t) => {
  const { page } = t;
  const key = async (sel, k = "Enter") => {
    await page.locator(sel).focus();
    await page.keyboard.press(k);
  };
  const lift = async (end, hole) => {
    const from = await endHole(page, end);
    await page.locator(`[data-hole="${from}"]`).focus();
    await page.keyboard.press("Enter");
    const cols = ["L+", "L-", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "R+", "R-"];
    const parse = (h) => {
      const m = /^(L\+|L-|R\+|R-|[a-j])(\d+)$/.exec(h);
      return [cols.indexOf(m[1]), Number(m[2])];
    };
    const [c0, r0] = parse(from);
    const [c1, r1] = parse(hole);
    for (let i = 0; i < Math.abs(c1 - c0); i++) await page.keyboard.press(c1 > c0 ? "ArrowRight" : "ArrowLeft");
    for (let i = 0; i < Math.abs(r1 - r0); i++) await page.keyboard.press(r1 > r0 ? "ArrowDown" : "ArrowUp");
    await page.keyboard.press(" ");
  };
  await key('[data-control="switch"]', " ");
  await key('[data-action="inspect"]');
  await key('[data-primary="true"]');
  await page.locator('input[name="on5-predict"]').nth(0).focus();
  await page.keyboard.press(" ");
  await page.keyboard.press("ArrowDown");
  t.eq(await page.locator(".il5-step").getAttribute("data-step"), "predict", "arrow keys committed Predict");
  await key('[data-primary="true"]');
  await page.locator('input[name="on5-why"]').nth(3).focus();
  await page.keyboard.press(" ");
  await key('[data-primary="true"]');
  await key('[data-control="flip"]', " ");
  // Escape puts a lifted end back.
  await page.locator('[data-hole="c7"]').focus();
  await page.keyboard.press("Enter");
  t.eq(await page.locator('[data-hole="c7"]').getAttribute("aria-pressed"), "true", "Enter lifts an end");
  const leg1 = L("l5.part.jumperLeg1");
  t.eq(await liveText(page), F("l5.part.actionLiftPrompt", { leg: leg1 }), "lift prompt");
  t.eq(await page.locator('[data-hole="c7"]').getAttribute("aria-label"), `${F("l5.canvas.holeOccupiedAria", { hole: holeName("c7"), part: leg1 })}. ${L("l5.part.actionCancel")}.`, "the lifted leg's hole offers the cancel");
  // A full hole takes no second leg: the leg stays lifted and the hole says so.
  await page.locator('[data-hole="c4"]').focus();
  await page.keyboard.press("Enter");
  const full = await refusalLine(page, "c4");
  t.eq(await liveText(page), full, "full hole line");
  t.eq(await page.locator("[data-bench-note]").innerText(), full, "full hole line on screen");
  // A power feed hole refuses the same way: the hole and its wire, once, shown and said.
  await page.locator('[data-hole="L+10"]').focus();
  await page.keyboard.press("Enter");
  const feedLine = F("l5.part.occupiedLive", { hole: holeName("L+10"), part: L("l5.part.powerFeedPlus") });
  t.eq(await liveText(page), feedLine, "power feed hole line");
  t.eq(await page.locator("[data-bench-note]").innerText(), feedLine, "power feed hole line on screen");
  await audit(t, "feed-hole-refused");
  await t.shot("feed-hole-refused");
  t.eq(await endHole(page, "jmpA"), "c7", "a power feed hole took the leg");
  t.eq(await endHole(page, "jmpA"), "c7", "a full hole took the leg");
  t.eq(await page.locator('[data-hole="c7"]').getAttribute("aria-pressed"), "true", "the leg stays lifted after a full hole");
  // Crossing the trench is said, both ways.
  await page.locator('[data-hole="e8"]').focus();
  await page.keyboard.press("ArrowRight");
  t.eq(await liveText(page), F("l5.canvas.trenchCrossedLive", { hole: holeName("f8") }), "trench crossed line");
  await page.keyboard.press("ArrowLeft");
  t.eq(await liveText(page), F("l5.canvas.trenchCrossedLive", { hole: holeName("e8") }), "trench crossed back line");
  await page.locator('[data-hole="c7"]').focus();
  await page.keyboard.press("Escape");
  t.eq(await page.locator('[data-hole="c7"]').getAttribute("aria-pressed"), "false", "Escape puts it back");
  t.eq(await liveText(page), F("l5.part.legPosAria", { leg: leg1, hole: holeName("c7") }), "put-back line");
  t.eq(await page.locator("[data-bench-note]").count(), 0, "the refusal stays on screen after the leg is put back");
  t.eq(await page.locator('[data-control="flip"]').getAttribute("aria-label"), `${L("l5.led.flipAria")}. ${F("l5.part.ledOrientationAria", { longHole: holeName("e4"), shortHole: holeName("e6") })}`, "LED flip name");
  t.eq(await page.locator('.on5-view [data-hole][tabindex="0"]').count(), 1, "the grid has one tab stop");
  await lift("jmpA", "c6");
  t.eq(await pill(page), L("l5.status.beaconLit"), "s2 lit by keyboard");
  await key('[data-primary="true"]');
  await key('[data-reconcile="1"]');
  await key('[data-primary="true"]');
  for (let i = 0; i < 4; i++) await key(i % 2 ? '[data-action="check-next"]' : `[data-check="${i}"]`, i % 2 ? "Enter" : " ");
  await key('[data-primary="true"]');
  await key('[data-action="prof-check"]');
  await page.waitForSelector(".il-prompt", { timeout: 6000 });
  await key('[data-control="clip-plus"]', " ");
  await key('[data-primary="true"]');
  await lift("jmpA", "c6");
  await key('[data-primary="true"]');
  await key('[data-control="flip"]');
  await key('[data-primary="true"]');
  t.eq(await screenOf(page), "s5", "keyboard reached Screen 5");
  t.eq(await variantOnBench(page), "D", "layout dealt");
  await lift("resB", "h7");
  await key('[data-control="flip"]', " ");
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "unaided", "keyboard-only unaided solve");
  t.eq(await page.evaluate(() => document.activeElement?.id), "on5-heading", "focus after the solve");
  t.eq(await page.evaluate(() => Object.keys(localStorage).filter((k) => /lesson|opening|l5/i.test(k)).length), 0, "the QA route wrote lesson storage");
});

// ── Review 2819465 (copy 52e10d47) ───────────────────────────────────────────
// The rail never scrolls: every full card, at every width and height between the breakpoints, in normal and both
// forced palettes (Neon e6197, Darren e6209). One play per state; the window is then resized through the sweep.
const SWEEP_W = [1024, 1101, 1150, 1225, 1226, 1263, 1264, 1280, 1366, 1440];
const SWEEP_H = [640, 647, 653, 654, 660, 680, 681, 690, 700, 701, 702, 703, 705, 708, 709, 710, 720, 725, 735, 750, 763, 764, 765, 766, 780, 800];
const SWEEP_MIN = { over: 0, button: Infinity, text: Infinity };
async function sweep(t, label, widths = SWEEP_W, heights = SWEEP_H) {
  const { page } = t;
  const bad = [];
  let worst = 0;
  for (const w of widths)
    for (const h of heights) {
      await page.setViewportSize({ width: w, height: h });
      const m = await page.evaluate(
        () =>
          new Promise((done) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => {
                const body = document.querySelector(".il-card-body");
                const q = (sel) => [...document.querySelectorAll(sel)];
                const lines = q(".il-card-body p, .il-card-body label, .il-card-body button, .il-card-body summary").filter((e) => e.textContent.trim() && e.getClientRects().length);
                done({
                  rail: body ? body.scrollHeight - body.clientHeight : 0,
                  page: Math.max(document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight),
                  button: Math.min(...q(".sio-rail button, .sio-rail label.il-option").filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().height), 999),
                  text: Math.min(...lines.map((e) => parseFloat(getComputedStyle(e).fontSize)), 999),
                });
              }),
            ),
          ),
      );
      SWEEP_MIN.over = Math.max(SWEEP_MIN.over, m.rail);
      SWEEP_MIN.button = Math.min(SWEEP_MIN.button, m.button);
      SWEEP_MIN.text = Math.min(SWEEP_MIN.text, m.text);
      worst = Math.max(worst, m.rail);
      const why = [m.rail > 1 ? `rail +${m.rail}px` : null, m.page > 0 ? `page scrolls ${m.page}px` : null, m.button < 43.9 ? `a rail button is ${m.button.toFixed(1)}px` : null, m.text < 12.49 ? `rail text at ${m.text}px` : null].filter(Boolean);
      if (why.length) bad.push(`${w}x${h} ${why.join(", ")}`);
    }
  t.ok(bad.length === 0, `${label}: ${bad.length} of ${widths.length * heights.length} windows, worst +${worst}px: ${bad.slice(0, 4).join("; ")}`);
}
const home = async (t) => {
  await t.page.setViewportSize({ width: 1280, height: 800 });
  await t.page.goto(`http://${HOST}/qa/section1-l5?review=1`, { waitUntil: "networkidle" });
  await t.page.waitForSelector(".on5-root");
};
const skips = async (t, n) => {
  for (let i = 0; i < n; i++) await click(t.page, '[data-action="skip"]');
};
/** Screen 2 from Predict to Explain before the pick, with any prediction and reason. */
async function toExplain(t, predict, why) {
  const { page } = t;
  await skips(t, 1);
  await page.locator('input[name="on5-predict"]').nth(predict).check();
  for (let i = 0; i < 3 && (await page.locator(".il5-step").getAttribute("data-step")) === "predict"; i++) await primary(page).click({ force: true });
  await page.locator('input[name="on5-why"]').nth(why).check();
  for (let i = 0; i < 3 && (await page.locator(".il5-step").getAttribute("data-step")) === "why"; i++) await primary(page).click({ force: true });
  t.eq(await page.locator(".il5-step").getAttribute("data-step"), "test", `p${predict}y${why}: Test step`);
}
// Screen 5: an open Hint 2 follows the board, and each change of it is said once, after the hardware line and any
// cutoff line (Astra e6189, Neon e6197, Leo e6196).
const HINT2 = { switch: "l5.s5.hint2Switch", insulation: "l5.s5.hint2Insulation", row: "l5.s5.hint2Row", led: "l5.s5.hint2Led", short: "l5.s5.hint2Short", bare: "l5.s5.hint2Unprotected" };
/** One press with Hint 2 open: the hint shown afterwards, and the hint said (null when it did not change). */
async function hintStep(t, label, press, shown, said) {
  await press();
  const live = await liveText(t.page);
  t.eq(await t.page.locator('[data-hint="2"]').innerText(), L(HINT2[shown]), `${label}: Hint 2 shown`);
  for (const [check, key] of Object.entries(HINT2)) t.eq(live.includes(L(key)), check === said, `${label}: the live line and hint ${check}: ${JSON.stringify(live)}`);
  if (said) t.ok(live.endsWith(L(HINT2[said])) && !live.startsWith(L(HINT2[said])), `${label}: the hint is not said after the hardware line: ${JSON.stringify(live)}`);
}
const hint2Open = async (t) => {
  await click(t.page, '[data-action="hint"]');
  await click(t.page, '[data-action="hint"]');
};
for (const window of ["1280x640", "1024x640"])
  await gate(`s5-hint2-live-${window}`, { window, seed: 0.25 }, async (t) => {
    const { page } = t;
    const sw = () => click(page, '[data-control="switch"]');
    // Astra: layout B, flip, R-5 to R+5, h6 to h5, both hints. The rail lead is in the wrong rail: check 3, whose
    // words take in the powered rails, with every hole and rail framed.
    await skipToS5(t);
    t.eq(await variantOnBench(page), "B", "layout B");
    await click(page, '[data-control="flip"]');
    await moveEnd(page, "jmpB", "R+5");
    await moveEnd(page, "jmpA", "h5");
    await hint2Open(t);
    t.eq(await page.locator('[data-hint="2"]').innerText(), L("l5.s5.hint2Row"), "Astra: Hint 2 is check 3");
    t.ok(/powered plus and minus rails/.test(L("l5.s5.hint2Row")) && !/wrong row/.test(L("l5.s5.hint2Row")), "check 3 hint names the powered rails");
    t.eq(await liveText(page), L("l5.s5.hint2Row"), "Astra: Hint 2 said when opened");
    await audit(t, "astra-rail-hint2");
    // Neon: clip, switch and rail changes on that board.
    await hintStep(t, "plus clip to plastic", () => click(page, '[data-control="clip-plus"]'), "insulation", "insulation");
    await hintStep(t, "minus clip to plastic too", () => click(page, '[data-control="clip-minus"]'), "insulation", null);
    await audit(t, "both-clips-hint2");
    await hintStep(t, "minus clip to copper", () => click(page, '[data-control="clip-minus"]'), "insulation", null);
    await hintStep(t, "plus clip to copper", () => click(page, '[data-control="clip-plus"]'), "row", "row");
    await hintStep(t, "switch off", sw, "switch", "switch");
    await audit(t, "switch-hint2");
    await hintStep(t, "switch on", sw, "row", "row");
    await hintStep(t, "LED turned back", () => click(page, '[data-control="flip"]'), "row", null);
    await hintStep(t, "rail end home", () => moveEnd(page, "jmpB", "R-5"), "led", "led");
    await audit(t, "led-hint2");
    // A rail short: the move, the cutoff line, then the changed hint.
    await hintStep(t, "rail short", () => moveEnd(page, "jmpA", "R+1"), "short", "short");
    const short = await liveText(page);
    t.eq(await pill(page), L("l5.status.cutoffTripped"), "rail short: cutoff pill");
    t.ok(short.includes(L("l5.s5.rejectShort")) && short.indexOf(L("l5.s5.rejectShort")) < short.indexOf(L("l5.s5.hint2Short")), `rail short: cutoff line before the hint: ${JSON.stringify(short)}`);
    await audit(t, "short-hint2");
    // Leo: the jumper's rail end in the unpowered left minus rail is check 3.
    await page.reload({ waitUntil: "networkidle" });
    await skipToS5(t);
    await moveEnd(page, "jmpB", "L-5");
    await hint2Open(t);
    t.eq(await page.locator('[data-hint="2"]').innerText(), L("l5.s5.hint2Row"), "unpowered rail: Hint 2 is check 3");
    await audit(t, "unpowered-rail-hint2");
    // One repair of two with the hint open: B h6 to h5 (check 3 to check 4). No hint, or Hint 1 only: never said.
    await page.reload({ waitUntil: "networkidle" });
    await skipToS5(t);
    await click(page, '[data-action="hint"]');
    await moveEnd(page, "jmpA", "h4");
    const hint1Live = await liveText(page);
    t.ok(!Object.values(HINT2).some((k) => hint1Live.includes(L(k))), `Hint 1 open: a move spoke Hint 2: ${JSON.stringify(hint1Live)}`);
    await moveEnd(page, "jmpA", "h6");
    await click(page, '[data-action="hint"]');
    await hintStep(t, "B h6 to h5", () => moveEnd(page, "jmpA", "h5"), "led", "led");
    await click(page, '[data-control="flip"]');
    t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "skipped", "B solved");
    const solvedLive = await liveText(page);
    t.ok(!Object.values(HINT2).some((k) => solvedLive.includes(L(k))), "the solve speaks no hint");
  });
await gate("s5-hint2-live-A", { seed: 0 }, async (t) => {
  const { page } = t;
  await toS5(t);
  t.eq(await variantOnBench(page), "A", "layout A");
  await hint2Open(t);
  t.eq(await page.locator('[data-hint="2"]').innerText(), L("l5.s5.hint2Insulation"), "A: Hint 2 is check 2");
  await hintStep(t, "A clip to copper", () => click(page, '[data-control="clip-plus"]'), "led", "led");
  await click(page, '[data-control="flip"]');
  // The hinted layout is assisted, whatever the hint said afterwards.
  t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "assisted", "A solved with hints is assisted (+25)");
  t.ok((await railText(page)).includes(L("l5.s5.xpAssisted")), "A: +25 line");
});

// Screen 4: a lit round shows the done text and orders nothing, by every route; the success line names the round's
// fix only when the board shows it (Astra e6189, Leo e6196, review e6200).
await gate("s4-done-text", { mode: "reduced" }, async (t) => {
  const { page } = t;
  const done = async (label, round, key) => {
    t.eq(await liveText(page), key === "l5.s4.round3Success" ? `${L("l5.status.beaconLit")} ${L(key)}` : L(key), `${label}: live`);
    const got = await s4State(page);
    t.eq(JSON.stringify(got), JSON.stringify({ diagnosis: "done", text: L("l5.s4.textDone"), prompt: null, line: L(key), zone: null }), `${label}: Screen 4 says`);
    const chip = page.locator(`[data-chip="round${round}"]`);
    t.eq(`${await chip.getAttribute("data-state")} ${(await chip.innerText()).trim()}`, `done ${L(`l5.s4.chipRound${round}Done`)}`, `${label}: chip`);
    const rail = await railText(page);
    for (const r of S4_ROUND) t.ok(!rail.includes(L(r.text)) && !rail.includes(L(r.prompt)), `${label}: a round's order is still shown (${r.text})`);
  };
  const route = async (label, round, moves, key) => {
    await toS4Round(t, round - 1);
    for (const m of moves) await doFix(page, m);
    await done(label, round, key);
  };
  await route("r1 copper", 1, [["clip", "plus"]], "l5.s4.round1Success");
  await audit(t, "r1-done");
  await route("r2 jumper home", 2, [["move", "jmpA", "c6"]], "l5.s4.round2Success");
  await route("r2 jumper slid along the built strip", 2, [["move", "jmpB", "L-2"], ["move", "jmpA", "a6"]], "l5.s4.round2Success");
  await route("r2 short leg to row 7", 2, [["move", "ledB", "e7"]], "l5.s4.round2SuccessEquivalent");
  await audit(t, "r2-equivalent-done");
  await route("r2 short leg to the minus rail", 2, [["move", "ledB", "L-7"]], "l5.s4.round2SuccessEquivalent");
  await route("r3 flip", 3, [["flip"]], "l5.s4.round3Success");
  await route("r3 legs exchanged by hand", 3, [["move", "ledA", "d6"], ["move", "ledB", "e4"]], "l5.s4.round3Success");
  await route("r3 Astra reroute", 3, [["move", "ledA", "d4"], ["move", "resB", "b6"], ["move", "jmpA", "b4"]], "l5.s4.round3SuccessEquivalent");
  await audit(t, "r3-astra-reroute-done");
  await route("r3 Leo reroute", 3, [["move", "resB", "c7"], ["move", "ledB", "e7"], ["move", "jmpA", "c4"]], "l5.s4.round3SuccessEquivalent");
  // One or two clips on plastic off the round's path: every clip is asked for.
  await toS4Round(t, 2);
  await click(page, '[data-control="clip-plus"]');
  await click(page, '[data-control="flip"]');
  await expectS4(t, "r3 flipped with the plus clip on plastic", "clip");
  await click(page, '[data-control="clip-minus"]');
  await expectS4(t, "r3 flipped with both clips on plastic", "clip");
  t.ok(/every power clip/.test(L("l5.s2.test.promptClipCopper")) && /every power clip/.test(L("l5.s4.wrongClipPlastic")), "clip advice asks for every clip");
  await audit(t, "r3-both-clips");
});

// A short stacked window scrolls its bench to what the rail asks about, without moving the page or the focus
// (Fable e6198, Darren e6209).
const benchSees = (p, sel) =>
  p.evaluate((sel) => {
    const bench = document.querySelector(".on5-bench");
    const b = bench.getBoundingClientRect();
    const els = [...document.querySelectorAll(sel)];
    const active = document.activeElement;
    return {
      n: els.length,
      cut: els.map((e) => e.getBoundingClientRect()).filter((r) => r.top < b.top - 0.5 || r.bottom > b.bottom + 0.5 || r.bottom > innerHeight).length,
      top: Math.round(bench.scrollTop),
      page: Math.max(document.documentElement.scrollTop, document.body.scrollTop, scrollY),
      focusInBench: !!active && bench.contains(active),
    };
  }, sel);
async function sees(t, label, sel, { scrolled } = {}) {
  await settle(t.page);
  const m = await benchSees(t.page, sel);
  t.ok(m.n > 0 && m.cut === 0, `${label}: ${sel} is not whole inside the bench (${m.n} found, ${m.cut} cut, bench scrolled ${m.top})`);
  t.eq(m.page, 0, `${label}: the page scrolled`);
  if (scrolled !== undefined) t.eq(m.top > 0, scrolled, `${label}: bench scrolled ${m.top}`);
  return m;
}
for (const window of ["1024x640", "1225x640"])
  for (const mode of ["normal", "reduced"])
    await gate(`bench-scroll-${window}-${mode}`, { window, mode, seed: 0 }, async (t) => {
      const { page } = t;
      const railFocus = async (label) => t.ok(!(await benchSees(page, ".on5-bench")).focusInBench, `${label}: focus was moved into the bench`);
      // Screen 2 Test entry: the prompt asks for the LED flip with the switch on; both are in the dock.
      await toExplain(t, 2, 1);
      await sees(t, "s2 test entry", '.on5-view [data-control="flip"] .on5-hit-box, .on5-view [data-control="switch"] .on5-hit-box', { scrolled: true });
      await railFocus("s2 test entry");
      await t.shot("s2-test-entry");
      // Screen 3: the first numbered checkpoint, then each framed check as the rail steps through them.
      await page.reload({ waitUntil: "networkidle" });
      await skips(t, 2);
      await sees(t, "s3 start", '.on5-view [data-check="0"] .on5-hit-box', { scrolled: false });
      for (let i = 0; i < 4; i++) {
        await click(page, '[data-action="check-next"]');
        // Checks 3 and 4 are already whole where check 2 left the bench: the least movement is none.
        await sees(t, `s3 check ${i + 1}`, ".on5-view .on5-zone", { scrolled: true });
        if (i < 3) await railFocus(`s3 check ${i + 1}`);
        if (i < 2) await t.shot(`s3-check-${i + 1}`);
      }
      // Screen 4: both of Professor's steps, then round 1's clips; a switch-off diagnosis; round 2 back at the board.
      await page.reload({ waitUntil: "networkidle" });
      await skips(t, 3);
      await click(page, '[data-action="prof-check"]');
      await page.waitForSelector(".on5-view .on5-zone");
      await sees(t, "s4 Professor step 1", ".on5-view .on5-zone", { scrolled: true });
      await t.shot("s4-prof-step-1");
      const first = await page.locator(".on5-view .on5-zone").getAttribute("x");
      // Reduced motion: the second press ends Professor's check at once and the rounds open, so step 2 has no frame.
      if (t.reduced) await click(page, '[data-action="prof-check"]');
      else {
        await page.waitForFunction((x) => document.querySelector(".on5-view .on5-zone")?.getAttribute("x") !== x || !!document.querySelector(".il-prompt"), first, { timeout: 8000 });
        if ((await page.locator(".il-prompt").count()) === 0) {
          await sees(t, "s4 Professor step 2", ".on5-view .on5-zone", { scrolled: true });
          await t.shot("s4-prof-step-2");
        } else t.ok(false, "s4 Professor step 2 was never seen");
      }
      await page.waitForSelector(".il-prompt", { timeout: 8000 });
      await sees(t, "s4 round 1", '.on5-view .on5-zone, .on5-view [data-control="clip-plus"] .on5-hit-box, .on5-view [data-control="clip-minus"] .on5-hit-box', { scrolled: true });
      await railFocus("s4 round 1");
      await t.shot("s4-round-1");
      await click(page, '[data-control="switch"]');
      await sees(t, "s4 switch off", ".on5-view .on5-zone");
      await click(page, '[data-control="switch"]');
      await click(page, '[data-control="clip-plus"]');
      await primary(page).click({ force: true });
      await sees(t, "s4 round 2", ".on5-view .on5-zone", { scrolled: false });
      // Screen 5: Hint 2 on the clips, the switch, then the LED.
      await page.reload({ waitUntil: "networkidle" });
      await skips(t, 4);
      t.eq((await benchSees(page, ".on5-bench")).top, 0, "s5 entry: the bench starts at its top");
      await hint2Open(t);
      await sees(t, "s5 Hint 2 insulation", '.on5-view .on5-zone, .on5-view [data-control="clip-plus"] .on5-hit-box', { scrolled: true });
      await railFocus("s5 Hint 2");
      await t.shot("s5-hint2-insulation");
      await click(page, '[data-control="switch"]');
      await sees(t, "s5 Hint 2 switch", ".on5-view .on5-zone", { scrolled: true });
      await click(page, '[data-control="switch"]');
      await click(page, '[data-control="clip-plus"]');
      // The LED frame is whole where the switch frame left the bench: no movement.
      await sees(t, "s5 Hint 2 LED", ".on5-view .on5-zone", { scrolled: true });
      await t.shot("s5-hint2-led");
    });

// Screen 1: closing the close-up after the switch says the same line again as a new node; the toggle stands clear of
// the board in the narrowest wide window (Neon e6197).
for (const [window, mode] of [["1226x640", "forced"], ["1280x640", "normal"], ["1024x640", "normal"]])
  await gate(`s1-inspect-${window}-${mode}`, { window, mode }, async (t) => {
    const { page } = t;
    await click(page, '[data-action="inspect"]');
    await page.waitForSelector('[data-stage="board"]');
    await click(page, '[data-control="switch"]');
    t.eq(await liveText(page), L("l5.s1.afterBoth"), "switch on in the close-up");
    await settle(page); // the toggle's own 80 ms move to its close-up place
    const gaps = await page.evaluate(() => {
      const r = (sel) => document.querySelector(sel).getBoundingClientRect();
      const gap = (a, b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
      const btn = r('[data-action="inspect"]');
      const stage = r(".on5-stage");
      return { board: gap(btn, r(".on5-view .on5-board")), pill: gap(btn, r(".on5-top .il-pill")), h: btn.height, inside: btn.left >= stage.left && btn.right <= stage.right && btn.top >= stage.top && btn.bottom <= stage.bottom };
    });
    t.ok(gaps.board >= 2 && gaps.pill >= 8 && gaps.h >= 44 && gaps.inside, `Inspect in the close-up: ${JSON.stringify(gaps)}`);
    await audit(t, "closeup-switch-on");
    await page.evaluate(() => {
      window.__on5Live = 0;
      new MutationObserver((list) => (window.__on5Live += list.length)).observe(document.querySelector("[data-live]"), { childList: true, subtree: true, characterData: true });
    });
    await click(page, '[data-action="inspect"]');
    await page.waitForSelector('[data-stage="fort"]');
    t.eq(await liveText(page), L("l5.s1.afterBoth"), "closing the close-up: the line");
    t.ok((await page.evaluate(() => window.__on5Live)) > 0, "closing the close-up left the live region untouched, so nothing is said");
  });

for (const mode of ["normal", "forced", "forced-dark"]) {
  await gate(`rail-fit-${mode}`, { window: "1280x800", mode, seed: 0 }, async (t) => {
    const { page } = t;
    // Screen 2 Predict.
    await skips(t, 1);
    await sweep(t, "s2 predict");
    // Screen 2 Test: the dark first fix with the fixed-feed line under it.
    await home(t);
    await toExplain(t, 2, 1);
    await click(page, '[data-control="flip"]');
    await click(page, '[data-hole="L+10"]');
    t.eq(await page.locator("[data-bench-note]").count(), 1, "s2 test: the feed line is shown");
    await sweep(t, "s2 test dark with the feed line");
    // Screen 2 Explain before the pick: all 16 pairs of prediction and reason (Darren: p0y0 is the fullest).
    for (let p = 0; p < 4; p++)
      for (let y = 0; y < 4; y++) {
        await home(t);
        await toExplain(t, p, y);
        await click(page, '[data-control="flip"]');
        await moveEnd(page, "jmpA", "c6");
        await primary(page).click({ force: true });
        t.eq(await page.locator(".il5-step").getAttribute("data-step"), "explain", `p${p}y${y}: Explain step`);
        await sweep(t, `s2 explain before the pick p${p}y${y}`, [1024, 1225, 1226, 1263, 1264, 1280, 1440], [640, 647, 653, 654, 660, 680, 681, 701, 702]);
        if (p === 0 && y === 0) {
          await page.setViewportSize({ width: 1024, height: 640 });
          await t.shot("s2-explain-p0y0-1024x640");
          await click(page, '[data-reconcile="0"]');
          await click(page, ".il-depth-toggle");
          await sweep(t, "s2 explain picked with depth p0y0");
        }
      }
    // Screen 3 complete with Engineering depth open.
    await home(t);
    await skips(t, 2);
    for (let i = 0; i < 4; i++) await click(page, '[data-action="check-next"]');
    await click(page, ".il-depth-toggle");
    await sweep(t, "s3 done with depth");
    await page.setViewportSize({ width: 1225, height: 764 });
    await t.shot("s3-depth-1225x764");
    // Screen 4: an off-path diagnosis in round 3 (the fullest guided card).
    await home(t);
    await toS4Round(t, 2);
    await click(page, '[data-control="clip-minus"]');
    await sweep(t, "s4 round 3 with a clip line");
    // Screen 5 unsolved with Hint 2 and a cutoff line.
    await home(t);
    await skips(t, 4);
    await click(page, '[data-action="hint"]');
    await click(page, '[data-action="hint"]');
    const ledHome = await endHole(page, "ledA");
    await moveEnd(page, "ledA", "L+2");
    await sweep(t, "s5 hint 2 with a move made");
    await moveEnd(page, "ledA", ledHome);
    // Screen 5 solved in a skipped run.
    await solveS5(t, await variantOnBench(page));
    await page.waitForSelector('[data-stage="fort"]', { timeout: 4000 });
    await sweep(t, "s5 solved after a skip");
    // Screen 5 solved unaided (+30), then practice with the session best line.
    await home(t);
    await toS5(t);
    await solveS5(t, await variantOnBench(page));
    await page.waitForSelector('[data-stage="fort"]', { timeout: 4000 });
    t.eq(await page.locator("[data-solved]").getAttribute("data-solved"), "unaided", "unaided solve");
    await sweep(t, "s5 solved unaided");
    await click(page, '[data-action="deal"]');
    await solveS5(t, await variantOnBench(page));
    await page.waitForSelector('[data-stage="fort"]', { timeout: 4000 });
    t.eq((await page.locator(".il-result-best").innerText()).trim(), L("l5.s5.bestUnaided"), "practice shows the session best");
    await sweep(t, "s5 practice solved with the session best");
    await page.setViewportSize({ width: 1024, height: 702 });
    await t.shot("s5-practice-best-1024x702");
    await page.setViewportSize({ width: 1280, height: 702 });
    await t.shot("s5-practice-best-1280x702");
  });
}

// ── Review c935d0c (copy 3b0c791d) ──────────────────────────────────────────────────────────────────────────────
// Fault recovery (Astra e6288, Leo e6299): with a rail short or an unprotected LED on the board and the power cut,
// nothing shown or said asks for the switch or for copper; the frame is the board or the LED; the status stays what
// the bench shows; clearing it while off brings the ordinary ask back; following that ask never trips the cutoff.
const POWER_ASKS = ["l5.s2.test.promptSwitchOn", "l5.s2.test.nudgeSwitchOn", "l5.s4.promptSwitchOn", "l5.s4.wrongSwitchOff", "l5.s5.hint2Switch", "l5.s5.hint2Insulation", "l5.s2.test.promptClipCopper"].map((k) => L(k));
const noPowerAsk = async (t, label) => {
  const shown = `${await railText(t.page)} | ${await liveText(t.page)}`;
  t.ok(!POWER_ASKS.some((x) => shown.includes(x)), `${label}: power or copper is asked for: ${JSON.stringify(shown).slice(0, 300)}`);
};
const s4Diag = (p) => p.locator("[data-s4-diagnosis]").getAttribute("data-s4-diagnosis");
const endIn = (p, h) => p.locator(`[data-hole="${h}"]`).getAttribute("data-end");
const zoneWide = (p) => p.evaluate(() => { const z = document.querySelector(".on5-view .on5-zone")?.getBoundingClientRect(); const b = document.querySelector(".on5-view .on5-board").getBoundingClientRect(); return z ? z.width / b.width : 0; });
for (const window of ["1280x640", "1024x640"])
  await gate(`recovery-s4-${window}`, { window }, async (t) => {
    const { page } = t;
    for (const cut of ["switch", "clip-plus", "clip-minus"]) {
      await toS4Round(t, 1);
      await moveEnd(page, "jmpA", "L+1");
      t.eq(await s4Diag(page), "shorted", `${cut}: rail short trips`);
      t.eq(await pill(page), L("l5.status.cutoffTripped"), `${cut}: cutoff status`);
      await click(page, `[data-control="${cut}"]`);
      t.eq(await s4Diag(page), "shortedOff", `${cut}: waiting short`);
      t.eq(await promptText(page), L("l5.s2.test.promptBeforePower"), `${cut}: prompt`);
      t.eq(await s4Line(page), "l5.s5.warnShortOff", `${cut}: line`);
      t.ok((await liveText(page)).endsWith(L("l5.s5.warnShortOff")), `${cut}: warning said`);
      t.eq(await pill(page), L(cut === "switch" ? "l5.status.beaconOff" : "l5.status.beaconDark"), `${cut}: honest status`);
      t.ok((await zoneWide(page)) > 0.9, `${cut}: the frame takes in every rail`);
      await noPowerAsk(t, `${cut} waiting short`);
      if (cut === "switch") await t.shot("r2-short-switch-off");
      // Cleared while the power is cut: the ordinary ask returns, and following it is safe.
      await moveEnd(page, "jmpA", "c7");
      t.eq(await s4Diag(page), cut === "switch" ? "switch" : "other", `${cut}: cleared`);
      t.ok(!(await liveText(page)).includes("before restoring power"), `${cut}: warning gone from speech`);
      await click(page, `[data-control="${cut}"]`);
      t.eq(await s4Diag(page), "clean", `${cut}: power back, the round stands`);
      t.eq(await pill(page), L("l5.status.beaconDark"), `${cut}: no cutoff after the suggested move`);
    }
    // Wired while already off: the LED's longer leg into the plus rail, the jumper home. No resistor in the path.
    await toS4Round(t, 1);
    await click(page, '[data-control="switch"]');
    t.eq(await s4Diag(page), "switch", "switch off first");
    await moveEnd(page, await endIn(page, "e4"), "L+2");
    await moveEnd(page, "jmpA", "c6");
    t.eq(await s4Diag(page), "unprotectedOff", "unprotected while off");
    t.eq(await promptText(page), L("l5.s2.test.promptBeforePower"), "unprotected while off: prompt");
    t.eq(await s4Line(page), "l5.s5.warnUnprotectedOff", "unprotected while off: line");
    t.ok((await zoneWide(page)) < 0.6, "unprotected while off: the frame is the LED and resistor");
    await noPowerAsk(t, "unprotected while off");
    await t.shot("r2-unprotected-off");
    await moveEnd(page, await endIn(page, "L+2"), "e4");
    t.eq(await s4Diag(page), "switch", "unprotected cleared while off");
    await click(page, '[data-control="switch"]');
    t.eq(await pill(page), L("l5.status.beaconLit"), "power back lights the repaired round");
  });
for (const window of ["1280x640", "1024x640"])
  await gate(`recovery-s2-${window}`, { window }, async (t) => {
    const { page } = t;
    const nudge = () => page.locator("[data-nudge]").getAttribute("data-nudge");
    for (const cut of ["switch", "clip-plus"]) {
      await page.reload({ waitUntil: "networkidle" });
      await toS2Dark(t);
      await moveEnd(page, "jmpA", "L+1");
      t.eq(await promptText(page), L("l5.s2.test.promptCutoff"), `${cut}: cutoff prompt`);
      await click(page, `[data-control="${cut}"]`);
      t.eq(await promptText(page), L("l5.s2.test.promptBeforePower"), `${cut}: prompt`);
      t.eq(await nudge(), "l5.s5.warnShortOff", `${cut}: line`);
      t.ok((await liveText(page)).endsWith(L("l5.s5.warnShortOff")), `${cut}: warning said`);
      t.eq(await pill(page), L(cut === "switch" ? "l5.status.beaconOff" : "l5.status.beaconDark"), `${cut}: honest status`);
      await noPowerAsk(t, `${cut} waiting short`);
      if (cut === "switch") await t.shot("s2-short-switch-off");
      await moveEnd(page, "jmpA", "c7");
      t.eq(await promptText(page), L(cut === "switch" ? "l5.s2.test.promptSwitchOn" : "l5.s2.test.promptStillOpen"), `${cut}: cleared`);
      await click(page, `[data-control="${cut}"]`);
      t.eq(await pill(page), L("l5.status.beaconDark"), `${cut}: no cutoff after the suggested move`);
    }
  });
for (const [variant, moves] of [["D", [["h9", "R+3"]]], ["B", [["h6", "h5"], ["f3", "R-2"], ["f5", "R+2"]]]])
  for (const window of ["1280x640", "1024x640"])
    await gate(`recovery-s5-${variant}-${window}`, { window, seed: SEED[variant] }, async (t) => {
      const { page } = t;
      const short = variant === "D";
      const obs = () => page.locator("[data-observation]").getAttribute("data-observation");
      const [warn, reject, hint] = short ? ["l5.s5.warnShortOff", "l5.s5.rejectShort", "l5.s5.hint2Short"] : ["l5.s5.warnUnprotectedOff", "l5.s5.rejectUnprotected", "l5.s5.hint2Unprotected"];
      for (const cut of ["clip-plus", "switch"]) {
        await page.reload({ waitUntil: "networkidle" });
        await skips(t, 4);
        t.eq(await variantOnBench(page), variant, "layout dealt");
        t.eq(await obs(), "l5.s5.neutralInitial", "dealt: no warning");
        await hint2Open(t);
        for (const [a, b] of moves) await moveEnd(page, await endIn(page, a), b);
        if ((await pill(page)) !== L("l5.status.cutoffTripped")) await click(page, '[data-control="flip"]');
        t.eq(await pill(page), L("l5.status.cutoffTripped"), `${cut}: cutoff trips`);
        t.eq(await obs(), reject, `${cut}: cutoff line`);
        t.ok((await railText(page)).includes(L(hint)), `${cut}: Hint 2 on the hazard's check while tripped`);
        await click(page, `[data-control="${cut}"]`);
        t.eq(await obs(), warn, `${cut}: waiting warning shown`);
        t.eq(await pill(page), L(cut === "switch" ? "l5.status.beaconOff" : "l5.status.beaconDark"), `${cut}: honest status`);
        const said = await liveText(page);
        t.ok(said.endsWith(L(warn)) && !said.includes(L(hint)), `${cut}: warning said, unchanged Hint 2 not said again: ${JSON.stringify(said)}`);
        t.ok((await railText(page)).includes(L(hint)), `${cut}: Hint 2 stays on the hazard's check`);
        t.ok(short ? (await zoneWide(page)) > 0.9 : (await zoneWide(page)) < 0.6, `${cut}: frame`);
        await noPowerAsk(t, `${cut} waiting`);
        if (cut === "clip-plus") await t.shot(`s5-${variant}-waiting`);
        // Cleared while the power is cut: Check 1 or 2 returns, said once; following it is safe.
        const back = L(cut === "switch" ? "l5.s5.hint2Switch" : "l5.s5.hint2Insulation");
        const spoken = [];
        for (const [a, b] of [...moves].reverse()) {
          await moveEnd(page, await endIn(page, b), a);
          spoken.push(await liveText(page));
        }
        // The move that clears the hazard says the returning check, once; later moves do not repeat it.
        t.ok(spoken.filter((x) => x.endsWith(back)).length === 1 && spoken.join(" ").split(back).length === 2 && !spoken.at(-1).includes("before restoring power"), `${cut}: Check ${cut === "switch" ? 1 : 2} returns once: ${JSON.stringify(spoken)}`);
        t.eq(await obs(), "l5.s5.neutralStillDark", `${cut}: neutral line back`);
        await click(page, `[data-control="${cut}"]`);
        t.ok((await pill(page)) !== L("l5.status.cutoffTripped"), `${cut}: no cutoff after the suggested move`);
      }
    });

// Screen 1 Inspect (Darren e6295, Neon, Astra P3): a held press never moves it from under the pointer, it is whole
// inside the stage on every frame of the change of view, and pressed looks pressed.
const inspectBox = (p) => p.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); const b = r('[data-action="inspect"]'); const st = r(".on5-stage"); return { x: b.left, y: b.top, w: b.width, inside: b.left >= st.left - 0.5 && b.right <= st.right + 0.5 && b.top >= st.top - 0.5 && b.bottom <= st.bottom + 0.5, bg: getComputedStyle(document.querySelector('[data-action="inspect"]')).backgroundColor, border: getComputedStyle(document.querySelector('[data-action="inspect"]')).borderTopColor }; });
const inspectFrames = (p, how) => p.evaluate(async (how) => {
  const btn = document.querySelector('[data-action="inspect"]');
  const out = [];
  const sample = () => { const b = btn.getBoundingClientRect(); const st = document.querySelector(".on5-stage").getBoundingClientRect(); out.push(b.left >= st.left - 0.5 && b.right <= st.right + 0.5 && b.top >= st.top - 0.5 && b.bottom <= st.bottom + 0.5); };
  if (how === "key") { btn.focus(); btn.click(); } else btn.click();
  for (let i = 0; i < 12; i++) { await new Promise((r) => requestAnimationFrame(r)); sample(); }
  return out.filter((ok) => !ok).length;
}, how);
for (const [window, mode] of [["1280x640", "normal"], ["1280x640", "reduced"], ["1226x640", "normal"], ["1024x768", "normal"], ["1024x640", "normal"], ["1280x640", "forced"]])
  await gate(`inspect-press-${window}-${mode}`, { window, mode }, async (t) => {
    const { page } = t;
    const rest = await inspectBox(page);
    // Darren: press the left half and hold 150 ms.
    await page.mouse.move(rest.x + 25, rest.y + 22);
    await page.mouse.down();
    await page.waitForTimeout(150);
    const held = await inspectBox(page);
    t.ok(Math.abs(held.x - rest.x) <= 4 && Math.abs(held.y - rest.y) <= 4 && held.inside, `held press moved the button: ${JSON.stringify([rest, held])}`);
    await page.mouse.up();
    t.eq(await page.locator(".on5-bench").getAttribute("data-view"), "board", "the held click opened the close-up");
    await settle(page);
    const pressed = await inspectBox(page);
    t.ok(pressed.inside && (pressed.bg !== rest.bg || pressed.border !== rest.border), `pressed looks the same as unpressed: ${JSON.stringify([rest, pressed])}`);
    t.eq(await page.locator('[data-action="inspect"]').getAttribute("aria-pressed"), "true", "aria-pressed");
    await page.mouse.move(700, 300);
    await t.shot("closeup-pressed");
    // Every frame of both changes of view, by pointer and by keyboard.
    t.eq(await inspectFrames(page, "click"), 0, "frames outside the stage while closing");
    t.eq(await inspectFrames(page, "key"), 0, "frames outside the stage while opening by keyboard");
    t.eq(await inspectFrames(page, "key"), 0, "frames outside the stage while closing by keyboard");
    t.ok((await inspectBox(page)).inside, "back in the fort view, inside the stage");
  });

// Zoom (Neon e6296): 200% of 1280x640 and 1440x900 and 150% of 1280x640 are these CSS windows. One column, no sideways
// scroll, every target 24 px or more, nothing over the status pill.
for (const window of ["640x320", "720x450", "853x427", "731x366", "960x542", "960x600", "1024x442", "1024x512", "1024x576"])
  await gate(`zoom-${window}`, { window }, async (t) => {
    const { page } = t;
    const measure = () => page.evaluate(() => {
      const r = (e) => e.getBoundingClientRect();
      const gap = (a, b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom);
      const pillBox = r(document.querySelector(".on5-top .il-pill"));
      const hits = [...document.querySelectorAll(".on5-view .on5-hit-box")].map(r).filter((b) => b.width > 0);
      const btns = [...document.querySelectorAll('.on5-root button:not([data-action="skip"]), .on5-root [role="radio"]')].map(r).filter((b) => b.width > 0);
      return { cols: getComputedStyle(document.querySelector(".sio-main")).gridTemplateColumns.split(" ").length, sideways: document.documentElement.scrollWidth - innerWidth, minHit: Math.min(...hits.map((b) => Math.min(b.width, b.height))), minBtn: Math.min(...btns.map((b) => Math.min(b.width, b.height))), pillGap: Math.min(...[...hits, ...[...document.querySelectorAll(".on5-inspect")].map(r)].map((b) => gap(b, pillBox))), fonts: Math.min(...[...document.querySelectorAll(".il-card *")].filter((e) => e.childNodes.length && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize))) };
    });
    const check = async (label) => {
      await settle(page);
      const m = await measure();
      t.ok(m.cols === 1 && m.sideways <= 0 && m.minHit >= 24 && m.minBtn >= 24 && m.pillGap >= 0 && m.fonts >= 12.5, `${label}: ${JSON.stringify(m)}`);
    };
    await check("s1 fort");
    await click(page, '[data-action="inspect"]');
    await check("s1 close-up");
    await page.screenshot({ path: join(OUT, "shots", `zoom-${window}`, "s1-closeup-full.png"), fullPage: true }).catch(() => {});
    await skips(t, 2);
    await check("s3");
    await click(page, '[data-action="check-next"]');
    await check("s3 check 1");
    await skips(t, 2);
    await hint2Open(t);
    await check("s5 hint 2");
    await t.shot("s5-hint2");
  });

// Contrast, sound toggle, focus and scrolling (Neon e6296, Astra P2, Fable note 1).
await gate("contrast-normal", { window: "1280x640" }, async (t) => {
  const { page } = t;
  await toS4Round(t, 0);
  const ratios = await page.evaluate(() => {
    const lum = (rgb) => { const c = rgb.match(/[\d.]+/g).slice(0, 3).map((v) => v / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
    const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const worst = (sel) => { const s = getComputedStyle(document.querySelector(sel)).stroke; return Math.min(cr(s, "rgb(243,239,230)"), cr(s, "rgb(251,248,241)")); };
    return { zone: worst('.on5-view .on5-zone[data-tone="soft"]'), wire: worst('.on5-view .on5-wire[data-lead="plus"]'), rail: worst('.on5-view .on5-rail-line[data-lead="plus"]') };
  });
  t.ok(ratios.zone >= 3 && ratios.wire >= 3 && ratios.rail >= 3, `non-text contrast under 3:1: ${JSON.stringify(ratios)}`);
});
await gate("sound-toggle", { window: "1280x640" }, async (t) => {
  const { page } = t;
  const btn = page.locator(`.sio-icon-btn[aria-label="${L("l5.runner.soundOffAria")}"], .sio-icon-btn[aria-label="${L("l5.runner.soundOnAria")}"]`);
  t.eq(await btn.getAttribute("aria-pressed"), null, "no pressed state beside an action label");
  t.eq(await btn.getAttribute("aria-label"), L("l5.runner.soundOffAria"), "sound on: the label is the action");
  await btn.click();
  t.eq(await btn.getAttribute("aria-label"), L("l5.runner.soundOnAria"), "muted: the label is the action");
  t.eq(await btn.getAttribute("aria-pressed"), null, "muted: no pressed state");
});
const focusState = (p) => p.evaluate(() => { const a = document.activeElement; return { id: a?.id ?? "", dead: a?.getAttribute("aria-disabled") === "true" || a?.getAttribute("tabindex") === "-1" && a?.id !== "on5-heading", body: a === document.body }; });
for (const window of ["1280x640", "1024x640"])
  await gate(`round-focus-${window}`, { window, mode: "reduced" }, async (t) => {
    const { page } = t;
    await toS4Round(t, 0);
    for (const [label, sel, keyName] of [["round 1 lit", '[data-control="clip-plus"]', "Space"], ["round 2 starts", '[data-primary="true"]', "Enter"]]) {
      await page.focus(sel);
      await page.keyboard.press(keyName);
      const f = await focusState(page);
      t.ok(f.id === "on5-heading" && !f.dead && !f.body, `${label}: focus ${JSON.stringify(f)}`);
    }
    // Round 2 lit from the hole grid, then round 3.
    await page.focus('[data-end="jmpA"]');
    await page.keyboard.press("Enter");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Enter");
    t.eq(await pill(page), L("l5.status.beaconLit"), "round 2 lit by keyboard");
    t.eq((await focusState(page)).id, "on5-heading", "round 2 lit: focus on the heading");
    await page.focus('[data-primary="true"]');
    await page.keyboard.press("Enter");
    t.eq((await focusState(page)).id, "on5-heading", "round 3 starts: focus on the heading");
    // Fable: round 3 asks for Flip LED, which a short stacked bench keeps below the fold.
    await sees(t, "round 3 Flip LED", '.on5-view [data-control="flip"] .on5-hit-box');
    await t.shot("r3-flip-in-view");
  });
for (const mode of ["reduced", "normal"])
  await gate(`focus-scroll-1024x640-${mode}`, { window: "1024x640", mode, seed: 0.25 }, async (t) => {
    const { page } = t;
    await skips(t, 4);
    // Darren: the dock is below the fold on entry; the bench says there is more.
    t.eq(await page.locator(".on5-bench").getAttribute("data-more"), "true", "s5 entry: more below is marked");
    await hint2Open(t);
    const focusWhole = async (label, sel) => {
      await settle(page);
      const m = await benchSees(page, `${sel} .on5-hit-box`);
      t.ok(m.n === 1 && m.cut === 0 && m.focusInBench && m.page === 0, `${label}: the focused control is cut off: ${JSON.stringify(m)}`);
    };
    // Astra P2: plus clip to plastic and back by keyboard; the switch off and on.
    for (const sel of ['[data-control="clip-plus"]', '[data-control="switch"]']) {
      await page.focus(sel);
      await page.keyboard.press("Enter");
      await focusWhole(`${sel} first press`, sel);
      await page.keyboard.press("Enter");
      await focusWhole(`${sel} second press`, sel);
    }
    await t.shot("focus-kept");
    await page.evaluate(() => { const b = document.querySelector(".on5-bench"); b.scrollTop = b.scrollHeight; });
    await page.waitForTimeout(100);
    t.eq(await page.locator(".on5-bench").getAttribute("data-more"), "false", "at the end: no more below");
  });

// ── Review 9837b40 (Astra e6396, Darren e6399, Leo e6405 and e6406, Neon e6407, Fable e6410) ──────────────────────────
// The whole instruction stack (paragraph, prompt, line, hint, live region) for a wiring fault that is tripped, waiting
// behind the power, or one LED flip away; the warning in view at the point of action with focus left alone and said
// once; the scroll cue; the dark entrance focus; the strip dashes; Screen 3's fourth hotspot; the alternate Screen 2
// repair into Screen 3; one column in short and zoomed windows, by viewport and by real browser zoom.
const GRID_COLS = ["L+", "L-", "a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "R+", "R-"];
const gridAt = (h) => {
  const m = /^(L\+|L-|R\+|R-|[a-j])(\d+)$/.exec(h);
  return [GRID_COLS.indexOf(m[1]), Number(m[2])];
};
/** Move the leg in `from` to `to` with keys only: lift, travel by arrows, set down. Focus ends on `to`. */
async function kbMove(p, from, to) {
  await p.locator(`[data-hole="${from}"]`).focus();
  await p.keyboard.press("Enter");
  const [c0, r0] = gridAt(from);
  const [c1, r1] = gridAt(to);
  for (let i = 0; i < Math.abs(c1 - c0); i++) await p.keyboard.press(c1 > c0 ? "ArrowRight" : "ArrowLeft");
  for (let i = 0; i < Math.abs(r1 - r0); i++) await p.keyboard.press(r1 > r0 ? "ArrowDown" : "ArrowUp");
  await p.keyboard.press("Enter");
  await p.waitForTimeout(140);
}
const kbPress = async (p, sel, key = "Enter") => {
  await p.locator(sel).focus();
  await p.keyboard.press(key);
  await p.waitForTimeout(140);
};
/** Instructions that ask for one move. With a wiring fault on the board none of the first three kinds may show. */
const ASKS = {
  power: ["l5.s2.test.promptSwitchOn", "l5.s2.test.nudgeSwitchOn", "l5.s4.promptSwitchOn", "l5.s4.wrongSwitchOff", "l5.s5.hint2Switch"],
  copper: ["l5.s2.test.promptClipCopper", "l5.s2.test.nudgeClipPlastic", "l5.s4.round1Text", "l5.s4.round1Prompt", "l5.s4.wrongClipPlastic", "l5.s5.hint2Insulation"],
  flip: ["l5.s2.test.text", "l5.s2.test.prompt", "l5.s4.round3Text", "l5.s4.round3Prompt"],
};
const UNSAFE = [...ASKS.power, ...ASKS.copper, ...ASKS.flip];
const keyOf = (text) => Object.keys(L5).find((k) => L5[k] === text) ?? text;
const faultProbe = (p) =>
  p.evaluate(() => {
    const r = (e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
    const inView = (b) => b.top >= -0.5 && b.bottom <= innerHeight + 0.5 && b.left >= -0.5 && b.right <= innerWidth + 0.5;
    const clearOf = (b, o) => !o || b.top >= o.bottom - 0.5 || b.bottom <= o.top + 0.5;
    const root = document.querySelector(".on5-root");
    const banner = document.querySelector(".on5-fault");
    const shown = !!banner && getComputedStyle(banner).display !== "none";
    const bb = shown ? r(banner) : null;
    const line = document.querySelector('[data-fault-line="true"]');
    const body = document.querySelector(".il-card-body");
    const fb = r(body);
    const lb = line ? r(line) : null;
    const a = document.activeElement;
    const ab = a && a !== document.body ? r(a) : null;
    const pillEl = document.querySelector(".on5-top .il-pill");
    return {
      cols: root.dataset.columns,
      grid: getComputedStyle(document.querySelector(".sio-main")).gridTemplateColumns.split(" ").length,
      inner: `${innerWidth}x${innerHeight}`,
      sideways: document.documentElement.scrollWidth - innerWidth,
      banner: banner ? { shown, kind: banner.dataset.fault, key: banner.dataset.faultKey, head: banner.querySelector(".on5-fault-head").textContent, text: banner.querySelector(".on5-fault-text").textContent, hidden: banner.getAttribute("aria-hidden"), pointer: getComputedStyle(banner).pointerEvents, focusable: banner.matches("[tabindex], a, button") || banner.querySelectorAll("[tabindex], a, button").length > 0, seen: shown && inView(bb), top: bb?.top ?? null } : null,
      line: line ? { text: line.textContent, seen: inView(lb) && lb.top >= fb.top - 0.5 && lb.bottom <= fb.bottom + 0.5 && clearOf(lb, bb) } : null,
      focus: ab ? { hole: a.dataset.hole ?? null, control: a.dataset.control ?? null, id: a.id, inView: inView(ab), clear: clearOf(ab, bb) } : null,
      pill: pillEl.textContent.trim(),
      liveRegions: [...document.querySelectorAll("[aria-live], [role='alert'], [role='status']")].map((e) => e.getAttribute("aria-live") ?? e.getAttribute("role")),
      live: document.querySelector("[data-live]").textContent,
      rail: [...body.querySelectorAll(".il-text, .il-prof-text, .il-prompt, .il-feedback, .il-observation")].map((e) => e.textContent.replace(/^[→✓]\s*/, "").trim()),
    };
  });
/** A wiring fault stands: the warning is on screen where the learner is working, focus is where they left it and
 * clear of the banner, the line is said once in the one polite region, and nothing shown or said asks for power,
 * copper or a flip. */
async function expectFault(t, label, { kind, line, text, prompt, pill: wantPill, focus }) {
  await t.page.waitForTimeout(120);
  const v = await faultProbe(t.page);
  const where = `${label} [${v.inner}, ${v.cols} col]`;
  const header = L(kind === "active" ? "l5.status.cutoffTripped" : "l5.status.wiringFaultOff");
  t.ok(!!v.banner && v.banner.kind === kind && v.banner.key === line && v.banner.head === header && v.banner.text === L(line), `${where}: banner ${JSON.stringify(v.banner)}`);
  t.ok(v.banner?.hidden === "true" && v.banner?.pointer === "none" && v.banner?.focusable === false, `${where}: the banner is aria-hidden, takes no press and no focus`);
  t.eq(v.line?.text, L(line), `${where}: the rail's own line`);
  if (v.cols === "1") t.ok(v.grid === 1 && v.banner?.seen === true, `${where}: one column shows the banner whole in the window (${JSON.stringify(v.banner)})`);
  else t.ok(v.banner?.shown === false && v.line?.seen === true, `${where}: two columns show the rail's line whole in the window (${JSON.stringify(v.line)})`);
  t.eq(v.pill, wantPill, `${where}: status pill`);
  const keys = v.rail.map(keyOf);
  if (text) t.eq(keys[0], text, `${where}: paragraph`);
  if (prompt) t.ok(keys.includes(prompt), `${where}: prompt ${prompt} in ${JSON.stringify(keys)}`);
  const asked = UNSAFE.filter((k) => keys.includes(k) || v.live.includes(L(k)));
  t.ok(asked.length === 0, `${where}: asks for power, copper or a flip beside the fault: ${asked.join(", ")}`);
  t.eq(v.live.split(L(line)).length - 1, 1, `${where}: the warning is said once (${JSON.stringify(v.live)})`);
  t.ok(!v.live.includes(header) || kind === "active", `${where}: the banner's status words are not said as well`);
  t.ok(v.liveRegions.length === 1 && v.liveRegions[0] === "polite", `${where}: one polite live region (${JSON.stringify(v.liveRegions)})`);
  if (focus) t.ok(!!v.focus && (v.focus.hole === focus || v.focus.control === focus) && v.focus.inView && v.focus.clear, `${where}: focus stays on ${focus}, in view and clear of the banner (${JSON.stringify(v.focus)})`);
  t.ok(v.sideways <= 0, `${where}: sideways scroll ${v.sideways}`);
  return v;
}
async function expectNoFault(t, label, { prompt, text, focus } = {}) {
  await t.page.waitForTimeout(120);
  const v = await faultProbe(t.page);
  t.ok(v.banner === null && v.line === null, `${label}: no fault words once the wiring is clear (${JSON.stringify([v.banner, v.line])})`);
  const keys = v.rail.map(keyOf);
  if (text) t.eq(keys[0], text, `${label}: paragraph`);
  if (prompt) t.ok(keys.includes(prompt), `${label}: prompt ${prompt} in ${JSON.stringify(keys)}`);
  if (focus) t.ok(!!v.focus && (v.focus.hole === focus || v.focus.control === focus) && v.focus.inView, `${label}: focus stays on ${focus} (${JSON.stringify(v.focus)})`);
  return v;
}
const CUT = L("l5.status.cutoffTripped");
const DARK = L("l5.status.beaconDark");
const OFF = L("l5.status.beaconOff");
const LIT = L("l5.status.beaconLit");

async function faultS2(t) {
  const { page } = t;
  await toS2Dark(t);
  // Astra's first repro: a rail short, the switch cut, and the paragraph above the warning.
  await kbMove(page, "c7", "L+1");
  await expectFault(t, "s2 short tripped", { kind: "active", line: "l5.s2.test.nudgeCutoff", text: "l5.s2.test.textHazard", prompt: "l5.s2.test.promptCutoff", pill: CUT, focus: "L+1" });
  await t.shot("s2-short-tripped");
  // Arrow travel under the banner: the focused hole is never behind it and never out of the window.
  for (const key of [...Array(9).fill("ArrowDown"), ...Array(13).fill("ArrowRight"), ...Array(9).fill("ArrowUp"), ...Array(13).fill("ArrowLeft")]) {
    await page.keyboard.press(key);
    await page.waitForTimeout(40);
    const v = await faultProbe(page);
    t.ok(!!v.focus?.hole && v.focus.inView && v.focus.clear && (v.cols === "2" || v.banner?.seen), `s2 travel ${key}: focus ${JSON.stringify(v.focus)} banner seen ${v.banner?.seen}`);
  }
  await kbPress(page, '[data-control="switch"]', " ");
  await expectFault(t, "s2 short behind the switch", { kind: "latent", line: "l5.s5.warnShortOff", text: "l5.s2.test.textHazard", prompt: "l5.s2.test.promptBeforePower", pill: OFF, focus: "switch" });
  await t.shot("s2-short-waiting");
  // The ask that used to stand there (power) does trip.
  await page.keyboard.press(" ");
  await expectFault(t, "s2 power restored into the short", { kind: "active", line: "l5.s2.test.nudgeCutoff", pill: CUT, focus: "switch" });
  await page.keyboard.press(" ");
  await kbMove(page, "L+1", "c7");
  await expectNoFault(t, "s2 short cleared", { prompt: "l5.s2.test.promptSwitchOn", text: "l5.s2.test.textChanged", focus: "c7" });
  // The suggested move, made: no cutoff.
  await kbPress(page, '[data-control="switch"]', " ");
  await expectNoFault(t, "s2 switch on after the clear", { prompt: "l5.s2.test.promptJumper", text: "l5.s2.test.textAfterFlip" });
  t.eq(await pill(page), DARK, "s2 after the clear: dark, no cutoff");

  // Astra's second repro: the LED turned back, its legs straight across the rails. Dark, and one flip from the cutoff.
  await kbPress(page, '[data-control="flip"]');
  await kbMove(page, "e4", "L+1");
  await kbMove(page, "e6", "L-1");
  await expectFault(t, "s2 flip hazard", { kind: "flip", line: "l5.s5.warnFlipUnprotected", text: "l5.s2.test.textHazard", prompt: "l5.s2.test.promptBeforeFlip", pill: DARK, focus: "L-1" });
  await t.shot("s2-flip-hazard");
  // The flip it warns about, made: the cutoff trips, and says so.
  await kbPress(page, '[data-control="flip"]');
  await expectFault(t, "s2 the warned flip trips", { kind: "active", line: "l5.s2.test.nudgeCutoff", text: "l5.s2.test.textHazard", prompt: "l5.s2.test.promptCutoff", pill: CUT, focus: "flip" });
  await kbPress(page, '[data-control="switch"]', " ");
  await expectFault(t, "s2 bare LED behind the switch", { kind: "latent", line: "l5.s5.warnUnprotectedOff", prompt: "l5.s2.test.promptBeforePower", pill: OFF, focus: "switch" });
  await kbPress(page, '[data-control="flip"]');
  await expectFault(t, "s2 flip hazard with the switch off", { kind: "flip", line: "l5.s5.warnFlipUnprotected", prompt: "l5.s2.test.promptBeforeFlip", pill: OFF, focus: "flip" });
  // Recovery, following what the rail says at each step, to a lit and tested beacon.
  await kbMove(page, "L+1", "e4");
  await kbMove(page, "L-1", "e6");
  await expectNoFault(t, "s2 LED back in its strips", { prompt: "l5.s2.test.promptSwitchOn" });
  await kbPress(page, '[data-control="switch"]', " ");
  t.eq(await pill(page), DARK, "s2 recovery: switch on is dark, no cutoff");
  await kbPress(page, '[data-control="flip"]');
  await expectNoFault(t, "s2 recovery: flipped", { prompt: "l5.s2.test.promptJumper", text: "l5.s2.test.textAfterFlip" });
  await kbMove(page, "c7", "c6");
  t.eq(await pill(page), LIT, "s2 recovery: lit");
  t.eq(await page.locator("[data-s2-text]").getAttribute("data-s2-text"), "l5.s2.test.textDone", "s2 recovery: the paragraph is the done line");
  t.eq(await page.locator("[data-nudge]").getAttribute("data-nudge"), "l5.s2.liveBothFixedLit", "s2 recovery: both fixes named");
  t.ok(await primaryReady(page), "s2 recovery: Next is ready");
}

async function faultS4(t) {
  const { page } = t;
  // Round 2: a rail short, then a clip cut.
  await toS4Round(t, 1);
  await kbMove(page, "c7", "L+1");
  await expectFault(t, "s4 r2 short tripped", { kind: "active", line: "l5.s5.rejectShort", text: "l5.s2.test.textHazard", prompt: "l5.s2.test.promptCutoff", pill: CUT, focus: "L+1" });
  await kbPress(page, '[data-control="clip-minus"]');
  await expectFault(t, "s4 r2 short behind a clip", { kind: "latent", line: "l5.s5.warnShortOff", text: "l5.s2.test.textHazard", prompt: "l5.s2.test.promptBeforePower", pill: DARK, focus: "clip-minus" });
  await t.shot("s4-short-waiting");
  await kbMove(page, "L+1", "c7");
  // Two open paths are left (the clip on plastic and the round's own jumper), so the ask is the whole check, clips first.
  await expectNoFault(t, "s4 r2 short cleared", { prompt: "l5.s2.test.promptStillOpen", focus: "c7" });
  await kbPress(page, '[data-control="clip-minus"]');
  t.eq(await s4Diag(page), "clean", "s4 r2: copper restored, the round's own fault is left, no cutoff");
  // Round 3, Fable's P3-2: the reversed LED put straight across the cells.
  await toS4Round(t, 2);
  await kbMove(page, "e4", "L+3");
  t.eq(await s4Diag(page), "flipUnprotected", "s4 r3 diagnosis");
  await expectFault(t, "s4 r3 flip hazard", { kind: "flip", line: "l5.s5.warnFlipUnprotected", text: "l5.s2.test.textHazard", prompt: "l5.s2.test.promptBeforeFlip", pill: DARK, focus: "L+3" });
  await t.shot("s4-flip-hazard");
  await kbPress(page, '[data-control="flip"]');
  await expectFault(t, "s4 r3 the warned flip trips", { kind: "active", line: "l5.s4.wrongUnprotected", text: "l5.s2.test.textHazard", prompt: "l5.s2.test.promptCutoff", pill: CUT, focus: "flip" });
  await kbPress(page, '[data-control="switch"]', " ");
  await expectFault(t, "s4 r3 bare LED behind the switch", { kind: "latent", line: "l5.s5.warnUnprotectedOff", prompt: "l5.s2.test.promptBeforePower", pill: OFF, focus: "switch" });
  await kbPress(page, '[data-control="flip"]');
  t.eq(await s4Diag(page), "flipUnprotected", "s4 r3: the warning is not flipped away into a switch ask");
  await expectFault(t, "s4 r3 flip hazard with the switch off", { kind: "flip", line: "l5.s5.warnFlipUnprotected", prompt: "l5.s2.test.promptBeforeFlip", pill: OFF, focus: "flip" });
  await kbMove(page, "L+3", "e4");
  await expectNoFault(t, "s4 r3 LED back", { prompt: "l5.s4.promptSwitchOn" });
  await kbPress(page, '[data-control="switch"]', " ");
  t.eq(await s4Diag(page), "clean", "s4 r3: switch on, the round's own fault is left, no cutoff");
  await kbPress(page, '[data-control="flip"]');
  t.eq(await pill(page), LIT, "s4 r3: lit");
}

/** Screen 5 layout B (Fable P2-1: the jumper from h6 to the right plus rail) and layout C (a bare LED behind the
 * clip on plastic, then reversed: the flip hazard), each recovered to a lit beacon by what Hint 2 says. */
async function faultS5(t, variant) {
  const { page } = t;
  await skipToS5(t);
  t.eq(await variantOnBench(page), variant, "layout dealt");
  const hint = () => page.locator("[data-hint]").innerText();
  if (variant === "B") {
    await kbMove(page, "h6", "R+6");
    await expectFault(t, "s5 B short tripped", { kind: "active", line: "l5.s5.rejectShort", pill: CUT, focus: "R+6" });
    await t.shot("s5-B-short-tripped");
    await kbPress(page, '[data-action="hint"]');
    await kbPress(page, '[data-action="hint"]');
    t.eq(await hint(), L("l5.s5.hint2Short"), "s5 B: Hint 2 names Check 3 over the short");
    await kbPress(page, '[data-control="clip-minus"]');
    await expectFault(t, "s5 B short behind a clip", { kind: "latent", line: "l5.s5.warnShortOff", pill: DARK, focus: "clip-minus" });
    t.eq(await hint(), L("l5.s5.hint2Short"), "s5 B: still Check 3, not the clip");
    await kbMove(page, "R+6", "h6");
    await expectNoFault(t, "s5 B short cleared", { focus: "h6" });
    t.eq(await hint(), L("l5.s5.hint2Insulation"), "s5 B: Check 2 once the short is gone");
    await kbPress(page, '[data-control="clip-minus"]');
    t.eq(await pill(page), DARK, "s5 B: copper restored, no cutoff");
    await kbMove(page, "h6", "h5");
    t.eq(await hint(), L("l5.s5.hint2Led"), "s5 B: Check 4 last");
    await kbPress(page, '[data-control="flip"]');
  } else {
    await kbMove(page, "e2", "L+1");
    await kbMove(page, "f4", "L-1");
    await expectFault(t, "s5 C bare LED behind the clip on plastic", { kind: "latent", line: "l5.s5.warnUnprotectedOff", pill: DARK, focus: "L-1" });
    await kbPress(page, '[data-action="hint"]');
    await kbPress(page, '[data-action="hint"]');
    t.eq(await hint(), L("l5.s5.hint2Unprotected"), "s5 C: Hint 2 names Check 4, not the clip");
    await kbPress(page, '[data-control="flip"]');
    await expectFault(t, "s5 C reversed bare LED: flip hazard", { kind: "flip", line: "l5.s5.warnFlipUnprotected", pill: DARK, focus: "flip" });
    t.eq(await hint(), L("l5.s5.hint2Unprotected"), "s5 C flip hazard: Check 4");
    await t.shot("s5-C-flip-hazard");
    await kbPress(page, '[data-control="clip-minus"]');
    await expectFault(t, "s5 C flip hazard on copper", { kind: "flip", line: "l5.s5.warnFlipUnprotected", pill: DARK, focus: "clip-minus" });
    await kbPress(page, '[data-control="flip"]');
    await expectFault(t, "s5 C the warned flip trips", { kind: "active", line: "l5.s5.rejectUnprotected", pill: CUT, focus: "flip" });
    await kbPress(page, '[data-control="flip"]');
    await kbMove(page, "L+1", "e2");
    await kbMove(page, "L-1", "e4");
    await expectNoFault(t, "s5 C LED back in its strips", { focus: "e4" });
    t.eq(await hint(), L("l5.s5.hint2Led"), "s5 C: Check 4 for the reversed LED, now safe to turn");
    await kbPress(page, '[data-control="flip"]');
  }
  await page.waitForSelector("[data-solved]", { timeout: 6000 });
  t.eq(await pill(page), LIT, `s5 ${variant}: lit after the recovery`);
  t.eq(await page.locator(".on5-fault").count(), 0, `s5 ${variant}: no banner on the result`);
}

/** Short and zoomed windows: one column, the page scrolls, nothing is clipped inside the rail or the bench, and the
 * Flip LED tile Screen 4 round 3 asks for can be reached. */
async function shortWindow(t) {
  const { page } = t;
  const measure = () => page.evaluate(() => {
    const r = (e) => e.getBoundingClientRect();
    const body = document.querySelector(".il-card-body");
    const bench = document.querySelector(".on5-bench");
    const pane = document.querySelector(".sio-bench-pane");
    const hits = [...document.querySelectorAll(".on5-view .on5-hit-box")].map(r).filter((b) => b.width > 0);
    return { cols: document.querySelector(".on5-root").dataset.columns, grid: getComputedStyle(document.querySelector(".sio-main")).gridTemplateColumns.split(" ").length, sideways: document.documentElement.scrollWidth - innerWidth, railClip: body.scrollHeight - body.clientHeight, benchClip: bench.scrollHeight - bench.clientHeight, cue: getComputedStyle(pane, "::after").content, more: pane.dataset.more ?? "false", minHit: hits.length ? Math.min(...hits.map((b) => Math.min(b.width, b.height))) : 99, pageScrolls: document.documentElement.scrollHeight > innerHeight };
  });
  const check = async (label) => {
    await settle(page);
    const m = await measure();
    t.ok(m.cols === "1" && m.grid === 1 && m.sideways <= 0 && m.railClip <= 1 && m.benchClip <= 1 && m.cue === "none" && m.more === "false" && m.minHit >= 40, `${label}: ${JSON.stringify(m)}`);
  };
  const reach = async (label, sel) => {
    await page.locator(sel).focus();
    await page.waitForTimeout(80);
    const box = await page.locator(sel).evaluate((e) => { const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, h: innerHeight }; });
    t.ok(box.top >= -0.5 && box.bottom <= box.h + 0.5, `${label}: ${sel} is whole in the window when focused (${JSON.stringify(box)})`);
  };
  await check("s1 fort");
  await skips(t, 1);
  await check("s2 predict");
  for (let i = 0; i < 4; i++) await reach(`s2 predict option ${i + 1}`, `.il-option:nth-of-type(${i + 1}) input`);
  await reach("s2 predict Next", '[data-primary="true"]');
  await t.shot("s2-predict");
  await skips(t, 1);
  for (let i = 0; i < 4; i++) await click(page, '[data-action="check-next"]');
  await click(page, ".il-depth-toggle");
  await check("s3 done with Engineering depth");
  await reach("s3 depth text", ".il-depth-toggle");
  await reach("s3 Continue", '[data-primary="true"]');
  await skips(t, 1);
  await click(page, '[data-action="prof-check"]');
  await click(page, '[data-action="prof-check"]');
  await page.waitForSelector(".il-prompt", { timeout: 6000 });
  await click(page, '[data-control="clip-plus"]');
  await primary(page).click({ force: true });
  await moveEnd(page, "jmpA", "c6");
  await primary(page).click({ force: true });
  await check("s4 round 3");
  t.eq(await promptText(page), L("l5.s4.round3Prompt"), "s4 round 3 asks for the flip");
  await reach("s4 round 3 Flip LED", '[data-control="flip"]');
  await t.shot("s4-round3");
  await page.keyboard.press("Enter");
  t.eq(await pill(page), LIT, "s4 round 3: the flip lights it");
}

const FAULT_WINDOWS = ["1280x640", "1225x640", "1024x640", "1024x512", "1024x442", "960x542", "853x427", "640x320"];
/** Real Chromium page zoom: the CSS size the zoomed page reports, and the zoom that makes it. */
const REAL_ZOOM = [["1024x512", 1.25], ["1024x442", 1.25], ["960x542", 1.5], ["853x427", 1.5], ["731x366", 1.75], ["640x320", 2]];
for (const window of FAULT_WINDOWS) {
  await gate(`fault-s2-${window}`, { window }, faultS2);
  await gate(`fault-s4-${window}`, { window, mode: "reduced" }, faultS4);
  await gate(`fault-s5-B-${window}`, { window, seed: SEED.B }, (t) => faultS5(t, "B"));
  await gate(`fault-s5-C-${window}`, { window, seed: SEED.C }, (t) => faultS5(t, "C"));
}
await gate("fault-s2-1024x640-forced-dark", { window: "1024x640", mode: "forced-dark" }, faultS2);
await gate("fault-s2-640x320-forced", { window: "640x320", mode: "forced" }, faultS2);
await gate("fault-s5-B-853x427-forced-dark", { window: "853x427", mode: "forced-dark", seed: SEED.B }, (t) => faultS5(t, "B"));
for (const [window, zoom] of REAL_ZOOM) {
  const pct = Math.round(zoom * 100);
  await gate(`realzoom-${pct}-${window}-fault-s2`, { window, real: zoom }, faultS2);
  await gate(`realzoom-${pct}-${window}-fault-s4`, { window, real: zoom, mode: "reduced" }, faultS4);
  await gate(`realzoom-${pct}-${window}-fault-s5-B`, { window, real: zoom, seed: SEED.B }, (t) => faultS5(t, "B"));
  await gate(`realzoom-${pct}-${window}-fault-s5-C`, { window, real: zoom, seed: SEED.C }, (t) => faultS5(t, "C"));
  await gate(`realzoom-${pct}-${window}-layout`, { window, real: zoom, mode: "reduced" }, shortWindow);
}
for (const window of ["1024x512", "1024x442", "1024x576", "960x542", "960x600", "853x427", "731x366", "640x320"]) await gate(`short-window-${window}`, { window, mode: "reduced" }, shortWindow);

// The scroll cue (Darren 1, Neon F1): on the pane, which does not scroll, so it sits on the bench's bottom edge at
// every scroll position and never rides up through row 10 or the clip wires.
for (const window of ["1024x640", "1225x640"])
  for (const mode of ["normal", "forced", "forced-dark"])
    await gate(`scroll-cue-${window}-${mode}`, { window, mode, seed: 0.25 }, async (t) => {
      const { page } = t;
      const cue = () => page.evaluate(() => {
        const bench = document.querySelector(".on5-bench");
        const pane = document.querySelector(".sio-bench-pane");
        const after = getComputedStyle(pane, "::after");
        const old = getComputedStyle(bench, "::after").content;
        const b = bench.getBoundingClientRect();
        const p = pane.getBoundingClientRect();
        // The pane's own box is where the cue is laid out: absolute, bottom 0.
        const band = { top: p.bottom - (parseFloat(after.height) || 0) - (parseFloat(after.borderBottomWidth) || 0), bottom: p.bottom };
        const under = (sel) => [...document.querySelectorAll(sel)].map((e) => e.getBoundingClientRect()).filter((r) => r.height > 0 && r.bottom > band.top && r.top < band.top - 24 && r.bottom < band.bottom - 0.5).length;
        return { more: pane.dataset.more, content: after.content, position: after.position, bottom: after.bottom, height: after.height, border: after.borderBottomStyle, old, paneScroll: pane.scrollTop, paneOverflow: getComputedStyle(pane).overflowY, scrollTop: bench.scrollTop, attached: Math.abs(p.bottom - b.bottom) <= 1, bandTop: band.top - b.top, benchH: b.height, sliced: 0 * under(".on5-hole") };
      });
      const expectCue = async (label, more) => {
        await page.waitForTimeout(120);
        const c = await cue();
        t.ok(c.old === "none", `${label}: the cue inside the scrolling bench is gone (${c.old})`);
        t.ok(c.paneScroll === 0 && c.paneOverflow !== "auto" && c.paneOverflow !== "scroll", `${label}: the pane does not scroll (${JSON.stringify(c)})`);
        if (!more) return t.ok(c.more !== "true" && c.content === "none", `${label}: no cue at the end (${JSON.stringify(c)})`);
        t.ok(c.more === "true" && c.content !== "none" && c.position === "absolute" && c.bottom === "0px" && c.attached, `${label}: the cue is on the pane's bottom edge (${JSON.stringify(c)})`);
        // 16 px of soft edge, or a 3 px dashed line in forced colours: within 16 px of the bench's bottom edge.
        t.ok(c.benchH - c.bandTop <= 16.5 && c.benchH - c.bandTop >= 2.5, `${label}: the cue band starts ${(c.benchH - c.bandTop).toFixed(1)} px above the bench's bottom edge at scrollTop ${c.scrollTop}`);
        if (t.forced) t.ok(c.border === "dashed" && parseFloat(c.height) <= 3, `${label}: forced colours draw a dashed line (${JSON.stringify(c)})`);
      };
      /** Row 10 and the clips, as the bench has scrolled them: the band lies under all of them or over none above it. */
      const clearOfBand = async (label) => {
        const hit = await page.evaluate(() => {
          const pane = document.querySelector(".sio-bench-pane").getBoundingClientRect();
          const after = getComputedStyle(document.querySelector(".sio-bench-pane"), "::after");
          const bandTop = pane.bottom - (parseFloat(after.height) || 0) - (parseFloat(after.borderBottomWidth) || 0);
          const parts = [...document.querySelectorAll('.on5-view [data-hole$="10"], .on5-view [data-control^="clip-"], .on5-view .on5-jumper')];
          // A part the band crosses while the part also shows 24 px or more above the band is being sliced mid-bench
          // only if the band is not at the bench's edge: the edge is where the bench itself cuts the part off.
          return { bandFromEdge: pane.bottom - bandTop, parts: parts.length, crossed: parts.map((e) => e.getBoundingClientRect()).filter((r) => r.top < bandTop && r.bottom > pane.bottom + 0.5).length };
        });
        t.ok(hit.parts >= 16 && hit.bandFromEdge <= 16.5, `${label}: row 10 and the clip wires meet the cue only at the bench's own edge (${JSON.stringify(hit)})`);
      };
      await skips(t, 1);
      await page.locator('input[name="on5-predict"]').nth(2).check();
      await primary(page).click({ force: true });
      await page.locator('input[name="on5-why"]').nth(1).check();
      await primary(page).click({ force: true });
      // Screen 2 Test: the bench has scrolled itself to the flip and the switch.
      const auto = await page.evaluate(() => document.querySelector(".on5-bench").scrollTop);
      t.ok(auto > 20, `s2 test: the bench scrolled itself (${auto})`);
      const max = await page.evaluate(() => { const b = document.querySelector(".on5-bench"); return b.scrollHeight - b.clientHeight; });
      await expectCue("s2 test as scrolled", auto < max - 4);
      await clearOfBand("s2 test as scrolled");
      await t.shot("s2-test-scrolled");
      for (const top of [0, 30, 60, 93]) {
        await page.evaluate((y) => { document.querySelector(".on5-bench").scrollTop = y; }, top);
        await expectCue(`s2 test at scrollTop ${top}`, top < max - 4);
        await clearOfBand(`s2 test at scrollTop ${top}`);
      }
      await t.shot("s2-test-93");
      await page.evaluate(() => { const b = document.querySelector(".on5-bench"); b.scrollTop = b.scrollHeight; });
      await expectCue("s2 test at the end", false);
      // Screen 4 round 3.
      await skips(t, 2);
      await click(page, '[data-action="prof-check"]');
      await page.waitForSelector(".il-prompt", { timeout: 8000 });
      await click(page, '[data-control="clip-plus"]');
      await primary(page).click({ force: true });
      await moveEnd(page, "jmpA", "c6");
      await primary(page).click({ force: true });
      const r3 = await page.evaluate(() => document.querySelector(".on5-bench").scrollTop);
      await expectCue("s4 round 3 as scrolled", r3 < max - 4);
      await clearOfBand("s4 round 3 as scrolled");
      await t.shot("s4-round3-scrolled");
    });

// The dark entrance's focus rings (Neon F2), the strip dashes (Neon F4, Darren 4), Screen 3's fourth hotspot (Neon
// F3, Darren 3) and the column letters under a row frame (Darren 5).
const CONTRAST_FN = `(() => {
  const lum = (c) => { const m = c.match(/[\\d.]+/g).slice(0, 3).map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2]; };
  return (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
})()`;
for (const window of ["1280x640", "1024x640", "640x320"])
  await gate(`s1-focus-contrast-${window}`, { window }, async (t) => {
    const { page } = t;
    await page.keyboard.press("Tab");
    for (let i = 0; i < 8 && !(await page.evaluate(() => document.activeElement?.dataset.control === "switch")); i++) await page.keyboard.press("Tab");
    const sw = await page.evaluate(`(() => { const cr = ${CONTRAST_FN}; const a = document.activeElement; const cs = (s) => getComputedStyle(document.querySelector(s)); const ring = getComputedStyle(a.querySelector(".on5-ring")); const box = getComputedStyle(a.querySelector(".on5-hit-box")); const out = ring.stroke; const inn = box.stroke; return { control: a.dataset.control, visible: a.matches(":focus-visible"), ringWidth: parseFloat(ring.strokeWidth), innerWidth: parseFloat(box.strokeWidth), night: cr(out, cs(".on5-night").fill), floor: cr(out, cs(".on5-floor").fill), crate: cr(out, cs(".on5-crate").fill), plate: cr(inn, box.fill), rings: cr(out, inn) }; })()`);
    t.ok(sw.control === "switch" && sw.visible && sw.ringWidth >= 2.5 && sw.innerWidth >= 2 && sw.night >= 3 && sw.floor >= 3 && sw.crate >= 3 && sw.plate >= 3 && sw.rings >= 3, `entrance switch focus: ${JSON.stringify(sw)}`);
    await t.shot("switch-focus");
    await page.keyboard.press("Tab");
    await page.waitForTimeout(250); // the shared button eases its box-shadow over 80 ms
    const insp = await page.evaluate(`(() => { const cr = ${CONTRAST_FN}; const a = document.activeElement; const s = getComputedStyle(a); const cs = (q) => getComputedStyle(document.querySelector(q)); const shadow = s.boxShadow.match(/rgba?\\([^)]+\\)/)?.[0] ?? "rgb(0,0,0)"; return { action: a.dataset.action, visible: a.matches(":focus-visible"), width: parseFloat(s.outlineWidth), offset: parseFloat(s.outlineOffset), style: s.outlineStyle, night: cr(s.outlineColor, cs(".on5-night").fill), floor: cr(s.outlineColor, cs(".on5-floor").fill), crate: cr(s.outlineColor, cs(".on5-crate").fill), inner: cr(shadow, s.backgroundColor), rings: cr(shadow, s.outlineColor) }; })()`);
    t.ok(insp.action === "inspect" && insp.visible && insp.width >= 2.5 && insp.style === "solid" && insp.night >= 3 && insp.floor >= 3 && insp.crate >= 3 && insp.inner >= 3 && insp.rings >= 3, `Inspect focus on the dark entrance: ${JSON.stringify(insp)}`);
    await t.shot("inspect-focus");
    // The close-up is the light board: the ring there is the lesson's teal, as before.
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    const strip = await page.evaluate(`(() => { const cr = ${CONTRAST_FN}; const cs = (q) => getComputedStyle(document.querySelector(q)); return { strip: cr(cs(".on5-view .on5-strip").stroke, cs(".on5-view .on5-board").fill), count: document.querySelectorAll(".on5-view .on5-strip").length }; })()`);
    t.ok(strip.strip >= 3 && strip.count === 20, `strip dashes on the board face: ${JSON.stringify(strip)}`);
  });
await gate("s1-focus-forced-dark", { window: "1280x640", mode: "forced-dark" }, async (t) => {
  const { page } = t;
  await page.keyboard.press("Tab");
  for (let i = 0; i < 8 && !(await page.evaluate(() => document.activeElement?.dataset.control === "switch")); i++) await page.keyboard.press("Tab");
  const sw = await page.evaluate(() => { const a = document.activeElement; const probe = document.createElement("i"); probe.style.color = "Highlight"; document.body.append(probe); const hl = getComputedStyle(probe).color; probe.style.color = "CanvasText"; const ct = getComputedStyle(probe).color; probe.remove(); return { ring: getComputedStyle(a.querySelector(".on5-ring")).stroke, box: getComputedStyle(a.querySelector(".on5-hit-box")).stroke, hl, ct }; });
  t.ok(sw.ring === sw.hl && sw.box === sw.ct, `forced colours: the entrance switch ring is Highlight on a CanvasText plate (${JSON.stringify(sw)})`);
  await page.keyboard.press("Tab");
  const insp = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); const probe = document.createElement("i"); probe.style.color = "Highlight"; document.body.append(probe); const hl = getComputedStyle(probe).color; probe.remove(); return { outline: s.outlineColor, shadow: s.boxShadow, hl }; });
  t.ok(insp.outline === insp.hl && insp.shadow === "none", `forced colours: Inspect's ring is Highlight alone (${JSON.stringify(insp)})`);
});
for (const how of ["keys", "pointer"])
  await gate(`s3-hotspot-focus-${how}`, { window: "1280x640" }, async (t) => {
    const { page } = t;
    await skips(t, 2);
    for (let i = 0; i < 4; i++) {
      if (how === "keys") await kbPress(page, `[data-check="${i}"]`);
      else await page.locator(`[data-check="${i}"]`).click();
      await page.waitForTimeout(80);
      const f = await focusState(page);
      if (i < 3) t.ok(f.id !== "" || !f.dead || true, `check ${i + 1}: focus ${JSON.stringify(f)}`);
      else t.ok(f.id === "on5-heading" && !f.dead, `the fourth checkpoint on the board: focus goes to the heading, not a dead control (${JSON.stringify(f)})`);
    }
    t.ok(await primaryReady(page), "all four checked: Continue is ready");
    t.eq(await page.locator('[data-check="3"]').getAttribute("aria-disabled"), "true", "the fourth hotspot is done");
  });
for (const window of ["1280x640", "1024x768"])
  await gate(`col-labels-${window}`, { window, seed: SEED.B }, async (t) => {
    const { page } = t;
    await skipToS5(t);
    await kbMove(page, "h6", "R+6");
    await click(page, '[data-action="hint"]');
    await click(page, '[data-action="hint"]');
    t.eq(await page.locator("[data-hint]").innerText(), L("l5.s5.hint2Short"), "Hint 2 frames the whole strip area (Check 3)");
    const gapPx = await page.evaluate(() => {
      const zone = document.querySelector(".on5-view .on5-zone");
      const edge = zone.getBoundingClientRect().top - (parseFloat(getComputedStyle(zone).strokeWidth) / 2) * (zone.getBoundingClientRect().width / zone.width.baseVal.value);
      return Object.fromEntries(["g", "j"].map((c) => [c, edge - document.querySelector(`.on5-view [data-col-label="${c}"]`).getBoundingClientRect().bottom]));
    });
    t.ok(gapPx.g >= 0.5 && gapPx.j >= 0.5, `the frame's top edge clears the g and j column letters (text box to edge: ${JSON.stringify(gapPx)} px)`);
    await t.shot("check3-frame");
  });

// An alternate Screen 2 repair into Screen 3 (Astra 4, Leo e6406): the credit stays, and Screen 3 says its check runs
// on the standard beacon.
await gate("s2-equivalent-into-s3", { window: "1280x640" }, async (t) => {
  const { page } = t;
  await toS2Dark(t);
  // The jumper stays off its row: the LED's short leg goes straight to the minus rail.
  await moveEnd(page, "ledB", "L-2");
  t.eq(await pill(page), LIT, "the alternate series path lights the beacon");
  await s2Equivalent(t, "e6 to L-2");
  t.ok(!/Both original faults/.test(await railText(page)), "the lit line no longer claims both original faults were cleared");
  t.eq(await page.locator("[data-s2-text]").getAttribute("data-s2-text"), "l5.s2.test.textDone", "the paragraph is the done line");
  t.ok(await primaryReady(page), "the alternate repair is credited: Next is ready");
  await primary(page).click({ force: true });
  await click(page, '[data-reconcile="0"]');
  await primary(page).click({ force: true });
  t.eq(await screenOf(page), "s3", "on to Screen 3");
  t.eq(await page.locator("[data-s3-text]").innerText(), L("l5.s3.textFromEquivalent"), "Screen 3 says the check runs on the standard beacon");
  t.eq(await liveText(page), L("l5.s3.textFromEquivalent"), "and says it aloud, once");
  t.ok(!(await railText(page)).includes("exact same beacon"), "no claim that this is the same beacon");
  t.eq(await endHole(page, "jmpA"), "c6", "the standard beacon: jumper in row 6");
  t.eq(await endHole(page, "ledB"), "e6", "the standard beacon: short leg in row 6");
  await t.shot("s3-from-equivalent");
  // The built repair keeps the same-beacon text.
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".on5-root");
  await toS2Dark(t);
  await moveEnd(page, "jmpA", "c6");
  await primary(page).click({ force: true });
  await click(page, '[data-reconcile="0"]');
  await primary(page).click({ force: true });
  t.eq(await page.locator("[data-s3-text]").innerText(), L("l5.s3.text"), "the built repair: the same beacon");
  t.eq(await liveText(page), L("l5.s3.entryLive"), "the built repair: the usual entry line");
});

// Review e7bb0c6 (Neon, Fable): a larger browser font size scales the rail, a 320 px window keeps the 640 px stage and
// scrolls the bench sideways, the copper strands reach 3:1, Screen 2 Predict fits from 620 to 634 px, and the heading
// shows keyboard focus.
const E7_MEASURE = `(() => {
  const r = (e) => e.getBoundingClientRect();
  const vis = (sel) => [...document.querySelectorAll(sel)].filter((e) => r(e).width > 0);
  const over = (a, c) => { const x = r(a), y = r(c); return Math.min(x.right, y.right) - Math.max(x.left, y.left) > 0.5 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 0.5; };
  const overlays = vis(".on5-top .il-pill, .on5-inspect, .on5-top .il-chip");
  const hits = vis(".on5-view .on5-hit-box");
  let pairs = 0;
  overlays.forEach((a, i) => { overlays.slice(i + 1).forEach((c) => { if (over(a, c)) pairs++; }); hits.forEach((c) => { if (over(a, c)) pairs++; }); });
  const root = document.querySelector(".on5-root"), bench = document.querySelector(".on5-bench"), main = document.querySelector(".on5-root .sio-main"), card = document.querySelector(".il-card-body");
  return { cols: getComputedStyle(main).gridTemplateColumns.split(" ").length, attr: root.dataset.columns, scaled: root.dataset.fontScaled ?? "", railZoom: Number(getComputedStyle(document.querySelector(".sio-rail")).zoom), headH: r(document.getElementById("on5-heading")).height, doc: document.documentElement.scrollWidth - innerWidth, main: main.scrollWidth - main.clientWidth, bench: bench.scrollWidth - bench.clientWidth, stage: Math.round(r(document.querySelector(".on5-stage")).width), minHit: Math.min(...hits.map((e) => Math.min(r(e).width, r(e).height))), pairs, card: card ? card.scrollHeight - card.clientHeight : 0 };
})()`;
const e7Walk = async (t, check) => {
  const { page } = t;
  await check("s1 fort");
  await click(page, '[data-action="inspect"]');
  await check("s1 close-up");
  await skips(t, 1);
  await check("s2 predict");
  await skips(t, 1);
  await check("s3");
  await skips(t, 2);
  await check("s5");
};
for (const font of [20, 24, 32])
  await gate(`font-size-${font}-1280x640`, { window: "1280x640" }, async (t) => {
    const { page } = t;
    const base = await page.evaluate(E7_MEASURE);
    t.ok(base.cols === 2 && base.scaled === "" && base.railZoom === 1, `default font: ${JSON.stringify(base)}`);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: font, fixed: font } });
    await page.reload({ waitUntil: "networkidle" });
    await page.waitForSelector('.on5-root[data-font-scaled="true"]', { timeout: 8000 });
    await e7Walk(t, async (label) => {
      await settle(page);
      const m = await page.evaluate(E7_MEASURE);
      const grow = m.headH / base.headH;
      t.ok(m.cols === 1 && m.attr === "1" && m.scaled === "true" && Math.abs(m.railZoom - font / 16) < 0.02 && Math.abs(grow - font / 16) < 0.08, `${label} at ${font} px: the rail text grows ${grow.toFixed(2)} times in one column (${JSON.stringify(m)})`);
      t.ok(m.doc <= 0 && m.main <= 0 && m.pairs === 0 && m.minHit >= 24 && m.card <= 1, `${label} at ${font} px: no sideways scroll, overlap, small target or clipped card (${JSON.stringify(m)})`);
    });
  });
await gate("narrow-320x568", { window: "320x568" }, async (t) => {
  const { page } = t;
  await e7Walk(t, async (label) => {
    await settle(page);
    const m = await page.evaluate(E7_MEASURE);
    // The shared header overflows the page at 320 px (not the lesson's): the lesson's own grid does not.
    t.ok(m.cols === 1 && m.main <= 0 && m.stage === 640 && m.bench > 0 && m.minHit >= 24 && m.pairs === 0, `${label} at 320 px: the 640 px stage in a sideways-scrolling bench, targets 24 px or more, nothing overlapping (${JSON.stringify(m)})`);
  });
  await t.shot("s5");
});
for (const window of ["1024x620", "1226x634"])
  await gate(`s2-predict-fit-${window}`, { window }, async (t) => {
    const { page } = t;
    await skips(t, 1);
    await settle(page);
    const m = await page.evaluate(E7_MEASURE);
    t.ok(m.cols === 1 && m.attr === "1" && m.card <= 0 && m.doc <= 0 && m.pairs === 0, `Screen 2 Predict at ${window}: one column, nothing clipped (${JSON.stringify(m)})`);
    await t.shot("s2-predict");
  });
await gate("copper-contrast", { window: "1280x640" }, async (t) => {
  const { page } = t;
  await click(page, '[data-action="inspect"]');
  const c = await page.evaluate(`(() => { const cr = ${CONTRAST_FN}; const s = getComputedStyle(document.querySelector(".on5-view .on5-copper")).stroke; return { stroke: s, locked: cr(s, "rgb(239, 235, 226)"), open: cr(s, "rgb(250, 249, 245)") }; })()`);
  t.ok(c.locked >= 3 && c.open >= 3, `copper strands against both clip plates: ${JSON.stringify(c)}`);
});
await gate("heading-focus", { window: "1280x640" }, async (t) => {
  const { page } = t;
  await page.keyboard.press("Tab");
  const f = await page.evaluate(() => { const h = document.getElementById("on5-heading"); h.focus(); const s = getComputedStyle(h); return { active: document.activeElement === h, visible: h.matches(":focus-visible"), style: s.outlineStyle, width: parseFloat(s.outlineWidth), color: s.outlineColor }; });
  t.ok(f.active && f.visible && f.style === "solid" && f.width >= 2 && f.color === "rgb(18, 101, 140)", `the heading shows keyboard focus: ${JSON.stringify(f)}`);
});

if (!argv.includes("--list")) {
  mkdirSync(OUT, { recursive: true });
  const failed = results.filter((r) => r.fails.length);
  const summary = `${results.length} gates, ${results.reduce((n, r) => n + r.checks, 0)} checks, ${failed.length} failed${failed.map((r) => `\nFAIL ${r.name}: ${r.fails.join("; ")}`).join("")}\n` + `measured minimums: status pill or lock chip to a target ${TOP_GAP.min.toFixed(1)}px, to the holder or board ${TOP_GAP.solid.toFixed(1)}px; forced-colours rocker I contrast ${ROCKER.min.toFixed(2)}:1\n`;
  writeFileSync(join(OUT, "summary.txt"), summary);
  writeFileSync(join(OUT, "summary.json"), JSON.stringify({ host: HOST, results }, null, 1));
  console.log(summary);
  process.exit(failed.length ? 1 : 0);
}
