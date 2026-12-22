#!/usr/bin/env node
// Inside the Wire, five screens: browser gates for the private QA route /qa/section1-l2 (item 641).
// Every gate opens its own browser context (seeded Math.random, every host but the dev server blocked), plays the real
// lesson with real pointer clicks and keys, and prints PASS / FAIL lines. Exit code 1 when any check fails.
//
//   node scripts/inside-wire/gates.mjs [--host HOST:PORT] [--out DIR] [--only a,b,prefix*] [--jobs N] [--list]
//
// Needs the dev server running on its own port (npx vite dev --port 5182). Browser: IW_PLAYWRIGHT_CORE
// (playwright-core index.mjs) and IW_CHROME (Chromium executable) override the training-pc defaults. Evidence goes to
// --out: logs/<gate>.txt, shots/<gate>/, records/<gate>.json, summary.txt and summary.json.
//
// Gates:
//   s1-*, s2-*, s3-*, s4-*   every "must never earn credit" case on Screens 1-4: locked Continue, a clip on plastic, a
//                            switch never on, skipped Predict / Why, arrow keys that never commit, samples placed with
//                            the switch off, one layer or one switch state only, a Professor check that cannot be
//                            rushed, clips on plastic, switch off
//   s1-seven-states          Screen 1's seven states (clip place x switch, before and after the first light) and the
//                            moves between them: rail text, prompt, picture name and live line name the real cause,
//                            a lamp change is announced only when the lamp changed, earned Continue stays open
//   s4-lamp-then-probe       Screen 4 finishes only with the lamp lit through both bare ends and the learner's own cover
//                            probe, in either order; Professor's demo probe earns nothing
//   s3-nudge-by-state        the Screen 3 nudge follows the current switch state
//   sound-toggle             one fixed "Sound" name, aria-pressed, tooltip for the next action; only the sound
//                            preference may be stored
//   s2-pairs*                all 16 prediction and reason pairs x both reconcile picks at 1280x640, 1280x681 (also forced
//                            colours in the light and dark schemes), 1280x700 forced, 1280x706 forced dark, 1280x720,
//                            1366x768, 1280x800 (also forced colours), 1280x970 and 1440x900: line, nothing disclosed before the
//                            pick (screen, accessible names, hidden and live text), plain one-press buttons with no
//                            radio ring, recap rule, zero overflow with depth closed and open, depth toggle never moves
//   s2-band-*                the band above the shared compact sizes (680 px), in normal colours and forced colours
//                            (light and dark schemes): every pixel of height 680 to 745 at 1024, 1280, 1366 and 1440
//                            wide, at the Predict and Why steps (four options each), before the reconcile pick (both
//                            choices) and after it with depth closed and open: no rail overflow or scroll, no page
//                            scroll, nothing clipped, Continue in view, every rail target 44 px or more, recap cards
//                            stepped back, depth toggle never moves
//   s5-entry-no-cue          no Professor, no target ring, identical rack cells, observable-only labels
//   s5-negatives             all three cable sets: unstripped, non-metal, bare (lights the lamp and the cover probe, never
//                            passes), the same neutral answer for an unprobed insulated and an unprobed bare wire, clip on
//                            jacket, switch off, stale probe after a wire change, probe independent of switch and clips
//   s5-*                     unaided / assisted / recovered (+25 after a rejected Check) / practice / skipped outcomes,
//                            hint latch and seen sets through skip and Replay, Hint 2 from observable state only
//                            (switch off, lit untested, lit exposed, lit insulated = ready to Check, otherwise dark),
//                            a set explored and skipped unsolved never returns as unseen (apart from the solved skip),
//                            practice after three skipped solves cites no score, three sets then practice across
//                            Replay, session best never lowered
//   live-repeats             a repeated Check or probe press changes the live region again, so the same line is
//                            announced each time; a rejected Check plays its own sound
//   s2-step-focus-*          a Screen 2 step change (pointer and keyboard) moves focus to the named step and leaves
//                            the live region empty, so nothing is said twice
//   s2-focus-rings-*         keyboard-only 3 px solid focus rings on the Predict / Why options and the reconcile
//                            choices at 1x, no ring after a mouse click, in normal and forced colours
//   locked-controls-described  every locked stage control and the locked Screen 5 Check name their lock line
//   s4-static-labels-and-locks, s4-animated-label
//                            reduced motion: the Professor button reads Trace, Next, Hand over across its three
//                            presses (the animated check keeps one label); after the hand-over the lock line follows
//                            the state (lit only, probed only, neither)
//   s5-skipped-exhausted, s5-skipped-after-mastery
//                            the skipped recap lines when no unseen set is left or the best is already unaided
//   s2-narrow-short-*        the narrow rail (960 to 1100 wide) at 640 to 680 tall on Screen 2, in normal, forced and
//                            forced dark colours: no rail overflow, nothing clipped
//   s4-detour-fit-*          every Screen 4 detour state at 960 to 1280 wide and 640 to 800 tall, in the same three
//                            colour modes: the rail fits with the probe note on show
//   s2-fallback-fonts-*, s4-fallback-fonts-*
//                            the lesson's web fonts blocked, so every line is set in the lesson's fallback font, in
//                            the same three colour modes: Screen 2 (Predict, Why, all three pairs before the pick,
//                            after it with depth closed and open) and every Screen 4 detour state, at every pixel of
//                            height 640 to 800 at 960, 1024, 1100 and 1280 wide: the rail fits, nothing clipped
//   forced-edges-*           forced colours, light and dark palettes, at 1280x720, 960x640 and 1440x900: the bench
//                            jacket, collars, return wires, leads and open clip jaws measure 3:1 or more against
//                            the bench on screenshots (Screen 1, Screen 5 entry, Screen 5 with the insulated wire)
//   zoom-reflow-*            page zoom and text zoom: 853x533 (1280x800 at 150%), 640x360 (1280x720 at 200%),
//                            640x400 forced dark, 480x360 (the bench alone scrolls sideways), and the browser's text
//                            size at 150% and 200% on 1280x800. A whole playthrough, at every stop: no sideways page
//                            scroll, the rail under the bench and not clipped, the stage inside the bench and never
//                            under 566 px wide, every control scrolls into view and hits itself, nothing clipped in a
//                            cell, 8 px clearance, 44 px targets, canonical copy, full-page screenshots
//   zoom-split-kept          1152x720, 1024x640, 960x640, 960x600, 960x540 and 960, 1024 and 1280 by 536 keep the
//                            two-column split on every screen: no reflow, no page scroll
//   zoom-reflow-1024x442, -1024x506, -1024x512-forced-dark, -1280x535, -960x496
//                            short windows (535 px tall or less) reflow the same way, same checks at every stop
//   zoom-reflow-real-*       a real Chromium at 125% page zoom (no viewport emulation) in 1280x640 and 1280x720
//                            windows, at 150% and 175% in 1280x640 and at 200% in 1280x640 and 1280x720: the same
//                            whole playthrough and checks
//   short-split-fit          every pixel of height 536 to 640 at 960, 1024, 1100, 1280 and 1440 wide on all five
//                            screens: split kept, stage 566 px or more, nothing clipped, 8 px between controls
//   s2-radio-focus-under-fade  short split windows (960x540, 1024x536, 1280x560, 960x600): each Predict and Why
//                            choice focused by arrow keys is whole and clear of the rail's bottom fade
//   rail-focus-clear-*       short split windows where the rail scrolls inside itself (960x540, 1024x536, 1280x536,
//                            1280x550, 1280x560, 960x600), in normal colours, forced colours (light and dark palettes)
//                            and with the web fonts blocked. A whole playthrough; at every state, Tab through every
//                            stop and Shift+Tab back: each focused control shows a solid ring of 2.5 px or more, whole,
//                            inside the window, clear of the rail's bottom fade (forced colours: its dashed edge) and
//                            not covered. Engineering depth is also opened and closed with Enter
//   bench-cue-clear-*        windows from 360 to 640 px wide (the bench scrolls sideways under about 615 px), same
//                            three colour modes, a whole playthrough; at every state: the edge cues are drawn on the
//                            stage alone (not on the status chips above it, wrapped or not, or the Screen 3 caption),
//                            follow the scroll position and take no press, and every control reached with Tab or
//                            Shift+Tab (the switch included) is scrolled whole into view, clear of the cue
//   focus-real-zoom-*        the same focus and cue checks in a real Chromium at 125%, 150%, 175% and 200% page zoom
//                            (1280x640 window) and at 200% in a 960x640 window (480 CSS px wide: the bench scrolls)
//   aria-refs-resolve        at every state of a playthrough, every id named by aria-describedby, aria-labelledby and
//                            the other ARIA id attributes is on the page, and no id is used twice
//   s5-skipped-rack-forced-* forced colours, Screen 5 skipped in review with a wire picked: every rack cell name
//                            4.5:1 against its cell, every cell border 3:1 against the bench
//   text-zoom-follows        the text size changed while the lesson is open, with no resize event (150%, 200%, 125%,
//                            back to default, then the browser's own setting at 32, 24 and 16 px):
//                            the title, main button and rail text are drawn that many times as tall, the lesson
//                            reflows, and the split returns at the default
//   assets-audio-icon        every lesson sound is served and decodes, sounds are fetched only with Sound on, the app
//                            icon is a real 128 px PNG (needs public/curriculum and public/brand, which are local,
//                            git-ignored assets: link them from the main checkout)
//   tick-*                   two actions in one tick, double clicks, solved bench locks
//   keyboard-run             the whole lesson with Tab, Space, Enter and arrows only
//   tour-*                   full playthroughs at 960x640 (the smallest desktop window, also forced dark), 1024x640
//                            forced, 1024x740, 1280x640 (normal, reduced, forced, forced+reduced), 1024x768 (also
//                            forced), 1280x681 forced, 1280x690, 1280x700 and 1024x700 forced dark, 1366x706 forced,
//                            1440x719, 1280x720 (also forced), 1366x768, 1280x800 (also forced), 1280x970 and 1440x900
//                            (also forced):
//                            at every screen, sub-step and clip place: hit sizes, 8 px clearance, every control hit at
//                            its edges, labels clear of controls, rail fit, canonical copy only, forbidden content,
//                            holder text, 120x46 probe target, teaser rays, Screen 1 lens jacket (dark and lit),
//                            Screen 2 recap and depth-open fit, screenshots

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { inflateSync } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ── Setup ─────────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const HOST = arg("host", "localhost:5182");
const OUT = arg("out", "/tmp/iw5-gates");
const JOBS = Math.max(1, Number(arg("jobs", "4")));
const ONLY = arg("only", "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const PW = process.env.IW_PLAYWRIGHT_CORE ?? "/home/luigi/ohmie-trio/node_modules/playwright-core/index.mjs";
const CHROME = process.env.IW_CHROME ?? "/home/luigi/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome";

const here = dirname(fileURLToPath(import.meta.url));
const contractSrc = readFileSync(join(here, "../../lib/lesson/insideWire5/contract.ts"), "utf8");
/** The generated copy contract, key for key (values are one-line JSON strings). */
const COPY = Object.fromEntries([...contractSrc.matchAll(/^\s*"(l2\.[^"]+)":\s*("(?:[^"\\]|\\.)*"),?$/gm)].map((m) => [m[1], JSON.parse(m[2])]));
const COPY_SHA = /Canonical copy SHA-256 ([0-9a-f]{64})/.exec(contractSrc)?.[1] ?? "unknown";
const COPY_KEYS = Object.keys(COPY).length;
if (COPY_KEYS !== 252) throw new Error(`contract.ts parse found ${COPY_KEYS} keys, expected 252`);
const L = (key) => {
  if (!(key in COPY)) throw new Error(`missing contract key ${key}`);
  return COPY[key];
};
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? `{${k}}`);

const WIRES = ["A", "B", "C", "D"].map((x) => L(`l2.s5.wireLabel${x}`));
const SIDES = { left: L("l2.s5.clipSideLeft"), right: L("l2.s5.clipSideRight") };
const SAMPLES = { foil: L("l2.s2.sampleFoil"), clip: L("l2.s2.sampleClip"), wood: L("l2.s2.sampleWood"), rubber: L("l2.s2.sampleRubber") };
const SAMPLE_LIT = { foil: true, clip: true, wood: false, rubber: false };
/** Rack cell shape names (neutral, as drawn) and what each one is. */
const GEOM = { tips: "l2.s5.geomBothExposedCopper", strand: "l2.s5.geomBareFull", "covered-left": "l2.s5.geomCoveredLeft", "covered-right": "l2.s5.geomCoveredRight", "pale-tips": "l2.s5.geomPaleTips" };
const HAS_JACKET = (shape) => shape !== "strand";
const CONDUCTS = (shape) => shape === "tips" || shape === "strand";
const PROBE_TEXT = { none: L("l2.canvas.coverUntested"), dark: L("l2.canvas.coverSafe"), lit: L("l2.canvas.coverExposed") };
const SCREEN_OF = (n) => fill(L("l2.runner.progressAria"), { current: String(n), total: "5" });
const MIN_LABEL_PX = 10.5;
const XP_WORDS = ["+30", "+25"];

/** Every canonical string, with each template filled every way the lesson can fill it. */
const KNOWN = (() => {
  const out = new Set();
  for (const value of Object.values(COPY)) {
    if (!value.includes("{")) {
      out.add(value);
      continue;
    }
    const sides = value.includes("{side}") ? Object.values(SIDES) : [""];
    const wires = value.includes("{wire}") ? WIRES : [""];
    const samples = value.includes("{sample}") ? Object.values(SAMPLES) : [""];
    for (const side of sides) for (const wire of wires) for (const sample of samples) out.add(fill(value, { side, wire, sample }));
  }
  return [...out];
})();

// ── Harness ───────────────────────────────────────────────────────────────────

const GATES = [];
function gate(name, opts, fn) {
  GATES.push({ name, opts, fn });
}

class Tally {
  constructor(name) {
    this.name = name;
    this.lines = [];
    this.fails = 0;
    this.passes = 0;
    this.record = {};
  }
  log(line) {
    this.lines.push(line);
  }
  ok(cond, label, detail = "") {
    if (cond) this.passes += 1;
    else this.fails += 1;
    this.log(`${cond ? "PASS" : "FAIL"} ${label}${!cond && detail ? ` [${detail}]` : ""}`);
    return !!cond;
  }
  eq(actual, expected, label) {
    const same = JSON.stringify(actual) === JSON.stringify(expected);
    return this.ok(same, label, `got ${JSON.stringify(actual)?.slice(0, 300)} want ${JSON.stringify(expected)?.slice(0, 300)}`);
  }
  has(text, needle, label) {
    return this.ok((text ?? "").includes(needle), label, `"${needle.slice(0, 70)}" not in "${(text ?? "").slice(0, 240)}"`);
  }
  lacks(text, needles, label) {
    const leaked = needles.filter((n) => n && (text ?? "").includes(n));
    return this.ok(leaked.length === 0, label, `leaked: ${leaked.map((s) => s.slice(0, 60)).join(" | ")}`);
  }
  none(list, label) {
    return this.ok(list.length === 0, label, list.slice(0, 8).join(" | ").slice(0, 500));
  }
  note(key, value) {
    this.record[key] = value;
    this.log(`NOTE ${key}: ${typeof value === "string" ? value : JSON.stringify(value)}`);
  }
}

const MULBERRY = (seed) => {
  let a = seed >>> 0;
  Math.random = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// The app-wide sound preference (lib/curriculum/sfx.ts) is the one thing the Sound button may store.
const storageSnapshot = (page) => page.evaluate(() => JSON.stringify([Object.entries(localStorage).filter(([k]) => k !== "ohmie_web_sfx_muted").sort(), Object.entries(sessionStorage).sort(), document.cookie]));

async function openPage(browser, { width = 1280, height = 640, reduced = false, forced = false, scheme = "light", query = "", seed = 7, noFonts = false, rootFont = 0, realZoom = null }) {
  const look = { reducedMotion: reduced ? "reduce" : "no-preference", forcedColors: forced ? "active" : "none", colorScheme: scheme };
  let ctx;
  let profile = null;
  if (realZoom) {
    // Real browser zoom: a Chromium of its own with the page zoom set in its profile and a real window size, no
    // viewport emulation. The window's inner size and pixel ratio are then whatever the browser makes of the zoom.
    profile = mkdtempSync(join(tmpdir(), "iw5-zoom-"));
    mkdirSync(join(profile, "Default"), { recursive: true });
    const level = Math.log(realZoom.factor) / Math.log(1.2);
    writeFileSync(join(profile, "Default", "Preferences"), JSON.stringify({ partition: { per_host_zoom_levels: { x: { [HOST.split(":")[0]]: level } }, default_zoom_level: { x: level } } }));
    ctx = await browser.browserType().launchPersistentContext(profile, { executablePath: CHROME, headless: true, viewport: null, args: [`--window-size=${realZoom.window[0]},${realZoom.window[1]}`], ...look });
    ctx.on("close", () => rmSync(profile, { recursive: true, force: true }));
  } else ctx = await browser.newContext({ viewport: { width, height }, ...look });
  const blocked = [];
  const writes = [];
  await ctx.route(
    (url) => url.host !== HOST,
    (route) => {
      blocked.push(new URL(route.request().url()).host);
      return route.abort();
    },
  );
  // noFonts: the lesson's web fonts never arrive, so every line is set in the system fallback font.
  if (noFonts) await ctx.route((url) => url.host === HOST && /\.woff2?$/.test(url.pathname), (route) => route.abort());
  await ctx.addInitScript(MULBERRY, seed);
  // rootFont: the browser's own text size setting (set through the DevTools protocol), as a percentage of the 16 px
  // default. Nothing is written into the page, so the lesson reads it the way it would from a real browser setting.
  const page = realZoom ? (ctx.pages()[0] ?? (await ctx.newPage())) : await ctx.newPage();
  if (rootFont) await (await ctx.newCDPSession(page)).send("Page.setFontSizes", { fontSizes: { standard: Math.round(0.16 * rootFont), fixed: Math.round(0.13 * rootFont) } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on("request", (r) => {
    if (r.method() !== "GET" && new URL(r.url()).host === HOST && !/\/(_next|__nextjs)/.test(new URL(r.url()).pathname)) writes.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  await page.goto(`http://${HOST}/qa/section1-l2${query}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".iw5-root", { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  const storage = await storageSnapshot(page);
  return { ctx, page, errors, blocked, writes, storage };
}

/** Lesson driver: one state snapshot, real pointer clicks, and the standard way through each screen. */
function driver(page, { reduced = false } = {}) {
  const settle = (ms = 50) => page.waitForTimeout(ms);
  const snap = () =>
    page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const all = (s) => [...document.querySelectorAll(s)];
      const txt = (s) => q(s)?.textContent?.replace(/\s+/g, " ").trim() ?? null;
      const primary = q('[data-primary="true"]');
      const a = document.activeElement;
      const hintEl = q("[data-hint]");
      const solvedEl = q("[data-solved]");
      const obs = q(".il-observation");
      const probeBtn = q('[data-control="probe"]');
      const probeChip = q('[data-chip="probe"]');
      const off = (el) => el.getAttribute("aria-disabled") === "true";
      /** The control's description: the text of the element aria-describedby points at (never aria-description). */
      const descOf = (el) => (el?.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent.replace(/[🔒︎]/gu, "").replace(/\s+/g, " ").trim() ?? `missing #${id}`);
      /** The control's own description (its first aria-describedby target); `lockDesc` is whatever follows it. */
      const desc = (el) => descOf(el)[0] ?? null;
      const named = (el) => (el?.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean).map((id) => document.getElementById(id)?.textContent.replace(/\s+/g, " ").trim() ?? null).filter(Boolean).join(" ");
      const liveEl = q('[data-live="true"]');
      const stepEl = q(".il5-step");
      return {
        screen: q(".iw5-root").dataset.screen,
        ended: q(".iw5-root").dataset.ended === "true",
        step: q(".il5-step")?.dataset.step ?? null,
        pill: txt(".il-pill"),
        lit: q(".il-pill")?.dataset.lit === "true",
        bulbLit: q("svg.il-art .il-bulb")?.dataset.lit === "true",
        stageLabel: q("svg.il-art")?.getAttribute("aria-label") ?? null,
        live: txt('[data-live="true"]'),
        liveSeq: Number(liveEl?.dataset.seq ?? -1),
        liveAttrs: liveEl ? [liveEl.getAttribute("aria-live"), liveEl.getAttribute("aria-atomic")] : null,
        stepRole: stepEl?.getAttribute("role") ?? null,
        stepName: stepEl ? named(stepEl) : null,
        focusOnStep: !!stepEl && a === stepEl,
        swDesc: descOf(q('[data-control="switch"]')),
        sampleDescs: all('[data-control="sample"]').map(descOf),
        clipDescs: Object.fromEntries(all('[data-control="clip"]').map((e) => [e.dataset.clip, descOf(e)])),
        probeDescs: descOf(probeBtn),
        primaryDesc: descOf(primary),
        profBtnLabel: txt('[data-action="prof-check"]'),
        stageTabStops: all(".il-stage-wrap button, .il-stage button, [data-control]").filter((e, i, arr) => arr.indexOf(e) === i && e.tabIndex >= 0).map((e) => `${e.dataset.control}${e.getAttribute("aria-disabled") === "true" ? " (locked)" : ""}`),
        heading: txt(".il5-heading .sr-only"),
        mode: txt(".il5-heading .il-phase"),
        progress: q(".sio-progress")?.getAttribute("aria-label") ?? null,
        segs: all(".sio-seg").map((e) => e.dataset.state[0]).join(""),
        primary: primary ? { label: primary.textContent.trim(), ready: !off(primary), action: primary.dataset.action } : null,
        lock: txt(".il-lock-line"),
        sw: q('[data-control="switch"]')?.getAttribute("aria-checked") === "true",
        swLocked: q('[data-control="switch"]') ? off(q('[data-control="switch"]')) : null,
        swLabel: q('[data-control="switch"]')?.getAttribute("aria-label") ?? null,
        clips: Object.fromEntries(all('[data-control="clip"]').map((e) => [e.dataset.clip, { pos: e.dataset.pos, locked: off(e), label: e.getAttribute("aria-label"), desc: desc(e) }])),
        drawnClips: Object.fromEntries(all("svg.il-art .iw5-clip").map((e) => [e.dataset.clip, e.dataset.pos])),
        targets: Object.fromEntries(all('[data-control="clip-target"]').map((e) => [e.dataset.to, e.getAttribute("aria-pressed") === "true"])),
        probe: probeBtn ? { locked: off(probeBtn), label: probeBtn.getAttribute("aria-label"), desc: desc(probeBtn) } : null,
        ariaDescriptionAttrs: all("[aria-description]").length,
        sound: q('[data-action="sound"]') ? { label: q('[data-action="sound"]').getAttribute("aria-label"), pressed: q('[data-action="sound"]').getAttribute("aria-pressed"), title: q('[data-action="sound"]').getAttribute("title") } : null,
        probeArt: q("svg.il-art .iw5-probe") ? { lowered: q(".iw5-probe").dataset.lowered === "true", lit: q(".iw5-probe").dataset.probeLit === "true", caution: !!q(".iw5-probe .iw5-caution") } : null,
        probeChip: probeChip ? { reading: probeChip.dataset.reading, text: probeChip.textContent.replace(/[⚠︎]/gu, "").trim() } : null,
        lockedChip: !!q(".il-chip-lock"),
        chips: Object.fromEntries(all(".il-chip[data-chip][data-state]").map((e) => [e.dataset.chip, e.dataset.state])),
        samples: all('[data-control="sample"]').map((e) => ({ id: e.dataset.sample, tested: e.dataset.tested, on: e.getAttribute("aria-pressed") === "true", locked: off(e), status: e.querySelector(".iw5-cell-status").textContent.trim(), stamp: e.querySelector(".iw5-stamp")?.dataset.stamp ?? null })),
        gapSample: q("svg.il-art > g .iw5-sample")?.dataset.sample ?? null,
        layers: Object.fromEntries(all('[data-control="inspect"]').map((e) => [e.dataset.layer, { on: e.getAttribute("aria-pressed") === "true", seen: e.dataset.seen === "true" }])),
        cutaway: q(".iw5-cutaway") ? { view: q(".iw5-cutaway").dataset.view, on: q(".iw5-cutaway").dataset.on === "true" } : null,
        caption: q(".iw5-caption") && q(".iw5-caption").dataset.reserve !== "true" ? txt(".iw5-caption") : null,
        rack: all('[data-control="rack"]').map((e) => ({ slot: Number(e.dataset.slot), shape: e.dataset.shape, on: e.getAttribute("aria-pressed") === "true", locked: off(e), label: e.getAttribute("aria-label"), name: e.querySelector(".iw5-cell-name").textContent.trim() })),
        gapWire: q("svg.il-art > g .iw5-extwire")?.dataset.shape ?? null,
        lens: q('.iw5-sideview[data-view="lens"] .iw5-jaws')?.dataset.on ?? null,
        nook: q(".iw5-nook")?.dataset.nook ?? null,
        teaser: all(".iw5-teaser [data-teaser]").map((e) => e.dataset.teaser),
        teaserSleeves: all(".iw5-teaser .iw5-sleeve-module").length,
        rail: q(".sio-rail").innerText.replace(/\s+/g, " ").trim(),
        text: txt(".il-card-body .il-text"),
        s1Text: q("[data-s1-text]")?.dataset.s1Text ?? null,
        prof: txt(".il-prof-text"),
        nudge: txt('[data-nudge="true"]'),
        s4line: txt('[data-s4-line="true"]'),
        profSteps: all(".il5-prof-steps li").map((e) => e.dataset.state),
        profBtn: q('[data-action="prof-check"]') ? { waiting: off(q('[data-action="prof-check"]')) } : null,
        profEnds: all(".iw5-prof-end").length,
        probeNote: txt(".iw5-probe-note"),
        target: !!q(".iw5-target"),
        hint: hintEl ? { level: hintEl.dataset.hint, text: hintEl.textContent.trim() } : null,
        hintBtn: txt('[data-action="hint"]'),
        solved: solvedEl ? { outcome: solvedEl.dataset.solved, line: solvedEl.textContent.trim() } : null,
        observation: obs ? { check: obs.dataset.check, text: obs.textContent.trim() } : null,
        results: all(".il-result").map((e) => e.textContent.trim()),
        deal: txt('[data-action="deal"]'),
        restart: !!q('[data-action="restart"]'),
        comingSoon: q('[data-action="coming-soon"]')?.getAttribute("aria-disabled") ?? null,
        insets: !!q(".iw5-insets"),
        upnext: txt(".sio-upnext-text"),
        depthToggle: !!q(".il-depth-toggle"),
        depthLocked: !!q(".il-depth-locked"),
        depthText: txt(".il-depth-text"),
        reconcileBtns: all("[data-reconcile]").length,
        evidence: all(".il-evidence").map((e) => ({ picked: e.dataset.picked === "true", fits: e.dataset.fits === "true", badge: e.querySelector(".il-badge").textContent.trim() })),
        pair: q(".il5-pair")?.dataset.pair ?? null,
        pairText: txt(".il5-pair"),
        promptDone: q(".il-prompt")?.dataset.done ?? null,
        guessChip: txt(".il-guess-chip"),
        prompt: q(".il-prompt") ? [...q(".il-prompt").childNodes].filter((n) => !(n.nodeType === 1 && n.classList.contains("il-prompt-mark"))).map((n) => n.textContent).join("").trim() : null,
        h1: all("h1").map((e) => e.textContent.trim()),
        skip: !!q('[data-action="skip"]'),
        radios: all('.il-options input[type="radio"]').map((e) => e.checked),
        focus:
          !a || a === document.body
            ? "body"
            : a.id || a.dataset.action || (a.dataset.control ? [a.dataset.control, a.dataset.clip ?? a.dataset.to ?? a.dataset.sample ?? a.dataset.layer ?? a.dataset.slot].filter((x) => x !== undefined).join(":") : "") || (a.dataset.primary ? "primary" : "") || (a.dataset.step ? "step" : "") || a.dataset.reconcile || a.name || a.className || a.tagName,
      };
    });
  /** A real pointer click on the element's centre. No actionability wait, so locked (aria-disabled) controls get it too. */
  const poke = async (selector) => {
    const loc = page.locator(selector).first();
    let box = await loc.boundingBox();
    const vp = page.viewportSize() ?? (await page.evaluate(() => ({ width: innerWidth, height: innerHeight })));
    if (box && (box.y + box.height > vp.height || box.y < 0 || box.x < 0 || box.x + box.width > vp.width)) {
      await loc.scrollIntoViewIfNeeded();
      box = await loc.boundingBox();
    }
    if (!box) throw new Error(`no box for ${selector}`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await settle();
  };
  const waitScreen = (s) => page.waitForFunction((s) => document.querySelector(".iw5-root")?.dataset.screen === s, s, { timeout: 8000 });
  const sw = () => poke('[data-control="switch"]');
  const clip = (side) => poke(`[data-control="clip"][data-clip="${side}"]`);
  /** Press a clip until it sits where asked (three presses at most: off, end tip, jacket). */
  const setClip = async (side, pos) => {
    for (let i = 0; i < 3; i += 1) {
      if ((await page.getAttribute(`[data-control="clip"][data-clip="${side}"]`, "data-pos")) === pos) return true;
      await clip(side);
    }
    return (await page.getAttribute(`[data-control="clip"][data-clip="${side}"]`, "data-pos")) === pos;
  };
  const switchTo = async (on) => {
    if ((await snap()).sw !== on) await sw();
  };
  const primary = () => poke('[data-primary="true"]');
  const act = (name) => poke(`[data-action="${name}"]`);
  const target = (to) => poke(`[data-control="clip-target"][data-to="${to}"]`);
  const sample = (id) => poke(`[data-control="sample"][data-sample="${id}"]`);
  const inspect = (layer) => poke(`[data-control="inspect"][data-layer="${layer}"]`);
  const wire = (slot) => poke(`[data-control="rack"][data-slot="${slot}"]`);
  const probe = () => poke('[data-control="probe"]');
  const check = () => poke('[data-action="check"]');
  const shapes = () => page.$$eval('[data-control="rack"]', (els) => els.map((e) => e.dataset.shape));
  const pick = async (group, index) => {
    await page.locator(`input[name="iw5-${group}"]`).nth(index).check();
    await settle();
  };
  /** Several elements clicked inside one task, in order. */
  const sameTick = (selectors) =>
    page.evaluate((selectors) => {
      const els = selectors.map((s) => document.querySelector(s));
      els.forEach((el) => el?.click());
      return els.map((el) => !!el);
    }, selectors);

  const passS1 = async ({ leaveOff = false } = {}) => {
    await target("tip");
    if (!(await snap()).lit) {
      // The first click can land before the page is interactive.
      await settle(400);
      await target("jacket");
      await target("tip");
    }
    if (leaveOff) await sw();
    await primary();
    await waitScreen("s2");
    await settle(80);
  };
  const toS2Test = async ({ predict = 2, why = 1 } = {}) => {
    await pick("predict", predict);
    await primary();
    await pick("why", why);
    await primary();
  };
  const testSamples = async () => {
    await switchTo(true);
    for (const id of Object.keys(SAMPLES)) await sample(id);
  };
  const passS2 = async ({ predict = 2, why = 1, reconcile = 0, leaveOff = false } = {}) => {
    await toS2Test({ predict, why });
    await testSamples();
    await primary();
    await poke(`[data-reconcile="${reconcile}"]`);
    if (leaveOff) await sw();
    await primary();
    await waitScreen("s3");
    await settle(80);
  };
  const passS3 = async () => {
    await inspect("copper");
    await inspect("jacket");
    await sw();
    await sw();
    await primary();
    await waitScreen("s4");
    await settle(80);
  };
  /** Professor's worked check to hand over. Reduced motion: three presses (step 1, step 2, hand over). */
  const profCheck = async () => {
    await act("prof-check");
    if (reduced) {
      await act("prof-check");
      await act("prof-check");
    }
    await page.waitForSelector(".iw5-target", { timeout: 8000 });
    await settle(80);
  };
  /** Screen 4 needs both tests: the learner's own cover probe and the lamp lit through both bare ends. */
  const passS4 = async () => {
    await profCheck();
    await probe();
    await setClip("right", "tip");
    await primary();
    await waitScreen("s5");
    await settle(80);
  };
  /** A fresh lesson in the same browser context. */
  const reload = async () => {
    await page.goto(page.url(), { waitUntil: "domcontentloaded" });
    await page.waitForSelector('.iw5-root[data-screen="s1"] [data-control="switch"]', { timeout: 60000 });
    await settle(350);
  };
  const toS2 = () => passS1();
  const toS3 = async (o) => {
    await passS1();
    await passS2(o);
  };
  const toS4 = async () => {
    await toS3();
    await passS3();
  };
  const toS5 = async () => {
    await toS4();
    await passS4();
  };
  /** Screen 5: lay a cable in the gap and clip both of its end tips. */
  const connect = async (slot) => {
    await wire(slot);
    await setClip("left", "tip");
    await setClip("right", "tip");
  };
  /** Screen 5: the full pass. Safe wire, both end tips, switch on, cover probed, Check fort extension. */
  const solve = async () => {
    const slot = (await shapes()).indexOf("tips");
    await switchTo(true);
    await connect(slot);
    await probe();
    await check();
    await settle(80);
  };
  const tabTo = async (selector, max = 70) => {
    for (let i = 0; i < max; i += 1) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((s) => !!document.activeElement?.matches(s), selector)) return true;
    }
    return false;
  };
  return { settle, snap, poke, waitScreen, reload, sw, switchTo, clip, setClip, primary, act, target, sample, inspect, wire, probe, check, shapes, pick, sameTick, passS1, toS2Test, testSamples, passS2, passS3, profCheck, passS4, toS2, toS3, toS4, toS5, connect, solve, tabTo };
}

async function runGate(browser, g) {
  const t = new Tally(g.name);
  const started = Date.now();
  let session = null;
  const shotDir = join(OUT, "shots", g.name);
  try {
    session = await openPage(browser, g.opts);
    const { page, errors } = session;
    const d = driver(page, g.opts);
    let n = 0;
    const shot = async (name) => {
      mkdirSync(shotDir, { recursive: true });
      await page.waitForTimeout(g.opts.reduced ? 140 : 380);
      n += 1;
      await page.screenshot({ path: join(shotDir, `${String(n).padStart(2, "0")}-${name}.png`) });
    };
    const work = g.fn({ t, page, d, shot, opts: g.opts, errors });
    let timer;
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`gate timed out after ${g.opts.timeout ?? 240000} ms`)), g.opts.timeout ?? 240000);
    });
    await Promise.race([work, limit]).finally(() => clearTimeout(timer));
    t.ok(errors.length === 0, "no console or page errors", errors.join(" | ").slice(0, 400));
    // The QA route saves nothing and sends nothing: storage as it was after load, no write requests.
    t.ok((await storageSnapshot(page)) === session.storage, "local storage (sound preference aside), session storage and cookies unchanged by the lesson");
    t.none(session.writes, "no write requests to the app");
    if (session.blocked.length) t.note("blockedHosts", [...new Set(session.blocked)]);
  } catch (error) {
    t.ok(false, "gate ran to the end", String(error?.stack ?? error).split("\n").slice(0, 4).join(" / "));
    if (session) {
      mkdirSync(shotDir, { recursive: true });
      await session.page.screenshot({ path: join(shotDir, "error.png") }).catch(() => {});
    }
  } finally {
    await session?.ctx.close().catch(() => {});
  }
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  mkdirSync(join(OUT, "logs"), { recursive: true });
  mkdirSync(join(OUT, "records"), { recursive: true });
  writeFileSync(join(OUT, "logs", `${g.name}.txt`), `${t.lines.join("\n")}\n${t.fails ? `${t.fails} FAIL` : "ALL PASS"} (${t.passes} pass, ${secs} s)\n`);
  writeFileSync(join(OUT, "records", `${g.name}.json`), `${JSON.stringify(t.record, null, 2)}\n`);
  return { name: g.name, passes: t.passes, fails: t.fails, secs: Number(secs), failed: t.lines.filter((l) => l.startsWith("FAIL")) };
}

// ── In-page measurements ──────────────────────────────────────────────────────

/**
 * Stage geometry as rendered: every control's centre, edges and corners hit itself, no two controls come within 8 px
 * of each other, no label box sits on a control, another label or the bulb glass, nothing clips inside a cell, and
 * everything is inside the viewport.
 */
function geoProbe(page) {
  return page.evaluate(() => {
    const name = (el) => [el.dataset.control ?? "hit", el.dataset.clip ?? el.dataset.to ?? el.dataset.sample ?? el.dataset.layer ?? el.dataset.slot].filter((x) => x !== undefined).join(":");
    const hits = [...document.querySelectorAll(".il-stage .il-hit")].map((el) => ({ el, r: el.getBoundingClientRect(), name: name(el) }));
    const callouts = [...document.querySelectorAll("svg.il-art .il-callout > rect")].map((el) => ({ r: el.getBoundingClientRect(), name: `label "${el.parentNode.textContent.slice(0, 24)}"` }));
    const glassEl = document.querySelector("svg.il-art .il5-glass");
    const glass = glassEl ? [{ r: glassEl.getBoundingClientRect(), name: "bulb glass" }] : [];
    const cut = (a, b, pad = 0) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 - pad && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5 - pad;

    const misses = [];
    for (const { el, r, name: n } of hits) {
      const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      const k = Math.max(3, rad * 0.3 + 2);
      const pts = [[r.left + 2, r.top + r.height / 2], [r.right - 2, r.top + r.height / 2], [r.left + r.width / 2, r.top + 2], [r.left + r.width / 2, r.bottom - 2], [r.left + k, r.top + k], [r.right - k, r.top + k], [r.left + k, r.bottom - k], [r.right - k, r.bottom - k], [r.left + r.width / 2, r.top + r.height / 2]];
      for (const [x, y] of pts) {
        const got = document.elementFromPoint(x, y)?.closest(".il-hit");
        if (got !== el) misses.push(`${n}@${x.toFixed(0)},${y.toFixed(0)}`);
      }
    }
    const overlaps = [];
    const tight = [];
    for (let i = 0; i < hits.length; i += 1)
      for (let j = i + 1; j < hits.length; j += 1) {
        if (cut(hits[i].r, hits[j].r)) overlaps.push(`${hits[i].name} x ${hits[j].name}`);
        else if (cut(hits[i].r, hits[j].r, 7.5)) tight.push(`${hits[i].name} ~ ${hits[j].name}`);
      }
    const labelHits = [];
    for (const c of callouts) {
      for (const o of [...hits, ...glass]) if (cut(c.r, o.r)) labelHits.push(`${c.name} x ${o.name}`);
      for (const o of callouts) if (o !== c && cut(c.r, o.r) && c.name < o.name) labelHits.push(`${c.name} x ${o.name}`);
    }
    const outside = [...hits, ...callouts, ...glass].filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map((o) => o.name);
    const clipped = [...document.querySelectorAll(".iw5-cell")].filter((el) => el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1).map((el) => `${name(el)} ${el.scrollWidth}x${el.scrollHeight} in ${el.clientWidth}x${el.clientHeight}`);
    let minLabel = { px: Infinity, text: "" };
    for (const tEl of document.querySelectorAll("svg.il-art text")) {
      if (!tEl.textContent.trim()) continue;
      const m = tEl.getScreenCTM();
      if (!m) continue;
      const px = parseFloat(getComputedStyle(tEl).fontSize) * Math.hypot(m.a, m.b);
      if (px < minLabel.px) minLabel = { px: +px.toFixed(2), text: tEl.textContent.trim().slice(0, 30) };
    }
    let minCell = { px: Infinity, text: "" };
    for (const el of document.querySelectorAll(".iw5-cell-name, .iw5-cell-status > span")) {
      const px = parseFloat(getComputedStyle(el).fontSize);
      if (px < minCell.px) minCell = { px, text: el.textContent.trim().slice(0, 30) };
    }
    const side = (list) => (list.length ? +Math.min(...list.map(({ r }) => Math.min(r.width, r.height))).toFixed(1) : null);
    return {
      controls: hits.length,
      minHit: side(hits.filter((h) => h.el.dataset.control !== "switch")),
      minSwitch: side(hits.filter((h) => h.el.dataset.control === "switch")),
      borders: [...new Set(hits.map((h) => getComputedStyle(h.el).borderTopStyle))],
      misses,
      overlaps,
      tight,
      labelHits,
      outside,
      clipped,
      minLabel,
      minCell,
      scale: document.querySelector(".il-stage")?.dataset.scale,
    };
  });
}

/**
 * The cover probe control as rendered: it wraps the whole tester housing (cell end and lamp included), measures
 * 120 x 46 stage units (never under 44 px), stays clear of the Screen 4 close-up and the Screen 5 rack above it
 * (11.6 px) and of both clip controls (12 px), and no part of the tester art crosses its border.
 */
async function probeTargetChecks(t, page, where) {
  const m = await page.evaluate(() => {
    const box = (el) => {
      const r = el?.getBoundingClientRect();
      return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height } : null;
    };
    const q = (sel) => document.querySelector(sel);
    const btn = box(q('[data-control="probe"]'));
    if (!btn) return null;
    const scale = q("svg.il-art").getBoundingClientRect().width / 880;
    const gap = (a, b) => Math.max(Math.max(a.left, b.left) - Math.min(a.right, b.right), Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));
    const side = box(q(".iw5-sideview > rect"));
    return {
      btn,
      scale,
      housing: box(q('.iw5-probe [data-probe-housing="true"]')),
      lamp: box(q(".iw5-probe .iw5-minilamp")),
      cell: [...document.querySelectorAll(".iw5-probe text")].map(box),
      boots: [...document.querySelectorAll(".iw5-probe [data-boot]")].map((e) => ({ boot: e.dataset.boot, x: e.getBoundingClientRect().left })),
      plusCapX: q('.iw5-probe [data-cell-text="plus"]')?.getBoundingClientRect().left ?? null,
      minusX: q('.iw5-probe [data-cell-text="minus"]')?.getBoundingClientRect().left ?? null,
      side: side ? gap(btn, side) : null,
      rack: [...document.querySelectorAll('[data-control="rack"]')].map((e) => gap(btn, box(e))),
      clips: [...document.querySelectorAll('[data-control="clip"]')].map((e) => ({ clip: e.dataset.clip, pos: e.dataset.pos, gap: gap(btn, box(e)) })),
      border: getComputedStyle(q('[data-control="probe"]')).borderTopStyle,
    };
  });
  if (!m) return;
  const inside = (o, pad = 0) => !!o && o.left >= m.btn.left - pad && o.right <= m.btn.right + pad && o.top >= m.btn.top - pad && o.bottom <= m.btn.bottom + pad;
  t.ok(inside(m.housing, 0.5), `${where}: the probe control contains the whole tester housing`, JSON.stringify([m.btn, m.housing]));
  t.ok(inside(m.lamp, 0.5) && m.cell.every((c) => inside(c, 0.5)), `${where}: the tester lamp (rays included) and its cell marks sit inside the control, never across its border`, JSON.stringify([m.btn, m.lamp]));
  t.ok(Math.abs(m.btn.w / m.scale - 120) <= 1.5 && m.btn.h >= 43.9 && m.btn.h / m.scale >= 45.5, `${where}: the probe control is 120 x 46 stage units and at least 44 px tall`, `${(m.btn.w / m.scale).toFixed(1)} x ${(m.btn.h / m.scale).toFixed(1)} units, ${m.btn.w.toFixed(1)} x ${m.btn.h.toFixed(1)} px`);
  // From 1024 wide up (stage scale 0.69 or more) the tester keeps the clearances measured there: 11.6 px above, 12 px to
  // the clips. On the smallest desktop window (960 wide) every 44 px target is taller in stage units, so the floor is
  // the 8 px clearance every pair of controls keeps.
  const [above, toClips] = m.scale >= 0.69 ? [11.5, 11.9] : [8, 8];
  const [aboveName, clipsName] = m.scale >= 0.69 ? ["11.6", "12"] : ["8", "8"];
  if (m.side !== null) t.ok(m.side >= above, `${where}: the probe control is at least ${aboveName} px below the close-up panel and never touches it`, `${m.side.toFixed(1)} px`);
  if (m.rack.length) t.ok(Math.min(...m.rack) >= above, `${where}: the probe control is at least ${aboveName} px below the rack`, `${Math.min(...m.rack).toFixed(1)} px`);
  t.ok(m.clips.every((c) => c.gap >= toClips), `${where}: the probe control is at least ${clipsName} px clear of both clip controls`, JSON.stringify(m.clips));
  t.ok(m.border === "solid" || m.border === "dashed", `${where}: the probe control shows button chrome`, m.border);
  const plusBoot = m.boots.find((b) => b.boot === "plus");
  const minusBoot = m.boots.find((b) => b.boot === "minus");
  t.ok(!!plusBoot && !!minusBoot && m.plusCapX !== null && plusBoot.x > minusBoot.x === m.plusCapX > m.minusX, `${where}: the amber boot is on the side of the cell's + cap, the slate boot on its minus side`, JSON.stringify([m.boots, m.plusCapX, m.minusX]));
}

/** The next-lesson teaser's rays: five, each on a line through the centre of the lit dome, fanned over its top. */
async function teaserRayChecks(t, page, where) {
  const m = await page.evaluate(() => {
    const lit = document.querySelector('.iw5-teaser [data-teaser="lit"]');
    const dome = lit?.querySelector(".iw5-led-dome")?.getBoundingClientRect();
    const sleeve = lit?.querySelector(".iw5-sleeve-module")?.getBoundingClientRect();
    if (!dome || !sleeve) return null;
    // The dome's own centre: its flat back is 8 units behind the arc's centre, in a 15-unit-wide path.
    const cx = dome.left + (dome.width * 8) / 15;
    const cy = dome.top + dome.height / 2;
    const rays = [...lit.querySelectorAll(".iw5-led-ray")].map((el) => {
      const r = el.getBoundingClientRect();
      const [x1, y1, x2, y2] = ["x1", "y1", "x2", "y2"].map((k) => el[k].baseVal.value);
      const ctm = el.getScreenCTM();
      const pt = (x, y) => ({ x: ctm.a * x + ctm.c * y + ctm.e, y: ctm.b * x + ctm.d * y + ctm.f });
      const a = pt(x1, y1);
      const b = pt(x2, y2);
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      // Distance from the dome centre to the ray's line, and the ray's angle seen from the centre.
      const off = Math.abs((b.x - a.x) * (a.y - cy) - (a.x - cx) * (b.y - a.y)) / len;
      return { off, deg: Math.round((Math.atan2((a.y + b.y) / 2 - cy, (a.x + b.x) / 2 - cx) * 180) / Math.PI), outward: Math.hypot(b.x - cx, b.y - cy) > Math.hypot(a.x - cx, a.y - cy), bottom: r.bottom };
    });
    return { rays, scale: dome.width / 15, darkRays: document.querySelectorAll('.iw5-teaser [data-teaser="dark"] .iw5-led-ray').length };
  });
  if (!t.ok(!!m, `${where}: the teaser's lit dome is drawn`)) return;
  t.eq([m.rays.length, m.darkRays], [5, 0], `${where}: five rays on the lit still, none on the dark one`);
  t.ok(m.rays.every((r) => r.off <= 1.2 * m.scale && r.outward), `${where}: every ray points straight out from the centre of the dome`, JSON.stringify(m.rays));
  t.eq(m.rays.map((r) => r.deg).sort((a, b) => a - b), [-150, -120, -90, -60, -30], `${where}: the rays fan evenly over the top of the dome`);
}

/** The magnified side views. Screen 1 lens: a close-up of the right end only, so the jacket runs unbroken out of the
 * left edge (no bare stub, no collar there) and one collar marks where the right tip steps out. Screen 4 mat: the
 * whole wire, both tips bare, two collars. */
async function sideViewChecks(t, page, where, view) {
  const m = await page.evaluate((view) => {
    const el = document.querySelector(`.iw5-sideview[data-view="${view}"]`);
    if (!el) return null;
    const frame = el.querySelector(":scope > rect").getBoundingClientRect();
    const scale = frame.width / el.querySelector(":scope > rect").width.baseVal.value;
    const rect = (e) => {
      const r = e.getBoundingClientRect();
      return { left: (r.left - frame.left) / scale, right: (frame.right - r.right) / scale };
    };
    return { walls: [...el.querySelectorAll(".iw5-side-wall")].map(rect), collars: [...el.querySelectorAll(".iw5-side-collar")].map(rect), width: frame.width / scale, jaws: [...el.querySelectorAll(".iw5-jaws")].map((j) => j.dataset.on) };
  }, view);
  if (!t.ok(!!m, `${where}: the ${view} side view is drawn`)) return;
  if (view === "lens") {
    t.ok(m.walls.length === 2 && m.walls.every((w) => w.left <= 0), `${where}: the lens jacket runs unbroken out of the left edge (no bare copper there)`, JSON.stringify(m.walls));
    t.ok(m.walls.every((w) => w.right >= 60), `${where}: the bare right tip still shows in the lens`, JSON.stringify(m.walls));
    t.ok(m.collars.length === 1 && m.collars[0].left > m.width / 2, `${where}: one collar, at the right end of the jacket, none at the left`, JSON.stringify(m.collars));
  } else {
    t.ok(m.walls.length === 2 && m.walls.every((w) => w.left >= 20 && w.right >= 20), `${where}: the Screen 4 close-up keeps both bare tips`, JSON.stringify(m.walls));
    t.eq(m.collars.length, 2, `${where}: the Screen 4 close-up keeps both collars`);
  }
  return m;
}

/** Screen 2 Explain recap rule: both cards (Student Ohmie's guess with its line, your prediction and reason) stay
 * after the pick on a full-width window 800 px or taller; narrower or shorter windows drop them. */
const KEEP_RECAP = ({ width = 1280, height = 640 }) => width > 1100 && height >= 800;
const explainState = (page) =>
  page.evaluate(() => {
    const body = document.querySelector(".il-card-body");
    const vis = (sel) => {
      const el = document.querySelector(sel);
      return !!el && getComputedStyle(el).display !== "none" && el.getBoundingClientRect().height > 1;
    };
    return {
      overflow: Math.round(body.scrollHeight - body.clientHeight),
      scrollTop: Math.round(body.scrollTop),
      toggleTop: document.querySelector(".il-depth-toggle")?.getBoundingClientRect().top ?? null,
      toggleGap: (() => {
        const btn = document.querySelector(".il-depth-toggle");
        const words = btn && [...btn.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
        if (!words) return null;
        const range = document.createRange();
        range.selectNodeContents(words);
        return Math.round((range.getBoundingClientRect().left - btn.querySelector("span").getBoundingClientRect().right) * 10) / 10;
      })(),
      recap: [vis(".il5-step > .il-guess"), vis(".il5-step > .il-guess p"), vis(".il5-step > .il5-echo")],
      stemInTree: !!document.querySelector("#iw5-reconcile-stem") && getComputedStyle(document.querySelector("#iw5-reconcile-stem")).display !== "none",
    };
  });
/** After the reconcile pick: the rail fits closed and with Engineering depth open, the recap follows the window rule
 * and never changes with the toggle, and the toggle does not move when pressed. Leaves depth open. */
async function explainPickedChecks(t, page, d, where, mode) {
  const keep = KEEP_RECAP(mode);
  const closed = await explainState(page);
  t.eq(closed.recap, [keep, keep, keep], `${where}: recap cards ${keep ? "shown with the guess line" : "stepped back"} at ${mode.width ?? 1280} x ${mode.height ?? 640}`);
  t.ok(closed.overflow <= 1 && closed.scrollTop === 0, `${where}: zero rail overflow with Engineering depth closed`, `${closed.overflow} px`);
  t.ok(closed.stemInTree, `${where}: the question line stays in the accessibility tree after the pick`);
  await d.poke(".il-depth-toggle");
  await d.settle(140);
  const open = await explainState(page);
  t.ok(open.overflow <= 1 && open.scrollTop === 0, `${where}: zero rail overflow with Engineering depth open`, `${open.overflow} px`);
  t.eq(open.recap, closed.recap, `${where}: opening Engineering depth leaves the recap as it was`);
  t.ok(closed.toggleGap >= 3 && open.toggleGap >= 3, `${where}: a gap of 3 px or more between the Engineering depth arrow and its words, closed and open`, `closed ${closed.toggleGap} px, open ${open.toggleGap} px`);
  t.ok(Math.abs(open.toggleTop - closed.toggleTop) <= 1, `${where}: the Engineering depth toggle does not move when pressed`, `${(open.toggleTop - closed.toggleTop).toFixed(1)} px`);
  const rs = await railState(page);
  t.ok(rs.buttonsInView && !rs.pageScroll[1], `${where}: Continue stays in view with depth open`, JSON.stringify(rs));
}
/** Before the reconcile pick nothing gives the answer away: not on screen, not in any accessible name, description,
 * tooltip or live text, and the two choices are plain buttons that differ only in their words. */
async function noDisclosureChecks(t, page, where) {
  const m = await page.evaluate(() => {
    const root = document.querySelector(".iw5-root");
    const attrs = [...root.querySelectorAll("*")].flatMap((el) => ["aria-label", "aria-description", "aria-roledescription", "title", "alt", "placeholder"].map((a) => el.getAttribute(a)).filter(Boolean));
    const described = [...root.querySelectorAll("[aria-describedby],[aria-labelledby]")].flatMap((el) => `${el.getAttribute("aria-describedby") ?? ""} ${el.getAttribute("aria-labelledby") ?? ""}`.trim().split(/\s+/)).map((id) => document.getElementById(id)?.textContent ?? "");
    const btns = [...root.querySelectorAll("[data-reconcile]")].map((b) => ({
      tag: b.tagName, cls: b.className, role: b.getAttribute("role"), text: b.textContent.trim(), kids: b.children.length,
      attrs: [...b.attributes].map((a) => a.name).filter((n) => n !== "data-reconcile").sort().join(","),
      style: ["color", "backgroundColor", "borderTopColor", "borderTopStyle", "borderTopWidth", "fontWeight"].map((k) => getComputedStyle(b)[k]).join("|"),
    }));
    return {
      visible: root.innerText.replace(/\s+/g, " "),
      // Everything a screen reader could reach: all text in the tree (hidden helper text and live regions included).
      tree: root.textContent.replace(/\s+/g, " "),
      attrs: [...attrs, ...described].join(" \u2022 "),
      btns,
      rings: root.querySelectorAll(".il-reconcile .il-radio-ring, .il-reconcile input, .il-reconcile [role='radio']").length,
      fits: root.querySelectorAll("[data-fits], .il-evidence, .il-badge, .il-prof, .il-depth-toggle, .il-depth-text").length,
    };
  });
  const secrets = [L("l2.s2.reconcile.explain"), L("l2.s2.eng"), L("l2.s2.badgeFits"), L("l2.s2.badgeCheck")];
  t.lacks(m.visible, secrets, `${where}: nothing on screen gives the answer away before the pick`);
  t.lacks(m.tree, secrets, `${where}: no hidden or live text gives the answer away before the pick`);
  t.lacks(m.attrs, secrets, `${where}: no accessible name, description or tooltip gives the answer away before the pick`);
  t.eq(m.fits, 0, `${where}: no badge, explanation or Engineering depth in the page before the pick`);
  t.eq(m.rings, 0, `${where}: the one-press choices carry no radio ring, radio input or radio role`);
  t.eq([m.btns.length, m.btns.map((b) => b.text), new Set(m.btns.map((b) => [b.tag, b.cls, b.role, b.kids, b.attrs, b.style].join("~"))).size, m.btns[0]?.tag], [2, [L("l2.s2.reconcile.opt0"), L("l2.s2.reconcile.opt1")], 1, "BUTTON"], `${where}: two plain buttons that differ only in their words`);
}

function geoChecks(t, g, where, { forced = false } = {}) {
  t.none(g.misses, `${where}: every control's centre, edges and corners hit itself (${g.controls} controls)`);
  t.none(g.overlaps, `${where}: no two controls overlap`);
  t.none(g.tight, `${where}: at least 8 px between neighbouring controls`);
  t.none(g.labelHits, `${where}: no label box on a control, another label or the bulb glass`);
  t.none(g.outside, `${where}: controls and labels inside the viewport`);
  t.none(g.clipped, `${where}: nothing clipped inside a panel cell`);
  if (g.minHit !== null) t.ok(g.minHit >= 43.9, `${where}: clip, sample, layer, probe and rack targets at least 44 px`, `min ${g.minHit}`);
  if (g.minSwitch !== null) t.ok(g.minSwitch >= 47.9, `${where}: switch target at least 48 px`, `min ${g.minSwitch}`);
  t.ok(g.minLabel.px >= MIN_LABEL_PX, `${where}: smallest art label at least ${MIN_LABEL_PX} px`, `${g.minLabel.px} px "${g.minLabel.text}" at scale ${g.scale}`);
  if (g.minCell.px !== Infinity) t.ok(g.minCell.px >= MIN_LABEL_PX, `${where}: smallest cell text at least ${MIN_LABEL_PX} px`, `${g.minCell.px} px "${g.minCell.text}"`);
  if (forced) t.ok(g.borders.every((b) => b === "solid" || b === "dashed"), `${where}: forced colours draw a border on every control`, g.borders.join(","));
}

function railState(page) {
  return page.evaluate(() => {
    const body = document.querySelector(".il-card-body");
    const buttons = [...document.querySelectorAll(".il-primary button")].map((b) => b.getBoundingClientRect());
    const stage = document.querySelector(".il-stage").getBoundingClientRect();
    const se = document.scrollingElement;
    return {
      overflow: Math.round(body.scrollHeight - body.clientHeight),
      buttonsInView: buttons.every((r) => r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth),
      pageScroll: [Math.max(0, se.scrollWidth - innerWidth), Math.max(0, se.scrollHeight - innerHeight)],
      stageInView: stage.top >= 0 && stage.left >= 0 && stage.bottom <= innerHeight + 0.5 && stage.right <= innerWidth + 0.5,
      chrome: Math.round(document.querySelector(".sio-chrome").getBoundingClientRect().height),
      stage: [Math.round(stage.width), Math.round(stage.height)],
      rail: Math.round(document.querySelector(".sio-rail").getBoundingClientRect().width),
      running: document.getAnimations().filter((a) => a.playState === "running").length,
      endless: document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length,
    };
  });
}

function railTargets(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".sio-chrome a, .sio-chrome button, .sio-rail button, .sio-rail label.il-option")]
      .map((el) => ({ r: el.getBoundingClientRect(), name: (el.getAttribute("aria-label") ?? el.textContent).trim().slice(0, 30) }))
      .filter(({ r }) => r.width > 0 && Math.min(r.width, r.height) < 43.9)
      .map(({ r, name }) => `${name} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`),
  );
}

async function railFits(t, page, where) {
  await page.mouse.move(2, 2);
  const r = await railState(page);
  t.ok(r.overflow <= 1 && r.buttonsInView && !r.pageScroll[0] && !r.pageScroll[1] && r.stageInView, `${where}: the rail fits without scrolling and the stage is in view`, `overflow ${r.overflow} px, buttons in view ${r.buttonsInView}, page scroll ${r.pageScroll}, stage in view ${r.stageInView}`);
  return r;
}

/**
 * Every text and accessible label inside the lesson is canonical copy (or a number, a mark, or canonical lines joined),
 * and nothing forbidden is on the page: no voltage, units, meters, schematic words or electron badges; the holder and
 * the probe cell say AA, + and minus only.
 */
function copyAudit(page) {
  return page.evaluate(
    ({ values, progress }) => {
      const known = new Set(values);
      const root = document.querySelector(".iw5-root");
      const marks = /^[\s✕🔒︎▸▾✓→○🔇🔊·⚠]+$/u;
      const okText = (s) => known.has(s) || marks.test(s) || /^[1-5]( \/ 5)?$/.test(s) || progress.includes(s);
      const strange = [];
      const said = [];
      for (const el of root.querySelectorAll("*")) {
        if (el.tagName === "STYLE" || el.tagName === "SCRIPT") continue;
        const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\s+/g, " ").trim();
        if (own) said.push(own);
        const inLive = !!el.closest('[data-live="true"]');
        if (own && !inLive && !okText(own)) strange.push(`text "${own.slice(0, 80)}"`);
        for (const attr of ["aria-label", "aria-description", "title", "alt", "placeholder"]) {
          const v = el.getAttribute(attr);
          if (!v) continue;
          said.push(v);
          if (okText(v)) continue;
          const parts = v.split(". ").map((p) => p.replace(/\.$/, ""));
          if (parts.length > 1 && parts.every((p) => known.has(p) || known.has(`${p}.`))) continue;
          strange.push(`${attr} "${v.slice(0, 80)}"`);
        }
      }
      const rules = [/\d(\.\d)?\s*V\b/, /Ω/, /\bohms?\b/i, /\bmA\b/, /\d\s*(A|amps?)\b/i, /\bamps?\b|\bamperes?\b/i, /volt/i, /\b(ammeter|voltmeter|multimeter|meter)s?\b/i, /schematic/i, /e⁻/, /\bresist(ance|or)s?\b/i, /\bwatts?\b/i];
      const forbidden = [];
      for (const s of said) for (const rule of rules) if (rule.test(s) && !/^AA$/.test(s)) forbidden.push(`${rule} in "${s.slice(0, 60)}"`);
      const banned = root.querySelectorAll('[class*="electron"], input[type="range"], [role="slider"], [role="meter"], meter, [class*="slider"], [class*="meter"], video, canvas').length;
      const portraits = [...root.querySelectorAll("img")].map((img) => ({ src: new URL(img.src).pathname, alt: img.getAttribute("alt"), w: Math.round(img.getBoundingClientRect().width / (parseFloat(document.querySelector(".iw5-root").style.zoom) || 1)), h: Math.round(img.getBoundingClientRect().height / (parseFloat(document.querySelector(".iw5-root").style.zoom) || 1)), rail: !!img.closest(".sio-rail"), stage: !!img.closest(".il-stage"), prof: !!img.closest(".il-prof-head") }));
      const cellText = (sel) => [...root.querySelectorAll(sel)].map((e) => e.textContent.trim()).sort();
      return { strange: [...new Set(strange)], forbidden: [...new Set(forbidden)], banned, portraits, holder: cellText(".iw5-holder text"), probeCell: cellText(".iw5-probe text") };
    },
    { values: KNOWN, progress: [1, 2, 3, 4, 5].map(SCREEN_OF) },
  );
}

const HOLDER_TEXT = [L("l2.canvas.cellGlyph"), L("l2.canvas.cellGlyph"), L("l2.canvas.symbolPlus"), L("l2.canvas.symbolPlus"), L("l2.canvas.symbolMinus"), L("l2.canvas.symbolMinus")].sort();
const PROBE_CELL_TEXT = [L("l2.canvas.cellGlyph"), L("l2.canvas.symbolPlus"), L("l2.canvas.symbolMinus")].sort();

async function copyChecks(t, page, where) {
  const c = await copyAudit(page);
  t.none(c.strange, `${where}: every text and label is canonical copy`);
  t.none(c.forbidden, `${where}: no voltage, unit, meter or schematic wording`);
  t.eq(c.banned, 0, `${where}: no meter, slider, electron badge, video or canvas`);
  t.eq(c.holder, HOLDER_TEXT, `${where}: the holder says AA, + and minus only`);
  // Professor Ohmie's art: the verified Instant Loop export, right rail only, decorative, 36 to 40 px.
  const prof = c.portraits.filter((p) => p.prof);
  t.none(
    c.portraits.filter((p) => p.alt !== "" || !p.rail || p.stage).map((p) => `${p.src} alt=${JSON.stringify(p.alt)} rail=${p.rail}`),
    `${where}: portraits are decorative (empty alt) and only in the right rail`,
  );
  t.none(
    prof.filter((p) => !/^\/lesson\/instant-loop\/professor-ohmie-(72|80|120)\.png$/.test(p.src) || p.w < 36 || p.w > 40 || p.h < 36 || p.h > 40).map((p) => `${p.src} ${p.w}x${p.h}`),
    `${where}: Professor Ohmie's portrait is the Instant Loop export at 36 to 40 px`,
  );
  if (c.probeCell.length) t.eq(c.probeCell, PROBE_CELL_TEXT, `${where}: the probe cell says AA, + and minus only`);
}

/** Screen 5 cue leak probe: the rack cells and the two clips are the same apart from position, label and drawn shape. */
function cueProbe(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".iw5-root");
    const cells = [...document.querySelectorAll('[data-control="rack"]')];
    const clips = [...document.querySelectorAll('[data-control="clip"]')];
    const skip = new Set(["data-slot", "data-shape", "aria-label", "style", "data-clip", "aria-describedby"]);
    const sig = (el) => [...el.attributes].filter((a) => !skip.has(a.name)).map((a) => `${a.name}=${a.value}`).sort().join("|");
    const css = (el) => {
      const s = getComputedStyle(el);
      return [s.borderTopWidth, s.borderTopStyle, s.borderTopColor, s.backgroundColor, s.boxShadow, s.opacity, s.outlineStyle, s.cursor, s.color, s.borderRadius, Math.round(el.getBoundingClientRect().width), Math.round(el.getBoundingClientRect().height)].join("/");
    };
    const stage = document.querySelector(".il-stage");
    const words = /\b(valid|invalid|nonmetal|unstripped|safe|unsafe|correct|incorrect|wrong|right answer|fault|bad|good|answer|target|winner)\b/i;
    const leaks = [];
    for (const el of stage.querySelectorAll("*")) {
      for (const a of el.attributes) {
        if (a.name === "d" || a.name === "points" || a.name === "transform" || a.name === "style") continue;
        if (words.test(a.value)) leaks.push(`${el.tagName.toLowerCase()} ${a.name}="${a.value.slice(0, 50)}"`);
      }
    }
    const ringColours = [...stage.querySelectorAll("svg *")].filter((el) => /2EA8E6/i.test(el.getAttribute("stroke") ?? "") || /2EA8E6/i.test(el.getAttribute("fill") ?? "")).length;
    return {
      cellSigs: [...new Set(cells.map(sig))],
      cellCss: [...new Set(cells.map(css))],
      cellClasses: [...new Set(cells.map((c) => c.className))],
      clipSigs: [...new Set(clips.map(sig))],
      clipCss: [...new Set(clips.map(css))],
      labels: cells.map((c) => c.getAttribute("aria-label")),
      names: cells.map((c) => c.querySelector(".iw5-cell-name").textContent.trim()),
      leaks: [...new Set(leaks)],
      ringColours,
      professor: root.querySelectorAll(".il-prof, .il-prof-text, .il5-prof-steps, .iw5-prof-end").length,
      target: root.querySelectorAll(".iw5-target").length,
      hint: root.querySelectorAll("[data-hint]").length,
      caution: root.querySelectorAll(".iw5-caution").length,
    };
  });
}

/** Entry state of Screen 5 (or a fresh deal): four cables and nothing that says which one is the safe extension. */
async function checkNoCue(t, page, d, where) {
  const s = await d.snap();
  const c = await cueProbe(page);
  t.eq([s.rack.length, s.rack.map((r) => r.slot), s.rack.map((r) => r.name)], [4, [0, 1, 2, 3], WIRES], `${where}: four cables named Wire A to Wire D, in order`);
  t.eq([...s.rack.map((r) => r.shape)].sort().map((x) => x.replace(/-(left|right)$/, "")), ["covered", "pale-tips", "strand", "tips"], `${where}: one insulated copper wire, one covered tip, one bare strand, one pale-tipped cable`);
  t.eq(c.labels, s.rack.map((r) => fill(L(GEOM[r.shape]), { wire: WIRES[r.slot] })), `${where}: each cable's label is Leo's observable geometry line for what is drawn`);
  t.eq([c.cellSigs.length, c.cellCss.length, c.cellClasses.length], [1, 1, 1], `${where}: the four rack cells share one set of attributes, one class list and one computed style`);
  t.eq([c.clipSigs.length, c.clipCss.length], [1, 1], `${where}: both clip controls look the same`);
  t.none(c.leaks, `${where}: no verdict word in any stage attribute`);
  t.eq([c.professor, c.target, c.ringColours, c.hint, c.caution], [0, 0, 0, 0, 0], `${where}: no Professor, no target ring, no #2EA8E6, no hint, no caution mark`);
  t.eq([s.rack.some((r) => r.on), s.gapWire, s.clips.left.pos, s.clips.right.pos], [false, null, "open", "open"], `${where}: no cable in the gap, both clips off`);
  t.eq([s.clips.left.locked, s.clips.right.locked, s.probe.locked, s.primary.ready], [true, true, true, false], `${where}: clips, probe and Check wait for a cable`);
  t.eq([s.sw, s.lit, s.bulbLit, s.probeChip, s.observation], [true, false, false, { reading: "none", text: PROBE_TEXT.none }, { check: "none", text: L("l2.s5.neutralInitial") }], `${where}: switch on, lamp dark, cover not tested, neutral opening line`);
  t.lacks(s.rail, [...XP_WORDS, L("l2.char.professor")], `${where}: no XP and no Professor in the rail`);
  // Hover: the same change on every cell.
  const hover = [];
  for (let i = 0; i < 4; i += 1) {
    const box = await page.locator(`[data-control="rack"][data-slot="${i}"]`).boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await d.settle(60);
    hover.push(await page.evaluate((i) => {
      const s = getComputedStyle(document.querySelector(`[data-control="rack"][data-slot="${i}"]`));
      return [s.backgroundColor, s.borderTopColor, s.boxShadow, s.cursor].join("/");
    }, i));
  }
  await page.mouse.move(2, 2);
  t.eq([...new Set(hover)].length, 1, `${where}: hover looks the same on every cable`);
  return s;
}

// ── Gates: Screens 1 to 4 ─────────────────────────────────────────────────────

// Screen 1 says what is true in each of its seven states (clip place x switch, before and after the first light): the
// rail text, the prompt, the picture's name and the live line all name the real cause, a lamp change is announced
// only when the lamp changed, and Continue, once earned, stays open.
gate("s1-seven-states", { reduced: true }, async ({ t, page, d, shot }) => {
  const seen = new Set();
  const stop = async (name, { sw, copper, earned, live }) => {
    const s = await d.snap();
    const lit = sw && copper;
    const text = !sw ? (earned ? (copper ? "afterLitSwitchOffCopper" : "afterLitSwitchOffJacket") : copper ? "textSwitchOffCopper" : "textSwitchOffJacket") : !earned ? "text" : lit ? "afterLit" : "afterLitDark";
    const prompt = lit ? null : sw ? "prompt" : copper ? "promptSwitchOn" : "promptSwitchAndCopper";
    const aria = sw ? (copper ? "sceneAriaLit" : "sceneAriaDark") : copper ? "sceneAriaSwitchOffCopper" : "sceneAriaSwitchOffJacket";
    seen.add(`${sw ? "on" : "off"}/${copper ? "copper" : "jacket"}/${earned ? "after" : "before"}`);
    t.eq([s.sw, s.targets, s.lens, s.lit, s.bulbLit, s.nook], [sw, { jacket: !copper, tip: copper }, copper ? "copper" : "jacket", lit, lit, lit ? "lit" : "dark"], `${name}: the switch, the pressed clip place, the lens, the lamp and the nook agree`);
    t.eq([s.s1Text, s.text, s.prompt], [`l2.s1.${text}`, L(`l2.s1.${text}`), prompt ? L(`l2.s1.${prompt}`) : null], `${name}: the rail names the real cause and what is still missing`);
    t.eq(s.stageLabel, L(`l2.s1.${aria}`), `${name}: the picture's name matches the switch and the clip`);
    if (live) t.eq(s.live, L(`l2.s1.${live}`), `${name}: the live line says what happened, a lamp change only when it changed`);
    t.eq([s.primary.ready, s.lock], [earned, earned ? null : L("l2.s1.lockContinue")], `${name}: Continue is ${earned ? "open (earned, kept)" : "locked"}`);
    await copyChecks(t, page, name);
    return s;
  };
  await stop("entry, on plastic", { sw: true, copper: false, earned: false });
  await d.sw();
  await stop("switch off on plastic", { sw: false, copper: false, earned: false, live: "liveSwitchOffJacket" });
  await shot("off-jacket-before");
  await d.target("tip");
  await stop("clip to copper, switch off", { sw: false, copper: true, earned: false, live: "liveCopperSwitchOff" });
  await shot("off-copper-before");
  await d.primary();
  t.eq((await d.snap()).screen, "s1", "a press on locked Continue does nothing with the clip on copper and the switch off");
  await d.target("jacket");
  await stop("clip back to plastic, switch off", { sw: false, copper: false, earned: false, live: "liveJacketSwitchOff" });
  await d.sw();
  await stop("switch on, on plastic", { sw: true, copper: false, earned: false, live: "liveSwitchOnJacket" });
  await d.sw();
  await d.target("tip");
  await d.sw();
  await stop("switch on with the clip on copper: first light", { sw: true, copper: true, earned: true, live: "sceneAriaLit" });
  await d.sw();
  await stop("switch off on copper, after the light", { sw: false, copper: true, earned: true, live: "liveSwitchOff" });
  await shot("off-copper-after");
  await d.target("jacket");
  await stop("clip to plastic, switch off, after the light", { sw: false, copper: false, earned: true, live: "liveJacketSwitchOff" });
  await shot("off-jacket-after");
  await d.sw();
  await stop("switch on, on plastic, after the light", { sw: true, copper: false, earned: true, live: "liveSwitchOnJacket" });
  await d.target("tip");
  await stop("clip to copper, switch on", { sw: true, copper: true, earned: true, live: "liveCopperLit" });
  await d.target("jacket");
  await stop("clip to plastic, switch on", { sw: true, copper: false, earned: true, live: "liveJacketDark" });
  await d.sw();
  await stop("switch off on plastic, after the light", { sw: false, copper: false, earned: true, live: "liveSwitchOffJacket" });
  await d.target("tip");
  await stop("clip to copper, switch off, after the light", { sw: false, copper: true, earned: true, live: "liveCopperSwitchOff" });
  t.eq([...seen].sort(), ["off/copper/after", "off/copper/before", "off/jacket/after", "off/jacket/before", "on/copper/after", "on/jacket/after", "on/jacket/before"], "all seven Screen 1 states were reached");
  await d.primary();
  await d.waitScreen("s2");
  t.eq((await d.snap()).screen, "s2", "the earned Continue still opens Screen 2 with the switch off");
});

gate("s1-no-credit", {}, async ({ t, page, d, shot }) => {
  let s = await d.snap();
  t.eq([s.screen, s.sw, s.lit, s.bulbLit, s.targets, s.lens, s.nook], ["s1", true, false, false, { jacket: true, tip: false }, "jacket", "dark"], "Screen 1 starts with the switch on, the extension clip on the plastic jacket, the lamp and the nook dark");
  t.eq([s.primary, s.lock, s.text, s.prompt], [{ label: L("l2.runner.continue"), ready: false, action: "primary" }, L("l2.s1.lockContinue"), L("l2.s1.text"), L("l2.s1.prompt")], "Continue is locked with its lock line");
  t.eq([s.stageLabel, s.swLabel, s.h1, s.heading], [L("l2.s1.sceneAriaDark"), L("l2.s1.switchAria"), [L("l2.meta.title")], SCREEN_OF(1)], "scene, switch, title and progress labels");
  t.eq(Object.keys(s.clips), [], "Screen 1 offers two clip places, no free clip control");
  await copyChecks(t, page, "s1 entry");
  await shot("s1-entry");
  await d.primary();
  t.eq((await d.snap()).screen, "s1", "a press on locked Continue does nothing");
  // Clip on copper while the switch is off: never lit, never credited.
  await d.sw();
  s = await d.snap();
  t.eq([s.sw, s.lit, s.live, s.prompt], [false, false, L("l2.s1.liveSwitchOffJacket"), L("l2.s1.promptSwitchAndCopper")], "switch off on plastic: lamp stays dark, the prompt asks for the switch and bare copper");
  await d.target("tip");
  s = await d.snap();
  t.eq([s.targets, s.lit, s.bulbLit, s.lens, s.primary.ready, s.live, s.s1Text], [{ jacket: false, tip: true }, false, false, "copper", false, L("l2.s1.liveCopperSwitchOff"), "l2.s1.textSwitchOffCopper"], "clip on bare copper with the switch off: dark, Continue still locked");
  await d.target("jacket");
  await d.sw();
  s = await d.snap();
  t.eq([s.sw, s.lit, s.primary.ready, s.live], [true, false, false, L("l2.s1.liveSwitchOnJacket")], "switch on with the clip on plastic: dark, Continue still locked");
  await d.primary();
  t.eq((await d.snap()).screen, "s1", "still Screen 1");
  // The real thing.
  await d.target("tip");
  s = await d.snap();
  t.eq([s.lit, s.bulbLit, s.lens, s.nook, s.primary.ready, s.lock, s.live, s.s1Text, s.stageLabel], [true, true, "copper", "lit", true, null, L("l2.s1.liveCopperLit"), "l2.s1.afterLit", L("l2.s1.sceneAriaLit")], "clip on bare copper with the switch on: lamp and nook lit, Continue opens");
  await shot("s1-lit");
  // Free exploration after: the latch holds.
  await d.target("jacket");
  s = await d.snap();
  t.eq([s.lit, s.nook, s.primary.ready, s.live, s.s1Text], [false, "dark", true, L("l2.s1.liveJacketDark"), "l2.s1.afterLitDark"], "back on plastic: dark again, Continue stays open");
  await d.sw();
  await d.target("tip");
  s = await d.snap();
  t.eq([s.lit, s.primary.ready], [false, true], "switch off on copper after the lit moment: dark, Continue stays open");
  await d.primary();
  await d.waitScreen("s2");
  s = await d.snap();
  t.eq([s.screen, s.sw, s.live], ["s2", false, L("l2.s2.entryLive")], "Continue opens Screen 2 with the switch as it was left");
});

gate("s2-no-credit", {}, async ({ t, page, d, shot }) => {
  await d.toS2();
  let s = await d.snap();
  t.eq([s.step, s.primary, s.lock, s.lockedChip, s.guessChip], ["predict", { label: L("l2.runner.nextStep"), ready: false, action: "primary" }, L("l2.s2.lockPredict"), true, L("l2.s2.studentChipUntested")], "Predict: Next locked, controls locked, Student Ohmie's guess untested");
  t.eq([s.samples.map((x) => x.id), s.samples.every((x) => x.locked), s.swLocked, s.depthLocked, s.prof], [Object.keys(SAMPLES), true, true, true, null], "four samples and the switch are locked, depth locked, no Professor");
  await shot("s2-predict");
  await d.primary();
  await d.sample("foil");
  await d.sw();
  s = await d.snap();
  t.eq([s.step, s.gapSample, s.sw, s.samples.map((x) => x.tested)], ["predict", null, true, ["no", "no", "no", "no"]], "locked Next, a locked sample and the locked switch do nothing");
  // Arrow keys move the pick and never commit.
  await page.locator('input[name="iw5-predict"]').first().focus();
  await page.keyboard.press("Space");
  for (let i = 0; i < 5; i += 1) await page.keyboard.press("ArrowDown");
  await d.settle();
  s = await d.snap();
  t.eq([s.step, s.radios.filter(Boolean).length, s.primary.ready], ["predict", 1, true], "arrow keys change the prediction and never commit it");
  await page.keyboard.press("Enter");
  await d.settle();
  t.eq((await d.snap()).step, "predict", "Enter on a radio does not commit");
  await d.pick("predict", 3);
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary, s.lock, s.rail.includes(L("l2.s2.predict.opt3"))], ["why", { label: L("l2.s2.commitTest"), ready: false, action: "primary" }, L("l2.s2.lockWhy"), true], "Why?: Test the samples locked until a reason is picked; uncertainty is a prediction");
  await d.primary();
  await d.sample("wood");
  t.eq([(await d.snap()).step, (await d.snap()).gapSample], ["why", null], "no way past Why? without a reason");
  await page.locator('input[name="iw5-why"]').first().focus();
  await page.keyboard.press("Space");
  for (let i = 0; i < 3; i += 1) await page.keyboard.press("ArrowDown");
  await d.settle();
  t.eq((await d.snap()).step, "why", "arrow keys never commit the reason");
  await shot("s2-why");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.lockedChip, s.samples.some((x) => x.locked), s.swLocked, s.primary.ready, s.lock, s.prompt], ["test", false, false, false, false, L("l2.s2.test.lockContinue"), L("l2.s2.test.prompt")], "Test: samples and switch unlock, Next locked until all four are tested");
  // Samples placed with the switch off are not tests.
  await d.sw();
  for (const id of Object.keys(SAMPLES)) {
    await d.sample(id);
    s = await d.snap();
    t.eq([s.gapSample, s.lit, s.live], [id, false, fill(L("l2.s2.liveSampleSwitchOff"), { sample: SAMPLES[id] })], `switch off: ${id} lies in the gap, lamp off, not a test`);
  }
  s = await d.snap();
  t.eq([s.samples.map((x) => x.tested), s.samples.map((x) => x.status), s.nudge, s.prompt, s.primary.ready], [["no", "no", "no", "no"], Array(4).fill(L("l2.s2.sampleUntested")), L("l2.s2.test.nudgeSwitchOn"), L("l2.s2.test.promptSwitchOn"), false], "four samples placed with the switch off: none tested, the nudge asks for the switch");
  await shot("s2-switch-off");
  await d.primary();
  t.eq((await d.snap()).step, "test", "Next stays locked");
  // Under power.
  await d.sw();
  s = await d.snap();
  t.eq([s.samples.map((x) => x.tested), s.nudge], [["no", "no", "no", "dark"], null], "switch on: only the sample now in the gap is tested");
  for (const id of ["foil", "clip", "wood"]) {
    await d.sample(id);
    s = await d.snap();
    t.eq([s.lit, s.bulbLit, s.live], [SAMPLE_LIT[id], SAMPLE_LIT[id], fill(L(SAMPLE_LIT[id] ? "l2.s2.liveSampleLit" : "l2.s2.liveSampleDark"), { sample: SAMPLES[id] })], `${id} across the gap with the switch on: lamp ${SAMPLE_LIT[id] ? "lit" : "dark"}`);
    if (id !== "wood") t.eq(s.primary.ready, false, `Next locked after ${id}`);
  }
  s = await d.snap();
  t.eq([s.samples.map((x) => x.tested), s.samples.map((x) => x.stamp), s.samples.map((x) => x.status)], [["lit", "lit", "dark", "dark"], ["lit", "lit", "dark", "dark"], [L("l2.s2.sampleTestedLit"), L("l2.s2.sampleTestedLit"), L("l2.s2.sampleTestedDark"), L("l2.s2.sampleTestedDark")]], "tested stamps: rayed bulb for foil and steel, plain bulb for wood and rubber");
  t.eq([s.primary.ready, s.promptDone, s.depthLocked, s.prof], [true, "true", true, null], "all four tested: Next opens; depth and Professor still closed");
  await shot("s2-tested");
  await copyChecks(t, page, "s2 test");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary, s.lock, s.reconcileBtns, s.prof, s.depthLocked, s.guessChip, s.pair], ["explain", { label: L("l2.runner.continue"), ready: false, action: "primary" }, L("l2.s2.lockReconcile"), 2, null, true, L("l2.s2.studentChipDidNotHold"), "l2.s2.fb.uncertainExplored"], "Explain: Continue, Professor and depth wait for the one pick");
  await d.primary();
  t.eq((await d.snap()).screen, "s2", "locked Continue does nothing");
  await d.poke('[data-reconcile="1"]');
  s = await d.snap();
  t.eq([s.reconcileBtns, s.evidence, s.prof, s.depthToggle, s.primary.ready], [0, [{ picked: false, fits: true, badge: L("l2.s2.badgeFits") }, { picked: true, fits: false, badge: L("l2.s2.badgeCheck") }], L("l2.s2.reconcile.explain"), true, true], "the other pick still opens Professor, depth and Continue, with both badges shown");
  t.ok(s.focus !== "body", "focus stays in the lesson after the pick", s.focus);
  await d.poke(".il-depth-toggle");
  t.eq((await d.snap()).depthText, L("l2.s2.eng"), "Engineering depth opens");
  await shot("s2-explained");
  await d.primary();
  await d.waitScreen("s3");
});

// All 16 prediction and reason pairs x both reconcile picks, at every window size the recap rule turns on.
const PAIR_MODES = [
  { name: "", width: 1280, height: 640 },
  { name: "-1280x681", width: 1280, height: 681 },
  { name: "-1280x681-forced", width: 1280, height: 681, forced: true },
  { name: "-1280x681-forced-dark", width: 1280, height: 681, forced: true, scheme: "dark" },
  { name: "-1280x700-forced", width: 1280, height: 700, forced: true },
  { name: "-1280x706-forced-dark", width: 1280, height: 706, forced: true, scheme: "dark" },
  { name: "-1280x720", width: 1280, height: 720 },
  { name: "-1366x768", width: 1366, height: 768 },
  { name: "-1280x800", width: 1280, height: 800 },
  { name: "-1280x800-forced", width: 1280, height: 800, forced: true },
  { name: "-1280x970", width: 1280, height: 970 },
  { name: "-1440x900", width: 1440, height: 900 },
];
for (const mode of PAIR_MODES) {
  gate(`s2-pairs${mode.name}`, { ...mode, reduced: true, timeout: 480000 }, async ({ t, page, d, shot }) => {
    const want = (p, w) => (p === 2 ? (w === 1 ? "bothMatched" : w === 3 ? "outcomeUncertainWhy" : "outcomeOnly") : p === 3 ? (w === 1 ? "uncertainWithReason" : "uncertainExplored") : w === 1 ? "reasonOnly" : "neitherMatched");
    const seen = new Set();
    let first = true;
    for (let p = 0; p < 4; p += 1)
      for (let w = 0; w < 4; w += 1)
        for (const r of [0, 1]) {
          if (!first) await d.reload();
          first = false;
          await d.passS1();
          await d.toS2Test({ predict: p, why: w });
          await d.testSamples();
          await d.primary();
          let s = await d.snap();
          const key = `l2.s2.fb.${want(p, w)}`;
          seen.add(key);
          const where = `predict ${p}, why ${w}, pick ${r}`;
          t.eq([s.step, s.pair, s.pairText, s.primary.ready, s.prof], ["explain", key, L(key), false, null], `${where}: ${want(p, w)} line, nothing open yet`);
          await railFits(t, page, `${where} before the pick`);
          await noDisclosureChecks(t, page, where);
          await d.poke(`[data-reconcile="${r}"]`);
          s = await d.snap();
          t.eq([s.prof, s.depthToggle, s.primary.ready, s.evidence.map((e) => e.picked)], [L("l2.s2.reconcile.explain"), true, true, [r === 0, r === 1]], `${where}: explanation, depth and Continue open`);
          await railFits(t, page, `${where} after the pick`);
          await explainPickedChecks(t, page, d, where, mode);
          if (p === 0 && w === 0 && r === 1) await shot("s2-pair-neither");
          if (p === 3 && w === 0 && r === 0) await shot("s2-pair-uncertain-depth-open");
        }
    t.eq(seen.size, 7, "the sixteen pairs use all seven of Leo's lines");
  });
}

// The band above 680 px, where the shared compact rail sizes stop (the lesson keeps them to 719 px, and to 739 px in
// forced colours): every pixel of height from 680 to 745 at four window widths, in normal colours and both forced-colour schemes. The window is resized in place at the Predict and
// Why steps, before the reconcile pick, and after it with Engineering depth closed and open.
const BAND_WIDTHS = [1024, 1280, 1366, 1440];
const BAND_HEIGHTS = Array.from({ length: 66 }, (_, i) => 680 + i);
const BAND_SCHEMES = [
  { name: "normal" },
  { name: "forced", forced: true },
  { name: "forced-dark", forced: true, scheme: "dark" },
];
const bandProbe = (page) =>
  page.evaluate(() => {
    const body = document.querySelector(".il-card-body");
    const br = body.getBoundingClientRect();
    const se = document.scrollingElement;
    const shown = (el) => {
      const r = el.getBoundingClientRect();
      return getComputedStyle(el).display !== "none" && r.width > 1 && r.height > 1;
    };
    const targets = [...document.querySelectorAll(".sio-rail label.il-option, .sio-rail [data-reconcile], .sio-rail .il-depth-toggle, .il-primary button")].filter(shown).map((el) => el.getBoundingClientRect());
    const parts = [...body.querySelectorAll(".il5-step > *, .il-option, [data-reconcile], .il-evidence, .il-prof, .il-depth, .il-depth-text")].filter(shown).map((el) => el.getBoundingClientRect());
    const buttons = [...document.querySelectorAll(".il-primary button")].map((b) => b.getBoundingClientRect());
    return {
      overflow: Math.round(body.scrollHeight - body.clientHeight),
      scrollTop: Math.round(body.scrollTop),
      pageScroll: Math.max(0, se.scrollHeight - innerHeight, se.scrollWidth - innerWidth, Math.round(se.scrollTop)),
      buttonsInView: buttons.length > 0 && buttons.every((r) => r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth),
      clipped: parts.filter((r) => r.bottom > br.bottom + 1 || r.top < br.top - 1 || r.right > br.right + 1 || r.left < br.left - 1).length,
      minTarget: targets.length ? Math.min(...targets.map((r) => Math.min(r.width, r.height))) : null,
      options: [...document.querySelectorAll(".sio-rail label.il-option")].filter(shown).length,
      reconcile: [...document.querySelectorAll(".sio-rail [data-reconcile]")].filter(shown).length,
      toggleTop: document.querySelector(".il-depth-toggle")?.getBoundingClientRect().top ?? null,
      recap: [...document.querySelectorAll(".il5-step > .il-guess, .il5-step > .il5-echo")].filter(shown).length,
    };
  });
for (const scheme of BAND_SCHEMES) {
  gate(`s2-band-${scheme.name}`, { width: 1280, height: 700, forced: !!scheme.forced, scheme: scheme.scheme ?? "light", reduced: true, timeout: 720000 }, async ({ t, page, d, shot }) => {
    /** Resizes through the band and returns one line per window size that breaks a rule. */
    const sweep = async ({ options = 0, reconcile = 0, recap = 0, toggles = null } = {}) => {
      const bad = [];
      const tops = {};
      let count = 0;
      for (const width of BAND_WIDTHS)
        for (const height of BAND_HEIGHTS) {
          await page.setViewportSize({ width, height });
          await d.settle(45);
          const m = await bandProbe(page);
          count += 1;
          const size = `${width}x${height}`;
          tops[size] = m.toggleTop;
          const why = [];
          if (m.overflow > 1) why.push(`rail overflow ${m.overflow} px`);
          if (m.scrollTop !== 0) why.push(`rail scrolled ${m.scrollTop} px`);
          if (m.pageScroll) why.push(`page scrolls ${m.pageScroll} px`);
          if (!m.buttonsInView) why.push("Continue out of view");
          if (m.clipped) why.push(`${m.clipped} parts clipped`);
          if (m.minTarget === null || m.minTarget < 43.9) why.push(`target ${m.minTarget} px`);
          if (m.options !== options) why.push(`${m.options} options, expected ${options}`);
          if (m.reconcile !== reconcile) why.push(`${m.reconcile} reconcile choices, expected ${reconcile}`);
          if (m.recap !== recap) why.push(`${m.recap} recap cards, expected ${recap}`);
          if (toggles && Math.abs(m.toggleTop - toggles[size]) > 1) why.push(`depth toggle moved ${(m.toggleTop - toggles[size]).toFixed(1)} px`);
          if (why.length) bad.push(`${size}: ${why.join(", ")}`);
        }
      await page.setViewportSize({ width: 1280, height: 700 });
      await d.settle(120);
      return { bad, tops, count };
    };
    const pairs = [[1, 2, 1], [2, 1, 0], [3, 0, 0], [2, 2, 0]];
    let first = true;
    for (const [p, w, r] of pairs) {
      if (!first) await d.reload();
      const where = `predict ${p}, why ${w}, pick ${r}`;
      await d.passS1();
      if (first) {
        let b = await sweep({ options: 4, recap: 1 });
        t.none(b.bad, `Predict step: four options of 44 px or more and Student Ohmie's guess, rail fits, at ${b.count} window sizes 680 to 745 px tall`);
        await d.pick("predict", p);
        await d.primary();
        b = await sweep({ options: 4, recap: 1 });
        t.none(b.bad, `Why step: four options of 44 px or more and Student Ohmie's guess, rail fits, at ${b.count} window sizes 680 to 745 px tall`);
        await d.pick("why", w);
        await d.primary();
      } else await d.toS2Test({ predict: p, why: w });
      await d.testSamples();
      await d.primary();
      const s = await d.snap();
      t.eq([s.step, s.primary.ready, s.reconcileBtns], ["explain", false, 2], `${where}: Explain before the pick, both choices shown`);
      const pre = await sweep({ reconcile: 2, recap: 2 });
      t.none(pre.bad, `${where}: before the pick the rail fits with no scroll or clipping, both choices 44 px or more and both recap cards shown, at ${pre.count} window sizes (680 to 745 px tall, 1024 to 1440 wide)`);
      if (first) {
        await page.setViewportSize({ width: 1280, height: 681 });
        await shot("s2-band-681-before-pick");
        await page.setViewportSize({ width: 1280, height: 700 });
        await d.settle(120);
      }
      await d.poke(`[data-reconcile="${r}"]`);
      await d.settle(120);
      const closed = await sweep();
      t.none(closed.bad, `${where}: after the pick, depth closed, the rail fits and the recap cards stay stepped back at ${closed.count} window sizes`);
      await d.poke(".il-depth-toggle");
      await d.settle(140);
      t.eq((await d.snap()).depthText, L("l2.s2.eng"), `${where}: Engineering depth opens`);
      const open = await sweep({ toggles: closed.tops });
      t.none(open.bad, `${where}: after the pick, depth open, the rail fits and the depth toggle sits where it was at ${open.count} window sizes`);
      if (first) {
        await page.setViewportSize({ width: 1280, height: 681 });
        await shot("s2-band-681-depth-open");
        await page.setViewportSize({ width: 1280, height: 700 });
        await d.settle(120);
      }
      first = false;
    }
  });
}

gate("s3-both-layers-both-states", {}, async ({ t, page, d, shot }) => {
  await d.toS3();
  let s = await d.snap();
  t.eq([s.screen, s.sw, s.lit, s.chips, s.caption, s.cutaway, s.primary.ready, s.lock, s.swLabel], ["s3", true, true, { layers: "todo", switch: "todo" }, null, { view: "none", on: true }, false, L("l2.s3.lockContinue"), L("l2.s3.switchAria")], "Screen 3 starts with nothing inspected and Continue locked");
  await shot("s3-entry");
  await d.inspect("copper");
  s = await d.snap();
  t.eq([s.caption, s.cutaway, s.chips, s.primary.ready, s.nudge], [L("l2.s3.copperCaptionOn"), { view: "copper", on: true }, { layers: "todo", switch: "todo" }, false, null], "copper only: its switch-on caption, nothing done");
  await d.sw();
  await d.sw();
  s = await d.snap();
  t.eq([s.chips, s.primary.ready, s.nudge], [{ layers: "todo", switch: "done" }, false, L("l2.s3.nudgeLayers")], "one layer and both switch states: Continue locked, the nudge asks for both layers");
  await d.primary();
  t.eq((await d.snap()).screen, "s3", "locked Continue does nothing");
  await d.inspect("jacket");
  s = await d.snap();
  t.eq([s.caption, s.chips, s.primary.ready, s.prof, s.depthToggle], [L("l2.s3.jacketCaptionOn"), { layers: "done", switch: "done" }, true, L("l2.s3.explain"), true], "second layer: done, Professor and depth open");
  await shot("s3-done");
  await copyChecks(t, page, "s3 done");

  // Layers first, then one switch state at a time.
  await d.reload();
  await d.toS3();
  await d.inspect("jacket");
  await d.inspect("copper");
  s = await d.snap();
  t.eq([s.chips, s.primary.ready, s.nudge, s.prof], [{ layers: "done", switch: "todo" }, false, L("l2.s3.nudgeSwitchBoth"), null], "both layers and no switch press: Continue locked, the nudge asks for off and on");
  await d.sw();
  s = await d.snap();
  t.eq([s.sw, s.lit, s.caption, s.cutaway.on, s.chips.switch, s.primary.ready, s.nudge], [false, false, L("l2.s3.copperCaptionOff"), false, "todo", false, L("l2.s3.nudgeSwitchOn")], "switch off only: Continue locked, the nudge asks for on");
  await d.inspect("jacket");
  t.eq((await d.snap()).caption, L("l2.s3.jacketCaptionOff"), "jacket caption for the switch off");
  await shot("s3-jacket-off");
  await d.sw();
  s = await d.snap();
  t.eq([s.chips, s.primary.ready, s.prof], [{ layers: "done", switch: "done" }, true, L("l2.s3.explain")], "switch back on: done");

  // Arriving with the switch off: only the learner's own flips count.
  await d.reload();
  await d.passS1();
  await d.passS2({ leaveOff: true });
  s = await d.snap();
  t.eq([s.sw, s.chips], [false, { layers: "todo", switch: "todo" }], "Screen 3 entered with the switch off: no switch credit yet");
  await d.inspect("copper");
  await d.inspect("jacket");
  await d.sw();
  s = await d.snap();
  t.eq([s.sw, s.chips.switch, s.primary.ready, s.nudge], [true, "todo", false, L("l2.s3.nudgeSwitchOff")], "one flip on: the off state was never the learner's own, Continue locked");
  await d.sw();
  t.eq((await d.snap()).primary.ready, true, "flip off: both states seen, done");
});

gate("s4-no-credit", {}, async ({ t, page, d, shot }) => {
  await d.toS4();
  let s = await d.snap();
  t.eq([s.screen, s.lockedChip, s.clips.left.locked, s.clips.right.locked, s.swLocked, s.probe.locked, s.primary.ready, s.lock, s.profSteps, s.prof], ["s4", true, true, true, true, true, false, L("l2.s4.lockContinue"), ["todo", "todo"], L("l2.s4.textModel")], "Screen 4 starts locked: clips, switch, probe and Continue wait for Professor's check");
  t.eq([s.clips.left.label, s.clips.right.label, s.probe.label, s.target, s.probeChip], [L("l2.s4.leftClipAria"), L("l2.s4.rightClipAria"), L("l2.s4.coverProbeAria"), false, { reading: "none", text: PROBE_TEXT.none }], "clip and probe labels; no target ring, cover not tested");
  await shot("s4-entry");
  await d.clip("right");
  await d.clip("left");
  await d.sw();
  await d.probe();
  await d.primary();
  s = await d.snap();
  t.eq([s.screen, s.clips.left.pos, s.clips.right.pos, s.sw, s.probeChip.reading, s.profSteps], ["s4", "jacket", "jacket", true, "none", ["todo", "todo"]], "locked controls and locked Continue do nothing before the check");
  // The worked check cannot be rushed.
  const started = Date.now();
  await d.act("prof-check");
  s = await d.snap();
  t.eq([s.profSteps, s.profBtn, s.lit, s.clips.left.pos, s.clips.right.pos, s.profEnds, s.target], [["current", "todo"], { waiting: true }, true, "tip", "tip", 2, false], "step 1: Professor clips both bare ends, the lamp lights, both ends are marked");
  for (let i = 0; i < 6; i += 1) {
    await d.act("prof-check");
    await d.clip("right");
    await d.sw();
  }
  await d.sameTick(['[data-action="prof-check"]', '[data-action="prof-check"]', '[data-action="prof-check"]']);
  s = await d.snap();
  const early = Date.now() - started;
  if (early < 1200) t.eq([s.profSteps, s.clips.right.pos, s.sw, s.lockedChip], [["current", "todo"], "tip", true, true], `presses during step 1 change nothing (${early} ms in)`);
  await shot("s4-step1");
  await page.waitForFunction(() => document.querySelectorAll(".il5-prof-steps li")[1]?.dataset.state === "current", null, { timeout: 6000 });
  const step2At = Date.now() - started;
  s = await d.snap();
  t.eq([s.profSteps, s.probeChip, s.probeArt.lowered, s.probeArt.lit, s.probeNote, s.lockedChip, s.target], [["done", "current"], { reading: "dark", text: PROBE_TEXT.dark }, true, false, L("l2.s4.coverProbeNote"), true, false], "step 2: the cover probe rests on the jacket and stays dark, controls still locked");
  t.has(s.live, L("l2.s4.coverProbeResult"), "step 2 announces the dark cover probe");
  await d.act("prof-check");
  await d.clip("right");
  await shot("s4-step2");
  await page.waitForSelector(".iw5-target", { timeout: 6000 });
  const doneAt = Date.now() - started;
  t.ok(step2At >= 1250, "step 1 holds for its full 1300 ms", `${step2At} ms`);
  // Step 2 is first seen some time after it began (the presses above take time), so the whole check is timed.
  t.ok(doneAt >= 2350, "the repair opens only after both steps ran in full (1300 ms + 1100 ms)", `step 2 seen at ${step2At} ms, repair at ${doneAt} ms`);
  t.note("profCheckMs", { step2At, doneAt });
  s = await d.snap();
  t.eq([s.profSteps, s.profBtn, s.lockedChip, s.clips.left, s.clips.right, s.sw, s.lit, s.target], [["done", "done"], null, false, { pos: "tip", locked: false, label: L("l2.s4.leftClipAria"), desc: fill(L("l2.s5.clipStateCopper"), { side: SIDES.left }) }, { pos: "jacket", locked: false, label: L("l2.s4.rightClipAria"), desc: fill(L("l2.s5.clipStateJacket"), { side: SIDES.right }) }, true, false, true], "the repair opens on Student Ohmie's wire: left clip on copper, right clip on plastic, lamp dark, target ring on the right tip");
  t.eq([s.prof, s.prompt, s.s4line, s.primary.ready, s.lock, s.live, s.probeChip.reading], [L("l2.s4.textRepair"), L("l2.s4.prompt"), null, false, L("l2.s4.lockFixClip"), L("l2.s4.liveModelDone"), "none"], "repair text, prompt and lock line; the probe reading is cleared for the learner's wire");
  await shot("s4-repair");
  // Test 1 alone: the lamp lit through both bare ends, cover unprobed. Still locked; Professor's demo probe earns nothing.
  await d.clip("right");
  s = await d.snap();
  t.eq([s.lit, s.bulbLit, s.clips.right.pos, s.probeChip, s.probe.desc, s.probe.locked], [true, true, "tip", { reading: "none", text: PROBE_TEXT.none }, PROBE_TEXT.none, false], "lamp lit through both bare ends, cover still untested, probe ready");
  t.eq([s.primary.ready, s.lock, s.prompt, s.promptDone, s.s4line, s.clips.right.locked, s.swLocked], [false, L("l2.s4.lockProbeCover"), L("l2.s4.promptProbeCover"), "false", L("l2.s4.nudgeProbeCover"), false, false], "the lamp alone stays locked: the chip and the line ask for the cover probe");
  t.has(s.live, L("l2.s4.nudgeProbeCover"), "the cover probe nudge is announced");
  await d.primary();
  t.eq((await d.snap()).screen, "s4", "locked Continue does nothing with the lamp lit and the cover unprobed");
  await shot("s4-lamp-only-locked");
  // Every dark state has its own guidance and none earns credit, before the probe and after it.
  await d.sw();
  s = await d.snap();
  t.eq([s.lit, s.s4line, s.prompt, s.primary.ready], [false, L("l2.s4.wrongSwitchOff"), L("l2.s4.promptSwitchOn"), false], "both clips on copper with the switch off: dark, no credit");
  // The simulated probe works with the fort lamp switch off.
  await d.probe();
  s = await d.snap();
  t.eq([s.sw, s.probeChip, s.probe.desc, s.probeArt.lowered, s.probeArt.lit, s.primary.ready, s.probe.locked], [false, { reading: "dark", text: PROBE_TEXT.dark }, PROBE_TEXT.dark, true, false, false, false], "switch off: the learner's cover probe reads insulated, and alone it earns nothing");
  t.has(s.live, L("l2.s4.coverProbeResult"), "the cover probe result is announced");
  t.eq(s.probeNote, L("l2.s4.coverProbeNote"), "the cover probe note stays on show through the repair");
  await d.primary();
  t.eq((await d.snap()).screen, "s4", "locked Continue does nothing with the cover probed and the lamp dark");
  await shot("s4-probe-only-locked");
  await d.clip("left");
  s = await d.snap();
  t.eq([s.clips.left.pos, s.s4line, s.prompt, s.primary.ready], ["jacket", L("l2.s4.wrongSwitchAndJacket"), L("l2.s4.promptSwitchAndClips"), false], "switch off and plastic: guidance, no credit");
  await d.sw();
  s = await d.snap();
  t.eq([s.sw, s.lit, s.s4line, s.prompt, s.primary.ready], [true, false, L("l2.s4.wrongLeftOnJacket"), L("l2.s4.promptLeftClip"), false], "switch on with the left clip on plastic: dark, no credit");
  await d.clip("right");
  s = await d.snap();
  t.eq([s.clips.right.pos, s.lit, s.s4line, s.prompt, s.primary.ready], ["jacket", false, L("l2.s4.wrongBothOnJacket"), L("l2.s4.promptBothClips"), false], "both clips on plastic: guidance, no credit");
  await shot("s4-both-jacket");
  await copyChecks(t, page, "s4 repair");
  await d.clip("right");
  await d.primary();
  t.eq((await d.snap()).screen, "s4", "locked Continue does nothing");
  await d.clip("left");
  s = await d.snap();
  t.eq([s.lit, s.bulbLit, s.s4line, s.prompt, s.promptDone, s.primary.ready, s.clips.left.locked, s.clips.right.locked, s.swLocked, s.probe.locked, s.probeChip.reading], [true, true, L("l2.s4.successRestored"), L("l2.s4.promptSolved"), "true", true, true, true, true, true, "dark"], "probe first, lamp second: fixed after a detour, bench and probe locked, cover reads insulated");
  await shot("s4-fixed-detour");
  await d.clip("right");
  await d.sw();
  await d.probe();
  s = await d.snap();
  t.eq([s.lit, s.clips.right.pos, s.probeChip.reading], [true, "tip", "dark"], "the solved bench takes no more input");
});

gate("s4-clean-reduced", { reduced: true }, async ({ t, page, d, shot }) => {
  await d.toS4();
  await d.act("prof-check");
  await d.settle(1800);
  let s = await d.snap();
  t.eq([s.profSteps, s.profBtn, s.lockedChip, s.target], [["current", "todo"], { waiting: false }, true, false], "reduced motion: step 1 is a still, nothing moves on by itself");
  t.eq((await railState(page)).running, 0, "reduced motion: no animation running during the check");
  await shot("s4-reduced-step1");
  await d.clip("right");
  t.eq((await d.snap()).clips.right.pos, "tip", "controls stay locked on the still step");
  // Press 2: a still of step 2. The cover probe rests on the jacket with its result, and nothing hands over.
  await d.act("prof-check");
  s = await d.snap();
  const still2 = [["done", "current"], { waiting: false }, false, true, "tip", "tip", true, { reading: "dark", text: PROBE_TEXT.dark }, true, false, true, L("l2.s4.coverProbeNote")];
  const seen2 = (x) => [x.profSteps, x.profBtn, x.target, x.lockedChip, x.clips.left.pos, x.clips.right.pos, x.lit, x.probeChip, x.probeArt.lowered, x.probeArt.lit, x.probe.locked, x.probeNote];
  t.eq(seen2(s), still2, "press 2: step 2 is on show: Professor's wire lit, the cover probe down on the jacket and dark, its result in the chip, controls locked");
  t.eq(s.live, `${L("l2.s4.step2Label")}. ${L("l2.s4.coverProbeResult")}`, "press 2 announces step 2 and the cover probe result");
  t.eq(s.probe.desc, PROBE_TEXT.dark, "press 2: the probe control is described as insulated");
  const sideTips = await page.evaluate(() => document.querySelectorAll('.iw5-sideview[data-view="mat"] .iw5-side-tip').length);
  t.eq(sideTips, 2, "press 2: the close-up shows both probe tips on the jacket");
  await shot("s4-reduced-step2-held");
  await d.settle(2600);
  t.eq(seen2(await d.snap()), still2, "step 2 holds: nothing hands over by itself, however long it rests");
  t.eq((await railState(page)).running, 0, "reduced motion: no animation running on the held step 2");
  await d.clip("right");
  await d.probe();
  await d.sw();
  await d.primary();
  s = await d.snap();
  t.eq([seen2(s), s.screen], [still2, "s4"], "clips, probe, switch and Continue stay locked on the held step 2");
  // Press 3 hands the bench over.
  await d.act("prof-check");
  s = await d.snap();
  t.eq([s.profSteps, s.profBtn, s.target, s.clips.right.pos, s.lit, s.probeChip, s.probeArt.lowered, s.primary.ready, s.lock], [["done", "done"], null, true, "jacket", false, { reading: "none", text: PROBE_TEXT.none }, false, false, L("l2.s4.lockFixClip")], "press 3 opens the repair on Student Ohmie's wire: cover untested again, no credit from the demo probe");
  t.eq(s.live, L("l2.s4.liveModelDone"), "the hand-over is announced");
  // Test 2 alone: the learner's cover probe, lamp dark. Still locked.
  await d.probe();
  s = await d.snap();
  t.eq([s.probeChip, s.lit, s.primary.ready, s.prompt, s.s4line, s.lock], [{ reading: "dark", text: PROBE_TEXT.dark }, false, false, L("l2.s4.prompt"), null, L("l2.s4.lockLightLamp")], "the cover probe alone stays locked: the chip still asks for the right clip and the lock line for the lamp");
  await d.primary();
  t.eq((await d.snap()).screen, "s4", "locked Continue does nothing after the probe alone");
  await d.clip("right");
  s = await d.snap();
  t.eq([s.lit, s.s4line, s.primary.ready, s.probeChip.reading, s.probe.locked], [true, L("l2.s4.success"), true, "dark", true], "probe first, then the right clip alone onto bare copper: the plain success line");
  await shot("s4-fixed");
  await d.primary();
  await d.waitScreen("s5");
});

gate("s4-lamp-then-probe", {}, async ({ t, d, shot }) => {
  await d.toS4();
  await d.profCheck();
  await d.clip("right");
  let s = await d.snap();
  t.eq([s.lit, s.primary.ready, s.prompt, s.s4line, s.probeChip.reading], [true, false, L("l2.s4.promptProbeCover"), L("l2.s4.nudgeProbeCover"), "none"], "lamp first: lit, locked, asked for the cover probe");
  await d.probe();
  s = await d.snap();
  t.eq([s.lit, s.primary.ready, s.prompt, s.promptDone, s.s4line, s.probeChip, s.probe.locked, s.swLocked], [true, true, L("l2.s4.promptSolved"), "true", L("l2.s4.success"), { reading: "dark", text: PROBE_TEXT.dark }, true, true], "lamp first, probe second: fixed with the plain success line, bench locked");
  t.eq(s.live, `${L("l2.s4.coverProbeResult")} ${L("l2.s4.success")}`, "the probe result and the fix are announced together");
  await shot("s4-fixed-lamp-then-probe");
  await d.primary();
  await d.waitScreen("s5");
});

gate("s3-nudge-by-state", {}, async ({ t, d }) => {
  // Opens with the switch on.
  await d.toS3();
  await d.inspect("copper");
  await d.inspect("jacket");
  let s = await d.snap();
  t.eq([s.sw, s.swLabel, s.nudge], [true, L("l2.s1.switchAria"), L("l2.s3.nudgeSwitchBoth")], "both layers inspected, no flip yet: asked to toggle off and on");
  await d.sw();
  s = await d.snap();
  t.eq([s.sw, s.nudge, s.primary.ready], [false, L("l2.s3.nudgeSwitchOn"), false], "switch now off: the nudge asks to flip it on, and says nothing about when the layers were inspected");
  t.has(s.live, L("l2.s3.nudgeSwitchOn"), "the nudge is announced");
  await d.sw();
  s = await d.snap();
  t.eq([s.nudge, s.primary.ready], [null, true], "flipped on: done");
  // Opens with the switch off (left off on Screen 2).
  await d.reload();
  await d.passS1();
  await d.passS2({ leaveOff: true });
  await d.inspect("copper");
  await d.inspect("jacket");
  s = await d.snap();
  t.eq([s.sw, s.nudge], [false, L("l2.s3.nudgeSwitchBoth")], "opened off, both layers inspected: asked to toggle off and on");
  await d.sw();
  s = await d.snap();
  t.eq([s.sw, s.nudge, s.primary.ready], [true, L("l2.s3.nudgeSwitchOff"), false], "switch now on: the nudge asks to flip it off");
  await d.sw();
  t.eq((await d.snap()).primary.ready, true, "flipped off: done");
});

gate("sound-toggle", {}, async ({ t, page, d }) => {
  let s = await d.snap();
  const before = s.sound;
  t.eq([before.label, ["true", "false"].includes(before.pressed), [L("l2.runner.soundOnAria"), L("l2.runner.soundOffAria")].includes(before.title)], [L("l2.runner.soundAria"), true, true], "the sound button has one fixed name, a pressed state and a tooltip for its next action");
  t.eq(before.title, before.pressed === "true" ? L("l2.runner.soundOffAria") : L("l2.runner.soundOnAria"), "the tooltip matches the pressed state");
  await d.act("sound");
  s = await d.snap();
  t.eq([s.sound.label, s.sound.pressed, s.sound.title], [L("l2.runner.soundAria"), before.pressed === "true" ? "false" : "true", before.pressed === "true" ? L("l2.runner.soundOnAria") : L("l2.runner.soundOffAria")], "a press flips the pressed state and keeps the name");
  await d.act("sound");
  s = await d.snap();
  t.eq(s.sound, before, "a second press puts it back");
  t.eq(await page.evaluate(() => document.querySelectorAll("[aria-description]").length), 0, "no aria-description attribute anywhere");
});

// ── Gates: Screen 5 ───────────────────────────────────────────────────────────

gate("s5-entry-no-cue", {}, async ({ t, page, d, shot }) => {
  await d.toS5();
  const s = await checkNoCue(t, page, d, "entry");
  t.eq([s.text, s.prompt, s.hintBtn, s.live, s.clips.left.label, s.clips.right.label, s.probe.label, s.primary.label], [L("l2.s5.text"), L("l2.s5.prompt"), L("l2.s5.showHintBtn"), L("l2.s5.entryLive"), L("l2.s5.leftClipAria"), L("l2.s5.rightClipAria"), L("l2.s5.testCoverBtn"), L("l2.s5.checkExtensionBtn")], "entry copy and labels");
  await copyChecks(t, page, "s5 entry");
  await shot("s5-entry");
  await d.check();
  await d.clip("left");
  await d.probe();
  const after = await d.snap();
  t.eq([after.observation, after.clips.left.pos, after.probeChip.reading, after.solved], [{ check: "none", text: L("l2.s5.neutralInitial") }, "open", "none", null], "Check, a clip and the probe do nothing with no cable in the gap");
  // Every cable enters the gap the same way.
  const entered = [];
  for (let slot = 0; slot < 4; slot += 1) {
    await d.wire(slot);
    const w = await d.snap();
    entered.push([w.clips.left.pos, w.clips.right.pos, w.clips.left.desc, w.clips.right.desc, w.lit, w.probeChip.reading, w.observation.check, w.primary.ready, w.live === `${fill(L("l2.s5.liveWireSelected"), { wire: WIRES[slot] })} ${L("l2.status.lampDarkSwitchOn")}.`]);
    t.eq([w.gapWire, w.rack.filter((r) => r.on).map((r) => r.slot)], [w.rack[slot].shape, [slot]], `Wire ${"ABCD"[slot]} lies in the gap as drawn in its cell`);
  }
  t.eq([...new Set(entered.map((e) => JSON.stringify(e)))], [JSON.stringify(["open", "open", fill(L("l2.s5.clipStateOpen"), { side: SIDES.left }), fill(L("l2.s5.clipStateOpen"), { side: SIDES.right }), false, "none", "none", true, true])], "every cable enters the same way: clips off, lamp dark, cover untested, Check ready");
});

/** Screen 5: every wrong way to use the safe wire, and the bare wire beside it. Leaves the set unsolved. */
async function negativesSafe(t, page, d, shot, where) {
  const shapes = await d.shapes();
  const slot = shapes.indexOf("tips");
  const bare = shapes.indexOf("strand");
  const name = `${where} ${WIRES[slot]} (tips)`;
  const noCredit = async (label) => {
    const s = await d.snap();
    t.eq([s.solved, s.results, s.ended], [null, [], false], `${name} ${label}: no credit`);
    return s;
  };
  await d.switchTo(true);
  // Lit, cover unprobed.
  await d.connect(slot);
  await d.check();
  let s = await noCredit("lit, unprobed");
  const safeUntested = { observation: s.observation, prompt: s.prompt, pill: s.pill, probeChip: s.probeChip, hint: s.hint, primary: s.primary, probeArt: s.probeArt };
  t.eq([s.lit, s.observation, s.prompt], [true, { check: "coverUntested", text: L("l2.s5.rejectCoverUntested") }, L("l2.s5.promptProbeCover")], `${name}: lit and unprobed: cover-untested, no credit`);
  await shot(`${where.replace(/\W+/g, "-")}-insulated-lit-untested`);
  // The bare wire in the same state gets the same answer, word for word.
  await d.connect(bare);
  await d.check();
  s = await noCredit("then the bare wire, lit and unprobed");
  t.eq({ observation: s.observation, prompt: s.prompt, pill: s.pill, probeChip: s.probeChip, hint: s.hint, primary: s.primary, probeArt: s.probeArt }, safeUntested, `${where}: an unprobed lit bare wire and an unprobed lit insulated wire get the identical answer, prompt, pill, probe chip and probe drawing`);
  await shot(`${where.replace(/\W+/g, "-")}-bare-lit-untested`);
  await d.probe();
  await d.check();
  s = await noCredit("bare wire probed");
  t.eq([s.lit, s.bulbLit, s.probeArt, s.probeChip, s.observation], [true, true, { lowered: true, lit: true, caution: true }, { reading: "lit", text: PROBE_TEXT.lit }, { check: "bareUnsafe", text: L("l2.s5.rejectBareUnsafe") }], `${where}: the bare wire lights the lamp and the cover probe, and Check rejects it as unsafe`);
  await shot(`${where.replace(/\W+/g, "-")}-bare-both-lit-rejected`);
  // Stale probe: a lit reading from the bare wire never follows to the safe wire...
  await d.connect(slot);
  s = await d.snap();
  t.eq([s.probeChip.reading, s.probeArt.lit, s.probeArt.caution, s.observation.check, s.lit], ["none", false, false, "none", true], `${name}: after the bare wire, no probe reading, no caution, no Check line`);
  await d.check();
  s = await noCredit("after a lit probe on another wire");
  t.eq(s.observation.check, "coverUntested", `${name}: the bare wire's lit probe does not count against the safe wire`);
  // ...and a dark reading from the safe wire never follows to the bare wire.
  await d.probe();
  t.eq((await d.snap()).probeChip, { reading: "dark", text: PROBE_TEXT.dark }, `${name}: its own cover probe stays dark`);
  await d.connect(bare);
  s = await d.snap();
  t.eq([s.probeChip.reading, s.lit], ["none", true], `${where}: a dark probe taken on the safe wire is gone once the bare wire is in the gap`);
  await d.check();
  s = await noCredit("bare wire after a dark probe on the safe wire");
  t.eq(s.observation.check, "coverUntested", `${where}: the bare wire cannot pass on the safe wire's dark probe`);
  // Away and back: the safe wire's own earlier reading is gone too.
  await d.connect(slot);
  await d.check();
  s = await noCredit("back in the gap, not probed again");
  t.eq([s.probeChip.reading, s.observation.check], ["none", "coverUntested"], `${name}: a reading taken before the wire left the gap does not count`);
  // Probed dark, but one clip on the jacket, an open clip, or the switch off.
  await d.probe();
  await d.setClip("left", "jacket");
  await d.check();
  s = await noCredit("left clip on the jacket");
  t.eq([s.lit, s.probeChip.reading, s.observation.check], [false, "dark", "dark"], `${name}: probed dark with a clip on the jacket: lamp dark, rejected`);
  await d.setClip("left", "open");
  await d.check();
  await noCredit("left clip off");
  await d.setClip("left", "tip");
  await d.setClip("right", "jacket");
  await d.check();
  await noCredit("right clip on the jacket");
  await d.setClip("right", "tip");
  await d.sw();
  await d.check();
  s = await noCredit("switch off");
  t.eq([s.sw, s.lit, s.clips.left.pos, s.clips.right.pos, s.probeChip.reading, s.observation.check], [false, false, "tip", "tip", "dark", "dark"], `${name}: both tips and a dark probe with the switch off: lamp off, rejected`);
  await d.sw();
  t.eq((await d.snap()).lit, true, `${name}: switch back on, lamp lit`);
}

gate("s5-negatives", { timeout: 420000 }, async ({ t, page, d, shot }) => {
  await d.toS5();
  const sets = [];
  for (let n = 1; n <= 3; n += 1) {
    const where = `set ${n}`;
    const shapes = await d.shapes();
    sets.push(shapes);
    // Every cable but the safe one, then the safe one.
    const safe = shapes.indexOf("tips");
    await negativesExcept(t, page, d, shot, where, safe);
    await negativesSafe(t, page, d, shot, where);
    let s = await d.snap();
    t.eq([s.solved, s.results], [null, []], `${where}: every wrong state tried, still no credit`);
    // Finish the set with a hint, so the next one is a fresh unseen set.
    await d.act("hint");
    await d.probe();
    await d.check();
    s = await d.snap();
    t.eq([s.solved?.outcome, s.results], ["assisted", [L("l2.s5.xpAssisted")]], `${where}: the safe wire, lit, probed dark and checked passes (assisted: a hint was shown)`);
    if (n < 3) {
      t.eq(s.deal, L("l2.s5.tryFreshBtn"), `${where}: a fresh set is on offer`);
      await d.act("deal");
      await checkNoCue(t, page, d, `set ${n + 1} entry`);
    }
  }
  t.eq(new Set(sets.map((x) => x.join(","))).size, 3, "three different cable sets");
  t.eq(new Set(sets.map((x) => x.indexOf("tips"))).size, 3, "the safe wire sits in a different place in every set");
  t.eq(new Set(sets.map((x) => x.indexOf("strand"))).size, 3, "the bare wire sits in a different place in every set");
  t.eq(new Set(sets.map((x) => x.find((v) => v.startsWith("covered")))).size, 2, "the covered tip is on the left in one set and on the right in another");
  t.note("sets", sets);
});

/** Every wrong state for every cable but the one in `skipSlot` (the safe wire has its own routine). */
async function negativesExcept(t, page, d, shot, where, skipSlot) {
  const shapes = await d.shapes();
  const real = d.shapes;
  d.shapes = async () => shapes.map((s, i) => (i === skipSlot ? "skip" : s));
  try {
    await negativesMasked(t, page, d, shot, where);
  } finally {
    d.shapes = real;
  }
}
async function negativesMasked(t, page, d, shot, where) {
  const shapes = await d.shapes();
  const other = (slot) => shapes.findIndex((s, i) => i !== slot);
  const noCredit = async (label) => {
    const s = await d.snap();
    t.eq([s.solved, s.results, s.ended, s.insets], [null, [], false, false], `${where} ${label}: no credit`);
    return s;
  };
  for (let slot = 0; slot < 4; slot += 1) {
    const shape = shapes[slot];
    if (shape === "skip") continue;
    const name = `${where} ${WIRES[slot]} (${shape})`;
    const tag = where.replace(/\W+/g, "-");
    await d.switchTo(true);
    await d.wire(other(slot));
    await d.wire(slot);
    // The cover probe has its own cell: switch off and clips off change nothing.
    await d.sw();
    await d.probe();
    let s = await d.snap();
    const reading = shape === "strand" ? "lit" : "dark";
    t.eq([s.sw, s.lit, s.probeChip, s.probeArt, s.probe.desc, s.live], [false, false, { reading, text: PROBE_TEXT[reading] }, { lowered: true, lit: reading === "lit", caution: reading === "lit" }, PROBE_TEXT[reading], fill(L(reading === "lit" ? "l2.s5.probeLitLive" : "l2.s5.probeDarkLive"), { wire: WIRES[slot] })], `${name}: probe with the switch off and both clips off reads ${reading}`);
    await d.check();
    s = await noCredit(`${name} switch off`);
    t.eq(s.observation, { check: "dark", text: L("l2.s5.rejectDark") }, `${name}: Check with the lamp off says the lamp is dark`);
    await d.sw();
    // Clip places: off, end tip, jacket (where there is one), off.
    const cycle = [];
    for (let i = 0; i < (HAS_JACKET(shape) ? 3 : 2); i += 1) {
      await d.clip("left");
      s = await d.snap();
      cycle.push(s.clips.left.pos);
      t.eq([s.clips.left.desc, s.drawnClips.left], [fill(L(s.clips.left.pos === "tip" ? "l2.s5.clipStateTip" : s.clips.left.pos === "jacket" ? "l2.s5.clipStateJacket" : "l2.s5.clipStateOpen"), { side: SIDES.left }), s.clips.left.pos], `${name}: the left clip's words and drawing match its place (${s.clips.left.pos})`);
    }
    t.eq(cycle, HAS_JACKET(shape) ? ["tip", "jacket", "open"] : ["tip", "open"], `${name}: clip places`);
    t.eq((await d.snap()).probeChip.reading, reading, `${name}: moving clips keeps this wire's probe reading`);
    // Fresh in the gap, both end tips, cover unprobed.
    await d.wire(other(slot));
    await d.wire(slot);
    await d.setClip("left", "tip");
    await d.setClip("right", "tip");
    s = await d.snap();
    t.eq([s.lit, s.bulbLit, s.probeChip.reading], [CONDUCTS(shape), CONDUCTS(shape), "none"], `${name}: both end tips clipped, switch on: lamp ${CONDUCTS(shape) ? "lit" : "dark"}; the earlier probe reading did not survive leaving the gap`);
    await d.check();
    s = await noCredit(`${name} unprobed`);
    if (shape === "strand") {
      t.eq([s.observation, s.prompt], [{ check: "coverUntested", text: L("l2.s5.rejectCoverUntested") }, L("l2.s5.promptProbeCover")], `${name}: lamp lit and cover unprobed: the neutral cover-untested answer, never a pass`);
      await d.probe();
      await d.check();
      s = await noCredit(`${name} probed`);
      t.eq([s.lit, s.bulbLit, s.probeArt, s.probeChip, s.observation, s.prompt], [true, true, { lowered: true, lit: true, caution: true }, { reading: "lit", text: PROBE_TEXT.lit }, { check: "bareUnsafe", text: L("l2.s5.rejectBareUnsafe") }, L("l2.s5.prompt")], `${name}: the bare wire lights the lamp AND the cover probe (with the caution triangle), and Check rejects it as unsafe`);
      for (let i = 0; i < 3; i += 1) await d.check();
      await noCredit(`${name} Check pressed again and again`);
      // Probe independence with the clips varied.
      await d.setClip("left", "open");
      s = await d.snap();
      t.eq([s.lit, s.probeChip.reading, s.probeArt.lit], [false, "lit", true], `${name}: one clip off: lamp dark, the cover probe still lit`);
      await d.check();
      s = await noCredit(`${name} one clip off`);
      t.eq(s.observation.check, "dark", `${name}: dark lamp: rejected`);
    } else {
      t.eq([s.observation, s.prompt], [{ check: "dark", text: L("l2.s5.rejectDark") }, L("l2.s5.prompt")], `${name}: both end tips clipped, lamp dark: rejected`);
      await d.probe();
      await d.check();
      s = await noCredit(`${name} probed`);
      t.eq([s.lit, s.probeChip, s.probeArt.caution, s.observation], [false, { reading: "dark", text: PROBE_TEXT.dark }, false, { check: "dark", text: L("l2.s5.rejectDark") }], `${name}: an insulated cover is not enough: the lamp is dark, rejected`);
      await d.setClip("left", "jacket");
      await d.setClip("right", "jacket");
      await d.check();
      await noCredit(`${name} clips on the jacket`);
      if (slot === shapes.findIndex((x) => x !== "skip" && x !== "strand")) await shot(`${tag}-${shape}-rejected-dark`);
    }
  }
}

gate("s5-unaided-then-practice", {}, async ({ t, page, d, shot }) => {
  await d.toS5();
  const first = await d.shapes();
  // Free exploration is never a penalty: every cable laid in the gap, clipped, probed and switched, with no Check.
  for (let slot = 0; slot < 4; slot += 1) {
    await d.connect(slot);
    await d.probe();
    await d.sw();
    await d.sw();
    if (first[slot] !== "strand") await d.setClip("left", "jacket");
    await d.setClip("right", "open");
  }
  let s = await d.snap();
  t.eq([s.observation.check, s.observation.text, s.solved, s.hint], ["none", L("l2.s5.neutralInitial"), null, null], "every cable explored with clips, switch and probe, and no Check pressed");
  await shot("s5-explored-no-check");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.restart, s.comingSoon], [{ outcome: "unaided", line: L("l2.s5.solvedUnaided") }, [L("l2.s5.xpUnaided")], L("l2.s5.practiceAnotherBtn"), true, "true"], "safe wire, both tips, switch on, dark probe, Check: unaided mastery, +30");
  t.eq([s.insets, s.nook, s.teaser, s.teaserSleeves, s.upnext, s.rack.length, s.probe, s.clips.left.locked, s.clips.right.locked, s.swLocked, s.lit, s.gapWire], [true, "lit", ["lit", "dark"], 2, L("l2.s5.nextMystery"), 0, null, true, true, true, true, "tips"], "the nook is restored, the protected LED teaser shows lit and dark stills, the bench is locked with the safe wire in place");
  t.has(s.live, L("l2.s5.nookRestoredLive"), "the restored nook is announced");
  t.eq(s.focus, "iw5-heading", "focus moves to the heading above the result");
  await copyChecks(t, page, "s5 solved");
  await shot("s5-solved-unaided");
  await d.act("coming-soon");
  await d.clip("left");
  await d.sw();
  s = await d.snap();
  t.eq([s.screen, s.ended, s.lit, s.results], ["s5", true, true, [L("l2.s5.xpUnaided")]], "the next lesson stays locked; the solved bench takes no input");
  t.eq(await page.evaluate(() => [document.querySelector('[data-action="coming-soon"]').getAttribute("aria-describedby"), document.getElementById("iw5-next-locked")?.textContent]), ["iw5-next-locked", L("l2.runner.nextLockedAria")], "the locked next lesson says so");
  // After unaided mastery every set is practice.
  await d.act("deal");
  await checkNoCue(t, page, d, "practice entry");
  s = await d.snap();
  t.eq([s.text, s.rack.map((r) => r.shape).join(",") !== first.join(",")], [L("l2.s5.replayTextPracticeMastered"), true], "Practice another cable set: a different set, marked extra practice");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l2.s5.solvedPracticeMasteredNoHint") }, [L("l2.s5.xpPracticeMastered"), L("l2.s5.bestUnaided")]], "practice solve: no new XP, session best +30 kept");
  await shot("s5-practice-mastered");
  await d.act("deal");
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l2.s5.solvedPracticeMasteredAssisted") }, [L("l2.s5.xpPracticeMastered"), L("l2.s5.bestUnaided")]], "practice with a hint: still practice, best never lowered");
  // Replay from start keeps the session.
  await d.act("restart");
  s = await d.snap();
  t.eq([s.screen, s.targets, s.lit, s.focus], ["s1", { jacket: true, tip: false }, false, "iw5-heading"], "Replay from start: Screen 1 as dealt");
  await d.toS5();
  s = await d.snap();
  t.eq(s.text, L("l2.s5.replayTextPracticeMastered"), "after Replay the check is still extra practice");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["practice", [L("l2.s5.xpPracticeMastered"), L("l2.s5.bestUnaided")]], "a replayed run cannot earn +30 twice");
});

gate("s5-hints-assisted", {}, async ({ t, page, d, shot }) => {
  await d.toS5();
  const shapes = await d.shapes();
  await d.act("hint");
  let s = await d.snap();
  t.eq([s.hint, s.hintBtn, s.live], [{ level: "1", text: L("l2.s5.hint1") }, L("l2.s5.moreHelpBtn"), L("l2.s5.hint1")], "Show hint: the two-test rule, no stage reveal");
  const c = await cueProbe(page);
  t.eq([c.professor, c.target, c.ringColours, c.caution, c.cellCss.length], [0, 0, 0, 0, 1], "hint 1 marks nothing on the stage");
  await shot("s5-hint1");
  await d.act("hint");
  s = await d.snap();
  t.eq([s.hint, s.hintBtn], [{ level: "2", text: L("l2.s5.hint2Dark") }, null], "More help with a dark lamp: check both ends; no third hint");
  await d.sw();
  t.eq((await d.snap()).hint.text, L("l2.s5.hint2Switch"), "hint 2 with the switch off: flip it on");
  await d.sw();
  await d.connect(shapes.indexOf("tips"));
  t.eq((await d.snap()).hint.text, L("l2.s5.hint2UntestedCover"), "hint 2 with the lamp lit and the cover unprobed: probe the cover");
  await d.connect(shapes.indexOf("strand"));
  t.eq((await d.snap()).hint.text, L("l2.s5.hint2UntestedCover"), "the same hint for the bare wire while its cover is unprobed");
  await d.probe();
  t.eq((await d.snap()).hint.text, L("l2.s5.hint2Bare"), "hint 2 once the bare wire's probe lit: pick another cable");
  await shot("s5-hint2-bare");
  await copyChecks(t, page, "s5 hint 2");
  await railFits(t, page, "s5 hint 2 after a rejected Check");
  await d.connect(shapes.indexOf("pale-tips"));
  t.eq((await d.snap()).hint.text, L("l2.s5.hint2Dark"), "hint 2 on a dark cable");
  await d.connect(shapes.indexOf("tips"));
  await d.probe();
  s = await d.snap();
  t.eq([s.lit, s.probeChip.reading, s.hint], [true, "dark", { level: "2", text: L("l2.s5.hint2Ready") }], "hint 2 with the lamp lit and the cover probed dark: confirm with Check fort extension");
  await shot("s5-hint2-ready");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "assisted", line: L("l2.s5.solvedAssisted") }, [L("l2.s5.xpAssisted")], L("l2.s5.tryFreshBtn")], "solved after hints: assisted, +25, a fresh set on offer");
  await shot("s5-solved-assisted");
  await d.act("deal");
  s = await d.snap();
  t.eq([s.text, s.hint, s.hintBtn, s.rack.map((r) => r.shape).join(",") !== shapes.join(",")], [L("l2.s5.replayTextFresh"), null, L("l2.s5.showHintBtn"), true], "Try a fresh cable set: a new unseen set, hints closed again");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "unaided", line: L("l2.s5.solvedUnaided") }, [L("l2.s5.xpUnaided")], L("l2.s5.practiceAnotherBtn")], "the fresh set without hints: unaided, +30");
});

gate("s5-hint-latch", { query: "?review=1" }, async ({ t, d, shot }) => {
  await d.toS5();
  const shapes = await d.shapes();
  await d.act("hint");
  // Wire changes, clip moves and probes never clear the latch.
  await d.connect(shapes.indexOf("strand"));
  await d.probe();
  await d.connect(shapes.indexOf("tips"));
  let s = await d.snap();
  t.eq(s.hint?.level, "1", "the hint stays open through wire changes");
  // Skip out of the attempt, replay from the start, and come back to it.
  await d.act("skip");
  s = await d.snap();
  t.eq([s.ended, s.text, s.results, s.deal, s.solved, s.rack.every((r) => r.locked), s.clips.left.locked, s.probe.locked, s.insets], [true, L("l2.s5.skippedRecap"), [L("l2.s5.xpSkipped")], null, null, true, true, true, false], "Next page on Screen 5: the skipped recap, 0 XP, no solve, the bench frozen as it stood");
  await shot("s5-skipped-recap");
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  t.eq([s.rack.map((r) => r.shape), s.hint?.level, s.gapWire, s.probeChip.reading, s.clips.left.pos], [shapes, "1", null, "none", "open"], "after Replay the same cable set is back, still hinted, with nothing in the gap");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "assisted", line: L("l2.s5.solvedAssisted") }, [L("l2.s5.xpAssisted")]], "the hint latches through skip and Replay: assisted +25, never +30");
  await shot("s5-latched-assisted");
});

gate("s5-skip-zero", { query: "?review=1" }, async ({ t, d, shot }) => {
  let s = await d.snap();
  t.eq(s.skip, true, "?review=1 shows Next page");
  for (const next of ["s2", "s3", "s4", "s5"]) {
    await d.act("skip");
    await d.waitScreen(next);
    await d.settle(80);
  }
  const shapes = await d.shapes();
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.restart, s.insets], [{ outcome: "skipped", line: L("l2.s5.skippedPriorSolved") }, [L("l2.s5.xpSkipped")], null, true, true], "a solve in a run that skipped earlier screens: 0 XP, only Replay from start");
  t.lacks(s.rail, XP_WORDS, "no +30 or +25 anywhere in the rail");
  await shot("s5-skipped-solved");
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  t.eq([s.text, s.rack.length], [L("l2.s5.text"), 4], "the replayed run reaches a first attempt");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("l2.s5.xpUnaided")]], "played in full without skipping or hints: unaided +30");
  t.note("skippedSet", shapes);
});

gate("s5-no-skip-without-review", {}, async ({ t, d }) => {
  const s = await d.snap();
  t.eq(s.skip, false, "no Next page without ?review=1");
});

gate("s5-three-sets-then-practice", { reduced: true, timeout: 360000 }, async ({ t, page, d, shot }) => {
  await d.toS5();
  const sets = [];
  let s;
  for (let n = 1; n <= 3; n += 1) {
    sets.push((await d.shapes()).join(","));
    await d.act("hint");
    await d.solve();
    s = await d.snap();
    if (n < 3) {
      t.eq([s.solved?.line, s.deal, s.results], [L("l2.s5.solvedAssisted"), L("l2.s5.tryFreshBtn"), [L("l2.s5.xpAssisted")]], `set ${n} with a hint: assisted, a fresh set promised`);
      await d.act("deal");
      t.eq((await d.snap()).text, L("l2.s5.replayTextFresh"), `set ${n + 1} is fresh`);
    }
  }
  t.eq(new Set(sets).size, 3, "three sets, all different");
  t.eq([s.solved?.line, s.deal, s.results], [L("l2.s5.solvedAssistedExhausted"), L("l2.s5.practiceAnotherBtn"), [L("l2.s5.xpAssisted")]], "third set with a hint: every set has appeared, only practice is left");
  await shot("s5-assisted-exhausted");
  await railFits(t, page, "s5 assisted, sets exhausted");
  await d.act("deal");
  await checkNoCue(t, page, d, "practice entry");
  t.eq((await d.snap()).text, L("l2.s5.replayTextPractice"), "the fourth round is a practice round");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l2.s5.solvedPracticeNoHint") }, [L("l2.s5.xpPracticeOnly"), L("l2.s5.bestAssisted")]], "an unhinted solve on a repeat set is practice only: no +30, best stays +25");
  await shot("s5-practice-repeat");
  await d.act("deal");
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l2.s5.solvedPracticeAssisted") }, [L("l2.s5.xpPracticeOnly"), L("l2.s5.bestAssisted")]], "a hinted practice solve: practice, best kept");
  // Seen sets persist across Replay from start.
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  t.eq(s.text, L("l2.s5.replayTextPractice"), "after Replay from start the check is still a practice round");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["practice", [L("l2.s5.xpPracticeOnly"), L("l2.s5.bestAssisted")]], "no unaided mastery from a repeat after Replay");
  t.lacks(s.rail, ["+30"], "no +30 on screen");
});

// ── Gates: order of actions ───────────────────────────────────────────────────

const CHECK = '[data-action="check"]';
const HINT = '[data-action="hint"]';

gate("s5-recovered-after-rejects", { timeout: 360000 }, async ({ t, page, d, shot }) => {
  await d.toS5();
  const first = await d.shapes();
  // Check before Probe on the bare wire: the neutral untested line; the probe then clears it at once.
  await d.connect(first.indexOf("strand"));
  await d.check();
  let s = await d.snap();
  t.eq([s.observation, s.prompt, s.probeChip.reading], [{ check: "coverUntested", text: L("l2.s5.rejectCoverUntested") }, L("l2.s5.promptProbeCover"), "none"], "Check before Probe: the neutral untested line and the probe prompt");
  await d.probe();
  s = await d.snap();
  t.eq([s.observation, s.prompt, s.probeChip.reading], [{ check: "none", text: L("l2.s5.neutralInitial") }, L("l2.s5.prompt"), "lit"], "probing clears the stale untested line at once; the chip shows the new reading");
  t.lacks(s.rail, [L("l2.s5.rejectCoverUntested")], "no 'not tested yet' line is left in the rail beside an exposed-metal chip");
  await shot("s5-stale-line-cleared");
  await d.check();
  s = await d.snap();
  t.eq(s.observation, { check: "bareUnsafe", text: L("l2.s5.rejectBareUnsafe") }, "second Check: exposed metal rejected");
  await d.sw();
  s = await d.snap();
  t.eq([s.observation.check, s.probeChip.reading], ["none", "lit"], "flipping the switch clears the Check line and keeps the probe reading");
  await d.sw();
  await d.check();
  await d.setClip("left", "open");
  s = await d.snap();
  t.eq(s.observation.check, "none", "moving a clip clears the Check line");
  // Nine rejected Checks in all, then the clean pass: a recovery, never unaided mastery.
  await d.wire(first.indexOf("pale-tips"));
  for (let i = 0; i < 6; i += 1) await d.check();
  s = await d.snap();
  t.eq([s.observation.check, s.solved, s.hint], ["dark", null, null], "nine rejected Checks, no hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "recovered", line: L("l2.s5.solvedRecovered") }, [L("l2.s5.xpRecovered")], L("l2.s5.tryFreshBtn")], "pass after rejected Checks: +25 XP recovery, never +30, and a fresh set is offered");
  t.lacks(s.rail, ["+30"], "no +30 anywhere after a recovery");
  await copyChecks(t, page, "s5 recovered");
  await railFits(t, page, "s5 recovered");
  await shot("s5-solved-recovered");
  // A fresh unseen set passed on its first Check earns mastery.
  await d.act("deal");
  await checkNoCue(t, page, d, "fresh entry");
  s = await d.snap();
  t.eq([s.text, s.rack.map((r) => r.shape).join(",") !== first.join(",")], [L("l2.s5.replayTextFresh"), true], "Try a fresh cable set: a different set");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l2.s5.solvedUnaided") }, [L("l2.s5.xpUnaided")]], "fresh unseen set, first Check, lit, probed safe, no hint: +30 unaided mastery");
  await d.act("deal");
  t.eq((await d.snap()).text, L("l2.s5.replayTextPracticeMastered"), "after mastery every set is practice");
});

gate("s5-recovered-exhausted", { reduced: true, timeout: 360000 }, async ({ t, page, d, shot }) => {
  await d.toS5();
  const seen = [];
  for (let round = 0; round < 3; round += 1) {
    const shapes = await d.shapes();
    seen.push(shapes.join(","));
    await d.wire(shapes.indexOf("pale-tips"));
    await d.check();
    await d.solve();
    const s = await d.snap();
    t.eq([s.solved?.outcome, s.results], ["recovered", [L("l2.s5.xpRecovered")]], `set ${round + 1}: one rejected Check, then the pass: +25 recovery`);
    if (round < 2) {
      t.eq([s.solved.line, s.deal], [L("l2.s5.solvedRecovered"), L("l2.s5.tryFreshBtn")], `set ${round + 1}: a fresh set is still offered`);
      await d.act("deal");
    } else {
      t.eq([s.solved.line, s.deal], [L("l2.s5.solvedRecoveredExhausted"), L("l2.s5.practiceAnotherBtn")], "third set: every set has appeared, so only practice is offered");
      await copyChecks(t, page, "s5 recovered exhausted");
      await railFits(t, page, "s5 recovered exhausted");
      await shot("s5-recovered-exhausted");
    }
  }
  t.eq(new Set(seen).size, 3, "three different cable sets");
  await d.act("deal");
  await d.solve();
  const s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["practice", [L("l2.s5.xpPracticeOnly"), L("l2.s5.bestRecovered")]], "a clean pass on a repeated set is practice: no +30, session best +25 (retry) kept");
});

gate("s5-hint2-observable", { reduced: true, timeout: 360000 }, async ({ t, page, d, shot }) => {
  await d.toS5();
  for (let set = 1; set <= 3; set += 1) {
    const shapes = await d.shapes();
    await d.act("hint");
    await d.act("hint");
    let s = await d.snap();
    t.eq([s.hint, s.hintBtn], [{ level: "2", text: L("l2.s5.hint2Dark") }, null], `set ${set}: Hint 2 with nothing in the gap`);
    // Every cable, unprobed: the same line, in the gap and with one clip on. Nothing names the bare wire.
    const unprobed = [];
    for (let slot = 0; slot < 4; slot += 1) {
      await d.wire(slot);
      unprobed.push((await d.snap()).hint.text);
      await d.setClip("left", "tip");
      unprobed.push((await d.snap()).hint.text);
    }
    t.eq([...new Set(unprobed)], [L("l2.s5.hint2Dark")], `set ${set}: Hint 2 is the same for every unprobed cable`);
    // Both lit, both unprobed: identical hint, identical Check answer.
    const lit = {};
    for (const shape of ["tips", "strand"]) {
      await d.connect(shapes.indexOf(shape));
      s = await d.snap();
      lit[shape] = { lit: s.bulbLit, hint: s.hint, chip: s.probeChip, prompt: s.prompt, observation: s.observation };
      if (shape === "strand" && set === 1) await shot("s5-hint2-bare-lit-unprobed");
    }
    t.eq(lit.strand, lit.tips, `set ${set}: the lit, unprobed bare wire and the lit, unprobed insulated wire read exactly the same`);
    t.eq([lit.tips.lit, lit.tips.hint], [true, { level: "2", text: L("l2.s5.hint2UntestedCover") }], `set ${set}: both get the untested cover hint`);
    t.lacks((await d.snap()).rail, [L("l2.s5.hint2Bare")], `set ${set}: the bare wire is not named before its probe`);
    // Only the learner's own probe reading tells them apart.
    await d.probe();
    s = await d.snap();
    t.eq([s.probeChip.reading, s.hint.text], ["lit", L("l2.s5.hint2Bare")], `set ${set}: after the probe lights, Hint 2 names the exposed middle`);
    await d.sw();
    t.eq((await d.snap()).hint.text, L("l2.s5.hint2Switch"), `set ${set}: switch off: Hint 2 asks for the switch`);
    await d.sw();
    await d.connect(shapes.indexOf("tips"));
    await d.probe();
    s = await d.snap();
    t.eq([s.lit, s.probeChip.reading, s.hint.text], [true, "dark", L("l2.s5.hint2Ready")], `set ${set}: safe wire lit and probed dark: Hint 2 says to confirm with Check`);
    t.has(s.hint.text, L("l2.s5.checkExtensionBtn"), `set ${set}: the ready hint names the Check button`);
    t.lacks(s.rail, [L("l2.s5.hint2Dark")], `set ${set}: the dark-lamp hint is gone once the wire is lit and probed safe`);
    // Any change to the bench drops the ready line again.
    await d.sw();
    t.eq((await d.snap()).hint.text, L("l2.s5.hint2Switch"), `set ${set}: switch off after the probe: Hint 2 asks for the switch`);
    await d.sw();
    t.eq((await d.snap()).hint.text, L("l2.s5.hint2Ready"), `set ${set}: switch back on: ready again`);
    await d.check();
    s = await d.snap();
    t.eq(s.solved?.outcome, "assisted",`set ${set}: a hinted pass is assisted`);
    if (set < 3) await d.act("deal");
  }
  await copyChecks(t, page, "s5 hint2");
});

// Leo's repro, asked both ways round: More help first and then the safe wire lit and probed, or the wire first and
// the hints after. The identical pre-probe hint is preserved.
gate("s5-hint2-ready", { reduced: true, timeout: 360000 }, async ({ t, page, d, shot }) => {
  await d.toS5();
  let shapes = await d.shapes();
  await d.act("hint");
  await d.act("hint");
  await d.connect(shapes.indexOf("tips"));
  let s = await d.snap();
  t.eq([s.lit, s.probeChip.reading, s.hint.text], [true, "none", L("l2.s5.hint2UntestedCover")], "More help, safe wire lit, cover unprobed: probe the cover first");
  await d.probe();
  s = await d.snap();
  t.eq([s.lit, s.probeChip.reading, s.hint, s.solved], [true, "dark", { level: "2", text: L("l2.s5.hint2Ready") }, null], "lit and probed dark before Check: Hint 2 prompts the confirmation");
  t.lacks(s.rail, [L("l2.s5.hint2Dark"), L("l2.s5.hint2UntestedCover"), L("l2.s5.hint2Bare")], "no other Hint 2 line on show");
  await copyChecks(t, page, "s5 hint2 ready");
  await railFits(t, page, "s5 hint2 ready");
  await shot("s5-hint2-ready");
  await d.check();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["assisted", [L("l2.s5.xpAssisted")]], "the hinted pass: +25");
  // Wire first, hints after.
  await d.act("deal");
  shapes = await d.shapes();
  await d.connect(shapes.indexOf("tips"));
  await d.probe();
  await d.act("hint");
  t.eq((await d.snap()).hint.text, L("l2.s5.hint1"), "Show hint on a ready bench: Hint 1 first");
  await d.act("hint");
  s = await d.snap();
  t.eq([s.hint, s.live], [{ level: "2", text: L("l2.s5.hint2Ready") }, L("l2.s5.hint2Ready")], "More help on a ready bench: the ready line, announced");
  // The bare wire, lit and probed: never the ready line.
  await d.connect(shapes.indexOf("strand"));
  t.eq((await d.snap()).hint.text, L("l2.s5.hint2UntestedCover"), "bare wire lit, unprobed: the same untested-cover hint");
  await d.probe();
  t.eq((await d.snap()).hint.text, L("l2.s5.hint2Bare"), "bare wire lit, probe lit: exposed metal, not ready");
});

// Explored but unsolved, then Next page: tested apart from the solved skip above. Exploring inside the set stays
// free, but the set never comes back as unseen.
gate("s5-explored-skip-replay", { query: "?review=1", reduced: true, timeout: 420000 }, async ({ t, d, shot }) => {
  // Honest run to Screen 5; every wire in the gap, clipped, probed. No Check, no hint.
  await d.toS5();
  const first = (await d.shapes()).join(",");
  for (let slot = 0; slot < 4; slot += 1) {
    await d.connect(slot);
    await d.probe();
  }
  let s = await d.snap();
  t.eq([s.solved, s.hint, s.observation?.check], [null, null, "none"], "all four wires tested and probed: no Check pressed, no hint");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results], [L("l2.s5.skippedRecap"), [L("l2.s5.xpSkipped")]], "Next page on the explored, unsolved set: skipped recap, 0 XP");
  await shot("s5-explored-skipped");
  await d.act("restart");
  await d.toS5();
  const second = (await d.shapes()).join(",");
  s = await d.snap();
  t.ok(second !== first, "Replay from start after the explored skip deals a different cable set", second);
  t.eq([s.text, s.hint, s.probeChip.reading, s.observation], [L("l2.s5.text"), null, "none", { check: "none", text: L("l2.s5.neutralInitial") }], "the new set starts clean");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("l2.s5.xpUnaided")]], "the unseen set, first Check: +30");
  await shot("s5-explored-skip-then-unseen");
  // A set nobody touched comes back as it was and can still pay +30.
  await d.reload();
  await d.toS5();
  const untouched = (await d.shapes()).join(",");
  await d.act("skip");
  await d.act("restart");
  await d.toS5();
  t.eq((await d.shapes()).join(","), untouched, "an untouched set returns after Next page and Replay");
  await d.solve();
  t.eq((await d.snap()).solved?.outcome, "unaided", "the untouched set, first Check: +30");
  // Explored with a hint on show: the capped attempt returns with its set, still +25.
  await d.reload();
  await d.toS5();
  const hinted = (await d.shapes()).join(",");
  await d.wire(0);
  await d.act("hint");
  await d.act("skip");
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  t.eq([(await d.shapes()).join(","), s.hint?.text], [hinted, L("l2.s5.hint1")], "an explored set with a hint on show returns with its hint");
  await d.solve();
  t.eq((await d.snap()).solved?.outcome, "assisted", "and pays +25");
  // Explored on every set and skipped each time: only practice is left.
  await d.reload();
  const sets = new Set();
  for (let n = 1; n <= 3; n += 1) {
    await d.toS5();
    sets.add((await d.shapes()).join(","));
    await d.wire(n % 4);
    await d.act("skip");
    await d.act("restart");
  }
  await d.toS5();
  s = await d.snap();
  t.eq([sets.size, s.text], [3, L("l2.s5.replayTextPractice")], "three explored and skipped sets, all different, then a practice round");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["practice", [L("l2.s5.xpPracticeOnly")]], "practice pays 0 XP and cites no best");
});

// Three solved skips leave nothing to earn and nothing earned: the practice round must not cite a score.
gate("s5-practice-after-skipped-solves", { query: "?review=1", reduced: true, timeout: 420000 }, async ({ t, page, d, shot }) => {
  const sets = new Set();
  for (let n = 1; n <= 3; n += 1) {
    for (let i = 0; i < 4; i += 1) await d.act("skip");
    await d.waitScreen("s5");
    await d.settle(120);
    sets.add((await d.shapes()).join(","));
    await d.solve();
    const s = await d.snap();
    t.eq([s.solved?.outcome, s.results], ["skipped", [L("l2.s5.xpSkipped")]], `skipped solve ${n}: 0 XP, no best`);
    await d.act("restart");
  }
  t.eq(sets.size, 3, "three skipped solves used three different sets");
  await d.toS5();
  const NO_SCORE = [L("l2.s5.bestUnaided"), L("l2.s5.bestAssisted"), L("l2.s5.bestRecovered"), "earlier score", "prior score", "Prior score", "score stays", ...XP_WORDS];
  let s = await d.snap();
  t.eq([s.text, s.live, s.hintBtn], [L("l2.s5.replayTextPractice"), `${L("l2.s5.replayTextPractice")} ${L("l2.s5.neutralInitial")}`, L("l2.s5.showHintBtn")], "the fourth entry is a practice round");
  t.lacks(s.rail, NO_SCORE, "practice entry names no score: none was earned");
  await copyChecks(t, page, "s5 practice with zero best");
  await shot("s5-practice-zero-best-entry");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "practice", line: L("l2.s5.solvedPracticeNoHint") }, [L("l2.s5.xpPracticeOnly")], L("l2.s5.practiceAnotherBtn")], "practice solved: 0 XP, one result line, no session best");
  t.lacks(s.rail, NO_SCORE, "practice result names no score");
  await railFits(t, page, "s5 practice with zero best, solved");
  await shot("s5-practice-zero-best-solved");
  await d.act("deal");
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l2.s5.solvedPracticeAssisted") }, [L("l2.s5.xpPracticeOnly")]], "hinted practice: the same 0 XP line");
  t.lacks(s.rail, NO_SCORE, "hinted practice names no score");
});

// Local audio and the app icon: every sound the lesson plays is served and decodes, sounds are requested only while
// Sound is on, and the icon the page links is a real image.
gate("assets-audio-icon", { reduced: true }, async ({ t, page, d }) => {
  const got = {};
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/curriculum/sounds/")) got[u.pathname.split("/").pop()] = r.status();
  });
  const FILES = ["ff_mode.wav", "ff_probe_dead.wav", "ff_fix.wav", "ff_open.wav", "ff_look.wav", "ff_found.wav", "answer_right.wav", "streak_chime.wav"];
  const decoded = await page.evaluate(
    (files) =>
      Promise.all(
        files.map(
          (f) =>
            new Promise((resolve) => {
              const a = new Audio(`/curriculum/sounds/${f}`);
              a.preload = "auto";
              const done = (ok) => resolve({ f, ok, duration: Number.isFinite(a.duration) ? +a.duration.toFixed(2) : 0, error: a.error?.code ?? null });
              a.addEventListener("canplaythrough", () => done(true), { once: true });
              a.addEventListener("error", () => done(false), { once: true });
              setTimeout(() => done(false), 8000);
            }),
        ),
      ),
    FILES,
  );
  t.none(decoded.filter((x) => !x.ok || x.duration <= 0.02).map((x) => `${x.f}: ok ${x.ok}, ${x.duration} s, error ${x.error}`), "every lesson sound file is served and decodes to real audio");
  t.note("soundDurations", Object.fromEntries(decoded.map((x) => [x.f, x.duration])));
  const icon = await page.evaluate(async () => {
    const links = [...document.querySelectorAll('link[rel~="icon"]')].map((l) => new URL(l.href).pathname);
    const img = new Image();
    img.src = "/brand/app-icon-128.png";
    await img.decode().catch(() => {});
    const res = await fetch("/brand/app-icon-128.png");
    return { links, status: res.status, type: res.headers.get("content-type"), w: img.naturalWidth, h: img.naturalHeight };
  });
  t.eq([icon.status, icon.type, icon.w, icon.h], [200, "image/png", 128, 128], "the app icon is served as a 128 px PNG");
  t.ok(icon.links.includes("/brand/app-icon-128.png"), "the page links the app icon", icon.links.join(","));
  // Sound on: the lesson's own actions fetch their sounds. Start from a known state.
  let s = await d.snap();
  if (s.sound.pressed !== "true") await d.act("sound");
  for (const k of Object.keys(got)) delete got[k];
  await d.sw(); // off
  await d.sw(); // on, lamp dark
  await d.target("tip"); // clip on, lamp lit
  await d.settle(500);
  t.ok(["ff_mode.wav", "ff_probe_dead.wav", "ff_fix.wav"].every((f) => got[f] === 200 || got[f] === 206 || got[f] === 304), "with Sound on, the switch and clip sounds are requested and served", JSON.stringify(got));
  t.none(Object.entries(got).filter(([, status]) => status >= 400).map(([f, status]) => `${f} ${status}`), "no sound request fails");
  // Sound off: nothing more is requested or played.
  await d.act("sound");
  s = await d.snap();
  t.eq(s.sound.pressed, "false", "Sound switched off");
  const before = JSON.stringify(got);
  await d.primary();
  await d.waitScreen("s2");
  await d.pick("predict", 2);
  await d.primary();
  await d.sw();
  await d.settle(400);
  t.eq(JSON.stringify(got), before, "with Sound off, no sound file is requested");
  await d.act("sound");
  t.eq((await d.snap()).sound.pressed, "true", "Sound back on");
});

gate("s5-skip-solve-keeps-seen", { query: "?review=1", reduced: true, timeout: 360000 }, async ({ t, d, shot }) => {
  // Review mode: skip to Screen 5 and solve with hints. 0 XP, and the set stays seen.
  for (let i = 0; i < 4; i += 1) await d.act("skip");
  await d.waitScreen("s5");
  await d.settle(120);
  const original = (await d.shapes()).join(",");
  await d.act("hint");
  await d.act("hint");
  await d.solve();
  let s = await d.snap();
  t.eq([s.solved?.outcome, s.results, s.deal], ["skipped", [L("l2.s5.xpSkipped")], null], "skipped run solved with hints: 0 XP, no deal");
  // Replay in full, hinted again: a different set, +25.
  await d.act("restart");
  await d.toS5();
  const second = (await d.shapes()).join(",");
  t.ok(second !== original, "Replay from start deals a set that has not been on the bench", second);
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results, s.deal], ["assisted", [L("l2.s5.xpAssisted")], L("l2.s5.tryFreshBtn")], "full replay with a hint: +25, one fresh set left");
  // Fresh: the third set, never the original again.
  await d.act("deal");
  const third = (await d.shapes()).join(",");
  t.ok(third !== original && third !== second, "the fresh set is the third one: the set solved in the skipped run never comes back as unseen", third);
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("l2.s5.xpUnaided")]], "the unseen third set, clean: +30");
  await shot("s5-third-set-unaided");
  // A rejected Check stays counted across a skip and Replay.
  await d.reload();
  for (let i = 0; i < 4; i += 1) await d.act("skip");
  await d.waitScreen("s5");
  await d.settle(120);
  const shapes = await d.shapes();
  await d.wire(shapes.indexOf("pale-tips"));
  await d.check();
  await d.act("skip");
  await d.act("restart");
  await d.toS5();
  t.eq((await d.shapes()).join(","), shapes.join(","), "the unsolved attempt comes back with its set");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["recovered", [L("l2.s5.xpRecovered")]], "the rejected Check from before the skip still caps the pass at +25");
});

gate("tick-check-then-hint", { reduced: true }, async ({ t, d }) => {
  await d.toS5();
  const slot = (await d.shapes()).indexOf("tips");
  await d.connect(slot);
  await d.probe();
  await d.sameTick([CHECK, HINT]);
  await d.settle(120);
  const s = await d.snap();
  t.eq([s.solved?.outcome, s.results, s.hint], ["unaided", [L("l2.s5.xpUnaided")], null], "Check then Show hint in one tick: the solve came first, unaided");
});

gate("tick-hint-then-check", { reduced: true }, async ({ t, d }) => {
  await d.toS5();
  const slot = (await d.shapes()).indexOf("tips");
  await d.connect(slot);
  await d.probe();
  await d.sameTick([HINT, CHECK]);
  await d.settle(120);
  const s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["assisted", [L("l2.s5.xpAssisted")]], "Show hint then Check in one tick: the hint came first, assisted");
});

gate("tick-wire-change-then-check", { reduced: true }, async ({ t, d }) => {
  await d.toS5();
  const shapes = await d.shapes();
  await d.connect(shapes.indexOf("tips"));
  await d.probe();
  // The bare wire is swapped in and Check pressed in the same tick: the pass must not carry over.
  await d.sameTick([`[data-control="rack"][data-slot="${shapes.indexOf("strand")}"]`, CHECK]);
  await d.settle(120);
  let s = await d.snap();
  t.eq([s.solved, s.results, s.gapWire, s.observation.check, s.probeChip.reading, s.clips.left.pos], [null, [], "strand", "dark", "none", "open"], "a wire change and Check in one tick: judged on the new wire, clips off, no probe, no credit");
  await d.connect(shapes.indexOf("tips"));
  await d.sameTick(['[data-control="probe"]', CHECK, CHECK, CHECK]);
  await d.settle(120);
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["recovered", [L("l2.s5.xpRecovered")]], "probe and three Checks in one tick: one solve, one result (a recovery, after the rejected Check above)");
  await d.sameTick(['[data-action="deal"]', '[data-action="deal"]']);
  await d.settle(120);
  s = await d.snap();
  t.eq([s.rack.length, s.solved, s.text], [4, null, L("l2.s5.replayTextFresh")], "two presses on Try a fresh cable set deal one set");
});

gate("tick-s2", { reduced: true }, async ({ t, d }) => {
  await d.toS2();
  await d.pick("predict", 0);
  await d.sameTick(['[data-primary="true"]', '[data-primary="true"]', '[data-primary="true"]']);
  await d.settle(120);
  let s = await d.snap();
  t.eq(s.step, "why", "three presses on Next in one tick cannot skip Why?");
  await d.pick("why", 0);
  await d.primary();
  await d.testSamples();
  await d.primary();
  await d.sameTick(['[data-reconcile="1"]', '[data-reconcile="0"]']);
  await d.settle(120);
  s = await d.snap();
  t.eq(s.evidence.map((e) => e.picked), [false, true], "two reconcile presses in one tick: the first one stands");
});

// ── Gate: keyboard only ───────────────────────────────────────────────────────

gate("keyboard-run", {}, async ({ t, page, d, shot }) => {
  const key = async (k) => {
    await page.keyboard.press(k);
    await d.settle(60);
  };
  const go = async (selector, k, label) => {
    const found = await d.tabTo(selector);
    if (!found) t.ok(false, `Tab reaches ${label}`);
    else await key(k);
    return found;
  };
  // Screen 1
  await go('[data-control="clip-target"][data-to="tip"]', "Enter", "Clip on bare copper tip");
  let s = await d.snap();
  t.eq(s.lit, true, "Enter on Clip on bare copper tip lights the lamp");
  t.eq(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), "solid", "the focused clip place shows a focus ring");
  await go('[data-control="switch"]', "Space", "the fort lamp switch");
  t.eq((await d.snap()).lit, false, "Space on the switch turns the lamp off");
  await key("Space");
  await go('[data-primary="true"]', "Enter", "Continue");
  await d.waitScreen("s2");
  await d.settle(200);
  t.eq((await d.snap()).focus, "iw5-heading", "Screen 2: focus on the heading");
  // Screen 2
  await go('input[name="iw5-predict"]', "Space", "the prediction options");
  await key("ArrowDown");
  await key("ArrowDown");
  s = await d.snap();
  t.eq([s.step, s.radios], ["predict", [false, false, true, false]], "Space and arrows pick a prediction without committing");
  await go('[data-primary="true"]', "Enter", "Next");
  await go('input[name="iw5-why"]', "Space", "the reason options");
  await key("ArrowDown");
  await go('[data-primary="true"]', "Space", "Test the samples");
  t.eq((await d.snap()).step, "test", "Space on the step button commits");
  for (const [id, k] of [["foil", "Enter"], ["clip", "Space"], ["wood", "Enter"], ["rubber", "Space"]]) await go(`[data-control="sample"][data-sample="${id}"]`, k, `the ${id} sample`);
  s = await d.snap();
  t.eq([s.samples.map((x) => x.tested), s.primary.ready], [["lit", "lit", "dark", "dark"], true], "four samples tested by keyboard");
  await go('[data-primary="true"]', "Enter", "Next");
  await go('[data-reconcile="0"]', "Enter", "the first explanation");
  s = await d.snap();
  t.eq([s.reconcileBtns, s.primary.ready], [0, true], "Enter picks the explanation");
  t.ok(s.focus !== "body", "focus stays in the lesson after the pick", s.focus);
  await go(".il-depth-toggle", "Enter", "Engineering depth");
  t.eq(await page.evaluate(() => document.querySelector(".il-depth-toggle").getAttribute("aria-expanded")), "true", "Engineering depth opens by keyboard");
  await go('[data-primary="true"]', "Enter", "Continue");
  await d.waitScreen("s3");
  // Screen 3
  await go('[data-control="inspect"][data-layer="copper"]', "Enter", "Inspect copper core");
  await go('[data-control="inspect"][data-layer="jacket"]', "Space", "Inspect plastic jacket");
  await go('[data-control="switch"]', "Space", "the model switch");
  await key("Space");
  s = await d.snap();
  t.eq([s.chips, s.primary.ready], [{ layers: "done", switch: "done" }, true], "Screen 3 finished by keyboard");
  await go('[data-primary="true"]', "Enter", "Continue");
  await d.waitScreen("s4");
  // Screen 4
  await go('[data-action="prof-check"]', "Enter", "Watch Professor check");
  await page.waitForSelector(".iw5-target", { timeout: 8000 });
  await d.settle(100);
  t.ok((await d.snap()).focus !== "body", "focus stays in the lesson when the worked check finishes", (await d.snap()).focus);
  await go('[data-control="probe"]', "Enter", "Test outer jacket cover");
  t.eq((await d.snap()).probeChip.reading, "dark", "Enter probes the jacket");
  await go('[data-control="clip"][data-clip="right"]', "Space", "the right clip");
  t.eq((await d.snap()).s4line, L("l2.s4.success"), "Space moves the right clip onto bare copper");
  await go('[data-primary="true"]', "Enter", "Continue");
  await d.waitScreen("s5");
  await d.settle(200);
  // Screen 5
  const shapes = await d.shapes();
  const stops = [];
  for (let i = 0; i < 14; i += 1) {
    await page.keyboard.press("Tab");
    const id = await page.evaluate(() => {
      const a = document.activeElement;
      return a?.dataset?.control ? [a.dataset.control, a.dataset.clip ?? a.dataset.slot].filter((x) => x !== undefined).join(":") : (a?.dataset?.action ?? null);
    });
    if (id) stops.push(id);
  }
  t.eq(stops.filter((id) => id.startsWith("rack")), ["rack:0", "rack:1", "rack:2", "rack:3"], "Screen 5 Tab order: the four cables in position order, whichever is safe");
  t.note("s5TabStops", stops);
  const slot = shapes.indexOf("tips");
  await go(`[data-control="rack"][data-slot="${slot}"]`, "Enter", "the cable");
  await go('[data-control="clip"][data-clip="left"]', "Enter", "the left clip");
  await go('[data-control="clip"][data-clip="right"]', "Space", "the right clip");
  s = await d.snap();
  t.eq([s.clips.left.pos, s.clips.right.pos, s.lit], ["tip", "tip", true], "both clips onto the end tips by keyboard: lamp lit");
  await go('[data-control="probe"]', "Space", "Probe outer cover");
  t.eq((await d.snap()).probeChip.reading, "dark", "Space probes the cover");
  await go(CHECK, "Enter", "Check fort extension");
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("l2.s5.xpUnaided")]], "the whole lesson by keyboard ends in unaided mastery");
  t.eq(s.focus, "iw5-heading", "focus moves from the pressed button to the heading above the result");
  await shot("keyboard-solved");
  await go('[data-action="coming-soon"]', "Enter", "Coming soon");
  t.eq((await d.snap()).screen, "s5", "Enter on the locked next lesson does nothing");
  await go('[data-action="deal"]', "Enter", "Practice another cable set");
  s = await d.snap();
  t.eq([s.rack.length, s.focus], [4, "iw5-heading"], "a new set by keyboard, focus on the heading");
  await d.tabTo(HINT);
  await key("Enter");
  t.eq((await d.snap()).hint?.level, "1", "Show hint by keyboard");
  await go('[data-action="hint"]', "Enter", "More help");
  s = await d.snap();
  t.eq(s.hint?.level, "2", "More help by keyboard");
  t.ok(s.focus !== "body", "focus stays in the lesson when More help goes away", s.focus);
});

// ── Gates: review repairs after c0f3582 (live region, focus, locked controls, narrow rails, final copy) ─────────────

/** Counts DOM changes inside the polite live region from now on. */
const watchLive = (page) =>
  page.evaluate(() => {
    window.__iwLive?.disconnect();
    window.__iwLiveMuts = 0;
    window.__iwLive = new MutationObserver((list) => (window.__iwLiveMuts += list.length));
    window.__iwLive.observe(document.querySelector('[data-live="true"]'), { childList: true, subtree: true, characterData: true });
  });
const liveMuts = (page) => page.evaluate(() => window.__iwLiveMuts);
/** Records every sound the lesson starts from now on (file names). */
const watchSounds = (page) =>
  page.evaluate(() => {
    window.__iwPlayed = [];
    if (window.__iwPlayPatched) return;
    window.__iwPlayPatched = true;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      window.__iwPlayed.push((this.currentSrc || this.src).split("/").pop());
      return play.call(this);
    };
  });
const played = (page) => page.evaluate(() => window.__iwPlayed.splice(0));

// The same action twice gives the same words twice: each press must change the live region (so it is announced again)
// and each rejected Check must be heard.
gate("live-repeats", { reduced: true, timeout: 360000 }, async ({ t, page, d }) => {
  let s = await d.snap();
  t.eq(s.liveAttrs, ["polite", "true"], "the live region is polite and atomic");
  /** Runs `press` twice and checks both presses changed the live region and left the expected words in it. */
  const twice = async (name, press, want) => {
    for (const n of [1, 2]) {
      const before = (await d.snap()).liveSeq;
      await watchLive(page);
      await press();
      await d.settle(80);
      const after = await d.snap();
      t.ok((await liveMuts(page)) >= 1 && after.liveSeq === before + 1, `${name}, press ${n}: the live region changes, so the line is announced${n === 2 ? " again" : ""}`, `mutations ${await liveMuts(page)}, seq ${before} -> ${after.liveSeq}`);
      t.eq(after.live, want, `${name}, press ${n}: the line`);
    }
  };
  await d.toS4();
  for (let i = 0; i < 3; i += 1) await d.act("prof-check");
  await twice("s4 cover probe", d.probe, L("l2.s4.coverProbeResult"));

  await d.clip("right");
  await d.primary();
  await d.waitScreen("s5");
  await d.settle(120);
  const shapes = await d.shapes();
  const safe = shapes.indexOf("tips");
  const bare = shapes.indexOf("strand");
  await watchSounds(page);
  // Lamp dark: a wire in the gap, clips off.
  await d.wire(safe);
  await played(page);
  await twice("s5 Check with the lamp dark", d.check, L("l2.s5.rejectDark"));
  t.eq(await played(page), ["ff_probe_dead.wav", "ff_probe_dead.wav"], "both rejected Checks are heard");
  // Lamp lit, cover unprobed.
  await d.setClip("left", "tip");
  await d.setClip("right", "tip");
  await played(page);
  await twice("s5 Check with the cover untested", d.check, L("l2.s5.rejectCoverUntested"));
  t.eq(await played(page), ["ff_probe_dead.wav", "ff_probe_dead.wav"], "both rejected Checks are heard (cover untested)");
  await twice("s5 cover probe, dark", d.probe, fill(L("l2.s5.probeDarkLive"), { wire: WIRES[safe] }));
  // Bare wire: lit, probe lit.
  await d.connect(bare);
  await twice("s5 cover probe, lit", d.probe, fill(L("l2.s5.probeLitLive"), { wire: WIRES[bare] }));
  await played(page);
  await twice("s5 Check on exposed metal", d.check, L("l2.s5.rejectBareUnsafe"));
  t.eq(await played(page), ["ff_probe_dead.wav", "ff_probe_dead.wav"], "both rejected Checks are heard (exposed metal)");
  // Six rejected Checks later the safe wire still passes, as a recovery.
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["recovered", [L("l2.s5.xpRecovered")]], "after the rejected Checks the pass pays the +25 XP recovery");
});

// Screen 2: a new step (and the reconcile pick) moves focus to the step, which is a named group. Its name is read once
// from focus; the live region stays quiet for it, so nothing is said twice.
for (const how of ["pointer", "keyboard"]) {
  gate(`s2-step-focus-${how}`, { reduced: true }, async ({ t, page, d }) => {
    const press = async (selector) => {
      if (how === "pointer") return d.poke(selector);
      await page.locator(selector).first().focus();
      await page.keyboard.press("Enter");
      await d.settle();
    };
    const quietStep = async (where, lines) => {
      const s = await d.snap();
      t.eq([s.focusOnStep, s.stepRole, s.stepName], [true, "group", lines.join(" ")], `${where}: focus is on the step, a group named by its own lines`);
      t.eq(s.live, "", `${where}: the live region stays quiet, so the lines are not said twice`);
      return s;
    };
    await d.passS1();
    let s = await d.snap();
    t.eq([s.live, s.stepRole, s.stepName], [L("l2.s2.entryLive"), "group", L("l2.s2.predict.stem")], "Screen 2 entry: announced once, the Predict step is a named group");
    const seq = s.liveSeq;
    await d.pick("predict", 3);
    t.eq((await d.snap()).liveSeq, seq, "picking a prediction announces nothing");
    await press('[data-primary="true"]');
    await quietStep("Predict to Why", [L("l2.s2.why.stem")]);
    await d.pick("why", 0);
    await press('[data-primary="true"]');
    await quietStep("Why to Test", [L("l2.s2.test.text")]);
    await d.sample("foil");
    s = await d.snap();
    t.eq(s.live, fill(L("l2.s2.liveSampleLit"), { sample: SAMPLES.foil }), "a sample across the gap is announced by the live region");
    for (const id of ["clip", "wood", "rubber"]) await d.sample(id);
    await press('[data-primary="true"]');
    await quietStep("Test to Explain", [L("l2.s2.studentDidNotHold"), L("l2.s2.fb.uncertainExplored"), L("l2.s2.reconcile.stem")]);
    await noDisclosureChecks(t, page, "focused Explain step");
    await press('[data-reconcile="1"]');
    s = await quietStep("after the reconcile pick", [`${L("l2.s2.reconcile.opt1")}${L("l2.s2.badgeCheck")}`, L("l2.s2.reconcile.explain")]);
    t.eq([s.prof, s.primary.ready], [L("l2.s2.reconcile.explain"), true], "the explanation is open and Continue is ready");
    // Test with the switch off: the nudge is part of the step's name.
    await d.reload();
    await d.passS1({ leaveOff: true });
    await d.toS2Test({ predict: 2, why: 1 });
    s = await d.snap();
    t.eq([s.focusOnStep, s.stepName, s.live], [true, `${L("l2.s2.test.text")} ${L("l2.s2.test.nudgeSwitchOn")}`, ""], "Test opened with the switch off: the step's name carries the switch nudge");
  });
}

// Focus rings on the Screen 2 choices: 3 px for the keyboard at 1x pixel density, none for a mouse click.
for (const mode of [{ name: "normal" }, { name: "forced", forced: true }]) {
  gate(`s2-focus-rings-${mode.name}`, { reduced: true, forced: !!mode.forced }, async ({ t, page, d }) => {
    const ring = (selector) =>
      page.evaluate((selector) => {
        const el = document.querySelector(selector);
        const cs = getComputedStyle(el);
        return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth), dpr: devicePixelRatio };
      }, selector);
    const shown = (r) => r.style === "solid" && r.width >= 2.5;
    await d.passS1();
    for (const group of ["predict", "why"]) {
      // Mouse: a click on an option draws no ring.
      await d.poke(`.il-options label.il-option:nth-child(2)`);
      let r = await ring(`.il-options label.il-option:nth-child(2)`);
      t.ok(!shown(r) && (r.style === "none" || r.width === 0), `${group}: a mouse click on an option draws no focus ring`, JSON.stringify(r));
      // Keyboard: arrow to the next option.
      await page.keyboard.press("ArrowDown");
      await d.settle();
      r = await ring(`.il-options label.il-option:has(input:focus)`);
      t.ok(shown(r) && r.dpr === 1, `${group}: the keyboard focus ring is solid and 2.5 px or more at 1x`, JSON.stringify(r));
      await d.primary();
    }
    await d.testSamples();
    await d.primary();
    await d.poke('[data-primary="true"]');
    await page.keyboard.press("Shift+Tab");
    await d.settle();
    let s = await d.snap();
    let r = await ring("[data-reconcile]:focus");
    t.ok(shown(r), "reconcile choice: the keyboard focus ring is solid and 2.5 px or more at 1x", `${JSON.stringify(r)} focus ${s.focus}`);
    const box = await page.locator('[data-reconcile="0"]').boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    r = await ring('[data-reconcile="0"]');
    t.ok(!shown(r), "reconcile choice: a mouse press draws no focus ring", JSON.stringify(r));
    await page.mouse.up();
  });
}

// Locked controls say why, and a finished Screen 5 leaves no dead Tab stops.
gate("locked-controls-described", { query: "?review=1", reduced: true, timeout: 360000 }, async ({ t, page, d }) => {
  const LOCKED = L("l2.status.controlsLocked");
  await d.passS1();
  let s = await d.snap();
  t.eq([s.swLocked, s.swDesc, s.sampleDescs], [true, [LOCKED, L("l2.s2.lockPredict")], Array(4).fill([LOCKED, L("l2.s2.lockPredict")])], "Screen 2 Predict: the locked switch and samples are described by the lock chip and the lock line");
  await d.pick("predict", 2);
  await d.primary();
  s = await d.snap();
  t.eq([s.swDesc, s.sampleDescs[0]], [[LOCKED, L("l2.s2.lockWhy")], [LOCKED, L("l2.s2.lockWhy")]], "Screen 2 Why: the same, with the Why lock line");
  await d.pick("why", 1);
  await d.primary();
  s = await d.snap();
  t.eq([s.swLocked, s.swDesc, s.sampleDescs], [false, [], Array(4).fill([])], "Screen 2 Test: live controls carry no lock description");
  await d.testSamples();
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  await d.primary();
  await d.waitScreen("s3");
  await d.passS3();
  s = await d.snap();
  const lock4 = [LOCKED, L("l2.s4.lockContinue")];
  t.eq([s.swDesc, s.clipDescs, s.probeDescs], [lock4, { left: [fill(L("l2.s5.clipStateJacket"), { side: SIDES.left }), ...lock4], right: [fill(L("l2.s5.clipStateJacket"), { side: SIDES.right }), ...lock4] }, [PROBE_TEXT.none, ...lock4]], "Screen 4 entry: the locked switch, clips and probe are described by the lock chip and the lock line");
  t.none([...s.swDesc, ...Object.values(s.clipDescs).flat(), ...s.probeDescs].filter((x) => x.startsWith("missing #")), "every description points at text on the page");
  await d.profCheck();
  s = await d.snap();
  t.eq([s.swDesc, s.clipDescs.left.length, s.probeDescs], [[], 1, [PROBE_TEXT.none]], "Screen 4 repair: live controls carry only their own description");
  await d.probe();
  await d.clip("right");
  // Screen 4 solved: the bench is finished, so its four locked controls leave the Tab order.
  s = await d.snap();
  t.eq([s.primary.ready, s.swLocked, s.clips.left.locked, s.clips.right.locked, s.probe.locked, s.stageTabStops], [true, true, true, true, true, []], "Screen 4 solved: switch, clips and probe are locked and out of the Tab order");
  await page.locator('[data-action="sound"]').focus();
  await page.keyboard.press("Tab");
  t.eq((await d.snap()).focus, "primary", "Screen 4 solved: Tab from Sound goes straight to Continue");
  await d.primary();
  await d.waitScreen("s5");
  await d.settle(120);
  s = await d.snap();
  t.eq([s.primary.ready, s.primaryDesc], [false, [L("l2.s5.prompt")]], "Screen 5 entry: the locked Check fort extension is described by the task line");
  const open5 = (side) => fill(L("l2.s5.clipStateOpen"), { side: SIDES[side] });
  t.eq([s.clips.left.locked, s.clips.right.locked, s.probe.locked, s.clipDescs, s.probeDescs], [true, true, true, { left: [open5("left"), L("l2.s5.prompt")], right: [open5("right"), L("l2.s5.prompt")] }, [PROBE_TEXT.none, L("l2.s5.prompt")]], "Screen 5 entry, no wire picked: the locked clips and cover probe say their state, then the task line that asks for a wire");
  await d.wire(0);
  s = await d.snap();
  t.eq([s.primary.ready, s.primaryDesc], [true, []], "a wire in the gap: Check is ready and carries no lock description");
  t.eq([s.clips.left.locked, s.probe.locked, s.clipDescs.left.length, s.probeDescs.length], [false, false, 1, 1], "a wire in the gap: clips and probe are live and carry only their own description");
  t.none(await railTargets(page), "every top bar and rail target is 44 px or more, the QA Next page button included");

  // Solved: Tab goes from Sound straight to the rail's buttons.
  const tabOrder = async (count) => {
    await page.locator('[data-action="sound"]').focus();
    const order = [];
    for (let i = 0; i < count; i += 1) {
      await page.keyboard.press("Tab");
      order.push((await d.snap()).focus);
    }
    return order;
  };
  await d.solve();
  s = await d.snap();
  t.eq(s.stageTabStops, [], "Screen 5 solved: no stage control is left in the Tab order");
  t.eq(await tabOrder(3), ["deal", "coming-soon", "restart"], "Screen 5 solved: Tab from Sound goes to the next-set button, the locked next lesson and Replay");
  // Skipped recap (the bench still shows its rack and probe, all locked).
  await d.act("restart");
  await d.toS5();
  await d.act("skip");
  s = await d.snap();
  t.eq([s.ended, s.rack.length, s.rack.every((c) => c.locked), s.stageTabStops], [true, 4, true, []], "Screen 5 skipped: rack, probe, clips and switch are locked and out of the Tab order");
  t.eq(await tabOrder(2), ["coming-soon", "restart"], "Screen 5 skipped: Tab from Sound goes to the rail's buttons");
});

// Screen 4, final copy: the static check's button says what the next press does, and the lock line under Continue
// names what is still missing, in both orders.
gate("s4-static-labels-and-locks", { reduced: true }, async ({ t, page, d, shot }) => {
  await d.toS4();
  let s = await d.snap();
  t.eq([s.profBtnLabel, s.lock, s.profSteps, s.live], [L("l2.s4.traceBtn"), L("l2.s4.lockContinue"), ["todo", "todo"], L("l2.s4.entryLive")], "entry: Watch Professor check, locked until the check and the repair");
  await shot("s4-static-press0");
  await d.act("prof-check");
  s = await d.snap();
  t.eq([s.profBtnLabel, s.profBtn, s.lock, s.profSteps], [L("l2.s4.traceNextBtn"), { waiting: false }, L("l2.s4.lockContinue"), ["current", "todo"]], "press 1: step 1 on show, the button now says Next: Probe outer jacket");
  await shot("s4-static-press1");
  await d.act("prof-check");
  s = await d.snap();
  t.eq([s.profBtnLabel, s.profBtn, s.lock, s.profSteps], [L("l2.s4.traceHandoverBtn"), { waiting: false }, L("l2.s4.lockContinue"), ["done", "current"]], "press 2: step 2 on show, the button now says Start your wire check");
  await copyChecks(t, page, "s4 static step 2");
  await railFits(t, page, "s4 static step 2");
  await shot("s4-static-press2");
  await d.act("prof-check");
  s = await d.snap();
  t.eq([s.profBtnLabel, s.profBtn, s.lock, s.profSteps, s.lit], [null, null, L("l2.s4.lockFixClip"), ["done", "done"], false], "press 3: the bench is handed over; lamp dark and cover unprobed, so the lock asks for both");
  // Lamp first.
  await d.clip("right");
  s = await d.snap();
  t.eq([s.lit, s.probeChip.reading, s.primary.ready, s.lock, s.primaryDesc], [true, "none", false, L("l2.s4.lockProbeCover"), [L("l2.s4.lockProbeCover")]], "lamp lit, cover unprobed: the lock asks for the cover probe");
  await d.sw();
  s = await d.snap();
  t.eq([s.lit, s.lock], [false, L("l2.s4.lockFixClip")], "switched off before probing: the lock asks for both again");
  await d.sw();
  await d.probe();
  s = await d.snap();
  t.eq([s.primary.ready, s.lock, s.prompt], [true, null, L("l2.s4.promptSolved")], "lamp first, probe second: finished, no lock line");
  // Probe first.
  await d.reload();
  await d.toS4();
  for (let i = 0; i < 3; i += 1) await d.act("prof-check");
  await d.probe();
  s = await d.snap();
  t.eq([s.lit, s.probeChip.reading, s.primary.ready, s.lock], [false, "dark", false, L("l2.s4.lockLightLamp")], "cover probed, lamp dark: the lock asks for the lamp");
  await d.clip("left");
  s = await d.snap();
  t.eq([s.lit, s.lock], [false, L("l2.s4.lockLightLamp")], "a clip moved onto the jacket: still asks for the lamp");
  await shot("s4-lock-light-lamp");
  await d.clip("left");
  await d.clip("right");
  s = await d.snap();
  t.eq([s.lit, s.primary.ready, s.lock], [true, true, null], "probe first, lamp second: finished, no lock line");
});

// The animated check keeps one label and rests while it runs.
gate("s4-animated-label", {}, async ({ t, d }) => {
  await d.toS4();
  await d.act("prof-check");
  let s = await d.snap();
  t.eq([s.profBtnLabel, s.profBtn], [L("l2.s4.traceBtn"), { waiting: true }], "animated check, step 1: the one label, resting");
  await d.settle(1500);
  s = await d.snap();
  t.eq([s.profSteps, s.profBtnLabel, s.profBtn], [["done", "current"], L("l2.s4.traceBtn"), { waiting: true }], "animated check, step 2: the same label, still resting");
});

// Skipped runs, final copy: once unaided mastery is earned or no cable set is left, the skip lines say further rounds
// stay practice for 0 XP; until then they still invite a clean replay.
gate("s5-skipped-exhausted", { query: "?review=1", reduced: true, timeout: 480000 }, async ({ t, page, d, shot }) => {
  const skipToS5 = async () => {
    for (let i = 0; i < 4; i += 1) await d.act("skip");
    await d.waitScreen("s5");
    await d.settle(120);
  };
  // No mastery: three skipped solves. The first two still promise XP; the third leaves no set.
  for (let n = 1; n <= 3; n += 1) {
    await skipToS5();
    if (n === 1) {
      await d.act("skip");
      let r = await d.snap();
      t.eq([r.text, r.live, r.results], [L("l2.s5.skippedRecap"), L("l2.s5.skippedRecap"), [L("l2.s5.xpSkipped")]], "first skip on Screen 5: the plain recap, a clean run can still earn XP");
      await d.act("restart");
      await skipToS5();
    }
    await d.solve();
    const s = await d.snap();
    const line = n < 3 ? "l2.s5.skippedPriorSolved" : "l2.s5.skippedPriorSolvedExhausted";
    t.eq([s.solved, s.results, s.deal], [{ outcome: "skipped", line: L(line) }, [L("l2.s5.xpSkipped")], null], `skipped solve ${n}: ${n < 3 ? "a clean replay can still earn XP" : "no set is left, further rounds stay practice for 0 XP"}`);
    t.has(s.live, L(line), `skipped solve ${n}: the same line is announced`);
    if (n === 3) {
      await copyChecks(t, page, "s5 skipped solve, exhausted");
      await railFits(t, page, "s5 skipped solve, exhausted");
      await shot("s5-skipped-solved-exhausted");
    }
    await d.act("restart");
  }
  await skipToS5();
  let s = await d.snap();
  t.eq(s.text, L("l2.s5.replayTextPractice"), "the fourth entry is practice");
  t.lacks(s.rail, ["score", "Score"], "the practice entry cites no score: none was earned");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.live, s.results], [L("l2.s5.skippedRecapExhausted"), L("l2.s5.skippedRecapExhausted"), [L("l2.s5.xpSkipped")]], "a skip on the practice round: further rounds stay practice for 0 XP");
  await copyChecks(t, page, "s5 skipped recap, exhausted");
  await shot("s5-skipped-recap-exhausted");
});

gate("s5-skipped-after-mastery", { query: "?review=1", reduced: true, timeout: 360000 }, async ({ t, d }) => {
  await d.toS5();
  await d.solve();
  let s = await d.snap();
  t.eq(s.solved?.outcome, "unaided", "unaided mastery first");
  await d.act("restart");
  for (let i = 0; i < 4; i += 1) await d.act("skip");
  await d.waitScreen("s5");
  await d.settle(120);
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "skipped", line: L("l2.s5.skippedPriorSolvedExhausted") }, [L("l2.s5.xpSkipped"), L("l2.s5.bestUnaided")]], "a skipped solve after mastery: practice only from here, session best kept");
  await d.act("restart");
  for (let i = 0; i < 4; i += 1) await d.act("skip");
  await d.waitScreen("s5");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results], [L("l2.s5.skippedRecapExhausted"), [L("l2.s5.xpSkipped"), L("l2.s5.bestUnaided")]], "a skip on Screen 5 after mastery: the exhausted recap, session best kept");
});

// Narrow rails. Screen 2 on a short window (960 to 1100 wide, 640 to 680 tall) and Screen 4's longest repair states
// (probe note, switch off, clips on the jacket) from 640 to 800 tall, every pixel, in normal and forced colours.
const railProbe = (page) =>
  page.evaluate(() => {
    const body = document.querySelector(".il-card-body");
    const br = body.getBoundingClientRect();
    const se = document.scrollingElement;
    const shown = (el) => getComputedStyle(el).display !== "none" && el.getBoundingClientRect().width > 1 && el.getBoundingClientRect().height > 1;
    const parts = [...body.querySelectorAll("p, li, button, label, .il-evidence, .il-prof, .il-guess, .il-summary")].filter(shown).map((el) => el.getBoundingClientRect());
    const buttons = [...document.querySelectorAll(".il-primary button")].map((b) => b.getBoundingClientRect());
    const targets = [...document.querySelectorAll(".sio-rail button, .sio-rail label.il-option")].filter(shown).map((el) => el.getBoundingClientRect());
    return {
      overflow: Math.round(body.scrollHeight - body.clientHeight),
      scrollTop: Math.round(body.scrollTop),
      pageScroll: Math.max(0, se.scrollHeight - innerHeight, se.scrollWidth - innerWidth, Math.round(se.scrollTop)),
      buttonsInView: buttons.length > 0 && buttons.every((r) => r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth),
      clipped: parts.filter((r) => r.bottom > br.bottom + 1 || r.top < br.top - 1 || r.right > br.right + 1 || r.left < br.left - 1).length,
      minTarget: targets.length ? Math.min(...targets.map((r) => Math.min(r.width, r.height))) : null,
    };
  });
/** Resizes through every window size given and lists the ones where the rail does not fit. */
async function railSweep(page, d, widths, heights, base) {
  const bad = [];
  let count = 0;
  for (const width of widths)
    for (const height of heights) {
      await page.setViewportSize({ width, height });
      await d.settle(40);
      const m = await railProbe(page);
      count += 1;
      const why = [];
      if (m.overflow > 1) why.push(`rail overflow ${m.overflow} px`);
      if (m.scrollTop !== 0) why.push(`rail scrolled ${m.scrollTop} px`);
      if (m.pageScroll) why.push(`page scrolls ${m.pageScroll} px`);
      if (!m.buttonsInView) why.push("rail button out of view");
      if (m.clipped) why.push(`${m.clipped} parts clipped`);
      if (m.minTarget !== null && m.minTarget < 43.9) why.push(`target ${m.minTarget} px`);
      if (why.length) bad.push(`${width}x${height}: ${why.join(", ")}`);
    }
  await page.setViewportSize(base);
  await d.settle(120);
  return { bad, count };
}
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
for (const scheme of BAND_SCHEMES) {
  const opts = { forced: !!scheme.forced, scheme: scheme.scheme ?? "light", reduced: true, timeout: 720000 };
  gate(`s2-narrow-short-${scheme.name}`, { ...opts, width: 1024, height: 660 }, async ({ t, page, d, shot }) => {
    const base = { width: 1024, height: 660 };
    const sweep = () => railSweep(page, d, [960, 1024, 1100], range(640, 680), base);
    let first = true;
    for (const [p, w, r] of [[3, 0, 1], [1, 2, 0], [2, 1, 0]]) {
      if (!first) await d.reload();
      const where = `predict ${p}, why ${w}, pick ${r}`;
      await d.passS1();
      if (first) {
        let b = await sweep();
        t.none(b.bad, `Predict step: the narrow rail fits at ${b.count} window sizes (960 to 1100 wide, 640 to 680 tall)`);
        await d.pick("predict", p);
        await d.primary();
        b = await sweep();
        t.none(b.bad, `Why step: the narrow rail fits at ${b.count} window sizes`);
        await d.pick("why", w);
        await d.primary();
      } else await d.toS2Test({ predict: p, why: w });
      await d.testSamples();
      let b = await sweep();
      t.none(b.bad, `${where}: Test step, all tested: the narrow rail fits at ${b.count} window sizes`);
      await d.primary();
      b = await sweep();
      t.none(b.bad, `${where}: before the pick the narrow rail fits with no scroll or clipping at ${b.count} window sizes`);
      const s = await d.snap();
      t.eq([s.reconcileBtns, (await explainState(page)).recap], [2, [true, true, true]], `${where}: both choices and both recap cards are on show before the pick`);
      if (first) {
        await page.setViewportSize({ width: 1024, height: 640 });
        await shot("s2-1024x640-before-pick");
        await page.setViewportSize(base);
        await d.settle(120);
      }
      await d.poke(`[data-reconcile="${r}"]`);
      await d.settle(120);
      b = await sweep();
      t.none(b.bad, `${where}: after the pick, depth closed, the narrow rail fits at ${b.count} window sizes`);
      await d.poke(".il-depth-toggle");
      await d.settle(140);
      b = await sweep();
      t.none(b.bad, `${where}: after the pick, depth open, the narrow rail fits at ${b.count} window sizes`);
      if (first) {
        await page.setViewportSize({ width: 1024, height: 640 });
        await shot("s2-1024x640-depth-open");
        await page.setViewportSize(base);
        await d.settle(120);
      }
      first = false;
    }
  });
  // The same walk with the lesson fonts blocked (s4-fallback-fonts-*): every line is set in the fallback font.
  for (const noFonts of [false, true])
  gate(`${noFonts ? "s4-fallback-fonts" : "s4-detour-fit"}-${scheme.name}`, { ...opts, noFonts, width: 1024, height: 730, timeout: 1200000 }, async ({ t, page, d, shot }) => {
    if (noFonts) t.eq(await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded" && !/iw5-fallback/.test(f.family)).map((f) => f.family)), [], "no lesson web font loaded: every line is set in the fallback font");
    const base = { width: 1024, height: 730 };
    const sweep = () => railSweep(page, d, [960, 1024, 1100, 1280], range(640, 800), base);
    const stop = async (name, want) => {
      const s = await d.snap();
      t.eq([s.prompt, s.s4line, s.probeNote], want, `${name}: the chip, the repair line and the probe note on show`);
      const b = await sweep();
      t.none(b.bad, `${name}: the rail fits with no scroll or clipping at ${b.count} window sizes (960 to 1280 wide, 640 to 800 tall)`);
    };
    const NOTE = L("l2.s4.coverProbeNote");
    await d.toS4();
    let b = await sweep();
    t.none(b.bad, `entry: the rail fits at ${b.count} window sizes`);
    await d.act("prof-check");
    await d.act("prof-check");
    b = await sweep();
    t.none(b.bad, `worked check, step 2 with the probe note: the rail fits at ${b.count} window sizes`);
    await d.act("prof-check");
    await stop("repair as dealt", [L("l2.s4.prompt"), null, NOTE]);
    await d.sw();
    await stop("switch off, right clip on the jacket", [L("l2.s4.promptSwitchAndClips"), L("l2.s4.wrongSwitchAndJacket"), NOTE]);
    await page.setViewportSize({ width: 1024, height: 720 });
    await shot("s4-detour-1024x720");
    await page.setViewportSize(base);
    await d.settle(120);
    await d.clip("left");
    await stop("switch off, both clips on the jacket", [L("l2.s4.promptSwitchAndClips"), L("l2.s4.wrongSwitchAndJacket"), NOTE]);
    await d.sw();
    await stop("switch on, both clips on the jacket", [L("l2.s4.promptBothClips"), L("l2.s4.wrongBothOnJacket"), NOTE]);
    await d.probe();
    await d.clip("right");
    await stop("probed, left clip on the jacket", [L("l2.s4.promptLeftClip"), L("l2.s4.wrongLeftOnJacket"), NOTE]);
    await d.clip("left");
    await stop("finished after a detour", [L("l2.s4.promptSolved"), L("l2.s4.successRestored"), NOTE]);
  });
}

// ── Gates: tours (geometry, rail, copy, modes) ────────────────────────────────

const FALLBACK_HEIGHTS = [640, 800];
const FALLBACK_WIDTHS = [960, 1024, 1100, 1280];

// ── Forced colours: bench edges against the system Canvas ───────────────────────

/** A screenshot as raw pixels (8-bit RGB or RGBA PNG, not interlaced). */
function decodePng(buf) {
  let at = 8;
  let width = 0;
  let height = 0;
  let channels = 4;
  const idat = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    const data = buf.subarray(at + 8, at + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || (data[9] !== 2 && data[9] !== 6) || data[12] !== 0) throw new Error("unsupported PNG");
      channels = data[9] === 6 ? 4 : 3;
    } else if (type === "IDAT") idat.push(data);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i += 1) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= channels ? px[y * stride + i - channels] : 0;
      const b = y > 0 ? px[(y - 1) * stride + i] : 0;
      const c = y > 0 && i >= channels ? px[(y - 1) * stride + i - channels] : 0;
      const pa = Math.abs(b - c);
      const pb = Math.abs(a - c);
      const pc = Math.abs(a + b - 2 * c);
      const pred = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      px[y * stride + i] = (x + pred) & 255;
    }
  }
  return { width, height, at: (x, y) => [px[(y * width + x) * channels], px[(y * width + x) * channels + 1], px[(y * width + x) * channels + 2]] };
}
const luminance = ([r, g, b]) => [r, g, b].map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => (Math.max(luminance(a), luminance(b)) + 0.05) / (Math.min(luminance(a), luminance(b)) + 0.05);
/**
 * Walks each scan line (stage units, from bare bench towards a part) across a screenshot: where the line first leaves
 * the bench colour, the edge it meets (that pixel or the two after it) must stand 3:1 or more against the bench.
 */
async function edgeScans(page, scans) {
  const box = await page.evaluate(() => {
    const r = document.querySelector("svg.il-art").getBoundingClientRect();
    return { left: r.left, top: r.top, k: r.width / 880 };
  });
  const img = decodePng(await page.screenshot());
  return scans.map(({ name, from, to }) => {
    const steps = Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) * box.k);
    const line = Array.from({ length: steps + 1 }, (_, i) => img.at(Math.round(box.left + (from[0] + ((to[0] - from[0]) * i) / steps) * box.k), Math.round(box.top + (from[1] + ((to[1] - from[1]) * i) / steps) * box.k)));
    const bench = line[0];
    const first = line.findIndex((c) => contrast(c, bench) >= 1.25);
    const edge = first < 0 ? 0 : Math.max(...line.slice(first, first + 3).map((c) => contrast(c, bench)));
    return { name, ratio: Math.round(edge * 100) / 100, bench: bench.join(",") };
  });
}
/** Bench parts that stand on the bare bench, with a scan line that reaches each from clear bench. */
const EDGE_SCANS = {
  wire: [
    { name: "wire jacket", from: [340, 416], to: [340, 440] },
    { name: "jacket collar", from: [318, 416], to: [318, 440] },
  ],
  bench: [
    { name: "return wire, right", from: [744, 400], to: [770, 400] },
    { name: "return wire, left", from: [14, 330], to: [40, 330] },
  ],
  openClip: [
    // Both lines keep off the clip control's own border at every scale (its box is 44 px or 44 units, whichever is more).
    { name: "open clip jaw", from: [232, 444], to: [232, 464] },
    { name: "clip grip", from: [227, 497], to: [244, 497] },
  ],
};
for (const scheme of BAND_SCHEMES.filter((m) => m.forced)) {
  gate(`forced-edges-${scheme.name}`, { forced: true, scheme: scheme.scheme ?? "light", reduced: true, width: 1280, height: 720, timeout: 240000 }, async ({ t, page, d, shot }) => {
    const check = async (where, scans) => {
      for (const size of [{ width: 1280, height: 720 }, { width: 960, height: 640 }, { width: 1440, height: 900 }]) {
        await page.setViewportSize(size);
        await d.settle(160);
        const got = await edgeScans(page, scans);
        t.none(got.filter((g) => g.ratio < 3).map((g) => `${g.name} ${g.ratio}:1 on ${g.bench}`), `${where} at ${size.width}x${size.height}: ${scans.map((x) => x.name).join(", ")} stand 3:1 or more against the bench`);
      }
      await page.setViewportSize({ width: 1280, height: 720 });
      await d.settle(160);
    };
    await check("Screen 1", [...EDGE_SCANS.wire, ...EDGE_SCANS.bench]);
    await shot("s1");
    await d.toS5();
    let s = await d.snap();
    t.eq([s.clips.left.pos, s.clips.right.pos], ["open", "open"], "Screen 5 entry: both clips rest open");
    await check("Screen 5 entry", [...EDGE_SCANS.bench, ...EDGE_SCANS.openClip]);
    await d.wire(s.rack.find((c) => c.shape === "tips").slot);
    s = await d.snap();
    t.eq(s.gapWire, "tips", "the insulated wire lies in the gap");
    await check("Screen 5, insulated wire in the gap", [...EDGE_SCANS.wire, ...EDGE_SCANS.bench, ...EDGE_SCANS.openClip]);
    await shot("s5-insulated-wire");
  });
}

// ── Lesson fonts blocked: the rail still fits in the system fallback font ───────

for (const scheme of BAND_SCHEMES) {
  gate(`s2-fallback-fonts-${scheme.name}`, { forced: !!scheme.forced, scheme: scheme.scheme ?? "light", reduced: true, noFonts: true, width: 1024, height: 700, timeout: 1500000 }, async ({ t, page, d, shot }) => {
    const base = { width: 1024, height: 700 };
    t.eq(await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded" && !/iw5-fallback/.test(f.family)).map((f) => f.family)), [], "no lesson web font loaded: every line is set in the fallback font");
    const sizes = `${FALLBACK_WIDTHS[0]} to ${FALLBACK_WIDTHS.at(-1)} wide, ${FALLBACK_HEIGHTS[0]} to ${FALLBACK_HEIGHTS[1]} tall`;
    const sweep = () => railSweep(page, d, FALLBACK_WIDTHS, range(FALLBACK_HEIGHTS[0], FALLBACK_HEIGHTS[1]), base);
    let first = true;
    for (const [p, w, r] of [[3, 0, 1], [1, 2, 0], [2, 1, 0]]) {
      if (!first) await d.reload();
      const where = `predict ${p}, why ${w}, pick ${r}`;
      await d.passS1();
      if (first) {
        let b = await sweep();
        t.none(b.bad, `Predict step: the rail fits at ${b.count} window sizes (${sizes})`);
        await d.pick("predict", p);
        await d.primary();
        b = await sweep();
        t.none(b.bad, `Why step: the rail fits at ${b.count} window sizes`);
        await d.pick("why", w);
        await d.primary();
      } else await d.toS2Test({ predict: p, why: w });
      await d.testSamples();
      await d.primary();
      let b = await sweep();
      t.none(b.bad, `${where}: before the pick the rail fits at ${b.count} window sizes (${sizes})`);
      await d.poke(`[data-reconcile="${r}"]`);
      await d.settle(120);
      b = await sweep();
      t.none(b.bad, `${where}: depth closed, the rail fits at ${b.count} window sizes`);
      await d.poke(".il-depth-toggle");
      await d.settle(140);
      b = await sweep();
      t.none(b.bad, `${where}: depth open, the rail fits at ${b.count} window sizes`);
      if (first) {
        await page.setViewportSize({ width: 1024, height: 681 });
        await shot("s2-1024x681-depth-open-fallback-font");
        await page.setViewportSize(base);
        await d.settle(120);
      }
      first = false;
    }
  });
}

// ── Page zoom and text zoom: the lesson reflows ─────────────────────────────────

/**
 * The reflowed lesson as rendered: no sideways page scroll, the rail under the bench and not clipped, and every
 * control (stage, rail, top bar) can be scrolled into view and then hits itself at its centre.
 */
function reflowProbe(page) {
  return page.evaluate(async () => {
    const se = document.scrollingElement;
    const root = document.querySelector(".iw5-root");
    const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
    const body = document.querySelector(".il-card-body");
    const bench = rect(".il-bench");
    const rail = rect(".sio-rail");
    const wrap = document.querySelector(".il-stage-wrap");
    const out = {
      reflow: root.dataset.reflow ?? null,
      zoom: root.style.zoom || null,
      pageX: Math.max(0, se.scrollWidth - innerWidth),
      pageY: Math.max(0, se.scrollHeight - innerHeight),
      stacked: rail.top >= bench.bottom - 1,
      split: rail.left >= bench.right - 1,
      railOverflow: Math.round(body.scrollHeight - body.clientHeight),
      shell: Math.round(root.getBoundingClientRect().height),
      stage: Math.round(rect(".il-stage").width),
      benchScroll: Math.max(0, wrap.scrollWidth - wrap.clientWidth),
      benchSpill: Math.max(0, ...[".sio-bench-pane", ".il-bench", ".il-stage-wrap"].map((sel) => { const el = document.querySelector(sel); return el.scrollHeight - el.clientHeight; }), Math.round(rect(".il-stage").bottom - bench.bottom), Math.round(rect(".il-stage").bottom - rail.top)),
      progress: [...document.querySelectorAll(".sio-progress > *")].map((el) => Math.round(el.getBoundingClientRect().width)),
      moreX: document.querySelector(".iw5-bench").dataset.moreX ?? null,
      moreWant: [wrap.scrollLeft > 2 ? "left" : "", wrap.scrollLeft + wrap.clientWidth < wrap.scrollWidth - 2 ? "right" : ""].filter(Boolean).join(" ") || null,
      inner: [innerWidth, innerHeight, devicePixelRatio],
      unreachable: [],
    };
    const controls = [...document.querySelectorAll(".il-stage .il-hit, .sio-chrome a, .sio-chrome button, .sio-rail button, .sio-rail label.il-option")].filter((el) => el.getBoundingClientRect().width > 0);
    for (const el of controls) {
      el.scrollIntoView({ block: "center", inline: "center" });
      await new Promise((done) => requestAnimationFrame(() => done()));
      const r = el.getBoundingClientRect();
      const got = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const inView = r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
      if (!inView || !got || !(el.contains(got) || got.closest(".il-hit, a, button, label") === el)) out.unreachable.push(`${(el.getAttribute("aria-label") ?? el.textContent).trim().slice(0, 28)} ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    out.count = controls.length;
    wrap.scrollLeft = 0;
    se.scrollTo(0, 0);
    await new Promise((done) => requestAnimationFrame(() => done()));
    return out;
  });
}

/** The height of the first letter of an element's text as drawn, in screen px. */
const glyphHeights = (page, selectors) =>
  page.evaluate((selectors) => selectors.map((sel) => {
    const el = document.querySelector(sel);
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node && !node.textContent.trim()) node = walker.nextNode();
    const range = document.createRange();
    const at = node.textContent.search(/\S/);
    range.setStart(node, at);
    range.setEnd(node, at + 1);
    return +range.getBoundingClientRect().height.toFixed(2);
  }), selectors);

const REFLOW_MODES = [
  { name: "853x533", width: 853, height: 533, what: "1280x800 at 150% page zoom" },
  { name: "640x360", width: 640, height: 360, what: "1280x720 at 200% page zoom" },
  { name: "640x400-forced-dark", width: 640, height: 400, forced: true, scheme: "dark", what: "1280x800 at 200% page zoom, forced dark colours" },
  { name: "480x360", width: 480, height: 360, what: "narrower than the 566 px stage: only the bench scrolls sideways", benchScroll: true },
  { name: "1024x442", width: 1024, height: 442, what: "short window, the size of 1280x640 at 125% browser zoom" },
  { name: "1024x506", width: 1024, height: 506, what: "short window, the size of 1280x720 at 125% browser zoom" },
  { name: "1024x512-forced-dark", width: 1024, height: 512, forced: true, scheme: "dark", what: "short window, forced dark colours" },
  { name: "1280x535", width: 1280, height: 535, what: "the tallest window that reflows" },
  { name: "960x496", width: 960, height: 496, what: "short window, the size of 1920x1080 at 200%" },
  { name: "real-125-1280x640", width: 1280, height: 640, realZoom: { window: [1280, 640], factor: 1.25 }, what: "real Chromium at 125% page zoom in a 1280x640 window" },
  { name: "real-125-1280x720", width: 1280, height: 720, realZoom: { window: [1280, 720], factor: 1.25 }, what: "real Chromium at 125% page zoom in a 1280x720 window" },
  { name: "real-150-1280x640", width: 1280, height: 640, realZoom: { window: [1280, 640], factor: 1.5 }, what: "real Chromium at 150% page zoom in a 1280x640 window" },
  { name: "real-175-1280x640", width: 1280, height: 640, realZoom: { window: [1280, 640], factor: 1.75 }, what: "real Chromium at 175% page zoom in a 1280x640 window" },
  { name: "real-200-1280x640", width: 1280, height: 640, realZoom: { window: [1280, 640], factor: 2 }, what: "real Chromium at 200% page zoom in a 1280x640 window" },
  { name: "real-200-1280x720", width: 1280, height: 720, realZoom: { window: [1280, 720], factor: 2 }, what: "real Chromium at 200% page zoom in a 1280x720 window" },
  { name: "text-150", width: 1280, height: 800, rootFont: 150, what: "browser text size 150% at 1280x800" },
  { name: "text-200", width: 1280, height: 800, rootFont: 200, what: "browser text size 200% at 1280x800" },
];
for (const mode of REFLOW_MODES) {
  gate(`zoom-reflow-${mode.name}`, { width: mode.width, height: mode.height, forced: !!mode.forced, scheme: mode.scheme ?? "light", rootFont: mode.rootFont ?? 0, realZoom: mode.realZoom ?? null, reduced: true, timeout: 420000 }, async ({ t, page, d, shot, opts }) => {
    const ratio = mode.rootFont ? mode.rootFont / 100 : 1;
    t.note("mode", mode.what);
    if (mode.realZoom) {
      const inner = (await reflowProbe(page)).inner;
      t.note("inner", inner);
      t.eq([inner[0], inner[2]], [Math.round(mode.realZoom.window[0] / mode.realZoom.factor), mode.realZoom.factor], `real browser zoom: the window is ${Math.round(mode.realZoom.window[0] / mode.realZoom.factor)} CSS px wide at pixel ratio ${mode.realZoom.factor}`);
      t.ok(inner[1] <= 535, "real browser zoom: the window is short enough to need the reflow", `${inner[1]} px tall`);
    }
    const stop = async (name) => {
      await d.settle(200);
      const r = await reflowProbe(page);
      const g = await geoProbe(page);
      t.eq([r.reflow, r.zoom], mode.rootFont ? ["true", String(ratio)] : [null, null], `${name}: ${mode.rootFont ? `the lesson is zoomed by ${ratio} and marked for reflow` : "no text zoom applied"}`);
      t.eq(r.pageX, 0, `${name}: no sideways page scroll`);
      t.ok(r.stacked, `${name}: the rail sits under the bench`);
      t.ok(r.benchSpill <= 1, `${name}: the stage stays inside the bench and clear of the rail`, `${r.benchSpill} px over`);
      t.ok(r.railOverflow <= 1, `${name}: the rail is not clipped and does not scroll inside itself`, `overflow ${r.railOverflow} px`);
      t.ok(r.stage >= 566 * ratio - 1, `${name}: the stage is never drawn under 566 px wide`, `${r.stage} px`);
      if (!mode.benchScroll) t.eq([r.benchScroll, r.moreX], [0, null], `${name}: the bench does not scroll sideways and shows no scroll cue`);
      else t.eq([r.benchScroll > 0, r.moreX, r.moreX !== null], [true, r.moreWant, true], `${name}: the bench scrolls sideways and the scroll cue marks the edge with more (${r.moreWant})`);
      t.ok(r.progress.length === 5 && r.progress.every((w) => w >= 12), `${name}: the five progress marks are each at least 12 px wide`, r.progress.join(","));
      t.none(r.unreachable, `${name}: every control scrolls into view and hits itself (${r.count} controls)`);
      t.none(g.clipped, `${name}: nothing clipped inside a panel cell`);
      t.none(g.overlaps, `${name}: no two controls overlap`);
      t.none(g.tight, `${name}: at least 8 px between neighbouring controls`);
      t.none(g.labelHits, `${name}: no label box on a control, another label or the bulb glass`);
      if (g.minHit !== null) t.ok(g.minHit >= 43.9, `${name}: stage targets at least 44 px`, `min ${g.minHit}`);
      if (g.minSwitch !== null) t.ok(g.minSwitch >= 47.9, `${name}: switch target at least 48 px`, `min ${g.minSwitch}`);
      t.ok(g.minLabel.px >= MIN_LABEL_PX, `${name}: smallest art label at least ${MIN_LABEL_PX} px`, `${g.minLabel.px} px "${g.minLabel.text}"`);
      t.none(await railTargets(page), `${name}: rail and top bar targets at least 44 px`);
      await copyChecks(t, page, name);
      mkdirSync(join(OUT, "shots", `zoom-reflow-${mode.name}`), { recursive: true });
      // A full-page capture resets the browser's text size setting, so the text-size modes take two window captures.
      const file = (part) => join(OUT, "shots", `zoom-reflow-${mode.name}`, `${name}${part}.png`);
      if (!mode.rootFont) await page.screenshot({ path: file(""), fullPage: true });
      else {
        await page.screenshot({ path: file("-top") });
        await page.evaluate(() => document.scrollingElement.scrollTo(0, document.scrollingElement.scrollHeight));
        await page.screenshot({ path: file("-end") });
        await page.evaluate(() => document.scrollingElement.scrollTo(0, 0));
      }
    };
    await stop("s1-dark");
    await d.target("tip");
    await stop("s1-lit");
    await d.primary();
    await d.waitScreen("s2");
    await stop("s2-predict");
    await d.pick("predict", 3);
    await d.primary();
    await stop("s2-why");
    await d.pick("why", 0);
    await d.primary();
    await d.testSamples();
    await stop("s2-tested");
    await d.primary();
    await stop("s2-explain");
    await d.poke('[data-reconcile="1"]');
    await stop("s2-picked");
    await d.poke(".il-depth-toggle");
    await stop("s2-depth-open");
    await d.primary();
    await d.waitScreen("s3");
    await stop("s3-entry");
    await d.inspect("copper");
    await stop("s3-copper");
    await d.inspect("jacket");
    await d.sw();
    await d.sw();
    await stop("s3-done");
    await d.primary();
    await d.waitScreen("s4");
    await stop("s4-entry");
    await d.act("prof-check");
    await d.act("prof-check");
    await stop("s4-worked-step-2");
    await d.act("prof-check");
    await page.waitForSelector(".iw5-target", { timeout: 8000 });
    await d.sw();
    await d.clip("left");
    await stop("s4-detour");
    await d.sw();
    await d.probe();
    await d.setClip("left", "tip");
    await d.setClip("right", "tip");
    let s = await d.snap();
    t.eq(s.prompt, L("l2.s4.promptSolved"), "Screen 4 is solved in the reflowed layout");
    await stop("s4-solved");
    await d.primary();
    await d.waitScreen("s5");
    await stop("s5-entry");
    await d.act("hint");
    await stop("s5-hint");
    await d.solve();
    s = await d.snap();
    t.eq(s.solved?.outcome, "assisted", "Screen 5 is solved in the reflowed layout");
    await stop("s5-solved");
    await d.act("deal");
    await stop("s5-next-set");
    if (mode.benchScroll) {
      const ends = await page.evaluate(async () => {
        const wrap = document.querySelector(".il-stage-wrap");
        const bench = document.querySelector(".iw5-bench");
        const wait = () => new Promise((done) => setTimeout(done, 150));
        wrap.scrollLeft = 40;
        await wait();
        const mid = bench.dataset.moreX;
        wrap.scrollLeft = wrap.scrollWidth;
        await wait();
        const end = bench.dataset.moreX;
        wrap.scrollLeft = 0;
        await wait();
        const cue = getComputedStyle(document.querySelector(".iw5-stage-frame"), "::after");
        return [mid, end, bench.dataset.moreX, cue.display, cue.pointerEvents];
      });
      t.eq(ends, ["left right", "left", "right", "flex", "none"], "the bench scroll cue follows the scroll position (both edges mid-way, left at the end, right at the start) and never takes a press");
    }
    void shot;
    void opts;
  });
}

// Desktop windows from 960 px wide keep the locked two-column split (no reflow), whatever their height.
gate("zoom-split-kept", { width: 1152, height: 720, reduced: true, query: "?review=1", timeout: 300000 }, async ({ t, page, d }) => {
  for (const [width, height] of [[1152, 720], [1024, 640], [960, 640], [960, 600], [960, 540], [960, 536], [1024, 536], [1280, 536]]) {
    await page.setViewportSize({ width, height });
    await d.reload();
    for (let n = 1; n <= 5; n += 1) {
      const r = await reflowProbe(page);
      t.eq([r.reflow, r.zoom, r.split, r.pageX, r.pageY, r.shell], [null, null, true, 0, 0, height], `${width}x${height}, Screen ${n}: the two-column split is kept, the shell fills the window and the page does not scroll`);
      if (n < 5) {
        await d.act("skip");
        await d.settle(250);
      }
    }
  }
});

// Text size changed while the lesson is open: the lesson follows on the next resize, both ways.
gate("text-zoom-follows", { width: 1280, height: 800, reduced: true, timeout: 120000 }, async ({ t, page, d }) => {
  const SEL = [".sio-chrome h1", '[data-primary="true"]', ".il-card-body p"];
  const setFont = async (pct) => {
    await page.evaluate((pct) => {
      document.documentElement.style.fontSize = pct ? `${pct}%` : "";
    }, pct);
    await d.settle(250);
  };
  const base = await glyphHeights(page, SEL);
  let r = await reflowProbe(page);
  t.eq([r.reflow, r.zoom, r.split, r.pageY], [null, null, true, 0], "default text size: no zoom, the two-column split, no page scroll");
  for (const pct of [150, 200, 125]) {
    await setFont(pct);
    r = await reflowProbe(page);
    const now = await glyphHeights(page, SEL);
    const ratios = now.map((h, i) => +(h / base[i]).toFixed(3));
    t.eq([r.reflow, r.zoom, r.stacked, r.pageX], ["true", String(pct / 100), true, 0], `text size ${pct}%: the lesson is zoomed by ${pct / 100}, reflowed, with no sideways page scroll`);
    t.ok(ratios.every((x) => Math.abs(x / (pct / 100) - 1) <= 0.04), `text size ${pct}%: the title, the main button and the rail text are drawn ${pct / 100} times as tall`, `ratios ${ratios.join(", ")}`);
    t.ok(r.railOverflow <= 1, `text size ${pct}%: the rail is not clipped`, `overflow ${r.railOverflow} px`);
  }
  await setFont(0);
  r = await reflowProbe(page);
  t.eq([r.reflow, r.zoom, r.split, r.pageY, await glyphHeights(page, SEL)], [null, null, true, 0, base], "back at the default text size: the split and the original text sizes return");
  // The browser's own text size setting, changed while the lesson is open: no resize event, no reload.
  const cdp = await page.context().newCDPSession(page);
  let resizes = 0;
  await page.exposeFunction("iw5Resized", () => { resizes += 1; });
  await page.evaluate(() => window.addEventListener("resize", () => window.iw5Resized()));
  for (const px of [32, 24, 16]) {
    await cdp.send("Page.setFontSizes", { fontSizes: { standard: px, fixed: Math.round(px * 0.8125) } });
    await d.settle(300);
    r = await reflowProbe(page);
    const now = await glyphHeights(page, SEL);
    const want = px / 16;
    t.eq([r.reflow, r.zoom, want > 1 ? r.stacked : r.split, r.pageX], want > 1 ? ["true", String(want), true, 0] : [null, null, true, 0], `browser text size set to ${px} px with the lesson open: the lesson ${want > 1 ? `is zoomed by ${want} and reflowed` : "returns to the split"} at once`);
    t.ok(now.every((h, i) => Math.abs(h / base[i] / want - 1) <= 0.04), `browser text size ${px} px: the title, the main button and the rail text are drawn ${want} times as tall`, now.map((h, i) => (h / base[i]).toFixed(2)).join(", "));
  }
  t.eq(resizes, 0, "no resize event was needed for any of these changes");
});

// Short windows that keep the split (536 px tall and up): every stage stays at 566 px or more, nothing clips in a
// cell, and neighbouring controls keep 8 px, at every pixel of height from 536 to 640.
gate("short-split-fit", { width: 1024, height: 640, reduced: true, query: "?review=1", timeout: 900000 }, async ({ t, page, d }) => {
  const widths = [960, 1024, 1100, 1280, 1440];
  for (let n = 1; n <= 5; n += 1) {
    if (n === 3) {
      await d.inspect("copper");
      await d.inspect("jacket");
    }
    const bad = [];
    let count = 0;
    let minStage = Infinity;
    for (const width of widths)
      for (let height = 536; height <= 640; height += 1) {
        await page.setViewportSize({ width, height });
        await d.settle(30);
        const g = await geoProbe(page);
        const stage = await page.evaluate(() => [document.querySelector(".il-stage").getBoundingClientRect().width, document.querySelector(".sio-rail").getBoundingClientRect().left >= document.querySelector(".il-bench").getBoundingClientRect().right - 1, document.scrollingElement.scrollHeight - innerHeight]);
        count += 1;
        minStage = Math.min(minStage, stage[0]);
        const why = [];
        if (stage[0] < 565.5) why.push(`stage ${stage[0].toFixed(0)} px`);
        if (!stage[1] || stage[2] > 0) why.push("split lost or page scrolls");
        if (g.clipped.length) why.push(`clipped ${g.clipped[0]}`);
        if (g.overlaps.length) why.push(`overlap ${g.overlaps[0]}`);
        if (g.tight.length) why.push(`under 8 px ${g.tight[0]}`);
        if (g.labelHits.length) why.push(`label ${g.labelHits[0]}`);
        if (g.minHit !== null && g.minHit < 43.9) why.push(`target ${g.minHit} px`);
        if (g.minLabel.px < MIN_LABEL_PX) why.push(`label text ${g.minLabel.px} px`);
        if (why.length) bad.push(`${width}x${height}: ${why.join(", ")}`);
      }
    t.none(bad, `Screen ${n}: split kept, stage at least 566 px (smallest ${Math.round(minStage)}), nothing clipped, 8 px between controls at ${count} window sizes (960 to 1440 wide, 536 to 640 tall)`);
    await page.setViewportSize({ width: 1024, height: 640 });
    if (n < 5) {
      await d.act("skip");
      await d.settle(250);
    }
  }
});

// Keyboard focus on a choice inside a scrolling rail (short split windows): the focused card is whole, clear of the
// rail's bottom fade, and arrows never commit.
gate("s2-radio-focus-under-fade", { width: 960, height: 540, reduced: true, timeout: 180000 }, async ({ t, page, d }) => {
  await d.passS1();
  const card = () =>
    page.evaluate(() => {
      const input = document.activeElement;
      const label = input?.closest("label.il-option");
      const body = document.querySelector(".il-card-body");
      if (!label) return null;
      const l = label.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      const fade = body.dataset.more === "true" ? 36 : 0;
      return { index: [...document.querySelectorAll(`input[name="${input.name}"]`)].indexOf(input), top: Math.round(l.top - b.top), below: Math.round(b.bottom - fade - l.bottom - 3), overflow: body.scrollHeight - body.clientHeight, focusVisible: input.matches(":focus-visible") };
    });
  for (const group of ["predict", "why"]) {
    for (const [width, height] of [[960, 540], [1024, 536], [1280, 560], [960, 600]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => { document.querySelector(".il-card-body").scrollTop = 0; document.activeElement?.blur(); });
      t.ok(await d.tabTo(`input[name="iw5-${group}"]`), `${group} ${width}x${height}: Tab reaches the choices`);
      for (let i = 1; i <= 3; i += 1) {
        await page.keyboard.press("ArrowDown");
        await d.settle(120);
        const c = await card();
        t.ok(c && c.index === i && c.focusVisible && c.top >= 0 && c.below >= 0, `${group} ${width}x${height}: choice ${i + 1} focused by the arrow key is whole, with its focus ring clear of the rail's fade`, JSON.stringify(c));
      }
      for (let i = 2; i >= 0; i -= 1) {
        await page.keyboard.press("ArrowUp");
        await d.settle(120);
        const c = await card();
        t.ok(c && c.index === i && c.top >= 0 && c.below >= 0, `${group} ${width}x${height}: choice ${i + 1} focused going back up is whole`, JSON.stringify(c));
      }
      t.eq((await d.snap()).screen, "s2", `${group} ${width}x${height}: arrows commit nothing`);
    }
    await page.setViewportSize({ width: 960, height: 540 });
    if (group === "predict") {
      await d.pick("predict", 3);
      await d.primary();
    }
  }
});

// ── Keyboard focus is whole wherever it lands ────────────────────────────────────

/**
 * The focused element's keyboard ring as drawn (a focused radio draws it on its whole card; a stage control adds a
 * white halo), measured against everything that can cut or cover it: the window, the scrolling rail with its bottom
 * fade (forced colours: its dashed edge) and the sideways-scrolling bench with its edge cues. `clear` is the room left
 * on each side in px; a negative number is the part cut off.
 */
const focusRing = (page) =>
  page.evaluate(() => {
    const a = document.activeElement;
    if (!a || a === document.body || a === document.documentElement) return null;
    const el = a.closest("label.il-option") ?? a;
    const cs = getComputedStyle(el);
    const forced = matchMedia("(forced-colors: active)").matches;
    // A ring drawn inside the control (negative offset) adds nothing around it.
    const outline = cs.outlineStyle === "none" ? 0 : Math.max(0, parseFloat(cs.outlineWidth) + parseFloat(cs.outlineOffset));
    const grow = Math.max(outline, el.matches(".il-hit") && !forced ? 4.5 : 0);
    const r = el.getBoundingClientRect();
    const ring = { left: r.left - grow, top: r.top - grow, right: r.right + grow, bottom: r.bottom + grow };
    const view = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    let where = "page";
    const body = el.closest(".il-card-body");
    if (body) {
      where = "rail";
      const b = body.getBoundingClientRect();
      const bcs = getComputedStyle(body);
      if (bcs.overflowY !== "visible") {
        const top = b.top + body.clientTop;
        const fade = body.dataset.more === "true" && (bcs.maskImage ?? bcs.webkitMaskImage ?? "none") !== "none" ? 36 : 0;
        view.top = Math.max(view.top, top);
        view.bottom = Math.min(view.bottom, top + body.clientHeight - fade);
      }
    }
    const wrap = el.closest(".il-stage-wrap");
    // A solved bench has no Tab stop left inside it, so the browser makes the scrolling bench itself one.
    if (wrap === el) where = "bench scroller";
    else if (wrap) {
      where = "stage";
      const w = wrap.getBoundingClientRect();
      const left = w.left + wrap.clientLeft;
      const host = [document.querySelector(".iw5-stage-frame"), document.querySelector(".iw5-bench")].filter(Boolean);
      const cue = (pseudo) => Math.max(0, ...host.map((h) => { const p = getComputedStyle(h, pseudo); return p.display === "none" || p.content === "none" ? 0 : parseFloat(p.width) + parseFloat(p.borderLeftWidth) + parseFloat(p.borderRightWidth); }));
      view.left = Math.max(view.left, left + cue("::before"));
      view.right = Math.min(view.right, left + wrap.clientWidth - cue("::after"));
    }
    if (el.closest(".sio-chrome")) where = "top bar";
    const got = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    const round = (n) => Math.round(n * 10) / 10;
    return {
      tabStop: a.tabIndex >= 0,
      name: (a.getAttribute("aria-label") ?? a.dataset.action ?? el.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 30) || a.tagName,
      where,
      focusVisible: a.matches(":focus-visible"),
      ring: cs.outlineStyle === "solid" ? parseFloat(cs.outlineWidth) : 0,
      hit: !!got && (el.contains(got) || got.closest("label, button, a") === el),
      clear: { top: round(ring.top - view.top), bottom: round(view.bottom - ring.bottom), left: round(ring.left - view.left), right: round(view.right - ring.right) },
    };
  });

const ringFault = (f) => {
  if (!f) return null;
  const cut = Object.entries(f.clear).filter(([, v]) => v < 0).map(([side, v]) => `${side} ${v}`);
  const faults = [f.focusVisible ? "" : "not focus-visible", f.ring >= 2.5 ? "" : `ring ${f.ring} px`, f.hit ? "" : "covered", cut.length ? `cut ${cut.join(", ")}` : ""].filter(Boolean);
  return faults.length ? `${f.name} (${f.where}): ${faults.join("; ")}` : null;
};

/** Tab through every stop on the page and back again with Shift+Tab; each focused control must show a whole ring. */
async function focusSweep(t, page, d, where) {
  for (const key of ["Tab", "Shift+Tab"]) {
    await page.evaluate(() => {
      document.activeElement?.blur();
      document.querySelector(".il-card-body").scrollTop = 0;
      document.querySelector(".il-stage-wrap").scrollLeft = 0;
      document.scrollingElement.scrollTo(0, 0);
      document.getElementById("iw5-heading").focus();
    });
    const seen = [];
    const faults = [];
    for (let i = 0; i < 40; i += 1) {
      await page.keyboard.press(key);
      await d.settle(70);
      const f = await focusRing(page);
      // Past the last stop focus leaves the page; the lesson may then hand it to the heading or the step (not Tab stops).
      if (!f || !f.tabStop) continue;
      if (seen.includes(f.name)) break;
      seen.push(f.name);
      const fault = ringFault(f);
      if (fault) faults.push(fault);
    }
    t.ok(seen.length >= 3 && faults.length === 0, `${where}: every control focused with ${key} shows a whole focus ring, clear of the rail's fade and the bench's edge cue (${seen.length} stops)`, faults.join(" | ").slice(0, 600) || `stops: ${seen.join(", ")}`);
  }
}

/** The whole lesson, with `stop(name)` called at every state that changes what the rail or the bench shows. */
async function focusTour(d, page, stop0) {
  // Each stop leaves the lesson as it found it: nothing focused, nothing scrolled.
  const stop = async (name) => {
    await stop0(name);
    await page.evaluate(() => {
      document.activeElement?.blur();
      document.querySelector(".il-card-body").scrollTop = 0;
      document.querySelector(".il-stage-wrap").scrollLeft = 0;
      document.scrollingElement.scrollTo(0, 0);
    });
    await d.settle(80);
  };
  /** A pointer press on a rail control, scrolled into the rail's view first. */
  const press = async (selector) => {
    await page.locator(selector).first().scrollIntoViewIfNeeded();
    await d.poke(selector);
  };
  await stop("s1-dark");
  await d.target("tip");
  await stop("s1-lit");
  await d.primary();
  await d.waitScreen("s2");
  await stop("s2-predict");
  await d.pick("predict", 3);
  await stop("s2-predict-picked");
  await d.primary();
  await stop("s2-why");
  await d.pick("why", 0);
  await stop("s2-why-picked");
  await d.primary();
  await stop("s2-test");
  await d.testSamples();
  await stop("s2-tested");
  await d.primary();
  await stop("s2-explain");
  await press('[data-reconcile="1"]');
  await page.waitForSelector("#iw5-picked", { timeout: 4000 });
  await stop("s2-picked");
  await press(".il-depth-toggle");
  await page.waitForSelector(".il-depth-text", { timeout: 4000 });
  await stop("s2-depth-open");
  await press(".il-depth-toggle");
  await d.primary();
  await d.waitScreen("s3");
  await stop("s3-entry");
  await d.inspect("copper");
  await stop("s3-copper");
  await d.inspect("jacket");
  await stop("s3-jacket");
  await d.sw();
  await d.sw();
  await stop("s3-done");
  await d.primary();
  await d.waitScreen("s4");
  await stop("s4-entry");
  await d.act("prof-check");
  await d.act("prof-check");
  await stop("s4-worked-step-2");
  await d.act("prof-check");
  await page.waitForSelector(".iw5-target", { timeout: 8000 });
  await stop("s4-handed-over");
  await d.sw();
  await d.clip("left");
  await stop("s4-detour");
  await d.sw();
  await d.probe();
  await d.setClip("left", "tip");
  await d.setClip("right", "tip");
  await stop("s4-solved");
  await d.primary();
  await d.waitScreen("s5");
  await stop("s5-entry");
  await press('[data-action="hint"]');
  await stop("s5-hint-1");
  await d.wire(0);
  await press('[data-action="hint"]');
  await stop("s5-hint-2");
  await d.solve();
  await stop("s5-solved");
}

// Short split windows, where the rail scrolls inside itself: every control reached with Tab or Shift+Tab is whole,
// with its focus ring clear of the rail's bottom fade (forced colours: its dashed edge). The Engineering depth button
// is also opened and closed from the keyboard.
const RAIL_FOCUS_SIZES = [[960, 540], [1024, 536], [1280, 536], [1280, 550], [1280, 560], [960, 600]];
for (const mode of [{ name: "normal" }, { name: "forced", forced: true }, { name: "forced-dark", forced: true, scheme: "dark" }, { name: "fallback-fonts", noFonts: true }]) {
  gate(`rail-focus-clear-${mode.name}`, { width: 960, height: 540, forced: !!mode.forced, scheme: mode.scheme ?? "light", noFonts: !!mode.noFonts, reduced: true, timeout: 900000 }, async ({ t, page, d, shot }) => {
    const stop = async (name) => {
      for (const [width, height] of RAIL_FOCUS_SIZES) {
        await page.setViewportSize({ width, height });
        await d.settle(150);
        await focusSweep(t, page, d, `${name} ${width}x${height}`);
        if (name === "s2-picked") {
          await page.evaluate(() => { document.querySelector(".il-card-body").scrollTop = 0; document.getElementById("iw5-heading").focus(); });
          t.ok(await d.tabTo(".il-depth-toggle", 12), `${name} ${width}x${height}: Tab reaches Engineering depth`, (await d.snap()).focus);
          for (const state of ["focused", "opened with Enter", "closed with Enter"]) {
            if (state !== "focused") await page.keyboard.press("Enter");
            await d.settle(150);
            const f = await focusRing(page);
            t.ok(f && ringFault(f) === null, `${name} ${width}x${height}: Engineering depth ${state} keeps its whole focus ring clear of the rail's fade`, `${ringFault(f)} ${JSON.stringify(f?.clear)}`);
            if (width === 960 && height === 540) await shot(`depth-${state.split(" ")[0]}-${width}x${height}`);
          }
        }
      }
      await page.setViewportSize({ width: 960, height: 540 });
      await d.settle(100);
    };
    await focusTour(d, page, stop);
    t.eq((await d.snap()).solved?.outcome, "assisted", "the lesson was played to the end");
  });
}

// Windows narrower than the stage (about 590 px), where the bench scrolls sideways: the edge cues sit on the stage
// alone (never on the status chips above it, wrapped or not, or the caption under it), and every control reached with
// Tab or Shift+Tab, the switch included, is scrolled whole into view, clear of the cue.
const CUE_SIZES = [[360, 640], [480, 360], [480, 640], [512, 320], [520, 640], [540, 700], [560, 640], [560, 700], [572, 700], [600, 700], [640, 700]];
const cueProbeX = (page) =>
  page.evaluate(async () => {
    const wrap = document.querySelector(".il-stage-wrap");
    const bench = document.querySelector(".iw5-bench");
    const wait = () => new Promise((done) => setTimeout(done, 120));
    const w = wrap.getBoundingClientRect();
    const out = { scrolls: wrap.scrollWidth - wrap.clientWidth > 2, faults: [], seen: [] };
    const others = () => [...document.querySelectorAll(".il-bench-top .il-pill, .il-bench-top .il-chip, .iw5-caption:not([data-reserve])")].map((el) => [el.className.split(" ").slice(0, 2).join(".") + ` "${el.textContent.trim().slice(0, 18)}"`, el.getBoundingClientRect()]);
    for (const place of ["start", "middle", "end"]) {
      wrap.scrollLeft = place === "start" ? 0 : place === "middle" ? Math.min(40, (wrap.scrollWidth - wrap.clientWidth) / 2) : wrap.scrollWidth;
      await wait();
      const want = [wrap.scrollLeft > 2 ? "left" : "", wrap.scrollLeft + wrap.clientWidth < wrap.scrollWidth - 2 ? "right" : ""].filter(Boolean).join(" ") || null;
      if ((bench.dataset.moreX ?? null) !== want) out.faults.push(`${place}: cue marks "${bench.dataset.moreX ?? ""}" want "${want ?? ""}"`);
      for (const host of [document.querySelector(".iw5-stage-frame"), bench].filter(Boolean)) {
        // The cue is placed against its containing block: the nearest positioned element from its host upward.
        let cb = host;
        while (cb.parentElement && getComputedStyle(cb).position === "static") cb = cb.parentElement;
        const h = cb.getBoundingClientRect();
        for (const pseudo of ["::before", "::after"]) {
          const p = getComputedStyle(host, pseudo);
          if (p.display === "none" || p.content === "none") continue;
          const box = { left: h.left + cb.clientLeft + parseFloat(p.left), right: h.left + cb.clientLeft + cb.clientWidth - parseFloat(p.right), top: h.top + cb.clientTop + parseFloat(p.top), bottom: h.top + cb.clientTop + cb.clientHeight - parseFloat(p.bottom) };
          out.seen.push(`${place}${pseudo}`);
          if (p.pointerEvents !== "none") out.faults.push(`${place}${pseudo}: takes presses`);
          if (box.top < w.top - 1 || box.bottom > w.bottom + 1) out.faults.push(`${place}${pseudo}: cue ${Math.round(box.top)}..${Math.round(box.bottom)} runs past the stage ${Math.round(w.top)}..${Math.round(w.bottom)}`);
          for (const [name, r] of others()) {
            const x = Math.min(box.right, r.right) - Math.max(box.left, r.left);
            const y = Math.min(box.bottom, r.bottom) - Math.max(box.top, r.top);
            if (x > 0.5 && y > 0.5) out.faults.push(`${place}${pseudo}: on ${name} by ${Math.round(x)}x${Math.round(y)} px`);
          }
        }
      }
    }
    wrap.scrollLeft = 0;
    await wait();
    return out;
  });
for (const mode of [{ name: "normal" }, { name: "forced", forced: true }, { name: "forced-dark", forced: true, scheme: "dark" }]) {
  gate(`bench-cue-clear-${mode.name}`, { width: 480, height: 640, forced: !!mode.forced, scheme: mode.scheme ?? "light", reduced: true, timeout: 1200000 }, async ({ t, page, d, shot }) => {
    const stop = async (name) => {
      for (const [width, height] of CUE_SIZES) {
        await page.setViewportSize({ width, height });
        await d.settle(150);
        const c = await cueProbeX(page);
        t.ok(c.scrolls === width < 615 && c.faults.length === 0 && (c.seen.length > 0) === c.scrolls, `${name} ${width}x${height}: the bench's edge cues sit on the stage alone, clear of the status chips and the caption (${c.seen.length} cues drawn)`, c.faults.join(" | ").slice(0, 600) || `scrolls ${c.scrolls}, cues ${c.seen.join(",")}`);
        await focusSweep(t, page, d, `${name} ${width}x${height}`);
        if (/^(s3-jacket|s4-entry)$/.test(name) && (width === 480 || width === 540) && height >= 640) {
          await page.evaluate(() => { document.querySelector(".il-stage-wrap").scrollLeft = 40; document.querySelector(".iw5-bench").scrollIntoView({ block: "start" }); });
          await shot(`${name}-${width}x${height}-scrolled`);
          await page.evaluate(() => { document.querySelector(".il-stage-wrap").scrollLeft = 0; });
        }
      }
      await page.setViewportSize({ width: 480, height: 640 });
      await d.settle(100);
    };
    await focusTour(d, page, stop);
    t.eq((await d.snap()).solved?.outcome, "assisted", "the lesson was played to the end");
  });
}

// Every id an ARIA attribute points at is on the page, at every state (a picked Predict or Why choice takes the
// lock line away, so the locked stage controls must stop naming it).
gate("aria-refs-resolve", { reduced: true, timeout: 300000 }, async ({ t, page, d }) => {
  const stop = async (name) => {
    await d.settle(120);
    const r = await page.evaluate(() => {
      const missing = [];
      let count = 0;
      for (const attr of ["aria-describedby", "aria-labelledby", "aria-controls", "aria-owns", "aria-activedescendant", "aria-details", "aria-errormessage"])
        for (const el of document.querySelectorAll(`[${attr}]`))
          for (const id of el.getAttribute(attr).split(/\s+/).filter(Boolean)) {
            count += 1;
            if (!document.getElementById(id)) missing.push(`${el.dataset.control ?? el.dataset.action ?? el.tagName.toLowerCase()} ${attr} #${id}`);
          }
      const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
      return { missing, count, twice: ids.filter((id, i) => ids.indexOf(id) !== i) };
    });
    t.ok(r.count > 0 && r.missing.length === 0, `${name}: every ARIA id reference points at an element on the page (${r.count} references)`, r.missing.join(" | ").slice(0, 500));
    t.none(r.twice, `${name}: no id is used twice`);
  };
  await focusTour(d, page, stop);
  t.eq((await d.snap()).solved?.outcome, "assisted", "the lesson was played to the end");
});

// The same focus and cue checks in a real Chromium at 125%, 150%, 175% and 200% page zoom (1280x640 window, no
// viewport emulation), and at 200% in a 960x640 window, where the bench scrolls sideways.
for (const [percent, window] of [[125, [1280, 640]], [150, [1280, 640]], [175, [1280, 640]], [200, [1280, 640]], [200, [960, 640]]]) {
  gate(`focus-real-zoom-${percent}-${window.join("x")}`, { width: window[0], height: window[1], realZoom: { window, factor: percent / 100 }, reduced: true, timeout: 600000 }, async ({ t, page, d }) => {
    const inner = await page.evaluate(() => [innerWidth, innerHeight, devicePixelRatio]);
    t.note("inner", inner);
    t.eq([inner[0], inner[2]], [Math.round(window[0] / (percent / 100)), percent / 100], `real browser zoom: the window is ${Math.round(window[0] / (percent / 100))} CSS px wide at pixel ratio ${percent / 100}`);
    const stop = async (name) => {
      await d.settle(150);
      const c = await cueProbeX(page);
      t.ok(c.faults.length === 0 && (c.seen.length > 0) === c.scrolls, `${name}: the bench's edge cues sit on the stage alone, clear of the status chips and the caption (${c.seen.length} cues drawn)`, c.faults.join(" | ").slice(0, 600) || `scrolls ${c.scrolls}, cues ${c.seen.join(",")}`);
      await focusSweep(t, page, d, name);
    };
    await focusTour(d, page, stop);
    t.eq((await d.snap()).solved?.outcome, "assisted", "the lesson was played to the end");
  });
}

// Forced colours, a Screen 5 skipped in review with a wire picked: the rack stays on show and every cell's name is
// readable (4.5:1 against its cell) with a visible border, in both palettes.
for (const scheme of ["dark", "light"])
  gate(`s5-skipped-rack-forced-${scheme}`, { width: 1280, height: 720, forced: true, scheme, reduced: true, query: "?review=1", timeout: 120000 }, async ({ t, page, d, shot }) => {
    for (let n = 1; n < 5; n += 1) {
      await d.act("skip");
      await d.settle(250);
    }
    await d.wire(1);
    await d.act("skip");
    await d.settle(300);
    const cells = await page.evaluate(() => {
      const lum = (c) => {
        const [r, g, b] = c.match(/[\d.]+/g).slice(0, 3).map((v) => { const x = Number(v) / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return +((hi + 0.05) / (lo + 0.05)).toFixed(2); };
      const canvas = getComputedStyle(document.querySelector(".il-bench")).backgroundColor;
      return {
        ended: document.querySelector(".iw5-root").dataset.ended ?? null,
        cells: [...document.querySelectorAll('[data-control="rack"]')].map((el) => {
          const cs = getComputedStyle(el);
          const name = getComputedStyle(el.querySelector(".iw5-cell-name"));
          return { pressed: el.getAttribute("aria-pressed"), text: ratio(name.color, cs.backgroundColor), border: cs.borderTopColor === "rgba(0, 0, 0, 0)" || parseFloat(cs.borderTopWidth) < 2 ? 0 : ratio(cs.borderTopColor, canvas), style: cs.borderTopStyle };
        }),
      };
    });
    t.eq([cells.ended, cells.cells.length, cells.cells.filter((c) => c.pressed === "true").length], ["true", 4, 1], "Screen 5 skipped with a wire picked: the lesson has ended, the four rack cells stay on show, one picked");
    t.none(cells.cells.filter((c) => c.text < 4.5).map((c) => `name ${c.text}:1 (pressed ${c.pressed})`), "every rack cell name is at least 4.5:1 against its cell");
    t.none(cells.cells.filter((c) => c.border < 3).map((c) => `border ${c.border}:1 ${c.style} (pressed ${c.pressed})`), "every rack cell has a visible border, at least 3:1 against the bench");
    await shot(`s5-skipped-rack-forced-${scheme}`);
  });

const MODES = [
  { name: "1280x640", width: 1280, height: 640 },
  { name: "1280x640-reduced", width: 1280, height: 640, reduced: true },
  { name: "1280x640-forced", width: 1280, height: 640, forced: true },
  { name: "1280x640-forced-reduced", width: 1280, height: 640, forced: true, reduced: true },
  { name: "960x640", width: 960, height: 640 },
  { name: "960x640-forced-dark", width: 960, height: 640, forced: true, scheme: "dark" },
  { name: "1024x640-forced", width: 1024, height: 640, forced: true },
  { name: "1024x740", width: 1024, height: 740 },
  { name: "1024x768", width: 1024, height: 768 },
  { name: "1024x768-forced", width: 1024, height: 768, forced: true },
  { name: "1280x681-forced", width: 1280, height: 681, forced: true },
  { name: "1280x690", width: 1280, height: 690 },
  { name: "1280x700-forced-dark", width: 1280, height: 700, forced: true, scheme: "dark" },
  { name: "1024x700-forced-dark", width: 1024, height: 700, forced: true, scheme: "dark" },
  { name: "1366x706-forced", width: 1366, height: 706, forced: true },
  { name: "1440x719", width: 1440, height: 719 },
  { name: "1280x720", width: 1280, height: 720 },
  { name: "1280x720-forced", width: 1280, height: 720, forced: true },
  { name: "1366x768", width: 1366, height: 768 },
  { name: "1280x800", width: 1280, height: 800 },
  { name: "1280x800-forced", width: 1280, height: 800, forced: true },
  { name: "1280x970", width: 1280, height: 970 },
  { name: "1440x900", width: 1440, height: 900 },
  { name: "1440x900-forced", width: 1440, height: 900, forced: true },
];

for (const mode of MODES) {
  gate(`tour-${mode.name}`, { ...mode, timeout: 420000 }, async ({ t, page, d, shot, opts }) => {
    const sizes = {};
    const forced = !!opts.forced;
    const stop = async (name, screenNo, { geo = true } = {}) => {
      await d.settle(opts.reduced ? 200 : 420);
      const s = await d.snap();
      const r = await railFits(t, page, name);
      if (geo) geoChecks(t, await geoProbe(page), name, { forced });
      if (s.probe) await probeTargetChecks(t, page, name);
      t.eq([s.swLabel, s.probe ? s.probe.label : L("l2.s5.testCoverBtn"), s.ariaDescriptionAttrs, s.sound?.label], [L("l2.s1.switchAria"), L("l2.s5.testCoverBtn"), 0, L("l2.runner.soundAria")], `${name}: one switch name, one probe name, one sound name, no aria-description`);
      t.none(await railTargets(page), `${name}: rail and top bar targets at least 44 px`);
      await copyChecks(t, page, name);
      t.eq([s.heading, s.progress, s.h1], [SCREEN_OF(screenNo), SCREEN_OF(screenNo), [L("l2.meta.title")]], `${name}: progress says Screen ${screenNo} of 5`);
      t.ok(r.chrome <= 48, `${name}: top bar at most 48 px`, `${r.chrome} px`);
      t.eq(r.endless, 0, `${name}: no endless animation`);
      if (opts.reduced) t.eq(r.running, 0, `${name}: reduced motion: nothing animating`);
      sizes[name] = { stage: r.stage, rail: r.rail };
      await shot(name);
      return s;
    };
    // Screen 1
    await stop("s1-dark", 1);
    let lens = await sideViewChecks(t, page, "s1-dark", "lens");
    t.eq(lens?.jaws, ["jacket"], "s1-dark: the lens shows the clip resting on the jacket");
    await d.target("tip");
    await stop("s1-lit", 1);
    lens = await sideViewChecks(t, page, "s1-lit", "lens");
    t.eq(lens?.jaws, ["copper"], "s1-lit: the lens shows the clip on bare copper");
    await d.sw();
    await stop("s1-switch-off", 1);
    await d.sw();
    await d.primary();
    await d.waitScreen("s2");
    // Screen 2
    await stop("s2-predict", 2);
    await d.pick("predict", 1);
    await d.primary();
    await stop("s2-why", 2);
    await d.pick("why", 2);
    await d.primary();
    await stop("s2-test", 2);
    await d.sw();
    await d.sample("wood");
    await stop("s2-test-switch-off", 2);
    await d.sw();
    for (const id of Object.keys(SAMPLES)) {
      await d.sample(id);
      if (id === "foil" || id === "rubber") await stop(`s2-test-${id}`, 2);
    }
    await d.primary();
    await stop("s2-explain", 2);
    await noDisclosureChecks(t, page, "s2-explain");
    await d.poke('[data-reconcile="0"]');
    await stop("s2-explained", 2);
    await explainPickedChecks(t, page, d, "s2-explained", mode);
    await shot("s2-depth-open");
    await d.primary();
    await d.waitScreen("s3");
    // Screen 3
    await stop("s3-entry", 3);
    await d.inspect("copper");
    let s = await stop("s3-copper-on", 3);
    const cut = await page.evaluate(() => ({ glide: document.querySelectorAll(".iw5-cutaway .iw5-glide").length, chevrons: document.querySelectorAll(".iw5-cutaway .iw5-chevron").length, bound: document.querySelectorAll(".iw5-cutaway .iw5-bound").length, frames: document.querySelectorAll(".iw5-cutaway .iw5-frame").length, recede: document.querySelectorAll(".iw5-recede").length }));
    t.ok(opts.reduced ? cut.glide === 0 && cut.chevrons > 0 : cut.glide === 1, opts.reduced ? "s3 reduced motion: still chevrons in place of the glide" : "s3: loose charges glide along the copper", JSON.stringify(cut));
    t.ok(cut.bound > 0 && cut.frames >= 1 && cut.recede === 1, "s3: bound charges in the jacket, a frame on the inspected layer, the bench behind", JSON.stringify(cut));
    await d.sw();
    await stop("s3-copper-off", 3);
    await d.inspect("jacket");
    await stop("s3-jacket-off", 3);
    await d.sw();
    s = await stop("s3-done", 3);
    t.eq(s.primary.ready, true, "s3 done");
    await d.poke(".il-depth-toggle");
    await d.settle(120);
    const rs3 = await railState(page);
    t.ok(rs3.buttonsInView && rs3.overflow <= 1, "s3 depth open: Continue stays in view, zero rail overflow", JSON.stringify(rs3));
    await shot("s3-depth-open");
    await d.primary();
    await d.waitScreen("s4");
    // Screen 4
    await stop("s4-entry", 4);
    await d.act("prof-check");
    await stop("s4-step1", 4);
    if (opts.reduced) {
      // Static steps: press 2 holds the cover probe and its result on show; press 3 hands over.
      await d.act("prof-check");
      s = await stop("s4-step2-held", 4);
      t.eq([s.profSteps, s.probeChip.reading, s.probeArt.lowered, s.probeArt.lit, s.target, s.lit, s.lockedChip], [["done", "current"], "dark", true, false, false, true, true], "s4 reduced motion: press 2 shows the cover probe on the jacket with its result, and waits");
      t.has(s.live, L("l2.s4.coverProbeResult"), "s4 reduced motion: press 2 announces the cover probe result");
      await d.act("prof-check");
    } else {
      await page.waitForFunction(() => document.querySelectorAll(".il5-prof-steps li")[1]?.dataset.state === "current", null, { timeout: 6000 });
      await d.settle(150);
      await railFits(t, page, "s4-step2");
      geoChecks(t, await geoProbe(page), "s4-step2", { forced });
      await probeTargetChecks(t, page, "s4-step2");
      await copyChecks(t, page, "s4-step2");
      await page.screenshot({ path: join(OUT, "shots", `tour-${mode.name}`, "s4-step2.png") });
    }
    await page.waitForSelector(".iw5-target", { timeout: 8000 });
    await stop("s4-repair", 4);
    await d.clip("right");
    s = await stop("s4-lit-probe-nudge", 4);
    t.eq([s.lit, s.primary.ready, s.s4line], [true, false, L("l2.s4.nudgeProbeCover")], "tour: the lamp alone stays locked and asks for the cover probe");
    await d.clip("left");
    await stop("s4-left-jacket", 4);
    await d.sw();
    await stop("s4-switch-off", 4);
    await d.sw();
    await d.clip("right");
    await stop("s4-both-jacket", 4);
    // The whole tester is the target: a click on its cell end (far left) takes the reading.
    const housing = await page.locator('.iw5-probe [data-probe-housing="true"]').boundingBox();
    await page.mouse.click(housing.x + 3, housing.y + housing.height / 2);
    s = await stop("s4-both-jacket-probed", 4);
    t.eq([s.probeChip.reading, s.primary.ready], ["dark", false], "tour: a click on the cell end of the tester takes the cover reading; the probe alone stays locked");
    await d.clip("right");
    await d.clip("left");
    await stop("s4-fixed", 4);
    await d.primary();
    await d.waitScreen("s5");
    // Screen 5
    await stop("s5-entry", 5);
    const shapes = await d.shapes();
    // The three cables that cannot pass first (hints opened on the first of them), the safe wire last.
    const order = [0, 1, 2, 3].filter((i) => shapes[i] !== "tips").concat(shapes.indexOf("tips"));
    for (const slot of order) {
      const shape = shapes[slot];
      await d.wire(slot);
      await stop(`s5-${shape}-clips-off`, 5);
      await d.setClip("left", "tip");
      await d.setClip("right", "tip");
      if (shape === "tips") {
        await d.check();
        s = await stop("s5-tips-lit-cover-untested", 5);
        t.eq([s.observation.check, s.prompt, s.solved], ["coverUntested", L("l2.s5.promptProbeCover"), null], "tour: the safe wire, lit and unprobed, is not a pass yet");
        // A click on the tester's lamp (far right of the housing) takes the reading, and the stale Check line goes.
        const tester = await page.locator('.iw5-probe [data-probe-housing="true"]').boundingBox();
        await page.mouse.click(tester.x + tester.width - 3, tester.y + tester.height / 2);
        s = await stop("s5-tips-probed-dark", 5);
        t.eq([s.probeChip.reading, s.observation.check, s.observation.text, s.prompt], ["dark", "none", L("l2.s5.neutralInitial"), L("l2.s5.prompt")], "tour: a click on the tester's lamp takes the reading, and the 'not tested yet' line is gone at once");
        await d.check();
        break;
      }
      await d.probe();
      await d.check();
      s = await stop(`s5-${shape}-tips-probed-checked`, 5);
      if (shape === "strand") t.eq([s.bulbLit, s.probeArt.lit, s.probeArt.caution, s.observation.check], [true, true, true, "bareUnsafe"], "tour: the bare wire lights both indicators and is rejected");
      else t.eq([s.bulbLit, s.observation.check], [false, "dark"], `tour: ${shape} leaves the lamp dark and is rejected`);
      if (HAS_JACKET(shape)) {
        await d.setClip("left", "jacket");
        await d.setClip("right", "jacket");
        await stop(`s5-${shape}-clips-on-jacket`, 5);
        await d.setClip("left", "open");
        await stop(`s5-${shape}-mixed`, 5);
      }
      if (slot === order[0]) {
        await d.act("hint");
        await stop("s5-hint1", 5);
        await d.act("hint");
        await stop("s5-hint2", 5);
      }
    }
    s = await stop("s5-solved", 5, { geo: true });
    t.eq([s.solved?.outcome, s.results], ["assisted", [L("l2.s5.xpAssisted")]], "tour ends solved with hints: +25");
    t.eq([s.nook, s.teaser, s.teaserSleeves, s.comingSoon], ["lit", ["lit", "dark"], 2, "true"], "solved: restored nook, protected LED teaser (lit one way, dark the other, both inside a sleeve), next lesson locked");
    await teaserRayChecks(t, page, "s5-solved");
    const insets = await page.evaluate(() => {
      const box = (sel) => {
        const r = document.querySelector(sel)?.getBoundingClientRect();
        return r ? { left: r.left, right: r.right, top: r.top, bottom: r.bottom } : null;
      };
      return { nook: box(".iw5-insets .iw5-nook > rect"), teaser: box(".iw5-insets .iw5-teaser > rect"), sw: box('[data-control="switch"]') };
    });
    t.ok(insets.nook && insets.teaser && insets.nook.right <= insets.teaser.left + 1 && insets.teaser.right <= insets.sw.left + 1, "solved: nook, teaser and switch sit side by side without overlap", JSON.stringify(insets));
    await d.act("deal");
    await stop("s5-next-set", 5);
    t.note("sizes", sizes);
    const first = sizes["s1-dark"];
    t.ok(Object.entries(sizes).every(([k, v]) => k.startsWith("s3") || (v.stage[0] === first.stage[0] && v.stage[1] === first.stage[1])), "the stage keeps one size on every screen but the captioned model", JSON.stringify(sizes).slice(0, 300));
    t.ok(Object.values(sizes).every((v) => v.rail === first.rail), "the rail keeps one width", String(first.rail));
    const wantRail = mode.width >= 1400 ? [360, 360] : mode.width < 1100 ? [316, 320] : [348, 352];
    t.ok(first.rail >= wantRail[0] && first.rail <= wantRail[1], `rail width ${wantRail[0]} to ${wantRail[1]} px at ${mode.width} px`, String(first.rail));
  });
}

// ── Run ───────────────────────────────────────────────────────────────────────

const match = (name) => ONLY.length === 0 || ONLY.some((p) => (p.endsWith("*") ? name.startsWith(p.slice(0, -1)) : name === p));
const selected = GATES.filter((g) => match(g.name));
if (argv.includes("--list")) {
  for (const g of selected) console.log(g.name);
  process.exit(0);
}
mkdirSync(OUT, { recursive: true });
const { chromium } = await import(PW);
const browser = await chromium.launch({ executablePath: CHROME });
const results = [];
const queue = [...selected];
const started = Date.now();
console.log(`Inside the Wire five-screen gates: ${selected.length} gates, ${JOBS} at a time, host ${HOST}, copy SHA ${COPY_SHA} (${COPY_KEYS} keys)`);
await Promise.all(
  Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
    while (queue.length) {
      const g = queue.shift();
      const r = await runGate(browser, g);
      results.push(r);
      console.log(`${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(30)} ${String(r.passes).padStart(4)} pass ${String(r.fails).padStart(2)} fail ${r.secs.toFixed(1).padStart(6)} s`);
      for (const line of r.failed) console.log(`     ${line.slice(0, 420)}`);
    }
  }),
);
await browser.close();
results.sort((a, b) => selected.findIndex((g) => g.name === a.name) - selected.findIndex((g) => g.name === b.name));
const total = results.reduce((n, r) => n + r.passes, 0);
const failed = results.reduce((n, r) => n + r.fails, 0);
const summary = [
  `Inside the Wire five-screen gates ${new Date().toISOString()} host ${HOST} copy SHA ${COPY_SHA} (${COPY_KEYS} keys)`,
  ...results.map((r) => `${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(30)} ${r.passes} pass ${r.fails} fail ${r.secs} s`),
  `${failed ? "FAILED" : "ALL PASS"}: ${results.length} gates, ${total} checks passed, ${failed} failed, ${((Date.now() - started) / 1000).toFixed(0)} s`,
].join("\n");
writeFileSync(join(OUT, "summary.txt"), `${summary}\n`);
writeFileSync(join(OUT, "summary.json"), `${JSON.stringify({ host: HOST, copySha: COPY_SHA, copyKeys: COPY_KEYS, results }, null, 2)}\n`);
console.log(summary.split("\n").at(-1));
process.exit(failed ? 1 : 0);
