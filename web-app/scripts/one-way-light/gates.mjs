#!/usr/bin/env node
// The One-Way Light, five screens: browser gates for the private QA route /qa/section1-l3 (item 642).
// Every gate opens its own browser context (seeded Math.random, every host but the dev server blocked by hostname),
// plays the real lesson with real pointer clicks and keys, and prints PASS / FAIL lines. Exit code 1 when any check
// fails.
//
//   node scripts/one-way-light/gates.mjs [--host HOST:PORT] [--out DIR] [--only a,b,prefix*] [--jobs N] [--list]
//
// Needs a dev server on an isolated port (npx vite dev --port 5183 --strictPort). Browser: OWL_PLAYWRIGHT_CORE
// (playwright-core index.mjs) and OWL_CHROME (Chromium executable) override the training-pc defaults. Evidence goes to
// --out: logs/<gate>.txt, shots/<gate>/, records/<gate>.json, summary.txt and summary.json.
//
// Gates:
//   s1-*, s2-*, s3-*, s4-*   every "must never earn credit" case on Screens 1-4: locked Continue, an unlit bulb flip,
//                            no LED flip on Screen 1, locked controls before Test, arrow keys that never commit, flips
//                            with the switch off, forward only, either reconcile pick, clues only / align only, a
//                            Professor check that cannot be rushed (timers) and is click-to-advance under reduced
//                            motion, the full clip / switch / LED partition, a solved bench that locks
//   s2-pairs                 all 16 prediction and reason pairs: the one neutral feedback line each, nothing of the
//                            answer in the rail, the names or the live region before the reconcile pick, Professor's
//                            line and a collapsed Engineering depth only after it, and a rail that fits at 1280x640
//   s5-positions             a tour of nine marker benches (three sets of three): each starts off; accessible names
//                            and live lines against the rendered places of the battery marks, clamp marks, legs and
//                            flat edge, before and after flips; no cue before a hint; the same neutral line for every
//                            dark test; the open-clip benches where a blind flip fails
//   s5-deals-<set>-<pattern> all 144 deals (18 gates, 8 clip triples each): a clean read of every deal earns +30;
//                            sets 2 and 3 are reached through hinted plays, which earn +25
//   s5-habit-*, s5-blind-habits
//                            ten blind habits on all 144 deals: never and always flipping earn +30 on none, the
//                            clip-side habits on 18, each fixed pattern on 24 (8 per set); never and always flipping
//                            after wrong Screen 2 picks earn nothing on three unseen sets
//   s5-mastery-negatives     set mastery: free changes with the switch off, dark power tests counted across the set
//                            through later changes, a fix made with the switch on that completes the marker but
//                            never pays +30, no XP before the last marker, the hint latch across Next marker, three
//                            sets then practice only with the best kept
//   s5-*                     unaided / assisted / practice / skipped outcomes, a skipped set that is used up for good,
//                            practice after unaided mastery
//   s5-hints                 hint 2 on the benches with the switch off and on: the words and the framed parts
//                            follow what is wrong (both faults, an open clip, a reversed LED), the switch is named
//                            only when the bench is off with clips closed and the LED forward, a hint that changes
//                            is announced, and following the frames never causes a dark test
//   s5-skip-exhausted        skips on Screen 5 and solves after an earlier skip, run after run: XP is promised only
//                            while it can still be earned, no best line at zero, ordinary practice at 0 and +25
//   safety-bridge            the safety lines on Screens 1, 3, 4 and 5 and Screen 2's simulation note, word for word
//   focus-led-*              keyboard focus on the LED in three palettes at 1101x700, 1280x640 and 960x681, on every
//                            bench it can land on (locked, live, lit by Enter, solved, skipped): the cradle is the
//                            mark, 3 px, drawn on all four sides and 3:1 against what lies beside it on the screenshot
//   focus-rings-*            keyboard focus on the switch and both clips beside a Professor, guide or hint ring, three
//                            palettes at 960x540, 1024x512, 640x360, 1280x640 and 1440x900: the outline, corners
//                            included, 1 px or more inside the ring's line and backing, and drawn whole
//   rocker-forced-*          the rocker in forced light and dark on all five screens, live, locked, lit and under
//                            the pointer: system-colour paddles with a text-colour edge, inside the switch's border;
//                            Screen 3's static switch keeps a frame
//   label-clearance-*        every label 1 px clear of wire strokes, holder, housing, card, rings, controls, jaws,
//                            insets and other labels at 960x681, 1024x768, 1101x700 and 1280x640, every turn
//   rings-*                  guide, hint and Professor rings in three palettes: colour, backing, dashes, and 3:1
//                            against what lies beside the line on the screenshot (Professor's ring is the focus
//                            colour in the normal palette: noted as a gap, not failed)
//   zoom-*                   browser zoom: 640x400, 640x360, 720x450 and 853x533 (one column, stage scale 0.6 or
//                            more), 1024x512 and 1024x442 (125%, two columns, the page scrolls under 512 px of height)
//   text-resize-200-*, font-live-200-*
//                            root font size doubled by a style, and the browser's default font size doubled live
//                            with no reload and no resize event: no overlap, no cut-off text, no sideways scroll
//   fix-forced-marks-*       Screen 3's clue marks and the teaser's breadboard corner in forced light and dark
//   s4-professor-states, s4-professor-states-reduced
//                            Professor's instruction on Screen 4 per power, clips and LED, before the check and solved
//                            (Astra e6442, Leo e6453): "Flip it live" only while powered, closed and reversed
//   s4-history-neutral       Screen 4: the aligned, closed, off bench reached switch first and by plus-clip, minus-clip
//                            and two-clip detours: Professor names the bench, never an order of moves (Astra e6535)
//   s2-off-flip-history      Screen 2 with flips made only while the switch is off: the test is credited and the
//                            explanation names the powered, reversed result, not a flip that turned the light dark
//   switch-contrast-forced-* switches on Screens 1, 2, 4 and 5 in forced light and dark at 1280x640, 1101x700,
//                            1024x512 and 960x681: Canvas housing, border and focus outline drawn and 3:1 against
//                            what lies beside them on the screenshot (Neon e6457)
//   s2-depth-fit-*           Screen 2 Explain after the pick with the depth open, all 16 pairs in three palettes at
//                            43 sizes round every breakpoint edge: the rail never scrolls; run in headed Chrome and in
//                            the headless shell (OWL_CHROME), which wraps the depth text to one more line
//   s2-rail-*                Screen 2 Explain for all 16 pairs, depth closed and open, at 1280x720, 1366x768,
//                            1280x800 and 1440x900: 0 px inner overflow, heading, step bar and Continue whole; the
//                            recap cards step back under 790 px of height and stay at 1280x800
//   assets                   every sound file the runner names and the app icons are served; every gate also fails
//                            on any 4xx, 5xx or failed request to the app
//   fix-*                    the review fixes as rendered: leg difference, rim step and flat edge at 1024x768, the
//                            Screen 4 doorway and its marker, top-bar focus rings that are not clipped, the recap
//                            cards at 1280x800, the teaser border, no opacity dip on a part that was not turned, the
//                            sound button (a named action with no pressed state), the flat rim edge in forced
//                            colours; the same art checks at 1280x640, 1280x800 and 1440x900
//   tick-*                   two actions in one tick
//   keyboard-run             the whole lesson with Tab, Space, Enter and arrows only
//   geo-*                    1280x640 in normal, reduced, forced and forced+reduced: hit sizes (48 px switches and
//                            flips, 44 px clips and clues), 8 px clearance, hit tests on every control, label overlap,
//                            the protection capsule in every LED state, lit and dark told apart without colour
//   clearance-forced-*       forced colours, light and dark, at 1024x768 to 1440x900: every control outline (the LED's
//                            is its cradle; legs alone cross it) keeps 1 px from every ring, ray, clamp plate, clamp mark and the
//                            LED's dome and rim, measured as geometry; no locked outline on a lit bench
//   layout-sweep-*           Screen 2 Predict, Explain (depth closed and open) and Screen 3 with depth open at 10
//                            widths x 9 heights (960 to 1440 by 681 to 740), normal and forced light and dark: no
//                            rail overflow, with a control that proves the measure
//   play-*                   full playthroughs at 1024x768, 1280x720, 1366x768, 1280x800, 1440x900 and 1280x640 (plus reduced, forced and
//                            forced+reduced): rail overflow, progress line, canonical copy only, nothing forbidden
//                            (voltage, values, meters, schematic symbols, electrons), screenshots of every screen

import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

// ── Setup ─────────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const HOST = arg("host", "localhost:5183");
const OUT = arg("out", "/tmp/owl-gates");
const JOBS = Math.max(1, Number(arg("jobs", "4")));
const ONLY = arg("only", "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const PW = process.env.OWL_PLAYWRIGHT_CORE ?? "/home/luigi/ohmie-trio/node_modules/playwright-core/index.mjs";
const CHROME = process.env.OWL_CHROME ?? "/home/luigi/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome";
const ROUTE = "/qa/section1-l3";

const here = dirname(fileURLToPath(import.meta.url));
const contractSrc = readFileSync(join(here, "../../lib/lesson/oneWayLight/contract.ts"), "utf8");
/** The generated copy contract, key for key (values are one-line JSON strings). */
const L3 = Object.fromEntries([...contractSrc.matchAll(/^\s*"(l3\.[^"]+)":\s*("(?:[^"\\]|\\.)*"),?$/gm)].map((m) => [m[1], JSON.parse(m[2])]));
const COPY_SHA = /Canonical copy SHA-256 ([0-9a-f]{64})/.exec(contractSrc)?.[1] ?? "unknown";
const COPY_KEYS = Object.keys(L3).length;
if (COPY_KEYS !== 271) throw new Error(`contract.ts parse found ${COPY_KEYS} keys, expected 271`);
/** The commit the gates ran against, for the evidence: the short SHA, marked when the lesson's files differ from it. */
const GIT = (() => {
  try {
    const git = (...args) => execFileSync("git", args, { cwd: here, encoding: "utf8" }).trim();
    const dirty = git("status", "--porcelain", "--", "../..").length > 0;
    return { sha: git("rev-parse", "HEAD"), dirty, label: `${git("rev-parse", "--short", "HEAD")}${dirty ? "+uncommitted" : ""}` };
  } catch {
    return { sha: "unknown", dirty: true, label: "unknown" };
  }
})();
const L = (key) => {
  if (!(key in L3)) throw new Error(`missing contract key ${key}`);
  return L3[key];
};
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? `{${k}}`);

const SIDES = ["left", "right", "top", "bottom"];
const OPPOSITE = { left: "right", right: "left", top: "bottom", bottom: "top" };
const POS = Object.fromEntries(SIDES.map((s) => [s, L(`l3.pos.${s}`)]));
const CLIPS = ["plus", "minus"];
const S4_CLIP = { plus: L("l3.s4.clipPlusAria"), minus: L("l3.s4.clipMinusAria") };
const S5_CLIP = { plus: L("l3.s5.clipPlusAria"), minus: L("l3.s5.clipMinusAria") };
const s5ClipLabel = (clip, connected) => fill(L(connected ? "l3.s5.clipStateConnected" : "l3.s5.clipStateOpen"), { clip: S5_CLIP[clip] });
const batteryLine = (plus) => fill(L("l3.s5.batteryPosAria"), { plusPos: POS[plus], minusPos: POS[OPPOSITE[plus]] });
const clampLine = (plus) => fill(L("l3.s5.clampPosAria"), { plusPos: POS[plus], minusPos: POS[OPPOSITE[plus]] });
const legValues = (long) => ({ longPos: POS[long], shortPos: POS[OPPOSITE[long]] });
const ledLine = (long) => fill(L("l3.s5.ledPosAria"), legValues(long));
const SCREEN_OF = (n) => fill(L("l3.runner.progressAria"), { current: String(n), total: "5" });
const HINT_TEXTS = ["l3.s5.hint1", "l3.s5.hint2Switch", "l3.s5.hint2Reversed", "l3.s5.hint2Clip", "l3.s5.hint2Clips", "l3.s5.hint2Both", "l3.s5.hint2BothClips"].map(L);
const PREDICT_KEY = 2;
const WHY_KEY = 1;
const UNSURE = 3;
const pairKey = (predict, why) => {
  const whyKey = why === WHY_KEY;
  if (predict === PREDICT_KEY) return whyKey ? "l3.s2.fb.bothMatched" : why === UNSURE ? "l3.s2.fb.outcomeUncertainWhy" : "l3.s2.fb.outcomeOnly";
  if (predict === UNSURE) return whyKey ? "l3.s2.fb.uncertainWithReason" : "l3.s2.fb.uncertainExplored";
  return whyKey ? "l3.s2.fb.reasonOnly" : "l3.s2.fb.neitherMatched";
};
/** Leo's three marker sets (e6317), in marker order: where battery plus sits on each of a set's three benches. */
const SET_IDS = ["rightBottomTop", "bottomTopRight", "topRightBottom"];
const SETS = { rightBottomTop: ["right", "bottom", "top"], bottomTopRight: ["bottom", "top", "right"], topRightBottom: ["top", "right", "bottom"] };
const MARKERS = 3;
/** The six mixed LED patterns of a set, in the lesson's own order (lesson.ts MIXED_POLARITY_TUPLES). */
const LED_PATTERNS = ["FFR", "FRF", "FRR", "RFF", "RFR", "RRF"];
/** A set as dealt: `pattern` is one of LED_PATTERNS, `open` the open clip of markers 1, 2 and 3. */
const setSetups = (pattern, open) => [0, 1, 2].map((i) => ({ open: open[i], led: pattern[i] === "F" ? "forward" : "reversed" }));
/** The four values the page's deal draws after the set: the LED pattern (1 of 6), then each marker's open clip. */
const setDraws = (setups) => {
  const pattern = setups.map((m) => (m.led === "forward" ? "F" : "R")).join("");
  if (setups.length !== MARKERS || !LED_PATTERNS.includes(pattern)) throw new Error(`a deal needs three markers in a mixed LED pattern, got ${pattern}`);
  return [(LED_PATTERNS.indexOf(pattern) + 0.5) / LED_PATTERNS.length, ...setups.map((m) => (m.open === "plus" ? 0.25 : 0.75))];
};
const WAYS = ["forward", "reversed"];
const setupName = (m) => `${m.open} clip open, LED ${m.led}`;
/** Three deals, one per set, that put every rotation on the bench with both LED ways and both clip sides. */
const TOUR = [
  ["rightBottomTop", setSetups("RFR", ["minus", "plus", "plus"])],
  ["bottomTopRight", setSetups("RFF", ["minus", "minus", "plus"])],
  ["topRightBottom", setSetups("FRF", ["plus", "plus", "minus"])],
];
/** The draw that picks `set` when the deal chooses from `pool` and never repeats `last` (lesson.ts dealAttempt:
 * pick = floor(random() * n)). Only the gates feed draws in; the lesson itself draws from Math.random. */
const setDraw = (set, last, pool = SET_IDS) => {
  const choices = pool.filter((id) => id !== last);
  const list = choices.length ? choices : pool;
  if (!list.includes(set)) throw new Error(`${set} cannot be dealt after ${last} from ${pool.join(",")}`);
  return (list.indexOf(set) + 0.5) / list.length;
};
const MARKER = (n) => fill(L("l3.s5.markerProgress"), { current: String(n), total: String(MARKERS) });
/** The one line a lit marker shows before the last: where the learner goes next. */
const MARKER_DONE = (n) => fill(L("l3.s5.markerDoneLive"), { current: String(n), next: String(n + 1), total: String(MARKERS) });
const DARK_TEST = `${L("l3.s5.liveSwitchOnDark")} ${L("l3.s5.neutralStillDark")}`;
/** Everything that would give Screen 2's answer away before the reconcile pick. */
const S2_ANSWER = ["l3.s2.reconcile.explain", "l3.s2.studentDidNotHold", "l3.s2.eng", "l3.s2.badgeFits", "l3.s2.badgeCheck", "l3.s2.studentChipDidNotHold"].map(L);
const MIN_LABEL_PX = 10.5;
/** Words that would tell a Screen 5 learner what is wrong before they ask. */
const CUE_WORDS = /revers|backward|wrong|correct|properly|right way|faces|toward|instead|forward|should|fix/i;
/** Never in this lesson. */
const FORBIDDEN_SRC = String.raw`\bvolts?\b|voltage|\b\d+(\.\d+)?\s?(V|mA|A|Ω|ohms?|k)\b|\bohms?\b|Ω|resist|\bmeters?\b|multimeter|ammeter|schematic|\belectrons?\b|\bdrift|\bsliders?\b|adjustable`;
/** Every string the lesson can show that is a filled template rather than a contract value. */
const FILLED = [
  ...SIDES.flatMap((s) => [batteryLine(s), clampLine(s), ledLine(s)]),
  ...CLIPS.flatMap((c) => [s5ClipLabel(c, true), s5ClipLabel(c, false)]),
  ...[1, 2, 3, 4, 5].map(SCREEN_OF),
  MARKER(1),
  MARKER(2),
  MARKER(3),
  MARKER_DONE(1),
  MARKER_DONE(2),
];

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

/** Runs in the page before the app: a seeded Math.random, and a way for a gate to say what the next deal draws.
 * window.__owlForce = { pair, draws } is used up by the next deal: `draws` are the four setup draws, and `pair` is the
 * pair draw, which the page makes on every deal but the first since load (Screen 5 was never on screen then). */
const MULBERRY = (seed) => {
  let a = seed >>> 0;
  const prng = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  window.__owlForce = null;
  window.__owlS5Seen = false;
  window.__owlRandomCalls = 0;
  new MutationObserver(() => {
    if (!window.__owlS5Seen && document.querySelector('.owl-root[data-screen="s5"]')) window.__owlS5Seen = true;
  }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-screen"] });
  Math.random = () => {
    window.__owlRandomCalls += 1;
    const f = window.__owlForce;
    if (!f) return prng();
    if (!f.queue) f.queue = [...(window.__owlS5Seen ? [f.pair ?? prng()] : []), ...f.draws];
    const v = f.queue.shift();
    if (f.queue.length === 0) window.__owlForce = null;
    return v;
  };
};

const storageSnapshot = (page) => page.evaluate(() => JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort(), document.cookie]));

async function openPage(browser, { width = 1280, height = 640, reduced = false, forced = false, scheme = "light", query = "", seed = 7 }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? "reduce" : "no-preference",
    forcedColors: forced ? "active" : "none",
    // With forced colours the scheme picks the system palette: light (Canvas white) or dark (Canvas black).
    colorScheme: scheme,
  });
  const blocked = [];
  const writes = [];
  /** Requests to the app that came back 4xx or 5xx, or never arrived. */
  const failed = [];
  /** Sound files the lesson asked for, with the status each came back with. */
  const sounds = {};
  // By hostname, never by URL substring: a substring match would also stop the dev server's own modules.
  await ctx.route(
    (url) => url.host !== HOST,
    (route) => {
      blocked.push(new URL(route.request().url()).host);
      return route.abort();
    },
  );
  await ctx.addInitScript(MULBERRY, seed);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on("request", (r) => {
    if (r.method() !== "GET" && new URL(r.url()).host === HOST && !/\/(_next|__nextjs|cdn-cgi)/.test(new URL(r.url()).pathname)) writes.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  page.on("response", (r) => {
    const url = new URL(r.url());
    if (url.host !== HOST) return;
    if (r.status() >= 400) failed.push(`${r.status()} ${url.pathname}`);
    if (url.pathname.startsWith("/curriculum/sounds/")) sounds[url.pathname.split("/").pop()] = r.status();
  });
  page.on("requestfailed", (r) => {
    const url = new URL(r.url());
    // A media element drops its own request when it is played again: that is not a missing file.
    if (url.host === HOST && r.failure()?.errorText !== "net::ERR_ABORTED") failed.push(`${r.failure()?.errorText} ${url.pathname}`);
  });
  await page.goto(`http://${HOST}${ROUTE}${query}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".owl-root", { timeout: 90000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const storage = await storageSnapshot(page);
  return { ctx, page, errors, blocked, writes, storage, failed, sounds };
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
      const led = q(".owl-loop .owl-led");
      const station = q(".owl-bulb-station");
      const coming = q('[data-action="coming-soon"]');
      return {
        screen: q(".owl-root").dataset.screen,
        ended: q(".owl-root").dataset.ended === "true",
        step: q(".il5-step")?.dataset.step ?? null,
        pill: txt(".il-pill"),
        pills: Object.fromEntries(all(".il-pill[data-pill]").map((e) => [e.dataset.pill, { text: e.textContent.replace(/\s+/g, " ").trim(), lit: e.dataset.lit === "true" }])),
        lit: led?.dataset.lit === "true",
        way: led?.dataset.way ?? null,
        rays: all(".owl-loop .owl-ray").length,
        bulb: station ? { lit: station.dataset.lit === "true", flipped: station.dataset.flipped === "true" } : null,
        live: txt('[data-live="true"]'),
        said: Number(q('[data-live="true"]')?.dataset.said ?? -1),
        liveLines: all('[data-live="true"] > *').length,
        stepName: q(".il5-step")?.getAttribute("aria-labelledby") ? (document.getElementById(q(".il5-step").getAttribute("aria-labelledby"))?.textContent.replace(/\s+/g, " ").trim() ?? null) : null,
        stepRole: q(".il5-step")?.getAttribute("role") ?? null,
        heading: txt(".il5-heading .sr-only"),
        mode: txt(".il5-heading .il-phase"),
        progress: q(".sio-progress")?.getAttribute("aria-label") ?? null,
        segs: all(".sio-seg").map((e) => e.dataset.state[0]).join(""),
        primary: primary ? { label: primary.textContent.trim(), ready: primary.getAttribute("aria-disabled") !== "true" } : null,
        lock: txt(".il-lock-line"),
        sw: q('[data-control="switch"], [data-control="led-switch"]')?.getAttribute("aria-checked") === "true",
        swName: q('[data-control="switch"], [data-control="led-switch"]')?.getAttribute("aria-label") ?? null,
        lampSw: q('[data-control="bulb-switch"]')?.getAttribute("aria-checked") === "true",
        flipControls: all('[data-control="flip-led"]').length,
        flipLocked: q('[data-control="flip-led"]')?.getAttribute("aria-disabled") === "true",
        open: all(".il-hit-clip[data-open]").map((e) => e.dataset.clip),
        clipNames: Object.fromEntries(all(".il-hit-clip").map((e) => [e.dataset.clip, e.getAttribute("aria-label")])),
        clipChecked: Object.fromEntries(all(".il-hit-clip").map((e) => [e.dataset.clip, e.getAttribute("aria-checked")])),
        lockedChip: !!q(".il-chip-lock"),
        chips: Object.fromEntries(all(".il-chip[data-chip]").map((e) => [e.dataset.chip, e.dataset.state])),
        clues: Object.fromEntries(all(".owl-clue").map((e) => [e.dataset.clue, e.getAttribute("aria-pressed") === "true"])),
        caption: q("[data-caption]") ? { id: q("[data-caption]").dataset.caption, text: txt("[data-caption]") } : null,
        rail: q(".sio-rail").innerText.replace(/\s+/g, " ").trim(),
        text: txt(".il-card-body .il-text"),
        prof: txt(".il-prof-text"),
        nudge: txt('[data-nudge="true"]'),
        s4line: txt('[data-s4-line="true"]'),
        profSteps: all(".il5-prof-steps li").map((e) => e.dataset.state),
        profBtn: !!q('[data-action="prof-trace"]'),
        profBtnInfo: q('[data-action="prof-trace"]') ? { label: q('[data-action="prof-trace"]').textContent.trim(), description: q('[data-action="prof-trace"]').getAttribute("aria-description"), next: q('[data-action="prof-trace"]').hasAttribute("data-trace-next") } : null,
        plus: q(".owl-loop")?.dataset.plus ?? null,
        rings: all(".owl-ring").map((e) => `${e.dataset.ring}:${e.dataset.part}`).sort(),
        sweep: !!q(".owl-sweep"),
        hint: hintEl ? { level: hintEl.dataset.hint, text: hintEl.textContent.trim() } : null,
        hintBtn: txt('[data-action="hint"]'),
        solved: solvedEl ? { outcome: solvedEl.dataset.solved, line: solvedEl.textContent.trim() } : null,
        observation: txt(".il-observation"),
        results: all(".il-result").map((e) => e.textContent.trim()),
        deal: txt('[data-action="deal"]'),
        restart: !!q('[data-action="restart"]'),
        comingSoon: coming ? { disabled: coming.getAttribute("aria-disabled"), text: coming.textContent.trim(), description: coming.getAttribute("aria-description") } : null,
        upnext: txt(".sio-upnext-text"),
        doorway: q(".owl-doorway") ? q(".owl-doorway").dataset.lit === "true" : null,
        teaser: !!q(".owl-teaser"),
        depthToggle: !!q(".il-depth-toggle"),
        depthLocked: !!q(".il-depth-locked"),
        depthText: txt(".il-depth-text"),
        reconcileBtns: all("[data-reconcile]").length,
        evidence: all(".il-evidence").map((e) => ({ picked: e.dataset.picked === "true", fits: e.dataset.fits === "true", badge: e.querySelector(".il-badge").textContent.trim() })),
        pair: q(".il5-pair")?.dataset.pair ?? null,
        pairText: txt(".il5-pair"),
        promptDone: q(".il-prompt")?.dataset.done ?? null,
        guessChip: txt(".il-guess-chip"),
        guess: txt(".il-guess p"),
        prompt: q(".il-prompt") ? [...q(".il-prompt").childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim() : null,
        caption2: q(".il-caption") ? { text: txt(".il-caption"), hidden: q(".il-caption").getAttribute("aria-hidden") === "true" } : null,
        h1: all("h1").map((e) => e.textContent.trim()),
        skip: !!q('[data-action="skip"]'),
        radios: all('.il-options input[type="radio"]').map((e) => e.checked),
        stageLabel: q("svg.il-art")?.getAttribute("aria-label") ?? null,
        ledPos: txt('[data-led-pos="true"]'),
        ledDescribedBy: q('[data-control="flip-led"]')?.getAttribute("aria-describedby") ?? null,
        flipName: q('[data-control="flip-led"]')?.getAttribute("aria-label") ?? q('[data-control="flip-led"]')?.textContent.trim() ?? null,
        switchLabel: all("svg.il-art .il-callout").map((e) => e.textContent.trim()).find((s) => s.startsWith("Switch")) ?? null,
        capsules: all('.owl-loop [data-asset="protection-capsule"]').map((e) => {
          const r = e.getBoundingClientRect();
          return [Math.round(r.width), Math.round(r.height)];
        }),
        profImg: all(".il-prof-head img").map((e) => ({ alt: e.getAttribute("alt"), w: Math.round(e.getBoundingClientRect().width), src: e.getAttribute("src") })),
        stageImgs: all("svg.il-art image").map((e) => e.getAttribute("href")),
        marker: q(".owl-marker") ? { n: q(".owl-marker").dataset.marker, text: txt(".owl-marker") } : null,
        nextMarker: txt('[data-action="next-marker"]'),
        markerDone: txt('[data-marker-done="true"]'),
        footer: all(".il-primary button").map((e) => e.dataset.action ?? (e.dataset.primary ? "primary" : "")),
        sound: q('[data-action="sound"]') ? { pressed: q('[data-action="sound"]').getAttribute("aria-pressed"), label: q('[data-action="sound"]').getAttribute("aria-label") } : null,
        ledWay: q("[data-led-way]") ? { way: q("[data-led-way]").dataset.ledWay, text: txt("[data-led-way]"), id: q("[data-led-way]").id } : null,
        // Everything the rail says out of sight: accessible names and descriptions.
        railNames: all(".sio-rail [aria-label], .sio-rail [aria-description], .sio-rail [title]").map((e) => [e.getAttribute("aria-label"), e.getAttribute("aria-description"), e.getAttribute("title")].filter(Boolean).join(" ")).join(" | "),
        railHidden: all(".sio-rail .sr-only").map((e) => e.textContent.trim()).join(" | "),
        focus: !a || a === document.body ? "body" : a.id || a.dataset.action || a.dataset.clip || a.dataset.clue || a.dataset.control || (a.dataset.primary ? "primary" : "") || (a.dataset.step ? "step" : "") || a.dataset.reconcile || a.name || a.className || a.tagName,
      };
    });
  /** A real pointer click on the element's centre. No actionability wait, so locked (aria-disabled) controls get it too. */
  const poke = async (selector) => {
    const loc = page.locator(selector).first();
    let box = await loc.boundingBox();
    // Scrolled pages (one column under 960 px): bring a target that lies above or below the window to its middle.
    if (box && (box.y < 0 || box.y + box.height > page.viewportSize().height)) {
      await loc.evaluate((el) => el.scrollIntoView({ block: "center", inline: "nearest" }));
      box = await loc.boundingBox();
    }
    if (!box) throw new Error(`no box for ${selector}`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await settle();
  };
  const waitScreen = (s) => page.waitForFunction((s) => document.querySelector(".owl-root")?.dataset.screen === s, s, { timeout: 8000 });
  const sw = () => poke('[data-control="switch"], [data-control="led-switch"]');
  const lamp = () => poke('[data-control="bulb-switch"]');
  const flipBulb = () => poke('[data-control="flip-bulb"]');
  const flip = () => poke('[data-control="flip-led"]');
  const clip = (id) => poke(`.il-hit-clip[data-clip="${id}"]`);
  const clue = (id) => poke(`.owl-clue[data-clue="${id}"]`);
  const primary = () => poke('[data-primary="true"]');
  const act = (name) => poke(`[data-action="${name}"]`);
  const pick = async (group, index) => {
    await page.locator(`input[name="owl-${group}"]`).nth(index).check();
    await settle();
  };
  /** Several elements clicked inside one task, in order. */
  const sameTick = (selectors) =>
    page.evaluate((selectors) => {
      const els = selectors.map((s) => document.querySelector(s));
      els.forEach((el) => el?.click());
      return els.map((el) => !!el);
    }, selectors);

  const passS1 = async () => {
    await flipBulb();
    await sw();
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
  const passS2 = async ({ predict = 2, why = 1, reconcile = 0 } = {}) => {
    await toS2Test({ predict, why });
    if (!(await snap()).sw) await sw();
    await flip();
    await flip();
    await primary();
    await poke(`[data-reconcile="${reconcile}"]`);
    await primary();
    await waitScreen("s3");
    await settle(80);
  };
  const passS3 = async () => {
    for (const id of ["long", "short", "flat"]) await clue(id);
    await flip();
    await primary();
    await waitScreen("s4");
    await settle(80);
  };
  const profCheck = async () => {
    await act("prof-trace");
    if (reduced) await act("prof-trace");
    await page.waitForSelector('.owl-ring[data-ring="guide"]', { timeout: 6000 });
    await settle(80);
  };
  /** Say what the next deal draws: the three markers' setups (a mixed LED pattern), and the set draw (unused on the
   * first deal since load, which is always the first set). Draw order as in lesson.ts dealAttempt. */
  const force = (setups, set = null) => {
    if (!Array.isArray(setups)) throw new Error("force(setups, set): three marker setups in an array");
    return page.evaluate((f) => {
      window.__owlForce = f;
    }, { pair: set, draws: setDraws(setups) });
  };
  /** The forced deal was used up by the deal, whole. */
  const forceUsed = () => page.evaluate(() => window.__owlForce === null);
  const passS4 = async ({ deal = null } = {}) => {
    await profCheck();
    await flip();
    if (deal) await force(deal);
    await primary();
    await waitScreen("s5");
    await settle(80);
  };
  /** A fresh lesson in the same browser context. */
  const reload = async () => {
    await page.goto(page.url(), { waitUntil: "domcontentloaded" });
    await page.waitForSelector('.owl-root[data-screen="s1"] [data-control="led-switch"]', { timeout: 60000 });
    await settle(200);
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
  const toS5 = async (o) => {
    await toS4();
    await passS4(o);
  };
  /** The bench on screen: where battery plus sits, the open clips, the LED's way. */
  const bench = async () => {
    const s = await snap();
    return { plus: s.plus, open: s.open, way: s.way, marker: Number(s.marker?.n), id: `${s.plus}-${s.open.join("+") || "closed"}-${s.way}` };
  };
  /** Press the solved screen's next-set button with the deal forced. */
  const dealSet = async (setups, draw) => {
    await force(setups, draw);
    await act("deal");
    await settle(80);
  };
  /** Deal `i` of TOUR from the solved screen. The set draw depends on what the page can still deal: unseen sets
   * only, or all three once +30 is earned. */
  const dealTour = (i, { mastered = false } = {}) => dealSet(TOUR[i][1], setDraw(TOUR[i][0], TOUR[i - 1][0], mastered ? SET_IDS : SET_IDS.slice(i)));
  /** Light the marker on Screen 5's bench the right way from where it stands: clips closed, LED forward, and the
   * switch on last, so a bench that is still off passes its first power test. */
  const solve = async () => {
    const before = await snap();
    for (const id of before.open) await clip(id);
    if (before.way === "reversed") await flip();
    if (!before.sw) await sw();
    return before;
  };
  /** Light every marker left in the set the right way. Returns the set's name, read from where battery plus sat on
   * each marker, when it was played from marker 1. */
  const solveSet = async () => {
    const sides = [(await snap()).plus];
    await solve();
    while ((await snap()).nextMarker) {
      await act("next-marker");
      await settle(80);
      sides.push((await snap()).plus);
      await solve();
    }
    return SET_IDS.find((id) => SETS[id].join() === sides.join()) ?? sides.join("+");
  };
  const tabTo = async (selector, max = 70) => {
    for (let i = 0; i < max; i += 1) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((s) => !!document.activeElement?.matches(s), selector)) return true;
    }
    return false;
  };
  return { settle, snap, poke, waitScreen, reload, sw, lamp, flipBulb, flip, clip, clue, primary, act, pick, sameTick, passS1, toS2Test, passS2, passS3, profCheck, passS4, toS2, toS3, toS4, toS5, solve, solveSet, tabTo, force, forceUsed, bench, dealSet, dealTour };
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
      await page.waitForTimeout(g.opts.reduced ? 120 : 420);
      n += 1;
      await page.screenshot({ path: join(shotDir, `${String(n).padStart(2, "0")}-${name}.png`) });
    };
    const work = g.fn({ t, page, d, shot, opts: g.opts, errors, session });
    let timer;
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`gate timed out after ${g.opts.timeout ?? 240000} ms`)), g.opts.timeout ?? 240000);
    });
    await Promise.race([work, limit]).finally(() => clearTimeout(timer));
    t.ok(errors.length === 0, "no console or page errors", errors.join(" | ").slice(0, 400));
    // The QA route saves nothing and sends nothing: storage as it was after load, no write requests.
    if (!g.opts.togglesSound) t.ok((await storageSnapshot(page)) === session.storage, "local storage, session storage and cookies unchanged by the lesson");
    t.none(session.writes, "no write requests to the app");
    t.none([...new Set(session.failed)], "every request to the app succeeded: no 404 for a sound, an icon or anything else");
    t.none(Object.entries(session.sounds).filter(([, status]) => status !== 200 && status !== 206).map(([file, status]) => `${file} ${status}`), `sound files asked for all arrived (${Object.keys(session.sounds).sort().join(", ") || "none asked for"})`);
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

/** Where things are drawn on the tester: battery marks, clamp marks, the LED's legs and flat edge, each clip. */
function rendered(page) {
  return page.evaluate(() => {
    const mid = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    };
    /** The side of the screen `a` is on, seen from `b`. */
    const side = (a, b) => {
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      return Math.abs(dx) >= Math.abs(dy) ? (dx < 0 ? "left" : "right") : dy < 0 ? "top" : "bottom";
    };
    const g = (id) => document.querySelector(`.owl-loop [data-glyph="${id}"]`);
    const loop = document.querySelector(".owl-loop");
    const long = mid(loop.querySelector('[data-leg="long"]'));
    const short = mid(loop.querySelector('[data-leg="short"]'));
    const flat = mid(loop.querySelector("[data-flat]"));
    // Legs stand upright or lie flat: compare them across their own width.
    const upright = long.w < long.h;
    const across = (a, b) => (upright ? (a.x < b.x ? "left" : "right") : a.y < b.y ? "top" : "bottom");
    const axis = { x: (long.x + short.x) / 2, y: (long.y + short.y) / 2 };
    const clips = {};
    for (const btn of document.querySelectorAll(".il-hit-clip")) {
      const art = loop.querySelector(`.il-clip[data-clip="${btn.dataset.clip}"]`);
      const b = mid(btn);
      const a = art ? mid(art) : null;
      clips[btn.dataset.clip] = { artSide: art?.dataset.side ?? null, artOpen: art ? art.hasAttribute("data-open") : null, off: a ? Math.round(Math.hypot(a.x - b.x, a.y - b.y)) : null };
    }
    return {
      plusAttr: loop.dataset.plus,
      battery: side(mid(g("battery-plus")), mid(g("battery-minus"))),
      clamp: side(mid(g("clamp-plus")), mid(g("clamp-minus"))),
      post: side(mid(g("post-plus")), mid(g("post-minus"))),
      long: across(long, short),
      flat: across(flat, axis),
      legGap: Math.round(upright ? Math.abs(long.h - short.h) : Math.abs(long.w - short.w)),
      glyphs: [...loop.querySelectorAll("[data-glyph]")].map((e) => e.textContent.trim()).join(""),
      clips,
    };
  });
}

/**
 * Stage geometry as rendered: every control's centre, edges and corners hit itself, controls keep 8 px between
 * them, no raised jaw sits on another control, no label box sits on a control, a jaw or another label, and everything
 * is inside the stage and the viewport.
 */
function geoProbe(page, { scroll = false } = {}) {
  return page.evaluate((scroll) => {
    const name = (el) => el.dataset.clip ?? el.dataset.clue ?? el.dataset.control ?? "hit";
    const isControl = ".il-stage .il-hit, .il-stage .owl-stage-btn";
    const hits = [...document.querySelectorAll(isControl)].map((el) => ({ el, r: el.getBoundingClientRect(), name: name(el), owner: name(el) }));
    const jaws = [...document.querySelectorAll(".il-hit-jaw")].map((el) => ({ el, r: el.getBoundingClientRect(), name: `${name(el.parentElement)}.jaw`, owner: name(el.parentElement) }));
    const callouts = [...document.querySelectorAll("svg.il-art .il-callout > rect")].map((el) => ({ r: el.getBoundingClientRect(), name: `label "${el.parentNode.textContent.slice(0, 24)}"`, owner: null }));
    const frames = [...document.querySelectorAll(".owl-doorway > rect, .owl-teaser > svg, .owl-underside > rect")].map((el) => ({ r: el.getBoundingClientRect(), name: el.parentNode.getAttribute("class").split(" ")[0], owner: null }));
    const cut = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    /** Clear space between two boxes (negative when they overlap). */
    const gap = (a, b) => Math.max(Math.max(a.left, b.left) - Math.min(a.right, b.right), Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom));

    const misses = [];
    const home = [scrollX, scrollY];
    for (const { el, r, name: n } of hits) {
      const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      const k = Math.max(3, rad * 0.3 + 2);
      const pts = [[r.left + 2, r.top + r.height / 2], [r.right - 2, r.top + r.height / 2], [r.left + r.width / 2, r.top + 2], [r.left + r.width / 2, r.bottom - 2], [r.left + k, r.top + k], [r.right - k, r.top + k], [r.left + k, r.bottom - k], [r.right - k, r.bottom - k], [r.left + r.width / 2, r.top + r.height / 2]];
      // On a page that scrolls (zoom), each control is brought into view for its own hit test.
      let dx = 0;
      let dy = 0;
      if (scroll) {
        el.scrollIntoView({ block: "center", inline: "center" });
        const now = el.getBoundingClientRect();
        dx = now.left - r.left;
        dy = now.top - r.top;
      }
      for (const [x, y] of pts) {
        const got = document.elementFromPoint(x + dx, y + dy)?.closest(isControl);
        if (got !== el) misses.push(`${n}@${x.toFixed(0)},${y.toFixed(0)}`);
      }
      if (scroll) scrollTo(home[0], home[1]);
    }
    const tight = [];
    let minGap = Infinity;
    for (let i = 0; i < hits.length; i += 1)
      for (let j = i + 1; j < hits.length; j += 1) {
        const space = gap(hits[i].r, hits[j].r);
        minGap = Math.min(minGap, space);
        if (space < 7.9) tight.push(`${hits[i].name} x ${hits[j].name} ${space.toFixed(1)} px`);
      }
    const overlaps = [];
    for (const jaw of jaws) for (const h of hits) if (jaw.owner !== h.owner && cut(jaw.r, h.r)) overlaps.push(`${jaw.name} x ${h.name}`);
    const labelHits = [];
    for (const c of callouts) {
      for (const o of [...hits, ...jaws, ...frames]) if (cut(c.r, o.r)) labelHits.push(`${c.name} x ${o.name}`);
      for (const o of callouts) if (o !== c && cut(c.r, o.r) && c.name < o.name) labelHits.push(`${c.name} x ${o.name}`);
    }
    const frameHits = [];
    for (const f of frames) for (const o of [...hits, ...jaws]) if (cut(f.r, o.r)) frameHits.push(`${f.name} x ${o.name}`);
    const stage = document.querySelector(".il-stage").getBoundingClientRect();
    const out = (r) => r.left < stage.left - 0.5 || r.top < stage.top - 0.5 || r.right > stage.right + 0.5 || r.bottom > stage.bottom + 0.5 || r.right > innerWidth || (!scroll && r.bottom > innerHeight);
    const outside = [...hits, ...jaws, ...callouts, ...frames].filter(({ r }) => out(r)).map((o) => o.name);
    let minLabel = { px: Infinity, text: "" };
    for (const tEl of document.querySelectorAll("svg.il-art text")) {
      if (!tEl.textContent.trim()) continue;
      const m = tEl.getScreenCTM();
      if (!m) continue;
      const px = parseFloat(getComputedStyle(tEl).fontSize) * Math.hypot(m.a, m.b);
      if (px < minLabel.px) minLabel = { px: +px.toFixed(2), text: tEl.textContent.trim().slice(0, 30) };
    }
    const min = (list) => (list.length ? +Math.min(...list.map(({ r }) => Math.min(r.width, r.height))).toFixed(1) : null);
    const big = hits.filter((h) => h.el.dataset.control !== undefined);
    const small = hits.filter((h) => h.el.dataset.control === undefined);
    const dome = document.querySelector(".owl-loop .owl-dome");
    return {
      controls: hits.length,
      minBig: min(big),
      minSmall: min(small),
      minGap: Number.isFinite(minGap) ? +minGap.toFixed(1) : null,
      borders: [...new Set(hits.map((h) => getComputedStyle(h.el).borderTopStyle))],
      misses,
      tight,
      overlaps,
      labelHits,
      frameHits,
      outside,
      minLabel,
      domeFill: dome ? getComputedStyle(dome).fill : null,
      scale: document.querySelector(".il-stage")?.dataset.scale,
    };
  }, scroll);
}

function geoChecks(t, g, where, { forced = false, ended = false } = {}) {
  t.none(g.misses, `${where}: every control's centre, edges and corners hit itself (${g.controls} controls)`);
  t.none(g.tight, `${where}: controls keep 8 px between their boxes (least ${g.minGap})`);
  t.none(g.overlaps, `${where}: no raised jaw on another control`);
  t.none(g.labelHits, `${where}: no label box on a control, a jaw, an inset or another label`);
  t.none(g.frameHits, `${where}: no inset on a control`);
  t.none(g.outside, `${where}: controls, labels and insets inside the stage and the viewport`);
  if (g.minBig !== null) t.ok(g.minBig >= 47.9, `${where}: switch and flip targets at least 48 px`, `min ${g.minBig}`);
  if (g.minSmall !== null) t.ok(g.minSmall >= 43.9, `${where}: clip and clue targets at least 44 px`, `min ${g.minSmall}`);
  t.ok(g.minLabel.px >= MIN_LABEL_PX, `${where}: smallest art text at least ${MIN_LABEL_PX} px`, `${g.minLabel.px} px "${g.minLabel.text}" at scale ${g.scale}`);
  if (forced && !ended) t.ok(g.borders.every((b) => b === "solid" || b === "dashed"), `${where}: forced colours draw a border on every control`, g.borders.join(","));
}

function railState(page) {
  return page.evaluate(() => {
    const body = document.querySelector(".il-card-body");
    const buttons = [...document.querySelectorAll(".il-primary button")].map((b) => b.getBoundingClientRect());
    const stage = document.querySelector(".il-stage").getBoundingClientRect();
    const se = document.scrollingElement;
    return {
      overflow: Math.round(body.scrollHeight - body.clientHeight),
      cue: body.dataset.more === "true",
      buttonsInView: buttons.every((r) => r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth),
      pageScroll: [Math.max(0, se.scrollWidth - innerWidth), Math.max(0, se.scrollHeight - innerHeight)],
      stageInView: stage.top >= 0 && stage.left >= 0 && stage.bottom <= innerHeight + 0.5 && stage.right <= innerWidth + 0.5,
      stage: [Math.round(stage.width), Math.round(stage.height)],
    };
  });
}

function railChecks(t, r, where) {
  t.ok(r.overflow <= 0, `${where}: the rail fits without scrolling`, `overflow ${r.overflow} px`);
  t.ok(r.buttonsInView, `${where}: footer buttons in view`);
  t.eq(r.pageScroll, [0, 0], `${where}: the page does not scroll`);
  t.ok(r.stageInView, `${where}: the stage is in view`, r.stage.join("x"));
}

/** Every text and accessible label inside the lesson is canonical copy (or a number, a mark, or canonical lines
 * joined), and nothing forbidden is anywhere in the words, the names or the markup. */
function copyAudit(page) {
  return page.evaluate(
    ({ values, forbidden }) => {
      const known = new Set(values);
      const root = document.querySelector(".owl-root");
      const marks = /^[\s✕🔒︎▸▾✓→○🔇🔊·?]+$/u;
      const okText = (s) => known.has(s) || marks.test(s) || /^[1-5]( \/ 5)?$/.test(s);
      const joined = (v) => {
        const parts = v.split(/(?<=\.) /);
        return parts.length > 1 && parts.every((p) => known.has(p) || known.has(p.replace(/\.$/, "")));
      };
      const strange = [];
      const said = [];
      for (const el of root.querySelectorAll("*")) {
        if (el.tagName === "STYLE" || el.tagName === "SCRIPT") continue;
        const live = !!el.closest('[data-live="true"]');
        const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\s+/g, " ").trim();
        if (own) said.push(own);
        if (own && !live && !okText(own)) strange.push(`text "${own.slice(0, 80)}"`);
        for (const attr of ["aria-label", "aria-description", "title", "alt", "placeholder"]) {
          const v = el.getAttribute(attr);
          if (!v) continue;
          said.push(v);
          if (!okText(v) && !joined(v)) strange.push(`${attr} "${v.slice(0, 80)}"`);
        }
      }
      const re = new RegExp(forbidden, "i");
      const words = [...new Set(said.filter((s) => re.test(s)).map((s) => s.slice(0, 60)))];
      const banned = root.querySelectorAll('[class*="electron"], input[type="range"], [role="slider"], [role="meter"], meter, [class*="slider"], [class*="meter"], [class*="drift"], [class*="schematic"], [class*="resistor"], [class*="volt"], video, canvas').length;
      return { strange: [...new Set(strange)], banned, words };
    },
    { values: [...Object.values(L3), ...FILLED], forbidden: FORBIDDEN_SRC },
  );
}

function auditChecks(t, a, where) {
  t.none(a.strange, `${where}: every word and accessible name is canonical copy`);
  t.none(a.words, `${where}: no voltage, value, meter, schematic or electron in words or names`);
  t.eq(a.banned, 0, `${where}: no meter, slider, electron or schematic element`);
}

/** The protection capsule is drawn on the tester, at a real size. */
function capsuleCheck(t, s, where) {
  t.ok(s.capsules.length >= 1 && s.capsules.every(([w, h]) => w >= 6 && h >= 6), `${where}: protection capsule drawn (${s.way ?? "bulb"}, ${s.lit ? "lit" : "dark"})`, JSON.stringify(s.capsules));
}

/** Lit and dark differ by shape: seven rays when lit, none when dark. */
function rayCheck(t, s, where) {
  t.eq(s.rays, s.lit ? 7 : 0, `${where}: ${s.lit ? "seven rays on the lit LED" : "no rays on the dark LED"}`);
}

/** Screen 5 while unsolved and unhinted: nothing on the page says what is wrong. */
function noCue(t, s, where) {
  t.eq(s.rings, [], `${where}: no ring on the stage`);
  t.eq([s.hint, s.sweep], [null, false], `${where}: no hint line and no sweep`);
  t.lacks(s.rail, HINT_TEXTS, `${where}: no hint text in the rail`);
  const names = [s.stageLabel, s.ledPos, s.flipName, s.swName, ...Object.values(s.clipNames), s.live].filter(Boolean);
  t.none(names.filter((n) => CUE_WORDS.test(n)), `${where}: no name or live line says what is wrong`);
  t.eq(s.doorway, false, `${where}: the doorway is dark`);
  t.eq(s.teaser, false, `${where}: no teaser before the marker is lit`);
}

/** Screen 5: names and the position lines agree with what is drawn. */
async function positionChecks(t, page, d, where) {
  const s = await d.snap();
  const r = await rendered(page);
  t.eq([r.battery, r.clamp, r.post], [r.plusAttr, r.plusAttr, r.plusAttr], `${where}: battery, clamp and post plus marks all drawn on the ${r.plusAttr}`);
  t.has(s.stageLabel, batteryLine(r.battery), `${where}: stage name gives the battery marks where they are drawn`);
  t.has(s.stageLabel, clampLine(r.clamp), `${where}: stage name gives the clamp marks where they are drawn`);
  t.eq(s.ledPos, ledLine(r.long), `${where}: LED line gives the longer leg on the ${r.long}, as drawn`);
  t.eq(r.flat, OPPOSITE[r.long], `${where}: flat rim edge drawn on the shorter leg's side`);
  t.eq(s.ledDescribedBy, "owl-led-pos", `${where}: the LED control is described by that line`);
  t.eq(s.flipName, L("l3.s5.flipLedAria"), `${where}: LED control name`);
  t.eq(s.swName, L("l3.s5.switchAria"), `${where}: switch name`);
  t.eq(s.way === "forward", r.long === r.clamp, `${where}: forward means the longer leg is on the plus clamp's side`);
  t.ok(r.legGap >= 12, `${where}: longer leg at least 12 px longer`, `${r.legGap} px`);
  for (const id of CLIPS) {
    const open = s.open.includes(id);
    t.eq(s.clipNames[id], s5ClipLabel(id, !open), `${where}: ${id} clip named with its state (${open ? "open" : "connected"})`);
    t.eq([r.clips[id].artSide, r.clips[id].artOpen], [id, open], `${where}: ${id} clip button sits on the ${id}-side clip, drawn ${open ? "open" : "closed"}`);
    t.ok(r.clips[id].off <= 30, `${where}: ${id} clip button over its art`, `${r.clips[id].off} px`);
  }
  t.eq(s.switchLabel, s.sw ? L("l3.canvas.switchOn") : L("l3.canvas.switchOff"), `${where}: switch label matches the switch`);
  return { s, r };
}

// ── Screens 1 to 4: nothing earns credit by accident ──────────────────────────

// ── Forced colours: measured contrast ─────────────────────────────────────────

/** A screenshot's pixels (8-bit RGB or RGBA PNG, not interlaced). */
function decodePng(buf) {
  let at = 8;
  let width = 0;
  let height = 0;
  let channels = 0;
  const idat = [];
  while (at < buf.length) {
    const len = buf.readUInt32BE(at);
    const type = buf.toString("latin1", at + 4, at + 8);
    const data = buf.subarray(at + 8, at + 8 + len);
    if (type === "IHDR") {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || (data[9] !== 2 && data[9] !== 6) || data[12] !== 0) throw new Error(`unsupported PNG: depth ${data[8]}, colour type ${data[9]}, interlace ${data[12]}`);
      channels = data[9] === 6 ? 4 : 3;
    } else if (type === "IDAT") idat.push(data);
    at += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x += 1) {
      const a = x >= channels ? px[y * stride + x - channels] : 0;
      const b = y > 0 ? px[(y - 1) * stride + x] : 0;
      const c = x >= channels && y > 0 ? px[(y - 1) * stride + x - channels] : 0;
      let v = raw[line + x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[y * stride + x] = v & 255;
    }
  }
  const pixel = (x, y) => {
    const i = Math.min(height - 1, Math.max(0, y)) * stride + Math.min(width - 1, Math.max(0, x)) * channels;
    return [px[i], px[i + 1], px[i + 2]];
  };
  return { width, height, pixel };
}

const luminance = ([r, g, b]) => {
  const lin = (v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
/** WCAG contrast ratio of two colours. */
const contrast = (a, b) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
const MIN_CONTRAST = 3;

/**
 * In the page: every LED outline that carries meaning (the flat rim edge, the rim, the dome) and every ray, with
 * the point to sample on its stroke and points just outside it on the surface it is drawn on. CSS px.
 */
function contrastTargets(page) {
  return page.evaluate(() => {
    const list = [];
    const place = (el) => (el.closest(".owl-underside") ? "inset" : el.closest(".owl-loupe") ? "loupe" : el.closest(".owl-teaser") ? "teaser" : el.closest(".owl-doorway") ? "doorway" : "bench");
    const pt = (el, x, y) => {
      const m = el.getScreenCTM();
      return [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
    };
    const widthPx = (el) => {
      const m = el.getScreenCTM();
      return parseFloat(getComputedStyle(el).strokeWidth) * Math.hypot(m.a, m.b);
    };
    const num = (el, a) => parseFloat(el.getAttribute(a));
    const inView = ([x, y]) => x >= 2 && y >= 2 && x < innerWidth - 2 && y < innerHeight - 2;
    const push = (kind, el, on, outs, extra = {}) => {
      if (![on, ...outs].every(inView)) return;
      list.push({ kind, place: place(el), lit: el.closest("[data-lit]")?.dataset.lit === "true", on, outs, stroke: getComputedStyle(el).stroke, width: +widthPx(el).toFixed(2), ...extra });
    };
    /** A straight piece of a stroke from a to b (element units): its middle, and three points just outside it on the
     * side away from `centre`. */
    const side = (kind, el, a, b, centre, extra) => {
      const A = pt(el, ...a);
      const B = pt(el, ...b);
      const C = pt(el, ...centre);
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1;
      let n = [-(B[1] - A[1]) / len, (B[0] - A[0]) / len];
      const mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      if ((mid[0] - C[0]) * n[0] + (mid[1] - C[1]) * n[1] < 0) n = [-n[0], -n[1]];
      const off = widthPx(el) / 2 + 2.5;
      push(kind, el, mid, [0.3, 0.5, 0.7].map((f) => [A[0] + (B[0] - A[0]) * f + n[0] * off, A[1] + (B[1] - A[1]) * f + n[1] * off]), extra);
    };
    /** A rect's outline: the middle of its top side, and points just outside its top and bottom sides. */
    const rectSides = (kind, el) => {
      const [x, y, w, h] = ["x", "y", "width", "height"].map((a) => num(el, a));
      const k = widthPx(el) / parseFloat(getComputedStyle(el).strokeWidth);
      const off = (widthPx(el) / 2 + 2.5) / k;
      const outs = [0.3, 0.5, 0.7].flatMap((f) => [pt(el, x + w * f, y - off), pt(el, x + w * f, y + h + off)]);
      push(kind, el, pt(el, x + w / 2, y), outs);
    };
    /** A line: its middle, and points on both sides of it at three places along it. */
    const line = (kind, el) => {
      const a = pt(el, num(el, "x1"), num(el, "y1"));
      const b = pt(el, num(el, "x2"), num(el, "y2"));
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n = [-(b[1] - a[1]) / len, (b[0] - a[0]) / len];
      const off = widthPx(el) / 2 + 2.5;
      const outs = [0.3, 0.5, 0.7].flatMap((f) => {
        const p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        return [[p[0] + n[0] * off, p[1] + n[1] * off], [p[0] - n[0] * off, p[1] - n[1] * off]];
      });
      push(kind, el, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], outs);
    };
    /** A point on an outline, and the point just outside it, away from the shape's centre. */
    const outward = (el, centre, edge) => {
      const c = pt(el, ...centre);
      const on = pt(el, ...edge);
      const len = Math.hypot(on[0] - c[0], on[1] - c[1]) || 1;
      const off = widthPx(el) / 2 + 2;
      return { on, out: [on[0] + ((on[0] - c[0]) / len) * off, on[1] + ((on[1] - c[1]) / len) * off] };
    };
    const art = "svg.il-art";
    for (const el of document.querySelectorAll(`${art} .owl-flat`)) line("flat edge", el);
    for (const el of document.querySelectorAll(`${art} .owl-ray`)) line("ray", el);
    for (const el of document.querySelectorAll(`${art} rect.owl-rim`)) {
      const [x, y, w, h] = ["x", "y", "width", "height"].map((a) => num(el, a));
      // The stepped end of the rim, on the longer leg's side.
      const s = outward(el, [x + w / 2, y + h / 2], [x, y + h / 2]);
      push("rim outline", el, s.on, [s.out]);
    }
    for (const el of document.querySelectorAll(`${art} .owl-dome`)) {
      let cx;
      let cy;
      let r;
      if (el.tagName === "circle") [cx, cy, r] = ["cx", "cy", "r"].map((a) => num(el, a));
      else {
        const n = el.getAttribute("d").match(/-?[\d.]+/g).map(Number);
        r = n[4];
        cx = n[0] + r;
        cy = n[3];
      }
      // Between the rays, on the round top.
      const samples = [-51, -77, -129].map((deg) => outward(el, [cx, cy], [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)]));
      push("dome outline", el, samples[0].on, samples.map((s) => s.out));
    }
    // The witness dot on the fort bulb: its own colour at its centre, against the page-colour edge drawn round it.
    const marks = [];
    for (const el of document.querySelectorAll(`${art} .owl-bulb-mark`)) {
      const cs = getComputedStyle(el);
      const m = el.getScreenCTM();
      const r = num(el, "r") * Math.hypot(m.a, m.b);
      const c = pt(el, num(el, "cx"), num(el, "cy"));
      const edge = cs.vectorEffect === "non-scaling-stroke" ? parseFloat(cs.strokeWidth) : widthPx(el);
      marks.push({ fill: cs.fill, edge: cs.stroke, edgeOutsidePx: +(edge / 2).toFixed(2), r: +r.toFixed(2) });
      const off = r + Math.min(1, edge / 4);
      push("bulb mark", el, c, [45, 135, 225, 315].map((deg) => [c[0] + off * Math.cos((deg * Math.PI) / 180), c[1] + off * Math.sin((deg * Math.PI) / 180)]), { stroke: cs.fill, width: +(2 * r).toFixed(2), station: el.closest("[data-lit]")?.dataset.lit === "true" });
    }
    // Clips on a tester: the body's outline, and an open clip's raised jaw.
    for (const clip of document.querySelectorAll(`${art} .owl-loop .il-clip`)) {
      const open = clip.dataset.open === "true";
      const body = clip.querySelector("rect");
      if (body) rectSides(`clip body, ${clip.dataset.side}${open ? ", open" : ""}`, body);
      const jaw = open ? clip.querySelector("path") : null;
      if (jaw) {
        const n = jaw.getAttribute("d").match(/-?[\d.]+/g).map(Number);
        side(`clip jaw, ${clip.dataset.side}`, jaw, [n[0], n[1]], [n[2], n[3]], [0, 0]);
      }
    }
    // The teaser's loose clip.
    for (const el of document.querySelectorAll(`${art} .owl-teaser-jaw`)) {
      const n = el.getAttribute("d").match(/-?[\d.]+/g).map(Number);
      side("teaser clip jaw", el, [n[0], n[1]], [n[2], n[3]], [n[0], 0]);
    }
    for (const el of document.querySelectorAll(`${art} .owl-teaser-clip`)) rectSides("teaser clip body", el);
    // The minus wire's jacket edge: the strip of it that shows beside the jacket, on the longest straight run, against
    // what is just outside the wire, on both sides at five places along the run. A label box lies over part of the
    // bottom run on Screens 2, 4 and 5 at small stage sizes, so each place is its own pair and a covered place is
    // left out (forcedContrast).
    for (const el of document.querySelectorAll(`${art} .il5-wire[data-side="minus"] path:nth-child(3)`)) {
      const n = el.getAttribute("d").match(/-?[\d.]+/g).map(Number);
      let best = null;
      for (let i = 0; i + 3 < n.length; i += 2) {
        const len = Math.hypot(n[i + 2] - n[i], n[i + 3] - n[i + 1]);
        if (!best || len > best.len) best = { len, a: [n[i], n[i + 1]], b: [n[i + 2], n[i + 3]] };
      }
      if (!best || best.len < 40) continue;
      const m = el.getScreenCTM();
      const k = Math.hypot(m.a, m.b);
      const edge = parseFloat(getComputedStyle(el).strokeWidth);
      const jacket = parseFloat(getComputedStyle(el.nextElementSibling).strokeWidth);
      const A = pt(el, ...best.a);
      const B = pt(el, ...best.b);
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]);
      const nrm = [-(B[1] - A[1]) / len, (B[0] - A[0]) / len];
      const strip = ((edge + jacket) / 4) * k;
      const off = (edge / 2) * k + 2.5;
      const at = (f, d) => [A[0] + (B[0] - A[0]) * f + nrm[0] * d, A[1] + (B[1] - A[1]) * f + nrm[1] * d];
      const pairs = [0.1, 0.3, 0.5, 0.7, 0.9].flatMap((f) => [{ on: at(f, strip), out: at(f, off) }, { on: at(f, -strip), out: at(f, -off) }]);
      push("minus wire edge", el, pairs[4].on, pairs.map((q) => q.out), { width: +(((edge - jacket) / 2) * k).toFixed(2), pairs });
    }
    const system = Object.fromEntries(
      ["Canvas", "CanvasText", "Highlight", "ButtonText", "GrayText"].map((name) => {
        const probe = document.createElement("span");
        probe.style.color = name;
        document.body.appendChild(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return [name, c];
      }),
    );
    // The cradle of a bench whose LED is a control is that control's outline: ButtonText while it takes input,
    // GrayText while it is locked, Highlight under keyboard focus, and plain CanvasText on a lit or ended bench.
    const ended = document.querySelector(".owl-root")?.dataset.ended === "true";
    const ledFocused = !!document.querySelector(".owl-hit-led:focus-visible");
    const outlineOf = (el) => {
      if (!el.classList.contains("owl-cradle") || !el.closest(".owl-loop")) return "CanvasText";
      if (ledFocused) return "Highlight";
      if (ended || !el.dataset.control) return "CanvasText";
      return el.dataset.control === "locked" ? "GrayText" : "ButtonText";
    };
    const surfaces = [...document.querySelectorAll(`${art} .owl-board, ${art} .owl-cradle, ${art} .owl-window, ${art} .owl-loupe-bg, ${art} .owl-inset-bg, ${art} .owl-collar, ${art} .owl-teaser-bg, ${art} .owl-marker-plate`)].map((el) => {
      const cs = getComputedStyle(el);
      return { name: el.getAttribute("class"), fill: cs.fill, fillOpacity: cs.fillOpacity, stroke: cs.stroke, want: outlineOf(el) };
    });
    return { list, system, surfaces, marks, forced: matchMedia("(forced-colors: active)").matches, dark: matchMedia("(prefers-color-scheme: dark)").matches };
  });
}

const rgbOf = (css) => (css.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((v) => Math.round(Number(v)));

/**
 * Forced colours, measured on the screenshot: every flat rim edge, rim, dome outline and ray reads at least 3:1
 * against the pixels around it, and every surface they are drawn on is Canvas with a CanvasText outline.
 * A stroke thinner than two pixels is anti-aliased, so the stroke's colour is the pixel of the 3 x 3 on it that is
 * nearest the text colour it is drawn in. At least 60% of the points around a part must pass: on Screen 4 a ray
 * runs across the dashed ring that marks the LED, and rays sit close enough for a point to land on the next one.
 * The same holds for the parts that are dark ink in the normal palette: the fort bulb's witness dot (against the
 * page-colour edge round it), clip bodies and raised jaws, the teaser's loose clip and the minus wire's jacket edge.
 */
async function forcedContrast(t, page, where, { scheme, expect = [] } = {}) {
  const probe = await contrastTargets(page);
  const png = decodePng(await page.screenshot());
  const canvas = rgbOf(probe.system.Canvas);
  t.ok(probe.forced && (scheme === "dark" ? luminance(canvas) < 0.1 : luminance(canvas) > 0.8), `${where}: forced colours are on with the ${scheme} palette`, JSON.stringify(probe.system));
  t.none(
    probe.surfaces.filter((s) => s.fill !== probe.system.Canvas || s.stroke !== probe.system[s.want] || Number(s.fillOpacity) !== 1).map((s) => `${s.name} fill ${s.fill} stroke ${s.stroke} want ${s.want}`),
    `${where}: every surface under the LED is Canvas with a CanvasText outline; a control LED's cradle is its outline (${probe.surfaces.map((s) => s.want).filter((w) => w !== "CanvasText").join(", ") || "none here"}) (${probe.surfaces.length} surfaces)`,
  );
  t.none(
    probe.marks.filter((m) => m.fill !== probe.system.CanvasText || m.edge !== probe.system.Canvas || m.edgeOutsidePx < 1.5).map((m) => JSON.stringify(m)),
    `${where}: the fort bulb's witness dot is CanvasText with a Canvas edge at least 1.5 px wide round it (${probe.marks.length} drawn)`,
  );
  const ink = rgbOf(probe.system.CanvasText);
  const groups = {};
  for (const tg of probe.list) {
    const outs = tg.outs.map(([x, y]) => png.pixel(Math.round(x), Math.round(y)));
    const around = [];
    for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) around.push(png.pixel(Math.round(tg.on[0]) + dx, Math.round(tg.on[1]) + dy));
    const ratios = (c) => outs.map((o) => contrast(c, o));
    const score = (c) => ratios(c).sort((a, b) => a - b)[Math.floor(outs.length / 2)];
    const far = (c) => Math.hypot(c[0] - ink[0], c[1] - ink[1], c[2] - ink[2]);
    let on = around.reduce((best, c) => (far(c) < far(best) ? c : best));
    let r = ratios(on);
    let covered = 0;
    if (tg.pairs) {
      // Each place has its own point on the stroke. A place where the stroke's own colour is not on the screen is
      // covered by something drawn over it (a label box) and is left out; at least half must be in the open.
      const near = (p) => {
        let best = null;
        for (let dx = -1; dx <= 1; dx += 1) for (let dy = -1; dy <= 1; dy += 1) {
          const c = png.pixel(Math.round(p[0]) + dx, Math.round(p[1]) + dy);
          if (!best || far(c) < far(best)) best = c;
        }
        return best;
      };
      const seen = tg.pairs.map((q) => ({ on: near(q.on), out: png.pixel(Math.round(q.out[0]), Math.round(q.out[1])) })).filter((q) => far(q.on) < 48);
      covered = tg.pairs.length - seen.length;
      on = seen[0]?.on ?? on;
      r = seen.length * 2 >= tg.pairs.length ? seen.map((q) => contrast(q.on, q.out)) : [0];
    }
    const passing = r.filter((v) => v >= MIN_CONTRAST).length;
    const key = tg.kind === "bulb mark" ? `bulb mark, bulb ${tg.station ? "lit" : "off"}` : `${tg.kind}, ${tg.place}${tg.lit ? ", lit" : ", dark"}`;
    const g = (groups[key] ??= { count: 0, worst: Infinity, fails: [], colours: new Set(), strokes: new Set() });
    g.count += 1;
    // The contrast against the surface the part sits on: the middle value of its samples.
    const typical = tg.pairs ? [...r].sort((a, b) => a - b)[Math.floor(r.length / 2)] : score(on);
    g.worst = Math.min(g.worst, typical);
    g.covered = (g.covered ?? 0) + covered;
    g.colours.add(`${hex(on)} on ${[...new Set(outs.map(hex))].join("/")}`);
    g.strokes.add(tg.stroke);
    if (passing < Math.ceil(r.length * 0.6) || tg.stroke !== probe.system.CanvasText) g.fails.push(`${hex(on)} (${tg.stroke}, ${tg.width} px) vs ${outs.map(hex).join(",")} = ${r.map((v) => v.toFixed(2)).join(",")} at ${tg.on.map(Math.round).join(",")}`);
  }
  for (const [key, g] of Object.entries(groups)) {
    t.none(g.fails, `${where}: ${key} is CanvasText and at least ${MIN_CONTRAST}:1 against what is around it (${g.count} measured, least ${g.worst.toFixed(2)}:1${g.covered ? `, ${g.covered} places under a label left out` : ""}, ${[...g.colours].slice(0, 3).join("; ")})`);
  }
  const kinds = Object.keys(groups);
  for (const want of expect) t.ok(kinds.some((k) => k.startsWith(want)), `${where}: measured ${want}`, kinds.join(" | "));
  return Object.fromEntries(Object.entries(groups).map(([k, g]) => [k, { count: g.count, least: +g.worst.toFixed(2), colours: [...g.colours] }]));
}

gate("s1-no-credit", {}, async ({ t, d, shot }) => {
  let s = await d.snap();
  t.eq([s.screen, s.primary?.ready, s.lock], ["s1", false, L("l3.s1.lockContinue")], "Screen 1 opens with Continue locked");
  t.eq([s.pills.bulb, s.pills.led], [{ text: L("l3.s1.bulbStatusOn"), lit: true }, { text: L("l3.s1.ledStatusOff"), lit: false }], "bulb starts lit, LED tester starts off");
  t.eq(s.flipControls, 0, "no LED flip control on Screen 1");
  t.eq(s.swName, L("l3.s1.ledSwitchAria"), "tester switch name");
  capsuleCheck(t, s, "s1 start");
  await d.primary();
  t.eq((await d.snap()).screen, "s1", "locked Continue does nothing");
  // A flip of an unlit bulb shows nothing.
  await d.lamp();
  s = await d.snap();
  t.eq([s.pills.bulb.text, s.live], [L("l3.s1.bulbStatusOff"), L("l3.s1.liveBulbOff")], "bulb switched off: status and live line");
  await d.flipBulb();
  s = await d.snap();
  t.eq([s.chips.bulb, s.live, s.bulb.flipped], ["todo", L("l3.s1.liveBulbFlippedOff"), true], "flipping the unlit bulb earns nothing and says so");
  await d.lamp();
  await d.sw();
  s = await d.snap();
  t.eq([s.chips.bulb, s.chips.led, s.primary.ready, s.lit], ["todo", "done", false, true], "LED alone leaves Continue locked");
  t.eq(s.live, L("l3.s1.liveLedLit"), "LED lit live line");
  rayCheck(t, s, "s1 LED lit");
  await d.sw();
  s = await d.snap();
  t.eq([s.live, s.pills.led.text, s.chips.led], [L("l3.s1.liveLedOff"), L("l3.s1.ledStatusOff"), "done"], "LED switched off: went dark, test stays logged");
  await d.flipBulb();
  s = await d.snap();
  t.eq([s.chips.bulb, s.live, s.primary.ready, s.bulb.lit], ["done", L("l3.s1.liveBulbFlipped"), true, true], "flipping the lit bulb finishes Screen 1");
  t.eq(s.text, L("l3.s1.afterBothOff"), "both logged with the tester off: the off wording");
  await d.sw();
  t.eq((await d.snap()).text, L("l3.s1.afterBoth"), "both on: the after line");
  await shot("s1-done");
});

gate("s2-no-credit", {}, async ({ t, d, page, shot }) => {
  await d.toS2();
  let s = await d.snap();
  t.eq([s.step, s.lockedChip, s.primary.ready, s.lock, s.live], ["predict", true, false, L("l3.s2.lockPredict"), L("l3.s2.entryLive")], "Screen 2 opens on Predict, controls locked");
  t.eq([s.swName, s.flipName], [L("l3.s2.switchAria"), L("l3.s2.flipLedBtn")], "switch and flip names");
  t.eq(s.caption2?.hidden, true, "the sim note is held back until Test");
  await d.flip();
  await d.sw();
  s = await d.snap();
  t.eq([s.way, s.sw, s.lit], ["forward", true, true], "locked switch and flip take no input before Test");
  await d.primary();
  t.eq((await d.snap()).step, "predict", "Next without a pick does nothing");
  // Arrow keys move the pick and never commit.
  await page.locator('input[name="owl-predict"]').nth(0).focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  s = await d.snap();
  t.eq([s.step, s.radios], ["predict", [false, false, true, false]], "arrow keys move the prediction and do not commit it");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary.label, s.primary.ready, s.lock], ["why", L("l3.s2.commitTest"), false, L("l3.s2.lockWhy")], "Why? opens only on the step button");
  await page.locator('input[name="owl-why"]').nth(0).focus();
  await page.keyboard.press("ArrowDown");
  t.eq((await d.snap()).step, "why", "arrow keys do not commit the reason");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.lockedChip, s.primary.ready, s.lock, s.caption2], ["test", false, false, L("l3.s2.test.lockContinue"), { text: L("l3.s2.test.simNote"), hidden: false }], "Test opens with the sim note");
  t.has(s.live, L("l3.s2.test.simNote"), "the sim note is announced");
  // Forward and lit is the starting point, not an observation.
  await d.primary();
  t.eq((await d.snap()).step, "test", "a lit forward LED alone does not finish Test");
  // Nothing counts with the switch off.
  await d.sw();
  s = await d.snap();
  t.eq([s.pill, s.prompt, s.nudge], [L("l3.status.lightOff"), L("l3.s2.test.promptSwitchOn"), L("l3.s2.test.nudgeSwitchOn")], "switch off: prompt and nudge ask for power");
  await d.flip();
  s = await d.snap();
  t.eq(s.live, `${L("l3.s2.liveFlippedSwitchOff")} ${L("l3.s2.test.nudgeSwitchOn")}`, "flip with the switch off: is dark, not went dark");
  await d.flip();
  await d.flip();
  await d.flip();
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary.ready, s.way], ["test", false, "forward"], "four flips with the switch off count nothing");
  await d.sw();
  s = await d.snap();
  t.eq([s.live, s.primary.ready], [L("l3.s2.liveForwardLit"), false], "switch on with a forward LED: lit, still not both directions");
  await d.flip();
  s = await d.snap();
  t.eq([s.live, s.lit, s.pill, s.nudge], [`${L("l3.s2.liveReversedWentDark")} ${L("l3.s2.test.nudgeFlipBack")}`, false, L("l3.status.lightDarkSwitchOn"), L("l3.s2.test.nudgeFlipBack")], "powered flip to reversed: the lit LED went dark");
  capsuleCheck(t, s, "s2 reversed");
  rayCheck(t, s, "s2 reversed");
  await shot("s2-reversed-dark");
  await d.primary();
  t.eq((await d.snap()).step, "test", "reversed alone does not finish Test");
  // Off and on again with the LED reversed: it was dark already.
  await d.sw();
  await d.sw();
  t.eq((await d.snap()).live, `${L("l3.s2.liveReversedDark")} ${L("l3.s2.test.nudgeFlipBack")}`, "switch on with a reversed LED: stays dark, never went dark");
  // Flip forward with the switch off, then on: forward counts only when seen under power.
  await d.sw();
  await d.flip();
  await d.primary();
  t.eq((await d.snap()).step, "test", "forward with the switch off does not count");
  await d.sw();
  s = await d.snap();
  t.eq([s.lit, s.primary.ready, s.promptDone, s.live], [true, true, "true", L("l3.s2.liveForwardLit")], "forward and lit under power finishes Test");
  rayCheck(t, s, "s2 forward");
  capsuleCheck(t, s, "s2 forward");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary.ready, s.lock, s.depthLocked, s.reconcileBtns], ["explain", false, L("l3.s2.lockReconcile"), true, 2], "Explain: Continue and depth locked until the reconcile pick");
  t.eq(s.live, `${L(pairKey(2, 1))} ${L("l3.s2.reconcile.stem")}`, "Explain announces only the neutral comparison and the question");
  t.lacks([s.rail, s.railNames, s.railHidden, s.live].join(" | "), S2_ANSWER, "before the pick: nothing of the answer in the rail, its names or the live region");
  t.eq([s.guess, s.prof, s.depthToggle, s.evidence], [null, null, false, []], "before the pick: no Didn't hold card, no Professor line, no Engineering depth, no badge");
  await d.primary();
  t.eq((await d.snap()).screen, "s2", "locked Continue does nothing");
  await d.poke('[data-reconcile="1"]');
  s = await d.snap();
  t.eq([s.primary.ready, s.depthToggle, s.prof, s.evidence], [true, true, L("l3.s2.reconcile.explain"), [{ picked: false, fits: true, badge: L("l3.s2.badgeFits") }, { picked: true, fits: false, badge: L("l3.s2.badgeCheck") }]], "the other reconcile pick also opens Continue, with both badges");
  t.eq([s.guessChip, s.guess, s.depthText], [L("l3.s2.studentChipDidNotHold"), L("l3.s2.studentDidNotHold"), null], "after the pick: Student Ohmie's guess did not hold, and Engineering depth is there but collapsed");
  t.has(s.live, L("l3.s2.reconcile.explain"), "the pick announces Professor's explanation");
  t.eq(s.profImg, [{ alt: "", w: 36, src: "/lesson/instant-loop/professor-ohmie-72.png" }], "Professor portrait: decorative, 36 px, the Instant Loop export");
  t.none(s.stageImgs.filter((src) => /professor/.test(src)), "no Professor art on the stage");
  await d.poke(".il-depth-toggle");
  t.eq((await d.snap()).depthText, L("l3.s2.eng"), "Engineering depth opens");
  await shot("s2-explained");
  await d.primary();
  await d.waitScreen("s3");
  t.eq((await d.snap()).screen, "s3", "Continue moves to Screen 3");
});

gate("s2-pairs", { timeout: 420000 }, async ({ t, d, page }) => {
  const worst = { overflow: -Infinity, at: "" };
  for (let predict = 0; predict < 4; predict += 1)
    for (let why = 0; why < 4; why += 1) {
      const reconcile = (predict + why) % 2;
      const where = `predict ${predict} why ${why}`;
      await d.toS2();
      await d.toS2Test({ predict, why });
      await d.flip();
      await d.flip();
      await d.primary();
      let s = await d.snap();
      const key = pairKey(predict, why);
      t.eq([s.pair, s.pairText], [key, L(key)], `${where}: feedback ${key.split(".").at(-1)}`);
      // Before the pick: the learner's own prediction and reason, the neutral comparison and the question. Nothing
      // of the answer is on the page, in a name or in the live region, and Engineering depth is locked.
      t.has(s.rail, L(`l3.s2.predict.opt${predict}`), `${where}: the recorded prediction shows`);
      t.has(s.rail, L(`l3.s2.why.opt${why}`), `${where}: the recorded reason shows`);
      t.eq(s.live, `${L(key)} ${L("l3.s2.reconcile.stem")}`, `${where}: live line is the comparison and the question`);
      t.lacks([s.rail, s.railNames, s.railHidden, s.live].join(" | "), S2_ANSWER, `${where}: nothing of the answer before the pick (visible, names, live)`);
      t.eq([s.guess, s.prof, s.depthToggle, s.depthLocked, s.depthText, s.evidence, s.reconcileBtns, s.primary.ready], [null, null, false, true, null, [], 2, false], `${where}: no Didn't hold card, no Professor line, no badge, depth locked, Continue locked`);
      let r = await railState(page);
      if (r.overflow > worst.overflow) Object.assign(worst, { overflow: r.overflow, at: `${where} before the pick` });
      railChecks(t, r, `${where} before the pick`);
      await d.poke(`[data-reconcile="${reconcile}"]`);
      s = await d.snap();
      t.eq([s.primary.ready, s.evidence.find((e) => e.picked)?.fits], [true, reconcile === 0], `${where}: reconcile pick ${reconcile} opens Continue`);
      // After the pick: Professor's explanation, what became of Student Ohmie's guess, and a collapsed depth toggle.
      t.eq([s.prof, s.guess, s.depthToggle, s.depthLocked, s.depthText], [L("l3.s2.reconcile.explain"), L("l3.s2.studentDidNotHold"), true, false, null], `${where}: the explanation and a collapsed Engineering depth arrive with the pick`);
      t.has(s.live, L("l3.s2.reconcile.explain"), `${where}: the pick announces the explanation`);
      r = await railState(page);
      if (r.overflow > worst.overflow) Object.assign(worst, { overflow: r.overflow, at: `${where} after the pick` });
      railChecks(t, r, `${where} after the pick`);
      await d.reload();
    }
  t.note("worstRailOverflow", worst);
});

gate("s3-no-credit", {}, async ({ t, d, page, shot }) => {
  await d.toS3();
  let s = await d.snap();
  t.eq([s.screen, s.primary.ready, s.lock, s.chips, s.lit, s.live], ["s3", false, L("l3.s3.lockContinue"), { clues: "todo", align: "todo" }, false, L("l3.s3.entryLive")], "Screen 3 opens locked, LED reversed and dark");
  capsuleCheck(t, s, "s3 start");
  // The same clue three times is one clue.
  for (let i = 0; i < 3; i += 1) await d.clue("long");
  s = await d.snap();
  t.eq([s.clues, s.chips.clues, s.caption], [{ long: true, short: false, flat: false }, "todo", { id: "long", text: L("l3.s3.clueLongCaption") }], "pressing one clue three times counts once");
  // Align only.
  await d.flip();
  s = await d.snap();
  t.eq([s.lit, s.chips, s.primary.ready, s.nudge], [true, { clues: "todo", align: "done" }, false, L("l3.s3.nudgeClues")], "aligned without all clues: locked, with the clue nudge");
  t.eq(s.live, `${L("l3.s3.liveFlippedLit")} ${L("l3.s3.nudgeClues")}`, "flip to forward: lit");
  const r = await rendered(page);
  t.eq([r.long, r.flat], [r.clamp, OPPOSITE[r.clamp]], "forward as drawn: longer leg at the plus clamp, flat edge at minus");
  await d.flip();
  s = await d.snap();
  t.eq([s.live, s.lit], [L("l3.s3.liveFlippedWentDark"), false], "flip to reversed: the lit tester went dark");
  // Clues only.
  await d.clue("short");
  await d.clue("flat");
  s = await d.snap();
  t.eq([s.chips, s.primary.ready, s.nudge, s.caption.id], [{ clues: "done", align: "todo" }, false, L("l3.s3.nudgeAlign"), "flat"], "all clues with a reversed LED: locked, with the align nudge");
  await d.primary();
  t.eq((await d.snap()).screen, "s3", "locked Continue does nothing");
  await shot("s3-clues-only");
  await d.flip();
  s = await d.snap();
  t.eq([s.primary.ready, s.prof, s.depthToggle, s.live], [true, L("l3.s3.explain"), true, `${L("l3.s3.liveFlippedLit")} ${L("l3.s3.explain")}`], "clues and align: Continue opens with Professor's line");
  // Continue needs the LED forward now, not earlier.
  await d.flip();
  s = await d.snap();
  t.eq([s.primary.ready, s.chips.align], [false, "todo"], "flipping back to reversed locks Continue again");
  await d.flip();
  await d.primary();
  await d.waitScreen("s4");
  t.eq((await d.snap()).screen, "s4", "Continue moves to Screen 4");
});

gate("s4-no-credit", {}, async ({ t, d, page, shot }) => {
  await d.toS4();
  let s = await d.snap();
  t.eq([s.screen, s.lockedChip, s.primary.ready, s.lock, s.profBtn, s.live], ["s4", true, false, L("l3.s4.lockContinue"), true, L("l3.s4.entryLive")], "Screen 4 opens locked on Professor's check");
  t.eq([s.way, s.sw, s.open, s.lit, s.doorway], ["reversed", true, [], false, false], "the doorway LED is reversed and dark, switch on, clips closed");
  t.eq([s.swName, s.flipName, s.clipNames, s.clipChecked], [L("l3.s4.switchAria"), L("l3.s4.flipLedAria"), S4_CLIP, { plus: "true", minus: "true" }], "switch, LED and clip names; clips are switches");
  t.eq(s.rings, [], "no ring before the check");
  t.eq([s.ledWay, s.ledDescribedBy], [{ way: "reversed", text: L("l3.s4.ledReversedAria"), id: "owl-led-pos" }, "owl-led-pos"], "the doorway LED control is described by which way it sits: reversed");
  t.has(s.stageLabel, L("l3.s4.ledReversedAria"), "the stage name says the doorway LED is reversed");
  capsuleCheck(t, s, "s4 start");
  // Nothing moves before both checks.
  await d.flip();
  await d.sw();
  await d.clip("plus");
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.way, s.sw, s.open], ["reversed", true, []], "locked LED, switch and clips take no input before the check");
  // The check runs on timers and cannot be rushed.
  const t0 = Date.now();
  await d.act("prof-trace");
  s = await d.snap();
  t.eq([s.profSteps, s.rings, s.live], [["current", "todo"], ["prof:minusClip", "prof:plusClip", "prof:switch"], `${L("l3.s4.step1Label")}.`], "step 1 rings the switch and both clips");
  for (let i = 0; i < 4; i += 1) {
    await d.act("prof-trace");
    await d.flip();
  }
  s = await d.snap();
  t.eq([s.profSteps[0], s.way, s.lockedChip], ["current", "reversed", true], "pressing again during step 1 skips nothing and opens nothing");
  await page.waitForFunction(() => document.querySelector(".il5-prof-steps li:nth-child(2)")?.dataset.state === "current", null, { timeout: 4000 });
  const step2At = Date.now() - t0;
  s = await d.snap();
  t.eq([s.sweep, s.rings, s.lockedChip], [true, ["prof:led"], true], "step 2 sweeps battery plus to the plus clamp and rings the LED");
  await shot("s4-step2");
  await d.act("prof-trace");
  await d.flip();
  t.eq((await d.snap()).way, "reversed", "the LED stays locked during step 2");
  await page.waitForSelector('.owl-ring[data-ring="guide"]', { timeout: 4000 });
  const openAt = Date.now() - t0;
  t.ok(step2At >= 1200 && openAt >= 2300, "the check takes its full time (1300 ms, then 1100 ms)", `step 2 at ${step2At} ms, repair at ${openAt} ms`);
  t.note("checkTiming", { step2At, openAt });
  s = await d.snap();
  t.eq([s.profSteps, s.lockedChip, s.prompt, s.s4line, s.rings, s.lock, s.prof], [["done", "done"], false, L("l3.s4.prompt"), null, ["guide:led"], L("l3.s4.lockFixLed"), L("l3.s4.textRepair")], "the repair opens with the LED ringed");
  // The full partition of a dark tester.
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.s4line, s.prompt, s.rings, s.clipChecked.minus], [L("l3.s4.wrongOpenClipAndReversed"), L("l3.s4.promptFlipAndClip"), ["guide:led", "guide:minusClip"], "false"], "open clip and reversed LED");
  t.eq(s.live, `${fill(L("l3.clip.liveOpenedStillDark"), { clip: S4_CLIP.minus })} ${L("l3.s4.wrongOpenClipAndReversed")}`, "opening a clip on a dark LED: remains dark, never went dark");
  await d.flip();
  s = await d.snap();
  t.eq([s.s4line, s.prompt, s.rings, s.lit], [L("l3.s4.wrongOpenClip"), L("l3.s4.promptCloseClip"), ["guide:minusClip"], false], "forward LED with an open clip stays dark");
  t.eq(s.live, `${L("l3.s4.liveFlippedDark")} ${L("l3.s4.wrongOpenClip")}`, "flip that leaves it dark: is dark, never went dark");
  capsuleCheck(t, s, "s4 forward dark");
  await shot("s4-open-clip");
  await d.sw();
  s = await d.snap();
  t.eq([s.s4line, s.prompt, s.rings, s.pill], [L("l3.s4.wrongSwitchAndClip"), L("l3.s4.promptSwitchAndClip"), ["guide:minusClip", "guide:switch"], L("l3.status.lightOff")], "switch off with an open clip left");
  t.eq(s.live, `${L("l3.s4.liveSwitchOff")} ${L("l3.s4.wrongSwitchAndClip")}`, "switch off live line");
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.s4line, s.prompt, s.rings], [L("l3.s4.wrongSwitchOff"), L("l3.s4.promptSwitchOn"), ["guide:switch"]], "everything right but the switch");
  t.eq(s.live, `${fill(L("l3.clip.liveConnectedDark"), { clip: S4_CLIP.minus })} ${L("l3.s4.wrongSwitchOff")}`, "clip reconnected with the switch off: stays dark");
  t.eq(s.primary.ready, false, "Continue stays locked while the LED is dark");
  await d.sw();
  s = await d.snap();
  t.eq([s.lit, s.doorway, s.s4line, s.prompt, s.primary.ready, s.rings], [true, true, L("l3.s4.successRestored"), L("l3.s4.promptSolved"), true, []], "switch on: lit, doorway lit, the restored line");
  t.eq(s.live, `${L("l3.s4.liveSwitchOn")} ${L("l3.s4.successRestored")}`, "switch on live line");
  t.eq(s.ledWay, { way: "forward", text: L("l3.s4.ledAlignedAria"), id: "owl-led-pos" }, "the alignment label follows the LED: aligned once it is turned");
  t.has(s.stageLabel, L("l3.s4.ledAlignedAria"), "the stage name says the doorway LED is aligned");
  rayCheck(t, s, "s4 lit");
  capsuleCheck(t, s, "s4 lit");
  // The solved bench locks.
  await d.flip();
  await d.clip("plus");
  await d.sw();
  s = await d.snap();
  t.eq([s.lit, s.way, s.open, s.sw], [true, "forward", [], true], "the solved bench takes no more input");
  await shot("s4-done");
});

gate("s4-flip-only", {}, async ({ t, d }) => {
  await d.toS4();
  await d.profCheck();
  await d.flip();
  const s = await d.snap();
  t.eq([s.lit, s.s4line, s.live], [true, L("l3.s4.success"), `${L("l3.s4.liveFlippedLit")} ${L("l3.s4.success")}`], "a plain flip: lit, the success line, no detour");
  t.eq([s.rings, s.sweep], [[], false], "no ring and no sweep once the doorway LED is lit");
});

gate("s4-reduced", { reduced: true }, async ({ t, d, page, shot }) => {
  await d.toS4();
  await d.act("prof-trace");
  let s = await d.snap();
  t.eq([s.profSteps, s.rings], [["current", "todo"], ["prof:minusClip", "prof:plusClip", "prof:switch"]], "reduced motion: one press shows step 1");
  // Step 1 stays until the next press, and the button and the announcement both say which press that is.
  t.eq([s.profBtnInfo, s.live], [{ label: L("l3.s4.traceNextBtn"), description: L("l3.s4.traceNextBtnAria"), next: true }, L("l3.s4.liveStep1Reduced")], "static step 1: the button names the press that shows step 2, and the live line says so");
  t.ok(L("l3.s4.traceNextBtn") !== L("l3.s4.traceBtn") && s.rail.includes(L("l3.s4.traceNextBtn")), "static step 1: the visible label is no longer Watch Professor check", s.rail);
  await page.waitForTimeout(2800);
  s = await d.snap();
  t.eq([s.profSteps, s.lockedChip, s.profBtn], [["current", "todo"], true, true], "nothing advances by itself");
  await d.flip();
  t.eq((await d.snap()).way, "reversed", "the LED stays locked on step 1");
  await shot("s4-step1-static");
  await d.act("prof-trace");
  s = await d.snap();
  t.eq([s.profSteps, s.lockedChip, s.rings, s.prompt], [["done", "done"], false, ["guide:led"], L("l3.s4.prompt")], "the second press finishes the check and opens the repair");
  t.eq(s.live, `${L("l3.s4.step2Label")}. ${L("l3.s4.liveModelDone")} ${L("l3.s4.prompt")}`, "reduced motion live line");
  await d.flip();
  t.eq((await d.snap()).lit, true, "the repair works");
});

// With motion the check runs by itself: the button keeps its first name through step 1 and never claims a next press.
gate("s4-trace-button-timed", {}, async ({ t, d }) => {
  await d.toS4();
  let s = await d.snap();
  t.eq(s.profBtnInfo, { label: L("l3.s4.traceBtn"), description: L("l3.s4.traceBtnAria"), next: false }, "before the check: Watch Professor check");
  await d.act("prof-trace");
  s = await d.snap();
  t.eq([s.profBtnInfo?.label ?? L("l3.s4.traceBtn"), s.profBtnInfo?.next ?? false, s.live], [L("l3.s4.traceBtn"), false, `${L("l3.s4.step1Label")}.`], "timed step 1: no next-press label and the plain step line");
});

// Leo's partition of the dark doorway tester (e6175): power x open clips (0, 1, 2) x LED way, eleven dark cells,
// written out by hand. Each cell has its own line and action chip, the guide rings are the parts still wrong, and the
// live line ends with the cell's line.
gate("s4-partition", {}, async ({ t, d, shot }) => {
  await d.toS4();
  await d.profCheck();
  const CELLS = {
    "on 0 reversed": [null, "l3.s4.prompt"],
    "on 1 forward": ["l3.s4.wrongOpenClip", "l3.s4.promptCloseClip"],
    "on 1 reversed": ["l3.s4.wrongOpenClipAndReversed", "l3.s4.promptFlipAndClip"],
    "on 2 forward": ["l3.s4.wrongOpenClips", "l3.s4.promptCloseClips"],
    "on 2 reversed": ["l3.s4.wrongOpenClipsAndReversed", "l3.s4.promptFlipAndClips"],
    "off 0 forward": ["l3.s4.wrongSwitchOff", "l3.s4.promptSwitchOn"],
    "off 0 reversed": ["l3.s4.wrongSwitchAndReversed", "l3.s4.promptSwitchAndFlip"],
    "off 1 forward": ["l3.s4.wrongSwitchAndClip", "l3.s4.promptSwitchAndClip"],
    "off 1 reversed": ["l3.s4.wrongSwitchAndFault", "l3.s4.promptSwitchAndFix"],
    "off 2 forward": ["l3.s4.wrongSwitchAndClips", "l3.s4.promptSwitchAndClips"],
    "off 2 reversed": ["l3.s4.wrongSwitchAndFaultClips", "l3.s4.promptSwitchAndFixClips"],
  };
  const lines = Object.values(CELLS).map(([line]) => line).filter(Boolean);
  t.eq(new Set(lines).size, 10, "ten dark cells have a line of their own (the opening cell has only its prompt)");
  t.eq(new Set(Object.values(CELLS).map(([, prompt]) => prompt)).size, 11, "eleven dark cells, eleven different prompts");
  const seen = new Set();
  const look = async (where) => {
    const s = await d.snap();
    const cell = `${s.sw ? "on" : "off"} ${s.open.length} ${s.way}`;
    seen.add(cell);
    const [line, prompt] = CELLS[cell] ?? ["l3.s4.success", "l3.s4.promptSolved"];
    const rings = [...(s.sw ? [] : ["guide:switch"]), ...s.open.map((id) => `guide:${id}Clip`), ...(s.way === "reversed" ? ["guide:led"] : [])].sort();
    t.eq([s.lit, s.s4line, s.prompt, s.rings], [false, line ? L(line) : null, L(prompt), rings], `${where} (${cell}): its own line and prompt, rings on what is still wrong`);
    if (line) t.ok(s.live.endsWith(L(line)), `${where} (${cell}): the live line ends with the cell's line`, s.live);
    return s;
  };
  await look("repair opens");
  // One control at a time, never through the lit cell (on, clips closed, forward).
  for (const [press, where] of [["sw", "switch off"], ["flip", "LED forward"], ["plus", "plus clip open"], ["flip", "LED reversed"], ["minus", "both clips open"], ["flip", "LED forward"], ["sw", "switch on"], ["flip", "LED reversed"], ["plus", "plus clip closed"], ["flip", "LED forward"]]) {
    if (press === "sw") await d.sw();
    else if (press === "flip") await d.flip();
    else await d.clip(press);
    await look(where);
  }
  t.eq([...seen].sort(), Object.keys(CELLS).sort(), "all eleven dark cells were on screen");
  // The cell Fable noted: switch off, LED reversed, clips closed never asks to close a clip.
  t.ok(!/\bclose\b/i.test(L("l3.s4.wrongSwitchAndReversed")) && !/clip/i.test(L("l3.s4.promptSwitchAndFlip")), "switch off with a reversed LED and closed clips: no line asks to close a clip", `${L("l3.s4.wrongSwitchAndReversed")} / ${L("l3.s4.promptSwitchAndFlip")}`);
  await shot("s4-on-one-clip-forward");
  await d.clip("minus");
  const s = await d.snap();
  t.eq([s.lit, s.s4line, s.prompt, s.rings], [true, L("l3.s4.successRestored"), L("l3.s4.promptSolved"), []], "the last clip closed: lit, the restored line, no ring");
});

// ── Screen 5 ──────────────────────────────────────────────────────────────────

/** Marker `n` (1 or 2 of 3) is lit: one neutral line and Next marker. No XP, no result, no next set, and the bench is
 * locked. */
async function marker1Lit(t, d, where, n = 1) {
  let s = await d.snap();
  t.eq([s.lit, s.markerDone, s.observation, s.nextMarker, s.footer], [true, MARKER_DONE(n), MARKER_DONE(n), L("l3.s5.nextMarkerBtn"), ["next-marker"]], `${where}: marker ${n} lit shows one line and only Next marker`);
  t.eq([s.solved, s.results, s.deal, s.restart, s.comingSoon, s.teaser, s.ended, s.hintBtn, s.hint, s.rings], [null, [], null, false, null, false, false, null, null, []], `${where}: no result, no XP line, no next set, no replay, no teaser, no hint on marker ${n}`);
  t.ok(!/XP/.test(`${s.rail} ${s.live}`), `${where}: no XP is named on marker ${n}`, `${s.rail} / ${s.live}`);
  t.ok(s.live.endsWith(MARKER_DONE(n)), `${where}: the live line ends with the way on`, s.live);
  t.eq(s.marker, { n: String(n), text: MARKER(n) }, `${where}: still Marker ${n} of ${MARKERS}`);
  // The lit bench takes no input.
  await d.flip();
  await d.sw();
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.lit, s.way, s.sw, s.open], [true, "forward", true, []], `${where}: the lit marker's bench is locked`);
}

/** The bench on screen is the one the gate asked the deal for. */
async function dealtAs(t, d, where, plus, setup) {
  const b = await d.bench();
  t.eq([b.plus, b.open, b.way, await d.forceUsed()], [plus, [setup.open], setup.led, true], `${where}: dealt with battery plus on the ${plus}, the ${setup.open}-side clip open and the LED ${setup.led}`);
  return b;
}

gate("s5-positions", { timeout: 540000 }, async ({ t, d, page, shot }) => {
  await d.toS5({ deal: TOUR[0][1] });
  let s = await d.snap();
  t.eq(s.live, L("l3.s5.entryLive"), "Screen 5 entry line");
  const shown = [];
  for (let i = 0; i < TOUR.length; i += 1) {
    const [set, setups] = TOUR[i];
    if (i > 0) await d.dealTour(i);
    for (let n = 1; n <= MARKERS; n += 1) {
      const setup = setups[n - 1];
      const plus = SETS[set][n - 1];
      const where = `${set} marker ${n} (${setupName(setup)})`;
      const other = setup.open === "plus" ? "minus" : "plus";
      shown.push(`${plus}:${setup.open}:${setup.led}`);
      await dealtAs(t, d, where, plus, setup);
      s = await d.snap();
      const first = await rendered(page);
      noCue(t, s, `${where} on entry`);
      t.eq([s.sw, s.lit, s.pill, s.observation, s.prompt], [false, false, L("l3.status.lightOff"), L("l3.s5.neutralInitial"), L("l3.s5.prompt")], `${where}: switch off, dark, the neutral line`);
      t.eq(s.marker, { n: String(n), text: MARKER(n) }, `${where}: marker ${n} of ${MARKERS} in the rail`);
      t.has(s.stageLabel, `${MARKER(n)}.`, `${where}: the stage name says which marker`);
      t.eq(first.glyphs.replace(/AA/g, ""), "+−+−+−", `${where}: only + and − marks, and AA on the cells`);
      capsuleCheck(t, s, where);
      await positionChecks(t, page, d, `${where} as dealt`);
      await shot(`${set}-m${n}-dealt`);
      // The switch is off, so no flip can light it: flip twice and read every line against the drawing.
      for (let k = 0; k < 2; k += 1) {
        await d.flip();
        const { s: after, r } = await positionChecks(t, page, d, `${where} after flip ${k + 1} (switch off)`);
        t.eq(after.live, fill(L("l3.s5.liveFlippedDark"), legValues(r.long)), `${where} flip ${k + 1}: live line gives the legs as drawn, and remains dark`);
        t.eq(after.observation, L("l3.s5.neutralInitial"), `${where} flip ${k + 1}: a change with the switch off is free, the line stays the first one`);
        noCue(t, after, `${where} after flip ${k + 1}`);
        capsuleCheck(t, after, `${where} flip ${k + 1}`);
      }
      // The first power test on the bench as dealt: one clip is open, so it is dark, with the same neutral line.
      await d.sw();
      s = await d.snap();
      t.eq([s.live, s.lit, s.observation, s.pill], [DARK_TEST, false, L("l3.s5.neutralStillDark"), L("l3.status.lightDarkSwitchOn")], `${where}: switch on, dark, the one neutral line`);
      noCue(t, s, `${where} after the dark test`);
      await positionChecks(t, page, d, `${where} switched on`);
      // A flip alone never lights it while a clip is open, and no line says why.
      await d.flip();
      const { s: flipped, r } = await positionChecks(t, page, d, `${where} after a flip under power`);
      t.eq([flipped.lit, flipped.solved, flipped.markerDone, flipped.live], [false, null, null, fill(L("l3.s5.liveFlippedDark"), legValues(r.long))], `${where}: a flip with a clip open stays dark, and remains dark`);
      noCue(t, flipped, `${where} after a flip under power`);
      await d.flip();
      await d.clip(other);
      s = await d.snap();
      t.eq([s.live, s.clipNames[other]], [fill(L("l3.clip.liveOpenedStillDark"), { clip: S5_CLIP[other] }), s5ClipLabel(other, false)], `${where}: opening the other clip on a dark LED remains dark`);
      await positionChecks(t, page, d, `${where} with both clips open`);
      noCue(t, s, `${where} with both clips open`);
      if (n === 1) await shot(`${set}-m${n}-both-open`);
      await d.clip(other);
      await d.sw();
      s = await d.snap();
      t.eq([s.live, s.pill, s.open, s.way], [L("l3.s5.liveSwitchOff"), L("l3.status.lightOff"), [setup.open], setup.led], `${where}: switch off, and the bench is as it was dealt`);
      await d.solve();
      s = await d.snap();
      const lit = await rendered(page);
      t.eq([s.lit, s.live.startsWith(L("l3.s5.liveSwitchOnLit")), lit.long], [true, true, lit.clamp], `${where}: clips closed, the longer leg at the plus clamp, switch on: lit`);
      capsuleCheck(t, s, `${where} lit`);
      rayCheck(t, s, `${where} lit`);
      if (n < MARKERS) {
        await marker1Lit(t, d, where, n);
        await shot(`${set}-m${n}-lit`);
        await d.act("next-marker");
        await d.settle(80);
        s = await d.snap();
        t.eq([s.live, s.focus, s.marker], [`${MARKER(n + 1)}. ${L("l3.s5.neutralInitial")}`, "owl-heading", { n: String(n + 1), text: MARKER(n + 1) }], `${set}: Next marker: marker ${n + 1} of ${MARKERS}, announced, focus on the heading`);
      } else {
        // Every bench here had a dark test, so the set is a recovery: +25, never +30.
        t.eq([s.solved?.outcome, s.results], ["recovered", [L("l3.s5.xpRecovered")]], `${where}: all three markers lit after dark tests is a recovery, +25`);
        t.eq([s.doorway, s.teaser, s.rays, s.upnext], [true, true, 7, L("l3.s5.nextMystery")], `${where}: lit doorway, the loose-clip teaser and the breadboard line`);
        t.eq(s.comingSoon, { disabled: "true", text: L("l3.runner.nextComingSoon"), description: null }, `${where}: the next lesson is locked (aria-disabled), named once, with no description repeating the name`);
        await shot(`${set}-m${MARKERS}-lit`);
      }
    }
  }
  t.eq([new Set(shown.map((b) => b.split(":")[0])).size, new Set(shown.map((b) => b.slice(b.indexOf(":") + 1))).size, shown.length], [3, 4, 9], `three rotations and all four setups were on the nine benches (${shown.join(", ")})`);
  for (const side of ["right", "bottom", "top"]) {
    const here = shown.filter((b) => b.startsWith(`${side}:`));
    t.eq([new Set(here.map((b) => b.split(":")[1])).size, new Set(here.map((b) => b.split(":")[2])).size], [2, 2], `battery plus on the ${side} was shown with either clip open and the LED either way (${here.join(", ")})`);
  }
});

gate("s5-unaided-then-practice", {}, async ({ t, d, shot }) => {
  // Reversed, forward, reversed, with the minus, minus and plus clips open.
  await d.toS5({ deal: setSetups("RFR", ["minus", "minus", "plus"]) });
  let s = await d.snap();
  t.eq([s.text, s.hintBtn, s.focus, s.sw], [L("l3.s5.text"), L("l3.s5.showHintBtn"), "owl-heading", false], "first set: the first-visit line, focus on the heading, switch off");
  // Marker 1: turn the LED with the switch off, then test.
  await d.flip();
  s = await d.snap();
  t.eq([s.lit, s.markerDone, s.observation], [false, null, L("l3.s5.neutralInitial")], "turning the LED with the switch off lights nothing and costs nothing");
  await d.clip("minus");
  t.eq((await d.snap()).observation, L("l3.s5.neutralInitial"), "closing the open clip with the switch off costs nothing either");
  await d.sw();
  s = await d.snap();
  t.eq([s.lit, s.live, s.focus], [true, `${L("l3.s5.liveSwitchOnLit")} ${MARKER_DONE(1)}`, "owl-heading"], "the first power test lights marker 1; focus moves to the heading");
  await marker1Lit(t, d, "unaided run");
  await shot("s5-marker1-lit");
  await d.act("next-marker");
  s = await d.snap();
  t.eq([s.sw, s.lit, s.open, s.way, s.observation, s.hintBtn], [false, false, ["minus"], "forward", L("l3.s5.neutralInitial"), L("l3.s5.showHintBtn")], "marker 2 starts off, with its own bench");
  await d.clip("minus");
  await d.sw();
  s = await d.snap();
  t.eq([s.lit, s.live, s.solved, s.results], [true, `${L("l3.s5.liveSwitchOnLit")} ${MARKER_DONE(2)}`, null, []], "the first power test lights marker 2: the way on to marker 3, and still no result and no XP");
  await marker1Lit(t, d, "unaided run, marker 2", 2);
  await d.act("next-marker");
  s = await d.snap();
  t.eq([s.sw, s.lit, s.open, s.way, s.observation, s.marker], [false, false, ["plus"], "reversed", L("l3.s5.neutralInitial"), { n: "3", text: MARKER(3) }], "marker 3 starts off, with its own bench");
  await d.flip();
  await d.clip("plus");
  await d.sw();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.restart], [{ outcome: "unaided", line: L("l3.s5.solvedUnaided") }, [L("l3.s5.xpUnaided")], L("l3.s5.practiceAnotherBtn"), true], "all three markers lit by their first test, no hint, on an unseen set: unaided, +30");
  t.eq(s.focus, "owl-heading", "the solve moves focus to the heading");
  // The solved bench locks.
  await d.flip();
  await d.sw();
  s = await d.snap();
  t.eq([s.lit, s.way, s.sw], [true, "forward", true], "the solved bench takes no more input");
  await shot("s5-unaided");
  await d.act("deal");
  s = await d.snap();
  t.eq([s.text, s.solved, s.sw, s.marker?.n], [L("l3.s5.replayTextPracticeMastered"), null, false, "1"], "after mastery every deal is practice, and starts off on marker 1");
  await d.solveSet();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l3.s5.solvedPracticeMasteredNoHint") }, [L("l3.s5.xpPracticeMastered"), L("l3.s5.bestUnaided")]], "practice without hints: no new XP, best kept");
  await d.act("deal");
  await d.act("hint");
  await d.solveSet();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l3.s5.solvedPracticeMasteredAssisted") }, [L("l3.s5.xpPracticeMastered"), L("l3.s5.bestUnaided")]], "practice with a hint: still practice, best not lowered");
  // Replay from start keeps the session's mastery: the next Screen 5 is practice.
  await d.act("restart");
  s = await d.snap();
  t.eq([s.screen, s.pills.led?.text], ["s1", L("l3.s1.ledStatusOff")], "Replay from start returns to Screen 1");
  await d.toS5();
  s = await d.snap();
  t.eq(s.text, L("l3.s5.replayTextPracticeMastered"), "after a replay the set is practice");
  await d.solveSet();
  t.eq((await d.snap()).solved?.outcome, "practice", "a repeat after mastery never pays again");
});

gate("s5-mastery-negatives", { timeout: 540000 }, async ({ t, d, shot }) => {
  const next = async () => {
    await d.act("next-marker");
    await d.settle(80);
  };
  /** Switch on first, then put things right with the switch still on. */
  const blindLive = async (where) => {
    await d.sw();
    let s = await d.snap();
    t.eq([s.lit, s.live], [false, DARK_TEST], `${where}: switching on the bench as dealt is a dark test, with the neutral line`);
    for (const id of s.open) await d.clip(id);
    if (!(await d.snap()).lit) await d.flip();
    s = await d.snap();
    t.eq(s.lit, true, `${where}: a fix made with the switch on does light it`);
  };
  const recovered = async (where, exhausted = false) => {
    const s = await d.snap();
    t.eq([s.solved, s.results, s.deal], [{ outcome: "recovered", line: L(exhausted ? "l3.s5.solvedRecoveredExhausted" : "l3.s5.solvedRecovered") }, [L("l3.s5.xpRecovered")], L(exhausted ? "l3.s5.practiceAnotherBtn" : "l3.s5.tryFreshBtn")], `${where}: a recovery, +25, never +30`);
    t.lacks(`${s.rail} ${s.live}`, [L("l3.s5.xpUnaided"), L("l3.s5.solvedUnaided")], `${where}: no unaided line anywhere`);
  };
  /** One fixed habit on all three markers of the set on the bench: it lights a marker only where it happens to fit. */
  const habitSet = async (label, habit, fits) => {
    let s;
    let dark = 0;
    for (let n = 1; n <= MARKERS; n += 1) {
      const b = await d.bench();
      await habit(b);
      await d.sw();
      s = await d.snap();
      t.eq(s.lit, fits(b), `${label} marker ${n} (${b.id}): the habit ${fits(b) ? "lights it" : "stays dark"}`);
      if (!s.lit) {
        dark += 1;
        t.eq(s.live, DARK_TEST, `${label} marker ${n}: the dark test gets the neutral line`);
        // Off, on, off, changes, then the right fix with the switch off: lit, and the dark tests still count.
        await d.sw();
        await d.sw();
        await d.sw();
        await d.clip("plus");
        await d.clip("plus");
        await d.solve();
      }
      if (n < MARKERS) {
        await marker1Lit(t, d, `${label} marker ${n} (${b.id})`, n);
        await next();
      }
    }
    t.ok(dark >= 1 && dark < MARKERS, `${label} the habit fits some markers of a mixed set and not others (${dark} dark)`, String(dark));
  };

  // Set 1, a fix made with the switch still on (marker 1), then clean markers 2 and 3.
  const first = setSetups("RFF", ["minus", "minus", "plus"]);
  await d.toS5({ deal: first });
  await dealtAs(t, d, "set 1 marker 1", "right", first[0]);
  await blindLive("set 1 marker 1");
  await marker1Lit(t, d, "set 1 after a live fix");
  await next();
  await dealtAs(t, d, "set 1 marker 2", "bottom", first[1]);
  await d.solve();
  await marker1Lit(t, d, "set 1 marker 2, lit by its first test", 2);
  await next();
  await dealtAs(t, d, "set 1 marker 3", "top", first[2]);
  await d.solve();
  await recovered("set 1: dark test on marker 1 only, markers 2 and 3 lit first try");
  await shot("recovered");

  // Set 2 (fresh), the habit "close the open clip, turn the LED, switch on" on every marker: it fits a reversed LED
  // only, and a set always has both ways.
  const second = setSetups("FRF", ["plus", "minus", "plus"]);
  await d.dealSet(second, setDraw("bottomTopRight", "rightBottomTop", ["bottomTopRight", "topRightBottom"]));
  let s = await d.snap();
  t.eq([s.text, s.marker?.n, s.sw], [L("l3.s5.replayTextFresh"), "1", false], "a fresh set after a recovery: the fresh line, marker 1, switch off");
  await dealtAs(t, d, "set 2 marker 1", "bottom", second[0]);
  await habitSet("set 2, always turn the LED:", async (b) => {
    for (const id of b.open) await d.clip(id);
    await d.flip();
  }, (b) => b.way === "reversed");
  await recovered("set 2: one fixed habit on every marker");

  // Set 3 (fresh), the habit "close the open clip and switch on": it fits a forward LED only. The dark tests are on
  // the markers where it does not fit, and many more changes and tests afterwards never clear them.
  const third = setSetups("RFR", ["plus", "minus", "minus"]);
  await d.dealSet(third, setDraw("topRightBottom", "bottomTopRight", ["topRightBottom"]));
  await dealtAs(t, d, "set 3 marker 1", "top", third[0]);
  await habitSet("set 3, never turn the LED:", async (b) => {
    for (const id of b.open) await d.clip(id);
  }, (b) => b.way === "forward");
  await recovered("set 3: dark tests followed by many changes", true);
  await shot("recovered-exhausted");

  // All three sets have appeared: practice only, and the +25 (retry) best is kept.
  await d.act("deal");
  await d.settle(80);
  s = await d.snap();
  t.eq([s.text, s.sw], [L("l3.s5.replayTextPractice"), false], "after three sets the next deal is practice");
  await d.solveSet();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "practice", line: L("l3.s5.solvedPracticeNoHint") }, [L("l3.s5.xpPracticeOnly"), L("l3.s5.bestRecovered")], L("l3.s5.practiceAnotherBtn")], "a clean practice set pays nothing and keeps the +25 (retry) best");
  await d.act("restart");
  await d.toS5();
  t.eq((await d.snap()).text, L("l3.s5.replayTextPractice"), "Replay from start cannot bring a seen set back as a fresh one");
  await d.solveSet();
  t.eq((await d.snap()).solved?.outcome, "practice", "after replay a clean set is still practice");

  // New sessions: a dark test on marker 2 only, and on marker 3 only.
  for (const at of [2, 3]) {
    await d.reload();
    await d.toS5();
    for (let n = 1; n < at; n += 1) {
      await d.solve();
      await marker1Lit(t, d, `clean marker ${n} before a dark test on marker ${at}`, n);
      await next();
    }
    await blindLive(`marker ${at} after ${at - 1} clean marker${at === 2 ? "" : "s"}`);
    for (let n = at; n < MARKERS; n += 1) {
      await marker1Lit(t, d, `marker ${n} after its dark test`, n);
      await next();
      await d.solve();
    }
    await recovered(`dark test on marker ${at} only`);
  }

  // New sessions: the hint latch across Next marker, from marker 1 and from marker 2.
  for (const at of [1, 2]) {
    await d.reload();
    await d.toS5();
    for (let n = 1; n < MARKERS; n += 1) {
      if (n === at) await d.act("hint");
      await d.solve();
      await marker1Lit(t, d, `${n === at ? "hinted" : "unhinted"} marker ${n} (hint on marker ${at})`, n);
      await next();
      s = await d.snap();
      t.eq([s.hint, s.rings, s.hintBtn], [null, [], L("l3.s5.showHintBtn")], `hint on marker ${at}: marker ${n + 1} starts with no hint line and no ring`);
      noCue(t, s, `marker ${n + 1} after a hint on marker ${at}`);
    }
    await d.solve();
    s = await d.snap();
    t.eq([s.solved, s.results, s.deal], [{ outcome: "assisted", line: L("l3.s5.solvedAssisted") }, [L("l3.s5.xpAssisted")], L("l3.s5.tryFreshBtn")], `a hint on marker ${at} still counts when the later markers are lit unhinted: assisted, +25`);
  }
});

gate("s5-hint-latch", { query: "?review=1" }, async ({ t, d, shot }) => {
  await d.toS5({ deal: setSetups("RFR", ["minus", "minus", "plus"]) });
  await d.act("hint");
  let s = await d.snap();
  t.eq([s.hint, s.rings, s.hintBtn], [{ level: "1", text: L("l3.s5.hint1") }, ["hint:batteryPlus", "hint:led"], L("l3.s5.moreHelpBtn")], "hint 1 frames battery plus and the LED, never the switch");
  await shot("s5-hint1");
  await d.act("hint");
  s = await d.snap();
  t.eq([s.hint, s.rings, s.hintBtn, s.sw], [{ level: "2", text: L("l3.s5.hint2Both") }, ["hint:led", "hint:minusClip"], null, false], "hint 2 on a bench that is off names the open clip and the reversed LED and frames both: no power test is asked for");
  await shot("s5-hint2-off");
  await d.sw();
  s = await d.snap();
  t.eq([s.hint?.text, s.rings], [L("l3.s5.hint2Both"), ["hint:led", "hint:minusClip"]], "hint 2 with the switch on: the same words and the same frames");
  await shot("s5-hint2");
  await d.clip("plus");
  s = await d.snap();
  t.eq([s.hint?.text, s.rings], [L("l3.s5.hint2BothClips"), ["hint:led", "hint:minusClip", "hint:plusClip"]], "hint 2 with both clips open and a reversed LED: the both-clips words, and three frames, one per part named");
  t.ok(L("l3.s5.hint2BothClips") !== L("l3.s5.hint2Both") && s.live.endsWith(L("l3.s5.hint2BothClips")), "the both-clips hint has its own words and is announced", s.live);
  await shot("s5-hint2-both-clips");
  // A skip uses the set up: zero XP, and Replay from start deals an unseen set, never this one again. The hint
  // and its frames go with the skip.
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results, s.deal, s.marker, s.nextMarker], [L("l3.s5.skippedRecap"), [L("l3.s5.xpSkipped")], null, null, null], "skip: the recap, 0 XP, no next set");
  t.eq([s.hint, s.rings, s.hintBtn], [null, [], null], "skip: no hint line, no frame on the stage and no hint button left behind");
  t.lacks(`${s.rail} | ${s.live}`, HINT_TEXTS, "skip: no hint words in the rail or the live region");
  await shot("s5-skipped-after-hint2");
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  t.eq([s.text, s.hint, s.rings, s.sw, s.hintBtn], [L("l3.s5.replayTextFresh"), null, [], false, L("l3.s5.showHintBtn")], "the unseen set starts off with no hint and no ring");
  const second = await d.solveSet();
  t.ok(SET_IDS.slice(1).includes(second), "after the skip and a replay a different, unseen set is dealt", second);
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("l3.s5.xpUnaided")]], "the unseen set, three markers lit first try without hints: unaided, +30");
});

gate("s5-skipped", { query: "?review=1", timeout: 420000 }, async ({ t, d, shot }) => {
  let s = await d.snap();
  t.eq(s.skip, true, "?review=1 offers Next page");
  for (const next of ["s2", "s3", "s4", "s5"]) {
    await d.act("skip");
    await d.waitScreen(next);
  }
  s = await d.snap();
  noCue(t, s, "skipped run on entry");
  t.eq(await d.solveSet(), SET_IDS[0], `the session's first set is ${SET_IDS[0]}, all three markers lit`);
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.restart, s.skip], [{ outcome: "skipped", line: L("l3.s5.skippedPriorSolved") }, [L("l3.s5.xpSkipped")], null, true, false], "a solve after skipped screens: 0 XP, replay only");
  await shot("s5-skipped-solved");
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  // Skip from marker 2 of this set: the recap, and this set is used up too.
  const sides = [s.plus];
  await d.solve();
  await d.act("next-marker");
  sides.push((await d.snap()).plus);
  const second = SET_IDS.find((id) => SETS[id].slice(0, 2).join() === sides.join());
  t.ok(SET_IDS.slice(1).includes(second), "the set shown in the skipped run is not dealt again", sides.join("+"));
  t.eq((await d.snap()).marker, { n: "2", text: MARKER(2) }, "marker 2 of 3 is on the bench");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results, s.deal, s.restart], [L("l3.s5.skippedRecap"), [L("l3.s5.xpSkipped")], null, true], "a skip on marker 2: the recap, 0 XP, although marker 1 was lit");
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  const third = await d.solveSet();
  t.ok(SET_IDS.slice(1).includes(third) && third !== second, "the third set is the one not seen yet", `${second} then ${third}`);
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("l3.s5.xpUnaided")]], "a full run on the last unseen set, three markers lit by their first test, still earns unaided +30");
});

// Leo's deal space (e6317): 3 sets x 6 mixed LED patterns x 8 open-clip triples = 144 deals. Each deal is fed to the
// page by the gate (the lesson itself draws from Math.random).
const CLIP_TRIPLES = CLIPS.flatMap((a) => CLIPS.flatMap((b) => CLIPS.map((c) => [a, b, c])));
const openName = (open) => open.map((c) => (c === "plus" ? "+" : "−")).join("");
/** Every deal, grouped so that one session can play the same pattern and clips on all three sets in turn. */
const ALL_DEALS = LED_PATTERNS.flatMap((pattern) => CLIP_TRIPLES.flatMap((open) => SET_IDS.map((set) => ({ set, pattern, open, setups: setSetups(pattern, open), id: `${set} ${pattern} ${openName(open)}` }))));

/** Play the set on the bench by reading it: every marker arrives as dealt, says nothing about what is wrong, and is
 * put right with the switch off and tested once. `hintOn` asks for the first hint on that marker before the fix. */
async function playRead(t, d, page, where, set, setups, hintOn = null) {
  for (let n = 1; n <= MARKERS; n += 1) {
    const at = `${where} marker ${n}`;
    await dealtAs(t, d, at, SETS[set][n - 1], setups[n - 1]);
    await positionChecks(t, page, d, `${at} as dealt`);
    let s = await d.snap();
    noCue(t, s, at);
    t.eq([s.sw, s.lit, s.hint, s.rings, s.marker], [false, false, null, [], { n: String(n), text: MARKER(n) }], `${at}: switch off, dark, no hint line and no ring before a hint is asked for`);
    if (hintOn === n) {
      await d.act("hint");
      s = await d.snap();
      t.eq([s.hint?.level, s.hint?.text], ["1", L("l3.s5.hint1")], `${at}: the first hint, asked for`);
    }
    await d.solve();
    s = await d.snap();
    if (n < MARKERS) {
      t.eq([s.lit, s.markerDone, s.solved, s.results], [true, MARKER_DONE(n), null, []], `${at}: lit by its first test; the way on, no result and no XP yet`);
      await d.act("next-marker");
      await d.settle(60);
    }
  }
  return d.snap();
}

// The three-marker deal matrix: every one of the 144 deals in a session of its own, read and lit by first tests on a
// set the session has not seen: unaided, +30. Sets 2 and 3 can only be dealt after another set, so those sessions
// first play the same pattern and clips on the sets before, with one hint each: assisted, +25, and the next set is
// still fresh.
for (const set of SET_IDS)
  for (const pattern of LED_PATTERNS) {
    gate(`s5-deals-${set}-${pattern}`, { reduced: true, timeout: 900000 }, async ({ t, d, page, shot }) => {
      const k = SET_IDS.indexOf(set);
      const before = k === 0 ? [] : [SET_IDS[0], SET_IDS[k === 1 ? 2 : 1]];
      let n = 0;
      for (const open of CLIP_TRIPLES) {
        const setups = setSetups(pattern, open);
        const where = `${set} ${pattern} ${openName(open)}`;
        if (n > 0) await d.reload();
        n += 1;
        await d.toS5({ deal: setups });
        let last = null;
        for (const [i, earlier] of before.entries()) {
          if (last) await d.dealSet(setups, setDraw(earlier, last, SET_IDS.filter((id) => id !== SET_IDS[0])));
          let s = await d.snap();
          t.eq([s.text, s.marker?.n], [L(last ? "l3.s5.replayTextFresh" : "l3.s5.text"), "1"], `${where}, first on ${earlier}: an unseen set`);
          const hintOn = ((n + i) % MARKERS) + 1;
          s = await playRead(t, d, page, `${where}, first on ${earlier} with a hint on marker ${hintOn},`, earlier, setups, hintOn);
          t.eq([s.solved, s.results, s.deal], [{ outcome: "assisted", line: L("l3.s5.solvedAssisted") }, [L("l3.s5.xpAssisted")], L("l3.s5.tryFreshBtn")], `${where}, first on ${earlier}: one hint on marker ${hintOn} and three first-test lights: assisted, +25, and a fresh set is offered`);
          last = earlier;
        }
        if (last) await d.dealSet(setups, setDraw(set, last, [set]));
        let s = await d.snap();
        t.eq([s.text, s.sw, s.hint, s.rings, s.marker?.n], [L(k === 0 ? "l3.s5.text" : "l3.s5.replayTextFresh"), false, null, [], "1"], `${where}: an unseen set, marker 1, switch off, no hint`);
        if (n === 1) await shot(`${set}-${pattern}-m1`);
        s = await playRead(t, d, page, where, set, setups);
        t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l3.s5.solvedUnaided") }, [L("l3.s5.xpUnaided")]], `${where}: all three LEDs read and lit by their first test: unaided, +30`);
      }
      t.eq(n, 8, `${set} ${pattern}: all eight open-clip triples were dealt`);
    });
  }

/** Play `deals` with one fixed habit that never reads the LED: on each marker close the open clip, turn the LED when
 * `turns(bench)` says so, and switch on. A marker the habit leaves dark is then put right, so the set ends lit. Each
 * deal lands on a set its session has not seen and that can still earn +30: sessions are reused while that holds.
 * `enter(setups)` starts a session on Screen 5 with the first set dealt. Returns the deals that paid +30. */
async function habitRun(t, d, name, turns, deals, enter = (setups) => d.toS5({ deal: setups })) {
  const paid = [];
  let seen = null;
  let mastered = false;
  for (const deal of deals) {
    const where = `${name}, ${deal.id}`;
    if (!seen || mastered || seen.includes(deal.set)) {
      if (seen) await d.reload();
      mastered = false;
      if (deal.set === SET_IDS[0]) {
        await enter(deal.setups);
        seen = [];
      } else {
        // Another set comes second: the first is lit with a hint (+25), then this one is dealt fresh.
        await enter(deal.setups);
        await d.act("hint");
        await d.solveSet();
        seen = [SET_IDS[0]];
      }
    }
    if (seen.length) await d.dealSet(deal.setups, setDraw(deal.set, seen[seen.length - 1], SET_IDS.filter((id) => !seen.includes(id))));
    let dark = 0;
    let s;
    for (let m = 1; m <= MARKERS; m += 1) {
      const b = await d.bench();
      if (m === 1) t.eq([b.plus, b.marker, await d.forceUsed()], [SETS[deal.set][0], 1, true], `${where}: the set was dealt, marker 1`);
      for (const id of b.open) await d.clip(id);
      const turned = !!turns(b);
      if (turned) await d.flip();
      await d.sw();
      s = await d.snap();
      const fits = (deal.setups[m - 1].led === "reversed") === turned;
      t.eq(s.lit, fits, `${where} marker ${m}: the habit ${fits ? "lights it" : "stays dark"}`);
      if (!s.lit) {
        dark += 1;
        t.eq(s.live, DARK_TEST, `${where} marker ${m}: the dark test gets the neutral line`);
        await d.sw();
        await d.solve();
      }
      if (m < MARKERS) {
        await d.act("next-marker");
        await d.settle(60);
      }
    }
    seen.push(deal.set);
    s = await d.snap();
    if (dark === 0) {
      t.eq([s.solved?.outcome, s.results], ["unaided", [L("l3.s5.xpUnaided")]], `${where}: no dark test: +30`);
      paid.push(deal.id);
      mastered = true;
    } else {
      const exhausted = seen.length === SET_IDS.length;
      t.eq([s.solved, s.results], [{ outcome: "recovered", line: L(exhausted ? "l3.s5.solvedRecoveredExhausted" : "l3.s5.solvedRecovered") }, [L("l3.s5.xpRecovered")]], `${where}: ${dark} dark test${dark === 1 ? "" : "s"}: +25, never +30`);
      t.lacks(`${s.rail} ${s.live}`, [L("l3.s5.xpUnaided"), L("l3.s5.solvedUnaided")], `${where}: no unaided line anywhere`);
    }
  }
  return paid;
}

// Habits that never read the LED, on all 144 deals, each on an unseen set (Leo's design checks, contract 3.2):
//   never turn it, always turn it          +30 on 0 of 144
//   turn it by which clip is open          +30 on 18 of 144 (6 per set)
//   one fixed mixed pattern                +30 on 24 of 144 (8 per set, 1 in 6)
const HABITS = [
  { id: "never-flip", name: "never turn the LED", turns: () => false, pays: 0 },
  { id: "always-flip", name: "always turn the LED", turns: () => true, pays: 0 },
  { id: "flip-when-plus-open", name: "turn the LED when the plus-side clip is open", turns: (b) => b.open.includes("plus"), pays: 18 },
  { id: "flip-when-minus-open", name: "turn the LED when the minus-side clip is open", turns: (b) => b.open.includes("minus"), pays: 18 },
  ...LED_PATTERNS.map((p) => ({ id: `fixed-${p}`, name: `turn the LED by the fixed pattern ${p}`, turns: (b) => p[b.marker - 1] === "R", pays: 24 })),
];
for (const habit of HABITS) {
  gate(`s5-habit-${habit.id}`, { reduced: true, timeout: 1500000 }, async ({ t, d }) => {
    t.eq([ALL_DEALS.length, new Set(ALL_DEALS.map((x) => x.id)).size], [144, 144], "144 different deals: 3 sets x 6 mixed LED patterns x 8 open-clip triples");
    const paid = await habitRun(t, d, habit.name, habit.turns, ALL_DEALS);
    t.eq(paid.length, habit.pays, `${habit.name}: +30 on ${habit.pays} of the 144 deals`);
    for (const set of SET_IDS) {
      const here = paid.filter((id) => id.startsWith(`${set} `)).length;
      t.eq(here, habit.pays / 3, `${habit.name}: +30 on ${habit.pays / 3} of the 48 deals of ${set}, at most 1 in 6`);
      t.ok(here <= 8, `${habit.name}: never more than 1 in 6 of ${set}`, String(here));
    }
    t.note("paid", paid);
  });
}

// Leo's regression gate (contract 7.3.1): after wrong Screen 2 Predict, Why and Reconcile picks, never turning and
// always turning the LED across the session's three unseen sets earn +30 on none of them.
gate("s5-blind-habits", { reduced: true, timeout: 900000 }, async ({ t, d }) => {
  const WRONG = [
    { predict: 0, why: 0, reconcile: 1 },
    { predict: 1, why: 2, reconcile: 1 },
    { predict: UNSURE, why: UNSURE, reconcile: 1 },
    { predict: 0, why: WHY_KEY, reconcile: 1 },
    { predict: PREDICT_KEY, why: 2, reconcile: 1 },
    { predict: 1, why: UNSURE, reconcile: 1 },
  ];
  let j = 0;
  for (const habit of HABITS.slice(0, 2))
    for (const [i, pattern] of LED_PATTERNS.entries()) {
      const picks = WRONG[i];
      const deals = SET_IDS.map((set, k) => {
        const open = CLIP_TRIPLES[(j * 3 + k) % CLIP_TRIPLES.length];
        return { set, setups: setSetups(pattern, open), id: `${set} ${pattern} ${openName(open)}` };
      });
      if (j > 0) await d.reload();
      j += 1;
      const name = `${habit.name} after Screen 2 picks ${picks.predict}/${picks.why}/${picks.reconcile}`;
      const paid = await habitRun(t, d, name, habit.turns, deals, async (setups) => {
        await d.passS1();
        await d.passS2(picks);
        await d.passS3();
        await d.passS4({ deal: setups });
      });
      t.eq(paid, [], `${name}: +30 on none of the three unseen sets (${deals.map((x) => x.id).join("; ")})`);
      const s = await d.snap();
      t.eq(s.results, [L("l3.s5.xpRecovered")], `${name}: the third set ends on +25`);
    }
});

// Hint 2 on every marker bench, with the switch off and on: the words, the frames, and the announcement when a change
// gives the hint new words. Following the hints never asks for a power test that would come up dark.
gate("s5-hints", { timeout: 540000 }, async ({ t, d, shot }) => {
  // Two sets, six benches: every setup, on all three markers.
  const HINT_SETS = [setSetups("RFR", ["minus", "plus", "plus"]), setSetups("FRF", ["minus", "plus", "minus"])];
  await d.toS5({ deal: HINT_SETS[0] });
  const HINT2 = { bothClips: L("l3.s5.hint2BothClips"), both: L("l3.s5.hint2Both"), clip: L("l3.s5.hint2Clip"), clips: L("l3.s5.hint2Clips"), reversed: L("l3.s5.hint2Reversed"), ready: L("l3.s5.hint2Switch") };
  /** What hint 2 must say and frame for the bench in the snapshot. */
  const want = (s) => {
    const open = s.open.map((id) => `hint:${id}Clip`);
    const reversed = s.way === "reversed";
    if (open.length && reversed) return { text: open.length === 2 ? HINT2.bothClips : HINT2.both, rings: [...open, "hint:led"].sort() };
    // The words count the framed clips: one open clip in the singular, two in the plural.
    if (open.length) return { text: open.length === 2 ? HINT2.clips : HINT2.clip, rings: open.sort() };
    if (reversed) return { text: HINT2.reversed, rings: ["hint:led"] };
    return { text: HINT2.ready, rings: ["hint:switch"] };
  };
  const check = (s, where) => {
    const w = want(s);
    t.eq([s.hint, s.rings], [{ level: "2", text: w.text }, w.rings], `${where}: hint 2 says and frames what still needs a change (switch ${s.sw ? "on" : "off"})`);
    const ready = !s.sw && s.open.length === 0 && s.way === "forward";
    t.eq([s.hint?.text === HINT2.ready, s.rings.includes("hint:switch")], [ready, ready], `${where}: the switch is named and framed only when the bench is off, clips closed, LED forward`);
    return w;
  };
  /** One change on the bench: the hint follows it, and new words are announced with the change. */
  const change = async (how, where) => {
    const before = await d.snap();
    await how();
    const s = await d.snap();
    if (s.lit) {
      t.eq([s.hint, s.rings], [null, []], `${where}: a lit marker shows no hint and no frame`);
      t.lacks(s.live, HINT_TEXTS, `${where}: no hint is announced on a lit marker`);
      return s;
    }
    const w = check(s, where);
    if (w.text !== before.hint?.text) t.ok(s.live.endsWith(w.text), `${where}: the changed hint is announced after the change`, s.live);
    else t.lacks(s.live, HINT_TEXTS, `${where}: an unchanged hint is not announced again`);
    return s;
  };
  const benches = [...SETS.rightBottomTop.map((plus, i) => [plus, HINT_SETS[0][i]]), ...SETS.bottomTopRight.map((plus, i) => [plus, HINT_SETS[1][i]])];
  t.eq(new Set(benches.map(([, m]) => setupName(m))).size, 4, "the six hint benches show all four setups");
  for (let i = 0; i < benches.length; i += 1) {
    const [plus, setup] = benches[i];
    const o = setup.open;
    const x = o === "plus" ? "minus" : "plus";
    const where = `bench ${i + 1} (marker ${(i % MARKERS) + 1}), plus on the ${plus}, ${setupName(setup)}`;
    await dealtAs(t, d, where, plus, setup);
    let s = await d.snap();
    const first = setup.led === "reversed" ? HINT2.both : HINT2.clip;
    t.eq([s.sw, s.hint, s.rings], [false, null, []], `${where}: dealt off, no hint, no frame`);
    await d.act("hint");
    s = await d.snap();
    t.eq([s.hint, s.rings, s.live], [{ level: "1", text: L("l3.s5.hint1") }, ["hint:batteryPlus", "hint:led"], L("l3.s5.hint1")], `${where}: hint 1 is the same on every bench: battery plus and the LED framed, the switch not`);
    await d.act("hint");
    s = await d.snap();
    check(s, `${where} off`);
    t.eq([s.hint?.text, s.live], [first, first], `${where}: asked for with the switch off, hint 2 names what is wrong and is announced`);
    if (i < 2) await shot(`${plus}-${o}-${setup.led}-hint2-off`);
    // With the switch off: the other clip opened too, the LED turned, clips closed one by one, and back.
    s = await change(() => d.clip(x), `${where} off, both clips open`);
    const two = setup.led === "reversed" ? HINT2.bothClips : HINT2.clips;
    t.eq([s.hint?.text, s.rings.length, s.sw], [two, setup.led === "reversed" ? 3 : 2, false], `${where} off: two open clips are both framed and named in the plural${setup.led === "reversed" ? ", with the LED: three frames" : ""}`);
    t.eq(s.live, `${fill(L("l3.clip.liveOpenedStillDark"), { clip: S5_CLIP[x] })} ${two}`, `${where} off: the plural hint is announced after the clip line`);
    await shot(`${plus}-${o}-${setup.led}-hint2-two-clips-off`);
    s = await change(() => d.flip(), `${where} off, both clips open, LED turned`);
    t.eq([s.hint?.text, s.rings.length], [setup.led === "reversed" ? HINT2.clips : HINT2.bothClips, setup.led === "reversed" ? 2 : 3], `${where} off: the LED turned with both clips open: the words and the frame count follow`);
    s = await change(() => d.sw(), `${where} both clips open, switched on dark`);
    t.eq([s.sw, s.live], [true, DARK_TEST], `${where} on: the same words and frames under power, and the dark test says nothing of the hint`);
    s = await change(() => d.clip(o), `${where} on, ${o} clip closed`);
    t.eq(s.rings.includes(`hint:${x}Clip`) && !s.rings.includes(`hint:${o}Clip`), true, `${where} on: one clip closed, the hint is singular and frames the ${x} clip`);
    s = await change(() => d.sw(), `${where} switched off again, one clip open`);
    s = await change(() => d.clip(x), `${where} off, clips closed, LED turned`);
    s = await change(() => d.flip(), `${where} off, LED as dealt`);
    s = await change(() => d.clip(o), `${where} off, ${o} clip open again`);
    t.eq(s.hint?.text, first, `${where}: back to the dealt bench, the first words again`);
    // The same bench under power: the same words and frames, and the dark test line carries no hint.
    s = await change(() => d.sw(), `${where} switched on dark`);
    t.eq(s.live, DARK_TEST, `${where}: the dark test is announced as on any bench`);
    if (i < 2) await shot(`${plus}-${o}-${setup.led}-hint2-on`);
    s = await change(() => d.sw(), `${where} switched off again`);
    // Follow the hint with the switch off: the clip, the LED if it is reversed, then the hint sends the learner to
    // the switch.
    s = await change(() => d.clip(o), `${where} off, clip closed`);
    if (setup.led === "reversed") {
      t.eq([s.hint?.text, s.rings], [HINT2.reversed, ["hint:led"]], `${where}: clip closed, the hint names the reversed LED alone`);
      s = await change(() => d.flip(), `${where} off, LED turned`);
    }
    t.eq([s.hint?.text, s.rings, s.sw], [HINT2.ready, ["hint:switch"], false], `${where}: fixed with the switch off, hint 2 now asks for the power test and frames the switch`);
    if (i < 2) await shot(`${plus}-${o}-${setup.led}-hint2-ready`);
    s = await change(() => d.sw(), `${where} switched on`);
    t.eq(s.lit, true, `${where}: following hint 2 lights the marker`);
    if (s.nextMarker) await d.act("next-marker");
    else if (i < benches.length - 1) await d.dealSet(HINT_SETS[1], setDraw("bottomTopRight", "rightBottomTop", ["bottomTopRight", "topRightBottom"]));
    await d.settle(80);
  }
  // Every marker of a hinted set starts with no hint; following the hints from a dealt bench costs no dark test.
  await d.reload();
  await d.toS5();
  for (let marker = 0; marker < MARKERS; marker += 1) {
    const start = await d.snap();
    t.eq([start.hint, start.rings, start.marker?.n], [null, [], String(marker + 1)], `marker ${marker + 1}: starts with no hint line and no ring`);
    await d.act("hint");
    await d.act("hint");
    for (let i = 0; i < 6; i += 1) {
      const s = await d.snap();
      if (s.lit) break;
      t.lacks(s.live, [L("l3.s5.neutralStillDark")], `marker ${marker + 1}, step ${i + 1}: following the frames causes no dark test`);
      if (s.rings.includes("hint:plusClip")) await d.clip("plus");
      else if (s.rings.includes("hint:minusClip")) await d.clip("minus");
      else if (s.rings.includes("hint:led")) await d.flip();
      else await d.sw();
    }
    const s = await d.snap();
    t.eq(s.lit, true, `marker ${marker + 1}: lit by following the framed parts`);
    if (s.nextMarker) await d.act("next-marker");
  }
  const s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["assisted", [L("l3.s5.xpAssisted")]], "a set lit by following hints with no dark test: assisted, +25");
});

// After the last set is used up, a skip promises no XP; with nothing earned, no best line shows and practice is
// ordinary practice at zero.
gate("s5-skip-exhausted", { query: "?review=1", timeout: 540000 }, async ({ t, d, shot }) => {
  const promises = /earn XP|to earn|\+30|\+25|prior score|earlier score|keep/i;
  // Direct skips on Screen 5, three runs in a row.
  for (let run = 1; run <= 3; run += 1) {
    await d.toS5();
    let s = await d.snap();
    t.eq(s.text, run === 1 ? L("l3.s5.text") : L("l3.s5.replayTextFresh"), `run ${run}: an unseen set is dealt`);
    await d.act("skip");
    s = await d.snap();
    const recap = run < 3 ? L("l3.s5.skippedRecap") : L("l3.s5.skippedRecapExhausted");
    t.eq([s.text, s.live, s.results, s.deal, s.restart], [recap, recap, [L("l3.s5.xpSkipped")], null, true], `run ${run}: a skip on Screen 5 shows ${run < 3 ? "the recap that still offers XP" : "the used-up recap"}, 0 XP, no best line, replay only`);
    if (run === 3) {
      t.ok(!promises.test(s.rail.replace(L("l3.s5.xpSkipped"), "")), "after the last set is skipped nothing on the rail promises XP or names a score", s.rail);
      await shot("s5-skip-exhausted");
    }
    await d.act("restart");
  }
  // The fourth run is practice at zero.
  await d.toS5();
  let s = await d.snap();
  t.eq(s.text, L("l3.s5.replayTextPractice"), "every set used up: the practice entry line");
  await d.solveSet();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "practice", line: L("l3.s5.solvedPracticeNoHint") }, [L("l3.s5.xpPracticeOnly")], L("l3.s5.practiceAnotherBtn")], "practice with nothing earned: 0 XP, no best line");
  t.ok(!/earn XP|\+30|\+25|prior score|earlier score/i.test(s.rail), "practice at zero promises no XP and names no earlier score", s.rail);
  await shot("s5-practice-at-zero");
  await d.act("deal");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results], [L("l3.s5.skippedRecapExhausted"), [L("l3.s5.xpSkipped")]], "a skip during practice: the used-up recap");

  // A new session: solves that follow a skip on an earlier screen, three runs in a row.
  await d.reload();
  for (let run = 1; run <= 4; run += 1) {
    await d.passS1();
    await d.passS2();
    await d.passS3();
    await d.act("skip");
    await d.waitScreen("s5");
    await d.solveSet();
    s = await d.snap();
    const line = run < 3 ? L("l3.s5.skippedPriorSolved") : L("l3.s5.skippedPriorSolvedExhausted");
    t.eq([s.solved, s.results, s.deal, s.restart], [{ outcome: "skipped", line }, [L("l3.s5.xpSkipped")], null, true], `skipped run ${run}: all three markers lit after a skipped Screen 4: ${run < 3 ? "XP still offered for a clean replay" : "nothing promised"}, 0 XP, no best line`);
    t.ok(s.live.includes(line), `skipped run ${run}: the line is announced`, s.live);
    if (run === 3) await shot("s5-skipped-solved-exhausted");
    await d.act("restart");
  }

  // A new session with +25 in hand: the best line shows, and practice stays ordinary practice.
  await d.reload();
  await d.toS5();
  await d.act("hint");
  await d.solveSet();
  s = await d.snap();
  t.eq(s.results, [L("l3.s5.xpAssisted")], "+25 earned with a hint");
  for (let run = 2; run <= 3; run += 1) {
    await d.act("restart");
    await d.toS5();
    await d.act("skip");
    s = await d.snap();
    t.eq([s.text, s.results], [run < 3 ? L("l3.s5.skippedRecap") : L("l3.s5.skippedRecapExhausted"), [L("l3.s5.xpSkipped"), L("l3.s5.bestAssisted")]], `+25 session, skipped run ${run}: the best line shows +25`);
  }
  await d.act("restart");
  await d.toS5();
  await d.solveSet();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l3.s5.solvedPracticeNoHint") }, [L("l3.s5.xpPracticeOnly"), L("l3.s5.bestAssisted")]], "practice at +25 is ordinary practice: 0 XP this run, best +25 kept");
});

// A skip after unaided mastery, on both routes: the rail and the live region keep the +30 wording and never say that
// every set appeared while two sets were never shown. Genuine exhaustion keeps its own words (s5-skip-exhausted).
gate("s5-skip-mastered", { query: "?review=1", timeout: 540000 }, async ({ t, d, shot }) => {
  const EXHAUSTED = ["l3.s5.skippedRecapExhausted", "l3.s5.skippedPriorSolvedExhausted", "l3.s5.solvedPracticeNoHint", "l3.s5.solvedPracticeAssisted", "l3.s5.replayTextPractice", "l3.s5.solvedRecoveredExhausted", "l3.s5.solvedAssistedExhausted"].map(L);
  const everyPair = /every (marker )?(pair|set)|all three sets/i;
  const honest = (s, where) => {
    t.lacks(`${s.rail} | ${s.live}`, EXHAUSTED, `${where}: no used-up line in the rail or the live region`);
    t.ok(!everyPair.test(`${s.rail} ${s.live}`), `${where}: nothing says every set appeared`, `${s.rail} / ${s.live}`);
  };
  let deals = 0;
  const bench = async () => {
    deals += 1;
  };
  // +30 on set one.
  await d.toS5();
  await bench();
  await d.solveSet();
  let s = await d.snap();
  t.eq([s.solved?.outcome, s.results, s.deal], ["unaided", [L("l3.s5.xpUnaided")], L("l3.s5.practiceAnotherBtn")], "set one lit first try without hints: unaided, +30");

  // Route A: the practice button, then Next page.
  await d.act("deal");
  await bench();
  s = await d.snap();
  t.eq([s.text, s.live, s.marker?.n, s.sw], [L("l3.s5.replayTextPracticeMastered"), `${L("l3.s5.replayTextPracticeMastered")} ${MARKER(1)}. ${L("l3.s5.neutralInitial")}`, "1", false], "route A: the practice set is announced as extra practice, marker 1 of 3, powered off");
  honest(s, "route A, practice set dealt");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.live, s.results, s.deal, s.restart, s.marker], [L("l3.s5.skippedRecapMastered"), L("l3.s5.skippedRecapMastered"), [L("l3.s5.xpSkipped"), L("l3.s5.bestUnaided")], null, true, null], "route A: the skip shows and announces the mastered recap, 0 XP this run, session best +30 kept");
  honest(s, "route A, skipped");
  t.ok(deals <= 2, "route A: two deals so far, so at most two of the three sets were ever shown", String(deals));
  await shot("route-a-practice-skip");

  // Route B: Replay from start, skip Screens 1 to 4, light the practice set.
  await d.act("restart");
  for (const next of ["s2", "s3", "s4", "s5"]) {
    await d.act("skip");
    await d.waitScreen(next);
  }
  await bench();
  s = await d.snap();
  t.eq([s.text, s.live], [L("l3.s5.replayTextPracticeMastered"), `${L("l3.s5.replayTextPracticeMastered")} ${MARKER(1)}. ${L("l3.s5.neutralInitial")}`], "route B: after the skips the set is extra practice, announced as marker 1 of 3, powered off");
  await d.solveSet();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.restart], [{ outcome: "skipped", line: L("l3.s5.skippedPriorSolvedMastered") }, [L("l3.s5.xpSkipped"), L("l3.s5.bestUnaided")], null, true], "route B: all three markers lit after skipped screens: the mastered line, 0 XP this run, session best +30 kept");
  t.ok(s.live.includes(L("l3.s5.skippedPriorSolvedMastered")), "route B: the mastered line is announced", s.live);
  honest(s, "route B, solved after skips");
  await shot("route-b-skip-then-solve");

  // Route B again, skipped on Screen 5 instead of solved.
  await d.act("restart");
  for (const next of ["s2", "s3", "s4", "s5"]) {
    await d.act("skip");
    await d.waitScreen(next);
  }
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.live, s.results], [L("l3.s5.skippedRecapMastered"), L("l3.s5.skippedRecapMastered"), [L("l3.s5.xpSkipped"), L("l3.s5.bestUnaided")]], "all five screens skipped after mastery: the mastered recap");
  honest(s, "all skipped after mastery");

  // A clean replay after all that is still extra practice with the score kept: mastery was not lost or paid twice.
  await d.act("restart");
  await d.toS5();
  await d.solveSet();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l3.s5.solvedPracticeMasteredNoHint") }, [L("l3.s5.xpPracticeMastered"), L("l3.s5.bestUnaided")]], "a clean replay after mastery: extra practice, prior score kept");
  honest(s, "clean replay after mastery");

  // A new session: +25 with a hint on set one, then a skip. An unseen set is left, so XP is still offered.
  await d.reload();
  await d.toS5();
  await d.act("hint");
  await d.solveSet();
  await d.act("deal");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.live, s.results], [L("l3.s5.skippedRecap"), L("l3.s5.skippedRecap"), [L("l3.s5.xpSkipped"), L("l3.s5.bestAssisted")]], "+25 session, second set skipped: XP still offered, never the mastered or the used-up words");
});

// What Screen 5 says as things arrive: every set as marker 1 of 3 and powered off, the dark test once, off again
// after a test, the next marker.
gate("s5-announcements", { timeout: 300000 }, async ({ t, d, shot }) => {
  await d.toS5();
  let s = await d.snap();
  t.eq([s.live, s.marker, s.sw, s.observation], [L("l3.s5.entryLive"), { n: "1", text: MARKER(1) }, false, L("l3.s5.neutralInitial")], "first entry: the approved entry line, marker 1 of 3 on the rail, switch off");
  t.ok(s.live.includes(MARKER(1)) && /powered off/.test(s.live) && !/\ba (protected )?(fort )?marker light\b/i.test(s.live), "first entry says marker 1 of 3 and powered off, and no longer speaks of one marker light", s.live);
  await shot("s5-entry");
  // The dark test: the LED staying dark is said once.
  await d.sw();
  s = await d.snap();
  t.eq([s.live, s.observation, s.pill], [DARK_TEST, L("l3.s5.neutralStillDark"), L("l3.status.lightDarkSwitchOn")], "dark test: one line for the switch and one for the dark LED");
  t.eq([(s.live.match(/dark/g) ?? []).length, /went dark|still dark|stays dark/.test(s.live)], [1, false], "dark test: dark is said once, and never went dark");
  const saidAfterDark = s.said;
  // Off again after the test: the switch line, and a rail line that is true of a bench that was tested.
  await d.sw();
  s = await d.snap();
  t.eq([s.live, s.observation, s.pill, s.said], [L("l3.s5.liveSwitchOff"), L("l3.s5.neutralInitial"), L("l3.status.lightOff"), saidAfterDark + 1], "off after the test: the switch-off line; the rail says the marker is powered off");
  t.ok(!/starts/.test(s.observation), "the powered-off line does not say the marker starts off after it was tested", s.observation);
  // A second dark test is announced again, with the same words.
  await d.sw();
  s = await d.snap();
  t.eq([s.live, s.said], [DARK_TEST, saidAfterDark + 2], "a second dark test is announced again");
  await d.sw();
  await d.solve();
  await d.act("next-marker");
  s = await d.snap();
  t.eq([s.live, s.marker, s.sw], [`${MARKER(2)}. ${L("l3.s5.neutralInitial")}`, { n: "2", text: MARKER(2) }, false], "marker 2: announced as marker 2 of 3, powered off");
  await d.solve();
  s = await d.snap();
  t.eq([s.live, s.solved, s.results], [`${L("l3.s5.liveSwitchOnLit")} ${MARKER_DONE(2)}`, null, []], "marker 2 lit: the way on to marker 3 is announced, with no result");
  await d.act("next-marker");
  s = await d.snap();
  t.eq([s.live, s.marker, s.sw], [`${MARKER(3)}. ${L("l3.s5.neutralInitial")}`, { n: "3", text: MARKER(3) }, false], "marker 3: announced as marker 3 of 3, powered off");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["recovered", [L("l3.s5.xpRecovered")]], "two dark tests on marker 1 then all three lit: a recovery, +25");
  // A fresh set dealt in place, and a practice set after +30.
  await d.act("deal");
  s = await d.snap();
  t.eq([s.live, s.text, s.marker?.n, s.sw], [`${L("l3.s5.replayTextFresh")} ${MARKER(1)}. ${L("l3.s5.neutralInitial")}`, L("l3.s5.replayTextFresh"), "1", false], "a fresh set: announced with marker 1 of 3 and powered off");
  await d.solveSet();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("l3.s5.xpUnaided")]], "the fresh set lit first try: unaided, +30");
  await d.act("deal");
  s = await d.snap();
  t.eq([s.live, s.marker?.n, s.sw], [`${L("l3.s5.replayTextPracticeMastered")} ${MARKER(1)}. ${L("l3.s5.neutralInitial")}`, "1", false], "a practice set after mastery: announced with marker 1 of 3 and powered off");
  await d.solveSet();
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  t.eq([s.live, s.focus], [`${L("l3.s5.replayTextPracticeMastered")} ${MARKER(1)}. ${L("l3.s5.neutralInitial")}`, "owl-heading"], "Screen 5 entered again after Replay from start: the same announcement, focus on the heading");
});

// The same words twice in a row are announced twice: every action that says something puts a new line in the polite
// region (a DOM mutation, which is what a screen reader hears), and an action that says nothing leaves it alone.
gate("live-repeat", { reduced: true, timeout: 300000 }, async ({ t, d, page }) => {
  await page.evaluate(() => {
    const region = document.querySelector('[data-live="true"]');
    window.__owlRegion = region;
    window.__owlMuts = [];
    new MutationObserver((records) => {
      for (const r of records) window.__owlMuts.push({ type: r.type, added: [...r.addedNodes].map((n) => n.textContent), removed: r.removedNodes.length });
    }).observe(region, { childList: true, subtree: true, characterData: true });
  });
  const take = () =>
    page.evaluate(() => {
      const region = document.querySelector('[data-live="true"]');
      const muts = window.__owlMuts.splice(0);
      return { muts, same: region === window.__owlRegion, live: region.getAttribute("aria-live"), tag: region.tagName, lines: region.children.length, text: region.textContent.trim(), said: Number(region.dataset.said) };
    });
  /** Do the same thing twice: the same words, and a new line in the region both times. */
  const twice = async (how, where, want) => {
    await take();
    await how();
    await d.settle(120);
    const first = await take();
    await how();
    await d.settle(120);
    const second = await take();
    t.eq([first.text, second.text], [want, want], `${where}: the same words both times`);
    t.ok(first.muts.some((m) => m.added.includes(want)), `${where}: the first press puts the line in the live region`, JSON.stringify(first.muts));
    t.ok(second.muts.some((m) => m.added.includes(want)), `${where}: the second press puts the same line in again (a new node, so it is read again)`, JSON.stringify(second.muts));
    t.eq([second.said - first.said, second.lines, second.same, second.live, second.tag], [1, 1, true, "polite", "DIV"], `${where}: one more announcement, one line in the region, the region itself kept, polite`);
  };
  /** Something that says nothing: no mutation at all. */
  const silent = async (how, where) => {
    await take();
    const before = await d.snap();
    await how();
    await d.settle(120);
    const after = await take();
    t.eq([after.muts, after.said], [[], before.said], `${where}: nothing is announced`);
  };
  let s = await d.snap();
  t.eq([s.live ?? "", s.liveLines, s.said], ["", 0, 0], "before the first action the live region is empty");
  // Screen 1: the bulb flipped twice while lit, twice while off.
  await twice(() => d.flipBulb(), "s1 lit bulb flipped twice", L("l3.s1.liveBulbFlipped"));
  await d.lamp();
  await twice(() => d.flipBulb(), "s1 unlit bulb flipped twice", L("l3.s1.liveBulbFlippedOff"));
  await d.lamp();
  await d.sw();
  await silent(() => page.mouse.click(5, 300), "s1 a click on nothing");
  await d.primary();
  await d.waitScreen("s2");
  // Screen 2: a radio pick is silent; a locked control is silent; the LED flipped twice with the switch off.
  await silent(() => d.pick("predict", 1), "s2 a prediction pick");
  await silent(() => d.flip(), "s2 the locked flip button before Test");
  await d.pick("predict", 2);
  await d.primary();
  await d.pick("why", 1);
  await d.primary();
  if ((await d.snap()).sw) await d.sw();
  await twice(() => d.flip(), "s2 LED flipped twice with the switch off", `${L("l3.s2.liveFlippedSwitchOff")} ${L("l3.s2.test.nudgeSwitchOn")}`);
  await d.sw();
  if ((await d.snap()).way === "forward") await d.flip();
  await d.flip();
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  await d.primary();
  await d.waitScreen("s3");
  // Screen 3: each clue inspected twice in a row.
  await twice(() => d.clue("long"), "s3 longer leg inspected twice", L("l3.s3.clueLongCaption"));
  await twice(() => d.clue("short"), "s3 shorter leg inspected twice", L("l3.s3.clueShortCaption"));
  // The third clue's first press also carries the nudge, so its repeat is the second and third press.
  await d.clue("flat");
  await twice(() => d.clue("flat"), "s3 flat rim edge inspected again, twice", L("l3.s3.clueFlatCaption"));
  s = await d.snap();
  t.eq(s.clues, { long: true, short: true, flat: true }, "s3: each clue still counts once");
  await d.flip();
  await d.primary();
  await d.waitScreen("s4");
  await silent(() => d.flip(), "s4 the locked LED before Professor's check");
  await d.profCheck();
  await d.flip();
  await silent(() => d.flip(), "s4 the locked LED after the repair");
  await d.primary();
  await d.waitScreen("s5");
  // Screen 5: two dark tests with a switch-off between them; each is a new line.
  await take();
  await d.sw();
  const dark1 = await take();
  await d.sw();
  await d.sw();
  const dark2 = await take();
  t.eq([dark1.text, dark2.text], [DARK_TEST, DARK_TEST], "s5 two dark tests: the same words");
  t.ok(dark2.muts.filter((m) => m.added.includes(DARK_TEST)).length === 1 && dark2.said === dark1.said + 2, "s5 the second dark test is a new line in the region", JSON.stringify(dark2.muts));
  await d.sw();
  await d.solve();
  await silent(() => d.flip(), "s5 the locked LED on a lit marker");
});

// Assets: every sound the lesson can play and the app icons are served, and the lesson's own requests all succeed.
gate("assets", {}, async ({ t, d, page, session }) => {
  const runner = readFileSync(join(here, "../../components/lesson/oneWayLight/OneWayLightLesson.tsx"), "utf8");
  const files = [...new Set([...runner.matchAll(/"([a-z_]+\.wav)"/g)].map((m) => m[1]))].sort();
  t.ok(files.length >= 7, "the runner names its sound files", files.join(", "));
  const icons = await page.evaluate(() => [...document.querySelectorAll('link[rel~="icon"], link[rel="apple-touch-icon"]')].map((l) => new URL(l.href).pathname));
  const got = await page.evaluate(
    async (paths) => {
      const out = {};
      for (const path of paths) {
        const r = await fetch(path, { cache: "no-store" });
        const body = await r.arrayBuffer();
        out[path] = { status: r.status, type: r.headers.get("content-type"), bytes: body.byteLength };
      }
      return out;
    },
    [...files.map((f) => `/curriculum/sounds/${f}`), ...new Set([...icons, "/brand/app-icon-128.png"])],
  );
  for (const [path, r] of Object.entries(got)) {
    const audio = path.endsWith(".wav");
    t.ok(r.status === 200 && r.bytes > 500 && (audio ? /audio|wav/i : /image/i).test(r.type ?? ""), `${path} is served`, JSON.stringify(r));
  }
  t.note("assets", got);
  // A whole run with sound on: the files the lesson asks for arrive.
  await d.toS5();
  await d.sw();
  await d.solveSet();
  await d.settle(600);
  const asked = Object.keys(session.sounds).sort();
  t.ok(asked.length >= 3, "the lesson played sounds during a run", asked.join(", "));
  t.none(asked.filter((f) => !files.includes(f) && !/\.(wav|mp3|caf|m4a)$/.test(f)), "only sound files were asked for from the sounds folder");
  t.note("soundsAskedFor", session.sounds);
});

gate("no-skip-without-review", {}, async ({ t, d }) => {
  t.eq((await d.snap()).skip, false, "no Next page without ?review=1");
});

// ── Two actions in one tick ───────────────────────────────────────────────────

gate("tick-double", {}, async ({ t, d }) => {
  await d.toS4();
  await d.profCheck();
  const flipSel = '[data-control="flip-led"]';
  await d.sameTick([flipSel, flipSel]);
  await d.settle(120);
  let s = await d.snap();
  t.eq([s.way, s.lit, s.primary.ready], ["forward", true, true], "two flips in one tick: the first lights and locks the bench, the second does nothing");
  // Reversed, forward, reversed, each with its minus clip open.
  const DEAL = setSetups("RFR", ["minus", "minus", "minus"]);
  await d.force(DEAL);
  await d.primary();
  await d.waitScreen("s5");
  await d.settle(80);
  // Switch on and the whole fix in one tick: the switch came first, so the dark test is counted before the LED lights.
  const swSel = '[data-control="switch"]';
  const minusSel = '.il-hit-clip[data-clip="minus"]';
  await d.sameTick([swSel, flipSel, minusSel]);
  await d.settle(120);
  s = await d.snap();
  t.eq([s.lit, s.markerDone, s.results], [true, MARKER_DONE(1), []], "switch then the fix in one tick: marker 1 lit, no XP yet");
  await d.act("next-marker");
  // A hint and the whole fix in one tick on marker 2.
  await d.sameTick(['[data-action="hint"]', minusSel, swSel]);
  await d.settle(120);
  s = await d.snap();
  t.eq([s.lit, s.markerDone, s.solved, s.results], [true, MARKER_DONE(2), null, []], "a hint and the fix in one tick: marker 2 lit, no result and no XP yet");
  await d.act("next-marker");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["assisted", [L("l3.s5.xpAssisted")]], "a hint taken in the same tick as the fix on marker 2, then a clean marker 3: assisted, never unaided");
  // A new session: the same switch-then-flip tick with no hint is a recovery, never +30.
  await d.reload();
  await d.toS5({ deal: DEAL });
  await d.sameTick([swSel, flipSel, minusSel]);
  await d.settle(120);
  await d.act("next-marker");
  await d.solve();
  await d.act("next-marker");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["recovered", [L("l3.s5.xpRecovered")]], "switch then the fix in one tick and clean markers 2 and 3: a recovery, +25");
});

// ── Keyboard ──────────────────────────────────────────────────────────────────

gate("keyboard-run", { timeout: 300000 }, async ({ t, d, page }) => {
  const press = async (selector, key = "Enter") => {
    const found = await d.tabTo(selector);
    if (!found) throw new Error(`Tab never reached ${selector}`);
    await page.keyboard.press(key);
    await d.settle(80);
  };
  const PRIMARY = '[data-primary="true"]';
  let s0;
  await press('[data-control="flip-bulb"]', "Space");
  await press('[data-control="led-switch"]', "Space");
  await press(PRIMARY);
  await d.waitScreen("s2");
  t.eq((await d.snap()).focus, "owl-heading", "a new screen puts focus on its heading");
  await d.tabTo('input[name="owl-predict"]');
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await press(PRIMARY);
  s0 = await d.snap();
  t.eq([s0.focus, s0.stepRole, s0.stepName], ["step", "group", L("l3.s2.why.stem")], "a new Screen 2 step puts focus on its prompt, named by the step's own question and nothing more");
  await d.tabTo('input[name="owl-why"]');
  await page.keyboard.press("ArrowDown");
  await press(PRIMARY);
  await press('[data-control="flip-led"]', "Space");
  await page.keyboard.press("Enter");
  await d.settle(80);
  let s = await d.snap();
  t.eq([s.lit, s.primary.ready], [true, true], "Space then Enter on the flip button: both directions seen");
  await press(PRIMARY);
  await press('[data-reconcile="0"]');
  t.ok((await d.snap()).focus !== "body", "focus stays in the lesson after the reconcile buttons leave");
  await press(PRIMARY);
  await d.waitScreen("s3");
  for (const id of ["long", "short", "flat"]) await press(`.owl-clue[data-clue="${id}"]`, "Space");
  await press('[data-control="flip-led"]');
  await press(PRIMARY);
  await d.waitScreen("s4");
  await press('[data-action="prof-trace"]');
  await page.waitForSelector('.owl-ring[data-ring="guide"]', { timeout: 6000 });
  t.ok((await d.snap()).focus !== "body", "focus stays in the lesson after the check button leaves");
  await press('.il-hit-clip[data-clip="plus"]', "Space");
  t.eq((await d.snap()).open, ["plus"], "Space opens a clip");
  await page.keyboard.press("Enter");
  await d.settle(80);
  t.eq((await d.snap()).open, [], "Enter closes it");
  await press('[data-control="flip-led"]', "Space");
  // Reversed, forward, reversed, with the minus, minus and plus clips open.
  await d.force(setSetups("RFR", ["minus", "minus", "plus"]));
  await press(PRIMARY);
  await d.waitScreen("s5");
  await press('[data-control="flip-led"]', "Space");
  await press('.il-hit-clip[data-clip="minus"]', "Enter");
  await press('[data-control="switch"]', "Space");
  s = await d.snap();
  t.eq([s.lit, s.markerDone, s.focus], [true, MARKER_DONE(1), "owl-heading"], "marker 1 by keyboard: lit, focus on the heading");
  await press('[data-action="next-marker"]');
  t.eq((await d.snap()).focus, "owl-heading", "Next marker puts focus on the heading");
  await press('.il-hit-clip[data-clip="minus"]', "Space");
  await press('[data-control="switch"]');
  s = await d.snap();
  t.eq([s.lit, s.markerDone, s.solved, s.focus], [true, MARKER_DONE(2), null, "owl-heading"], "marker 2 by keyboard: lit, the way on to marker 3, focus on the heading");
  await press('[data-action="next-marker"]');
  t.eq([(await d.snap()).focus, (await d.snap()).marker], ["owl-heading", { n: "3", text: MARKER(3) }], "Next marker puts focus on the heading of marker 3 of 3");
  await press('[data-control="flip-led"]', "Enter");
  await press('.il-hit-clip[data-clip="plus"]', "Space");
  await press('[data-control="switch"]', "Enter");
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results, s.focus], ["unaided", [L("l3.s5.xpUnaided")], "owl-heading"], "the whole lesson by keyboard, three markers: unaided, +30, focus on the heading");
  const order = [];
  for (let i = 0; i < 8; i += 1) {
    await page.keyboard.press("Tab");
    order.push((await d.snap()).focus);
  }
  t.ok(order.includes("deal") && order.includes("restart"), "the solved screen's buttons are in the Tab order", order.join(","));
  t.note("solvedTabOrder", order);
});

// ── Review fixes as rendered (e5908 and the post-review design fixes, section 2) ──────────────────────────────

/** The bench LED as drawn, in CSS px: leg lengths, the rim's step past the dome, and where the flat edge's stroke ends
 * against the dome's own outline. Works for an upright LED (Screens 1 to 4). */
function ledMeasure(page) {
  return page.evaluate(() => {
    const led = document.querySelector(".owl-loop .owl-led");
    const q = (s) => led.querySelector(s);
    const box = (el) => el.getBoundingClientRect();
    const dome = q("path.owl-dome");
    const m = dome.getScreenCTM();
    const scale = Math.hypot(m.a, m.b);
    const stroke = (el) => parseFloat(getComputedStyle(el).strokeWidth) * scale;
    const long = box(q('[data-leg="long"]'));
    const short = box(q('[data-leg="short"]'));
    const d = box(dome);
    const rim = box(q(".owl-rim"));
    const flatEl = q("[data-flat]");
    const flat = box(flatEl);
    const flatX = flat.left + flat.width / 2;
    const axis = (d.left + d.right) / 2;
    // +1 when the flat edge is on the right of the LED's centre line.
    const side = flatX > axis ? 1 : -1;
    const domeEdge = side > 0 ? d.right : d.left;
    const rimFlat = side > 0 ? rim.right : rim.left;
    const rimStep = side > 0 ? d.left - rim.left : rim.right - d.right;
    return {
      way: led.dataset.way,
      upright: long.width < long.height,
      scale: +scale.toFixed(4),
      legDelta: +(long.height - short.height).toFixed(2),
      longSide: long.left < short.left ? "left" : "right",
      flatSide: side > 0 ? "right" : "left",
      rimStep: +rimStep.toFixed(2),
      rimFlush: +Math.abs(rimFlat - domeEdge).toFixed(2),
      // How far the flat edge's stroke reaches past the dome's own outline (negative: inside it).
      flatPast: +((flatX - domeEdge) * side + stroke(flatEl) / 2 - stroke(dome) / 2).toFixed(2),
      flatStroke: getComputedStyle(flatEl).stroke,
      domeStroke: getComputedStyle(dome).stroke,
    };
  });
}

function ledChecks(t, m, where, { minDelta = null } = {}) {
  t.ok(m.upright, `${where}: the LED stands upright`);
  if (minDelta !== null) t.ok(m.legDelta >= minDelta, `${where}: the longer leg is at least ${minDelta} CSS px longer`, `${m.legDelta} px at scale ${m.scale}`);
  t.ok(m.rimStep >= 2, `${where}: the rim steps at least 2 px past the dome on the longer leg's side`, `${m.rimStep} px`);
  t.ok(m.rimFlush <= 0.3, `${where}: the rim is flush with the dome on the flat side`, `${m.rimFlush} px`);
  t.ok(m.flatPast <= 0.05, `${where}: the flat edge's line stays inside the dome's outline`, `${m.flatPast} px past`);
  t.ok(m.longSide !== m.flatSide, `${where}: the flat edge is on the shorter leg's side`, `long ${m.longSide}, flat ${m.flatSide}`);
}

/** Every LED on screen: was it turned by the learner, and is anything on it animating. */
function turnState(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".owl-led [data-turned], .owl-bulb-station [data-turned]")].map((el) => ({
      where: el.closest(".owl-teaser") ? "teaser" : el.closest(".owl-loupe") ? "loupe" : el.closest(".owl-bulb-station") && !el.closest(".owl-led") ? "bulb" : "bench",
      turned: el.dataset.turned,
      seat: el.classList.contains("owl-seat") || el.classList.contains("owl-reseat"),
      name: getComputedStyle(el).animationName,
      running: el.getAnimations().filter((a) => a.playState === "running").length,
      opacity: getComputedStyle(el).opacity,
    })),
  );
}

function shownOnly(t, list, where) {
  t.ok(list.length >= 1, `${where}: an LED is drawn`);
  t.none(
    list.filter((e) => e.turned !== "false" || e.seat || e.running || e.name !== "none" || e.opacity !== "1").map((e) => `${e.where} turned=${e.turned} anim=${e.name} running=${e.running} opacity=${e.opacity}`),
    `${where}: no part plays the seat animation or dips in opacity before it is turned`,
  );
}

function turnedOnly(t, list, where, reduced) {
  const bench = list.filter((e) => e.where === "bench");
  t.ok(bench.length === 1 && bench[0].turned === "true" && bench[0].seat, `${where}: the flipped LED is marked as turned`, JSON.stringify(bench));
  if (reduced) t.ok(bench.every((e) => e.name === "none" && e.running === 0), `${where}: reduced motion plays no seat animation`, JSON.stringify(bench));
  else t.ok(bench.every((e) => e.name === "owl-seat"), `${where}: the flipped LED plays owl-seat`, JSON.stringify(bench));
  t.none(
    list.filter((e) => e.where !== "bench" && e.where !== "bulb" && (e.turned !== "false" || e.name !== "none")).map((e) => `${e.where} turned=${e.turned} anim=${e.name}`),
    `${where}: nothing else is animated by the flip`,
  );
}

// The art at 1024x768, where the loop is drawn smallest: leg difference, rim, flat edge, the Screen 4 doorway.
gate("fix-art-1024x768", { width: 1024, height: 768 }, async ({ t, d, page, shot }) => {
  const record = {};
  let m = await ledMeasure(page);
  record.s1 = m;
  ledChecks(t, m, "s1", { minDelta: 12.5 });
  await d.passS1();
  await d.toS2Test();
  m = await ledMeasure(page);
  record.s2Forward = m;
  ledChecks(t, m, "s2 forward");
  await d.flip();
  await d.settle(450);
  m = await ledMeasure(page);
  record.s2Reversed = m;
  ledChecks(t, m, "s2 reversed");
  t.eq([m.way, m.longSide, m.flatSide], ["reversed", "right", "left"], "s2 reversed: the longer leg and the rim's step change sides together");
  await d.flip();
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  await d.primary();
  await d.waitScreen("s3");
  await d.settle(450);
  m = await ledMeasure(page);
  record.s3 = m;
  ledChecks(t, m, "s3 bench", { minDelta: 12.5 });
  await shot("s3-1024x768");
  await d.passS3();
  await d.settle(450);
  const door = () =>
    page.evaluate(() => {
      const r = (el) => {
        const b = el.getBoundingClientRect();
        return { x: +b.left.toFixed(1), y: +b.top.toFixed(1), w: +b.width.toFixed(2), h: +b.height.toFixed(2) };
      };
      const g = document.querySelector(".owl-doorway");
      const stage = document.querySelector(".il-stage");
      return {
        lit: g.dataset.lit,
        frame: r(g.querySelector(":scope > rect")),
        marker: r(g.querySelector('[data-marker="true"]')),
        rays: g.querySelectorAll(".owl-ray").length,
        core: !!g.querySelector(".owl-core"),
        scale: Number(stage.dataset.scale),
        stage: r(stage),
      };
    });
  let w = await door();
  record.s4Dark = w;
  t.ok(w.marker.w >= 9.5 && w.marker.h >= 9.5, "s4: the doorway marker is at least 9.5 CSS px across (was 5)", JSON.stringify(w.marker));
  t.ok(w.frame.w >= 140 && w.frame.h >= 92, "s4: the doorway is at least 140 x 92 CSS px (was 87 x 57)", JSON.stringify(w.frame));
  t.ok(w.frame.x >= w.stage.x && w.frame.y >= w.stage.y && w.frame.x + w.frame.w <= w.stage.x + w.stage.w + 0.5, "s4: the doorway is inside the stage", JSON.stringify([w.frame, w.stage]));
  t.eq([w.lit, w.rays, w.core], ["false", 0, false], "s4: a dark marker has no rays and no core");
  geoChecks(t, await geoProbe(page), "s4 start");
  m = await ledMeasure(page);
  record.s4 = m;
  ledChecks(t, m, "s4 reversed");
  await shot("s4-doorway-dark");
  await d.profCheck();
  await d.flip();
  await d.settle(450);
  w = await door();
  record.s4Lit = w;
  t.eq([w.lit, w.rays, w.core], ["true", 7, true], "s4: the lit marker has seven rays and a core");
  t.ok(w.marker.w >= 9.5, "s4 lit: marker size kept", JSON.stringify(w.marker));
  geoChecks(t, await geoProbe(page), "s4 lit");
  await shot("s4-doorway-lit");
  t.note("art", record);
});

// The Screen 4 doorway and its marker at the other three windows: sizes on record, nothing overlapped.
for (const size of [{ id: "1280x640", width: 1280, height: 640 }, { id: "1280x800", width: 1280, height: 800 }, { id: "1440x900", width: 1440, height: 900 }]) {
  gate(`fix-art-${size.id}`, { width: size.width, height: size.height }, async ({ t, d, page }) => {
    const record = {};
    for (const [where, go] of [["s1", null], ["s3", async () => { await d.passS1(); await d.passS2(); }], ["s4", () => d.passS3()]]) {
      if (go) await go();
      await d.settle(450);
      const m = await ledMeasure(page);
      record[where] = m;
      ledChecks(t, m, where, { minDelta: 12.5 });
    }
    const marker = await page.evaluate(() => {
      const b = document.querySelector('.owl-doorway [data-marker="true"]').getBoundingClientRect();
      return +b.width.toFixed(2);
    });
    t.ok(marker >= 9.5, "s4: the doorway marker is at least 9.5 CSS px across", `${marker} px`);
    geoChecks(t, await geoProbe(page), "s4 start");
    record.marker = marker;
    t.note("art", record);
  });
}

/** The focus ring of the focused element against the top bar that clips it. */
function focusRing(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    const bar = document.querySelector(".sio-chrome").getBoundingClientRect();
    const reach = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
    const ring = { left: r.left - reach, top: r.top - reach, right: r.right + reach, bottom: r.bottom + reach };
    return {
      visible: el.matches(":focus-visible"),
      style: cs.outlineStyle,
      width: parseFloat(cs.outlineWidth),
      offset: parseFloat(cs.outlineOffset),
      color: cs.outlineColor,
      size: [Math.round(r.width), Math.round(r.height)],
      // Least clear space between the ring's outer edge and the bar's edges (negative: clipped).
      clear: +Math.min(ring.left - bar.left, ring.top - bar.top, bar.right - ring.right, bar.bottom - ring.bottom).toFixed(2),
      barClips: getComputedStyle(document.querySelector(".sio-chrome")).overflow,
    };
  });
}

for (const mode of [{ id: "normal", forced: false, width: 1024, height: 768 }, { id: "forced", forced: true, width: 1280, height: 640 }]) {
  // The sound button is a setting: it may write the sound preference, and nothing else.
  gate(`fix-topbar-${mode.id}`, { width: mode.width, height: mode.height, forced: mode.forced, togglesSound: true }, async ({ t, d, page, shot }) => {
    const rings = {};
    for (const [name, selector] of [["Exit", ".sio-exit"], ["sound", '[data-action="sound"]']]) {
      t.ok(await d.tabTo(selector, 30), `Tab reaches ${name}`);
      const f = await focusRing(page);
      rings[name] = f;
      t.ok(f.visible && f.style !== "none" && f.width >= 2, `${name}: a focus ring of at least 2 px is drawn`, JSON.stringify(f));
      t.ok(f.clear >= 0, `${name}: the focus ring stays inside the top bar`, `clear ${f.clear} px, width ${f.width}, offset ${f.offset}`);
      t.ok(f.offset + f.width <= 0, `${name}: the ring sits inside the control`, `width ${f.width}, offset ${f.offset}`);
      t.eq(f.size, [44, 44], `${name}: a 44 px target`);
      if (name === "Exit") await shot(`focus-exit-${mode.id}`);
    }
    await shot(`focus-sound-${mode.id}`);
    t.note("rings", rings);

    // The sound button: a named action, never a pressed state.
    const names = [L("l3.runner.soundOnAria"), L("l3.runner.soundOffAria")];
    const before = await storageSnapshot(page);
    let s = await d.snap();
    const first = s.sound.label;
    t.eq(s.sound.pressed, null, "sound button has no aria-pressed");
    t.ok(names.includes(first), "sound button's name is one of the two contract strings", first);
    await page.keyboard.press("Space");
    await d.settle(120);
    s = await d.snap();
    t.eq([s.sound.pressed, s.sound.label, s.focus], [null, names.find((n) => n !== first), "sound"], "after a press: no aria-pressed, the other name, focus kept");
    await page.keyboard.press("Enter");
    await d.settle(120);
    s = await d.snap();
    t.eq([s.sound.pressed, s.sound.label], [null, first], "after a second press: the first name again");
    t.eq([s.screen, s.live ?? ""], ["s1", ""], "the sound button changes nothing in the lesson");
    const after = await storageSnapshot(page);
    const changed = await page.evaluate(
      ([a, b]) => {
        const keys = (snap) => new Map(JSON.parse(snap).slice(0, 2).flat());
        const [x, y] = [keys(a), keys(b)];
        return [...new Set([...x.keys(), ...y.keys()])].filter((k) => x.get(k) !== y.get(k));
      },
      [before, after],
    );
    t.none(changed.filter((k) => !/sound|sfx|mute/i.test(k)), "two presses change nothing in storage but the sound setting");
    t.note("soundStorageKeys", changed);
  });
}

// Screen 2 Explain for all 16 answer pairs, with the Engineering depth closed and open: the rail never scrolls, and
// the heading, the step bar and Continue are whole and on screen. At 1280x720 and 1366x768 the recap cards step back
// to make room; at 1280x800 and taller they stay.
for (const size of [
  { id: "1280x720", width: 1280, height: 720, recap: false },
  { id: "1366x768", width: 1366, height: 768, recap: false },
  { id: "1280x800", width: 1280, height: 800, recap: true },
  { id: "1440x900", width: 1440, height: 900, recap: true },
  // The edges of the recap rule: one px under and at its width and height, and forced colours in both palettes, where
  // every card has a border and the recap needs 800 px of height. Under 1280 px of width the recap steps back.
  { id: "1100x790", width: 1100, height: 790, recap: false },
  { id: "1280x789", width: 1280, height: 789, recap: false },
  { id: "1101x790", width: 1101, height: 790, recap: false },
  { id: "1101x790-forced", width: 1101, height: 790, recap: false, forced: true },
  { id: "1101x790-forced-dark", width: 1101, height: 790, recap: false, forced: true, scheme: "dark" },
  { id: "1279x829", width: 1279, height: 829, recap: false },
  { id: "1279x829-forced", width: 1279, height: 829, recap: false, forced: true },
  { id: "1280x790", width: 1280, height: 790, recap: true },
  { id: "1280x799-forced", width: 1280, height: 799, recap: false, forced: true },
  { id: "1280x800-forced", width: 1280, height: 800, recap: true, forced: true },
  // Where the compact sizes hand over: a narrow rail at a tall window, 821 and 899 px of height, and 900 px.
  { id: "1101x830", width: 1101, height: 830, recap: false },
  { id: "1101x830-forced-dark", width: 1101, height: 830, recap: false, forced: true, scheme: "dark" },
  { id: "1101x1000", width: 1101, height: 1000, recap: false },
  { id: "1280x821", width: 1280, height: 821, recap: true },
  { id: "1280x821-forced", width: 1280, height: 821, recap: true, forced: true },
  { id: "1280x899", width: 1280, height: 899, recap: true },
  { id: "1280x900", width: 1280, height: 900, recap: true },
  { id: "1280x900-forced", width: 1280, height: 900, recap: true, forced: true },
  { id: "1280x920-forced", width: 1280, height: 920, recap: true, forced: true },
  { id: "1280x920-forced-dark", width: 1280, height: 920, recap: true, forced: true, scheme: "dark" },
  { id: "1280x859", width: 1280, height: 859, recap: true },
  { id: "1280x860", width: 1280, height: 860, recap: true },
  { id: "1280x860-forced-dark", width: 1280, height: 860, recap: true, forced: true, scheme: "dark" },
  { id: "1280x964", width: 1280, height: 964, recap: true },
  { id: "1280x965", width: 1280, height: 965, recap: true },
  { id: "1280x965-forced", width: 1280, height: 965, recap: true, forced: true },
  { id: "1280x919", width: 1280, height: 919, recap: true },
  { id: "1280x920", width: 1280, height: 920, recap: true },
  { id: "1280x939-forced", width: 1280, height: 939, recap: true, forced: true },
  { id: "1280x940-forced", width: 1280, height: 940, recap: true, forced: true },
  { id: "1280x940-forced-dark", width: 1280, height: 940, recap: true, forced: true, scheme: "dark" },
  { id: "1280x800-forced-dark", width: 1280, height: 800, recap: true, forced: true, scheme: "dark" },
  { id: "1280x720-forced", width: 1280, height: 720, recap: false, forced: true },
  { id: "1366x768-forced-dark", width: 1366, height: 768, recap: false, forced: true, scheme: "dark" },
  { id: "1440x900-forced", width: 1440, height: 900, recap: true, forced: true },
]) {
  gate(`s2-rail-${size.id}`, { width: size.width, height: size.height, forced: !!size.forced, scheme: size.scheme ?? "light", timeout: 420000 }, async ({ t, d, page, shot }) => {
    const look = () =>
      page.evaluate(() => {
        const body = document.querySelector(".il-card-body");
        const b = body.getBoundingClientRect();
        const whole = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.top >= b.top - 0.5 && r.bottom <= b.bottom + 0.5 && r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
        };
        const inView = (el) => {
          if (!el) return null;
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth;
        };
        const cards = Object.fromEntries(
          [".il-guess", ".il5-echo"].map((sel) => {
            const el = document.querySelector(`.il5-step ${sel}`);
            if (!el) return [sel, null];
            const r = el.getBoundingClientRect();
            return [sel, { display: getComputedStyle(el).display, h: Math.round(r.height), whole: whole(el), opacity: getComputedStyle(el).opacity }];
          }),
        );
        return {
          scrollHeight: body.scrollHeight,
          clientHeight: body.clientHeight,
          overflow: body.scrollHeight - body.clientHeight,
          scrollTop: Math.round(body.scrollTop),
          more: body.dataset.more === "true",
          heading: whole(document.querySelector(".il5-heading")),
          steps: whole(document.querySelector(".il5-steps")),
          stepNames: [...document.querySelectorAll(".il5-steps .il-phase")].every((el) => whole(el)),
          professor: whole(document.querySelector(".il-prof-text")),
          depthToggle: whole(document.querySelector(".il-depth-toggle")),
          depthText: document.querySelector(".il-depth-text") ? whole(document.querySelector(".il-depth-text")) : null,
          depthWords: document.querySelector(".il-depth-text")?.textContent.trim() ?? null,
          primary: inView(document.querySelector('[data-primary="true"]')),
          cards,
        };
      });
    const check = (v, where, open) => {
      t.ok(v.overflow <= 0 && v.scrollTop === 0 && !v.more, `${where}: 0 px inner overflow, not scrolled, no more-below fade`, `scrollHeight ${v.scrollHeight} / clientHeight ${v.clientHeight}, scrollTop ${v.scrollTop}, more ${v.more}`);
      t.eq([v.heading, v.steps, v.stepNames, v.primary], [true, true, true, true], `${where}: heading, step bar and Continue whole and on screen`);
      t.eq([v.professor, v.depthToggle, v.depthText], [true, true, open ? true : null], `${where}: Professor's line and the Engineering depth ${open ? "text" : "toggle"} whole and on screen`);
      if (open) t.eq(v.depthWords, L("l3.s2.eng"), `${where}: the Engineering depth is the approved line, the tester's built-in protection`);
      const shown = [".il-guess", ".il5-echo"].map((sel) => !!v.cards[sel] && v.cards[sel].display !== "none" && v.cards[sel].h >= 20 && v.cards[sel].whole && v.cards[sel].opacity === "1");
      // With the depth open the cards step back under 860 px of height and return when it closes.
      if (size.recap && !(open && size.height < 860)) t.eq(shown, [true, true], `${where}: Student Ohmie's guess and the recap stay on screen`);
      else t.eq([".il-guess", ".il5-echo"].map((sel) => !v.cards[sel] || v.cards[sel].display === "none"), [true, true], `${where}: the recap cards step back at this height`);
    };
    await d.passS1();
    let worst = -Infinity;
    for (let predict = 0; predict < 4; predict += 1)
      for (let why = 0; why < 4; why += 1) {
        const where = `predict ${predict}, why ${why}`;
        if (predict || why) {
          await d.reload();
          await d.passS1();
        }
        await d.toS2Test({ predict, why });
        if (!(await d.snap()).sw) await d.sw();
        await d.flip();
        await d.flip();
        await d.primary();
        await d.settle(300);
        // Before the pick: the comparison line and the question.
        let v = await look();
        t.ok(v.overflow <= 0 && v.heading && v.steps, `${where} before the pick: the rail fits`, JSON.stringify([v.overflow, v.heading, v.steps]));
        const reconcile = (predict + why) % 2;
        await d.poke(`[data-reconcile="${reconcile}"]`);
        await d.settle(450);
        v = await look();
        worst = Math.max(worst, v.overflow);
        check(v, `${where}, pick ${reconcile}, depth closed`, false);
        railChecks(t, await railState(page), `${where} depth closed`);
        if (predict === 0 && why === 0) await shot("s2-explained-depth-closed");
        await d.poke(".il-depth-toggle");
        await d.settle(300);
        v = await look();
        worst = Math.max(worst, v.overflow);
        check(v, `${where}, pick ${reconcile}, depth open`, true);
        railChecks(t, await railState(page), `${where} depth open`);
        if (predict === 0 && why === 0) await shot("s2-explained-depth-open");
        if (predict === 3 && why === 3) await shot("s2-explained-depth-open-unsure");
      }
    t.note("worstOverflow", worst);
  });
}

// Nothing dips or re-seats on arrival; a part the learner turned does (not under reduced motion). And the teaser's
// border is the last thing drawn on its card.
for (const reduced of [false, true]) {
  gate(`fix-motion${reduced ? "-reduced" : ""}`, { reduced, timeout: 420000 }, async ({ t, d, page, shot }) => {
    const arrive = async (where) => {
      // Straight away, and again once any entry animation would be over.
      shownOnly(t, await turnState(page), `${where} (on arrival)`);
      await d.settle(reduced ? 80 : 500);
      shownOnly(t, await turnState(page), `${where} (settled)`);
    };
    const flipped = async (where) => {
      await d.flip();
      turnedOnly(t, await turnState(page), where, reduced);
      await d.settle(reduced ? 80 : 500);
    };
    await arrive("s1");
    await d.flipBulb();
    const bulb = (await turnState(page)).filter((e) => e.where === "bulb");
    t.ok(bulb.length === 0 || bulb.every((e) => e.turned === "true"), "s1: the flipped bulb is the part marked as turned", JSON.stringify(bulb));
    await d.sw();
    await d.primary();
    await d.waitScreen("s2");
    await arrive("s2 predict");
    await d.toS2Test();
    await arrive("s2 test");
    await flipped("s2 flip");
    await flipped("s2 flip back");
    await d.primary();
    await d.poke('[data-reconcile="0"]');
    await d.primary();
    await d.waitScreen("s3");
    await arrive("s3");
    await flipped("s3 flip");
    for (const id of ["long", "short", "flat"]) await d.clue(id);
    if ((await d.snap()).way !== "forward") await d.flip();
    await d.primary();
    await d.waitScreen("s4");
    await arrive("s4");
    await d.profCheck();
    await flipped("s4 repair flip");
    await d.primary();
    await d.waitScreen("s5");
    await arrive("s5 marker 1");
    await flipped("s5 marker 1 flip");
    await d.flip();
    await d.settle(reduced ? 80 : 500);
    await d.solve();
    await d.settle(reduced ? 80 : 500);
    for (const n of [2, 3]) {
      await d.act("next-marker");
      await arrive(`s5 marker ${n}`);
      await d.solve();
      await d.settle(reduced ? 80 : 500);
    }
    let s = await d.snap();
    t.eq([s.ended, s.teaser], [true, true], "the set is solved and the teaser is up");
    const teaser = await page.evaluate(() => {
      const svg = document.querySelector(".owl-teaser > svg");
      const last = svg.lastElementChild;
      const b = last.getBoundingClientRect();
      const cs = getComputedStyle(last);
      // The border's own stroke at the middle of each side: the topmost thing drawn there belongs to the teaser.
      const pts = [[b.left + b.width / 2, b.top], [b.left + b.width / 2, b.bottom], [b.left, b.top + b.height / 2], [b.right, b.top + b.height / 2]];
      return {
        last: last.getAttribute("class"),
        borders: svg.querySelectorAll(".owl-teaser-border").length,
        fill: cs.fill,
        stroke: cs.stroke,
        strokeWidth: parseFloat(cs.strokeWidth),
        clipped: !!svg.querySelector("g[clip-path]"),
        afterClip: !!(svg.querySelector("g[clip-path]").compareDocumentPosition(last) & Node.DOCUMENT_POSITION_FOLLOWING),
        outside: [...svg.querySelectorAll("g[clip-path] *")].length,
        sides: pts.length,
      };
    });
    t.eq([teaser.last, teaser.borders, teaser.fill, teaser.clipped, teaser.afterClip], ["owl-teaser-border", 1, "none", true, true], "the teaser's border is its last element, unfilled, after the clipped art");
    t.ok(teaser.stroke !== "none" && teaser.strokeWidth > 0, "the teaser's border is stroked", JSON.stringify(teaser));
    shownOnly(t, (await turnState(page)).filter((e) => e.where === "teaser"), "teaser LED");
    await shot("s5-teaser");
    await d.act("deal");
    await arrive("s5 next set");
    s = await d.snap();
    t.eq(s.marker?.n, "1", "a new set starts on marker 1");
  });
}

// Forced colours, both palettes: the flat rim edge takes the text colour on every screen, lit and dark, and every
// flat edge, rim, dome outline and ray is measured on the screenshot against the surface it is drawn on (the tester
// card and cradle, the loupe, the underneath inset, the doorway plate, the teaser).
for (const scheme of ["light", "dark"]) {
  gate(`fix-forced-flat${scheme === "dark" ? "-dark" : ""}`, { forced: true, reduced: true, scheme, timeout: 300000 }, async ({ t, d, page, shot }) => {
    const textColor = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.color = "CanvasText";
      document.body.appendChild(probe);
      const c = getComputedStyle(probe).color;
      probe.remove();
      return c;
    });
    const flats = () => page.evaluate(() => [...document.querySelectorAll(".owl-flat")].map((el) => ({ stroke: getComputedStyle(el).stroke, in: el.closest(".owl-underside") ? "inset" : el.closest(".owl-loupe") ? "loupe" : el.closest(".owl-teaser") ? "teaser" : "bench" })));
    const measured = {};
    const look = async (where, min = 1, expect = ["flat edge, bench"]) => {
      await d.settle(160);
      const list = await flats();
      t.ok(list.length >= min, `${where}: ${min} flat edge${min > 1 ? "s" : ""} drawn`, JSON.stringify(list));
      t.none(list.filter((f) => f.stroke !== textColor).map((f) => `${f.in} ${f.stroke}`), `${where}: every flat edge is CanvasText (${textColor})`);
      measured[where] = await forcedContrast(t, page, where, { scheme, expect });
    };
    const LIT = ["flat edge, bench, lit", "ray, bench, lit", "rim outline, bench, lit", "dome outline, bench, lit"];
    const DARK = ["flat edge, bench, dark", "rim outline, bench, dark", "dome outline, bench, dark"];
    const WIRE = ["minus wire edge, bench", "clip body, plus", "clip body, minus"];
    await look("s1 dark", 1, [...DARK, "bulb mark, bulb lit", ...WIRE]);
    await shot("s1-dark");
    await d.lamp();
    await look("s1 bulb off", 1, [...DARK, "bulb mark, bulb off", ...WIRE]);
    await shot("s1-bulb-off");
    await d.flipBulb();
    await look("s1 bulb off and flipped", 1, [...DARK, "bulb mark, bulb off"]);
    await d.lamp();
    await d.flipBulb();
    await d.sw();
    await look("s1 lit", 1, [...LIT, "bulb mark, bulb lit", ...WIRE]);
    await shot("s1-lit");
    await d.primary();
    await d.waitScreen("s2");
    await d.toS2Test();
    await look("s2 forward lit", 1, LIT);
    await shot("s2-lit");
    await d.flip();
    await look("s2 reversed", 1, DARK);
    await shot("s2-reversed-dark");
    await d.flip();
    await d.primary();
    await d.poke('[data-reconcile="0"]');
    await d.primary();
    await d.waitScreen("s3");
    await look("s3 loupe, inset and bench", 3, [...DARK, "flat edge, loupe", "flat edge, inset", "rim outline, loupe", "dome outline, loupe"]);
    await shot("s3-dark");
    await d.clue("flat");
    await look("s3 flat clue inspected", 3, ["flat edge, inset", "flat edge, loupe"]);
    await shot("s3-forced-flat");
    await d.clue("long");
    await d.clue("short");
    await d.flip();
    await look("s3 aligned and lit", 3, [...LIT, "flat edge, inset", "flat edge, loupe"]);
    await shot("s3-lit");
    await d.primary();
    await d.waitScreen("s4");
    await look("s4 dark", 1, [...DARK, "dome outline, doorway, dark", ...WIRE]);
    await shot("s4-dark");
    await d.profCheck();
    await d.flip();
    await look("s4 lit", 1, [...LIT, "dome outline, doorway, lit", "ray, doorway, lit"]);
    await shot("s4-lit");
    await d.primary();
    await d.waitScreen("s5");
    const s5 = await d.snap();
    const openSide = s5.open[0];
    await look("s5 marker 1 dark", 1, [...DARK, "dome outline, doorway, dark", "minus wire edge, bench", `clip jaw, ${openSide}`, `clip body, ${openSide}, open`]);
    await shot("s5-marker1-dark");
    await d.sw();
    await d.act("hint");
    await d.act("hint");
    await look("s5 marker 1 dark, switched on, hint 2", 1, DARK);
    await shot("s5-marker1-hint2");
    await d.solve();
    await look("s5 marker 1 lit", 1, [...LIT, "dome outline, doorway, lit", "ray, doorway, lit"]);
    await shot("s5-marker1-lit");
    await d.act("next-marker");
    await look("s5 marker 2 dark", 1, DARK);
    await shot("s5-marker2-dark");
    await d.solve();
    await look("s5 marker 2 lit", 1, LIT);
    await d.act("next-marker");
    await look("s5 marker 3 dark", 1, DARK);
    await shot("s5-marker3-dark");
    await d.solve();
    await look("s5 solved with teaser", 2, [...LIT, "flat edge, teaser", "dome outline, teaser", "ray, doorway, lit", "teaser clip jaw", "teaser clip body"]);
    await shot("s5-forced-flat");
    t.note("contrast", measured);
  });
}

// ── Geometry at 1280x640 in four modes ────────────────────────────────────────

const MODES = [
  { id: "normal", reduced: false, forced: false },
  { id: "reduced", reduced: true, forced: false },
  { id: "forced", reduced: false, forced: true },
  { id: "forced-reduced", reduced: true, forced: true },
  { id: "forced-dark", reduced: false, forced: true, scheme: "dark" },
];

for (const mode of MODES) {
  gate(`geo-${mode.id}`, { width: 1280, height: 640, reduced: mode.reduced, forced: mode.forced, scheme: mode.scheme ?? "light", timeout: 420000 }, async ({ t, d, page, shot }) => {
    const fills = {};
    const look = async (where, { ended = false } = {}) => {
      await d.settle(mode.reduced ? 60 : 420);
      const g = await geoProbe(page);
      geoChecks(t, g, where, { forced: mode.forced, ended });
      const s = await d.snap();
      capsuleCheck(t, s, where);
      if (s.way) rayCheck(t, s, where);
      if (g.domeFill) fills[s.lit ? "lit" : "dark"] = g.domeFill;
      return s;
    };
    await look("s1 start");
    await d.flipBulb();
    await d.sw();
    await look("s1 both on");
    await shot("s1");
    await d.primary();
    await d.waitScreen("s2");
    await look("s2 predict");
    await d.toS2Test();
    await look("s2 test forward lit");
    await d.flip();
    await look("s2 test reversed dark");
    await shot("s2-reversed");
    await d.sw();
    await look("s2 test switch off");
    await d.sw();
    await d.flip();
    await d.primary();
    await d.poke('[data-reconcile="0"]');
    await look("s2 explained");
    await d.primary();
    await d.waitScreen("s3");
    await look("s3 start");
    for (const id of ["long", "short", "flat"]) await d.clue(id);
    await look("s3 clues");
    await d.flip();
    await look("s3 aligned");
    await shot("s3");
    await d.primary();
    await d.waitScreen("s4");
    await look("s4 start");
    await d.profCheck();
    await look("s4 repair");
    await d.clip("plus");
    await d.clip("minus");
    await look("s4 both clips open");
    await shot("s4-clips-open");
    await d.sw();
    await look("s4 switch off, clips open");
    await d.sw();
    await d.clip("plus");
    await d.clip("minus");
    await d.flip();
    await look("s4 lit");
    await d.force(TOUR[0][1]);
    await d.primary();
    await d.waitScreen("s5");
    const seen = new Set();
    for (let i = 0; i < TOUR.length; i += 1) {
      if (i > 0) await d.dealTour(i);
      for (let n = 1; n <= MARKERS; n += 1) {
        let s = await d.snap();
        const variant = (await dealtAs(t, d, `s5 ${TOUR[i][0]} marker ${n}`, SETS[TOUR[i][0]][n - 1], TOUR[i][1][n - 1])).id;
        seen.add(variant);
        await look(`s5 ${variant} dealt`);
        await shot(`s5-${variant}`);
        for (const id of CLIPS) if (!s.open.includes(id)) await d.clip(id);
        await look(`s5 ${variant} both clips open`);
        await d.flip();
        await look(`s5 ${variant} both clips open, flipped`);
        await d.flip();
        for (const id of CLIPS) if (!s.open.includes(id)) await d.clip(id);
        await d.sw();
        await look(`s5 ${variant} switched on, dark`);
        await d.act("hint");
        await look(`s5 ${variant} hint 1`);
        await d.act("hint");
        await look(`s5 ${variant} hint 2`);
        await d.clip(s.open[0] === "plus" ? "minus" : "plus");
        await look(`s5 ${variant} hint 2, both clips open`);
        await d.clip(s.open[0] === "plus" ? "minus" : "plus");
        await d.solve();
        s = await d.snap();
        await look(`s5 ${variant} lit`, { ended: s.ended });
        await shot(`s5-${variant}-lit`);
        if (n < MARKERS) await d.act("next-marker");
      }
    }
    t.eq(seen.size, 9, `nine different marker benches measured (${[...seen].join(", ")})`);
    if (mode.forced) t.ok(fills.lit && fills.dark && fills.lit !== fills.dark, "forced colours: a lit dome and a dark dome are filled differently", JSON.stringify(fills));
    t.note("domeFills", fills);
  });
}

// ── Forced colours: control outlines keep clear of the art, measured as geometry ──────────────────────────────

/**
 * Every control outline drawn on the stage (a button's border, or the LED's own outline in the art) against every
 * ring, ray, clamp plate, clamp mark and LED head: the least clear space, in CSS px, between the two strokes. An
 * outline is sampled along its centre line; a negative number means the strokes cross.
 */
function clearanceProbe(page) {
  return page.evaluate(() => {
    const pt = (m, x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
    const shown = (c) => c !== "rgba(0, 0, 0, 0)" && c !== "transparent" && c !== "none";
    const num = (el, a) => parseFloat(el.getAttribute(a));
    const outlines = [];
    for (const el of document.querySelectorAll(".il-stage .il-hit, .il-stage .owl-stage-btn")) {
      const cs = getComputedStyle(el);
      const w = parseFloat(cs.borderTopWidth);
      const after = getComputedStyle(el, "::after");
      const name = el.dataset.clip ? `${el.dataset.clip} clip` : (el.dataset.control ?? el.dataset.clue ?? "hit");
      const disabled = el.getAttribute("aria-disabled") === "true";
      if (w > 0 && cs.borderTopStyle !== "none" && shown(cs.borderTopColor)) {
        const r = el.getBoundingClientRect();
        outlines.push({ name, disabled, style: cs.borderTopStyle, w, box: [r.left + w / 2, r.top + w / 2, r.right - w / 2, r.bottom - w / 2], rad: Math.max(0, parseFloat(cs.borderTopLeftRadius) - w / 2) });
      }
      if (after.content !== "none" && parseFloat(after.borderTopWidth) > 0 && shown(after.borderTopColor)) outlines.push({ name: `${name} (::after)`, disabled, style: after.borderTopStyle, w: parseFloat(after.borderTopWidth), box: null, rad: 0, pseudo: true });
    }
    // The LED's outline is the cradle it stands in: a control's outline while the bench takes input or is locked, and
    // the keyboard focus mark on any bench. On a lit or ended bench with no focus it is plain card art.
    const rootEl = document.querySelector(".owl-root");
    const ledFocused = !!document.querySelector(".owl-hit-led:focus-visible");
    /** A rect in the art, as a screen box with its corner radius (the card turns by quarter turns only). */
    const artBox = (el) => {
      const m = el.getScreenCTM();
      const k = Math.hypot(m.a, m.b);
      const x = num(el, "x");
      const y = num(el, "y");
      const a = pt(m, x, y);
      const b = pt(m, x + num(el, "width"), y + num(el, "height"));
      return { k, box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], rad: (num(el, "rx") || 0) * k };
    };
    for (const el of document.querySelectorAll("svg.il-art .owl-loop .owl-cradle")) {
      const cs = getComputedStyle(el);
      const control = el.dataset.control && rootEl.dataset.ended !== "true";
      if (!(control || ledFocused) || !shown(cs.stroke)) continue;
      const { k, box, rad } = artBox(el);
      outlines.push({ name: "flip-led", disabled: el.dataset.control === "locked", style: cs.strokeDasharray === "none" ? "solid" : "dashed", w: parseFloat(cs.strokeWidth) * (cs.vectorEffect === "non-scaling-stroke" ? 1 : k), box, rad, stroke: cs.stroke, cradle: true });
    }
    const obstacles = [];
    for (const g of document.querySelectorAll("svg.il-art .owl-ring")) {
      const el = g.querySelector(".owl-ring-line");
      const m = el.getScreenCTM();
      const k = Math.hypot(m.a, m.b);
      const name = `${g.dataset.ring} ring on ${g.dataset.part}`;
      // The ring's own line, as before: its backing is the page colour in forced colours.
      const w = parseFloat(getComputedStyle(el).strokeWidth) * k;
      if (el.tagName === "rect") {
        // The LED's ring is a rounded frame outside the cradle.
        const f = artBox(el);
        obstacles.push({ name, type: "frame", ring: true, box: f.box, rad: f.rad, w });
      } else {
        const [cx, cy] = pt(m, num(el, "cx"), num(el, "cy"));
        obstacles.push({ name, type: "ring", ring: true, cx, cy, r: num(el, "r") * k, w });
      }
    }
    // The LED's legs come down out of the cradle: the one thing that crosses its outline on a dark bench.
    for (const el of document.querySelectorAll("svg.il-art .owl-loop .owl-led [data-leg]")) {
      const r = el.getBoundingClientRect();
      obstacles.push({ name: "LED leg", type: "rect", box: [r.left, r.top, r.right, r.bottom], leg: true });
    }
    for (const el of document.querySelectorAll("svg.il-art .owl-loop .owl-led .owl-ray")) {
      const m = el.getScreenCTM();
      obstacles.push({ name: "ray", type: "seg", a: pt(m, num(el, "x1"), num(el, "y1")), b: pt(m, num(el, "x2"), num(el, "y2")), w: parseFloat(getComputedStyle(el).strokeWidth) * Math.hypot(m.a, m.b) });
    }
    for (const el of document.querySelectorAll("svg.il-art .owl-loop .owl-clamp, svg.il-art .owl-loop .owl-led .owl-rim")) {
      const r = el.getBoundingClientRect();
      obstacles.push({ name: el.classList.contains("owl-clamp") ? "clamp plate" : "LED rim", type: "rect", box: [r.left, r.top, r.right, r.bottom] });
    }
    for (const el of document.querySelectorAll('svg.il-art .owl-loop [data-glyph^="clamp"]')) {
      const r = el.getBoundingClientRect();
      obstacles.push({ name: `${el.dataset.glyph} mark`, type: "rect", box: [r.left, r.top, r.right, r.bottom] });
    }
    for (const el of document.querySelectorAll("svg.il-art .owl-loop .owl-led path.owl-dome")) {
      const n = el.getAttribute("d").match(/-?[\d.]+/g).map(Number);
      const m = el.getScreenCTM();
      const k = Math.hypot(m.a, m.b);
      const [cx, cy] = pt(m, n[0] + n[4], n[3]);
      obstacles.push({ name: "LED dome", type: "disc", cx, cy, r: n[4] * k, w: parseFloat(getComputedStyle(el).strokeWidth) * k });
    }
    /** Points along an outline's centre line. */
    const samples = (o) => {
      const out = [];
      if (o.circle) {
        const [cx, cy, r] = o.circle;
        for (let i = 0; i < 360; i += 1) out.push([cx + r * Math.cos((i * Math.PI) / 180), cy + r * Math.sin((i * Math.PI) / 180)]);
        return out;
      }
      const [l, t, r, b] = o.box;
      const rad = Math.min(o.rad, (r - l) / 2, (b - t) / 2);
      const edge = (x1, y1, x2, y2) => {
        for (let i = 0; i <= 24; i += 1) out.push([x1 + ((x2 - x1) * i) / 24, y1 + ((y2 - y1) * i) / 24]);
      };
      const arc = (cx, cy, from) => {
        for (let i = 0; i <= 12; i += 1) out.push([cx + rad * Math.cos(from + (i * Math.PI) / 24), cy + rad * Math.sin(from + (i * Math.PI) / 24)]);
      };
      edge(l + rad, t, r - rad, t);
      arc(r - rad, t + rad, -Math.PI / 2);
      edge(r, t + rad, r, b - rad);
      arc(r - rad, b - rad, 0);
      edge(r - rad, b, l + rad, b);
      arc(l + rad, b - rad, Math.PI / 2);
      edge(l, b - rad, l, t + rad);
      arc(l + rad, t + rad, Math.PI);
      return out;
    };
    const gapTo = (p, ob) => {
      if (ob.type === "frame") {
        // Distance to the centre line of a rounded frame, less half its stroke.
        const [l, t, r, b] = ob.box;
        const qx = Math.abs(p[0] - (l + r) / 2) - (r - l) / 2 + ob.rad;
        const qy = Math.abs(p[1] - (t + b) / 2) - (b - t) / 2 + ob.rad;
        const sd = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - ob.rad;
        return Math.abs(sd) - ob.w / 2;
      }
      if (ob.type === "ring") return Math.abs(Math.hypot(p[0] - ob.cx, p[1] - ob.cy) - ob.r) - ob.w / 2;
      if (ob.type === "disc") return Math.hypot(p[0] - ob.cx, p[1] - ob.cy) - ob.r - ob.w / 2;
      if (ob.type === "seg") {
        const [ax, ay] = ob.a;
        const [bx, by] = ob.b;
        const len2 = (bx - ax) ** 2 + (by - ay) ** 2 || 1;
        const f = Math.max(0, Math.min(1, ((p[0] - ax) * (bx - ax) + (p[1] - ay) * (by - ay)) / len2));
        return Math.hypot(p[0] - ax - f * (bx - ax), p[1] - ay - f * (by - ay)) - ob.w / 2;
      }
      const [l, t, r, b] = ob.box;
      const dx = Math.max(l - p[0], 0, p[0] - r);
      const dy = Math.max(t - p[1], 0, p[1] - b);
      return dx || dy ? Math.hypot(dx, dy) : -Math.min(p[0] - l, r - p[0], p[1] - t, b - p[1]);
    };
    const pairs = [];
    const legs = [];
    for (const o of outlines) {
      if (o.pseudo) continue;
      const pts = samples(o);
      for (const ob of obstacles) {
        let least = Infinity;
        for (const p of pts) least = Math.min(least, gapTo(p, ob) - o.w / 2);
        // The legs pass over the cradle's lower edge by design; against every other outline they are an obstacle.
        if (ob.leg && o.cradle) legs.push(+least.toFixed(2));
        else pairs.push({ outline: o.name, obstacle: ob.name, gap: +least.toFixed(2) });
      }
    }
    const led = outlines.find((o) => o.name === "flip-led");
    return {
      scale: Number(document.querySelector(".il-stage")?.dataset.scale),
      outlines: outlines.map((o) => ({ name: o.name, disabled: o.disabled, style: o.style, w: +o.w.toFixed(2), pseudo: !!o.pseudo })),
      ledOutline: led ? { box: led.box.map((v) => +v.toFixed(1)), w: +led.w.toFixed(2), stroke: led.stroke, style: led.style } : null,
      legs,
      rings: obstacles.filter((o) => o.ring).map((o) => o.name),
      rays: obstacles.filter((o) => o.type === "seg").length,
      pairs,
    };
  });
}

/** Darren's windows (e6180): 1024x768 to 1440x900, with 1280x640 and 1280x800; and the two smallest stages the
 * lesson is drawn at, 960x681 (scale 0.6) and 1101x700 (0.7). */
const CLEAR_SIZES = [[960, 681], [1101, 700], [1024, 768], [1280, 640], [1280, 720], [1280, 800], [1366, 768], [1440, 900]];
const MIN_CLEAR_PX = 1;

for (const scheme of ["light", "dark"]) {
  gate(`clearance-forced-${scheme}`, { forced: true, reduced: true, scheme, timeout: 420000 }, async ({ t, d, page, shot }) => {
    const least = {};
    /** One bench state at every window: which outlines are drawn, and how far each keeps from everything else. */
    const look = async (where, { outlines, rings = [], lit = false, shoot = false }) => {
      for (const [width, height] of CLEAR_SIZES) {
        await page.setViewportSize({ width, height });
        await d.settle(140);
        const c = await clearanceProbe(page);
        const at = `${where} at ${width}x${height}`;
        t.eq(c.rings.sort(), [...rings].sort(), `${at}: the rings on the stage`);
        t.eq(c.rays, lit ? 7 : 0, `${at}: ${lit ? "seven rays" : "no rays"}`);
        t.none(c.outlines.filter((o) => o.pseudo).map((o) => o.name), `${at}: no outline is drawn by a pseudo-element the geometry cannot see`);
        const drawn = c.outlines.map((o) => `${o.name}:${o.style}`).sort();
        t.eq(drawn, [...outlines].sort(), `${at}: the control outlines drawn (${outlines.length ? "solid when it takes input, dashed when locked" : "none on a lit, locked bench"})`);
        if (outlines.some((o) => o.startsWith("flip-led"))) {
          t.ok(c.ledOutline && c.ledOutline.w >= 1.9, `${at}: the LED's outline is at least 2 px thick`, JSON.stringify(c.ledOutline));
          t.ok(c.legs.length === 2 && c.legs.every((g) => g < 0), `${at}: both legs, and nothing else, cross the LED's outline`, JSON.stringify(c.legs));
        }
        const tight = c.pairs.filter((p) => p.gap < MIN_CLEAR_PX);
        t.none(tight.map((p) => `${p.outline} x ${p.obstacle} ${p.gap} px`), `${at}: every control outline keeps at least ${MIN_CLEAR_PX} px from every ring, ray, leg, clamp plate, clamp mark and the LED's dome and rim (${c.pairs.length} pairs, scale ${c.scale})`);
        for (const p of c.pairs) {
          const key = `${p.outline} x ${p.obstacle.replace(/^(guide|hint|prof) /, "")}`;
          if (!(key in least) || p.gap < least[key].gap) least[key] = { gap: p.gap, at };
        }
        if (shoot && ((width === 1024 && height === 768) || (width === 1440 && height === 900))) await shot(`${where.replace(/[^a-z0-9]+/gi, "-")}-${width}x${height}`);
      }
      await page.setViewportSize({ width: 1280, height: 640 });
      await d.settle(140);
    };
    const LOCKED = ["flip-led:dashed", "minus clip:dashed", "plus clip:dashed", "switch:dashed"];
    const LIVE = ["flip-led:solid", "minus clip:solid", "plus clip:solid", "switch:solid"];
    await d.toS4();
    await look("s4 before the check", { outlines: LOCKED });
    await d.act("prof-trace");
    await look("s4 Professor step 1", { outlines: LOCKED, rings: ["prof ring on switch", "prof ring on plusClip", "prof ring on minusClip"], shoot: true });
    await d.act("prof-trace");
    await look("s4 repair", { outlines: LIVE, rings: ["guide ring on led"], shoot: true });
    // Keyboard focus on the LED: one focus mark, the cradle in the highlight colour and 3 px thick; the button draws
    // no second box across the dome, and the thicker frame still keeps off the ring and the LED's head.
    const system = await page.evaluate(() =>
      Object.fromEntries(
        ["Highlight", "ButtonText"].map((name) => {
          const probe = document.createElement("span");
          probe.style.color = name;
          document.body.appendChild(probe);
          const c = getComputedStyle(probe).color;
          probe.remove();
          return [name, c];
        }),
      ),
    );
    const ledFocus = () =>
      page.evaluate(() => {
        const btn = document.querySelector('[data-control="flip-led"]');
        const ring = document.querySelector("svg.il-art .owl-loop .owl-cradle");
        const b = getComputedStyle(btn);
        const r = getComputedStyle(ring);
        return { focused: document.activeElement === btn && btn.matches(":focus-visible"), button: [b.outlineStyle, b.outlineColor, b.borderTopColor, b.boxShadow], stroke: r.stroke, width: parseFloat(r.strokeWidth), dash: r.strokeDasharray };
      });
    t.ok(await d.tabTo('[data-control="flip-led"]'), "s4 repair: Tab reaches the LED");
    for (const [width, height] of [[960, 681], [1024, 768], [1440, 900]]) {
      await page.setViewportSize({ width, height });
      await d.settle(140);
      const f = await ledFocus();
      const at = `s4 repair, LED focused at ${width}x${height}`;
      t.eq([f.focused, f.stroke, f.width, f.dash], [true, system.Highlight, 3, "none"], `${at}: the LED's outline is the focus mark, Highlight, 3 px, solid`);
      t.ok(f.button[1] === "rgba(0, 0, 0, 0)" && f.button[2] === "rgba(0, 0, 0, 0)" && f.button[3] === "none", `${at}: the button draws no box of its own`, JSON.stringify(f.button));
      const c = await clearanceProbe(page);
      t.none(c.pairs.filter((p) => p.outline === "flip-led" && p.gap < MIN_CLEAR_PX).map((p) => `${p.obstacle} ${p.gap} px`), `${at}: the 3 px focus frame keeps ${MIN_CLEAR_PX} px from the ring, the dome, the rim, the clamp plates and marks`);
      if (width === 1024) await shot("s4-repair-led-focused-1024x768");
    }
    await page.setViewportSize({ width: 1280, height: 640 });
    await page.keyboard.press("Tab");
    await d.settle(140);
    const after = await ledFocus();
    t.eq([after.focused, after.stroke, after.width], [false, system.ButtonText, 2], "s4 repair: focus moved on, the LED's outline is ButtonText and 2 px again");
    await d.clip("plus");
    await d.clip("minus");
    await d.sw();
    await look("s4 everything wrong", { outlines: LIVE, rings: ["guide ring on led", "guide ring on switch", "guide ring on plusClip", "guide ring on minusClip"], shoot: true });
    await d.clip("plus");
    await d.clip("minus");
    await d.sw();
    await d.flip();
    await look("s4 solved", { outlines: [], lit: true, shoot: true });
    await d.force(setSetups("RFR", ["minus", "plus", "minus"]));
    await d.primary();
    await d.waitScreen("s5");
    await look("s5 marker 1 dealt", { outlines: LIVE });
    await d.act("hint");
    await look("s5 hint 1", { outlines: LIVE, rings: ["hint ring on batteryPlus", "hint ring on led"], shoot: true });
    await d.act("hint");
    await d.clip("plus");
    await look("s5 hint 2, both clips open, LED reversed", { outlines: LIVE, rings: ["hint ring on led", "hint ring on plusClip", "hint ring on minusClip"], shoot: true });
    await d.clip("plus");
    await d.clip("minus");
    await d.flip();
    await look("s5 hint 2, ready for the power test", { outlines: LIVE, rings: ["hint ring on switch"] });
    await d.sw();
    await look("s5 marker 1 lit", { outlines: [], lit: true, shoot: true });
    await d.act("next-marker");
    await look("s5 marker 2 dealt (plus on the bottom)", { outlines: LIVE });
    await d.act("hint");
    await d.act("hint");
    await d.clip("minus");
    await look("s5 marker 2 hint 2, both clips open", { outlines: LIVE, rings: ["hint ring on plusClip", "hint ring on minusClip"], shoot: true });
    await d.clip("minus");
    await d.solve();
    await look("s5 marker 2 lit", { outlines: [], lit: true });
    await d.act("next-marker");
    await look("s5 marker 3 dealt (plus on the top)", { outlines: LIVE });
    await d.act("hint");
    await look("s5 marker 3 hint 1", { outlines: LIVE, rings: ["hint ring on batteryPlus", "hint ring on led"], shoot: true });
    await d.act("hint");
    await d.clip("plus");
    await look("s5 marker 3 hint 2, both clips open, LED reversed", { outlines: LIVE, rings: ["hint ring on led", "hint ring on plusClip", "hint ring on minusClip"], shoot: true });
    await d.clip("plus");
    await d.solve();
    await look("s5 solved", { outlines: [], lit: true });
    t.note("leastClearancePx", least);
  });
}

// ── Screen 2 Explain with the Engineering depth open, at every breakpoint edge ─────────────────────────────────

/** Where the lesson's Explain sizes hand over (Astra e6535, Leo e6537, Neon e6538): all 16 answer pairs, so every
 * feedback line, after the pick with the depth open. One page is resized through every size; the rail never scrolls.
 * Chromium's headless shell wraps the depth paragraph to one more line than headed Chrome, so the freeze runs this
 * gate in both (OWL_CHROME); the room left at each size is recorded. */
const DEPTH_FIT_SIZES = [
  [960, 640], [1024, 640], [1100, 640], [1101, 640], [1280, 640], [960, 681], [1100, 700], [1280, 720], [1366, 768],
  [1280, 789], [1280, 790], [1280, 799], [1280, 800], [1280, 805], [1280, 810], [1280, 815], [1280, 820], [1280, 821], [1280, 830], [1280, 839], [1280, 840], [1280, 850],
  [1280, 899], [1280, 900], [1280, 919], [1280, 920], [1280, 930], [1280, 939], [1280, 940], [1280, 944], [1280, 945], [1280, 950], [1280, 954], [1280, 955], [1280, 960], [1280, 1000],
  [1366, 900], [1366, 940], [1440, 900], [1440, 960], [1279, 900], [1101, 821], [1100, 820],
];
for (const mode of [
  { id: "normal", forced: false },
  { id: "forced-light", forced: true, scheme: "light" },
  { id: "forced-dark", forced: true, scheme: "dark" },
]) {
  gate(`s2-depth-fit-${mode.id}`, { width: 1280, height: 800, forced: mode.forced, scheme: mode.scheme ?? "light", reduced: true, timeout: 900000 }, async ({ t, d, page, shot }) => {
    const room = {};
    let first = true;
    for (let predict = 0; predict < 4; predict += 1)
      for (let why = 0; why < 4; why += 1) {
        if (!first) await d.reload();
        first = false;
        await page.setViewportSize({ width: 1280, height: 800 });
        await d.toS2();
        await d.toS2Test({ predict, why });
        if (!(await d.snap()).sw) await d.sw();
        await d.flip();
        await d.flip();
        await d.primary();
        await d.settle(200);
        await d.poke(`[data-reconcile="${(predict + why) % 2}"]`);
        await d.settle(300);
        await d.poke(".il-depth-toggle");
        await d.settle(200);
        const over = [];
        for (const [width, height] of DEPTH_FIT_SIZES) {
          await page.setViewportSize({ width, height });
          await d.settle(70);
          const r = await page.evaluate(() => {
            const body = document.querySelector(".il-card-body");
            const last = [...body.children].filter((el) => el.getBoundingClientRect().height > 0).at(-1);
            const text = document.querySelector(".il-depth-text")?.getBoundingClientRect();
            const b = body.getBoundingClientRect();
            return {
              open: !!document.querySelector('.il-depth-toggle[aria-expanded="true"]'),
              overflow: body.scrollHeight - body.clientHeight,
              slack: Math.round(b.bottom - parseFloat(getComputedStyle(body).paddingBottom) - last.getBoundingClientRect().bottom),
              textWhole: !!text && text.height > 0 && text.bottom <= b.bottom + 0.5 && text.top >= b.top - 0.5,
              pageScroll: [document.documentElement.scrollWidth - innerWidth, document.documentElement.scrollHeight - innerHeight],
            };
          });
          const at = `${width}x${height}`;
          if (!r.open || r.overflow > 0 || !r.textWhole || r.pageScroll[0] > 0 || r.pageScroll[1] > 0) over.push(`${at} +${r.overflow}${r.textWhole ? "" : " (depth text cut)"}`);
          room[at] = Math.min(room[at] ?? Infinity, r.slack);
        }
        t.none(over, `predict ${predict}, why ${why}, depth open: the rail fits with the whole depth text in view at all ${DEPTH_FIT_SIZES.length} sizes`);
        if (predict === 0 && why === 0) {
          await page.setViewportSize({ width: 1280, height: 800 });
          await shot("depth-open-1280x800");
          await page.setViewportSize({ width: 1024, height: 640 });
          await shot("depth-open-1024x640");
        }
      }
    t.note("leastRoomPx", room);
  });
}

// ── Layout sweep: the fullest rail states at every intermediate desktop size ────────────────────────────────────

/** Neon's and Darren's windows (e6172, e6180): 960 to 1440 px wide, 681 to 740 px tall, where the short-desktop sizes
 * hand over. One page is resized through all 90 cells in each rail state. */
const SWEEP_W = [960, 1024, 1100, 1101, 1180, 1225, 1280, 1320, 1366, 1440];
const SWEEP_H = [681, 690, 700, 710, 720, 725, 729, 730, 740];

for (const mode of [
  { id: "normal", forced: false },
  { id: "forced-light", forced: true, scheme: "light" },
  { id: "forced-dark", forced: true, scheme: "dark" },
]) {
  gate(`layout-sweep-${mode.id}`, { width: 1280, height: 720, forced: mode.forced, scheme: mode.scheme ?? "light", reduced: true, timeout: 900000 }, async ({ t, d, page, shot }) => {
    const worst = {};
    let cells = 0;
    /** One rail state at every cell: nothing scrolls, the footer buttons and the stage stay in view. */
    const sweep = async (where, want) => {
      const state = await page.evaluate(() => ({
        step: document.querySelector(".il5-step")?.dataset.step ?? null,
        screen: document.querySelector(".owl-root")?.dataset.screen ?? null,
        depthLocked: !!document.querySelector(".il-depth-locked"),
        depthOpen: !!document.querySelector(".il-depth-toggle[aria-expanded=\"true\"]"),
      }));
      t.eq([state.screen, state.step, state.depthLocked, state.depthOpen], want, `${where}: the rail state under test`);
      const over = [];
      const hidden = [];
      const scrolls = [];
      let most = { overflow: -Infinity, at: "" };
      let least = { slack: Infinity, at: "" };
      for (const width of SWEEP_W)
        for (const height of SWEEP_H) {
          await page.setViewportSize({ width, height });
          await d.settle(70);
          const r = await railState(page);
          // Room left under the last thing in the rail's body, inside its padding.
          const slack = await page.evaluate(() => {
            const body = document.querySelector(".il-card-body");
            const last = [...body.children].filter((el) => el.getBoundingClientRect().height > 0).at(-1);
            return Math.round(body.getBoundingClientRect().bottom - parseFloat(getComputedStyle(body).paddingBottom) - last.getBoundingClientRect().bottom);
          });
          cells += 1;
          const at = `${width}x${height}`;
          if (slack < least.slack) least = { slack, at };
          if (r.overflow > most.overflow) most = { overflow: r.overflow, at };
          if (r.overflow > 0) over.push(`${at} +${r.overflow}`);
          if (!r.buttonsInView || !r.stageInView) hidden.push(at);
          if (r.pageScroll[0] || r.pageScroll[1]) scrolls.push(`${at} ${r.pageScroll.join(",")}`);
        }
      worst[where] = { ...most, leastSlackPx: least.slack, leastSlackAt: least.at };
      t.none(over, `${where}: the rail fits without scrolling at all ${SWEEP_W.length * SWEEP_H.length} sizes (least room left ${least.slack} px at ${least.at})`);
      t.none(hidden, `${where}: footer buttons and the stage stay in view at every size`);
      t.none(scrolls, `${where}: the page never scrolls`);
      await page.setViewportSize({ width: 1280, height: 720 });
      await d.settle(120);
    };
    const explain = async (predict, why, name) => {
      await d.toS2Test({ predict, why });
      if (!(await d.snap()).sw) await d.sw();
      await d.flip();
      await d.flip();
      await d.primary();
      await d.settle(200);
      await sweep(`s2 Explain before the pick (${name})`, ["s2", "explain", true, false]);
      await d.poke(`[data-reconcile="${(predict + why) % 2}"]`);
      await d.settle(300);
      await sweep(`s2 Explain after the pick, depth closed (${name})`, ["s2", "explain", false, false]);
      await d.poke(".il-depth-toggle");
      await d.settle(200);
      await sweep(`s2 Explain, depth open (${name})`, ["s2", "explain", false, true]);
    };
    await d.toS2();
    await sweep("s2 Predict", ["s2", "predict", true, false]);
    await page.setViewportSize({ width: 1280, height: 681 });
    await shot("s2-predict-1280x681");
    await page.setViewportSize({ width: 1280, height: 720 });
    await d.pick("predict", 3);
    await sweep("s2 Predict, an answer picked", ["s2", "predict", true, false]);
    await d.reload();
    await d.toS2();
    await explain(3, 3, "not sure, not sure");
    await page.setViewportSize({ width: 1101, height: 700 });
    await shot("s2-explain-depth-open-1101x700");
    await d.reload();
    await d.toS2();
    await explain(0, 0, "first answers");
    await page.setViewportSize({ width: 960, height: 681 });
    await shot("s2-explain-depth-open-960x681");
    await page.setViewportSize({ width: 1280, height: 720 });
    await d.primary();
    await d.waitScreen("s3");
    for (const id of ["long", "short", "flat"]) await d.clue(id);
    await d.flip();
    await d.poke(".il-depth-toggle");
    await d.settle(200);
    await sweep("s3 aligned, depth open", ["s3", null, false, true]);
    await page.setViewportSize({ width: 1225, height: 690 });
    await shot("s3-depth-open-1225x690");
    // The measurement is live: the same rail with 40 px more in it than it has room for reports an overflow.
    await page.setViewportSize({ width: 1280, height: 681 });
    await d.settle(120);
    const added = await page.evaluate(() => {
      const body = document.querySelector(".il-card-body");
      const last = [...body.children].filter((el) => el.getBoundingClientRect().height > 0).at(-1);
      const room = Math.max(0, Math.round(body.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom));
      const pad = document.createElement("div");
      pad.id = "owl-sweep-control";
      pad.style.cssText = `height:${room + 40}px;flex:none`;
      body.appendChild(pad);
      return room + 40;
    });
    await d.settle(120);
    const control = await railState(page);
    t.ok(control.overflow > 0, `control: ${added} px added to the rail at 1280x681, 40 px more than its room, is reported as overflow`, `overflow ${control.overflow} px`);
    await page.evaluate(() => document.getElementById("owl-sweep-control")?.remove());
    t.note("cells", cells);
    t.note("mostOverflow", worst);
  });
}

// ── Full playthroughs ─────────────────────────────────────────────────────────

const PLAYS = [
  { id: "1280x640", width: 1280, height: 640 },
  { id: "1280x640-reduced", width: 1280, height: 640, reduced: true },
  { id: "1280x640-forced", width: 1280, height: 640, forced: true },
  { id: "1280x640-forced-reduced", width: 1280, height: 640, reduced: true, forced: true },
  { id: "1280x640-forced-dark", width: 1280, height: 640, forced: true, scheme: "dark" },
  { id: "1280x640-forced-dark-reduced", width: 1280, height: 640, reduced: true, forced: true, scheme: "dark" },
  { id: "1280x800-forced", width: 1280, height: 800, forced: true },
  { id: "1280x800-forced-dark", width: 1280, height: 800, forced: true, scheme: "dark" },
  { id: "1024x768", width: 1024, height: 768 },
  { id: "1101x790", width: 1101, height: 790 },
  { id: "1101x700", width: 1101, height: 700 },
  { id: "1101x700-forced", width: 1101, height: 700, forced: true },
  { id: "1180x700", width: 1180, height: 700 },
  { id: "1280x720", width: 1280, height: 720 },
  { id: "1366x768", width: 1366, height: 768 },
  { id: "1280x800", width: 1280, height: 800 },
  { id: "1440x900", width: 1440, height: 900 },
];

for (const play of PLAYS) {
  gate(`play-${play.id}`, { ...play, timeout: 540000 }, async ({ t, d, page, shot }) => {
    const sizes = {};
    const measured = {};
    const stop = async (name, n) => {
      await d.settle(play.reduced ? 60 : 420);
      const s = await d.snap();
      t.eq([s.progress, s.heading, s.h1], [SCREEN_OF(n), SCREEN_OF(n), [L("l3.meta.title")]], `${name}: progress line, heading and one h1`);
      railChecks(t, await railState(page), name);
      auditChecks(t, await copyAudit(page), name);
      const g = await geoProbe(page);
      geoChecks(t, g, name, { forced: !!play.forced, ended: s.ended });
      capsuleCheck(t, s, name);
      sizes[name] = { scale: g.scale, minBig: g.minBig, minSmall: g.minSmall, minGap: g.minGap, minLabel: g.minLabel.px };
      await shot(name);
      // Forced colours: every flat edge, rim, dome outline and ray on this stop, measured on the screenshot.
      if (play.forced) measured[name] = await forcedContrast(t, page, name, { scheme: play.scheme ?? "light", expect: ["flat edge, bench", "rim outline, bench", "dome outline, bench", ...(s.lit ? ["ray, bench, lit"] : [])] });
      return s;
    };
    await stop("s1-start", 1);
    await d.flipBulb();
    await d.sw();
    await stop("s1-done", 1);
    await d.primary();
    await d.waitScreen("s2");
    await stop("s2-predict", 2);
    await d.pick("predict", 0);
    await d.primary();
    await stop("s2-why", 2);
    await d.pick("why", 0);
    await d.primary();
    await stop("s2-test", 2);
    await d.flip();
    await stop("s2-test-reversed", 2);
    await d.flip();
    await d.primary();
    await stop("s2-explain", 2);
    await d.poke('[data-reconcile="0"]');
    await stop("s2-explained", 2);
    await d.poke(".il-depth-toggle");
    await stop("s2-depth", 2);
    await d.primary();
    await d.waitScreen("s3");
    await stop("s3-start", 3);
    for (const id of ["long", "short", "flat"]) await d.clue(id);
    await stop("s3-clues", 3);
    await d.flip();
    await stop("s3-done", 3);
    await d.poke(".il-depth-toggle");
    await stop("s3-depth", 3);
    await d.primary();
    await d.waitScreen("s4");
    await stop("s4-start", 4);
    await d.profCheck();
    await stop("s4-repair", 4);
    await d.clip("minus");
    await stop("s4-clip-open", 4);
    await d.sw();
    await stop("s4-switch-off", 4);
    await d.sw();
    await d.clip("minus");
    await d.flip();
    await stop("s4-fixed", 4);
    await d.force(TOUR[0][1]);
    await d.primary();
    await d.waitScreen("s5");
    let s = await stop("s5-entry", 5);
    noCue(t, s, "s5-entry");
    await d.act("hint");
    await stop("s5-hint1", 5);
    await d.act("hint");
    await stop("s5-hint2", 5);
    await d.sw();
    s = await stop("s5-hint2-switched-on", 5);
    await d.solve();
    s = await stop("s5-marker1-lit", 5);
    t.eq([s.markerDone, s.results, s.nextMarker], [MARKER_DONE(1), [], L("l3.s5.nextMarkerBtn")], "marker 1 lit: the way on, no XP");
    await d.act("next-marker");
    await d.settle(80);
    s = await stop("s5-marker2", 5);
    noCue(t, s, "s5-marker2");
    await d.solve();
    s = await stop("s5-marker2-lit", 5);
    t.eq([s.markerDone, s.results, s.nextMarker], [MARKER_DONE(2), [], L("l3.s5.nextMarkerBtn")], "marker 2 lit: the way on, no XP");
    await d.act("next-marker");
    await d.settle(80);
    s = await stop("s5-marker3", 5);
    noCue(t, s, "s5-marker3");
    await d.solve();
    s = await stop("s5-solved-assisted", 5);
    t.eq([s.solved?.outcome, s.results], ["assisted", [L("l3.s5.xpAssisted")]], "playthrough with hints: assisted, +25");
    // The other two sets: six more benches, so every rotation is on screen with both clip sides and LED ways. The
    // second set is lit clean (+30), so the third is dealt as practice.
    const seen = new Set();
    for (let i = 1; i < TOUR.length; i += 1) {
      await d.dealTour(i, { mastered: i === 2 });
      for (let n = 1; n <= MARKERS; n += 1) {
        const variant = (await dealtAs(t, d, `s5 ${TOUR[i][0]} marker ${n}`, SETS[TOUR[i][0]][n - 1], TOUR[i][1][n - 1])).id;
        seen.add(variant);
        s = await stop(`s5-${variant}`, 5);
        noCue(t, s, `s5-${variant}`);
        await d.solve();
        s = await stop(`s5-${variant}-lit`, 5);
        if (n < MARKERS) {
          await d.act("next-marker");
          await d.settle(80);
        }
      }
    }
    t.eq(seen.size, 6, `six more marker benches shown (${[...seen].join(", ")})`);
    await d.act("restart");
    s = await stop("s1-after-replay", 1);
    t.eq([s.screen, s.pills.led?.text], ["s1", L("l3.s1.ledStatusOff")], "Replay from start returns to Screen 1 with the tester off");
    t.note("sizes", sizes);
    if (play.forced) t.note("contrast", measured);
  });
}

// ── Review holds at ba2b7be: keyboard focus on the LED, labels, rings, zoom, forced-colour marks, safety bridge ──

const PALETTES = [
  { id: "normal", forced: false },
  { id: "forced-light", forced: true, scheme: "light" },
  { id: "forced-dark", forced: true, scheme: "dark" },
];

/**
 * The bench as drawn, in CSS px: the LED's button and the cradle that is its outline and focus mark, every label box,
 * every solid thing a label must keep off (holder, switch housing, tester card, controls, raised jaws, insets), every
 * wire as points along its centre line with its widest stroke, every ring with its line and backing, and the system
 * colours. Geometry only; the gates decide what passes.
 */
function benchProbe(page) {
  return page.evaluate(() => {
    const shown = (c) => !!c && c !== "rgba(0, 0, 0, 0)" && c !== "transparent" && c !== "none";
    const num = (el, a) => parseFloat(el.getAttribute(a));
    const pt = (m, x, y) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f];
    const rectOf = (el) => {
      const r = el.getBoundingClientRect();
      return [r.left, r.top, r.right, r.bottom];
    };
    /** A rect in the art, as a screen box with its corner radius (parts turn by quarter turns only). */
    const artBox = (el) => {
      const m = el.getScreenCTM();
      const k = Math.hypot(m.a, m.b);
      const a = pt(m, num(el, "x"), num(el, "y"));
      const b = pt(m, num(el, "x") + num(el, "width"), num(el, "y") + num(el, "height"));
      return { k, box: [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])], rad: (num(el, "rx") || 0) * k };
    };
    const strokeOf = (el) => {
      const cs = getComputedStyle(el);
      const m = el.getScreenCTM();
      const k = Math.hypot(m.a, m.b);
      return { stroke: shown(cs.stroke) ? cs.stroke : "none", w: shown(cs.stroke) ? parseFloat(cs.strokeWidth) * (cs.vectorEffect === "non-scaling-stroke" ? 1 : k) : 0, dash: cs.strokeDasharray };
    };
    const root = document.querySelector(".owl-root");
    const sys = Object.fromEntries(
      [["Canvas", "Canvas"], ["CanvasText", "CanvasText"], ["Highlight", "Highlight"], ["ButtonText", "ButtonText"], ["GrayText", "GrayText"], ["LinkText", "LinkText"], ["focus", "var(--il-focus)"]].map(([name, value]) => {
        const probe = document.createElement("span");
        probe.style.color = value;
        probe.style.forcedColorAdjust = name === "focus" ? "none" : "auto";
        root.appendChild(probe);
        const c = getComputedStyle(probe).color;
        probe.remove();
        return [name, c];
      }),
    );
    const stageEl = document.querySelector(".il-stage");
    const scale = Number(stageEl?.dataset.scale);
    const hit = document.querySelector(".il-stage .owl-hit-led");
    const cradleEl = document.querySelector("svg.il-art .owl-loop .owl-cradle");
    let cradle = null;
    if (cradleEl) {
      const cs = getComputedStyle(cradleEl);
      const a = artBox(cradleEl);
      cradle = { box: a.box, rad: a.rad, fill: cs.fill, control: cradleEl.dataset.control ?? null, ...strokeOf(cradleEl) };
    }
    let led = null;
    if (hit) {
      const cs = getComputedStyle(hit);
      led = { focused: document.activeElement === hit && hit.matches(":focus-visible"), disabled: hit.getAttribute("aria-disabled") === "true", box: [cs.outlineStyle !== "none" && parseFloat(cs.outlineWidth) > 0 && shown(cs.outlineColor), cs.borderTopStyle !== "none" && parseFloat(cs.borderTopWidth) > 0 && shown(cs.borderTopColor), cs.boxShadow], rect: rectOf(hit) };
    }
    const labels = [...document.querySelectorAll("svg.il-art .il-callout > rect")].map((el) => ({ name: el.parentNode.textContent.trim().slice(0, 28), box: rectOf(el) }));
    const solids = [];
    const add = (sel, name) => {
      for (const el of document.querySelectorAll(sel)) solids.push({ name: typeof name === "function" ? name(el) : name, box: rectOf(el) });
    };
    add("svg.il-art .owl-holder > rect:first-child", "holder");
    add("svg.il-art .owl-housing", "switch housing");
    add("svg.il-art .owl-loop .owl-card .owl-board", "tester card");
    add(".il-stage .il-hit, .il-stage .owl-stage-btn", (el) => `control ${el.dataset.clip ? `${el.dataset.clip} clip` : (el.dataset.control ?? el.dataset.clue ?? "hit")}`);
    add(".il-stage .il-hit-jaw", "raised jaw");
    add(".owl-doorway > rect, .owl-teaser > svg, .owl-underside > rect", (el) => el.parentNode.getAttribute("class").split(" ")[0]);
    const wires = [];
    let wireStroke = 0;
    for (const g of document.querySelectorAll("svg.il-art .il5-wire")) {
      const paths = [...g.querySelectorAll("path")].filter((p) => shown(getComputedStyle(p).stroke));
      if (!paths.length) continue;
      const m = paths[0].getScreenCTM();
      const k = Math.hypot(m.a, m.b);
      const units = Math.max(...paths.map((p) => parseFloat(getComputedStyle(p).strokeWidth)));
      wireStroke = Math.max(wireStroke, units);
      const pts = [];
      for (const p of paths.slice(0, 1)) {
        const len = p.getTotalLength();
        for (let s = 0; s <= len; s += 1.5) {
          const q = p.getPointAtLength(s);
          pts.push(pt(m, q.x, q.y));
        }
        const q = p.getPointAtLength(len);
        pts.push(pt(m, q.x, q.y));
      }
      wires.push({ side: g.dataset.side, w: units * k, pts });
    }
    const rings = [];
    for (const g of document.querySelectorAll("svg.il-art .owl-ring")) {
      const lineEl = g.querySelector(".owl-ring-line");
      const backEl = g.querySelector(".owl-ring-back");
      const m = lineEl.getScreenCTM();
      const k = Math.hypot(m.a, m.b);
      const base = { name: `${g.dataset.ring} ring on ${g.dataset.part}`, kind: g.dataset.ring, part: g.dataset.part, line: strokeOf(lineEl), back: backEl ? strokeOf(backEl) : null };
      if (lineEl.tagName === "rect") {
        const f = artBox(lineEl);
        rings.push({ ...base, shape: "frame", box: f.box, rad: f.rad });
      } else {
        const [cx, cy] = pt(m, num(lineEl, "cx"), num(lineEl, "cy"));
        rings.push({ ...base, shape: "circle", cx, cy, r: num(lineEl, "r") * k });
      }
    }
    const sweepEl = document.querySelector("svg.il-art .owl-sweep");
    const sweep = sweepEl ? { back: strokeOf(sweepEl.querySelector(".owl-sweep-back")), line: strokeOf(sweepEl.querySelector(".owl-sweep-line")) } : null;
    const se = document.scrollingElement;
    return { scale, sys, led, cradle, labels, solids, wires, wireStroke, rings, sweep, stage: stageEl ? rectOf(stageEl) : null, hScroll: Math.max(0, se.scrollWidth - innerWidth), view: [innerWidth, innerHeight] };
  });
}

const rectGap = (a, b) => Math.max(Math.max(a[0], b[0]) - Math.min(a[2], b[2]), Math.max(a[1], b[1]) - Math.min(a[3], b[3]));
const pointGap = (a, p) => Math.hypot(Math.max(a[0] - p[0], 0, p[0] - a[2]), Math.max(a[1] - p[1], 0, p[1] - a[3]));
const MIN_LABEL_CLEAR_PX = 1;

/** Clear space between every label box and everything it must keep off, in CSS px (negative: they touch). A wire
 * is its full stroke; a ring is its line with its backing. */
function labelGaps(b) {
  const out = [];
  b.labels.forEach((l, i) => {
    const push = (obstacle, gap) => out.push({ label: l.name, obstacle, gap: +gap.toFixed(2) });
    for (const o of b.solids) push(o.name, rectGap(l.box, o.box));
    b.labels.forEach((o, j) => {
      if (j > i) push(`label "${o.name}"`, rectGap(l.box, o.box));
    });
    for (const w of b.wires) {
      let least = Infinity;
      for (const p of w.pts) least = Math.min(least, pointGap(l.box, p) - w.w / 2);
      push(`${w.side} wire`, least);
    }
    for (const r of b.rings) {
      const w = Math.max(r.line.w, r.back?.w ?? 0);
      if (r.shape === "frame") {
        push(r.name, rectGap(l.box, [r.box[0] - w / 2, r.box[1] - w / 2, r.box[2] + w / 2, r.box[3] + w / 2]));
        continue;
      }
      const near = pointGap(l.box, [r.cx, r.cy]);
      const far = Math.max(...[[0, 1], [2, 1], [0, 3], [2, 3]].map(([x, y]) => Math.hypot(l.box[x] - r.cx, l.box[y] - r.cy)));
      if (near >= r.r + w / 2) push(r.name, near - r.r - w / 2);
      else if (far <= r.r - w / 2) push(r.name, r.r - w / 2 - far);
      else push(r.name, -Math.min(r.r + w / 2 - near, far - (r.r - w / 2)));
    }
  });
  return out;
}

function labelChecks(t, b, at, { forced, min = 3 } = {}) {
  const gaps = labelGaps(b);
  t.ok(b.labels.length >= min, `${at}: at least ${min} labels on the stage`, b.labels.map((l) => l.name).join(" | "));
  t.ok(b.wireStroke >= (forced ? 17.9 : 15.9), `${at}: wires measured at their full stroke (${forced ? 18 : 16} units)`, String(b.wireStroke));
  t.none(
    gaps.filter((g) => g.gap < MIN_LABEL_CLEAR_PX).map((g) => `"${g.label}" x ${g.obstacle} ${g.gap} px`),
    `${at}: every label keeps ${MIN_LABEL_CLEAR_PX} px from every wire's full stroke, the holder, the switch housing, the tester card, every ring, control, raised jaw, inset and other label (${gaps.length} pairs, scale ${b.scale})`,
  );
  return gaps;
}

/** A CSS colour as it lands on the screenshot: one with alpha (Chromium's emulated Highlight is 80% opaque) is
 * mixed with the surface under it. */
const paintedOn = (css, under) => {
  const v = (css.match(/\d+(\.\d+)?/g) ?? []).map(Number);
  const a = v.length > 3 ? v[3] : 1;
  return [0, 1, 2].map((i) => Math.round(v[i] * a + under[i] * (1 - a)));
};
const rgbDist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
/** The pixel of the 3 x 3 round a point that is nearest a colour. */
const nearestPixel = (png, p, color) => {
  let best = null;
  for (let dx = -1; dx <= 1; dx += 1)
    for (let dy = -1; dy <= 1; dy += 1) {
      const c = png.pixel(Math.round(p[0]) + dx, Math.round(p[1]) + dy);
      if (!best || rgbDist(c, color) < rgbDist(best, color)) best = c;
    }
  return best;
};
const median = (list) => (list.length ? [...list].sort((x, y) => x - y)[Math.floor(list.length / 2)] : 0);

/** Points along the straight sides of a rounded frame, each with its outward normal. */
function frameSamples(box, rad) {
  const [l, t, r, b] = box;
  const m = Math.min(rad, (r - l) / 2, (b - t) / 2) + 2;
  const sides = { top: [], right: [], bottom: [], left: [] };
  for (let x = l + m; x <= r - m; x += 1) {
    sides.top.push({ p: [x, t], n: [0, -1] });
    sides.bottom.push({ p: [x, b], n: [0, 1] });
  }
  for (let y = t + m; y <= b - m; y += 1) {
    sides.left.push({ p: [l, y], n: [-1, 0] });
    sides.right.push({ p: [r, y], n: [1, 0] });
  }
  return sides;
}

/** Where the pixel of the 3 x 3 round a point that is nearest a colour lies. */
const nearestAt = (png, p, color) => {
  let best = null;
  for (let dx = -1; dx <= 1; dx += 1)
    for (let dy = -1; dy <= 1; dy += 1) {
      const x = Math.round(p[0]) + dx;
      const y = Math.round(p[1]) + dy;
      const c = png.pixel(x, y);
      if (!best || rgbDist(c, color) < rgbDist(best.c, color)) best = { c, x, y };
    }
  return best;
};
/** What lies beside a stroke: walking from a pixel of the stroke along a normal, the first pixel that is neither the
 * stroke's colour nor its anti-aliased edge. An edge pixel is a blend of its two neighbours, so its luminance lies
 * between theirs; a pixel that matches the one after it, or is lighter or darker than both neighbours (a 1 px gap),
 * is what lies beside the stroke. The walk is as short as the stroke is wide plus 3 px, so a ring that touches the
 * stroke is what is measured. */
const besideStroke = (png, at, n, color, w) => {
  const reach = Math.ceil(w / 2) + 3;
  const px = (k) => png.pixel(Math.round(at.x + n[0] * k), Math.round(at.y + n[1] * k));
  let q = null;
  for (let k = 1; k <= reach; k += 1) {
    q = px(k);
    if (rgbDist(q, color) <= 40) continue;
    const next = px(k + 1);
    if (rgbDist(q, next) <= 16) return q;
    const [l0, l1, l2] = [luminance(px(k - 1)), luminance(q), luminance(next)];
    if ((l1 > l0 && l1 > l2) || (l1 < l0 && l1 < l2)) return q;
  }
  return q;
};

/** The LED's focus mark on the screenshot: how much of each side of the cradle's frame is drawn in the focus colour,
 * and that colour against what lies beside the stroke inside and outside (see besideStroke). */
function focusPixels(png, cradle, color) {
  const sides = frameSamples(cradle.box, cradle.rad);
  const drawn = {};
  const inside = [];
  const outside = [];
  let on = 0;
  let all = 0;
  for (const [side, list] of Object.entries(sides)) {
    let hit = 0;
    for (const { p, n } of list) {
      const at = nearestAt(png, p, color);
      all += 1;
      if (rgbDist(at.c, color) > 40) continue;
      hit += 1;
      on += 1;
      outside.push(contrast(at.c, besideStroke(png, at, n, color, cradle.w)));
      inside.push(contrast(at.c, besideStroke(png, at, [-n[0], -n[1]], color, cradle.w)));
    }
    drawn[side] = list.length ? +(hit / list.length).toFixed(2) : 0;
  }
  const share = (list) => (list.length ? +(list.filter((v) => v >= MIN_CONTRAST).length / list.length).toFixed(2) : 0);
  return { drawn, total: all ? +(on / all).toFixed(2) : 0, inside: { median: +median(inside).toFixed(2), share: share(inside) }, outside: { median: +median(outside).toFixed(2), share: share(outside) } };
}

/** A ring on the screenshot: how much of its line is drawn in its colour, that colour against what lies beside the
 * line inside and outside (see besideStroke), and how white the band is where the backing would be. */
function ringPixels(png, r) {
  const color = rgbOf(r.line.stroke);
  const samples = [];
  if (r.shape === "circle") for (let a = 0; a < 360; a += 3) samples.push({ p: [r.cx + r.r * Math.cos((a * Math.PI) / 180), r.cy + r.r * Math.sin((a * Math.PI) / 180)], n: [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)] });
  else samples.push(...Object.values(frameSamples(r.box, r.rad)).flat());
  const sidesOk = [];
  let on = 0;
  let white = 0;
  for (const { p, n } of samples) {
    const at = nearestAt(png, p, color);
    if (rgbDist(at.c, color) > 45) continue;
    on += 1;
    const a = besideStroke(png, at, n, color, r.line.w);
    const b = besideStroke(png, at, [-n[0], -n[1]], color, r.line.w);
    if (Math.min(...a) > 215) white += 1;
    if (Math.min(...b) > 215) white += 1;
    sidesOk.push(contrast(at.c, a) >= MIN_CONTRAST && contrast(at.c, b) >= MIN_CONTRAST);
  }
  return { drawn: +(on / samples.length).toFixed(2), clear: sidesOk.length ? +(sidesOk.filter(Boolean).length / sidesOk.length).toFixed(2) : 0, whiteBeside: on ? +(white / (2 * on)).toFixed(2) : 0, color: hex(color) };
}

// Keyboard focus on the LED is visible on every bench it can land on (Astra e6287, Neon finding 1): Screen 4 locked,
// live and lit by Enter; Screen 5 live, lit and locked, solved and skipped. The mark is the cradle: the focus colour,
// 3 px, solid, different from the cradle unfocused; the button draws no box of its own; and on the screenshot the
// frame is drawn in that colour on all four sides with 3:1 against what lies beside it.
const FOCUS_SIZES = [[1101, 700], [1280, 640], [960, 681]];
for (const mode of PALETTES) {
  gate(`focus-led-${mode.id}`, { width: 1280, height: 640, reduced: true, forced: mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", timeout: 420000 }, async ({ t, d, page, shot }) => {
    const seen = {};
    const look = async (where, { keep = false } = {}) => {
      let before = null;
      if (!keep) {
        await page.evaluate(() => document.activeElement?.blur());
        await d.settle(80);
        before = await benchProbe(page);
        t.ok(before.led && before.cradle, `${where}: the LED is a control on this bench, standing in its cradle`);
        if (!before.led) return;
        t.eq(before.led.focused, false, `${where}: not focused yet`);
        t.ok(await d.tabTo(".il-stage .owl-hit-led"), `${where}: Tab reaches the LED`);
      }
      for (const [width, height] of FOCUS_SIZES) {
        await page.setViewportSize({ width, height });
        await d.settle(160);
        const b = await benchProbe(page);
        const at = `${where}, LED focused at ${width}x${height}`;
        const want = mode.forced ? b.sys.Highlight : b.sys.focus;
        t.eq([b.led?.focused, b.cradle?.stroke, b.cradle?.w, b.cradle?.dash], [true, want, 3, "none"], `${at}: the cradle is the focus mark: ${mode.forced ? "Highlight" : "the focus colour"}, 3 px, solid`);
        if (before) t.ok(before.cradle.stroke !== b.cradle.stroke && before.cradle.w < b.cradle.w, `${at}: the mark differs from the cradle unfocused in colour and width`, `${before.cradle.stroke} ${before.cradle.w} px`);
        t.eq(b.led.box, [false, false, "none"], `${at}: the button draws no outline, border or shadow of its own across the dome`);
        t.ok(b.cradle.box[0] >= b.stage[0] && b.cradle.box[1] >= b.stage[1] && b.cradle.box[2] <= b.stage[2] && b.cradle.box[3] <= b.stage[3] && b.cradle.box[3] <= height, `${at}: the mark is inside the stage and the window`);
        // In forced colours the cradle and the card under its stroke are both Canvas.
        const px = focusPixels(decodePng(await page.screenshot()), b.cradle, paintedOn(want, rgbOf(mode.forced ? b.sys.Canvas : "rgb(229, 223, 209)")));
        t.ok(Object.values(px.drawn).every((v) => v >= 0.55) && px.total >= 0.8, `${at}: all four sides of the frame are drawn in the focus colour on the screenshot (legs and rays cross it)`, JSON.stringify(px));
        t.ok(px.inside.share >= 0.7 && px.outside.share >= 0.7 && px.inside.median >= MIN_CONTRAST && px.outside.median >= MIN_CONTRAST, `${at}: the focus colour reads at least ${MIN_CONTRAST}:1 against what lies inside and outside the frame`, JSON.stringify(px));
        const key = `${where} ${width}x${height}`;
        seen[key] = { ...px, rings: b.rings.map((r) => r.name) };
        if ((mode.id === "forced-light" && width === 1101) || (mode.id === "forced-dark" && width === 1280) || (mode.id === "normal" && width === 960)) await shot(`${where.replace(/[^a-z0-9]+/gi, "-")}-${width}x${height}`);
      }
      await page.setViewportSize({ width: 1280, height: 640 });
      await d.settle(160);
    };
    await d.toS4();
    await look("s4 locked before the check");
    await d.profCheck();
    await look("s4 repair, live, with the guide ring");
    // Enter on the focused LED turns it and lights the bench: the mark is still there.
    await page.keyboard.press("Enter");
    await d.settle(200);
    let s = await d.snap();
    t.eq(s.lit, true, "s4: Enter on the LED lights the bench");
    const stayed = (await benchProbe(page)).led?.focused === true;
    t.note("s4FocusStaysOnTheLedAfterEnter", stayed);
    await look("s4 lit by Enter", { keep: stayed });
    if (stayed) await look("s4 lit, focus returning to the LED");
    await d.primary();
    await d.waitScreen("s5");
    await d.settle(80);
    await look("s5 marker 1, live");
    await d.solve();
    await look("s5 marker 1 lit, locked");
    await d.act("next-marker");
    await d.solve();
    await look("s5 marker 2 lit, locked");
    await d.act("next-marker");
    await d.solve();
    s = await d.snap();
    t.eq([s.ended, !!s.solved], [true, true], "s5: the set is solved");
    await look("s5 solved");
    await d.reload();
    await d.toS5();
    await d.act("skip");
    s = await d.snap();
    t.eq(s.results, [L("l3.s5.xpSkipped")], "s5: skipped");
    await look("s5 skipped");
    t.note("focusPixels", seen);
  });
}

// Labels in the browser (Neon finding 3, Fable e6318): at the four smallest desktop stages, on Screen 2, Screen 4 and
// every Screen 5 turn, with every ring the lesson can draw, no label box touches a wire's full stroke, the holder,
// the switch housing, the tester card, a ring, a control (the worded Flip button included), a jaw or another label.
const LABEL_SIZES = [[960, 681], [1024, 768], [1101, 700], [1280, 640]];
/** The walk both the label and the ring gates take: every bench state that puts a ring on the stage, and the plain ones. */
async function benchWalk(d, look) {
  await d.toS2();
  await d.toS2Test();
  if (!(await d.snap()).sw) await d.sw();
  await look("s2 test, forward lit", { rings: [] });
  await d.flip();
  await look("s2 test, reversed dark", { rings: [] });
  await d.flip();
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  await d.primary();
  await d.waitScreen("s3");
  await d.passS3();
  await look("s4 before the check", { rings: [] });
  await d.act("prof-trace");
  await look("s4 Professor step 1", { rings: ["prof ring on switch", "prof ring on plusClip", "prof ring on minusClip"] });
  await d.act("prof-trace");
  await look("s4 repair", { rings: ["guide ring on led"] });
  await d.clip("plus");
  await d.clip("minus");
  await d.sw();
  await look("s4 everything wrong", { rings: ["guide ring on led", "guide ring on switch", "guide ring on plusClip", "guide ring on minusClip"] });
  await d.clip("plus");
  await d.clip("minus");
  await d.sw();
  await d.flip();
  await look("s4 solved", { rings: [] });
  const setups = setSetups("RFR", ["minus", "plus", "minus"]);
  await d.force(setups);
  await d.primary();
  await d.waitScreen("s5");
  for (let n = 1; n <= MARKERS; n += 1) {
    const m = setups[n - 1];
    const other = m.open === "plus" ? "minus" : "plus";
    const where = `s5 marker ${n} (plus on the ${SETS[SET_IDS[0]][n - 1]})`;
    await look(`${where} dealt`, { rings: [] });
    await d.act("hint");
    await look(`${where} hint 1`, { rings: ["hint ring on batteryPlus", "hint ring on led"] });
    await d.act("hint");
    await d.clip(other);
    await look(`${where} hint 2, both clips open`, { rings: [...(m.led === "reversed" ? ["hint ring on led"] : []), "hint ring on plusClip", "hint ring on minusClip"] });
    await d.clip(other);
    await d.clip(m.open);
    if (m.led === "reversed") await d.flip();
    await look(`${where} hint 2, ready for the test`, { rings: ["hint ring on switch"] });
    await d.sw();
    await look(`${where} lit`, { rings: [] });
    if (n < MARKERS) await d.act("next-marker");
  }
}

// Keyboard focus against the rings (Neon e6538, Darren e6544, Astra e6535): with a ring round the switch or a clip,
// the control's focus outline, corners included, stays inside the ring's line and its backing by 1 px or more in
// every direction, and the outline is drawn whole, at 960x540, 1024x512, 640x360, 1280x640 and 1440x900.
const FOCUS_RING_SIZES = [[960, 540], [1024, 512], [640, 360], [1280, 640], [1440, 900]];
const FOCUS_RING_CONTROL = { switch: '[data-control="switch"]', plusClip: '[data-clip="plus"]', minusClip: '[data-clip="minus"]' };
for (const mode of PALETTES) {
  gate(`focus-rings-${mode.id}`, { width: 1280, height: 640, reduced: true, forced: mode.forced, scheme: mode.scheme ?? "light", timeout: 600000 }, async ({ t, d, page, shot }) => {
    const least = {};
    const seen = new Set();
    await benchWalk(d, async (where, { rings }) => {
      const parts = rings.map((r) => r.split(" ").at(-1)).filter((part) => FOCUS_RING_CONTROL[part]);
      if (!parts.length) return;
      for (const [width, height] of FOCUS_RING_SIZES) {
        await page.setViewportSize({ width, height });
        await d.settle(140);
        for (const part of parts) {
          const at = `${where}, ${part} at ${width}x${height}`;
          const m = await page.evaluate(
            ([part, sel]) => {
              const el = document.querySelector(sel);
              const ring = document.querySelector(`.owl-ring[data-part="${part}"]`);
              if (!el || !ring) return null;
              el.scrollIntoView({ block: "center" });
              el.focus({ preventScroll: true, focusVisible: true });
              const cs = getComputedStyle(el);
              const r = el.getBoundingClientRect();
              const px = (v, side) => (v.endsWith("%") ? (side * parseFloat(v)) / 100 : parseFloat(v));
              const rad = Math.min(px(cs.borderTopLeftRadius, Math.min(r.width, r.height)), Math.min(r.width, r.height) / 2);
              const grow = parseFloat(cs.outlineOffset) + parseFloat(cs.outlineWidth);
              const line = ring.querySelector(".owl-ring-line");
              const back = ring.querySelector(".owl-ring-back");
              const k = line.getScreenCTM().a;
              const c = line.getScreenCTM();
              const cx = c.a * line.cx.baseVal.value + c.c * line.cy.baseVal.value + c.e;
              const cy = c.b * line.cx.baseVal.value + c.d * line.cy.baseVal.value + c.f;
              const radius = Math.hypot(c.a, c.b) * line.r.baseVal.value;
              const scale = Math.hypot(c.a, c.b);
              const w = (e) => parseFloat(getComputedStyle(e).strokeWidth) * (getComputedStyle(e).vectorEffect === "non-scaling-stroke" ? 1 : scale);
              // The outline's farthest point from the ring's centre: its four corner arcs.
              const hx = r.width / 2 + grow;
              const hy = r.height / 2 + grow;
              const R = rad > 0 ? rad + grow : 0;
              const mx = r.left + r.width / 2;
              const my = r.top + r.height / 2;
              let reach = 0;
              for (const sx of [-1, 1]) for (const sy of [-1, 1]) reach = Math.max(reach, Math.hypot(mx + sx * (hx - R) - cx, my + sy * (hy - R) - cy) + R);
              return {
                focused: document.activeElement === el && el.matches(":focus-visible"),
                box: [r.left, r.top, r.right, r.bottom],
                rad,
                outline: { color: cs.outlineColor, w: parseFloat(cs.outlineWidth), offset: parseFloat(cs.outlineOffset), style: cs.outlineStyle },
                reach: +reach.toFixed(2),
                ring: { radius: +radius.toFixed(2), line: +w(line).toFixed(2), back: +w(back).toFixed(2), k },
                canvas: (() => { const e = document.createElement("span"); e.style.color = "Canvas"; document.body.append(e); const v = getComputedStyle(e).color; e.remove(); return v; })(),
              };
            },
            [part, FOCUS_RING_CONTROL[part]],
          );
          t.ok(!!m && m.focused, `${at}: the control takes keyboard focus beside its ring`, JSON.stringify(m && m.focused));
          if (!m) continue;
          await d.settle(60);
          const toLine = +(m.ring.radius - m.ring.line / 2 - m.reach).toFixed(2);
          const toBack = +(m.ring.radius - m.ring.back / 2 - m.reach).toFixed(2);
          t.ok(toLine >= 1 && toBack >= 1, `${at}: the focus outline, corners included, is 1 px or more inside the ring's line and its backing`, `line ${toLine} px, backing ${toBack} px (outline reaches ${m.reach} px, ring radius ${m.ring.radius} px, line ${m.ring.line} px, backing ${m.ring.back} px)`);
          const png = decodePng(await page.screenshot());
          const by = m.outline.offset + m.outline.w / 2;
          const want = mode.forced ? paintedOn(m.outline.color, rgbOf(m.canvas)) : rgbOf(m.outline.color);
          const px = focusPixels(png, { box: [m.box[0] - by, m.box[1] - by, m.box[2] + by, m.box[3] + by], rad: m.rad + by, w: m.outline.w }, want);
          t.ok(Object.values(px.drawn).every((v) => v >= 0.7) && px.outside.share >= 0.7 && px.outside.median >= MIN_CONTRAST, `${at}: on the screenshot the focus outline is drawn on all four sides and reads ${MIN_CONTRAST}:1 against what lies outside it`, JSON.stringify(px));
          const key = `${part} ${width}x${height}`;
          if (!least[key] || toBack < least[key].backing) least[key] = { line: toLine, backing: toBack, where };
          seen.add(part);
          if (width === 960 && !least[`shot ${part} ${where.slice(0, 2)}`]) {
            least[`shot ${part} ${where.slice(0, 2)}`] = { backing: -Infinity };
            await shot(`${where}-${part}-960x540`.replace(/[^a-z0-9]+/gi, "-"));
          }
          await page.evaluate(() => document.activeElement?.blur());
        }
      }
      await page.setViewportSize({ width: 1280, height: 640 });
      await d.settle(120);
    });
    t.eq([...seen].sort(), ["minusClip", "plusClip", "switch"], "the switch and both clips were focused beside a ring");
    t.note("leastClearancePx", Object.fromEntries(Object.entries(least).filter(([k]) => !k.startsWith("shot"))));
  });
}

// The rocker in forced colours (Neon e6538, Darren e6544): on all five screens, live, locked, lit and with the pointer
// over it, both paddles are system colours with a text-colour edge that reads on Canvas, they differ from each other,
// and they lie inside the switch's border; Screen 3's switch takes no input and keeps a text-colour frame.
for (const scheme of ["light", "dark"]) {
  gate(`rocker-forced-${scheme}`, { width: 1280, height: 800, forced: true, reduced: true, scheme, timeout: 420000 }, async ({ t, d, page, shot }) => {
    const probe = () =>
      page.evaluate(() => {
        const sys = (name) => { const el = document.createElement("span"); el.style.color = name; document.body.append(el); const v = getComputedStyle(el).color; el.remove(); return v; };
        const box = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom]; };
        const buttons = [...document.querySelectorAll(".il-stage .il-hit-switch")].map((e) => ({ box: box(e), border: parseFloat(getComputedStyle(e).borderTopWidth), color: getComputedStyle(e).borderTopColor, id: e.dataset.control }));
        return {
          sys: { Canvas: sys("Canvas"), CanvasText: sys("CanvasText") },
          housings: [...document.querySelectorAll(".il-stage .owl-housing")].map((h) => ({ box: box(h), fill: getComputedStyle(h).fill, stroke: getComputedStyle(h).stroke })),
          rockers: [...document.querySelectorAll(".il-stage .il5-rocker")].map((g) => {
            const [bezel, left, right] = g.querySelectorAll(":scope > rect");
            const paddle = (e) => ({ box: box(e), fill: getComputedStyle(e).fill, stroke: getComputedStyle(e).stroke, w: parseFloat(getComputedStyle(e).strokeWidth) });
            const b = box(bezel);
            const mid = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
            const button = buttons.find((u) => mid[0] > u.box[0] && mid[0] < u.box[2] && mid[1] > u.box[1] && mid[1] < u.box[3]) ?? null;
            return { bezel: { box: b, fill: getComputedStyle(bezel).fill }, left: paddle(left), right: paddle(right), button, glyphs: [getComputedStyle(g.querySelector("circle")).stroke, getComputedStyle(g.querySelector("line")).stroke] };
          }),
        };
      });
    let rockers = 0;
    const look = async (where, { count, buttons }) => {
      for (const [width, height] of [[1280, 800], [1440, 900], [960, 681], [1280, 640]]) {
        await page.setViewportSize({ width, height });
        await page.mouse.move(2, 2);
        await page.evaluate(() => document.activeElement?.blur());
        await d.settle(160);
        let b = await probe();
        t.eq([b.rockers.length, b.rockers.filter((r) => r.button).length], [count, buttons], `${where} at ${width}x${height}: the rockers on the stage and how many are controls`);
        const canvas = rgbOf(b.sys.Canvas);
        const text = rgbOf(b.sys.CanvasText);
        for (const hover of [false, true]) {
          if (hover && !buttons) continue;
          if (hover) {
            const u = b.rockers.find((r) => r.button).button.box;
            await page.mouse.move((u[0] + u[2]) / 2, u[3] - 6);
            await d.settle(120);
            b = await probe();
          }
          const png = decodePng(await page.screenshot());
          b.rockers.forEach((r, i) => {
            if (hover && i !== b.rockers.findIndex((x) => x.button)) return;
            const at = `${where} at ${width}x${height}, rocker ${i + 1}${hover ? ", pointer over it" : ""}`;
            rockers += 1;
            const fills = [r.left.fill, r.right.fill].sort();
            t.eq(fills, [b.sys.Canvas, b.sys.CanvasText].sort(), `${at}: one paddle is Canvas and the other CanvasText`);
            t.eq([r.left.stroke, r.right.stroke, r.left.w >= 1.2, r.right.w >= 1.2], [b.sys.CanvasText, b.sys.CanvasText, true, true], `${at}: both paddles have a CanvasText edge of 1.2 px or more`);
            t.eq(r.glyphs.map((g) => g === b.sys.Canvas || g === b.sys.CanvasText), [true, true], `${at}: the O and I marks are system colours`);
            // Pixels: the middle of each paddle's outer edge is the text colour, 3:1 on Canvas; inside, the paddles differ.
            const edges = [
              [r.left.box[0], (r.left.box[1] + r.left.box[3]) / 2],
              [r.right.box[2], (r.right.box[1] + r.right.box[3]) / 2],
              [(r.left.box[0] + r.left.box[2]) / 2, r.left.box[3]],
              [(r.right.box[0] + r.right.box[2]) / 2, r.right.box[3]],
            ].map(([x, y]) => nearestAt(png, [x, y], text).c);
            const edge = edges.map((c) => +contrast(c, canvas).toFixed(2));
            t.ok(edge.every((v) => v >= MIN_CONTRAST), `${at}: on the screenshot each paddle's edge reads ${MIN_CONTRAST}:1 on Canvas`, JSON.stringify(edge));
            const inner = (p) => png.pixel(Math.round(p.box[0] + (p.box[2] - p.box[0]) * 0.5), Math.round(p.box[1] + (p.box[3] - p.box[1]) * 0.2));
            const two = +contrast(inner(r.left), inner(r.right)).toFixed(2);
            t.ok(two >= MIN_CONTRAST, `${at}: on the screenshot the two paddles differ by ${MIN_CONTRAST}:1`, String(two));
            if (r.button) {
              const u = r.button;
              const room = Math.min(...[r.left, r.right].flatMap((p) => [p.box[0] - (u.box[0] + u.border), p.box[1] - (u.box[1] + u.border), u.box[2] - u.border - p.box[2], u.box[3] - u.border - p.box[3]]));
              t.ok(room >= 0.5, `${at}: both paddles lie inside the switch's border`, `${room.toFixed(2)} px`);
              const bezel = Math.min(r.bezel.box[0] - u.box[0], u.box[2] - r.bezel.box[2]);
              t.ok(bezel >= 0, `${at}: the rocker's bezel does not run past the switch's border`, `${bezel.toFixed(2)} px`);
            } else {
              const h = b.housings.find((x) => r.bezel.box[0] > x.box[0] && r.bezel.box[2] < x.box[2]);
              t.eq([h?.fill, h?.stroke], [b.sys.Canvas, b.sys.CanvasText], `${at}: a switch that takes no input keeps a text-colour frame on its housing`);
            }
          });
        }
        if (width === 1440 || width === 960) await shot(`${where}-${width}x${height}`.replace(/[^a-z0-9]+/gi, "-"));
      }
      await page.mouse.move(2, 2);
      await page.setViewportSize({ width: 1280, height: 800 });
      await d.settle(140);
    };
    await look("s1 start", { count: 2, buttons: 2 });
    await d.flipBulb();
    await d.sw();
    await look("s1 both on", { count: 2, buttons: 2 });
    await d.primary();
    await d.waitScreen("s2");
    await look("s2 predict, locked", { count: 1, buttons: 1 });
    await d.toS2Test();
    await look("s2 test, live", { count: 1, buttons: 1 });
    if (!(await d.snap()).sw) await d.sw();
    await d.flip();
    await d.flip();
    await d.primary();
    await d.poke('[data-reconcile="0"]');
    await d.primary();
    await d.waitScreen("s3");
    await look("s3 clues, a static tester", { count: 1, buttons: 0 });
    await d.passS3();
    await look("s4 before the check, locked", { count: 1, buttons: 1 });
    await d.profCheck();
    await look("s4 repair, live", { count: 1, buttons: 1 });
    await d.sw();
    await look("s4 repair, switched off", { count: 1, buttons: 1 });
    await d.sw();
    await d.flip();
    await look("s4 solved, lit", { count: 1, buttons: 1 });
    await d.primary();
    await d.waitScreen("s5");
    await look("s5 marker 1, live", { count: 1, buttons: 1 });
    t.ok(rockers >= 80, "rockers were measured on all five screens", String(rockers));
  });
}

for (const mode of PALETTES) {
  gate(`label-clearance-${mode.id}`, { width: 1280, height: 640, reduced: true, forced: mode.forced, scheme: mode.scheme ?? "light", timeout: 540000 }, async ({ t, d, page, shot }) => {
    const least = {};
    const turns = new Set();
    await benchWalk(d, async (where, { rings }) => {
      for (const [width, height] of LABEL_SIZES) {
        await page.setViewportSize({ width, height });
        await d.settle(140);
        const b = await benchProbe(page);
        const at = `${where} at ${width}x${height}`;
        t.eq(b.rings.map((r) => r.name).sort(), [...rings].sort(), `${at}: the rings on the stage`);
        const gaps = labelChecks(t, b, at, { forced: mode.forced });
        t.ok(where.startsWith("s2") ? b.solids.some((o) => o.name === "control flip-led") : true, `${at}: the Flip control is measured`);
        for (const g of gaps) {
          const key = `${g.label.replace(/: (on|off)$/, "")} x ${g.obstacle.replace(/^(guide|hint|prof) /, "")}`;
          if (!(key in least) || g.gap < least[key].gap) least[key] = { gap: g.gap, at };
        }
        if (width === 960 && /dealt|s2 test, forward|everything wrong|both clips open/.test(where)) await shot(`${where.replace(/[^a-z0-9]+/gi, "-")}-960x681`);
      }
      turns.add((await d.snap()).plus);
      await page.setViewportSize({ width: 1280, height: 640 });
      await d.settle(140);
    });
    t.eq([...turns].sort(), ["bottom", "left", "right", "top"], "all four turns of the loop were measured");
    t.note("leastLabelClearancePx", Object.fromEntries(Object.entries(least).sort((a, b) => a[1].gap - b[1].gap).slice(0, 24)));
  });
}

// Rings (Neon finding 4, Darren e6305): the ring colour reads 3:1 on what it is drawn on in all three palettes; in
// forced colours rings and Professor's sweep are LinkText on a Canvas backing, which is neither the focus colour nor
// a control's outline; a hint ring is dashed and its backing is dashed the same way (Canvas in forced colours), so on
// a black Canvas nothing white is drawn beside it, on the pale holder included.
const RING_SIZES = [[960, 681], [1280, 640]];
for (const mode of PALETTES) {
  gate(`rings-${mode.id}`, { width: 1280, height: 640, reduced: true, forced: mode.forced, scheme: mode.scheme ?? "light", timeout: 540000 }, async ({ t, d, page, shot }) => {
    const measured = {};
    const kinds = new Set();
    let sweeps = 0;
    const profIsFocus = new Set();
    await benchWalk(d, async (where, { rings }) => {
      if (!rings.length) return;
      for (const [width, height] of RING_SIZES) {
        await page.setViewportSize({ width, height });
        await d.settle(160);
        const b = await benchProbe(page);
        const png = decodePng(await page.screenshot());
        const at = `${where} at ${width}x${height}`;
        t.eq(b.rings.map((r) => r.name).sort(), [...rings].sort(), `${at}: the rings on the stage`);
        const canvas = rgbOf(b.sys.Canvas);
        for (const r of b.rings) {
          const ring = `${at}, ${r.name}`;
          kinds.add(`${r.kind}:${r.part}`);
          const line = rgbOf(r.line.stroke);
          // Normal palette: Professor's rings keep the trace colour (a standing decision), which is the focus colour;
          // they are noted, not failed. Guide and hint rings must differ from it, and every ring must in forced colours.
          if (!mode.forced && r.kind === "prof") profIsFocus.add(r.line.stroke === b.sys.focus);
          else t.ok(r.line.stroke !== b.sys.focus && r.line.stroke !== b.sys.Highlight && (!mode.forced || (r.line.stroke !== b.sys.ButtonText && r.line.stroke !== b.sys.CanvasText && r.line.stroke !== b.sys.GrayText)), `${ring}: the ring's colour is not the focus colour${mode.forced ? ", a control's outline colour or the text colour" : ""}`, r.line.stroke);
          if (mode.forced) {
            t.eq([r.line.stroke, r.back?.stroke], [b.sys.LinkText, b.sys.Canvas], `${ring}: LinkText on a Canvas backing`);
            t.ok(contrast(line, canvas) >= MIN_CONTRAST, `${ring}: LinkText reads ${MIN_CONTRAST}:1 on Canvas`, contrast(line, canvas).toFixed(2));
          } else {
            t.ok(contrast(line, [255, 255, 255]) >= MIN_CONTRAST && r.back?.stroke === "rgb(255, 255, 255)" && r.back.w > r.line.w, `${ring}: the ring's colour reads ${MIN_CONTRAST}:1 on its white backing, which is wider than the line`, `${r.line.stroke} ${contrast(line, [255, 255, 255]).toFixed(2)} back ${JSON.stringify(r.back)}`);
          }
          const dashed = r.line.dash !== "none";
          t.eq(dashed, r.kind === "hint", `${ring}: ${r.kind === "hint" ? "a hint ring is dashed" : "a solid line"}`);
          if (r.kind === "hint") t.eq(r.back?.dash, r.line.dash, `${ring}: a hint ring's backing is dashed like its line`);
          const px = ringPixels(png, r);
          t.ok(dashed ? px.drawn >= 0.25 && px.drawn <= 0.85 : px.drawn >= 0.8, `${ring}: on the screenshot the line is ${dashed ? "drawn in dashes, with gaps" : "drawn whole"} in its colour`, JSON.stringify(px));
          t.ok(px.clear >= 0.75, `${ring}: the drawn line reads ${MIN_CONTRAST}:1 against the pixels on both sides of it`, JSON.stringify(px));
          if (mode.id === "forced-dark") t.ok(px.whiteBeside <= 0.2, `${ring}: nothing white is drawn beside the ring on a black Canvas`, JSON.stringify(px));
          const key = `${r.kind} ${r.part} ${width}`;
          if (!measured[key] || px.clear < measured[key].clear) measured[key] = px;
        }
        if (b.sweep) {
          sweeps += 1;
          if (mode.forced) t.eq([b.sweep.line.stroke, b.sweep.back.stroke], [b.sys.LinkText, b.sys.Canvas], `${at}: Professor's sweep is LinkText on Canvas`);
          else t.ok(b.sweep.line.stroke !== b.sys.focus, `${at}: Professor's sweep is not the focus colour`, b.sweep.line.stroke);
        }
        if (width === 960) await shot(`${where.replace(/[^a-z0-9]+/gi, "-")}-960x681`);
      }
      await page.setViewportSize({ width: 1280, height: 640 });
      await d.settle(140);
    });
    t.eq([...kinds].sort(), ["guide:led", "guide:minusClip", "guide:plusClip", "guide:switch", "hint:batteryPlus", "hint:led", "hint:minusClip", "hint:plusClip", "hint:switch", "prof:minusClip", "prof:plusClip", "prof:switch"], "every ring the lesson draws was measured");
    t.note("sweepsSeen", sweeps);
    if (!mode.forced) t.note("gapProfessorRingIsTheFocusColourInTheNormalPalette", [...profIsFocus]);
    t.note("ringPixels", measured);
  });
}

/** The rail and top bar as laid out: blocks that overlap, text cut off inside its box, and sideways page scroll. */
function railProbe(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".owl-root");
    const clipTo = (el) => {
      const r = el.getBoundingClientRect();
      let box = [r.left, r.top, r.right, r.bottom];
      for (let p = el.parentElement; p && p !== root.parentElement; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === "visible" && cs.overflowY === "visible") continue;
        const q = p.getBoundingClientRect();
        box = [Math.max(box[0], q.left), Math.max(box[1], q.top), Math.min(box[2], q.right), Math.min(box[3], q.bottom)];
      }
      return box;
    };
    const sel = "button, .il-option, .il-pill, .il-chip, .il-text, .il-prompt, .il-observation, .il-result, .il-lock-line, .il-prof-text, .il-note, .il-caption, .il-stem, .il-evidence, .il-guess, .il-depth-text, h1, h2, .sio-upnext, .owl-marker, .sio-progress";
    const name = (el) => `${el.tagName.toLowerCase()}.${(el.getAttribute("class") ?? "").split(" ")[0]} "${el.textContent.replace(/\s+/g, " ").trim().slice(0, 22)}"`;
    const els = [...root.querySelectorAll(sel)]
      .filter((el) => !el.closest(".il-stage") && !el.closest(".sr-only") && !el.closest('[aria-hidden="true"]'))
      .map((el) => ({ el, box: clipTo(el), cs: getComputedStyle(el) }))
      .filter((e) => e.box[2] - e.box[0] > 1 && e.box[3] - e.box[1] > 1 && e.cs.visibility !== "hidden" && e.cs.display !== "none" && Number(e.cs.opacity) > 0);
    const overlaps = [];
    for (let i = 0; i < els.length; i += 1)
      for (let j = i + 1; j < els.length; j += 1) {
        const a = els[i];
        const b = els[j];
        if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
        const w = Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]);
        const h = Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1]);
        if (w > 1 && h > 1) overlaps.push(`${name(a.el)} x ${name(b.el)} ${w.toFixed(0)}x${h.toFixed(0)}`);
      }
    const cut = els.filter((e) => e.el.tagName === "BUTTON" || e.cs.overflowX !== "visible" || e.cs.overflowY !== "visible").filter((e) => e.el.scrollWidth > e.el.clientWidth + 1 || (e.cs.overflowY !== "visible" && e.cs.overflowY !== "auto" && e.cs.overflowY !== "scroll" && e.el.scrollHeight > e.el.clientHeight + 1)).map((e) => `${name(e.el)} ${e.el.scrollWidth}>${e.el.clientWidth}`);
    const offside = els.filter((e) => e.box[0] < -0.5 || e.box[2] > innerWidth + 0.5).map((e) => name(e.el));
    const se = document.scrollingElement;
    const main = document.querySelector(".il-main");
    const pane = document.querySelector(".sio-bench-pane")?.getBoundingClientRect();
    const rail = document.querySelector(".sio-rail")?.getBoundingClientRect();
    return { blocks: els.length, overlaps, cut, offside, hScroll: Math.max(0, se.scrollWidth - innerWidth), pageHeight: se.scrollHeight, columns: getComputedStyle(main).gridTemplateColumns.split(" ").length, stacked: !!pane && !!rail && pane.bottom <= rail.top + 1, fontSizes: els.map((e) => parseFloat(e.cs.fontSize)) };
  });
}

function railLayoutChecks(t, r, where) {
  t.none(r.overlaps, `${where}: no two blocks of the rail or the top bar overlap (${r.blocks} blocks)`);
  t.none(r.cut, `${where}: no button or clipped block cuts its text off`);
  t.none(r.offside, `${where}: nothing in the rail or the top bar runs off the side of the window`);
  t.eq(r.hScroll, 0, `${where}: the page does not scroll sideways`);
}

/** The stops the zoom and text-resize gates measure: every screen, with its fullest stage states. */
async function zoomWalk(d, stop) {
  await stop("s1 start", 1);
  await d.flipBulb();
  await d.sw();
  await stop("s1 both on", 1);
  await d.primary();
  await d.waitScreen("s2");
  await stop("s2 predict", 2);
  await d.toS2Test();
  if (!(await d.snap()).sw) await d.sw();
  await stop("s2 test", 2, { labels: true });
  await d.flip();
  await stop("s2 test reversed", 2, { labels: true });
  await d.flip();
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  await stop("s2 explained", 2, { labels: true });
  await d.primary();
  await d.waitScreen("s3");
  await stop("s3 start", 3);
  for (const id of ["long", "short", "flat"]) await d.clue(id);
  await stop("s3 clues", 3);
  await d.flip();
  await stop("s3 aligned", 3);
  await d.primary();
  await d.waitScreen("s4");
  await stop("s4 start", 4, { labels: true });
  await d.act("prof-trace");
  await stop("s4 Professor step 1", 4, { labels: true });
  await d.act("prof-trace");
  await stop("s4 repair", 4, { labels: true });
  await d.clip("plus");
  await d.clip("minus");
  await d.sw();
  await stop("s4 everything wrong", 4, { labels: true });
  await d.clip("plus");
  await d.clip("minus");
  await d.sw();
  await d.flip();
  await stop("s4 solved", 4, { labels: true });
  const setups = setSetups("RFR", ["minus", "plus", "minus"]);
  await d.force(setups);
  await d.primary();
  await d.waitScreen("s5");
  for (let n = 1; n <= MARKERS; n += 1) {
    const other = setups[n - 1].open === "plus" ? "minus" : "plus";
    await stop(`s5 marker ${n} dealt`, 5, { labels: true });
    await d.act("hint");
    await stop(`s5 marker ${n} hint 1`, 5, { labels: true });
    await d.act("hint");
    await d.clip(other);
    await stop(`s5 marker ${n} hint 2, both clips open`, 5, { labels: true });
    await d.clip(other);
    await d.solve();
    await stop(`s5 marker ${n} lit`, 5, { labels: true });
    if (n < MARKERS) await d.act("next-marker");
  }
}

// Browser zoom (Neon finding 2): 200% of 1280x800, 1280x720 and 1440x900 and 150% of 1280x800 are windows of
// 640x400, 640x360, 720x450 and 853x533 CSS px. Under 960 px the lesson is one column, so the stage keeps a scale of
// at least 0.6 instead of being crushed beside the rail: controls keep their sizes and their 8 px, no control, label
// or ring overlaps, nothing runs off the side, and the page scrolls down only. 125% of 1280x640 and of 1280x552 are
// 1024x512 and 1024x442: two columns still, and a window under 512 px tall keeps the 512 px layout and scrolls down.
for (const [width, height, what] of [[640, 400, "200% of 1280x800"], [640, 360, "200% of 1280x720"], [720, 450, "200% of 1440x900"], [853, 533, "150% of 1280x800"], [1024, 512, "125% of 1280x640"], [1024, 442, "125% of 1280x552"]]) {
  for (const mode of [PALETTES[0], PALETTES[2]]) {
    gate(`zoom-${width}x${height}${mode.forced ? `-${mode.id}` : ""}`, { width, height, reduced: true, forced: mode.forced, scheme: mode.scheme ?? "light", timeout: 420000 }, async ({ t, d, page, shot }) => {
      const scales = {};
      await zoomWalk(d, async (where, n, { labels = false } = {}) => {
        await d.settle(140);
        const at = `${where} at ${width}x${height} (${what})`;
        const s = await d.snap();
        t.eq([s.progress, s.h1], [SCREEN_OF(n), [L("l3.meta.title")]], `${at}: the screen's progress line and one h1`);
        const b = await benchProbe(page);
        t.ok(b.scale >= 0.6, `${at}: the stage is drawn at a scale of at least 0.6`, String(b.scale));
        t.ok(b.stage[0] >= -0.5 && b.stage[2] <= width + 0.5, `${at}: the stage is inside the window's width`, JSON.stringify(b.stage));
        geoChecks(t, await geoProbe(page, { scroll: true }), at, { forced: mode.forced, ended: s.ended });
        if (labels) labelChecks(t, b, at, { forced: mode.forced });
        const r = await railProbe(page);
        railLayoutChecks(t, r, at);
        if (width < 960) t.eq([r.columns, r.stacked], [1, true], `${at}: one column, the bench above the rail`);
        else t.eq([r.columns, r.stacked, r.pageHeight], [2, false, Math.max(height, 512)], `${at}: two columns, and the page is as tall as the window or 512 px, whichever is more`);
        scales[where] = b.scale;
        if (/s2 test$|s3 clues|everything wrong|marker 1 hint 2|marker 3 lit/.test(where)) {
          await page.evaluate(() => document.querySelector(".il-stage").scrollIntoView({ block: "start" }));
          await shot(where.replace(/[^a-z0-9]+/gi, "-"));
        }
      });
      t.note("stageScale", scales);
    });
  }
}

// Text resize (WCAG 1.4.4): with the page's root font size doubled, at 1280x800 and 1440x900, nothing overlaps, no
// button cuts its text off, the stage keeps its geometry and the page does not scroll sideways. How much of the
// rail's text grows with the root size is recorded: sizes set in px in the shared styles do not.
for (const [width, height] of [[1280, 800], [1440, 900]]) {
  gate(`text-resize-200-${width}x${height}`, { width, height, reduced: true, timeout: 420000 }, async ({ t, d, page, shot }) => {
    const before = await railProbe(page);
    await page.addStyleTag({ content: "html { font-size: 200% !important; }" });
    await d.settle(200);
    const after = await railProbe(page);
    const grew = after.fontSizes.filter((v, i) => v > (before.fontSizes[i] ?? v) + 0.5).length;
    t.eq(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize), "32px", "the root font size is doubled");
    t.note("railTextThatGrowsWithTheRootSize", { blocks: after.fontSizes.length, grew });
    await zoomWalk(d, async (where, n, { labels = false } = {}) => {
      await d.settle(140);
      const at = `${where} at ${width}x${height}, root font 200%`;
      const s = await d.snap();
      t.eq(s.progress, SCREEN_OF(n), `${at}: the screen's progress line`);
      const b = await benchProbe(page);
      geoChecks(t, await geoProbe(page, { scroll: true }), at, { ended: s.ended });
      if (labels) labelChecks(t, b, at, {});
      railLayoutChecks(t, await railProbe(page), at);
      if (/s2 explained|s5 marker 3 lit/.test(where)) await shot(where.replace(/[^a-z0-9]+/gi, "-"));
    });
  });
}

// Professor's instruction on Screen 4 follows the tester as it stands (Astra e6442, Leo e6453): the model text before
// the worked check has finished, one line per power x clips x LED cell while the tester is dark, and the solved line
// once it lights. "Flip it live" is said only while the tester is powered, closed and reversed.
const S4_PROF = {
  "on 0 reversed": "l3.s4.textRepair",
  "on 1 reversed": "l3.s4.textRepairOpen",
  "on 2 reversed": "l3.s4.textRepairOpen",
  "off 0 reversed": "l3.s4.textRepairOff",
  "off 1 reversed": "l3.s4.textRepairOffOpen",
  "off 2 reversed": "l3.s4.textRepairOffOpen",
  "off 0 forward": "l3.s4.textAlignedOff",
  "off 1 forward": "l3.s4.textAlignedOffOpen",
  "off 2 forward": "l3.s4.textAlignedOffOpen",
  "on 1 forward": "l3.s4.textAlignedOpen",
  "on 2 forward": "l3.s4.textAlignedOpen",
};
for (const reduced of [false, true]) {
  gate(`s4-professor-states${reduced ? "-reduced" : ""}`, { width: 1280, height: 640, reduced, timeout: 300000 }, async ({ t, d, page, shot }) => {
    const tester = () =>
      page.evaluate(() => ({
        on: document.querySelector('[data-control="switch"]').getAttribute("aria-checked") === "true",
        open: document.querySelectorAll(".il-hit-clip[data-open]").length,
        way: document.querySelector(".owl-loop .owl-led").dataset.way,
      }));
    const LIVE = /flip it live/i;
    await d.toS4();
    let s = await d.snap();
    t.eq(s.prof, L("l3.s4.textModel"), "before the worked check: the model text");
    await d.act("prof-trace");
    s = await d.snap();
    t.eq(s.prof, L("l3.s4.textModel"), "during the worked check: still the model text");
    if (reduced) await d.act("prof-trace");
    await page.waitForSelector('.owl-ring[data-ring="guide"]', { timeout: 6000 });
    await d.settle(80);
    const seen = new Set();
    const look = async (how) => {
      const now = await tester();
      const cell = `${now.on ? "on" : "off"} ${now.open} ${now.way}`;
      s = await d.snap();
      const key = S4_PROF[cell];
      t.ok(!!key, `${how}: a dark cell of the tester`, cell);
      if (!key) return;
      seen.add(`${cell} ${how.includes("plus clip open") ? "plus" : ""}`);
      t.eq([s.prof, s.lit, s.primary.ready], [L(key), false, false], `${how} (${cell}): Professor says ${key}, the LED is dark and Continue is locked`);
      t.eq(LIVE.test(s.prof), cell === "on 0 reversed", `${how} (${cell}): a live flip is named only while the tester is powered, closed and reversed`);
      if (/^off 0 forward|^on 1 forward|^off 0 reversed/.test(cell)) await shot(cell.replace(/ /g, "-"));
    };
    await look("after the check");
    // Every dark state of the tester, one control at a time, never passing through lit.
    const walk = [["plus", "plus clip open"], ["minus", "both clips open"], ["plus", "minus clip open"], ["sw", "switch off, minus clip open"], ["plus", "switch off, both clips open"], ["minus", "switch off, plus clip open"], ["plus", "switch off, clips closed"], ["flip", "switch off, LED aligned"], ["plus", "switch off, aligned, plus clip open"], ["minus", "switch off, aligned, both clips open"], ["plus", "switch off, aligned, minus clip open"], ["sw", "switch on, aligned, minus clip open"], ["plus", "switch on, aligned, both clips open"], ["minus", "switch on, aligned, plus clip open"]];
    for (const [control, how] of walk) {
      if (control === "sw") await d.sw();
      else if (control === "flip") await d.flip();
      else await d.clip(control);
      await look(how);
    }
    t.eq(seen.size, 15, "all fifteen dark states of the tester were read");
    await d.clip("plus");
    s = await d.snap();
    t.eq([s.lit, s.primary.ready, s.prof], [true, true, L("l3.s4.textSolved")], "solved: the LED is lit, Continue is ready and Professor says the solved line");
    t.eq(LIVE.test(s.prof), false, "solved: no live flip is named");
    await shot("solved");
    // Astra's route: switch off, align the LED, then follow what Professor says.
    await d.reload();
    await d.toS4();
    await d.profCheck();
    await d.sw();
    s = await d.snap();
    t.eq(s.prof, L("l3.s4.textRepairOff"), "Astra's route, switch off: Professor names the flip and the switch");
    await d.flip();
    s = await d.snap();
    t.eq([s.prof, s.way, LIVE.test(s.prof)], [L("l3.s4.textAlignedOff"), "forward", false], "switch off and LED aligned: Professor says to leave the LED and switch on, not to flip it");
    await d.sw();
    s = await d.snap();
    t.eq([s.lit, s.primary.ready, s.prof], [true, true, L("l3.s4.textSolved")], "switching on lights the LED and unlocks Continue");
    await d.primary();
    await d.waitScreen("s5");
  });
}

// Screen 4, an aligned LED on a closed bench with the switch off (Astra e6535, Leo e6541): reached switch first, or
// by opening the plus clip, the minus clip or both and flipping with the switch still on. Professor names the bench as
// it stands every time and never praises an order of moves the learner may not have followed.
gate("s4-history-neutral", { width: 1280, height: 640, reduced: true, timeout: 300000 }, async ({ t, d, page, shot }) => {
  const ORDER = /\bfirst\b|habit|before you|after you/i;
  const routes = {
    "switch first": ["sw", "flip"],
    "plus clip detour": ["plus", "flip", "sw", "plus"],
    "minus clip detour": ["minus", "flip", "sw", "minus"],
    "two clip detour": ["plus", "minus", "flip", "sw", "minus", "plus"],
  };
  let first = true;
  for (const [name, moves] of Object.entries(routes)) {
    if (!first) await d.reload();
    first = false;
    await d.toS4();
    await d.profCheck();
    let s = await d.snap();
    t.eq(s.prof, L("l3.s4.textRepair"), `${name}: after the check Professor names the live flip`);
    for (const move of moves) {
      if (move === "sw") await d.sw();
      else if (move === "flip") await d.flip();
      else await d.clip(move);
      s = await d.snap();
      t.eq([ORDER.test(s.prof), ORDER.test(s.live ?? "")], [false, false], `${name}, after ${move}: neither Professor nor the live line speaks of an order of moves`, `${s.prof} | ${s.live}`);
    }
    const bench = await page.evaluate(() => ({
      on: document.querySelector('[data-control="switch"]').getAttribute("aria-checked") === "true",
      open: document.querySelectorAll(".il-hit-clip[data-open]").length,
      way: document.querySelector(".owl-loop .owl-led").dataset.way,
    }));
    t.eq(bench, { on: false, open: 0, way: "forward" }, `${name}: the bench is off, closed and aligned`);
    t.eq([s.prof, s.lit, s.primary.ready], [L("l3.s4.textAlignedOff"), false, false], `${name}: Professor says the aligned, closed, off line; the LED is dark and Continue is locked`);
    t.eq(s.prof, "Both clips are closed and the LED is aligned. Power is off, so turn the switch on to test.", `${name}: the line is Leo's, word for word`);
    await shot(name.replace(/ /g, "-"));
    await d.sw();
    s = await d.snap();
    t.eq([s.lit, s.primary.ready, s.prof], [true, true, L("l3.s4.textSolved")], `${name}: switching on lights the LED and unlocks Continue`);
  }
});

// Screen 2 with flips made only while the switch is off (Astra e6442): the test is credited, and the explanation
// names the powered, reversed result, not a flip that turned the light dark.
gate("s2-off-flip-history", { width: 1280, height: 640, timeout: 300000 }, async ({ t, d, page, shot }) => {
  await d.flipBulb();
  await d.sw();
  await d.sw();
  let s = await d.snap();
  t.eq([s.sw, s.primary.ready], [false, true], "s1: the tester was lit, is switched off again, and Continue stays ready");
  await d.primary();
  await d.waitScreen("s2");
  await d.toS2Test();
  s = await d.snap();
  if (s.sw) await d.sw();
  const said = [];
  for (const [control, want] of [["flip", [false, "reversed", false]], ["sw", [true, "reversed", false]], ["sw", [false, "reversed", false]], ["flip", [false, "forward", false]], ["sw", [true, "forward", true]]]) {
    if (control === "sw") await d.sw();
    else await d.flip();
    s = await d.snap();
    t.eq([s.sw, s.way, s.lit], want, `s2 test: after ${control}, switch ${want[0] ? "on" : "off"}, LED ${want[1]}, ${want[2] ? "lit" : "dark"}`);
    said.push(s.live);
  }
  t.eq(s.primary.ready, true, "s2 test: both powered observations are credited though no flip was made with the switch on");
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  s = await d.snap();
  t.eq([s.guess, s.prof], [L("l3.s2.studentDidNotHold"), L("l3.s2.reconcile.explain")], "s2 explain: Student Ohmie's line and Professor's line");
  const rail = await page.evaluate(() => `${document.querySelector(".sio-rail").textContent} ${document.querySelector('[data-live="true"]').textContent}`.replace(/\s+/g, " "));
  t.ok(!/flipping the red led around turned|turned it completely dark/i.test(rail) && /powered tester/i.test(s.guess), "s2 explain: nothing says a flip turned the light dark; the line names the powered tester", s.guess);
  t.note("liveLinesOnTheOffFlipRoute", said);
  await shot("explain");
  await d.primary();
  await d.waitScreen("s3");
});

// Switches in forced colours, light and dark (Neon e6457): on Screens 1, 2, 4 and 5, live and locked, the housing
// under every switch is Canvas, the switch's border reads 3:1 against what lies beside it, and its keyboard focus
// outline is drawn whole in Highlight and reads 3:1 against what lies beside it, on the screenshot.
for (const scheme of ["light", "dark"]) {
  gate(`switch-contrast-forced-${scheme}`, { width: 1280, height: 640, forced: true, reduced: true, scheme, timeout: 420000 }, async ({ t, d, page, shot }) => {
    const probe = (sel) =>
      page.evaluate((sel) => {
        const sys = (name) => {
          const el = document.createElement("span");
          el.style.color = name;
          document.body.append(el);
          const v = getComputedStyle(el).color;
          el.remove();
          return v;
        };
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        const rad = cs.borderTopLeftRadius.endsWith("%") ? (Math.min(r.width, r.height) * parseFloat(cs.borderTopLeftRadius)) / 100 : parseFloat(cs.borderTopLeftRadius);
        return {
          box: [r.left, r.top, r.right, r.bottom],
          rad,
          border: { color: cs.borderTopColor, w: parseFloat(cs.borderTopWidth), style: cs.borderTopStyle },
          outline: { color: cs.outlineColor, w: parseFloat(cs.outlineWidth), offset: parseFloat(cs.outlineOffset), style: cs.outlineStyle },
          shadow: cs.boxShadow,
          focused: document.activeElement === el && el.matches(":focus-visible"),
          locked: el.getAttribute("aria-disabled") === "true",
          housings: [...document.querySelectorAll(".il-stage .owl-housing")].map((h) => [getComputedStyle(h).fill, getComputedStyle(h).stroke]),
          sys: { Canvas: sys("Canvas"), CanvasText: sys("CanvasText"), Highlight: sys("Highlight"), ButtonText: sys("ButtonText"), GrayText: sys("GrayText") },
        };
      }, sel);
    const grow = (box, by) => [box[0] - by, box[1] - by, box[2] + by, box[3] + by];
    const measured = {};
    const look = async (where, sel) => {
      for (const [width, height] of [[1280, 640], [1101, 700], [1024, 512], [960, 681]]) {
        await page.setViewportSize({ width, height });
        await page.evaluate(() => document.activeElement?.blur());
        await d.settle(160);
        const at = `${where}, ${sel.match(/"(.+)"/)[1]} at ${width}x${height}`;
        const b = await probe(sel);
        t.ok(!!b, `${at}: the switch is on the stage`);
        if (!b) continue;
        const canvas = rgbOf(b.sys.Canvas);
        // A lit or solved bench takes no input: there the switch has no control border, by design (the housing's
        // CanvasText edge outlines it instead), and only its focus outline is measured.
        const plain = /lit|solved/.test(where);
        t.ok(b.housings.length > 0 && b.housings.every(([fill, stroke]) => fill === b.sys.Canvas && stroke === (plain ? b.sys.CanvasText : b.sys.Canvas)), `${at}: every switch housing is Canvas, ${plain ? "with a CanvasText edge on a bench that takes no input" : "with no edge of its own beside the control's border"}`, JSON.stringify(b.housings));
        let png = decodePng(await page.screenshot());
        let edge = null;
        if (plain) {
          t.eq([b.locked, b.border.color], [true, "rgba(0, 0, 0, 0)"], `${at}: a bench that takes no input draws no control border on the switch`);
        } else {
          const want = b.locked ? b.sys.GrayText : b.sys.ButtonText;
          t.eq([b.border.color, b.border.w, b.border.style], [want, 2, b.locked ? "dashed" : "solid"], `${at}: the border is ${b.locked ? "dashed GrayText" : "solid ButtonText"}, 2 px`);
          t.ok(contrast(rgbOf(b.border.color), canvas) >= MIN_CONTRAST, `${at}: the border colour reads ${MIN_CONTRAST}:1 on Canvas`, contrast(rgbOf(b.border.color), canvas).toFixed(2));
          edge = focusPixels(png, { box: grow(b.box, -b.border.w / 2), rad: Math.max(0, b.rad - b.border.w / 2), w: b.border.w }, rgbOf(b.border.color));
          t.ok(edge.total >= (b.locked ? 0.3 : 0.8) && edge.inside.share >= 0.7 && edge.outside.share >= 0.7 && edge.inside.median >= MIN_CONTRAST && edge.outside.median >= MIN_CONTRAST, `${at}: on the screenshot the border is drawn and reads ${MIN_CONTRAST}:1 against what lies inside and outside it`, JSON.stringify(edge));
        }
        t.ok(await d.tabTo(sel), `${at}: Tab reaches the switch`);
        await d.settle(120);
        const f = await probe(sel);
        t.eq([f.focused, f.outline.color, f.outline.style, f.outline.w >= 2.5, f.shadow], [true, f.sys.Highlight, "solid", true, "none"], `${at}: focus is a solid Highlight outline of 2.5 px or more with no shadow`);
        t.ok(f.housings.every(([fill, stroke]) => fill === f.sys.Canvas && stroke === f.sys.Canvas), `${at}: with focus on the switch its housing has no edge of its own`, JSON.stringify(f.housings));
        png = decodePng(await page.screenshot());
        const by = f.outline.offset + f.outline.w / 2;
        const ring = focusPixels(png, { box: grow(f.box, by), rad: f.rad + by, w: f.outline.w }, paintedOn(f.sys.Highlight, canvas));
        t.ok(Object.values(ring.drawn).every((v) => v >= 0.8) && ring.inside.share >= 0.7 && ring.outside.share >= 0.7 && ring.inside.median >= MIN_CONTRAST && ring.outside.median >= MIN_CONTRAST, `${at}: on the screenshot the focus outline is drawn on all four sides and reads ${MIN_CONTRAST}:1 against what lies inside and outside it`, JSON.stringify(ring));
        measured[at] = { border: edge, focus: ring };
        if (width === 1280) await shot(`${where}-${sel.match(/"(.+)"/)[1]}`.replace(/[^a-z0-9]+/gi, "-"));
      }
      await page.setViewportSize({ width: 1280, height: 640 });
      await page.evaluate(() => document.activeElement?.blur());
      await d.settle(140);
    };
    const SW = '[data-control="switch"]';
    await look("s1 start", '[data-control="bulb-switch"]');
    await look("s1 start", '[data-control="led-switch"]');
    await d.flipBulb();
    await d.sw();
    await look("s1 both on", '[data-control="bulb-switch"]');
    await look("s1 both on", '[data-control="led-switch"]');
    await d.primary();
    await d.waitScreen("s2");
    await look("s2 predict, locked", SW);
    await d.toS2Test();
    await look("s2 test, live", SW);
    await d.sw();
    await look("s2 test, switched", SW);
    if (!(await d.snap()).sw) await d.sw();
    await d.flip();
    await d.flip();
    await d.primary();
    await d.poke('[data-reconcile="0"]');
    await d.primary();
    await d.waitScreen("s3");
    await d.passS3();
    await look("s4 before the check, locked", SW);
    await d.profCheck();
    await look("s4 repair, live", SW);
    await d.sw();
    await look("s4 repair, switched off", SW);
    await d.sw();
    await d.flip();
    await look("s4 solved, locked", SW);
    await d.primary();
    await d.waitScreen("s5");
    await look("s5 marker 1, live", SW);
    await d.solve();
    await look("s5 marker 1 lit, locked", SW);
    await d.act("next-marker");
    await look("s5 marker 2, live", SW);
    t.note("switchPixels", measured);
  });
}

// A live font change (the browser's default font size setting, 16 to 32 px, set through the browser itself): no
// reload, no window resize and no resize event. It is made on Screen 1, undone and made again on Screen 2's test
// bench and on Screen 5's first marker, and the layout holds at every stop after it.
for (const [width, height] of [[1280, 800], [1024, 512], [1024, 442]]) {
  gate(`font-live-200-${width}x${height}`, { width, height, reduced: true, timeout: 420000 }, async ({ t, d, page, shot }) => {
    const cdp = await page.context().newCDPSession(page);
    const setFont = async (px) => {
      await cdp.send("Page.setFontSizes", { fontSizes: { standard: px } });
      await d.settle(200);
    };
    const rootPx = () => page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
    await page.evaluate(() => {
      window.__owlResizes = 0;
      window.addEventListener("resize", () => (window.__owlResizes += 1));
    });
    const before = await railProbe(page);
    t.eq(await rootPx(), "16px", "the root font size starts at 16 px");
    await setFont(32);
    t.eq(await rootPx(), "32px", "the browser's default font size is doubled live");
    const after = await railProbe(page);
    t.note("railTextThatGrowsWithTheDefaultSize", { blocks: after.fontSizes.length, grew: after.fontSizes.filter((v, i) => v > (before.fontSizes[i] ?? v) + 0.5).length });
    await zoomWalk(d, async (where, n, { labels = false } = {}) => {
      const look = async (at) => {
        await d.settle(140);
        const s = await d.snap();
        t.eq(s.progress, SCREEN_OF(n), `${at}: the screen's progress line`);
        const b = await benchProbe(page);
        t.ok(b.scale >= 0.6, `${at}: the stage is drawn at a scale of at least 0.6`, String(b.scale));
        geoChecks(t, await geoProbe(page, { scroll: true }), at, { ended: s.ended });
        if (labels) labelChecks(t, b, at, {});
        railLayoutChecks(t, await railProbe(page), at);
      };
      await look(`${where} at ${width}x${height}, default font 32 px`);
      if (/s2 test$|s5 marker 1 dealt/.test(where)) {
        await setFont(16);
        t.eq(await rootPx(), "16px", `${where}: the default font size is set back live`);
        await look(`${where} at ${width}x${height}, default font back to 16 px`);
        await setFont(32);
        t.eq(await rootPx(), "32px", `${where}: and doubled again live`);
        await look(`${where} at ${width}x${height}, default font 32 px again`);
        await shot(where.replace(/[^a-z0-9]+/gi, "-"));
      }
    });
    t.eq([await page.evaluate(() => window.__owlResizes), page.viewportSize()], [0, { width, height }], "no resize event fired and the window kept its size");
  });
}

// Forced colours, both palettes (Darren e6305): Screen 3's clue marks and the teaser's breadboard corner follow the
// palette, as computed and on the screenshot.
for (const scheme of ["light", "dark"]) {
  gate(`fix-forced-marks-${scheme}`, { width: 1280, height: 640, forced: true, reduced: true, scheme, timeout: 300000 }, async ({ t, d, page, shot }) => {
    const marks = () =>
      page.evaluate(() => {
        const sys = Object.fromEntries(
          ["Canvas", "CanvasText"].map((name) => {
            const probe = document.createElement("span");
            probe.style.color = name;
            document.body.appendChild(probe);
            const c = getComputedStyle(probe).color;
            probe.remove();
            return [name, c];
          }),
        );
        const rect = (el) => {
          const r = el.getBoundingClientRect();
          return [r.left, r.top, r.right, r.bottom];
        };
        return {
          sys,
          clues: [...document.querySelectorAll(".owl-clue-mark")].map((g) => {
            const ring = g.querySelector(".owl-clue-ring");
            const glyph = g.querySelector(".owl-clue-glyph");
            return { state: g.dataset.state ?? null, ring: ring ? { fill: getComputedStyle(ring).fill, stroke: getComputedStyle(ring).stroke, box: rect(ring) } : null, glyph: glyph ? getComputedStyle(glyph).fill : null };
          }),
          board: [...document.querySelectorAll(".owl-teaser-board")].map((el) => ({ fill: getComputedStyle(el).fill, stroke: getComputedStyle(el).stroke, box: rect(el) })),
          holes: [...document.querySelectorAll(".owl-teaser-hole")].map((el) => ({ fill: getComputedStyle(el).fill, box: rect(el) })),
        };
      });
    const near = (png, p, color) => rgbDist(nearestPixel(png, p, color), color) <= 40;
    const clueLook = async (where, done) => {
      for (const [width, height] of [[1280, 640], [960, 681]]) {
        await page.setViewportSize({ width, height });
        await d.settle(160);
        const m = await marks();
        const png = decodePng(await page.screenshot());
        const at = `${where} at ${width}x${height}`;
        const canvas = rgbOf(m.sys.Canvas);
        const text = rgbOf(m.sys.CanvasText);
        t.ok(luminance(canvas) < 0.1 === (scheme === "dark"), `${at}: forced colours with the ${scheme} palette`, m.sys.Canvas);
        t.eq(m.clues.length, 3, `${at}: three clue marks`);
        t.eq(m.clues.map((c) => c.state === "done").filter(Boolean).length, done, `${at}: ${done} inspected`);
        for (const [i, c] of m.clues.entries()) {
          const isDone = c.state === "done";
          t.eq([c.ring?.fill, c.ring?.stroke, c.glyph], [isDone ? m.sys.CanvasText : m.sys.Canvas, m.sys.CanvasText, isDone ? m.sys.Canvas : m.sys.CanvasText], `${at}, clue mark ${i + 1}: ${isDone ? "inspected: a CanvasText disc with a Canvas glyph" : "a Canvas disc with a CanvasText edge and glyph"}`);
          if (!c.ring) continue;
          const [l, top, r, b] = c.ring.box;
          const cx = (l + r) / 2;
          const cy = (top + b) / 2;
          const rad = (r - l) / 2;
          const at8 = (f) => [0, 45, 90, 135, 180, 225, 270, 315].map((a) => [cx + rad * f * Math.cos((a * Math.PI) / 180), cy + rad * f * Math.sin((a * Math.PI) / 180)]);
          const fill = isDone ? text : canvas;
          const body = at8(0.72).filter((p) => near(png, p, fill)).length;
          // The edge is thinner than two pixels at the smallest stage, so it is anti-aliased: the pixel nearest the
          // text colour must still read 3:1 against the page colour beside it.
          const edge = at8(0.97).filter((p) => contrast(nearestPixel(png, p, text), canvas) >= MIN_CONTRAST).length;
          t.ok(body >= 6 && edge >= 6, `${at}, clue mark ${i + 1}: on the screenshot the disc is ${isDone ? "CanvasText" : "Canvas"} inside an edge that reads ${MIN_CONTRAST}:1 on the page colour`, `body ${body}/8 edge ${edge}/8`);
        }
      }
      await page.setViewportSize({ width: 1280, height: 640 });
      await d.settle(140);
    };
    await d.toS3();
    await clueLook("s3 start", 0);
    await shot("s3-clue-marks");
    await d.clue("flat");
    await clueLook("s3 flat clue inspected", 1);
    await d.clue("long");
    await d.clue("short");
    await clueLook("s3 all clues inspected", 3);
    await shot("s3-clue-marks-done");
    await d.flip();
    await d.primary();
    await d.waitScreen("s4");
    await d.passS4();
    await d.solveSet();
    for (const [width, height] of [[1280, 640], [960, 681]]) {
      await page.setViewportSize({ width, height });
      await d.settle(200);
      const m = await marks();
      const png = decodePng(await page.screenshot());
      const at = `s5 teaser at ${width}x${height}`;
      const canvas = rgbOf(m.sys.Canvas);
      const text = rgbOf(m.sys.CanvasText);
      t.eq([m.board.length, m.board[0]?.fill, m.board[0]?.stroke], [1, m.sys.Canvas, m.sys.CanvasText], `${at}: the breadboard corner is Canvas with a CanvasText edge`);
      t.ok(m.holes.length >= 4 && m.holes.every((h) => h.fill === m.sys.CanvasText), `${at}: its holes are CanvasText (${m.holes.length})`);
      const mid = (h) => [(h.box[0] + h.box[2]) / 2, (h.box[1] + h.box[3]) / 2];
      const holesOn = m.holes.filter((h) => near(png, mid(h), text)).length;
      t.ok(holesOn >= m.holes.length * 0.6, `${at}: on the screenshot the holes are drawn in CanvasText where nothing covers them`, `${holesOn}/${m.holes.length}`);
      if (m.board[0]) {
        const [l, top, r, b] = m.board[0].box;
        const pts = [];
        for (let i = 1; i < 12; i += 1) for (let j = 1; j < 6; j += 1) pts.push([l + ((r - l) * i) / 12, top + ((b - top) * j) / 6]);
        const inside = pts.filter((p) => p[0] >= 0 && p[1] >= 0 && p[0] < width && p[1] < height);
        const system = inside.filter((p) => rgbDist(png.pixel(Math.round(p[0]), Math.round(p[1])), canvas) <= 40 || rgbDist(png.pixel(Math.round(p[0]), Math.round(p[1])), text) <= 40).length;
        t.ok(inside.length >= 20 && system >= inside.length * 0.85, `${at}: on the screenshot the board is the page colour and the text colour, not its own paint`, `${system}/${inside.length}`);
      }
      if (width === 960) await shot("s5-teaser-960x681");
    }
  });
}

// The safety bridge (Leo's contract, section 2): each screen shows its line that ties the live virtual bench to
// powering real circuits off, word for word from the canonical copy.
gate("safety-bridge", { timeout: 300000 }, async ({ t, d }) => {
  const BRIDGE = [
    ["l3.s1.text", "On this virtual bench"],
    ["l3.s2.test.simNote", "Virtual tester only: power off real circuits before turning parts around."],
    ["l3.s3.text", "in this virtual tester"],
    ["l3.s3.explain", "before turning an LED circuit on."],
    ["l3.s4.textRepair", "Flip it live on this virtual bench, then inspect powered off next."],
    ["l3.s4.success", "Next, inspect powered off first."],
    ["l3.s4.successRestored", "Next, inspect powered off before testing."],
  ];
  for (const [key, words] of BRIDGE) t.has(L(key), words, `${key} carries the bridge words Leo's contract quotes`);
  for (const key of ["l3.s5.text", "l3.s5.entryLive", "l3.s5.neutralInitial"]) t.ok(/powered off/.test(L(key)), `${key} says the marker is powered off`, L(key));
  let s = await d.snap();
  t.eq(s.text, L("l3.s1.text"), "Screen 1 shows its line");
  await d.passS1();
  await d.toS2Test();
  s = await d.snap();
  t.eq([s.caption2, s.live.includes(L("l3.s2.test.simNote"))], [{ text: L("l3.s2.test.simNote"), hidden: false }, true], "Screen 2's test shows and announces the sim note");
  if (!s.sw) await d.sw();
  await d.flip();
  await d.flip();
  t.eq((await d.snap()).caption2, { text: L("l3.s2.test.simNote"), hidden: false }, "the sim note stays through the test");
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  await d.primary();
  await d.waitScreen("s3");
  s = await d.snap();
  t.eq(s.text, L("l3.s3.text"), "Screen 3 shows its line");
  for (const id of ["long", "short", "flat"]) await d.clue(id);
  await d.flip();
  s = await d.snap();
  t.eq([s.prof, s.live.endsWith(L("l3.s3.explain"))], [L("l3.s3.explain"), true], "Screen 3's explanation is shown and announced");
  await d.primary();
  await d.waitScreen("s4");
  await d.profCheck();
  s = await d.snap();
  t.eq(s.prof, L("l3.s4.textRepair"), "Screen 4's repair shows its line");
  await d.flip();
  s = await d.snap();
  t.eq([s.s4line, s.live.endsWith(L("l3.s4.success"))], [L("l3.s4.success"), true], "Screen 4's success line is shown and announced");
  await d.primary();
  await d.waitScreen("s5");
  s = await d.snap();
  t.eq([s.text, s.live, s.observation, s.sw], [L("l3.s5.text"), L("l3.s5.entryLive"), L("l3.s5.neutralInitial"), false], "Screen 5 shows and announces that the marker starts powered off");
  for (let n = 2; n <= MARKERS; n += 1) {
    await d.solve();
    await d.act("next-marker");
    s = await d.snap();
    t.eq([s.observation, s.sw, s.live], [L("l3.s5.neutralInitial"), false, `${MARKER(n)}. ${L("l3.s5.neutralInitial")}`], `marker ${n} starts powered off, and says so`);
  }
  // The restored line: a detour through an open clip on Screen 4.
  await d.reload();
  await d.toS4();
  await d.profCheck();
  await d.clip("minus");
  await d.flip();
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.lit, s.s4line], [true, L("l3.s4.successRestored")], "Screen 4 after a detour shows the restored line");
});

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
console.log(`The One-Way Light gates at ${GIT.label}: ${selected.length} gates, ${JOBS} at a time, host ${HOST}, copy SHA ${COPY_SHA} (${COPY_KEYS} keys)`);
await Promise.all(
  Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
    while (queue.length) {
      const g = queue.shift();
      const r = await runGate(browser, g);
      results.push(r);
      console.log(`${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(28)} ${String(r.passes).padStart(4)} pass ${String(r.fails).padStart(3)} fail ${r.secs.toFixed(1).padStart(6)} s`);
      for (const line of r.failed.slice(0, 12)) console.log(`     ${line.slice(0, 420)}`);
      if (r.failed.length > 12) console.log(`     ... ${r.failed.length - 12} more in logs/${r.name}.txt`);
    }
  }),
);
await browser.close();
results.sort((a, b) => selected.findIndex((g) => g.name === a.name) - selected.findIndex((g) => g.name === b.name));
const total = results.reduce((n, r) => n + r.passes, 0);
const failed = results.reduce((n, r) => n + r.fails, 0);
const summary = [
  `The One-Way Light gates ${new Date().toISOString()} commit ${GIT.sha}${GIT.dirty ? " plus uncommitted lesson changes" : " (lesson files clean)"} host ${HOST} copy SHA ${COPY_SHA} (${COPY_KEYS} keys)`,
  ...results.map((r) => `${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(28)} ${r.passes} pass ${r.fails} fail ${r.secs} s`),
  `${failed ? "FAILED" : "ALL PASS"}: ${results.length} gates, ${total} checks passed, ${failed} failed, ${((Date.now() - started) / 1000).toFixed(0)} s`,
].join("\n");
writeFileSync(join(OUT, "summary.txt"), `${summary}\n`);
writeFileSync(join(OUT, "summary.json"), `${JSON.stringify({ commit: GIT.sha, commitLabel: GIT.label, uncommitted: GIT.dirty, host: HOST, copySha: COPY_SHA, copyKeys: COPY_KEYS, results }, null, 2)}\n`);
console.log(summary.split("\n").at(-1));
process.exit(failed ? 1 : 0);
