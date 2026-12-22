#!/usr/bin/env node
// Build a Beacon, five screens: browser gates for the private QA route /qa/section1-l4 (item 643).
// Every gate opens its own browser context (seeded Math.random, every host but the dev server blocked), plays the real
// lesson with real pointer clicks and keys, and prints PASS / FAIL lines. Exit code 1 when any check fails.
//
//   node scripts/build-beacon/gates.mjs [--host HOST:PORT] [--out DIR] [--only a,b,prefix*] [--jobs N] [--list]
//
// Needs the dev server on an isolated port (npx vite dev --port 5643 --strictPort --host 127.0.0.1). Browser:
// L4_PLAYWRIGHT_CORE (playwright-core index.mjs) and L4_CHROME (Chromium executable) override the training-pc
// defaults. Evidence goes to --out: logs/<gate>.txt, shots/<gate>/, records/<gate>.json, summary.txt, summary.json.
//
// Gates:
//   s1-*          one kind of reading never opens Continue; no cue on the bare board
//   s2-*          locked steps, arrow keys never commit, dead probes before the commit, each of the three readings
//                 omitted in turn, rail pairs that count for nothing, a trench reading on any row in either order,
//                 wrap-up and Engineering depth closed until the one reconcile pick
//   s2-pair-P-W   all 16 prediction and reason pairs: the targeted line, either reconcile pick, a rail that fits
//   s3-*          cutaway only / zones only stay locked, copper within 0.5 px of every hole, the board takes no input
//   s3-lines-*    the lock line, nudge and stage label follow the work left and whether the cutaway is open now
//   s2-same-side-rows  a4-b5 and f2-h5 count as two rows on one side; a5-f4 (which also crosses the trench) does not
//   s4-*          no build before the worked example, a worked build that cannot be rushed, every guided wrong line
//                 (resistor in one strip, LED in one row, reversed LED, switch off, row mismatch, rail short,
//                 unprotected LED), Continue only on a lit protected beacon, steps that follow the demonstration and
//                 then the learner's own board, cues read from connectivity, seated slots and part bodies that open
//                 the part's actions
//   s5-*          no cue on entry or while placing, every must-never case (switch off, short, unprotected, resistor
//                 bypassed two ways, LED in one strip, LED bypassed, open gap, reversed), either part order, no
//                 jumpers, across the trench, three jumpers, right rails, covered rows, unaided / assisted /
//                 practice / skipped outcomes, hint latch through reset, skip and Replay from start, exhausted
//                 setups, the optional fort-bump preview, each More help line in priority order with its cue, the
//                 safety cutoff latch (+25 recovered, +30 only clean, free with the switch off), long spans on
//                 insulated extension leads
//   routing-*     battery leads and ferrules on the powered rail pair, the power chip, rail names and the fort clip
//                 label, on Screen 4 and all three Screen 5 setups, in both stage layouts
//   tick-*, keys-*  two presses in one tick, double clicks, a solved bench that locks, grid keys and Escape
//   keyboard-run  the whole lesson with Tab, Space, Enter and arrows only
//   s4-switch-chip-truthful, s4-protection-before-polarity, s4-reversed-*   the Screen 4 chip promises the switch only
//                 to a board that will light; an LED straight across the battery rails is sent through the resistor
//                 before polarity; a reversed protected LED gets the same line in either series order
//   rail-feeds-*, unpowered-loop-*   each rail drawn from what feeds it (battery, jumper, nothing), one feed, two,
//                 crossed, covered, mirrored, +30 through bridged rails; a complete loop on the pair with no battery
//   covered-*, s2-radios-quiet, live-repeats   the tab stop never rests under the fort clip; a radio repeats no
//                 announcement; a repeated announcement is new text in a new node
//   lit-core-trench-*, normal-contrast   a lit LED across the trench keeps its core and bar over the row number and a
//                 later jumper; every state mark has 3:1 in normal colours
//   s3-captions-*, stacked-slots-*, mid-width-*, below-minimum-*   captions and tray words inside their borders;
//                 1200 to 1279 px wide stacks at full size when tall enough; smaller windows shrink without spilling
//   s4-bare-far-led, s5-bare-far-led-*, unpowered-loop-s4-led-first   a bare LED across the rails without the battery
//                 is sent through the resistor (either way round, resistor seated, missing or stray, switch off and
//                 on) and is never called a loop to move; a protected loop there, LED first, is
//   rail-polarity-*   what the other pair carries without colour: a sign disc per fed rail (ringed when crossed), the
//                 pair's name, the chip's screen-reader line, the stage label and one live line per change; straight,
//                 crossed and same-side feeds, mirrored, covered, forced light and dark; silence during a rail short
//   covered-grid-keys, s2-radios-after-trench-note, escape-everywhere   arrows step from the focused hole under the
//                 fort clip; a radio pick leaves a trench note alone; Escape closes part actions back to their opener
//                 and cancels a placement from the tray, Cancel and the switch
//   forced-cutoff-dot-*, fifth-minor-*   the cutoff diamond and lit rim in system colours; chip border, lit rim and
//                 Next page target; the battery rail name aside for More help; LED sign halos; the locked next lesson
//   s4-cue-*, s4-far-jumper-*, s4-return-*, s4-row-line-needs-return, s4-row-line-real-*, s4-rail-name-cue,
//   rail-resistor-fed-*, s5-far-jumper-open-*, s5-deal-setup-live-*, sound-button-states, hover-fine-pointer-only
//                 eighth repair: cues checked against the end really seated, no rails advice where a jumper's far
//                 end would trip, the return chip only while the return is missing, the row line only for a real
//                 return jumper, a rail fed through the resistor, each dealt setup said once, the Sound button
//   rail-mixed-feeds-*, s5-mixed-feeds-plus30, s4-advised-return-end-*, s4-advised-feed-end*, s4-short-masks-bare-led,
//   s4-rail-cue-clearance-*   ninth repair: a resistor-fed rail beside a bridged one in both directions (each stripe
//                 its own, the pair's name kept, lit, forced colours ink), one missing end named as one end and
//                 carried out, a short hiding a bare LED, rail cue outlines clear of ferrules and stripes
//   s4-transfer-*  tenth repair: the rails chip and line only where the whole loop can be carried to the battery
//                 rails; Fable's junction on a far rail (built and carried out with real clicks, switch on and off),
//                 the resistor or a jumper across the far rails are only open; a safe loop is carried over, like for
//                 like and swapped; the return jumper in a far rail under the close-the-loop chip
//   zoom-reflow-*, s3-depth-1400x*   one column under 960 px with real-click playthroughs to +30 at 640x360, 720x450
//                 and 320x512; Screen 3 depth open at 1400 px wide from 821 to 860 px tall
//   text-zoom-200-WxH[-review]   the reader's font size doubled at 1280x640, 1280x720, 1024x768 and 1440x900, played
//                 with real clicks to +30: one column on every screen, rail, top bar, bench words and board print
//                 about twice their size, no word cut off, no sideways page scroll, Tab reaches every control and
//                 shows it, the Untested chip inside its card, progress segments 20 px or wider, the solved Screen 5
//                 card whole with its three buttons
//   text-zoom-110/125/150-*   125 % and 150 % take the same one-column layout on every screen; 110 % keeps two panes
//                 with nothing cut off
//   s4-advised-*  Leo's, Astra's and Fable's all-seated Screen 4 boards with the switch on: a true chip and line,
//                 and the move they name carried out with real clicks without tripping the cutoff
//   s5-partial-series-*, s5-parallel-resistor-hint   an LED across the far rails behind its resistor finished with
//                 two jumpers (+30 unhinted, +25 hinted, no cue on the resistor); a resistor beside the LED is still
//                 sent in line, and following the hint lights with no cutoff
//   s4-tapped-*, s5-tapped-*, s4-row-line-rail-leg   a resistor-LED junction on a battery rail (straight or by a
//                 jumper, plus or minus, LED either way, either seating order, all three setups) gets the resistor
//                 chip, line and Hint 2 with no cue at rest and no rails or switch advice; the row line never sends
//                 the jumper into a rail
//   carry-clear-*, covered-short-hint2-*   painted sign discs 2 px or more from the board's rounded face, the stage,
//                 the fort clip and the printed signs; neutral stripes and no disc during a short through the fed
//                 rails; a Hint 2 ring under the clip clear of the clip, its flush feet and the rail outlines
//   play-*        full playthroughs at 1280x640 (normal, reduced, forced, forced+reduced), 1024x768, 1280x800 and
//                 1440x900: rendered hole cells (44 px, tiled, no overlap, each one hit), control sizes and
//                 clearance, rail overflow on every screen and Screen 2 step, label sizes, canonical copy only, no
//                 voltage / resistance value / meter / schematic in DOM, SVG or accessible names, Engineering depth
//                 open, the beacon on the arch, screenshots. Any failed request (a 404 included) fails its gate.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ── Setup ─────────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const HOST = arg("host", "127.0.0.1:5643");
const OUT = arg("out", "/tmp/l4-gates");
const JOBS = Math.max(1, Number(arg("jobs", "4")));
const ONLY = arg("only", "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const PW = process.env.L4_PLAYWRIGHT_CORE ?? "/home/luigi/ohmie-trio/node_modules/playwright-core/index.mjs";
const CHROME = process.env.L4_CHROME ?? "/home/luigi/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome";
const ROUTE = "/qa/section1-l4";

const here = dirname(fileURLToPath(import.meta.url));
const contractSrc = readFileSync(join(here, "../../lib/lesson/buildBeacon/contract.ts"), "utf8");
/** The generated copy contract, key for key (values are one-line JSON strings). */
const L4 = Object.fromEntries([...contractSrc.matchAll(/^\s*"(l4\.[^"]+)":\s*("(?:[^"\\]|\\.)*"),?$/gm)].map((m) => [m[1], JSON.parse(m[2])]));
const COPY_SHA = /Canonical copy SHA-256 ([0-9a-f]{64})/.exec(contractSrc)?.[1] ?? "unknown";
const COPY_KEYS = Object.keys(L4).length;
if (COPY_KEYS !== 292) throw new Error(`contract.ts parse found ${COPY_KEYS} keys, expected 292`);
const L = (key) => {
  if (!(key in L4)) throw new Error(`missing contract key ${key}`);
  return L4[key];
};
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? `{${k}}`);

const COLS = "wxabcdefghijyz";
const CELL_MIN = 44;
const CONTROL_MIN = 44;
const SWITCH_MIN = 48;
const CLEARANCE = 8;
const MIN_LABEL_PX = 10.5;
const EPS = 0.05;
const XP_WORDS = ["+30", "+25"];
const CUE_SELECTORS = [".l4-cue", ".l4-copper", ".l4-zone", ".l4-tag", ".il-prof", ".l4-flash", ".l4-caption:not(.l4-note)", ".l4-hintcue", "[data-hint-cue]"];
const FORBIDDEN = /volt|\b\d+(\.\d+)?\s?(V|mA|A|k|kΩ|Ω)\b|\bohms?\b|Ω|\bmA\b|\bmeters?\b|multimeter|schematic|\belectrons?\b|slider|colou?r.?code/i;
const PREDICT_KEY = 2;
const WHY_KEY = 1;
const UNSURE = 3;
/** The stage layout a window gets: stacked under 1200 px wide, and from 1200 to 1279 px wide when at least 768 px tall. */
const layoutOf = ({ width = 1280, height = 640 }) => (width < 1200 || (width < 1280 && height >= 768) ? "stacked" : "landscape");
const pairKey = (p, w) => {
  const whyKey = w === WHY_KEY;
  if (p === PREDICT_KEY) return whyKey ? "l4.s2.fb.bothMatched" : w === UNSURE ? "l4.s2.fb.outcomeUncertainWhy" : "l4.s2.fb.outcomeOnly";
  if (p === UNSURE) return whyKey ? "l4.s2.fb.uncertainWithReason" : "l4.s2.fb.uncertainExplored";
  return whyKey ? "l4.s2.fb.reasonOnly" : "l4.s2.fb.neitherMatched";
};
const PREDICT = [0, 1, 2, 3].map((i) => L(`l4.s2.predict.opt${i}`));
const WHY = [0, 1, 2, 3].map((i) => L(`l4.s2.why.opt${i}`));
const RECONCILE = [0, 1].map((i) => L(`l4.s2.reconcile.opt${i}`));
const HINT2 = ["l4.s5.hint2Switch", "l4.s5.hint2Short", "l4.s5.hint2Unprotected", "l4.s5.hint2LedBypassed", "l4.s5.hint2LedSameRail", "l4.s5.hint2LedJumperBypassUnique", "l4.s5.hint2LedJumperBypass", "l4.s5.hint2Polarity", "l4.s5.hint2Open"].map(L);
const SETUP_TEXT = { standard: L("l4.s5.text"), covered: L("l4.s5.textCovered"), rightPower: L("l4.s5.textRightPower") };
const SETUP_ARIA = { standard: L("l4.s5.setupLeftRailsAria"), covered: L("l4.s5.setupClipRailsAria"), rightPower: L("l4.s5.setupRightRailsAria") };
/** What must not be on the page, in any text, accessible name or live line, before the Screen 2 reconcile pick. */
const S2_ANSWERS = [L("l4.s2.reconcile.explain"), L("l4.s2.eng"), L("l4.s2.badgeFits"), L("l4.s2.badgeCheck")];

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
    return this.ok(list.length === 0, label, list.slice(0, 8).join(" | ").slice(0, 600));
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

const storageSnapshot = (page) => page.evaluate(() => JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort(), document.cookie]));

async function openPage(browser, { width = 1280, height = 640, reduced = false, forced = false, scheme = "light", query = "", seed = 7 }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? "reduce" : "no-preference",
    forcedColors: forced ? "active" : "none",
    colorScheme: scheme,
  });
  const blocked = [];
  const writes = [];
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
  page.on("response", (r) => {
    if (r.status() < 400 || new URL(r.url()).host !== HOST) return;
    // Every failed request fails the gate, the lesson's sounds and the app icon included (public/curriculum and
    // public/brand are linked into a worktree by `npm run link-curriculum`).
    errors.push(`${r.status()} ${new URL(r.url()).pathname}`);
  });
  page.on("request", (r) => {
    if (r.method() !== "GET" && new URL(r.url()).host === HOST && !/\/(_next|__nextjs|@|__)/.test(new URL(r.url()).pathname)) writes.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  await page.goto(`http://${HOST}${ROUTE}${query}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".l4-root", { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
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
      const own = (el) => (el ? [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim() : null);
      const primary = q('[data-primary="true"]');
      const a = document.activeElement;
      const bench = q(".l4-bench");
      const hintEl = q("[data-hint]");
      const solvedEl = q("[data-solved]");
      const sw = q('[data-action="switch"]');
      const prof = q('[data-action="prof-build"]');
      return {
        screen: q(".l4-root").dataset.screen,
        layout: q(".l4-root").dataset.layout,
        step: q(".il5-step")?.dataset.step ?? null,
        pill: txt(".il-pill"),
        pillLit: q(".il-pill")?.dataset.lit === "true",
        benchState: bench?.dataset.benchState ?? null,
        power: bench?.dataset.power ?? null,
        blocked: bench?.dataset.blocked ?? null,
        live: txt("p[data-live]"),
        heading: txt(".il5-heading .sr-only"),
        mode: txt(".il5-heading .il-phase"),
        progress: q(".sio-progress")?.getAttribute("aria-label") ?? null,
        segs: all(".sio-seg").map((e) => e.dataset.state[0]).join(""),
        primary: primary ? { label: primary.textContent.trim(), ready: primary.getAttribute("aria-disabled") !== "true" } : null,
        lock: txt(".il-lock-line"),
        lockedChip: !!q(".il-chip-lock"),
        chips: Object.fromEntries(all(".il-chip[data-chip]").map((e) => [e.dataset.chip, e.dataset.state ?? "lock"])),
        chipText: Object.fromEntries(all(".il-chip[data-chip]").map((e) => [e.dataset.chip, e.textContent.trim()])),
        rail: q(".sio-rail").innerText.replace(/\s+/g, " ").trim(),
        text: txt(".il-card-body .il-text"),
        prompt: own(q(".il-prompt")),
        promptDone: q(".il-prompt")?.dataset.done ?? null,
        s1after: txt('[data-s1-after="true"]'),
        s4line: txt('[data-s4-line="true"]'),
        nudge: txt('[data-nudge="true"]'),
        prof: all(".il-prof-text").map((e) => e.textContent.trim()),
        profSteps: all(".il5-prof-steps li").map((e) => e.dataset.state),
        profBtn: prof ? { resting: prof.getAttribute("aria-disabled") === "true" } : null,
        sw: sw ? { on: sw.getAttribute("aria-checked") === "true", locked: sw.getAttribute("aria-disabled") === "true", text: sw.textContent.trim() } : null,
        tray: all(".l4-tray[data-part]").map((e) => e.dataset.part),
        placing: q("[data-placing]") ? { part: q("[data-placing]").dataset.placing, text: q("[data-placing]").textContent.trim() } : null,
        menu: q("[data-menu]") ? { part: q("[data-menu]").dataset.menu, items: all("[data-menu] [data-action]").map((e) => e.dataset.action) } : null,
        seated: all("[data-seated]").map((e) => e.dataset.seated).sort(),
        inHand: all(".l4-inhand").length,
        ledLit: q(".l4-led")?.dataset.lit ?? null,
        cutoffMark: !!q(".l4-cutoff"),
        tester: q("[data-tester]")?.dataset.tester ?? null,
        probes: all("[data-probe]").map((e) => e.dataset.probe).sort().join(""),
        holesOff: all('.l4-hole[aria-disabled="true"]').length,
        roving: all('.l4-hole[tabindex="0"]').map((e) => e.dataset.hole),
        hint: hintEl ? { level: hintEl.dataset.hint, text: hintEl.textContent.trim() } : null,
        hintBtn: txt('[data-action="hint"]'),
        solved: solvedEl ? { outcome: solvedEl.dataset.solved, line: solvedEl.textContent.trim() } : null,
        observation: q(".il-observation") ? { state: q(".il-observation").dataset.observation, text: txt(".il-observation") } : null,
        results: all(".il-result").map((e) => e.textContent.trim()),
        deal: txt('[data-action="deal"]'),
        restart: !!q('[data-action="restart"]'),
        comingSoon: q('[data-action="coming-soon"]')?.getAttribute("aria-disabled") ?? null,
        upnext: txt(".sio-upnext-text"),
        vignette: q("[data-vignette]")?.dataset.vignette ?? null,
        vignetteLabel: q("[data-vignette]")?.getAttribute("aria-label") ?? null,
        bumpBtn: txt('[data-action="bump"]'),
        resetBtn: q('[data-action="reset-board"]') ? { resting: q('[data-action="reset-board"]').getAttribute("aria-disabled") === "true" } : null,
        clip: !!q("[data-clip]"),
        cutaway: q("[data-board]")?.dataset.cutaway ?? null,
        cutawayPressed: q('[data-action="cutaway"]')?.getAttribute("aria-pressed") ?? null,
        caption: q(".l4-caption:not(.l4-note)") ? { zone: q(".l4-caption:not(.l4-note)").dataset.zoneCaption, text: txt(".l4-caption:not(.l4-note)") } : null,
        note: txt("[data-extension-note]"),
        slots: all(".l4-slot[data-part]").map((e) => `${e.dataset.part}:${e.dataset.slot}`),
        seatedSlots: Object.fromEntries(all(".l4-seated-slot").map((e) => [e.dataset.part, { text: e.textContent.replace(/\s+/g, " ").replace("✓", "").trim(), name: e.getAttribute("aria-label"), open: e.getAttribute("aria-expanded") }])),
        trayGroup: q("[data-tray]") ? { role: q("[data-tray]").getAttribute("role"), name: q("[data-tray]").getAttribute("aria-label"), buttons: all("[data-tray] button").length } : null,
        menuName: q("[data-menu]")?.getAttribute("aria-label") ?? null,
        menuText: all("[data-menu] [data-action]").map((e) => e.textContent.trim()),
        powerChip: q('[data-chip="power"]') ? { side: q('[data-chip="power"]').dataset.powerSide, text: txt('[data-chip="power"]') } : null,
        railNames: Object.fromEntries(all("[data-rail-name]").map((e) => [e.dataset.railName, { powered: e.dataset.powered, text: e.textContent.trim() }])),
        railsPowered: all('[data-rail][data-powered="true"]').map((e) => e.dataset.rail).sort(),
        leads: q("[data-leads]")?.dataset.leads ?? null,
        ferrules: all("[data-ferrule]").map((e) => e.dataset.ferrule).sort(),
        clipLabel: txt(".l4-clip-label"),
        stageLabel: q(".l4-stage svg.il-art")?.getAttribute("aria-label") ?? null,
        profPhase: q(".il5-prof-steps")?.dataset.phase ?? null,
        cues: all("[data-cue]").map((e) => e.dataset.cue).sort(),
        hintAbout: hintEl?.dataset.hintAbout ?? null,
        hintCues: all(".l4-hintcue, [data-hint-cue]").map((e) => (e.dataset.hintCue === "true" ? e.dataset.action || e.dataset.part : `${e.dataset.hintCue}:${e.dataset.hintPart ?? ""}`)).sort(),
        extended: all('[data-seated][data-extended="true"]').map((e) => e.dataset.seated).sort(),
        extLeads: all("[data-ext-lead]").length,
        selected: all(".l4-selected").length,
        zonesSeen: all("[data-zone-btn]").filter((e) => e.dataset.seen === "true").map((e) => e.dataset.zoneBtn),
        depthToggle: !!q(".il-depth-toggle"),
        depthLocked: !!q(".il-depth-locked"),
        depthText: txt(".il-depth-text"),
        reconcileBtns: all("[data-reconcile]").length,
        evidence: all(".il-evidence").map((e) => ({ picked: e.dataset.picked === "true", fits: e.dataset.fits === "true", badge: e.querySelector(".il-badge").textContent.trim() })),
        pair: q(".il5-pair")?.dataset.pair ?? null,
        pairText: txt(".il5-pair"),
        guessChip: txt(".il-guess-chip"),
        guess: txt(".il-guess p"),
        tags: all(".l4-tag").map((e) => e.dataset.tag),
        h1: all("h1").map((e) => e.textContent.trim()),
        skip: !!q('[data-action="skip"]'),
        radios: all('.il-options input[type="radio"]').map((e) => e.checked),
        focus: !a || a === document.body ? "body" : a.dataset.hole || a.id || a.dataset.action || a.dataset.part || a.dataset.zoneBtn || (a.dataset.primary ? "primary" : "") || (a.dataset.step ? "step" : "") || a.dataset.reconcile || a.name || a.className || a.tagName,
      };
    });
  /** A real pointer click on the element's centre. No actionability wait, so locked (aria-disabled) controls get it too. */
  const poke = async (selector) => {
    const loc = page.locator(selector).first();
    let box = await loc.boundingBox();
    const view = page.viewportSize();
    if (box && (box.y + box.height > view.height || box.y < 0 || box.x < 0 || box.x + box.width > view.width)) {
      await loc.scrollIntoViewIfNeeded();
      box = await loc.boundingBox();
    }
    if (!box) throw new Error(`no box for ${selector}`);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await settle();
  };
  const waitScreen = (s) => page.waitForFunction((s) => document.querySelector(".l4-root")?.dataset.screen === s, s, { timeout: 8000 });
  const hole = (id) => poke(`[data-hole="${id}"]`);
  const holes = async (...ids) => {
    for (const id of ids) await hole(id);
  };
  const primary = () => poke('[data-primary="true"]');
  const act = (name) => poke(`[data-action="${name}"]`);
  const pick = async (group, index) => {
    await poke(`.il-options label:nth-of-type(${index + 1})`);
    void group;
  };
  /** Several elements clicked inside one task, in order. */
  const sameTick = (selectors) =>
    page.evaluate((selectors) => {
      for (const s of selectors) document.querySelector(s)?.click();
    }, selectors);
  const skipTo = async (screen) => {
    while ((await snap()).screen !== screen) await act("skip");
    await settle(120);
  };
  /** Take a part off the tray and seat both legs. */
  const place = async (part, a, b) => {
    await poke(`.l4-tray[data-part="${part}"]`);
    await holes(a, b);
  };
  /** Open a seated part's actions from one of its legs and press one. */
  const menu = async (legHole, action) => {
    if (!(await page.locator("[data-menu]").count())) await hole(legHole);
    await poke(`[data-menu] [data-action="${action}"]`);
  };
  const setSwitch = async (on) => {
    if ((await snap()).sw?.on !== on) await act("switch");
  };

  const s1 = async () => {
    await holes("a1", "b1", "a3");
    await primary();
    await waitScreen("s2");
  };
  /** The three required readings from a bare bench: half-row (c4, e4), across the trench (f4, e4), then two rows on
   * one side in different columns (lift both, then a4 and b5). */
  const s2Readings = () => holes("c4", "e4", "f4", "f4", "e4", "a4", "b5");
  const s2 = async (p = PREDICT_KEY, w = WHY_KEY, r = 0) => {
    await pick("predict", p);
    await primary();
    await pick("why", w);
    await primary();
    await s2Readings();
    await primary();
    await poke(`[data-reconcile="${r}"]`);
    await primary();
    await waitScreen("s3");
  };
  const s3 = async () => {
    await act("cutaway");
    for (const zone of ["row", "trench", "rail"]) await poke(`[data-zone-btn="${zone}"]`);
    await primary();
    await waitScreen("s4");
  };
  /** Professor Ohmie's worked build to its end: static steps take one press each, the animated build runs itself. */
  const s4Demo = async () => {
    await act("prof-build");
    if (reduced) for (let i = 0; i < 4; i += 1) await act("prof-build");
    await page.waitForSelector('.l4-tray[data-part="led"]', { timeout: 12000 });
    await settle(80);
  };
  const s4 = async () => {
    await s4Demo();
    await place("led", "b3", "b5");
    await place("jumper1", "c5", "x5");
    await act("switch");
    await primary();
    await waitScreen("s5");
  };
  const toS5 = async () => {
    await s1();
    await s2();
    await s3();
    await s4();
    await settle(120);
  };
  /** Column and row names for the dealt board: the powered rail pair, the nearest grid columns, the first open rows. */
  const board = async () => {
    const s = await snap();
    const right = s.power === "RP";
    const r0 = s.blocked ? 5 : 1;
    return {
      variant: s.blocked ? "covered" : right ? "rightPower" : "standard",
      P: right ? "y" : "w",
      M: right ? "z" : "x",
      /** Grid columns on the powered side, nearest the rails first; then the far side, nearest the trench first. */
      g: right ? ["j", "i", "h", "g", "f"] : ["a", "b", "c", "d", "e"],
      far: right ? ["e", "d", "c", "b", "a"] : ["f", "g", "h", "i", "j"],
      r: [r0, r0 + 1, r0 + 2, r0 + 3, r0 + 4],
    };
  };
  /** The standard solve: resistor from plus, LED down two rows, jumper back to minus, switch on. */
  const solve = async () => {
    const b = await board();
    await place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
    await place("led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`);
    await place("jumper1", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`);
    await setSwitch(true);
    await settle(120);
    return b;
  };
  return { snap, poke, settle, waitScreen, hole, holes, primary, act, pick, sameTick, skipTo, place, menu, setSwitch, s1, s2, s2Readings, s3, s4, s4Demo, toS5, board, solve };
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
      await page.waitForTimeout(g.opts.reduced ? 120 : 380);
      n += 1;
      await page.screenshot({ path: join(shotDir, `${String(n).padStart(2, "0")}-${name}.png`) });
    };
    const work = g.fn({ t, page, d, shot, opts: g.opts, errors });
    let timer;
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`gate timed out after ${g.opts.timeout ?? 240000} ms`)), g.opts.timeout ?? 240000);
    });
    await Promise.race([work, limit]).finally(() => clearTimeout(timer));
    t.ok(errors.length === 0, "no console or page errors and no failed requests", errors.join(" | ").slice(0, 400));
    // The QA route saves nothing and sends nothing: storage as it was after load, no write requests.
    t.ok((await storageSnapshot(page)) === session.storage, "local storage, session storage and cookies unchanged by the lesson");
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

/** Rendered boxes: every hole cell, every other control, the rail, the page and the smallest label. */
function geoProbe(page) {
  return page.evaluate(() => {
    const box = (e) => {
      const b = e.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height };
    };
    const hitAt = (e) => {
      const b = e.getBoundingClientRect();
      const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      return !!top && (top === e || e.contains(top));
    };
    const shown = (e) => {
      const b = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return b.width > 0 && b.height > 0 && cs.visibility !== "hidden" && cs.display !== "none";
    };
    const root = document.querySelector(".l4-root");
    const holes = [...root.querySelectorAll(".l4-hole")].map((e) => ({ id: e.dataset.hole, ...box(e), hit: hitAt(e) }));
    const name = (e) => e.dataset.action || e.dataset.part || e.dataset.zoneBtn || (e.dataset.primary ? "primary" : "") || (e.dataset.reconcile ? `reconcile${e.dataset.reconcile}` : "") || e.getAttribute("aria-label") || e.className.split(" ").slice(0, 2).join(".") || e.tagName;
    const controls = [...root.querySelectorAll("button:not(.l4-hole), a[href], label.il-option")].filter(shown).map((e) => ({ name: name(e), sw: e.getAttribute("role") === "switch", ...box(e), hit: hitAt(e) }));
    const svg = root.querySelector(".l4-stage svg");
    const scale = svg ? svg.getBoundingClientRect().width / svg.viewBox.baseVal.width : 1;
    const labels = [];
    for (const e of root.querySelectorAll("svg text")) {
      if (!e.textContent.trim() || !shown(e)) continue;
      const own = e.ownerSVGElement;
      const k = own === svg ? scale : own.getBoundingClientRect().width / (own.viewBox.baseVal.width || own.getBoundingClientRect().width);
      labels.push({ text: e.textContent.trim().slice(0, 24), px: parseFloat(getComputedStyle(e).fontSize) * k });
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const e = n.parentElement;
      if (!n.textContent.trim() || e.closest("svg") || e.closest(".sr-only") || !shown(e)) continue;
      labels.push({ text: n.textContent.trim().slice(0, 24), px: parseFloat(getComputedStyle(e).fontSize) });
    }
    labels.sort((a, b) => a.px - b.px);
    const body = root.querySelector(".il-card-body");
    const stage = root.querySelector(".l4-stage");
    return {
      holes,
      controls,
      scale,
      stage: stage ? box(stage) : null,
      smallest: labels[0] ?? null,
      rail: { scroll: body.scrollHeight, client: body.clientHeight },
      doc: { sh: document.documentElement.scrollHeight, ih: innerHeight, sw: document.documentElement.scrollWidth, iw: innerWidth },
    };
  });
}

const gap = (a, b) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));

function geoChecks(t, g, where) {
  const { holes, controls } = g;
  t.eq(holes.length, 140, `${where}: 140 hole cells`);
  const minW = Math.min(...holes.map((h) => h.w));
  const minH = Math.min(...holes.map((h) => h.h));
  t.ok(minW >= CELL_MIN - EPS && minH >= CELL_MIN - EPS, `${where}: every hole cell is at least 44 x 44 px as rendered`, `min ${minW.toFixed(2)} x ${minH.toFixed(2)}`);
  const overlaps = [];
  for (let i = 0; i < holes.length; i += 1) for (let j = i + 1; j < holes.length; j += 1) if (gap(holes[i], holes[j]) < -EPS) overlaps.push(`${holes[i].id}/${holes[j].id}`);
  t.none(overlaps, `${where}: no two hole cells overlap`);
  t.none(holes.filter((h) => !h.hit).map((h) => h.id), `${where}: the centre of every hole cell hits that cell`);
  const small = controls.filter((c) => c.w < (c.sw ? SWITCH_MIN : CONTROL_MIN) - EPS || c.h < (c.sw ? SWITCH_MIN : CONTROL_MIN) - EPS).map((c) => `${c.name} ${c.w.toFixed(1)}x${c.h.toFixed(1)}`);
  t.none(small, `${where}: every control is at least 44 x 44 px (switch 48)`);
  t.none(controls.filter((c) => !c.hit).map((c) => c.name), `${where}: the centre of every control hits that control`);
  const close = [];
  for (let i = 0; i < controls.length; i += 1) for (let j = i + 1; j < controls.length; j += 1) if (gap(controls[i], controls[j]) < CLEARANCE - EPS) close.push(`${controls[i].name}/${controls[j].name} ${gap(controls[i], controls[j]).toFixed(1)}`);
  t.none(close, `${where}: 8 px clearance between controls`);
  const onGrid = [];
  for (const c of controls) for (const h of holes) if (gap(c, h) < CLEARANCE - EPS) onGrid.push(`${c.name}/${h.id} ${gap(c, h).toFixed(1)}`);
  t.none(onGrid, `${where}: 8 px clearance between controls and hole cells`);
  t.ok(g.rail.scroll <= g.rail.client + 1, `${where}: the rail fits without scrolling`, `${g.rail.scroll} > ${g.rail.client}`);
  t.ok(g.doc.sh <= g.doc.ih + 1 && g.doc.sw <= g.doc.iw + 1, `${where}: the page does not scroll`, JSON.stringify(g.doc));
  t.ok(!g.smallest || g.smallest.px >= MIN_LABEL_PX - 0.01, `${where}: no label under 10.5 px`, JSON.stringify(g.smallest));
  return { cell: [Number(minW.toFixed(2)), Number(minH.toFixed(2))], scale: Number(g.scale.toFixed(3)), stage: g.stage && [Math.round(g.stage.w), Math.round(g.stage.h)], rail: [g.rail.scroll, g.rail.client], smallest: g.smallest && Number(g.smallest.px.toFixed(2)) };
}

/** Visible text nodes that are not canonical copy, and every forbidden word in DOM text, SVG text and names. */
function copyProbe(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".l4-root");
    const visible = [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent.replace(/\s+/g, " ").trim();
      if (!text) continue;
      visible.push({ text, hidden: !!n.parentElement.closest(".sr-only, [aria-hidden='true']"), live: !!n.parentElement.closest("p[data-live]") });
    }
    const names = [];
    for (const e of document.querySelectorAll("*")) for (const attr of ["aria-label", "aria-description", "title", "alt", "placeholder"]) if (e.getAttribute(attr)) names.push(e.getAttribute(attr));
    return { visible, names, all: document.body.innerText };
  });
}

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const TEMPLATES = Object.values(L4)
  .filter((v) => /\{\w+\}/.test(v))
  .map((v) => new RegExp(`^${escapeRe(v).replace(/\\\{\w+\\\}/g, ".+")}$`));
const EXACT = new Set(Object.values(L4));
const GLYPHS = /^(✓|→|○|▸|▾|🔒︎|✕|🔊|🔇|[a-j]|[1-9]|10|[AB]|\/)$/u;
const JUMPER_NAME = new RegExp(`^${escapeRe(L("l4.canvas.jumperWire"))} [123]$`);
const canonical = (text) => EXACT.has(text) || GLYPHS.test(text) || JUMPER_NAME.test(text) || TEMPLATES.some((re) => re.test(text));

async function copyChecks(t, page, where) {
  const c = await copyProbe(page);
  t.none([...new Set(c.visible.filter((v) => !v.live && !canonical(v.text)).map((v) => v.text))], `${where}: every word on screen is canonical copy`);
  const bad = [...c.visible.map((v) => v.text), ...c.names].filter((s) => FORBIDDEN.test(s));
  t.none([...new Set(bad)], `${where}: no voltage, resistance value, meter or schematic in DOM, SVG or accessible names`);
}

/** Which of the Screen 2 answers are on the page: in any text node (hidden ones too), any accessible name or
 * description, or the live line. */
function answerProbe(page) {
  return page.evaluate((answers) => {
    const hay = [document.body.textContent];
    for (const e of document.querySelectorAll("*")) for (const attr of ["aria-label", "aria-description", "title", "alt"]) if (e.getAttribute(attr)) hay.push(e.getAttribute(attr));
    const all = hay.join(" \n ").replace(/\s+/g, " ");
    return answers.filter((a) => all.includes(a));
  }, S2_ANSWERS);
}

/** Rendered boxes of the power art: leads, ferrules, the holder, rail names, the fort clip, and the hole cells they
 * are measured against. */
function powerProbe(page) {
  return page.evaluate(() => {
    const box = (e) => {
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return { x: b.x, y: b.y, w: b.width, h: b.height };
    };
    const q = (s) => document.querySelector(s);
    const all = (s) => [...document.querySelectorAll(s)];
    const cell = (id) => box(q(`[data-hole="${id}"]`));
    const board = q("[data-board]");
    const leads = q("[data-leads]");
    return {
      scale: q(".l4-stage svg.il-art").getBoundingClientRect().width / q(".l4-stage svg.il-art").viewBox.baseVal.width,
      board: box(board?.querySelector("rect")),
      holder: box(q("[data-holder] rect")),
      leadsAfterBoard: !!board && !!leads && !!(board.compareDocumentPosition(leads) & Node.DOCUMENT_POSITION_FOLLOWING),
      leads: all("[data-lead]").map((g) => ({ side: g.dataset.lead, rail: g.dataset.leadRail, wire: box(g.querySelector(".l4-lead-wire")), ferrule: box(g.querySelector(".l4-ferrule")), stroke: getComputedStyle(g.querySelector(".l4-lead-wire")).stroke })),
      cells: Object.fromEntries(["w10", "x10", "y10", "z10", "w1", "z1", "w5", "z5"].map((id) => [id, cell(id)])),
      names: all("[data-rail-name]").map((e) => ({ side: e.dataset.railName, powered: e.dataset.powered, text: e.textContent.trim(), box: box(e) })),
      clip: box(q("[data-clip] rect")),
      clipPlate: box(q(".l4-clip-plate")),
      clipLabel: box(q(".l4-clip-label")),
      stripes: all("[data-rail]").map((g) => ({ rail: g.dataset.rail, powered: g.dataset.powered, dash: getComputedStyle(g.querySelector(".l4-rail-stripe")).strokeDasharray, width: parseFloat(getComputedStyle(g.querySelector(".l4-rail-stripe")).strokeWidth) })),
    };
  });
}

const inside = (inner, outer, slack = 0.75) => !!inner && !!outer && inner.x >= outer.x - slack && inner.y >= outer.y - slack && inner.x + inner.w <= outer.x + outer.w + slack && inner.y + inner.h <= outer.y + outer.h + slack;

/** The powered rail pair is plain to see: leads over the board ending in ferrules under their own rails, the chip,
 * both rail names, and the stage's accessible name. */
async function powerChecks(t, page, d, where, side, layout) {
  const s = await d.snap();
  const g = await powerProbe(page);
  const [plus, minus] = side === "left" ? ["LP", "LM"] : ["RP", "RM"];
  const [pc, mc] = side === "left" ? ["w", "x"] : ["y", "z"];
  t.eq([s.leads, s.ferrules, s.railsPowered], [side, [minus, plus].sort(), [minus, plus].sort()], `${where}: both leads end on the ${side} rail pair, and only that pair is drawn powered`);
  t.eq(s.powerChip, { side, text: L(side === "left" ? "l4.canvas.leftRailsPowered" : "l4.canvas.rightRailsPowered") }, `${where}: the status row names the powered rails`);
  const other = side === "left" ? "right" : "left";
  const named = { [side]: { powered: "true", text: L(side === "left" ? "l4.canvas.leftRailsPowered" : "l4.canvas.rightRailsPowered") }, [other]: { powered: "false", text: L("l4.canvas.railUnpowered") } };
  // A name with no clear stretch on its pair is left out (the chip, stripes and ferrules still tell); a name that is
  // drawn says the right thing.
  for (const pair of ["left", "right"]) {
    if (s.railNames[pair]) t.eq(s.railNames[pair], named[pair], `${where}: the ${pair} rail pair's name on the board says ${named[pair].powered === "true" ? "powered" : "unpowered"}`);
    else t.ok(s.seated.length > 0, `${where}: the ${pair} rail pair's name is left out only with parts on the board`);
  }
  t.eq(g.stripes.map((x) => [x.rail, x.powered]).sort(), [[plus, "true"], [minus, "true"], ...(side === "left" ? [["RP", "false"], ["RM", "false"]] : [["LP", "false"], ["LM", "false"]])].sort(), `${where}: the stripes mark the battery pair powered and the other pair unpowered`);
  t.has(s.stageLabel, L(side === "left" ? (s.blocked ? "l4.s5.setupClipRailsAria" : "l4.s5.setupLeftRailsAria") : "l4.s5.setupRightRailsAria").replace(/\.$/, ""), `${where}: the stage's accessible name says where the two AA cells are wired`);
  t.ok(g.leadsAfterBoard, `${where}: the leads are painted after the board, so nothing on it hides them`);
  for (const lead of g.leads) {
    const col = lead.side === "plus" ? pc : mc;
    const cell = g.cells[`${col}10`];
    const fx = lead.ferrule.x + lead.ferrule.w / 2;
    t.eq(lead.rail, lead.side === "plus" ? plus : minus, `${where}: the ${lead.side} lead is the ${lead.side === "plus" ? plus : minus} lead`);
    t.ok(Math.abs(fx - (cell.x + cell.w / 2)) <= 0.75, `${where}: the ${lead.side} ferrule sits under its own rail's row 10 hole`, `ferrule x ${fx.toFixed(1)}, hole x ${(cell.x + cell.w / 2).toFixed(1)}`);
    t.ok(lead.ferrule.y > cell.y + cell.h / 2 && lead.ferrule.y < cell.y + cell.h && lead.ferrule.h >= 8 * g.scale, `${where}: the ${lead.side} ferrule rises into row 10's cell, below the hole`, JSON.stringify([lead.ferrule, cell]));
    t.ok(inside(lead.ferrule, g.board), `${where}: the ${lead.side} ferrule is on the board`);
    // The wire runs from inside the holder's width (or its edge) to the ferrule.
    t.ok(lead.wire.x <= fx + 2 && lead.wire.x + lead.wire.w >= fx - 2, `${where}: the ${lead.side} wire reaches its ferrule`, JSON.stringify([lead.wire, fx]));
    t.ok(lead.wire.x >= g.holder.x - 1 && lead.wire.x <= g.holder.x + g.holder.w + 1, `${where}: the ${lead.side} wire leaves the battery holder`, JSON.stringify([lead.wire, g.holder]));
    t.ok(Math.max(lead.wire.w, lead.wire.h) >= 8 * g.scale && lead.stroke !== "none", `${where}: the ${lead.side} wire is drawn`, JSON.stringify(lead.wire));
    if (layout === "stacked" && side === "right") {
      const leftRails = g.cells.x10;
      t.ok(lead.wire.x > leftRails.x + leftRails.w, `${where}: the ${lead.side} wire never points at the unpowered left rails`, `wire starts ${lead.wire.x.toFixed(1)}, left rails end ${(leftRails.x + leftRails.w).toFixed(1)}`);
    }
  }
  const [p, m] = ["plus", "minus"].map((k) => g.leads.find((l) => l.side === k));
  t.ok(Math.abs(p.ferrule.x - m.ferrule.x) >= 40 * g.scale, `${where}: the two ferrules sit one rail apart`);
  for (const name of g.names) {
    t.ok(inside(name.box, g.board), `${where}: the ${name.side} rail name is on the board`, JSON.stringify(name.box));
    t.ok(!g.clip || name.box.y >= g.clip.y + g.clip.h - 0.5, `${where}: the fort clip does not cover the ${name.side} rail name`, JSON.stringify([name.box, g.clip]));
    // Upright in the gap between its two rail columns: clear of both columns' hole recesses.
    const between = name.side === "left" ? g.cells.w5.x + g.cells.w5.w : g.cells.z5.x;
    t.ok(name.box.x >= between - 15 * g.scale && name.box.x + name.box.w <= between + 15 * g.scale && name.box.h > name.box.w, `${where}: the ${name.side} rail name runs upright between its two rail columns, clear of their holes`, JSON.stringify([name.box, between]));
  }
  for (const stripe of g.stripes) {
    const powered = stripe.rail === plus || stripe.rail === minus;
    t.ok(powered ? stripe.dash === "none" && stripe.width >= 4 : stripe.dash !== "none", `${where}: rail ${stripe.rail} is drawn ${powered ? "solid and heavy" : "dashed"}`, JSON.stringify(stripe));
  }
  if (s.blocked) {
    t.eq(s.clipLabel, L("l4.canvas.mountClipLabel"), `${where}: the fort clip is labelled`);
    t.ok(inside(g.clipLabel, g.clipPlate) && inside(g.clipPlate, g.clip), `${where}: the clip's label sits on its plate, on the clip`, JSON.stringify([g.clipLabel, g.clipPlate]));
  } else t.eq(s.clipLabel, null, `${where}: no clip, no clip label`);
  return g;
}

function cueProbe(page) {
  return page.evaluate((selectors) => selectors.filter((s) => document.querySelector(s)), CUE_SELECTORS);
}

/** Cutaway: every spring jaw's centre against the centre of the hole cell above it, in rendered px. */
function copperProbe(page) {
  return page.evaluate(() => {
    const centre = (e) => {
      const b = e.getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    };
    const holes = [...document.querySelectorAll(".l4-hole")].map((e) => ({ id: e.dataset.hole, ...centre(e) }));
    const jaws = [...document.querySelectorAll(".l4-copper-layer .l4-jaw")].map(centre);
    let worst = 0;
    const used = new Set();
    for (const j of jaws) {
      let best = null;
      for (const h of holes) {
        const dist = Math.hypot(h.x - j.x, h.y - j.y);
        if (!best || dist < best.dist) best = { id: h.id, dist };
      }
      used.add(best.id);
      worst = Math.max(worst, best.dist);
    }
    const strips = [...document.querySelectorAll(".l4-copper-layer [data-copper]")].map((e) => e.dataset.copper);
    return { jaws: jaws.length, holesCovered: used.size, worst, strips: strips.length, wall: !!document.querySelector(".l4-trench-wall") };
  });
}

const noCredit = (t, s, where) => {
  t.eq([s.solved, s.results, s.deal, s.vignette], [null, [], null, null], `${where}: not solved, no result line, no next board, no fort entrance`);
  t.lacks(s.rail, XP_WORDS, `${where}: no XP on the rail`);
};

// ── Screen 1 ──────────────────────────────────────────────────────────────────

gate("s1-connected-only", {}, async ({ t, d, page }) => {
  let s = await d.snap();
  t.eq([s.screen, s.pill, s.tester, s.primary], ["s1", L("l4.canvas.breadboard"), "idle", { label: L("l4.runner.continue"), ready: false }], "Screen 1 opens on a bare board with Continue locked");
  t.none(await cueProbe(page), "Screen 1 entry: no copper, no cue, no tag, no Professor");
  t.eq([s.sw, s.tray, s.holesOff], [null, [], 0], "no battery, no parts: 140 live holes and two probes");
  await d.holes("a1", "b1");
  s = await d.snap();
  t.eq([s.tester, s.pill, s.chips], ["lit", L("l4.status.probeConnected"), { connected: "done", gap: "todo" }], "a1 and b1 light the tester");
  t.has(s.live, fill(L("l4.s1.liveConnected"), { holeA: "a1", holeB: "b1" }), "the connected reading is announced with both holes");
  await d.holes("e1", "c1");
  // Lift both probes (no reading), then two holes of one rail.
  await d.holes("e1", "c1", "w2", "w9");
  s = await d.snap();
  t.eq([s.chips, s.primary.ready, s.lock, s.s1after], [{ connected: "done", gap: "todo" }, false, L("l4.s1.lockContinue"), null], "more connected pairs (a row strip, a rail) never open Continue");
  await d.primary();
  s = await d.snap();
  t.eq(s.screen, "s1", "a press on the locked Continue stays on Screen 1");
  t.none(await cueProbe(page), "after probing: still no copper, cue or tag");
  await d.hole("a5");
  s = await d.snap();
  t.eq([s.tester, s.chips, s.primary.ready, s.s1after], ["dark", { connected: "done", gap: "done" }, true, L("l4.s1.afterBoth")], "one unconnected pair then opens Continue");
});

gate("s1-open-only", {}, async ({ t, d }) => {
  await d.holes("e4", "f4");
  let s = await d.snap();
  t.eq([s.tester, s.pill, s.chips, s.primary.ready], ["dark", L("l4.status.probeOpen"), { connected: "todo", gap: "done" }, false], "e4 and f4 leave the tester dark; Continue stays locked");
  t.has(s.live, fill(L("l4.s1.liveNotConnected"), { holeA: "e4", holeB: "f4" }), "the dark reading is announced");
  await d.holes("c2", "c7", "w1", "x1");
  s = await d.snap();
  t.eq([s.chips, s.primary.ready], [{ connected: "todo", gap: "done" }, false], "more unconnected pairs never open Continue");
  // Lifting a probe gives no reading.
  await d.hole("x1");
  s = await d.snap();
  t.eq([s.probes, s.tester], ["a", "idle"], "pressing a probe's hole lifts it: one probe, no reading");
  await d.hole("w6");
  s = await d.snap();
  t.eq([s.tester, s.chips, s.primary.ready], ["lit", { connected: "done", gap: "done" }, true], "two holes of the left plus rail are connected: Continue opens");
  await d.primary();
  await d.waitScreen("s2");
  s = await d.snap();
  t.eq([s.screen, s.step, s.probes], ["s2", "predict", ""], "Continue opens Screen 2 at Predict with the probes back off the board");
});

// ── Screen 2 ──────────────────────────────────────────────────────────────────

gate("s2-commits", { query: "?review=1" }, async ({ t, d, page }) => {
  await d.skipTo("s2");
  let s = await d.snap();
  t.eq([s.step, s.primary, s.lock, s.lockedChip, s.holesOff], ["predict", { label: L("l4.runner.nextStep"), ready: false }, L("l4.s2.lockPredict"), true, 140], "Predict opens with Next locked and the board locked");
  t.eq([s.guessChip, s.guess, s.tags], [L("l4.s2.studentChipUntested"), L("l4.s2.studentBet"), ["e4", "f4"]], "Student Ohmie's untested guess shows and e4 and f4 are tagged");
  t.eq([s.depthLocked, s.depthToggle, s.prof], [true, false, []], "Engineering depth is locked and Professor Ohmie is absent");
  await d.primary();
  await d.holes("e4", "f4");
  s = await d.snap();
  t.eq([s.step, s.probes, s.pill], ["predict", "", L("l4.canvas.breadboard")], "a locked Next and presses on holes do nothing before the prediction");
  // Arrow keys move the pick and never commit.
  await page.locator('input[name="l4-predict"]').first().focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await d.settle(120);
  s = await d.snap();
  t.eq([s.step, s.radios, s.primary.ready], ["predict", [false, false, true, false], true], "Space, arrows and Enter on the radios move the pick and stay on Predict");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary, s.lock, s.holesOff], ["why", { label: L("l4.s2.commitTest"), ready: false }, L("l4.s2.lockWhy"), 140], "Next opens Why? with the commit locked and the board still locked");
  t.has(s.rail, PREDICT[2], "the prediction is echoed");
  await d.primary();
  await d.holes("c4", "e4");
  s = await d.snap();
  t.eq([s.step, s.probes], ["why", ""], "no probing before the reason is committed");
  await page.locator('input[name="l4-why"]').first().focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("ArrowDown");
  await d.settle(120);
  s = await d.snap();
  t.eq([s.step, s.radios], ["why", [false, true, false, false]], "arrows on Why? never commit");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary, s.lock, s.holesOff, s.lockedChip], ["test", { label: L("l4.runner.nextStep"), ready: false }, L("l4.s2.test.lockContinue"), 0, false], "Probe the breadboard opens Test: probes live, Next locked");
  t.eq(s.chips, { strip: "todo", trench: "todo", rows: "todo" }, "three readings are needed");
  // Rail pairs and unrelated pairs count for nothing.
  await d.holes("w1", "w8", "x3", "z3", "a1", "j9");
  s = await d.snap();
  t.eq([s.chips, s.primary.ready], [{ strip: "todo", trench: "todo", rows: "todo" }, false], "a rail pair, two rails and an unrelated pair meet no requirement");
  await d.primary();
  s = await d.snap();
  t.eq(s.step, "test", "the locked Next stays on Test");
});

for (const omit of ["strip", "trench", "rows"]) {
  gate(`s2-omit-${omit}`, { query: "?review=1" }, async ({ t, d }) => {
    await d.skipTo("s2");
    await d.pick("predict", 0);
    await d.primary();
    await d.pick("why", 0);
    await d.primary();
    // Each reading is two presses from a bare bench; the probes are lifted between readings.
    const readings = { strip: ["g8", "j8"], trench: ["h7", "b7"], rows: ["d2", "d9"] };
    const clear = async () => {
      const s = await d.snap();
      void s;
    };
    const take = async ([a, b]) => {
      await d.holes(a, b);
      await clear();
      // Lift both probes so the next reading starts clean.
      await d.holes(a, b);
    };
    for (const kind of ["strip", "trench", "rows"].filter((k) => k !== omit)) await take(readings[kind]);
    let s = await d.snap();
    const want = Object.fromEntries(["strip", "trench", "rows"].map((k) => [k, k === omit ? "todo" : "done"]));
    t.eq([s.chips, s.primary.ready, s.lock], [want, false, L("l4.s2.test.lockContinue")], `without the ${omit} reading Next stays locked`);
    await d.primary();
    s = await d.snap();
    t.eq([s.step, s.depthLocked, s.prof, s.reconcileBtns], ["test", true, [], 0], "a press on the locked Next stays on Test: no wrap-up, no depth");
    await d.holes(...readings[omit]);
    s = await d.snap();
    t.eq([s.chips, s.primary.ready], [{ strip: "done", trench: "done", rows: "done" }, true], `the ${omit} reading (any row, either side first) opens Next`);
    t.eq(s.chipText, { strip: L("l4.s2.chipHalfRowDone"), trench: L("l4.s2.chipTrenchDone"), rows: L("l4.s2.chipRowsDone") }, "the three chips name what each reading showed");
    await d.primary();
    s = await d.snap();
    t.eq([s.step, s.primary, s.lock], ["explain", { label: L("l4.runner.continue"), ready: false }, L("l4.s2.lockReconcile")], "Explain opens with Continue locked");
    t.eq([s.depthLocked, s.depthToggle, s.prof, s.reconcileBtns, s.guessChip, s.guess], [true, false, [], 2, L("l4.s2.studentChipDidNotHold"), L("l4.s2.studentDidNotHold")], "before the pick: depth locked, no Professor summary, the guess marked Didn't hold");
    await d.primary();
    s = await d.snap();
    t.eq(s.screen, "s2", "the locked Continue stays on Screen 2");
  });
}

for (let p = 0; p < 4; p += 1) {
  for (let w = 0; w < 4; w += 1) {
    const r = (p + w) % 2;
    gate(`s2-pair-${p}-${w}`, { query: "?review=1" }, async ({ t, d, page }) => {
      await d.skipTo("s2");
      const fits = async (where) => {
        const g = await geoProbe(page);
        t.ok(g.rail.scroll <= g.rail.client + 1, `${where}: the rail fits without scrolling`, `${g.rail.scroll} > ${g.rail.client}`);
      };
      const withheld = async (where) => t.none(await answerProbe(page), `${where}: the strip rule is nowhere on the page yet (text, accessible names, live line)`);
      await withheld("Predict");
      await d.pick("predict", p);
      await fits("Predict");
      await d.primary();
      await withheld("Why?");
      await d.pick("why", w);
      await fits("Why?");
      await d.primary();
      await d.s2Readings();
      await fits("Test");
      await withheld("Test, all three readings taken");
      await d.primary();
      await withheld("Explain before the pick");
      let s = await d.snap();
      const key = pairKey(p, w);
      t.eq([s.pair, s.pairText], [key, L(key)], `prediction ${p} and reason ${w} get ${key}`);
      t.has(s.rail, PREDICT[p], "the prediction is echoed");
      t.has(s.rail, WHY[w], "the reason is echoed");
      t.lacks(s.rail, [...XP_WORDS, "XP"], "no score for Predict or Why?");
      await fits("Explain before the pick");
      await d.poke(`[data-reconcile="${r}"]`);
      s = await d.snap();
      t.eq(s.evidence, [0, 1].map((i) => ({ picked: i === r, fits: i === 0, badge: i === 0 ? L("l4.s2.badgeFits") : L("l4.s2.badgeCheck") })), `reconcile pick ${r}: both options carry their word badge`);
      t.eq([s.prof, s.depthToggle, s.depthLocked, s.primary.ready, s.reconcileBtns], [[L("l4.s2.reconcile.explain")], true, false, true, 0], "either pick opens the Professor summary, Engineering depth and Continue; the pick cannot be changed");
      await fits("Explain after the pick");
      t.has(s.live, L("l4.s2.reconcile.explain"), "the pick, and only the pick, announces the strip rule");
      await d.poke(".il-depth-toggle");
      s = await d.snap();
      t.eq(s.depthText, L("l4.s2.eng"), "Engineering depth shows its line");
      await fits("Explain with Engineering depth open");
      const g = await geoProbe(page);
      t.ok(g.doc.sh <= g.doc.ih + 1, "Engineering depth open: the page does not scroll", JSON.stringify(g.doc));
      const depthBox = await page.locator(".il-depth-text").boundingBox();
      const bodyBox = await page.locator(".il-card-body").boundingBox();
      t.ok(depthBox && bodyBox && depthBox.y >= bodyBox.y - 0.5 && depthBox.y + depthBox.height <= bodyBox.y + bodyBox.height + 0.5, "the open Engineering depth line sits wholly inside the rail card", JSON.stringify([depthBox, bodyBox]));
      await d.primary();
      await d.waitScreen("s3");
    });
  }
}

gate("s2-same-side-rows", { query: "?review=1" }, async ({ t, d }) => {
  await d.skipTo("s2");
  await d.pick("predict", 1);
  await d.primary();
  await d.pick("why", 2);
  await d.primary();
  const chips = async () => (await d.snap()).chips;
  // a5 and f4: two rows, but the pair also crosses the trench. It is not the two-rows reading (nor the trench one).
  await d.holes("a5", "f4");
  let s = await d.snap();
  t.eq([s.chips, s.tester], [{ strip: "todo", trench: "todo", rows: "todo" }, "dark"], "a5 and f4 read dark and meet no requirement: the pair crosses the trench as well as the rows");
  await d.holes("a5", "f4");
  // a4 and b5: two rows on the left side, different columns.
  await d.holes("a4", "b5");
  s = await d.snap();
  t.eq([s.chips, s.tester, s.chipText.rows], [{ strip: "todo", trench: "todo", rows: "done" }, "dark", L("l4.s2.chipRowsDone")], "a4 and b5 (two rows, one side, different columns) are the two-rows reading");
  t.has(s.live, fill(L("l4.s1.liveNotConnected"), { holeA: "a4", holeB: "b5" }), "the reading is announced with both holes");
  await d.holes("a4", "b5");
  t.eq(await chips(), { strip: "todo", trench: "todo", rows: "done" }, "lifting the probes keeps the reading");
});

gate("s2-same-side-rows-right", { query: "?review=1" }, async ({ t, d }) => {
  await d.skipTo("s2");
  await d.pick("predict", 0);
  await d.primary();
  await d.pick("why", 0);
  await d.primary();
  // Either order, the right side, columns apart.
  await d.holes("h5", "f2");
  let s = await d.snap();
  t.eq([s.chips, s.tester], [{ strip: "todo", trench: "todo", rows: "done" }, "dark"], "f2 and h5 (two rows on the right side) are the two-rows reading, in either order");
  await d.holes("h5", "f2", "e9", "f8", "e9", "f8", "j1", "a10");
  s = await d.snap();
  t.eq([s.chips, s.primary.ready], [{ strip: "todo", trench: "todo", rows: "done" }, false], "e9 with f8 and j1 with a10 cross the trench: they add nothing");
});

// ── Screen 3 ──────────────────────────────────────────────────────────────────

gate("s3-cutaway-only", { query: "?review=1" }, async ({ t, d, page }) => {
  await d.skipTo("s3");
  let s = await d.snap();
  t.eq([s.primary, s.lock, s.holesOff, s.cutaway, s.depthLocked], [{ label: L("l4.runner.continue"), ready: false }, L("l4.s3.lockContinue"), 140, "false", true], "Screen 3 opens closed: Continue locked, board takes no input, plastic on");
  t.eq(await page.locator(".l4-copper").count(), 0, "no copper is drawn before the cutaway is opened");
  await d.holes("a1", "b1");
  s = await d.snap();
  t.eq([s.probes, s.tester], ["", null], "holes take no probe on Screen 3");
  await d.act("cutaway");
  s = await d.snap();
  t.eq([s.cutaway, s.cutawayPressed, s.chips, s.primary.ready, s.nudge], ["true", "true", { cutaway: "done", zones: "todo" }, false, L("l4.s3.nudgeZones")], "the cutaway alone stays locked and names the zones still to inspect");
  const c = await copperProbe(page);
  t.eq([c.jaws, c.holesCovered, c.strips, c.wall], [140, 140, 24, true], "24 strips, one spring jaw under each of the 140 holes, and the trench wall");
  t.ok(c.worst <= 0.5, "every jaw sits within 0.5 px of its hole", `worst ${c.worst.toFixed(3)} px`);
  t.note("copperWorstPx", Number(c.worst.toFixed(3)));
  await d.act("cutaway");
  await d.act("cutaway");
  await d.poke('[data-zone-btn="row"]');
  await d.poke('[data-zone-btn="trench"]');
  s = await d.snap();
  t.eq([s.zonesSeen, s.primary.ready, s.caption, s.prof], [["row", "trench"], false, { zone: "trench", text: L("l4.s3.zoneTrenchCaption") }, []], "two of three zones stay locked; the caption follows the zone");
  await d.primary();
  s = await d.snap();
  t.eq(s.screen, "s3", "the locked Continue stays on Screen 3");
  await d.poke('[data-zone-btn="rail"]');
  s = await d.snap();
  t.eq([s.chips, s.primary.ready, s.prof, s.depthToggle, s.caption], [{ cutaway: "done", zones: "done" }, true, [L("l4.s3.explain")], true, { zone: "rail", text: L("l4.s3.zoneRailCaption") }], "the third zone opens Continue, the Professor line and Engineering depth");
  await d.poke(".il-depth-toggle");
  s = await d.snap();
  t.eq(s.depthText, L("l4.s3.eng"), "Engineering depth shows its line");
  await copyChecks(t, page, "Screen 3 finished");
});

gate("s3-zones-only", { query: "?review=1" }, async ({ t, d, page }) => {
  await d.skipTo("s3");
  for (const zone of ["rail", "row", "trench"]) await d.poke(`[data-zone-btn="${zone}"]`);
  let s = await d.snap();
  t.eq([s.chips, s.primary.ready, s.nudge, s.depthLocked, s.prof], [{ cutaway: "todo", zones: "done" }, false, L("l4.s3.nudgeCutaway"), true, []], "three zones without the cutaway stay locked and name the cutaway");
  t.eq(await page.locator(".l4-copper").count(), 0, "inspecting zones draws no copper while the plastic is on");
  await d.primary();
  s = await d.snap();
  t.eq(s.screen, "s3", "the locked Continue stays on Screen 3");
  await d.act("cutaway");
  s = await d.snap();
  t.eq([s.primary.ready, s.nudge], [true, null], "the cutaway then opens Continue");
  await d.primary();
  await d.waitScreen("s4");
});

// Screen 3's lock line, nudge and stage label follow the work that is left and whether the cutaway is open now.
gate("s3-lines-cutaway-first", { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
  await d.skipTo("s3");
  const OPEN = L("l4.s3.stageOpen");
  const CLOSED = L("l4.s3.stageClosed");
  const stage = (s) => [s.stageLabel?.includes(OPEN) ?? false, s.stageLabel?.includes(CLOSED) ?? false];
  let s = await d.snap();
  t.eq([s.lock, s.nudge, stage(s)], [L("l4.s3.lockContinue"), null, [false, true]], "entry: both jobs named under Continue, no nudge, the stage is labelled closed");
  await d.act("cutaway");
  s = await d.snap();
  t.eq([s.lock, s.nudge, stage(s), s.primary.ready], [L("l4.s3.lockZones"), L("l4.s3.nudgeZones"), [true, false], false], "cutaway open: only the zones are left, and the stage is labelled open");
  await d.poke('[data-zone-btn="row"]');
  await d.act("cutaway");
  s = await d.snap();
  t.eq([s.cutaway, s.lock, s.nudge, stage(s), s.primary.ready], ["false", L("l4.s3.lockZones"), L("l4.s3.nudgeZonesClosed"), [false, true], false], "closed again early: the nudge says the cutaway is closed, the lock line still asks only for zones, the stage is labelled closed");
  t.ok(!s.rail.includes(L("l4.s3.nudgeZones")), "nothing on the rail says the cutaway is open while it is closed", s.nudge);
  await shot("closed-early");
  await d.poke('[data-zone-btn="trench"]');
  await d.poke('[data-zone-btn="rail"]');
  s = await d.snap();
  t.eq([s.primary.ready, s.nudge, s.lock, stage(s)], [true, null, null, [false, true]], "the last zones finish the screen with the cutaway closed: Continue open, no nudge, no lock line");
  await d.act("cutaway");
  s = await d.snap();
  t.eq([s.primary.ready, stage(s)], [true, [true, false]], "reopened: still finished, labelled open");
});
gate("s3-lines-zones-first", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await d.skipTo("s3");
  const stage = (s) => [s.stageLabel?.includes(L("l4.s3.stageOpen")) ?? false, s.stageLabel?.includes(L("l4.s3.stageClosed")) ?? false];
  await d.poke('[data-zone-btn="rail"]');
  let s = await d.snap();
  t.eq([s.lock, s.nudge, stage(s)], [L("l4.s3.lockContinue"), null, [false, true]], "one zone, cutaway never opened: both jobs still named");
  await d.poke('[data-zone-btn="row"]');
  await d.poke('[data-zone-btn="trench"]');
  s = await d.snap();
  t.eq([s.lock, s.nudge, stage(s), s.primary.ready], [L("l4.s3.lockCutaway"), L("l4.s3.nudgeCutaway"), [false, true], false], "all zones, cutaway never opened: only the cutaway is left");
  await d.act("cutaway");
  s = await d.snap();
  t.eq([s.lock, s.nudge, stage(s), s.primary.ready], [null, null, [true, false], true], "the cutaway finishes the screen");
});

// ── Screen 4 ──────────────────────────────────────────────────────────────────

gate("s4-worked-build", { query: "?review=1" }, async ({ t, d, page }) => {
  await d.skipTo("s4");
  let s = await d.snap();
  t.eq([s.primary, s.lock, s.lockedChip, s.holesOff, s.tray, s.seated], [{ label: L("l4.runner.continue"), ready: false }, L("l4.s4.lockContinue"), true, 140, [], []], "Screen 4 opens locked: no tray, an empty board");
  t.eq([s.sw, s.pill, s.prof], [{ on: false, locked: true, text: L("l4.canvas.switchOff") }, L("l4.status.beaconOff"), [L("l4.s4.textModel")]], "the switch is off and locked; Professor Ohmie introduces the build");
  await d.act("switch");
  await d.holes("b3", "b5");
  await d.primary();
  s = await d.snap();
  t.eq([s.screen, s.sw.on, s.seated, s.inHand], ["s4", false, [], 0], "before the worked build: the switch, the holes and Continue do nothing");
  // An animated build cannot be rushed.
  await d.act("prof-build");
  await d.act("prof-build");
  await d.act("prof-build");
  await d.act("prof-build");
  s = await d.snap();
  t.eq([s.profSteps, s.seated, s.profBtn], [["current", "todo", "todo"], ["resistor"], { resting: true }], "four fast presses seat only step 1; the button rests while the build runs");
  t.eq(await page.locator(".l4-flash").count(), 2, "step 1 shows the two strips the resistor joins");
  await page.waitForFunction(() => document.querySelectorAll(".il5-prof-steps li[data-state='done']").length === 2, null, { timeout: 6000 });
  s = await d.snap();
  t.eq([s.profSteps, s.seated, s.sw.on, s.ledLit], [["done", "done", "current"], ["jumper1", "led", "resistor"], false, "false"], "step 3: all three parts seated, switch still off, LED dark");
  await page.waitForSelector('.l4-led[data-lit="true"]', { timeout: 6000 });
  s = await d.snap();
  t.eq([s.sw.on, s.pill, s.primary.ready, s.tray], [true, L("l4.status.beaconLit"), false, []], "Professor Ohmie switches on at the end: beacon lit, Continue still locked, no tray yet");
  await page.waitForSelector('.l4-tray[data-part="led"]', { timeout: 6000 });
  s = await d.snap();
  t.eq([s.seated, s.tray, s.sw, s.pill], [["resistor"], ["led", "jumper1"], { on: false, locked: false, text: L("l4.canvas.switchOff") }, L("l4.status.beaconOff")], "handover: resistor seated, LED and jumper on the tray, switch off");
  t.eq([s.primary.ready, s.lock, s.prof, s.prompt, s.profBtn], [false, L("l4.s4.lockBuild"), [L("l4.s4.textBuild")], L("l4.s4.prompt"), null], "Continue stays locked until the learner's own beacon is lit");
  await d.primary();
  s = await d.snap();
  t.eq(s.screen, "s4", "watching the build alone never opens Screen 5");
});

gate("s4-wrong-lines", { query: "?review=1", reduced: true }, async ({ t, d, page }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  const locked = async (where) => {
    const s = await d.snap();
    t.eq([s.screen, s.primary.ready, s.ledLit === "true"], ["s4", false, false], `${where}: Continue locked, LED dark`);
    return s;
  };
  // Early power on an unfinished board: dark, no line, no cutoff.
  await d.act("switch");
  let s = await locked("switch on with only the resistor");
  t.eq([s.pill, s.s4line, s.cutoffMark], [L("l4.status.beaconDark"), null, false], "an unfinished board with the switch on is just dark");
  // Resistor: both legs in one strip.
  await d.menu("a3", "move-a");
  s = await d.snap();
  t.eq(s.placing, { part: "resistor", text: fill(L("l4.action.placeFirstPrompt"), { leg: L("l4.part.resistorEnd1") }) }, "Move end 1 lifts the resistor's first end");
  await d.hole("c3");
  s = await locked("resistor with both legs in row 3");
  t.eq(s.s4line, L("l4.s4.wrongSameRowResistor"), "the resistor-in-one-strip line shows");
  await d.menu("a3", "move-a");
  await d.hole("w3");
  // LED: both legs in one row.
  await d.place("led", "b3", "c3");
  s = await locked("LED with both legs in row 3");
  t.eq([s.s4line, s.prompt, s.profSteps], [L("l4.s4.wrongSameRowLed"), L("l4.s4.promptLed"), ["done", "current", "todo"]], "the LED-in-one-row line shows, the prompt still asks for the LED across two strips and step 2 is not ticked");
  await d.menu("b3", "remove");
  s = await d.snap();
  t.eq([s.seated, s.tray], [["resistor"], ["led", "jumper1"]], "Remove to tray returns the LED");
  // Reversed LED in a complete loop.
  await d.place("led", "b5", "b3");
  s = await d.snap();
  t.eq([s.prompt, s.profSteps], [L("l4.s4.promptFlipLed"), ["done", "done", "current"]], "a reversed LED behind the resistor, loop still open: the prompt asks for the LED turned round, not for a strip it is already on");
  await d.place("jumper1", "c5", "x5");
  s = await locked("reversed LED in a complete loop");
  t.eq([s.s4line, s.pill], [L("l4.s4.wrongReversedLed"), L("l4.status.beaconDark")], "the reversed-LED line shows");
  // Switch off, then flip: the loop is complete but unpowered.
  await d.act("switch");
  await d.menu("b3", "flip");
  s = await locked("complete loop with the switch off");
  t.eq([s.s4line, s.prompt, s.pill, s.sw.on], [L("l4.s4.wrongSwitchOff"), L("l4.s4.promptSwitchOn"), L("l4.status.beaconOff"), false], "the switch-off line shows and nothing is credited");
  await d.primary();
  t.eq((await d.snap()).screen, "s4", "the locked Continue stays on Screen 4");
  // Row mismatch: the jumper misses the LED's strip.
  await d.menu("c5", "move-a");
  await d.hole("c6");
  await d.act("switch");
  s = await locked("jumper in the wrong row");
  t.eq(s.s4line, L("l4.s4.wrongRowMismatch"), "the row-mismatch line shows");
  // Rail short.
  await d.menu("c6", "move-a");
  await d.hole("w6");
  s = await locked("jumper from the plus rail to the minus rail");
  t.eq([s.s4line, s.prompt, s.pill, s.cutoffMark, s.benchState], [L("l4.s4.wrongShort"), L("l4.s4.promptRemoveShort"), L("l4.status.cutoffTripped"), true, "cutoff"], "the safety cutoff trips on the rail short");
  await d.menu("w6", "remove");
  s = await d.snap();
  t.eq([s.cutoffMark, s.pill], [false, L("l4.status.beaconDark")], "removing the short clears the cutoff");
  // Unprotected LED: straight from the plus rail, past the resistor.
  await d.menu("b3", "move-a");
  await d.hole("w4");
  await d.place("jumper1", "c5", "x5");
  s = await locked("LED wired past the resistor");
  t.eq([s.s4line, s.prompt, s.pill, s.cutoffMark], [L("l4.s4.wrongUnprotected"), L("l4.s4.promptKeepResistor"), L("l4.status.cutoffTripped"), true], "the safety cutoff trips on the unprotected LED");
  // Cancel placement puts a lifted end back.
  await d.menu("w4", "move-a");
  await d.act("cancel-place");
  s = await locked("Cancel placement");
  t.eq([s.seated, s.cutoffMark], [["jumper1", "led", "resistor"], true], "Cancel placement puts the lifted end back where it was");
  await d.menu("w4", "move-a");
  await d.hole("b3");
  s = await d.snap();
  t.eq([s.ledLit, s.pill, s.s4line, s.prompt, s.primary.ready, s.holesOff], ["true", L("l4.status.beaconLit"), L("l4.s4.success"), L("l4.s4.promptSolved"), true, 140], "the protected loop lights the beacon: success line, Continue open, bench locked");
  await copyChecks(t, page, "Screen 4 lit");
  await d.primary();
  await d.waitScreen("s5");
});

// ── Screen 5 ──────────────────────────────────────────────────────────────────

gate("s5-must-never", { reduced: true }, async ({ t, d, page }) => {
  await d.toS5();
  let s = await d.snap();
  const b = await d.board();
  t.note("variant", b.variant);
  t.eq([s.screen, s.sw, s.seated, s.tray, s.primary], ["s5", { on: false, locked: false, text: L("l4.canvas.switchOff") }, [], ["resistor", "led", "jumper1", "jumper2", "jumper3"], null], "Screen 5 opens with the switch off, an empty board and five parts on the tray");
  t.eq([s.text, s.observation, s.hint, s.hintBtn, s.resetBtn], [SETUP_TEXT[b.variant], { state: "off", text: L("l4.s5.neutralInitial") }, null, L("l4.s5.showHintBtn"), { resting: true }], "the entry lines name this setup; the hint is opt-in");
  t.has(s.live, SETUP_ARIA[b.variant], "the setup is announced on entry");
  t.has(s.stageLabel, SETUP_ARIA[b.variant].replace(/\.$/, ""), "the stage's accessible name carries the setup");
  t.none(await cueProbe(page), "Screen 5 entry: no cue, no copper, no tag, no Professor");
  const { P, M, g, far, r } = b;
  const reset = async () => {
    await d.act("reset-board");
    const after = await d.snap();
    t.eq([after.seated, after.tray.length], [[], 5], "Reset board returns every part to the tray");
  };
  const dark = async (where, line = L("l4.s5.neutralDark")) => {
    const now = await d.snap();
    noCredit(t, now, where);
    t.eq([now.ledLit === "true", now.observation?.text], [false, line], `${where}: LED dark with the neutral line only`);
    t.none(await cueProbe(page), `${where}: still no cue`);
    return now;
  };
  // 1. A complete protected loop with the switch off.
  await d.place("resistor", `${P}${r[0]}`, `${g[0]}${r[0]}`);
  s = await d.snap();
  t.eq(s.inHand, 0, "a seated part leaves nothing in hand");
  await d.place("led", `${g[1]}${r[0]}`, `${g[1]}${r[2]}`);
  await d.place("jumper1", `${g[2]}${r[2]}`, `${M}${r[2]}`);
  s = await dark("complete loop, switch off");
  t.eq([s.pill, s.sw.on], [L("l4.status.beaconOff"), false], "with the switch off nothing lights");
  await reset();
  await d.act("switch");
  // 2. Plus rail jumpered straight to minus rail.
  await d.place("jumper1", `${P}${r[0]}`, `${M}${r[0]}`);
  s = await dark("rail short", L("l4.s5.rejectShort"));
  t.eq([s.pill, s.cutoffMark, s.benchState], [L("l4.status.cutoffTripped"), true, "cutoff"], "the safety cutoff trips on the short");
  await d.place("resistor", `${P}${r[1]}`, `${g[0]}${r[1]}`);
  await d.place("led", `${g[1]}${r[1]}`, `${g[1]}${r[3]}`);
  await d.place("jumper2", `${g[2]}${r[3]}`, `${M}${r[3]}`);
  await dark("valid loop beside a rail short", L("l4.s5.rejectShort"));
  await reset();
  // 3. LED straight across the rails.
  await d.place("led", `${P}${r[0]}`, `${M}${r[0]}`);
  s = await dark("LED straight across the rails", L("l4.s5.rejectUnprotected"));
  t.eq([s.pill, s.cutoffMark], [L("l4.status.cutoffTripped"), true], "the safety cutoff trips on the unprotected LED");
  await reset();
  // 4. Both resistor legs in one strip.
  await d.place("led", `${P}${r[0]}`, `${g[0]}${r[0]}`);
  await d.place("resistor", `${g[1]}${r[0]}`, `${g[2]}${r[0]}`);
  await d.place("jumper1", `${g[3]}${r[0]}`, `${M}${r[0]}`);
  await dark("resistor with both legs in one strip", L("l4.s5.rejectUnprotected"));
  await reset();
  // 5. A jumper across the resistor.
  await d.place("resistor", `${P}${r[0]}`, `${g[0]}${r[0]}`);
  await d.place("jumper2", `${P}${r[1]}`, `${g[1]}${r[0]}`);
  await d.place("led", `${g[2]}${r[0]}`, `${g[2]}${r[2]}`);
  await d.place("jumper1", `${g[3]}${r[2]}`, `${M}${r[2]}`);
  await dark("jumper across the resistor", L("l4.s5.rejectUnprotected"));
  await reset();
  // 6. Both LED legs in one strip.
  await d.place("resistor", `${P}${r[0]}`, `${g[0]}${r[0]}`);
  await d.place("led", `${g[1]}${r[0]}`, `${g[2]}${r[0]}`);
  await d.place("jumper1", `${g[3]}${r[0]}`, `${M}${r[0]}`);
  await dark("LED with both legs in one strip");
  await reset();
  // 7. A jumper across the LED.
  await d.place("resistor", `${P}${r[0]}`, `${g[0]}${r[0]}`);
  await d.place("led", `${g[1]}${r[0]}`, `${g[1]}${r[2]}`);
  await d.place("jumper2", `${g[2]}${r[0]}`, `${g[2]}${r[2]}`);
  await d.place("jumper1", `${g[3]}${r[2]}`, `${M}${r[2]}`);
  await dark("jumper across the LED");
  await reset();
  // 8. An open gap: the return jumper sits across the trench from the LED's strip.
  await d.place("resistor", `${P}${r[0]}`, `${g[0]}${r[0]}`);
  await d.place("led", `${g[1]}${r[0]}`, `${g[1]}${r[2]}`);
  await d.place("jumper1", `${far[0]}${r[2]}`, `${M}${r[2]}`);
  await dark("return jumper across the trench from the LED");
  // 9. Two rows of one column are not joined either.
  await d.menu(`${far[0]}${r[2]}`, "move-a");
  await d.hole(`${g[1]}${r[3]}`);
  await dark("return jumper one row below the LED leg");
  await reset();
  // 10. Reversed LED in a complete loop, then Flip LED around. The cutoffs tripped under power above stay on this
  // setup's record, so the solve is the recovered one.
  await d.place("resistor", `${P}${r[0]}`, `${g[0]}${r[0]}`);
  await d.place("led", `${g[1]}${r[2]}`, `${g[1]}${r[0]}`);
  await d.place("jumper1", `${g[2]}${r[2]}`, `${M}${r[2]}`);
  await dark("reversed LED in a complete loop");
  await d.menu(`${g[1]}${r[0]}`, "flip");
  await d.settle(150);
  s = await d.snap();
  t.eq([s.solved, s.results, s.ledLit, s.pill, s.deal], [{ outcome: "recovered", line: L("l4.s5.solvedRecovered") }, [L("l4.s5.xpRecovered")], "true", L("l4.status.beaconLit"), L("l4.s5.tryFreshBtn")], "Flip LED around lights it: +25 after a safety cutoff, never +30, and a fresh setup is offered");
  t.lacks(s.rail, ["+30"], "a solve after a tripped cutoff never shows +30");
});

gate("s5-layouts", { reduced: true, timeout: 300000 }, async ({ t, d, page, shot }) => {
  await d.toS5();
  const seen = [];
  const lit = async (where, first) => {
    await d.settle(150);
    const s = await d.snap();
    t.eq([s.ledLit, s.pill, !!s.solved, s.vignette], ["true", L("l4.status.beaconLit"), true, "lit"], `${where}: beacon lit and accepted`);
    if (first) t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")]], `${where}: full credit, +30`);
    else t.eq([s.solved?.outcome, s.results[0]], ["practice", L("l4.s5.xpPracticeMastered")], `${where}: after mastery the repeat is practice`);
    await shot(where.replace(/\W+/g, "-"));
    await d.act("deal");
    await d.settle(120);
    t.none(await cueProbe(page), `${where}: the next board opens with no cue`);
  };
  // A. LED first, then the resistor.
  let b = await d.board();
  seen.push(b.variant);
  await d.act("switch");
  await d.place("led", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  await d.place("resistor", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`);
  await d.place("jumper1", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`);
  await lit("LED before the resistor", true);
  // B. No jumper at all: the resistor returns to the minus rail.
  b = await d.board();
  seen.push(b.variant);
  await d.place("led", `${b.P}${b.r[1]}`, `${b.g[3]}${b.r[1]}`);
  await d.place("resistor", `${b.g[0]}${b.r[1]}`, `${b.M}${b.r[4]}`);
  await d.act("switch");
  await lit("no jumper", false);
  // C. The LED straddles the trench; the return crosses the board.
  b = await d.board();
  seen.push(b.variant);
  await d.place("resistor", `${b.P}${b.r[3]}`, `${b.g[2]}${b.r[3]}`);
  await d.place("led", `${b.g[4]}${b.r[3]}`, `${b.far[0]}${b.r[3]}`);
  await d.place("jumper3", `${b.far[4]}${b.r[3]}`, `${b.M}${b.r[0]}`);
  await d.act("switch");
  await lit("LED across the trench", false);
  // D. Three jumpers, resistor after a jumper, LED last, built bottom up.
  b = await d.board();
  seen.push(b.variant);
  await d.act("switch");
  await d.place("jumper3", `${b.g[0]}${b.r[4]}`, `${b.M}${b.r[4]}`);
  await d.place("led", `${b.g[3]}${b.r[3]}`, `${b.g[3]}${b.r[4]}`);
  await d.place("jumper2", `${b.g[2]}${b.r[2]}`, `${b.g[2]}${b.r[3]}`);
  await d.place("resistor", `${b.g[1]}${b.r[1]}`, `${b.g[1]}${b.r[2]}`);
  await d.place("jumper1", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[1]}`);
  await lit("three jumpers", false);
  // E. The unpowered rail pair as two plain strips.
  b = await d.board();
  seen.push(b.variant);
  const [oP, oM] = b.P === "w" ? ["y", "z"] : ["w", "x"];
  await d.place("jumper1", `${b.P}${b.r[0]}`, `${oP}${b.r[0]}`);
  await d.place("resistor", `${oP}${b.r[4]}`, `${b.far[2]}${b.r[2]}`);
  await d.place("led", `${b.far[3]}${b.r[2]}`, `${oM}${b.r[2]}`);
  await d.place("jumper2", `${oM}${b.r[3]}`, `${b.M}${b.r[3]}`);
  await d.act("switch");
  await lit("through the far rail pair", false);
  t.note("variants", seen);
});

gate("s5-outcomes", { reduced: true, timeout: 400000 }, async ({ t, d, page, shot }) => {
  await d.toS5();
  const variants = [];
  // Hint 1, then a reset, a cancelled part and a detour: assisted stays latched.
  await d.act("hint");
  let s = await d.snap();
  t.eq([s.hint, s.hintBtn], [{ level: "1", text: L("l4.s5.hint1") }, L("l4.s5.moreHelpBtn")], "Show hint gives hint 1 and offers More help");
  t.none((await cueProbe(page)).filter((c) => c !== ".il-prof"), "hint 1 marks nothing on the board");
  await d.act("hint");
  s = await d.snap();
  // Tenth repair (Leo low 5): an empty switched-off board gets the open-loop line, not the switch line.
  t.eq([s.hint, s.hintBtn], [{ level: "2", text: L("l4.s5.hint2Open") }, null], "More help gives hint 2 for the board as it stands (empty, switch off) and the button goes");
  t.lacks(s.hint.text, [..."abcdefghij"].map((c) => ` ${c}1`).concat(["row 1", "row 3", "row 5"]), "hint 2 names no hole and no row");
  await d.act("switch");
  s = await d.snap();
  t.eq(s.hint.text, L("l4.s5.hint2Open"), "hint 2 follows the board: switch on, open loop");
  let b = await d.board();
  variants.push(b.variant);
  await d.place("led", `${b.P}${b.r[0]}`, `${b.M}${b.r[0]}`);
  s = await d.snap();
  t.eq([s.hint.text, s.hintAbout], [L("l4.s5.hint2Unprotected"), "unprotected"], "hint 2 follows the board: an LED straight across the rails needs its protection");
  await d.act("reset-board");
  await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  await d.place("led", `${b.g[1]}${b.r[2]}`, `${b.g[1]}${b.r[0]}`);
  await d.place("jumper1", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`);
  s = await d.snap();
  t.eq(s.hint.text, L("l4.s5.hint2Polarity"), "hint 2 follows the board: reversed LED");
  t.ok(HINT2.includes(s.hint.text), "hint 2 is one of the nine canonical lines");
  await d.menu(`${b.g[1]}${b.r[0]}`, "flip");
  await d.settle(150);
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "assisted", line: L("l4.s5.solvedAssisted") }, [L("l4.s5.xpAssisted")], L("l4.s5.tryFreshBtn")], "solved after hints: assisted, +25, a fresh setup is offered");
  t.lacks(s.rail, ["+30"], "an assisted solve never shows +30");
  t.eq([s.comingSoon, s.upnext, s.restart], ["true", L("l4.s5.nextMystery"), true], "the next lesson stays locked; the next mystery and Replay show");
  await shot("assisted");
  // Fresh setup, hint again, then Reset board and a full rebuild: still assisted.
  await d.act("deal");
  await d.settle(120);
  s = await d.snap();
  t.eq([s.text, s.hint, s.hintBtn, s.sw.on, s.seated], [L("l4.s5.replayTextFresh"), null, L("l4.s5.showHintBtn"), false, []], "a fresh setup: empty board, switch off, hint opt-in again");
  t.none(await cueProbe(page), "the fresh setup has no cue");
  b = await d.board();
  variants.push(b.variant);
  await d.act("hint");
  await d.solve();
  await d.setSwitch(false);
  s = await d.snap();
  t.eq(s.solved?.outcome, "assisted", "second setup with a hint: assisted again");
  await d.act("deal");
  await d.settle(120);
  b = await d.board();
  variants.push(b.variant);
  t.eq([...variants].sort(), ["covered", "rightPower", "standard"], "three deals show the three different setups");
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "assisted", line: L("l4.s5.solvedAssistedExhausted") }, [L("l4.s5.xpAssisted")], L("l4.s5.practiceAnotherBtn")], "third assisted solve: every setup has appeared, only practice is offered");
  await shot("assisted-exhausted");
  // Practice: no hint, still no XP.
  await d.act("deal");
  await d.settle(120);
  s = await d.snap();
  t.eq(s.text, L("l4.s5.replayTextPractice"), "the fourth board is a practice round");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l4.s5.solvedPracticeNoHint") }, [L("l4.s5.xpPracticeOnly"), L("l4.s5.bestAssisted")]], "a clean practice solve keeps the earlier +25 and never becomes unaided mastery");
  t.lacks(s.rail, ["+30"], "practice never shows +30");
  // Replay from start: the session remembers the setups.
  await d.act("restart");
  await d.settle(150);
  s = await d.snap();
  t.eq([s.screen, s.pill, s.chips], ["s1", L("l4.canvas.breadboard"), { connected: "todo", gap: "todo" }], "Replay from start returns to a fresh Screen 1");
  await d.toS5();
  s = await d.snap();
  t.eq(s.text, L("l4.s5.replayTextPractice"), "after Replay from start the board is still practice: seen setups persist");
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l4.s5.solvedPracticeAssisted") }, [L("l4.s5.xpPracticeOnly"), L("l4.s5.bestAssisted")]], "an assisted practice solve keeps the earlier score");
  t.note("variants", variants);
});

gate("s5-covered-and-right", { reduced: true, timeout: 300000 }, async ({ t, d, page, shot }) => {
  await d.toS5();
  const done = new Set();
  for (let round = 0; round < 3; round += 1) {
    const b = await d.board();
    let s = await d.snap();
    done.add(b.variant);
    if (b.variant === "covered") {
      t.eq([s.clip, s.holesOff], [true, 56], "covered setup: the fort clip covers rows 1 to 4 (56 holes)");
      await d.poke('.l4-tray[data-part="resistor"]');
      await d.hole("a2");
      s = await d.snap();
      t.eq([s.inHand, s.placing?.part], [0, "resistor"], "a covered hole takes no leg");
      t.has(s.live, fill(L("l4.action.blockedLive"), { hole: "a2" }), "the covered hole is announced");
      t.eq(await page.locator('[data-hole="a2"]').getAttribute("aria-label"), fill(L("l4.canvas.holeBlockedAria"), { hole: fill(L("l4.canvas.holeGridAria"), { row: "2", col: "a" }) }), "a covered hole is named as blocked");
      await d.act("cancel-place");
      await shot("covered");
    }
    if (b.variant === "rightPower") {
      t.eq(s.power, "RP", "right setup: the battery feeds the right rail pair");
      // The left rails carry nothing: a loop built on them stays dark.
      await d.place("resistor", "w1", "a1");
      await d.place("led", "b1", "b3");
      await d.place("jumper1", "c3", "x3");
      await d.act("switch");
      s = await d.snap();
      noCredit(t, s, "loop on the unpowered left rails");
      t.eq(s.pill, L("l4.status.beaconDark"), "the unpowered rails light nothing");
      await d.act("reset-board");
      await d.act("switch");
      await shot("right-power");
    }
    await d.act("hint");
    await d.solve();
    s = await d.snap();
    t.eq(s.solved?.outcome, "assisted", `${b.variant}: solved in its own rows and rails`);
    t.eq(s.seated, ["jumper1", "led", "resistor"], "three parts seated");
    if (round < 2) {
      await d.act("deal");
      await d.settle(120);
    }
  }
  t.eq([...done].sort(), ["covered", "rightPower", "standard"], "all three setups were built");
});

gate("s5-upgrade-and-bump", { reduced: true, timeout: 300000 }, async ({ t, d, page, shot }) => {
  await d.toS5();
  await d.act("hint");
  await d.solve();
  let s = await d.snap();
  t.eq(s.solved?.outcome, "assisted", "first board with a hint: assisted");
  await d.act("deal");
  await d.settle(120);
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")], L("l4.s5.practiceAnotherBtn")], "a fresh setup with no hint upgrades to unaided, +30");
  // Fort bump preview: optional, never touches the solved board, the next lesson stays locked.
  t.eq([s.vignette, s.vignetteLabel, s.bumpBtn, s.holesOff, s.sw.locked], ["lit", L("l4.s5.vignetteLitAria"), L("l4.s5.bumpPreviewBtn"), 140, true], "the lit fort entrance shows; the bench is locked");
  await d.holes("a9", "b9");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.ledLit, s.sw.on, s.seated], ["true", true, ["jumper1", "led", "resistor"]], "presses on the solved bench change nothing");
  const before = s;
  await d.act("bump");
  s = await d.snap();
  t.eq([s.vignette, s.vignetteLabel, s.bumpBtn], ["bumped", L("l4.s5.vignetteBumpedAria"), L("l4.s5.bumpResetBtn")], "Preview fort bump darkens the entrance");
  t.has(s.live, L("l4.s5.bumpLive"), "the bump is announced");
  t.eq([s.ledLit, s.pill, s.seated, s.solved, s.results, s.comingSoon], [before.ledLit, before.pill, before.seated, before.solved, before.results, "true"], "the solved board, the result and the locked next lesson are untouched");
  t.eq(await page.evaluate(() => getComputedStyle(document.querySelector(".l4-vignette-lamp")).transitionDuration), "0s", "under reduced motion the bump is static");
  await shot("bumped");
  await d.act("coming-soon");
  t.eq((await d.snap()).screen, "s5", "the locked next-lesson button goes nowhere");
  await d.act("bump");
  s = await d.snap();
  t.eq([s.vignette, s.bumpBtn], ["lit", L("l4.s5.bumpPreviewBtn")], "Show lit entrance restores the preview");
  // Practice after mastery.
  await d.act("deal");
  await d.settle(120);
  s = await d.snap();
  t.eq([s.text, s.vignette, s.bumpBtn], [L("l4.s5.replayTextPracticeMastered"), null, null], "after mastery every board is extra practice");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l4.s5.solvedPracticeMasteredNoHint") }, [L("l4.s5.xpPracticeMastered"), L("l4.s5.bestUnaided")]], "practice keeps the +30 and adds nothing");
  await d.act("deal");
  await d.settle(120);
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l4.s5.solvedPracticeMasteredAssisted") }, [L("l4.s5.xpPracticeMastered"), L("l4.s5.bestUnaided")]], "hinted practice never lowers the session best");
});

gate("s5-hint-latch", { reduced: true, query: "?review=1", timeout: 300000 }, async ({ t, d }) => {
  await d.toS5();
  const first = await d.board();
  await d.act("hint");
  // Leave through the QA skip, replay, and come back: the same board, still assisted.
  await d.act("skip");
  let s = await d.snap();
  t.eq([s.text, s.results, s.deal, s.restart, s.solved], [L("l4.s5.skippedRecap"), [L("l4.s5.xpSkipped")], null, true, null], "QA skip on Screen 5: the recap, 0 XP, Replay only");
  await d.act("restart");
  await d.settle(150);
  await d.toS5();
  const again = await d.board();
  s = await d.snap();
  t.eq([again.variant, s.hint, s.hintBtn, s.seated], [first.variant, { level: "1", text: L("l4.s5.hint1") }, L("l4.s5.moreHelpBtn"), []], "after Replay the same setup returns empty, with the hint it already gave still showing");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "assisted", line: L("l4.s5.solvedAssisted") }, [L("l4.s5.xpAssisted")]], "a hint taken before the skip and the replay still makes the solve assisted, +25");
  t.lacks(s.rail, ["+30"], "no +30 after a latched hint");
});

gate("s5-skipped-run", { query: "?review=1" }, async ({ t, d, page }) => {
  await d.skipTo("s5");
  let s = await d.snap();
  t.none(await cueProbe(page), "Screen 5 reached by skip: no cue");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.restart], [{ outcome: "skipped", line: L("l4.s5.skippedPriorSolved") }, [L("l4.s5.xpSkipped")], null, true], "a solve in a run that skipped a screen pays 0 XP and offers Replay only");
  t.lacks(s.rail, XP_WORDS, "no XP after a skipped run");
  t.eq([s.skip, s.comingSoon], [false, "true"], "the QA skip is gone once the run has ended; the next lesson stays locked");
});

gate("s4-truthful-steps", { query: "?review=1", reduced: true }, async ({ t, d, page }) => {
  await d.skipTo("s4");
  let s = await d.snap();
  t.eq([s.profPhase, s.profSteps], ["demo", ["todo", "todo", "todo"]], "before the worked build nothing is ticked");
  await d.act("prof-build");
  await d.act("prof-build");
  s = await d.snap();
  t.eq([s.profPhase, s.profSteps, s.cues], ["demo", ["done", "current", "todo"], []], "during the worked build the steps follow Professor Ohmie's demonstration");
  await d.act("prof-build");
  await d.act("prof-build");
  s = await d.snap();
  t.eq([s.profPhase, s.profSteps], ["demo", ["done", "done", "done"]], "the demonstration ends with its three steps done");
  await d.act("prof-build");
  await page.waitForSelector('.l4-tray[data-part="led"]', { timeout: 12000 });
  s = await d.snap();
  t.eq([s.profPhase, s.profSteps, s.seated, s.tray], ["build", ["done", "current", "todo"], ["resistor"], ["led", "jumper1"]], "at the handover only step 1 is ticked: the LED and the jumper are the learner's to place");
  t.eq(s.seatedSlots, { resistor: { text: fill(L("l4.part.dockSeatedChip"), { part: L("l4.canvas.seriesResistor"), hole1: "L+3", hole2: "a3" }), name: fill(L("l4.part.seatedSummary"), { part: L("l4.canvas.seriesResistor"), leg1: L("l4.part.resistorEnd1"), hole1: fill(L("l4.canvas.holeRailLeftPlus"), { row: "3" }), leg2: L("l4.part.resistorEnd2"), hole2: "a3" }), open: "false" } }, "the seated resistor keeps its dock slot, with where it sits");
  t.eq(s.trayGroup, { role: "group", name: L("l4.canvas.partsTrayAria"), buttons: 3 }, "the dock's three slots are one named group");
  // The LED in the wrong strip is not step 2.
  await d.place("led", "c4", "c5");
  s = await d.snap();
  t.eq([s.profSteps, s.prompt], [["done", "done", "current"], L("l4.s4.promptConnectResistorStrip")], "an LED that misses the resistor's strip is across two strips but leaves the loop open");
  await d.menu("c4", "move-a");
  s = await d.snap();
  t.eq(s.cues, ["L3"], "with the LED's longer leg lifted, the cue marks the whole strip the resistor feeds");
  await d.hole("c3");
  s = await d.snap();
  t.eq([s.profSteps, s.prompt, s.cues], [["done", "done", "current"], L("l4.s4.promptJumper"), []], "the longer leg on the resistor's strip ticks step 2");
  // Take the resistor out: every step depends on it.
  await d.poke('.l4-seated-slot[data-part="resistor"]');
  s = await d.snap();
  t.eq([s.menu, s.seatedSlots.resistor.open, s.selected], [{ part: "resistor", items: ["move-a", "move-b", "remove"] }, "true", 1], "the seated slot opens the resistor's actions and marks it on the board");
  await d.poke('[data-menu] [data-action="remove"]');
  s = await d.snap();
  t.eq([s.profSteps, s.tray, s.slots], [["current", "done", "todo"], ["resistor", "jumper1"], ["resistor:tray", "led:seated", "jumper1:tray"]], "without the resistor step 1 is open again; the LED still sits across two strips");
  await d.act("switch");
  s = await d.snap();
  t.eq(s.s4line, L("l4.s4.wrongResistorUnseated"), "switching on names the missing resistor");
  await d.act("switch");
  await d.menu("c3", "remove");
  // Reseat the resistor the other way round: a3 first, then the plus rail.
  await d.place("resistor", "a3", "w3");
  s = await d.snap();
  t.eq([s.profSteps, s.seatedSlots.resistor.text], [["done", "current", "todo"], fill(L("l4.part.dockSeatedChip"), { part: L("l4.canvas.seriesResistor"), hole1: "a3", hole2: "L+3" })], "the resistor reseated a3 then L+3 ticks step 1 again");
  await d.poke('.l4-tray[data-part="led"]');
  s = await d.snap();
  t.eq(s.cues, ["L3"], "the cue still marks row 3's left strip, never the plus rail");
  await d.act("cancel-place");
  // Move the resistor's row end to row 7: the cue follows the connection.
  await d.menu("a3", "move-a");
  await d.hole("b7");
  await d.poke('.l4-tray[data-part="led"]');
  s = await d.snap();
  t.eq(s.cues, ["L7"], "with the resistor moved to row 7 the cue marks row 7");
  // LED from the resistor's strip straight into the minus rail: no jumper is needed, and nothing claims one.
  await d.holes("c7", "x8");
  s = await d.snap();
  t.eq([s.profSteps, s.prompt, s.tray, s.s4line], [["done", "done", "done"], L("l4.s4.promptSwitchOn"), ["jumper1"], L("l4.s4.wrongSwitchOff")], "an LED from the resistor's strip into the minus rail completes the loop with the jumper still on the tray");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.ledLit, s.s4line, s.primary.ready, s.profSteps], ["true", L("l4.s4.success"), true, ["done", "done", "done"]], "it lights: the success line names the resistor and the LED, not a jumper");
  t.lacks(s.s4line, [L("l4.canvas.jumperWire"), "jumper"], "no praise for a jumper that was never placed");
});

gate("s4-jumper-cue", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.poke('.l4-tray[data-part="jumper1"]');
  let s = await d.snap();
  t.eq(s.cues, [], "before the LED is in place the jumper has no cue");
  await d.act("cancel-place");
  await d.place("led", "d3", "d6");
  await d.poke('.l4-tray[data-part="jumper1"]');
  s = await d.snap();
  t.eq(s.cues, ["L6"], "the jumper's cue is the LED's flat-edge strip, wherever the learner put it");
  await d.hole("a6");
  s = await d.snap();
  t.eq(s.cues, ["LM"], "with one end on that strip the cue moves to the powered minus rail");
  await d.act("cancel-place");
  await d.poke('.l4-tray[data-part="jumper1"]');
  await d.hole("x1");
  s = await d.snap();
  t.eq(s.cues, ["L6"], "minus rail end first: the cue is the LED's flat-edge strip");
  await d.hole("e6");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.ledLit, s.primary.ready], ["true", true], "the loop lights on the learner's own rows");
});

gate("part-body-press", { query: "?review=1", reduced: true }, async ({ t, d, page }) => {
  await d.skipTo("s5");
  const b = await d.board();
  const clickAt = async (x, y) => {
    await page.mouse.click(x, y);
    await d.settle();
  };
  const mid = async (h1, h2, dx = 0, dy = 0) => {
    const a = await page.locator(`[data-hole="${h1}"]`).boundingBox();
    const c = await page.locator(`[data-hole="${h2}"]`).boundingBox();
    return [(a.x + a.width / 2 + c.x + c.width / 2) / 2 + dx, (a.y + a.height / 2 + c.y + c.height / 2) / 2 + dy];
  };
  const r = b.r;
  // An LED across the trench: its body is over the trench, where there is no hole.
  await d.place("led", `e${r[1]}`, `f${r[1]}`);
  let s = await d.snap();
  t.eq([s.menu, s.slots.includes("led:seated")], [null, true], "the LED is seated across the trench");
  await clickAt(...(await mid(`e${r[1]}`, `f${r[1]}`)));
  s = await d.snap();
  t.eq([s.menu?.part, s.selected, s.seatedSlots.led.open, s.focus], ["led", 1, "true", "move-a"], "a press on the LED's body over the trench opens its actions");
  await clickAt(...(await mid(`e${r[1]}`, `f${r[1]}`)));
  s = await d.snap();
  t.eq(s.menu, null, "a second press closes them");
  // A resistor across three holes: a press on the empty hole under its body.
  await d.place("resistor", `a${r[3]}`, `c${r[3]}`);
  await d.hole(`b${r[3]}`);
  s = await d.snap();
  t.eq([s.menu?.part, s.seated], ["resistor", ["led", "resistor"]], "a press on the hole under the resistor's body opens the resistor's actions and seats nothing");
  await page.keyboard.press("Escape");
  // A jumper: a press on its arc, between two holes.
  await d.place("jumper2", `g${r[2]}`, `j${r[2]}`);
  const arc = await page.evaluate(() => {
    const path = document.querySelectorAll('[data-seated="jumper2"] path');
    const top = path[path.length - 1];
    const pt = top.getPointAtLength(top.getTotalLength() / 2);
    const m = top.getScreenCTM();
    return [m.a * pt.x + m.c * pt.y + m.e, m.b * pt.x + m.d * pt.y + m.f];
  });
  await clickAt(...arc);
  s = await d.snap();
  t.eq(s.menu, { part: "jumper2", items: ["move-a", "move-b", "remove"] }, "a press on a jumper's arc opens the jumper's actions");
  await d.poke('[data-menu] [data-action="remove"]');
  // Bare board away from every part: nothing opens, nothing is seated.
  await d.hole(`h${r[4]}`);
  await clickAt(...(await mid(`e${r[4]}`, `f${r[4]}`)));
  s = await d.snap();
  t.eq([s.menu, s.seated, s.inHand], [null, ["led", "resistor"], 0], "presses away from every part open nothing");
  // With a part in hand a press on a body places nothing and opens nothing.
  await d.poke('.l4-tray[data-part="jumper1"]');
  await clickAt(...(await mid(`e${r[1]}`, `f${r[1]}`)));
  s = await d.snap();
  t.eq([s.menu, s.placing?.part, s.inHand], [null, "jumper1", 0], "while placing, a press on the trench changes nothing");
});

const HINT_CASES = [
  // [name, build(b), about, key, cues(b)]
  ["a rail short", (b) => [["jumper1", `${b.P}${b.r[0]}`, `${b.M}${b.r[0]}`]], "short", "l4.s5.hint2Short", () => ["part:jumper1", "rail:", "rail:"]],
  ["a rail short beside an unprotected, reversed LED", (b) => [["jumper1", `${b.P}${b.r[0]}`, `${b.M}${b.r[0]}`], ["led", `${b.M}${b.r[1]}`, `${b.P}${b.r[1]}`]], "short", "l4.s5.hint2Short", () => ["part:jumper1", "rail:", "rail:"]],
  ["a forward LED straight across the rails", (b) => [["led", `${b.P}${b.r[0]}`, `${b.M}${b.r[0]}`]], "unprotected", "l4.s5.hint2Unprotected", () => ["resistor"]],
  ["a reversed LED straight across the rails", (b) => [["led", `${b.M}${b.r[0]}`, `${b.P}${b.r[0]}`]], "unprotected", "l4.s5.hint2Unprotected", () => ["resistor"]],
  ["both resistor ends in one strip", (b) => [["resistor", `${b.g[0]}${b.r[0]}`, `${b.g[1]}${b.r[0]}`], ["led", `${b.P}${b.r[0]}`, `${b.g[2]}${b.r[0]}`], ["jumper1", `${b.g[3]}${b.r[0]}`, `${b.M}${b.r[1]}`]], "unprotected", "l4.s5.hint2Unprotected", () => ["part:resistor"]],
  ["a jumper across the resistor", (b) => [["resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`], ["jumper2", `${b.P}${b.r[1]}`, `${b.g[1]}${b.r[0]}`], ["led", `${b.g[2]}${b.r[0]}`, `${b.g[2]}${b.r[2]}`], ["jumper1", `${b.g[3]}${b.r[2]}`, `${b.M}${b.r[2]}`]], "unprotected", "l4.s5.hint2Unprotected", () => ["part:resistor"]],
  ["both LED legs in one strip", (b) => [["resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`], ["led", `${b.g[1]}${b.r[0]}`, `${b.g[2]}${b.r[0]}`]], "ledBypassed", "l4.s5.hint2LedBypassed", () => ["part:led"]],
  [
    "one jumper across the LED",
    (b) => [["resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`], ["led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`], ["jumper2", `${b.g[2]}${b.r[0]}`, `${b.g[2]}${b.r[2]}`], ["jumper1", `${b.g[3]}${b.r[2]}`, `${b.M}${b.r[2]}`]],
    "ledJumperBypassUnique",
    "l4.s5.hint2LedJumperBypassUnique",
    () => ["part:jumper2"],
    (b) => ({ hole1: `${b.g[2]}${b.r[0]}`, hole2: `${b.g[2]}${b.r[2]}` }),
  ],
  [
    "two jumpers across the LED",
    (b) => [["resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`], ["led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`], ["jumper2", `${b.g[2]}${b.r[0]}`, `${b.g[2]}${b.r[2]}`], ["jumper3", `${b.g[3]}${b.r[0]}`, `${b.g[3]}${b.r[2]}`]],
    "ledJumperBypass",
    "l4.s5.hint2LedJumperBypass",
    () => ["part:led"],
  ],
  [
    "a two-jumper chain across the LED",
    (b) => [["resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`], ["led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`], ["jumper2", `${b.g[2]}${b.r[0]}`, `${b.far[0]}${b.r[4]}`], ["jumper3", `${b.far[1]}${b.r[4]}`, `${b.g[3]}${b.r[2]}`]],
    "ledJumperBypass",
    "l4.s5.hint2LedJumperBypass",
    () => ["part:led"],
  ],
  ["a protected loop with the LED reversed", (b) => [["resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`], ["led", `${b.g[1]}${b.r[2]}`, `${b.g[1]}${b.r[0]}`], ["jumper1", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`]], "polarity", "l4.s5.hint2Polarity", () => ["part:led"]],
  ["an open gap", (b) => [["resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`], ["led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`], ["jumper1", `${b.g[2]}${b.r[3]}`, `${b.M}${b.r[2]}`]], "open", "l4.s5.hint2Open", () => []],
];
gate("s5-hint2-lines", { query: "?review=1", reduced: true, timeout: 300000 }, async ({ t, d }) => {
  await d.skipTo("s5");
  const b = await d.board();
  t.note("variant", b.variant);
  await d.act("hint");
  let s = await d.snap();
  t.eq([s.hint, s.hintAbout, s.hintCues], [{ level: "1", text: L("l4.s5.hint1") }, null, []], "hint 1 is words only: nothing is marked");
  await d.act("hint");
  s = await d.snap();
  // Tenth repair (Leo low 5): nothing to switch on yet, so the open-loop line and no mark. The switch line and its
  // mark come once the resistor is down.
  t.eq([s.hint.text, s.hintAbout, s.hintCues], [L("l4.s5.hint2Open"), "open", []], "More help on an empty board with the switch off: the open-loop line, nothing marked");
  await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  s = await d.snap();
  t.eq([s.hint.text, s.hintAbout, s.hintCues], [L("l4.s5.hint2Switch"), "switch", ["switch"]], "the resistor seated, switch off: the switch, and only the switch, is marked");
  for (const [name, build, about, key, cues, named] of HINT_CASES) {
    // Built with the switch off, the switch still comes first.
    await d.setSwitch(false);
    if ((await d.snap()).seated.length) await d.act("reset-board");
    for (const [part, h1, h2] of build(b)) await d.place(part, h1, h2);
    s = await d.snap();
    // Protection before power: a board the switch would trip is told about its short or its missing resistor first.
    if (about === "short" || about === "unprotected") t.eq([s.hint.text, s.hintAbout, s.hintCues.includes("switch")], [L(key), about, false], `${name}, switch off: the ${about} line comes before the switch, and the switch is not marked`);
    else t.eq([s.hint.text, s.hintCues], [L("l4.s5.hint2Switch"), ["switch"]], `${name}, switch off: the switch comes first`);
    await d.act("switch");
    s = await d.snap();
    const holesNamed = named ? named(b) : null;
    t.eq([s.hint.text, s.hintAbout, s.hintCues, s.ledLit === "true", s.solved], [holesNamed ? fill(L(key), holesNamed) : L(key), about, cues(b), false, null], `${name}: ${key}, with its cue and no credit`);
    const holeWords = [..."abcdefghij"].flatMap((c) => [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `${c}${n}`));
    const said = holeWords.filter((h) => new RegExp(`(^|[^a-z0-9])${h}([^0-9]|$)`).test(s.hint.text));
    // Only the one-jumper line names holes, and only that jumper's two.
    t.eq([said.sort(), /row \d/.test(s.hint.text)], [holesNamed ? [holesNamed.hole1, holesNamed.hole2].sort() : [], false], `${name}: the line names ${holesNamed ? "that jumper's two holes and nothing else" : "no hole and no row"}`);
    t.eq(s.cues, [], `${name}: no guided strip cue on Screen 5`);
  }
  // The reviewers' case: a reversed LED straight across the rails gets the protection line, and flipping it (which
  // trips the cutoff) keeps the protection line. It never gets the series or polarity line.
  await d.act("reset-board");
  await d.place("led", `${b.M}${b.r[0]}`, `${b.P}${b.r[0]}`);
  s = await d.snap();
  t.eq([s.hint.text, s.pill], [L("l4.s5.hint2Unprotected"), L("l4.status.beaconDark")], "reversed LED across the rails: dark, and More help asks for the resistor before polarity");
  await d.menu(`${b.M}${b.r[0]}`, "flip");
  s = await d.snap();
  t.eq([s.hint.text, s.pill, s.observation?.text], [L("l4.s5.hint2Unprotected"), L("l4.status.cutoffTripped"), L("l4.s5.rejectUnprotected")], "flipped: the cutoff trips and More help still asks for the resistor");
  t.ok(HINT2.length === 9 && new Set(HINT2).size === 9, "nine distinct More help lines");
});

gate("s5-recovered", { reduced: true, timeout: 300000 }, async ({ t, d, shot }) => {
  await d.toS5();
  let b = await d.board();
  t.note("variant", b.variant);
  // A rail short under power.
  await d.act("switch");
  await d.place("jumper3", `${b.P}${b.r[4]}`, `${b.M}${b.r[4]}`);
  let s = await d.snap();
  t.eq([s.pill, s.observation?.text, s.cutoffMark], [L("l4.status.cutoffTripped"), L("l4.s5.rejectShort"), true], "the safety cutoff trips under power");
  // Reset board, switch off and on, a move and a removal: the record stays.
  await d.act("reset-board");
  await d.act("switch");
  await d.act("switch");
  await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  await d.menu(`${b.g[0]}${b.r[0]}`, "move-b");
  await d.hole(`${b.g[1]}${b.r[0]}`);
  await d.menu(`${b.g[1]}${b.r[0]}`, "remove");
  s = await d.snap();
  t.eq([s.seated, s.pill, s.cutoffMark], [[], L("l4.status.beaconDark"), false], "the fault is gone and the board is empty");
  noCredit(t, s, "after the cutoff, before a solve");
  await d.setSwitch(false);
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.ledLit], [{ outcome: "recovered", line: L("l4.s5.solvedRecovered") }, [L("l4.s5.xpRecovered")], L("l4.s5.tryFreshBtn"), "true"], "a clean rebuild with no hint after the cutoff: +25, and a fresh setup is offered");
  t.lacks(s.rail, ["+30", L("l4.s5.solvedUnaided")], "no +30 and no unaided line after a cutoff");
  t.has(s.live, L("l4.s5.xpRecovered"), "the recovered score is announced");
  await shot("recovered");
  // A fresh setup solved clean still earns +30.
  await d.act("deal");
  await d.settle(120);
  const second = await d.board();
  t.ok(second.variant !== b.variant, "the next board is a different setup", `${b.variant} then ${second.variant}`);
  s = await d.snap();
  t.eq([s.text, s.seated, s.sw.on, s.cutoffMark], [L("l4.s5.replayTextFresh"), [], false, false], "the fresh setup opens clean");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")]], "a fresh setup lit with no hint and no cutoff earns +30");
  await shot("clean-fresh");
});

gate("s5-off-is-free", { reduced: true, timeout: 300000 }, async ({ t, d, page }) => {
  await d.toS5();
  const b = await d.board();
  let s = await d.snap();
  t.eq(s.sw.on, false, "Screen 5 opens with the switch off");
  const quiet = async (where) => {
    const now = await d.snap();
    t.eq([now.pill, now.cutoffMark, now.benchState, now.observation?.text], [L("l4.status.beaconOff"), false, "off", L("l4.s5.neutralDark")], `${where} with the switch off: nothing trips and nothing is named`);
    noCredit(t, now, where);
    t.none(await cueProbe(page), `${where}: no cue`);
  };
  await d.place("jumper1", `${b.P}${b.r[0]}`, `${b.M}${b.r[0]}`);
  await quiet("a rail short");
  await d.place("led", `${b.P}${b.r[1]}`, `${b.M}${b.r[1]}`);
  await quiet("an unprotected LED beside it");
  await d.act("reset-board");
  await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  await d.place("jumper2", `${b.P}${b.r[1]}`, `${b.g[1]}${b.r[0]}`);
  await d.place("led", `${b.g[2]}${b.r[0]}`, `${b.M}${b.r[2]}`);
  await quiet("a jumper across the resistor");
  await d.act("reset-board");
  // Dark mistakes under power cost nothing either: a reversed LED, then Flip.
  await d.act("switch");
  await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  await d.place("led", `${b.g[1]}${b.r[2]}`, `${b.g[1]}${b.r[0]}`);
  await d.place("jumper1", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`);
  s = await d.snap();
  t.eq([s.pill, s.cutoffMark], [L("l4.status.beaconDark"), false], "a reversed LED under power is dark, not a cutoff");
  await d.menu(`${b.g[1]}${b.r[0]}`, "flip");
  await d.settle(150);
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")]], "faults explored with the switch off and a dark mistake under power cost nothing: unaided, +30");
});

gate("s5-cutoff-latch", { reduced: true, query: "?review=1", timeout: 300000 }, async ({ t, d }) => {
  await d.toS5();
  const first = await d.board();
  await d.place("led", `${first.P}${first.r[0]}`, `${first.M}${first.r[0]}`);
  await d.act("switch");
  let s = await d.snap();
  t.eq([s.pill, s.observation?.text], [L("l4.status.cutoffTripped"), L("l4.s5.rejectUnprotected")], "an unprotected LED trips the cutoff when the switch goes on");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results, s.restart], [L("l4.s5.skippedRecap"), [L("l4.s5.xpSkipped")], true], "QA skip on Screen 5: the recap, 0 XP");
  await d.act("restart");
  await d.settle(150);
  await d.toS5();
  const again = await d.board();
  s = await d.snap();
  t.eq([again.variant, s.seated, s.sw.on, s.cutoffMark, s.text], [first.variant, [], false, false, SETUP_TEXT[first.variant]], "after Replay the same setup returns empty with the switch off");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "recovered", line: L("l4.s5.solvedRecovered") }, [L("l4.s5.xpRecovered")]], "the cutoff tripped before the skip and the replay still makes the solve +25");
  t.lacks(s.rail, ["+30"], "no +30 after a latched cutoff");
});

gate("s5-extension-leads", { query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
  await d.skipTo("s5");
  const b = await d.board();
  t.note("variant", b.variant);
  let s = await d.snap();
  t.eq([s.note, s.extLeads], [null, 0], "an empty board has no extension note");
  // A normal span first: plain legs, no note.
  await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  s = await d.snap();
  t.eq([s.extended, s.extLeads, s.note], [[], 0, null], "a resistor across two neighbouring holes has plain legs and no note");
  t.lacks(s.live, [L("l4.canvas.extensionLeadsNote")], "and no announcement");
  await d.act("reset-board");
  // The reviewers' layout: LED from the plus rail's first open row to the far corner, resistor from that far strip
  // back to the minus rail's row 10.
  const corner = `${b.far[4]}10`;
  await d.place("led", `${b.P}${b.r[0]}`, corner);
  s = await d.snap();
  t.eq([s.extended, s.extLeads, s.note], [["led"], 2, L("l4.canvas.extensionLeadsNote")], "an LED across the whole board is drawn on two insulated extension leads, with the note under the board");
  t.has(s.live, L("l4.canvas.extensionLeadsNote"), "the note is announced when the long LED is seated");
  await d.place("resistor", `${b.far[0]}10`, `${b.M}10`);
  s = await d.snap();
  t.eq([s.extended, s.extLeads], [["led", "resistor"], 4], "a resistor across the far half is drawn the same way");
  const art = await page.evaluate(() => {
    const scale = document.querySelector(".l4-stage svg.il-art").getBoundingClientRect().width / document.querySelector(".l4-stage svg.il-art").viewBox.baseVal.width;
    const led = document.querySelector('[data-seated="led"] .l4-body');
    const res = document.querySelector('[data-seated="resistor"] .l4-body');
    return { scale, ledR: Number(led.getAttribute("r")), resW: Number(res.getAttribute("width")), resH: Number(res.getAttribute("height")), jackets: [...document.querySelectorAll("[data-ext-lead] path:last-child")].map((p) => p.getTotalLength()) };
  });
  t.ok(art.ledR === 15 && art.resW <= 46 && art.resH === 16, "the LED and the resistor keep their normal body size at any span", JSON.stringify(art));
  t.ok(art.jackets.every((len) => len > 44), "each extension lead is an insulated run longer than a hole pitch", JSON.stringify(art.jackets));
  const g = await geoProbe(page);
  t.ok(g.doc.sh <= g.doc.ih + 1 && g.rail.scroll <= g.rail.client + 1, "the note fits: no scrolling", JSON.stringify([g.doc, g.rail]));
  const noteBox = await page.locator("[data-extension-note]").boundingBox();
  const noteFits = await page.evaluate(() => {
    const e = document.querySelector("[data-extension-note]");
    return e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1;
  });
  t.ok(noteBox && noteFits, "the note's text fits its box", JSON.stringify(noteBox));
  await copyChecks(t, page, "long spans");
  await shot("long-spans");
  await d.act("switch");
  await d.settle(150);
  s = await d.snap();
  t.eq([s.ledLit, s.pill, s.solved?.outcome], ["true", L("l4.status.beaconLit"), "skipped"], "the long layout is electrically valid and lights (this run skipped screens, so it pays nothing)");
  await shot("long-spans-lit");
});

for (const size of [
  { name: "routing-1280x640", width: 1280, height: 640, layout: "landscape" },
  { name: "routing-1024x768", width: 1024, height: 768, layout: "stacked" },
  { name: "routing-1024x768-forced", width: 1024, height: 768, layout: "stacked", forced: true },
]) {
  gate(size.name, { ...size, reduced: true, timeout: 400000 }, async ({ t, d, page, shot }) => {
    await d.s1();
    await d.s2();
    await d.s3();
    let s = await d.snap();
    t.eq(s.layout, size.layout, "the stage layout follows the window");
    await powerChecks(t, page, d, "Screen 4 entry", "left", size.layout);
    await d.s4Demo();
    await powerChecks(t, page, d, "Screen 4 handover", "left", size.layout);
    await shot("s4-handover");
    await d.place("led", "b3", "b5");
    await d.place("jumper1", "c5", "x5");
    await d.act("switch");
    await d.primary();
    await d.waitScreen("s5");
    await d.settle(120);
    const done = new Set();
    for (let round = 0; round < 3; round += 1) {
      const b = await d.board();
      done.add(b.variant);
      s = await d.snap();
      t.eq(s.text, round === 0 ? SETUP_TEXT[b.variant] : L("l4.s5.replayTextFresh"), `${b.variant}: the entry line`);
      const side = b.variant === "rightPower" ? "right" : "left";
      await powerChecks(t, page, d, `Screen 5 ${b.variant}`, side, size.layout);
      t.none(await cueProbe(page), `Screen 5 ${b.variant}: naming the powered rails is not a cue`);
      await shot(`s5-${b.variant}`);
      // A loop on the other rail pair stays dark: the names are true.
      const [oP, oM, og] = side === "left" ? ["y", "z", ["j", "i", "h"]] : ["w", "x", ["a", "b", "c"]];
      await d.place("resistor", `${oP}${b.r[0]}`, `${og[0]}${b.r[0]}`);
      await d.place("led", `${og[1]}${b.r[0]}`, `${og[1]}${b.r[2]}`);
      await d.place("jumper1", `${og[2]}${b.r[2]}`, `${oM}${b.r[2]}`);
      await d.act("switch");
      s = await d.snap();
      t.eq([s.pill, s.ledLit === "true"], [L("l4.status.beaconDark"), false], `${b.variant}: a loop on the unpowered rail pair stays dark`);
      await powerChecks(t, page, d, `Screen 5 ${b.variant} with parts`, side, size.layout);
      await d.act("reset-board");
      await d.act("switch");
      await d.act("hint");
      await d.solve();
      s = await d.snap();
      t.eq(s.solved?.outcome, "assisted", `${b.variant}: solved on its powered rails`);
      await shot(`s5-${b.variant}-solved`);
      if (round < 2) {
        await d.act("deal");
        await d.settle(120);
      }
    }
    t.eq([...done].sort(), ["covered", "rightPower", "standard"], "all three setups were checked");
  });
}

// ── Ticks, keys ───────────────────────────────────────────────────────────────

gate("tick-two-presses", { query: "?review=1", reduced: true }, async ({ t, d, page }) => {
  await d.sameTick(['[data-hole="a1"]', '[data-hole="b1"]', '[data-hole="a3"]']);
  await d.settle(120);
  let s = await d.snap();
  t.eq([s.chips, s.probes, s.primary.ready], [{ connected: "done", gap: "done" }, "ab", true], "three hole presses in one tick all count, in order");
  await page.mouse.dblclick(...(await centre(page, '[data-primary="true"]')));
  await d.settle(200);
  s = await d.snap();
  t.eq([s.screen, s.step], ["s2", "predict"], "a double click on Continue moves one screen, not two");
  await d.skipTo("s4");
  await d.s4Demo();
  // Tray then two holes in one tick: the part is seated.
  await d.sameTick(['.l4-tray[data-part="led"]', '[data-hole="b3"]', '[data-hole="b5"]']);
  await d.settle(120);
  s = await d.snap();
  t.eq([s.seated, s.inHand], [["led", "resistor"], 0], "a tray press and two hole presses in one tick seat the LED");
  await d.poke('.l4-tray[data-part="jumper1"]');
  await page.mouse.dblclick(...(await centre(page, '[data-hole="c5"]')));
  await d.settle(120);
  s = await d.snap();
  t.eq([s.inHand, s.placing?.part], [1, "jumper1"], "a double click on a hole seats one leg only");
  t.has(s.live, fill(L("l4.action.occupiedLive"), { hole: "c5" }), "the second press names the occupied hole");
  await d.hole("b5");
  s = await d.snap();
  t.eq(s.inHand, 1, "a hole that holds a leg takes no second leg");
  await d.hole("x5");
  await d.sameTick(['[data-action="switch"]', '[data-primary="true"]']);
  await d.settle(200);
  s = await d.snap();
  t.eq([s.screen, s.sw, s.seated], ["s5", { on: false, locked: false, text: L("l4.canvas.switchOff") }, []], "switch and Continue in one tick: lit, then Screen 5 on an empty board with the switch off");
});

async function centre(page, selector) {
  const box = await page.locator(selector).first().boundingBox();
  return [box.x + box.width / 2, box.y + box.height / 2];
}

gate("keys-grid", { query: "?review=1" }, async ({ t, d, page }) => {
  let s = await d.snap();
  t.eq(s.roving, ["a1"], "the hole grid is one tab stop");
  t.eq(await page.locator('[role="grid"]').getAttribute("aria-label"), L("l4.canvas.gridAria"), "the grid is named");
  await page.locator('[data-hole="a1"]').focus();
  const at = async () => (await d.snap()).focus;
  const press = async (...keys) => {
    for (const k of keys) await page.keyboard.press(k);
  };
  await press("ArrowLeft", "ArrowLeft", "ArrowLeft", "ArrowUp");
  t.eq(await at(), "w1", "arrows stop at the board's edge");
  await press("End");
  t.eq(await at(), "z1", "End goes to the row's last hole");
  await press("PageDown");
  t.eq(await at(), "z10", "PageDown goes to row 10");
  await press("Home", "PageUp", "ArrowDown", "ArrowDown", "ArrowDown");
  t.eq(await at(), "w4", "Home and PageUp go to the first hole");
  await press("ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight");
  t.eq(await at(), "e4", "arrows step one hole");
  await press("ArrowRight");
  s = await d.snap();
  t.eq([s.focus, s.live, s.roving], ["f4", fill(L("l4.canvas.trenchCrossedLive"), { hole: "f4" }), ["f4"]], "stepping over the trench is announced; the tab stop follows");
  t.eq(await page.locator('[data-hole="f4"]').getAttribute("aria-label"), fill(L("l4.canvas.holeGridAria"), { row: "4", col: "f" }), "a hole is named by row and column only");
  t.eq(await page.locator('[data-hole="y7"]').getAttribute("aria-label"), fill(L("l4.canvas.holeRailRightPlus"), { row: "7" }), "a rail hole is named by its rail and row");
  await press("Enter");
  s = await d.snap();
  t.eq([s.probes, await page.locator('[data-hole="f4"]').getAttribute("aria-label")], ["a", fill(L("l4.canvas.holeOccupiedAria"), { hole: fill(L("l4.canvas.holeGridAria"), { row: "4", col: "f" }), part: L("l4.canvas.probeA") })], "Enter places probe A; the hole names what sits in it, never what it connects to");
  // Escape: cancels a part in hand, closes a part's actions.
  await d.skipTo("s4");
  await d.s4Demo();
  await d.poke('.l4-tray[data-part="led"]');
  s = await d.snap();
  t.eq([s.placing?.part, typeof s.focus], ["led", "string"], "taking a part moves focus to the hole grid");
  t.ok(/^[a-jw-z]\d+$/.test(s.focus), "focus is on a hole after a tray press", s.focus);
  await press("Escape");
  s = await d.snap();
  t.eq([s.placing, s.tray], [null, ["led", "jumper1"]], "Escape puts the part back on the tray");
  await d.hole("a3");
  s = await d.snap();
  t.eq([s.menu, s.focus], [{ part: "resistor", items: ["move-a", "move-b", "remove"] }, "move-a"], "a press on a seated leg opens that part's actions and focuses the first");
  await press("Escape");
  s = await d.snap();
  t.eq([s.menu, s.tray], [null, ["led", "jumper1"]], "Escape closes the actions");
  await d.place("led", "b3", "b5");
  await d.hole("b5");
  s = await d.snap();
  t.eq(s.menu, { part: "led", items: ["move-a", "move-b", "flip", "remove"] }, "the LED's actions include Flip LED around");
  t.eq([s.menuText, s.menuName], [[L("l4.action.moveLedLong"), L("l4.action.moveLedShort"), L("l4.action.flipLed"), L("l4.action.removePart")], fill(L("l4.part.seatedSummary"), { part: L("l4.canvas.redLed"), leg1: L("l4.part.ledLongLeg"), hole1: "b3", leg2: L("l4.part.ledShortLeg"), hole2: "b5" })], "the LED's move actions name the longer leg and the flat-edge leg; the group is named by where the LED sits");
});

gate("keyboard-run", { timeout: 300000 }, async ({ t, d, page, shot }) => {
  const key = (k) => page.keyboard.press(k);
  const tabTo = async (selector, max = 220) => {
    for (let i = 0; i < max; i += 1) {
      if (await page.evaluate((s) => !!document.activeElement?.matches?.(s), selector)) return true;
      await key("Tab");
    }
    throw new Error(`Tab never reached ${selector}`);
  };
  const gridTo = async (id) => {
    await tabTo(".l4-hole");
    const cur = await page.evaluate(() => document.activeElement.dataset.hole);
    const dc = COLS.indexOf(id[0]) - COLS.indexOf(cur[0]);
    const dr = Number(id.slice(1)) - Number(cur.slice(1));
    for (let i = 0; i < Math.abs(dc); i += 1) await key(dc > 0 ? "ArrowRight" : "ArrowLeft");
    for (let i = 0; i < Math.abs(dr); i += 1) await key(dr > 0 ? "ArrowDown" : "ArrowUp");
    const now = await page.evaluate(() => document.activeElement.dataset.hole);
    if (now !== id) throw new Error(`grid focus at ${now}, wanted ${id}`);
  };
  const pressHole = async (id, k = "Enter") => {
    await gridTo(id);
    await key(k);
    await d.settle();
  };
  const go = async (selector, k = "Enter") => {
    await tabTo(selector);
    await key(k);
    await d.settle(80);
  };
  const part = async (name, a, b) => {
    await go(`.l4-tray[data-part="${name}"]`);
    await pressHole(a);
    await pressHole(b, "Space");
  };
  // Screen 1.
  await pressHole("a1");
  await pressHole("b1", "Space");
  await pressHole("a3");
  let s = await d.snap();
  t.eq([s.chips, s.primary.ready], [{ connected: "done", gap: "done" }, true], "Screen 1 by keyboard: both readings");
  await go('[data-primary="true"]');
  await d.waitScreen("s2");
  s = await d.snap();
  t.eq(s.focus, "l4-heading", "a new screen moves focus to its heading");
  // Screen 2.
  await tabTo('input[name="l4-predict"]');
  await key("Space");
  await key("ArrowDown");
  await key("ArrowDown");
  s = await d.snap();
  t.eq([s.step, s.radios], ["predict", [false, false, true, false]], "arrows pick the prediction without committing");
  await go('[data-primary="true"]');
  s = await d.snap();
  t.eq([s.step, s.focus], ["why", "step"], "Next opens Why? and focus moves to the step");
  await tabTo('input[name="l4-why"]');
  await key("Space");
  await key("ArrowDown");
  await go('[data-primary="true"]', "Space");
  for (const id of ["c4", "e4", "f4", "f4", "e4", "a4", "b5"]) await pressHole(id);
  s = await d.snap();
  t.eq([s.step, s.chips], ["test", { strip: "done", trench: "done", rows: "done" }], "three readings by keyboard");
  await go('[data-primary="true"]');
  await go('[data-reconcile="0"]');
  s = await d.snap();
  t.eq([s.evidence.length, s.focus !== "body"], [2, true], "the reconcile pick is made and focus stays in the lesson");
  await go('[data-primary="true"]');
  await d.waitScreen("s3");
  // Screen 3.
  await go('[data-action="cutaway"]', "Space");
  for (const zone of ["row", "trench", "rail"]) await go(`[data-zone-btn="${zone}"]`);
  await shot("s3-keyboard");
  await go('[data-primary="true"]');
  await d.waitScreen("s4");
  // Screen 4: the animated worked build, then the learner's parts.
  await go('[data-action="prof-build"]');
  await page.waitForSelector('.l4-tray[data-part="led"]', { timeout: 12000 });
  await d.settle(120);
  s = await d.snap();
  t.ok(s.focus !== "body", "after the worked build focus is still in the lesson", s.focus);
  await part("led", "b5", "b3");
  await part("jumper1", "c5", "x5");
  await go('[data-action="switch"]', "Space");
  s = await d.snap();
  t.eq([s.s4line, s.sw.on], [L("l4.s4.wrongReversedLed"), true], "a reversed LED by keyboard gets its line");
  await pressHole("b3");
  s = await d.snap();
  t.eq([s.menu?.part, s.focus], ["led", "move-a"], "Enter on a seated leg opens its actions");
  await go('[data-menu] [data-action="flip"]');
  s = await d.snap();
  t.eq([s.ledLit, s.primary.ready], ["true", true], "Flip LED around lights the guided beacon");
  await shot("s4-keyboard");
  await go('[data-primary="true"]');
  await d.waitScreen("s5");
  // Screen 5.
  const b = await d.board();
  await part("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  await part("led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`);
  await part("jumper2", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`);
  await go('[data-action="switch"]', "Enter");
  await d.settle(200);
  s = await d.snap();
  t.eq([s.solved, s.results, s.focus], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")], "l4-heading"], "the whole lesson by keyboard: unaided, +30, focus on the heading above the result");
  await shot("s5-keyboard");
  await go('[data-action="bump"]');
  s = await d.snap();
  t.eq([s.vignette, s.focus], ["bumped", "bump"], "the fort-bump preview works by keyboard and keeps focus");
  await go('[data-action="restart"]');
  await d.settle(150);
  s = await d.snap();
  t.eq([s.screen, s.focus], ["s1", "l4-heading"], "Replay from start by keyboard");
});

// ── Second repair: mastery through skipped runs, bypass hints, depth fit, contrast ────

gate("leo-test-a", { reduced: true, query: "?review=1", timeout: 400000 }, async ({ t, d, shot }) => {
  // Three hinted setups, Replay skipping Screens 1 to 4, a practice solve, then a normal replay: never +30.
  await d.toS5();
  const variants = [];
  let s;
  for (let round = 0; round < 3; round += 1) {
    variants.push((await d.board()).variant);
    await d.act("hint");
    await d.solve();
    s = await d.snap();
    t.eq([s.solved?.outcome, s.results], ["assisted", [L("l4.s5.xpAssisted")]], `setup ${round + 1} with a hint: assisted, +25`);
    if (round < 2) {
      await d.act("deal");
      await d.settle(120);
    }
  }
  t.eq([...variants].sort(), ["covered", "rightPower", "standard"], "all three setups were dealt");
  t.eq([s.solved.line, s.deal], [L("l4.s5.solvedAssistedExhausted"), L("l4.s5.practiceAnotherBtn")], "after the third: every setup has appeared, only practice is offered");
  await d.act("restart");
  await d.settle(150);
  await d.skipTo("s5");
  s = await d.snap();
  t.eq([s.text, s.seated, s.hint], [L("l4.s5.replayTextPractice"), [], null], "Replay skipping Screens 1 to 4: the board is a practice round");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.restart], [{ outcome: "skipped", line: L("l4.s5.skippedPriorSolvedExhausted") }, [L("l4.s5.xpSkipped"), L("l4.s5.bestAssisted")], null, true], "a practice solve in a skipped run: the exhausted line, 0 XP, the +25 best kept, Replay only");
  t.lacks(s.rail, ["+30", L("l4.s5.skippedPriorSolved")], "no +30 and no promise of XP on a later run");
  await shot("skipped-practice-solve");
  for (let again = 0; again < 2; again += 1) {
    await d.act("restart");
    await d.settle(150);
    await d.toS5();
    s = await d.snap();
    t.eq([s.text, s.hint, s.seated], [L("l4.s5.replayTextPractice"), null, []], `clean replay ${again + 1}: still a practice round, no setup handed back`);
    await d.solve();
    s = await d.snap();
    t.eq([s.solved, s.results, s.deal], [{ outcome: "practice", line: L("l4.s5.solvedPracticeNoHint") }, [L("l4.s5.xpPracticeOnly"), L("l4.s5.bestAssisted")], L("l4.s5.practiceAnotherBtn")], `clean replay ${again + 1}: a no-hint solve stays practice, 0 new XP, best +25`);
    t.lacks(s.rail, ["+30", L("l4.s5.solvedUnaided")], `clean replay ${again + 1}: no +30 anywhere`);
    t.lacks(s.live, ["+30"], `clean replay ${again + 1}: no +30 announced`);
  }
  await shot("clean-replay-practice");
  await d.act("deal");
  await d.settle(120);
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["practice", [L("l4.s5.xpPracticeOnly"), L("l4.s5.bestAssisted")]], "another board after that is practice too");
});

gate("leo-test-b", { reduced: true, query: "?review=1", seed: 1, timeout: 400000 }, async ({ t, d, shot }) => {
  // A hint and a powered y6-z6 short on the right-rails setup, skip Screen 5, replay skipping Screens 1 to 4, solve
  // the pending board, replay normally and hint-solve the other two: the right-rails setup is never fresh again.
  await d.toS5();
  const first = await d.board();
  t.eq(first.variant, "rightPower", "this seed deals the right-rails setup first");
  await d.act("hint");
  await d.act("switch");
  await d.place("jumper1", "y6", "z6");
  let s = await d.snap();
  t.eq([s.pill, s.observation?.text, s.hint?.level], [L("l4.status.cutoffTripped"), L("l4.s5.rejectShort"), "1"], "hint taken, then a powered short from y6 to z6 trips the cutoff");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results, s.restart], [L("l4.s5.skippedRecap"), [L("l4.s5.xpSkipped")], true], "QA skip on Screen 5: the recap, 0 XP, no best line");
  await d.act("restart");
  await d.settle(150);
  await d.skipTo("s5");
  const pending = await d.board();
  s = await d.snap();
  t.eq([pending.variant, s.seated, s.sw.on, s.hint?.level ?? null], ["rightPower", [], false, "1"], "Replay skipping Screens 1 to 4: the same right-rails board returns empty, its hint still on record");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "skipped", line: L("l4.s5.skippedPriorSolved") }, [L("l4.s5.xpSkipped")], null], "solving the pending board in the skipped run pays 0 XP and shows no best line");
  t.lacks(s.rail, XP_WORDS.concat([L("l4.s5.bestUnaided"), L("l4.s5.bestAssisted"), L("l4.s5.bestRecovered")]), "no XP words and no session best");
  await shot("pending-solved-in-skipped-run");
  await d.act("restart");
  await d.settle(150);
  await d.toS5();
  const second = await d.board();
  s = await d.snap();
  t.ok(second.variant !== "rightPower", "a normal replay deals a different setup: the right-rails one is not handed back", second.variant);
  t.eq([s.text, s.hint, s.cutoffMark], [SETUP_TEXT[second.variant], null, false], "the new board opens clean, with its own setup line");
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "assisted", line: L("l4.s5.solvedAssisted") }, [L("l4.s5.xpAssisted")], L("l4.s5.tryFreshBtn")], "second setup with a hint: +25, one fresh setup left");
  await d.act("deal");
  await d.settle(120);
  const third = await d.board();
  s = await d.snap();
  t.ok(third.variant !== "rightPower" && third.variant !== second.variant, "the fresh deal is the third setup, not the right-rails one", third.variant);
  t.eq(s.text, L("l4.s5.replayTextFresh"), "it is a fresh setup");
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal], [{ outcome: "assisted", line: L("l4.s5.solvedAssistedExhausted") }, [L("l4.s5.xpAssisted")], L("l4.s5.practiceAnotherBtn")], "third setup with a hint: every setup has appeared, only practice is offered");
  const later = [];
  for (let round = 0; round < 4; round += 1) {
    await d.act("deal");
    await d.settle(120);
    const b = await d.board();
    later.push(b.variant);
    s = await d.snap();
    t.eq(s.text, L("l4.s5.replayTextPractice"), `later deal ${round + 1} (${b.variant}): a practice round, never fresh`);
    await d.solve();
    s = await d.snap();
    t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l4.s5.solvedPracticeNoHint") }, [L("l4.s5.xpPracticeOnly"), L("l4.s5.bestAssisted")]], `later deal ${round + 1}: a no-hint solve is practice, 0 new XP`);
    t.lacks(s.rail, ["+30"], `later deal ${round + 1}: no +30`);
  }
  t.note("variants", [first.variant, second.variant, third.variant, ...later]);
  await shot("right-rails-never-fresh");
});

gate("leo-zero-best", { reduced: true, query: "?review=1", timeout: 400000 }, async ({ t, d, shot }) => {
  // Every setup used up in skipped runs: practice with no best line and no saved-score wording.
  const BEST = [L("l4.s5.bestUnaided"), L("l4.s5.bestAssisted"), L("l4.s5.bestRecovered")];
  const variants = [];
  let s;
  for (let round = 0; round < 3; round += 1) {
    await d.skipTo("s5");
    variants.push((await d.board()).variant);
    await d.solve();
    s = await d.snap();
    t.eq([s.solved, s.results, s.deal], [{ outcome: "skipped", line: L(round < 2 ? "l4.s5.skippedPriorSolved" : "l4.s5.skippedPriorSolvedExhausted") }, [L("l4.s5.xpSkipped")], null], `skipped run ${round + 1}: 0 XP, ${round < 2 ? "the skip line" : "the exhausted line once the last setup is used"}`);
    t.lacks(s.rail, XP_WORDS.concat(BEST), `skipped run ${round + 1}: no XP words and no session best`);
    await d.act("restart");
    await d.settle(150);
  }
  t.eq([...variants].sort(), ["covered", "rightPower", "standard"], "three skipped runs used all three setups");
  await d.toS5();
  const b = await d.board();
  s = await d.snap();
  t.eq(s.text, L("l4.s5.replayTextPractice"), "a full run after that opens on a practice round");
  // A cutoff on a practice board changes nothing: the wording follows this round's hints alone.
  await d.act("switch");
  await d.place("jumper3", `${b.P}${b.r[4]}`, `${b.M}${b.r[4]}`);
  s = await d.snap();
  t.eq(s.pill, L("l4.status.cutoffTripped"), "a powered rail short trips the cutoff on the practice board");
  await d.act("reset-board");
  await d.setSwitch(false);
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("l4.s5.solvedPracticeNoHint") }, [L("l4.s5.xpPracticeOnly")]], "the practice solve: the no-hint line, 0 new XP, and no session best line at all");
  t.lacks(s.rail, XP_WORDS.concat(BEST), "no XP words and no session best with a zero best");
  t.ok(![s.text, s.solved.line, ...s.results].some((line) => /mastery|saved|Prior score/.test(line)), "no mastery or saved-score wording with a zero best");
  await shot("zero-best-practice");
  await d.act("deal");
  await d.settle(120);
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results, s.restart], [L("l4.s5.skippedRecapExhausted"), [L("l4.s5.xpSkipped")], true], "skipping a practice board: the exhausted recap, which promises nothing");
  t.has(s.live, L("l4.s5.skippedRecapExhausted"), "and it is announced");
});

gate("s5-hint2-astra", { reduced: true, query: "?review=1", seed: 4 }, async ({ t, d, shot }) => {
  // The reviewer's exact board: resistor +3 to a3, LED b3 to b5, jumpers c3 to c5 and d5 to −5.
  await d.skipTo("s5");
  const b = await d.board();
  t.eq(b.variant, "standard", "this seed deals the standard setup");
  await d.place("resistor", "w3", "a3");
  await d.place("led", "b3", "b5");
  await d.place("jumper1", "c3", "c5");
  await d.place("jumper2", "d5", "x5");
  await d.act("hint");
  await d.act("hint");
  await d.act("switch");
  let s = await d.snap();
  t.eq([s.hint?.text, s.hintAbout, s.hintCues, s.ledLit === "true", s.pill], [fill(L("l4.s5.hint2LedJumperBypassUnique"), { hole1: "c3", hole2: "c5" }), "ledJumperBypassUnique", ["part:jumper1"], false, L("l4.status.beaconDark")], "More help names the one jumper, c3 to c5, and marks it; the beacon is dark");
  t.lacks(s.hint.text, [L("l4.s5.hint2LedBypassed"), "five-hole strip"], "it does not say the LED's legs share a strip");
  await shot("named-jumper");
  await d.menu("c3", "remove");
  await d.settle(150);
  s = await d.snap();
  t.eq([s.ledLit, s.pill, s.seated], ["true", L("l4.status.beaconLit"), ["jumper2", "led", "resistor"]], "removing that jumper alone lights the beacon");
  await shot("lit-after-removal");
});

// Contrast: WCAG relative luminance of sRGB colours.
const lum = ([r, g, b]) => {
  const f = (v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
const rgbOf = (css) => {
  const m = /rgba?\(([^)]+)\)/.exec(css ?? "");
  if (!m) return null;
  const p = m[1].split(/[,\s/]+/).filter(Boolean).map(Number);
  return { rgb: p.slice(0, 3), a: p[3] ?? 1 };
};
const blend = (fg, bg, a) => fg.map((v, i) => v * a + bg[i] * (1 - a));

/** Every painted shape and label of the stage art (the fort entrance picture apart), with its computed paints. */
function paintProbe(page) {
  return page.evaluate(() => {
    const sys = {};
    const probe = document.createElement("span");
    document.body.append(probe);
    for (const name of ["Canvas", "CanvasText", "Highlight", "GrayText", "ButtonFace", "ButtonText"]) {
      probe.style.color = name;
      sys[name] = getComputedStyle(probe).color;
    }
    probe.remove();
    const out = [];
    const SHAPES = "rect,circle,path,line,ellipse,polygon,polyline,text";
    const scan = (svg, surfaceOf) => {
      for (const el of svg.querySelectorAll(SHAPES)) {
        if (el.closest("defs,clipPath,pattern,mask,marker,.l4-vignette")) continue;
        const box = el.getBoundingClientRect();
        if (box.width === 0 && box.height === 0) continue;
        const cs = getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") continue;
        let opacity = 1;
        for (let n = el; n && n !== svg.parentElement; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
        if (opacity === 0) continue;
        const name = `${el.tagName}.${(el.getAttribute("class") || "").split(" ").join(".") || "-"}${el.closest("[data-seated]") ? `@${el.closest("[data-seated]").dataset.seated}` : ""}${el.closest(".l4-tester") ? "@tester" : ""}${el.closest(".l4-holder") ? "@holder" : ""}${el.closest(".l4-clip") ? "@clip" : ""}${el.closest('.l4-face[data-open="true"]') ? "@openface" : ""}`;
        const base = { name, text: el.tagName === "text", opacity, surface: surfaceOf(el) };
        if (cs.fill !== "none") out.push({ ...base, kind: "fill", paint: cs.fill, alpha: Number(cs.fillOpacity) });
        if (cs.stroke !== "none" && parseFloat(cs.strokeWidth) > 0) out.push({ ...base, kind: "stroke", paint: cs.stroke, alpha: Number(cs.strokeOpacity), width: parseFloat(cs.strokeWidth) });
      }
    };
    const art = document.querySelector(".l4-stage svg.il-art");
    scan(art, () => sys.Canvas);
    for (const glyph of document.querySelectorAll(".l4-glyph")) scan(glyph, (el) => getComputedStyle(el.closest("button") ?? el.closest(".l4-ctl") ?? document.body).backgroundColor);
    // What the art sits on: the first painted background up the tree.
    let backdrop = null;
    for (let n = art.parentElement; n && !backdrop; n = n.parentElement) {
      const bg = getComputedStyle(n).backgroundColor;
      if (bg !== "transparent" && !/^rgba\(.*,\s*0\)$/.test(bg)) backdrop = bg;
    }
    return { sys, backdrop, paints: out };
  });
}

/** Forced colours: every paint on the art is a system colour; every mark has 3:1 against the surface it sits on,
 * every label 4.5:1. The face lifted for the cutaway is faded on purpose and is measured apart. */
async function contrastChecks(t, page, where) {
  const { sys, backdrop, paints } = await paintProbe(page);
  const canvas = rgbOf(sys.Canvas).rgb;
  const system = new Set(Object.values(sys));
  t.eq(backdrop, sys.Canvas, `${where}: the art sits on the system Canvas colour`);
  const fixed = new Set();
  const weak = new Set();
  let worst = { mark: Infinity, text: Infinity };
  let n = 0;
  for (const p of paints) {
    const c = rgbOf(p.paint);
    const surface = rgbOf(p.surface)?.rgb ?? canvas;
    if (!c) {
      fixed.add(`${p.name} ${p.kind} ${p.paint}`);
      continue;
    }
    if (!system.has(p.paint)) fixed.add(`${p.name} ${p.kind} ${p.paint}`);
    if (p.name.includes("@openface")) continue;
    const shown = blend(c.rgb, surface, c.a * p.alpha * p.opacity);
    const r = ratio(shown, surface);
    if (r < 1.02) continue; // painted in the surface colour: a surface or a halo
    n += 1;
    const need = p.text && p.kind === "fill" ? 4.5 : 3;
    if (p.text && p.kind === "fill") worst.text = Math.min(worst.text, r);
    else worst.mark = Math.min(worst.mark, r);
    if (r < need) weak.add(`${p.name} ${p.kind} ${p.paint} ${r.toFixed(2)}:1 (needs ${need})`);
  }
  t.none([...fixed], `${where}: every paint on the art is a system colour`);
  t.none([...weak], `${where}: every mark has 3:1 and every label 4.5:1 against its surface (${n} paints)`);
  return { worstMark: Number(worst.mark.toFixed(2)), worstText: Number(worst.text.toFixed(2)), paints: n, sys };
}

/** Colours of rendered pixels, read from a screenshot. */
async function pixelsAt(page, points) {
  const b64 = (await page.screenshot()).toString("base64");
  return page.evaluate(
    async ({ b64, points }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext("2d");
      g.drawImage(bmp, 0, 0);
      return points.map(([x, y]) => [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3));
    },
    { b64, points },
  );
}

/** Screen points on named marks of the empty board: a hole recess, the bare board between four holes, a rail stripe,
 * a battery lead, a cutaway copper strip, a tester ray. Null where the mark is not drawn. */
function markPoints(page) {
  return page.evaluate(() => {
    const centre = (sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const b = e.getBoundingClientRect();
      return [b.x + b.width / 2, b.y + b.height / 2];
    };
    const along = (sel, at = 0.5) => {
      const e = document.querySelector(sel);
      if (!e || !e.getTotalLength) return null;
      const p = e.getPointAtLength(e.getTotalLength() * at).matrixTransform(e.getScreenCTM());
      return [p.x, p.y];
    };
    const a = centre('[data-hole="a7"]');
    const b = centre('[data-hole="b8"]');
    const c = centre('[data-hole="b7"]');
    return {
      recess: a,
      board: a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : null,
      betweenHoles: a && c ? [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2] : null,
      railStripe: along('[data-rail][data-powered="true"] .l4-rail-stripe') ?? along(".l4-rail-stripe"),
      lead: along(".l4-lead-wire", 0.3),
      testerRay: along(".l4-tester-ray"),
      ledRay: along(".l4-rays path"),
      cutaway: document.querySelector("[data-board]")?.dataset.cutaway === "true",
    };
  });
}

/** The same marks, measured on the rendered pixels: each against the bare board beside it. */
async function pixelChecks(t, page, where) {
  const m = await markPoints(page);
  const names = (m.cutaway ? ["betweenHoles"] : ["recess", "railStripe", "lead"]).concat(["testerRay", "ledRay"]).filter((k) => m[k]);
  const sysCanvas = rgbOf(await page.evaluate(() => {
    const e = document.createElement("span");
    e.style.color = "Canvas";
    document.body.append(e);
    const c = getComputedStyle(e).color;
    e.remove();
    return c;
  })).rgb;
  const px = await pixelsAt(page, [m.board, ...names.map((k) => m[k])]);
  const surface = m.cutaway ? sysCanvas : px[0];
  if (!m.cutaway) t.ok(ratio(px[0], sysCanvas) < 1.05, `${where}: the bare board's pixels are the system Canvas colour`, JSON.stringify([px[0], sysCanvas]));
  const measured = {};
  names.forEach((k, i) => {
    const r = ratio(px[i + 1], surface);
    measured[k === "betweenHoles" ? "copper" : k] = Number(r.toFixed(2));
    t.ok(r >= 3, `${where}: ${k === "betweenHoles" ? "cutaway copper" : k} pixels have 3:1 against the board pixels`, `${r.toFixed(2)}:1 ${JSON.stringify(px[i + 1])} on ${JSON.stringify(surface)}`);
  });
  return measured;
}

// Engineering depth open in a short window: the rail does not scroll and the heading stays on screen.
const DEPTH_MODES = [
  { tag: "normal" },
  { tag: "forced-light", forced: true },
  { tag: "forced-dark", forced: true, scheme: "dark" },
];
for (const size of [
  { width: 1280, height: 640 },
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
]) {
  for (const mode of DEPTH_MODES) {
    gate(`depth-fit-${size.width}x${size.height}-${mode.tag}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1" }, async ({ t, d, page, shot }) => {
      const fit = async (where) => {
        const m = await page.evaluate(() => {
          const rail = document.querySelector(".il-card-body");
          const rb = rail.getBoundingClientRect();
          const hb = document.querySelector("#l4-heading").getBoundingClientRect();
          const db = document.querySelector(".il-depth-text")?.getBoundingClientRect();
          return { scroll: rail.scrollHeight, client: rail.clientHeight, top: rail.scrollTop, docScroll: document.documentElement.scrollHeight, inner: innerHeight, heading: { top: hb.top, bottom: hb.bottom, h: hb.height }, depthBottom: db ? db.bottom : null, railBottom: rb.bottom };
        });
        t.ok(m.scroll <= m.client && m.top === 0, `${where}: the rail has 0 px of overflow`, `${m.scroll}/${m.client}, scrolled ${m.top}`);
        t.ok(m.docScroll <= m.inner, `${where}: the page does not scroll`, `${m.docScroll}/${m.inner}`);
        t.ok(m.heading.h > 0 && m.heading.top >= 0 && m.heading.bottom <= m.inner, `${where}: the heading is on screen`, JSON.stringify(m.heading));
        t.ok(m.depthBottom !== null && m.depthBottom <= m.railBottom + 0.5, `${where}: the open depth line ends inside the rail`, `${m.depthBottom} vs ${m.railBottom}`);
        t.note(where, `${m.scroll}/${m.client}`);
      };
      await d.act("skip");
      await d.waitScreen("s2");
      // The pair that overflowed in review: predict 2, why 0.
      await d.pick("predict", 2);
      await d.primary();
      await d.pick("why", 0);
      await d.primary();
      await d.s2Readings();
      await d.primary();
      await d.poke('[data-reconcile="0"]');
      await d.poke(".il-depth-toggle");
      let s = await d.snap();
      t.eq([s.pair, s.depthText], [pairKey(2, 0), L("l4.s2.eng")], "Screen 2, pair (2, 0): Engineering depth is open");
      await fit("Screen 2 depth open");
      await copyChecks(t, page, "Screen 2 depth open");
      await shot("s2-depth-open");
      await d.primary();
      await d.waitScreen("s3");
      await d.act("cutaway");
      for (const zone of ["row", "trench", "rail"]) await d.poke(`[data-zone-btn="${zone}"]`);
      await d.poke(".il-depth-toggle");
      s = await d.snap();
      t.ok(!!s.depthText && s.depthText !== L("l4.s2.eng"), "Screen 3: Engineering depth is open", s.depthText ?? "none");
      await fit("Screen 3 depth open");
      await copyChecks(t, page, "Screen 3 depth open");
      if (mode.forced) t.note("contrast", await contrastChecks(t, page, "Screen 3 depth open"));
      await shot("s3-depth-open");
    });
  }
}

/** Every seated slot: its visible words, the least gap from any word to the inside of its border, and whether it scrolls. */
async function seatedSlotFit(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".l4-seated-slot")].map((slot) => {
      const sb = slot.getBoundingClientRect();
      const cs = getComputedStyle(slot);
      const inner = { l: sb.left + parseFloat(cs.borderLeftWidth), r: sb.right - parseFloat(cs.borderRightWidth), t: sb.top + parseFloat(cs.borderTopWidth), b: sb.bottom - parseFloat(cs.borderBottomWidth) };
      let gap = Infinity;
      const walker = document.createTreeWalker(slot, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) gap = Math.min(gap, r.left - inner.l, inner.r - r.right, r.top - inner.t, inner.b - r.bottom);
      }
      return { part: slot.dataset.part, text: slot.textContent.replace(/\s+/g, " ").replace("✓", "").trim(), gap: Number(gap.toFixed(2)), w: sb.width, h: sb.height, fits: slot.scrollHeight <= slot.clientHeight + 1 && slot.scrollWidth <= slot.clientWidth + 1 };
    }),
  );
}
// Stacked dock: a slot's text keeps clear of its border, on the tray and seated.
for (const mode of DEPTH_MODES) {
  gate(`stacked-slots-1024x768-${mode.tag}`, { width: 1024, height: 768, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    const b = await d.board();
    t.eq((await d.snap()).layout, "stacked", "1024x768 is the stacked layout");
    // On the tray: every slot, the resistor's long name included, on two lines at most, 3 px inside its border.
    const resting = await textFit(page, ".l4-slot:not(.l4-seated-slot), .l4-reset");
    t.eq(resting.length, 6, "five tray slots and Reset board");
    for (const slot of resting) t.ok(slot.fits && slot.gap >= 3 && slot.lines <= 2, `${slot.id} on the tray: its words sit at least 3 px inside its border, on two lines at most`, JSON.stringify(slot));
    t.note("tray slots", resting);
    await shot("tray-slots");
    await d.poke('.l4-tray[data-part="resistor"]');
    const held = await textFit(page, '.l4-slot[data-slot="hand"]');
    t.ok(held.length === 1 && held[0].fits && held[0].gap >= 3 && held[0].lines <= 2, "the resistor's slot while it is in hand: the same", JSON.stringify(held));
    await d.act("cancel-place");
    await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
    await d.place("led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`);
    await d.place("jumper1", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`);
    await d.place("jumper2", `${b.g[3]}${b.r[3]}`, `${b.far[1]}${b.r[4]}`);
    await d.place("jumper3", `${b.far[2]}${b.r[3]}`, `${b.far[3]}${b.r[4]}`);
    const slots = await seatedSlotFit(page);
    t.eq(slots.length, 5, "five seated slots");
    for (const slot of slots) t.ok(slot.gap >= 2 && slot.fits, `${slot.part}: the seated slot's text sits at least 2 px inside its border`, JSON.stringify(slot));
    t.note("slots", slots);
    if (mode.forced) t.note("contrast", await contrastChecks(t, page, "all parts seated"));
    await shot("seated-slots");
  });
}

// Tenth repair (Darren P1, Leo low 4, Fable F5, Neon F4.2): a seated slot says which side a rail hole is on (L+2 to
// R+2, never "+2 to +2"), every rail end on the board reads differently, and the longer words still fit the slot in
// both layouts, row 10 included.
for (const [w, h, layout] of [[1280, 640, "landscape"], [1024, 768, "stacked"]])
  for (const mode of DEPTH_MODES) {
    gate(`dock-rail-side-${w}x${h}-${mode.tag}`, { width: w, height: h, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
      await d.skipTo("s5");
      const b = await d.board();
      t.eq((await d.snap()).layout, layout, `${w}x${h} is the ${layout} layout`);
      // Rows clear of the fort clip in any dealt setup; row 10 gives the longest names.
      const [r1, r2, r3] = [b.r[1], b.r[2], b.r[3]];
      const SEATS = [
        ["resistor", "w10", "y10", "L+10 to R+10"],
        ["jumper1", "x10", "z10", "L−10 to R−10"],
        ["jumper2", `w${r1}`, `y${r1}`, `L+${r1} to R+${r1}`],
        ["jumper3", `x${r2}`, `z${r2}`, `L−${r2} to R−${r2}`],
        ["led", `y${r3}`, `c${r3}`, `R+${r3} to c${r3}`],
      ];
      for (const [part, a, z] of SEATS) await d.place(part, a, z);
      const slots = await seatedSlotFit(page);
      t.eq(slots.length, 5, "five seated slots");
      for (const [part, , , holes] of SEATS) {
        const slot = slots.find((x) => x.part === part);
        t.ok(!!slot && slot.text.endsWith(`: ${holes}`), `${part}: the slot reads "${holes}"`, slot?.text ?? "none");
        t.ok(!!slot && slot.gap >= 2 && slot.fits, `${part}: the words sit at least 2 px inside the slot's border`, JSON.stringify(slot));
      }
      t.eq(new Set(slots.map((x) => x.text.split(": ")[1])).size, 5, "no two slots read alike");
      t.ok(slots.every((x) => !/^([+−]\d+) to \1$/.test(x.text.split(": ")[1])), "no slot reads as one hole twice");
      const s = await d.snap();
      t.ok(Object.values(s.seatedSlots).every((x) => /(Left|Right)/.test(x.name)), "each slot's accessible name still spells the side out", JSON.stringify(Object.values(s.seatedSlots).map((x) => x.name)));
      t.note("slots", slots);
      await shot("dock");
    });
  }

// A rail pair's name keeps clear of parts that cross its rails: it moves along the pair to a clear stretch. With no
// clear stretch it is left out.
/** Each rail name: where it is, whether it reports a clear stretch, which seated parts its box meets, and the pixels
 * inside its box that carry its own colour. */
async function railNameProbe(page) {
  const labels = await page.evaluate(() => {
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    return [...document.querySelectorAll("[data-rail-name]")].map((e) => {
      const b = e.getBoundingClientRect();
      const hits = [...document.querySelectorAll("[data-seated]")]
        .filter((p) => [...p.querySelectorAll("path,rect,circle,text")].some((shape) => !shape.matches(".l4-hintcue,.l4-selected") && hit(shape.getBoundingClientRect(), b)))
        .map((p) => p.dataset.seated);
      return {
        side: e.dataset.railName,
        clear: e.dataset.clear,
        hits,
        box: [Math.floor(b.x), Math.floor(b.y), Math.ceil(b.width), Math.ceil(b.height)],
        fill: getComputedStyle(e).fill,
        afterParts: [...document.querySelectorAll("[data-seated]")].every((p) => p.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING),
      };
    });
  });
  const masks = await inkMasks(page, labels);
  return labels.map((l, i) => ({ ...l, mask: masks[i], ink: masks[i].reduce((n, v) => n + v, 0) }));
}

/** For each { box, fill }: a 0/1 mask of the box's screenshot pixels that carry the fill colour. */
async function inkMasks(page, labels) {
  const b64 = (await page.screenshot()).toString("base64");
  return page.evaluate(
    async ({ b64, labels }) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
      const c = new OffscreenCanvas(bmp.width, bmp.height);
      const g = c.getContext("2d");
      g.drawImage(bmp, 0, 0);
      return labels.map(({ box, fill }) => {
        const want = /rgba?\(([^)]+)\)/.exec(fill)[1].split(/[,\s/]+/).filter(Boolean).map(Number);
        const data = g.getImageData(...box).data;
        const mask = [];
        for (let i = 0; i < data.length; i += 4) mask.push(Math.abs(data[i] - want[0]) + Math.abs(data[i + 1] - want[1]) + Math.abs(data[i + 2] - want[2]) < 90 ? 1 : 0);
        return mask;
      });
    },
    { b64, labels },
  );
}

/** A label that has to stay readable where it is: every glyph pixel it had on the empty board is still its own. */
function keptInk(t, was, now, label) {
  const kept = was.mask.length === now.mask.length ? was.mask.reduce((n, v, i) => n + (v && now.mask[i] ? 1 : 0), 0) : Math.min(was.ink, now.ink);
  t.ok(was.ink >= 4 && kept >= was.ink * 0.97, `${label} keeps its glyph pixels`, `${kept}/${was.ink}`);
  t.ok(now.ink <= was.ink * 1.6, `${label} is not swallowed by a wire's colour (its halo keeps the gaps)`, `${now.ink} label-coloured pixels in the box, ${was.ink} before`);
  return { before: was.ink, kept, after: now.ink };
}

// Each of these board-art gates also runs once in the stacked layout, at 1024x768.
const STACKED = { width: 1024, height: 768 };
for (const [mode, setup, seed, size] of [...DEPTH_MODES.flatMap((m) => [[m, "standard", 4], [m, "covered", 7], [m, "rightPower", 1]]), [DEPTH_MODES[0], "standard", 4, STACKED], [DEPTH_MODES[0], "covered", 7, STACKED]]) {
  gate(`rail-name-over-jumper-${setup}-${mode.tag}${size ? "-1024x768" : ""}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed }, async ({ t, d, page, shot }) => {
    if (size) t.eq((await d.snap()).layout, "stacked", "this window uses the stacked layout");
    await d.skipTo("s5");
    t.eq((await d.board()).variant, setup, `this seed deals the ${setup} setup`);
    const before = await railNameProbe(page);
    t.eq(before.map((l) => [l.side, l.clear, l.hits]).sort(), [["left", "true", []], ["right", "true", []]], "both rail pairs are named, each on a clear stretch of the empty board");
    const check = async (where, expectMoved) => {
      const now = await railNameProbe(page);
      const moved = [];
      for (const l of now) {
        const was = before.find((x) => x.side === l.side);
        const shifted = Math.abs(l.box[1] - was.box[1]) > 2;
        if (shifted) moved.push(l.side);
        t.ok(l.afterParts, `${where}: ${l.side} rail name is painted after every seated part`);
        // A name is drawn only on a clear stretch; with none it is left out, never laid over a part.
        t.eq(l.clear, "true", `${where}: ${l.side} rail name is drawn on a clear stretch`);
        t.eq(l.hits, [], `${where}: ${l.side} rail name's box meets no seated part`);
        t.ok(l.ink >= was.ink * 0.9 && l.ink <= was.ink * 1.15, `${where}: ${l.side} rail name is drawn whole on its clear stretch`, `${l.ink} label-coloured pixels, ${was.ink} on the empty board`);
      }
      if (expectMoved) t.eq(moved.sort(), expectMoved, `${where}: the names that had to move did`);
      t.note(`${where} names`, now.map((l) => ({ side: l.side, clear: l.clear, hits: l.hits, box: l.box })));
      return now;
    };
    // The reviewer's jumper, g6 to z6, and its mirror on the left rails: each crosses one pair.
    await d.place("jumper1", "g6", "z6");
    await d.place("jumper2", "d6", "w6");
    const crossed = await check("jumpers g6-z6 and d6-w6");
    t.eq(crossed.map((l) => l.clear).sort(), ["true", "true"], "one crossing part leaves a clear stretch on each pair");
    if (mode.forced) t.note("contrast", await contrastChecks(t, page, "jumpers across the rails"));
    await shot("rail-names-clear-of-jumpers");
    // The second reviewer's parts: a resistor from w6 to a6, then a jumper from w9 to x9, and their mirrors.
    await d.act("reset-board");
    await d.place("resistor", "w6", "a6");
    const one = await check("resistor w6-a6");
    t.eq(one.find((l) => l.side === "left").clear, "true", "the left name finds a stretch clear of the resistor");
    await shot("rail-name-clear-of-resistor");
    await d.place("jumper1", "w9", "x9");
    await d.place("jumper2", "j6", "z6");
    await d.place("jumper3", "y9", "z9");
    const both = await check("resistor w6-a6, jumpers w9-x9, j6-z6 and y9-z9");
    // Six open rows under the fort clip leave no stretch long enough between row 6 and row 9: both names are left
    // out. The chip, the stripes, the ferrules and the hole names still say which pair has the battery.
    t.eq(both.map((l) => l.side).sort(), setup === "covered" ? [] : ["left", "right"], setup === "covered" ? "under the fort clip there is no clear stretch: neither name is drawn over the parts" : "both names sit on a clear stretch");
    const told = await d.snap();
    const side = told.power === "RP" ? "right" : "left";
    const pair = side === "left" ? ["LM", "LP"] : ["RM", "RP"];
    t.eq([told.powerChip?.side, told.leads, told.ferrules, told.railsPowered], [side, side, pair, pair], "the power chip, the leads, the ferrules and the solid stripes still name the battery pair");
    const stripes = (await powerProbe(page)).stripes;
    t.eq(stripes.filter((x) => x.powered === "false").map((x) => [x.rail, x.dash !== "none"]).sort(), (side === "left" ? ["RM", "RP"] : ["LM", "LP"]).map((rail) => [rail, true]), "the other pair's stripes are dashed");
    const names = await page.evaluate(() => ["w6", "x6", "y6", "z6"].map((id) => document.querySelector(`[data-hole="${id}"]`).getAttribute("aria-label")));
    t.ok(names.every((n) => n && n.length > 8) && new Set(names).size === 4, "each rail hole keeps its own accessible name", JSON.stringify(names));
    t.note("rail hole names", names);
    if (mode.forced) t.note("contrast", await contrastChecks(t, page, "parts across both rail pairs"));
    await shot("rail-names-with-resistor-and-jumpers");
  });
}

// ── Third repair ──────────────────────────────────────────────────────────────

// Screen 4 names a power rail as a rail and a half-row as a five-hole strip.
gate("s4-rail-lines", { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  let s;
  const led = async (a, b, key, where) => {
    await d.setSwitch(false);
    if ((await d.snap()).seated.includes("led")) {
      await d.poke('.l4-seated-slot[data-part="led"]');
      await d.poke('[data-menu] [data-action="remove"]');
    }
    await d.place("led", a, b);
    await d.act("switch");
    s = await d.snap();
    t.eq([s.s4line, s.prompt, s.ledLit, s.primary.ready], [L(key), L("l4.s4.promptLed"), "false", false], `${where}: ${key}, the LED prompt, dark, Continue locked`);
  };
  await led("x3", "x7", "l4.s4.wrongSameRailLed", "LED x3 to x7, both legs in the minus rail");
  t.lacks(s.s4line, ["five-hole"], "a rail is never called a five-hole row or strip");
  await shot("led-in-minus-rail");
  await led("w5", "w8", "l4.s4.wrongSameRailLed", "LED w5 to w8, both legs in the plus rail");
  t.eq(s.pill, L("l4.status.beaconDark"), "no cutoff: the LED is bypassed by its own rail");
  await led("c4", "d4", "l4.s4.wrongSameRowLed", "LED c4 to d4, both legs in one half-row");
  // The resistor, both ends in the plus rail and then both in one half-row.
  await d.setSwitch(false);
  await d.poke('.l4-seated-slot[data-part="led"]');
  await d.poke('[data-menu] [data-action="remove"]');
  for (const [a, b, key, where] of [["w2", "w3", "l4.s4.wrongSameRailResistor", "resistor w2 to w3, both ends in the plus rail"], ["a3", "b3", "l4.s4.wrongSameRowResistor", "resistor a3 to b3, both ends in one half-row"]]) {
    await d.setSwitch(false);
    await d.poke('.l4-seated-slot[data-part="resistor"]');
    await d.poke('[data-menu] [data-action="remove"]');
    await d.place("resistor", a, b);
    await d.act("switch");
    s = await d.snap();
    t.eq([s.s4line, s.ledLit, s.primary.ready], [L(key), null, false], `${where}: ${key}`);
    if (key.includes("Rail")) {
      t.lacks(s.s4line, ["five-hole"], "the resistor's rail is never called a five-hole strip");
      await shot("resistor-in-plus-rail");
    }
  }
});

// Screen 4 built LED first: the checklist, the line and Professor Ohmie's text are true with the switch off and on.
gate("s4-led-first", { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  let s = await d.snap();
  t.eq([s.prof[0], s.profSteps], [L("l4.s4.textBuild"), ["done", "current", "todo"]], "at the handover the text names the plus rail and row 3, as the board has it");
  await d.poke('.l4-seated-slot[data-part="resistor"]');
  await d.poke('[data-menu] [data-action="remove"]');
  s = await d.snap();
  t.eq(s.prof[0], L("l4.s4.textBuildCustom"), "with the starter resistor lifted the text no longer claims plus rail to row 3");
  await d.place("resistor", "x6", "a6");
  s = await d.snap();
  t.eq([s.profSteps, s.prof[0]], [["done", "current", "todo"], L("l4.s4.textBuildCustom")], "resistor x6 to a6, on the minus side: step 1 done, the loop still open");
  await d.place("led", "w4", "b6");
  s = await d.snap();
  t.eq([s.profSteps, s.s4line, s.prompt, s.prof[0], s.primary.ready, s.ledLit, s.tray], [["done", "done", "done"], L("l4.s4.wrongSwitchOff"), L("l4.s4.promptSwitchOn"), L("l4.s4.textBuildCustom"), false, "false", ["jumper1"]], "LED w4 to b6, switch off: all three steps done, the switch-off line, the switch prompt, the order-neutral text");
  await shot("led-first-switch-off");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.profSteps, s.s4line, s.prof[0], s.primary.ready, s.ledLit, s.pill], [["done", "done", "done"], L("l4.s4.success"), L("l4.s4.textBuildCustom"), true, "true", L("l4.status.beaconLit")], "switch on: lit, the success line, the same true text, Continue ready");
  t.lacks(s.rail, ["row 3", L("l4.s4.textBuild")], "nothing on the rail claims the resistor feeds row 3");
  await shot("led-first-lit");
});

gate("s4-resistor-first", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.place("led", "c3", "c5");
  await d.place("jumper1", "e5", "x5");
  let s = await d.snap();
  t.eq([s.profSteps, s.s4line, s.prompt, s.prof[0]], [["done", "done", "done"], L("l4.s4.wrongSwitchOff"), L("l4.s4.promptSwitchOn"), L("l4.s4.textBuild")], "the supplied order, switch off: all steps done and the text still names plus rail to row 3, which is true");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.profSteps, s.s4line, s.prof[0], s.ledLit], [["done", "done", "done"], L("l4.s4.success"), L("l4.s4.textBuild"), "true"], "switch on: lit, the same text");
});

gate("s4-led-first-reversed", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.poke('.l4-seated-slot[data-part="resistor"]');
  await d.poke('[data-menu] [data-action="remove"]');
  await d.place("resistor", "x6", "a6");
  await d.place("led", "b6", "w4");
  await d.place("jumper1", "e9", "f9");
  await d.act("switch");
  const s = await d.snap();
  t.eq([s.s4line, s.ledLit, s.primary.ready], [L("l4.s4.wrongReversedLed"), "false", false], "LED-first order with the LED reversed: the reversed line, never the resistor line");
});

// Screen 5 More help: a rail is a rail on the powered and the unpowered pair; a half-row is a five-hole strip; a
// bypass that runs across the trench speaks of the LED's legs.
for (const [setup, seed] of [["standard", 4], ["rightPower", 1], ["covered", 7]]) {
  gate(`s5-rail-vs-strip-${setup}`, { query: "?review=1", reduced: true, seed }, async ({ t, d, shot }) => {
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    await d.act("hint");
    await d.act("hint");
    await d.act("switch");
    const r0 = b.r[0];
    let s;
    for (const [a, c, where] of [[`w${r0}`, "w10", `left plus rail (${b.P === "w" ? "powered" : "unpowered"})`], [`y${r0}`, "y10", `right plus rail (${b.P === "y" ? "powered" : "unpowered"})`], ["x5", "x7", "left minus rail"]]) {
      if ((await d.snap()).seated.length) await d.act("reset-board");
      await d.place("led", a, c);
      s = await d.snap();
      t.eq([s.hint?.text, s.hintAbout, s.hintCues, s.ledLit, s.pill, s.solved], [L("l4.s5.hint2LedSameRail"), "ledSameRail", ["part:led"], "false", L("l4.status.beaconDark"), null], `LED ${a} to ${c}, ${where}: the same-rail line, the LED marked, dark, no cutoff, no credit`);
      t.lacks(s.hint.text, ["five-hole"], `LED ${a} to ${c}: the rail is not called a five-hole strip`);
      if (a.startsWith("w")) await shot("led-in-one-rail");
    }
    await d.act("reset-board");
    await d.place("led", `b${r0}`, `c${r0}`);
    s = await d.snap();
    t.eq([s.hint?.text, s.hintAbout, s.hintCues], [L("l4.s5.hint2LedBypassed"), "ledBypassed", ["part:led"]], `LED b${r0} to c${r0}: one five-hole strip, the strip line`);
    // The reviewer's bypass across the trench: LED b to f on one row, jumpers c to e8 and d8 to g.
    await d.act("reset-board");
    await d.place("led", `b${r0}`, `f${r0}`);
    await d.place("jumper1", `c${r0}`, "e8");
    await d.place("jumper2", "d8", `g${r0}`);
    s = await d.snap();
    t.eq([s.hint?.text, s.hintAbout, s.hintCues, s.ledLit], [L("l4.s5.hint2LedJumperBypass"), "ledJumperBypass", ["part:led"], "false"], `LED b${r0} to f${r0} bridged by c${r0}-e8 and d8-g${r0}: the jumper-path line`);
    t.has(s.hint.text, "between its legs", "it speaks of the bridge between the LED's legs");
    t.lacks(s.hint.text, ["rows", "five-hole"], "it names no rows and no strip");
    await shot("bypass-across-the-trench");
  });
}

// A skip after +30 speaks of mastery while setups are still unseen (the reviewer's two repros). Without mastery the
// exhausted lines stay: leo-test-a and leo-zero-best hold those.
gate("mastered-skip-recap", { reduced: true, query: "?review=1", seed: 4, timeout: 400000 }, async ({ t, d, shot }) => {
  await d.toS5();
  await d.solve();
  let s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")]], "first setup, clean: +30");
  t.note("dealLabel", s.deal);
  await d.act("deal");
  await d.settle(120);
  s = await d.snap();
  t.eq([s.seated, s.solved], [[], null], "another layout is dealt: one setup seen, two unseen");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results, s.restart], [L("l4.s5.skippedRecapMastered"), [L("l4.s5.xpSkipped"), L("l4.s5.bestUnaided")], true], "skipping it: the mastered recap, 0 XP this run, the +30 best kept");
  t.has(s.live, L("l4.s5.skippedRecapMastered"), "and the mastered recap is announced");
  t.lacks(`${s.rail} ${s.live}`, ["Every board setup", L("l4.s5.skippedRecapExhausted"), L("l4.s5.skippedRecap")], "nothing says every setup appeared, and nothing promises XP for a replay");
  await shot("mastered-skip-recap");
});

gate("mastered-skip-solve", { reduced: true, query: "?review=1", seed: 4, timeout: 400000 }, async ({ t, d, shot }) => {
  await d.toS5();
  await d.solve();
  let s = await d.snap();
  t.eq(s.results, [L("l4.s5.xpUnaided")], "first setup, clean: +30");
  await d.act("restart");
  await d.settle(150);
  await d.skipTo("s5");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.restart], [{ outcome: "skipped", line: L("l4.s5.skippedPriorSolvedMastered") }, [L("l4.s5.xpSkipped"), L("l4.s5.bestUnaided")], null, true], "Replay, skip Screens 1 to 4, solve: the mastered line, 0 XP this run, the +30 best kept, Replay only");
  t.has(s.live, L("l4.s5.skippedPriorSolvedMastered"), "and it is announced");
  t.lacks(`${s.rail} ${s.live}`, ["Every board setup", L("l4.s5.skippedPriorSolvedExhausted"), L("l4.s5.skippedPriorSolved")], "nothing says every setup appeared, and nothing promises XP for a replay");
  await shot("mastered-skip-solve");
  await d.act("restart");
  await d.settle(150);
  await d.toS5();
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results.includes(L("l4.s5.bestUnaided"))], ["practice", true], "a clean run after that is practice and the +30 best still stands");
  t.lacks(s.rail, ["Every board setup"], "still no claim that every setup appeared");
  t.note("cleanRunAfter", { solved: s.solved, results: s.results, text: s.text });
});

// Row numbers in the trench: painted on a halo after every wire and lead and before every component body, so a wire
// never hides a number and a number never hides an LED or a resistor. None on covered rows.
for (const [mode, setup, seed, size] of [...DEPTH_MODES.flatMap((m) => [[m, "standard", 4], [m, "covered", 7]]), [DEPTH_MODES[0], "standard", 4, STACKED], [DEPTH_MODES[2], "covered", 7, STACKED]]) {
  gate(`row-numbers-over-wires-${setup}-${mode.tag}${size ? "-1024x768" : ""}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed }, async ({ t, d, page, shot }) => {
    if (size) t.eq((await d.snap()).layout, "stacked", "this window uses the stacked layout");
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    const probe = async () => {
      const labels = await page.evaluate(() => {
        const parts = document.querySelector("[data-parts]");
        const after = (x, y) => !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING);
        const wires = [...parts.querySelectorAll("[data-part-leads], [data-seated]")].filter((g) => g.matches("[data-part-leads]") || g.querySelector(".l4-jacket"));
        const bodies = [...parts.querySelectorAll("[data-seated]")].filter((g) => g.querySelector(".l4-body"));
        const cues = [...parts.querySelectorAll(".l4-hintcue")];
        return [...document.querySelectorAll("[data-rownum]")].map((e) => {
          const r = e.getBoundingClientRect();
          const layered = parts.contains(e) && wires.every((w) => after(w, e)) && bodies.every((body) => after(e, body)) && cues.every((cue) => bodies.every((body) => after(body, cue)));
          return { row: Number(e.dataset.rownum), box: [Math.floor(r.x), Math.floor(r.y), Math.ceil(r.width), Math.ceil(r.height)], fill: getComputedStyle(e).fill, halo: parseFloat(getComputedStyle(e).strokeWidth), order: getComputedStyle(e).paintOrder, layered, wires: wires.length, bodies: bodies.length };
        });
      });
      const masks = await inkMasks(page, labels);
      return labels.map((l, i) => ({ ...l, mask: masks[i], ink: masks[i].reduce((n, v) => n + v, 0) }));
    };
    const open = setup === "covered" ? [5, 6, 7, 8, 9, 10] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const before = await probe();
    t.eq(before.map((l) => l.row), open, setup === "covered" ? "rows 5 to 10 are numbered; the four rows under the fort clip have no number" : "all ten rows are numbered");
    t.ok(before.every((l) => l.layered && l.halo >= 3.5 && l.halo <= 4 && l.order.startsWith("stroke")), "every number is painted inside the parts group, on a halo 3.5 to 4 px wide drawn under its glyph", JSON.stringify(before.map((l) => [l.row, l.layered, l.halo, l.order])));
    // The reviewer's wires: d8 to g9, d5 to g4 (d5 to g6 under the clip, where row 4 is covered), an LED from e6 to
    // f6, and a resistor on extension leads from a7 to j7.
    await d.place("jumper1", "d8", "g9");
    await d.place("jumper2", "d5", setup === "covered" ? "g6" : "g4");
    await d.place("led", "e6", "f6");
    await d.place("resistor", "a7", "j7");
    await d.place("jumper3", "e10", "f10");
    let s = await d.snap();
    t.eq([s.seated, s.extended], [["jumper1", "jumper2", "jumper3", "led", "resistor"], ["resistor"]], "five parts cross the trench, the resistor on extension leads");
    const after = await probe();
    t.eq(after.map((l) => l.row), open, "the same rows are numbered with the parts down");
    const inks = {};
    // Rows 6 and 7 carry a component body across the trench (the LED, the resistor): there the body wins and the
    // number is hidden by design. Every other number keeps its glyph under the wires.
    const under = [6, 7];
    t.eq([after[0].wires, after[0].bodies], [5, 2], "the parts group holds five wire groups (three jumpers, two sets of legs) and two component bodies");
    for (const l of after) {
      t.ok(l.layered, `row ${l.row}: its number is painted after every wire and lead and before every component body`);
      const was = before.find((x) => x.row === l.row);
      if (under.includes(l.row)) {
        t.ok(l.ink <= was.ink * 0.25, `row ${l.row}: the component body across the trench covers the number`, `${l.ink} of ${was.ink} glyph pixels still show`);
        inks[l.row] = { before: was.ink, after: l.ink, hidden: true };
      } else inks[l.row] = keptInk(t, was, l, `row ${l.row}: the number, under a wire or not,`);
    }
    // The LED's body is whole over row 6: its rim circle is the top painted thing at its centre line.
    const body = await page.evaluate(() => {
      const led = document.querySelector('[data-seated="led"] .l4-body').getBoundingClientRect();
      const num = document.querySelector('[data-rownum="6"]').getBoundingClientRect();
      const top = document.elementsFromPoint(led.x + led.width / 2, led.y + led.height / 2).find((e) => e.closest("svg.il-art") && e.tagName !== "svg");
      return { overlaps: led.left < num.right && num.left < led.right && led.top < num.bottom && num.top < led.bottom, bodyAfterNumber: !!(document.querySelector('[data-rownum="6"]').compareDocumentPosition(document.querySelector('[data-seated="led"] .l4-body')) & Node.DOCUMENT_POSITION_FOLLOWING), top: top?.getAttribute("class") ?? null };
    });
    t.ok(body.overlaps && body.bodyAfterNumber, "the LED body lies over row 6's number and is painted after it", JSON.stringify(body));
    t.note("ink", inks);
    if (mode.forced) t.note("contrast", await contrastChecks(t, page, "wires across the trench"));
    await shot("row-numbers-over-wires");
  });
}

// Hint 2 on a rail short: the shorting wire itself is marked, and the rail cues start below the fort clip.
for (const [mode, setup, seed, size] of [...DEPTH_MODES.map((m) => [m, "covered", 7]), [DEPTH_MODES[0], "standard", 4], [DEPTH_MODES[0], "rightPower", 1], [DEPTH_MODES[1], "covered", 7, STACKED]]) {
  gate(`s5-short-cue-${setup}-${mode.tag}${size ? "-1024x768" : ""}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed }, async ({ t, d, page, shot }) => {
    if (size) t.eq((await d.snap()).layout, "stacked", "this window uses the stacked layout");
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    await d.act("hint");
    await d.act("hint");
    await d.act("switch");
    await d.place("jumper1", `${b.P}9`, `${b.M}9`);
    let s = await d.snap();
    await railCueChecks(t, page, '[data-hint-cue="rail"]', "More help's rail outlines");
    t.eq([s.pill, s.hint?.text, s.hintAbout, s.hintCues], [L("l4.status.cutoffTripped"), L("l4.s5.hint2Short"), "short", ["part:jumper1", "rail:", "rail:"]], `a jumper from ${b.P}9 to ${b.M}9 with the switch on: the cutoff trips; More help marks that jumper and both powered rails`);
    const geo = await page.evaluate(() => {
      const box = (e) => {
        if (!e) return null;
        const r = e.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height };
      };
      const ring = document.querySelector('[data-hint-cue="part"][data-hint-part="jumper1"]');
      const cs = ring ? getComputedStyle(ring) : null;
      const m = ring?.getScreenCTM();
      const cx = Number(ring?.getAttribute("cx"));
      const cy = Number(ring?.getAttribute("cy"));
      const rr = Number(ring?.getAttribute("r"));
      const points = ring ? Array.from({ length: 72 }, (_, i) => [cx + Math.cos((i * Math.PI) / 36) * rr, cy + Math.sin((i * Math.PI) / 36) * rr]).map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]) : [];
      return {
        ring: box(ring),
        stroke: cs?.stroke ?? null,
        strokeWidth: cs ? parseFloat(cs.strokeWidth) : 0,
        points,
        jacket: box(document.querySelector('[data-seated="jumper1"] .l4-jacket')),
        rails: [...document.querySelectorAll('[data-hint-cue="rail"]')].map(box),
        clip: box(document.querySelector("[data-clip]")),
        firstOpen: box(document.querySelector('.l4-hole:not([aria-disabled="true"])')),
        board: box(document.querySelector("[data-parts]")),
      };
    });
    const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2];
    const [rx, ry] = mid(geo.ring ?? { x: 0, y: 0, w: 0, h: 0 });
    t.ok(!!geo.ring && !!geo.jacket && rx >= geo.jacket.x - 2 && rx <= geo.jacket.x + geo.jacket.w + 2 && ry >= geo.jacket.y - 2 && ry <= geo.jacket.y + geo.jacket.h + 2, "the mark is a ring centred on the shorting jumper's own wire", JSON.stringify([geo.ring, geo.jacket]));
    // The ring is drawn: its dashes show in the rendered pixels in the cue colour.
    const canvasCss = await page.evaluate(() => {
      const e = document.createElement("span");
      e.style.color = "Canvas";
      document.body.append(e);
      const c = getComputedStyle(e).color;
      e.remove();
      return c;
    });
    // A system colour may carry alpha: what shows is the stroke laid over the surface.
    const paint = rgbOf(geo.stroke) ?? { rgb: [0, 0, 0], a: 1 };
    const want = blend(paint.rgb, rgbOf(canvasCss).rgb, paint.a);
    const px = await pixelsAt(page, geo.points);
    const drawn = px.filter((p) => Math.abs(p[0] - want[0]) + Math.abs(p[1] - want[1]) + Math.abs(p[2] - want[2]) < 90).length;
    t.ok(geo.strokeWidth >= 2 && drawn >= 20, "the ring's dashes are visible in the rendered pixels", `${drawn}/72 sample points in ${geo.stroke}`);
    t.note("ring", { stroke: geo.stroke, width: geo.strokeWidth, drawn });
    t.eq(geo.rails.length, 2, "both powered rails are outlined");
    if (setup === "covered") {
      const clipBottom = geo.clip.y + geo.clip.h;
      for (const r of geo.rails) t.ok(r.y >= clipBottom - 0.5, "a rail outline starts below the fort clip", `outline top ${r.y.toFixed(1)}, clip bottom ${clipBottom.toFixed(1)}`);
      t.note("railCueTops", { tops: geo.rails.map((r) => Number(r.y.toFixed(1))), clipBottom: Number(clipBottom.toFixed(1)) });
    }
    if (mode.forced) t.note("contrast", await contrastChecks(t, page, "rail short hint"));
    await shot("short-hint-marks-the-wire");
    // A second, separate short: no single wire clears it, so only the rails are marked.
    await d.place("jumper2", `${b.P}8`, `${b.M}8`);
    s = await d.snap();
    t.eq([s.hint?.text, s.hintCues], [L("l4.s5.hint2Short"), ["rail:", "rail:"]], "two separate shorts: no one wire is to blame, the rails alone are marked");
    await d.menu(`${b.P}8`, "remove");
    await d.menu(`${b.P}9`, "remove");
    s = await d.snap();
    t.eq([s.seated, s.hintCues.filter((c) => c.startsWith("part:") || c.startsWith("rail:"))], [[], []], "with the short lifted nothing stays marked");
  });
}

// Reset board with nothing seated is disabled and does nothing, by pointer and by keyboard, part in hand or not.
gate("s5-reset-disabled", { query: "?review=1", reduced: true, seed: 4 }, async ({ t, d, page }) => {
  await d.skipTo("s5");
  await page.evaluate(() => {
    window.__l4live = 0;
    new MutationObserver((list) => (window.__l4live += list.length)).observe(document.querySelector("p[data-live]"), { childList: true, characterData: true, subtree: true });
  });
  const state = async () => {
    const s = await d.snap();
    return { reset: s.resetBtn, placing: s.placing?.part ?? null, inHand: s.inHand, seated: s.seated, live: s.live, observation: s.observation, pill: s.pill, tray: s.tray, mutations: await page.evaluate(() => window.__l4live) };
  };
  const pressKey = async (key) => {
    await page.locator('[data-action="reset-board"]').focus();
    await page.keyboard.press(key);
    await d.settle();
  };
  let was = await state();
  t.eq([was.reset, was.observation?.text, was.seated], [{ resting: true }, L("l4.s5.neutralInitial"), []], "on the empty board Reset board is aria-disabled and the observation is the initial line");
  const unchanged = async (where) => {
    for (const [how, press] of [["a click", () => d.act("reset-board")], ["Enter", () => pressKey("Enter")], ["Space", () => pressKey("Space")]]) {
      await press();
      const now = await state();
      t.eq(now, was, `${where}: ${how} on the disabled Reset board changes nothing and announces nothing`);
    }
  };
  await unchanged("nothing in hand");
  await d.poke('.l4-tray[data-part="led"]');
  was = await state();
  t.eq([was.placing, was.reset, was.observation?.text], ["led", { resting: true }, L("l4.s5.neutralInitial")], "holding the red LED: Reset board is still aria-disabled");
  await unchanged("holding the red LED");
  await d.hole("b6");
  was = await state();
  t.eq([was.placing, was.inHand, was.reset, was.observation?.text], ["led", 1, { resting: true }, L("l4.s5.neutralInitial")], "one LED leg down: still nothing seated, still disabled, still the initial line");
  await unchanged("one leg down");
  await d.hole("b8");
  let now = await state();
  t.eq([now.seated, now.reset], [["led"], { resting: false }], "with the LED seated Reset board is enabled");
  await pressKey("Enter");
  now = await state();
  t.eq([now.seated, now.reset, now.tray.includes("led")], [[], { resting: true }, true], "Enter on the enabled Reset board clears the board, and it is disabled again");
});

// A repeated announcement is spoken again: the live region changes in the DOM every time.
gate("live-repeats", { query: "?review=1", reduced: true, seed: 7, timeout: 300000 }, async ({ t, d, page }) => {
  const watch = () =>
    page.evaluate(() => {
      const p = document.querySelector("p[data-live]");
      if (window.__l4obs?.target === p) return;
      window.__l4obs?.observer.disconnect();
      window.__l4live = 0;
      const observer = new MutationObserver((list) => (window.__l4live += list.length));
      observer.observe(p, { childList: true, characterData: true, subtree: true });
      window.__l4obs = { target: p, observer };
    });
  /** Mutations of the live region caused by one action, and the text it holds afterwards. */
  const during = async (fn) => {
    await watch();
    await page.evaluate(() => (window.__l4live = 0));
    await fn();
    await d.settle(80);
    return { n: await page.evaluate(() => window.__l4live), live: (await d.snap()).live, raw: await page.evaluate(() => document.querySelector("p[data-live]").textContent) };
  };
  const twice = async (where, fn, want) => {
    const first = await during(fn);
    const second = await during(fn);
    t.ok(first.n >= 1 && second.n >= 1, `${where}: the live region changes on the first and on the repeat`, JSON.stringify([first.n, second.n]));
    t.eq(second.live, first.live, `${where}: the repeat says the same words`);
    t.ok(second.raw !== first.raw && second.raw.trim() === first.raw.trim(), `${where}: the repeat's text differs from the first by white space only, so it is spoken again`, JSON.stringify([first.raw, second.raw]));
    if (want) t.has(second.live, want, `${where}: the canonical line`);
    t.note(where, { mutations: [first.n, second.n], live: second.live });
  };
  const attrs = await page.evaluate(() => {
    const p = document.querySelector("p[data-live]");
    return [p.getAttribute("aria-live"), p.getAttribute("aria-atomic")];
  });
  t.eq(attrs, ["polite", "true"], "the live region is polite and atomic");
  // Screen 2, before any commit: stepping over the trench from e4 to f4, twice.
  await d.skipTo("s2");
  const cross = async () => {
    await page.locator('[data-hole="e4"]').focus();
    await page.keyboard.press("ArrowRight");
  };
  await twice("S2 e4 to f4 over the trench", cross, fill(L("l4.canvas.trenchCrossedLive"), { hole: "f4" }));
  // Screen 3: the cutaway on and off, and the five-hole row inspected twice.
  await d.skipTo("s3");
  const on = await during(() => d.act("cutaway"));
  const off = await during(() => d.act("cutaway"));
  t.ok(on.n >= 1 && off.n >= 1, "S3 cutaway on, then off: the live region changes both times", JSON.stringify([on.n, off.n]));
  t.has(on.live, L("l4.s3.cutawayOpenedLive"), "opening the cutaway says the opened line");
  t.has(off.live, L("l4.s3.cutawayClosedLive"), "closing the cutaway says the closed line");
  t.lacks(off.live, [L("l4.s3.cutawayOpenedLive"), L("l4.s3.chipCutawayDone")], "the closed line never says opened or seen");
  t.eq((await d.snap()).cutawayPressed, "false", "the button's pressed state agrees");
  // Opened and closed again: each press speaks its own line again.
  const on2 = await during(() => d.act("cutaway"));
  const off2 = await during(() => d.act("cutaway"));
  t.ok(on2.n >= 1 && off2.n >= 1 && on2.live.startsWith(L("l4.s3.cutawayOpenedLive")) && off2.live.startsWith(L("l4.s3.cutawayClosedLive")), "a second open and close speak the opened and closed lines again", JSON.stringify([on2, off2]));
  t.note("S3 cutaway", { mutations: [on.n, off.n], live: off.live });
  await twice("S3 inspect the five-hole row", () => d.poke('[data-zone-btn="row"]'));
  // Screen 4: an occupied hole pressed twice while placing the LED.
  await d.skipTo("s4");
  await d.s4Demo();
  await d.poke('.l4-tray[data-part="led"]');
  await twice("S4 occupied hole w3 while placing the LED", () => d.hole("w3"));
  await d.act("cancel-place");
  // Screen 5, fort clip setup: a covered hole pressed twice while placing the LED.
  await d.skipTo("s5");
  t.eq((await d.board()).variant, "covered", "this seed deals the fort clip setup");
  await d.poke('.l4-tray[data-part="led"]');
  await twice("S5 covered hole a1 while placing the LED", () => d.hole("a1"));
  const s = await d.snap();
  t.eq([s.placing?.part, s.inHand, s.seated], ["led", 0, []], "neither press seated anything");
});

// Forced colours, measured on rendered pixels: the on switch's thumb against its track and the lit LED's flat-edge
// bar against the LED body, both on Highlight, each at least 3:1.
for (const scheme of ["light", "dark"]) {
  gate(`forced-on-marks-${scheme}`, { forced: true, scheme, query: "?review=1", reduced: true, seed: 4, timeout: 300000 }, async ({ t, d, page, shot }) => {
    // Played for real, so a second board can be dealt after the first is lit.
    await d.toS5();
    const sys = await page.evaluate(() => {
      const probe = document.createElement("span");
      document.body.append(probe);
      const out = {};
      for (const name of ["Canvas", "CanvasText", "Highlight", "HighlightText"]) {
        probe.style.color = name;
        out[name] = getComputedStyle(probe).color;
      }
      probe.remove();
      return out;
    });
    // Chromium's Highlight carries alpha: what shows is Highlight laid over Canvas.
    const highlight = blend(rgbOf(sys.Highlight).rgb, rgbOf(sys.Canvas).rgb, rgbOf(sys.Highlight).a);
    const near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 24;
    const points = () =>
      page.evaluate(() => {
        const knob = document.querySelector(".l4-switch-knob").getBoundingClientRect();
        const led = document.querySelector('[data-seated="led"]');
        const out = { thumb: [knob.x + (knob.width * 27) / 38, knob.y + knob.height / 2], track: [knob.x + (knob.width * 9) / 38, knob.y + knob.height / 2], thumbCss: getComputedStyle(document.querySelector(".l4-switch-knob"), "::after").backgroundColor, trackCss: getComputedStyle(document.querySelector(".l4-switch-knob")).backgroundColor };
        if (led) {
          const flat = led.querySelector(".l4-led-flat");
          const body = led.querySelector("circle.l4-body");
          const m = flat.getScreenCTM();
          const at = (p) => [m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f];
          const f = flat.getPointAtLength(flat.getTotalLength() / 2);
          const c = { x: Number(body.getAttribute("cx")), y: Number(body.getAttribute("cy")) };
          out.bar = at(f);
          // On the body between the bright core and the flat edge, and on the far side from the flat edge.
          out.bodyNear = at({ x: c.x + ((f.x - c.x) * 9) / 13.5, y: c.y + ((f.y - c.y) * 9) / 13.5 });
          out.bodyFar = at({ x: c.x - ((f.x - c.x) * 10) / 13.5, y: c.y - ((f.y - c.y) * 10) / 13.5 });
          out.core = at(c);
          out.barCss = getComputedStyle(flat).stroke;
          out.bodyCss = getComputedStyle(body).fill;
          out.lit = led.dataset.lit;
        }
        return out;
      });
    // The switch alone, on an empty board.
    await d.act("switch");
    let p = await points();
    let px = await pixelsAt(page, [p.thumb, p.track]);
    t.eq([p.thumbCss, p.trackCss], [sys.HighlightText, sys.Highlight], "the on switch: thumb HighlightText, track Highlight");
    t.ok(near(px[1], highlight), "the on switch's track pixels are the Highlight colour", JSON.stringify([px[1], highlight]));
    let r = ratio(px[0], px[1]);
    t.ok(r >= 3, "the on switch's thumb pixels have 3:1 against its track pixels", `${r.toFixed(2)}:1 ${JSON.stringify(px)}`);
    const measured = { sys, switchOn: Number(r.toFixed(2)) };
    await shot("switch-on");
    await d.act("switch");
    p = await points();
    px = await pixelsAt(page, [[p.thumb[0] - (p.thumb[0] - p.track[0]), p.thumb[1]], p.thumb]);
    r = ratio(px[0], px[1]);
    t.ok(r >= 3, "the off switch's thumb pixels have 3:1 against its track pixels", `${r.toFixed(2)}:1 ${JSON.stringify(px)}`);
    measured.switchOff = Number(r.toFixed(2));
    // The lit LED, laid in each direction: the bar sits over a different part of the board each way.
    const across = async () => {
      // A new board: resistor from plus into the first open row, the LED over the trench, a jumper back to minus.
      await d.act("deal");
      await d.settle(120);
      const b = await d.board();
      await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
      await d.place("led", `${b.g[4]}${b.r[0]}`, `${b.far[0]}${b.r[0]}`);
      await d.place("jumper1", `${b.far[1]}${b.r[0]}`, `${b.M}${b.r[0]}`);
      await d.setSwitch(true);
    };
    for (const [name, build] of [["down the board", () => d.solve()], ["across the trench", across]]) {
      await build();
      await d.settle(150);
      p = await points();
      t.eq([p.lit, p.barCss, p.bodyCss], ["true", sys.HighlightText, sys.Highlight], `lit LED ${name}: bar HighlightText, body Highlight`);
      px = await pixelsAt(page, [p.bar, p.bodyNear, p.bodyFar, p.core, p.thumb, p.track]);
      // The body is Highlight at its own alpha: over the trench it sits on the trench wall, so its pixels shift a little.
      const bodyLike = (c) => Math.abs(c[0] - highlight[0]) + Math.abs(c[1] - highlight[1]) + Math.abs(c[2] - highlight[2]) < 90;
      t.ok(bodyLike(px[1]) && bodyLike(px[2]), `lit LED ${name}: the body's pixels are the Highlight colour`, JSON.stringify([px[1], px[2], highlight]));
      const bar = ratio(px[0], px[1]);
      const core = ratio(px[3], px[1]);
      const thumb = ratio(px[4], px[5]);
      t.ok(bar >= 3, `lit LED ${name}: the flat-edge bar's pixels have 3:1 against the body's pixels`, `${bar.toFixed(2)}:1 ${JSON.stringify([px[0], px[1]])}`);
      // Over the trench the LED's body is painted after the row number, so the core is measured there too.
      t.ok(core >= 3, `lit LED ${name}: the core's pixels have 3:1 against the body's pixels`, `${core.toFixed(2)}:1`);
      t.ok(thumb >= 3, `lit LED ${name}: the on switch's thumb still has 3:1 against its track`, `${thumb.toFixed(2)}:1`);
      measured[name] = { bar: Number(bar.toFixed(2)), core: Number(core.toFixed(2)), thumb: Number(thumb.toFixed(2)), pixels: { bar: px[0], body: px[1], thumb: px[4], track: px[5] } };
      await shot(`lit-led-${name.replace(/ /g, "-")}`);
    }
    t.note("measured", measured);
  });
}

// ── Fourth repair ─────────────────────────────────────────────────────────────

/** Screen 4 after the worked build, with the starter resistor lifted: an empty board and all three parts on the tray. */
async function s4Bare(d) {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.poke('.l4-seated-slot[data-part="resistor"]');
  await d.poke('[data-menu] [data-action="remove"]');
}
/** Lift every seated part on Screen 4 (there is no Reset board there) and switch off. */
async function s4Lift(d, page) {
  await d.setSwitch(false);
  for (const part of await page.evaluate(() => [...document.querySelectorAll(".l4-seated-slot")].map((e) => e.dataset.part))) {
    await d.poke(`.l4-seated-slot[data-part="${part}"]`);
    await d.poke('[data-menu] [data-action="remove"]');
  }
}

// Screen 4's chip promises the switch only to a board that will light (the three reviewed boards, switch off).
gate("s4-switch-chip-truthful", { query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
  await s4Bare(d);
  const SWITCH_ON = L("l4.s4.promptSwitchOn");
  const boards = [
    ["unprotected: resistor a5-x5, LED w6-x6, jumper c8-d9", [["resistor", "a5", "x5"], ["led", "w6", "x6"], ["jumper1", "c8", "d9"]], L("l4.s4.promptKeepResistor"), "cutoff"],
    ["rail short: resistor a5-a7, LED w6-b5, jumper w9-x9", [["resistor", "a5", "a7"], ["led", "w6", "b5"], ["jumper1", "w9", "x9"]], L("l4.s4.promptRemoveShortBeforePower"), "cutoff"],
    ["open: resistor a5-x5, LED w6-b7, jumper c8-d9", [["resistor", "a5", "x5"], ["led", "w6", "b7"], ["jumper1", "c8", "d9"]], L("l4.s4.promptKeepResistor"), "dark"],
  ];
  for (const [where, parts, want, onState] of boards) {
    for (const [part, a, b] of parts) await d.place(part, a, b);
    let s = await d.snap();
    t.eq([s.sw.on, s.seated.length, s.prompt], [false, 3, want], `${where}, switch off: the chip is not the switch line`);
    t.ok(s.prompt !== SWITCH_ON && !s.rail.includes(SWITCH_ON), `${where}, switch off: nothing on the rail promises light`, s.prompt);
    t.eq(s.profSteps[2] === "done", false, `${where}, switch off: step 3 is not done`);
    if (where.startsWith("unprotected")) await shot("unprotected-switch-off");
    await d.act("switch");
    s = await d.snap();
    t.eq([s.benchState, s.ledLit, s.primary.ready], [onState, "false", false], `${where}, switch on: ${onState}, never lit, Continue locked`);
    t.ok(s.prompt !== SWITCH_ON, `${where}, switch on: the chip still does not promise light`, s.prompt);
    // The cutoff's own chip only on a real cutoff; the before-power chip only with the switch off.
    if (where.startsWith("rail short")) {
      t.eq([s.prompt, s.cutoffMark], [L("l4.s4.promptRemoveShort"), true], `${where}, switch on: the cutoff chip`);
      await d.act("switch");
      t.eq((await d.snap()).prompt, L("l4.s4.promptRemoveShortBeforePower"), `${where}, switch off again: remove the short before switching on`);
    } else t.lacks(s.prompt, [L("l4.s4.promptRemoveShortBeforePower")], `${where}, switch on: no before-power chip`);
    await s4Lift(d, page);
  }
  // The reviewed board: the starter resistor, the LED from row 3, and the jumper from rail to rail. Every step's part
  // is seated, and the chip never offers the switch.
  await d.place("resistor", "w3", "a3");
  await d.place("led", "b3", "b5");
  await d.place("jumper1", "w9", "x9");
  let s = await d.snap();
  t.eq([s.sw.on, s.prompt], [false, L("l4.s4.promptRemoveShortBeforePower")], "starter resistor, LED b3-b5, jumper +9 to −9, switch off: remove the short before switching on");
  t.lacks(s.rail, [SWITCH_ON, L("l4.s4.prompt")], "nothing on the rail sends that board to the switch");
  await shot("short-before-power");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.benchState, s.prompt, s.s4line], ["cutoff", L("l4.s4.promptRemoveShort"), L("l4.s4.wrongShort")], "switched on anyway: the cutoff, with the cutoff's chip and line");
  await s4Lift(d, page);
  await d.place("resistor", "w3", "a3");
  await d.place("led", "b3", "b5");
  await d.place("jumper1", "c5", "x5");
  s = await d.snap();
  t.eq([s.sw.on, s.prompt], [false, SWITCH_ON], "a complete protected loop, switch off: the chip says to flip the switch");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.ledLit, s.primary.ready], ["true", true], "and the switch lights it");
});

// Screen 4: an LED straight across the battery rails is sent through the resistor before any polarity line, either
// way round; a protected loop with the LED reversed gets the same polarity line in either series order.
gate("s4-protection-before-polarity", { query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  // Reversed across the rails the LED blocks, so nothing trips: the resistor line, never the polarity line. The
  // other way round the safety cutoff trips and its own line says the same thing.
  for (const [a, b, state, line, where] of [["x5", "w5", "dark", "l4.s4.wrongResistorUnseated", "longer leg on minus (reversed)"], ["w5", "x5", "cutoff", "l4.s4.wrongUnprotected", "longer leg on plus"]]) {
    await d.place("led", a, b);
    await d.place("jumper1", "c8", "d9");
    let s = await d.snap();
    t.eq([s.sw.on, s.prompt], [false, L("l4.s4.promptKeepResistor")], `LED ${a} to ${b} straight across the battery rails, switch off: the chip routes the LED through the resistor`);
    await d.act("switch");
    s = await d.snap();
    t.eq([s.s4line, s.prompt, s.benchState, s.ledLit, s.primary.ready], [L(line), L("l4.s4.promptKeepResistor"), state, "false", false], `LED ${a} to ${b} straight across the battery rails, ${where}: ${line} and the resistor prompt, ${state}, Continue locked`);
    t.lacks(`${s.s4line} ${s.prompt}`, [L("l4.s4.wrongReversedLed"), "backwards", "longer leg"], `LED ${a} to ${b}: no polarity line before protection`);
    if (a === "x5") await shot("led-across-rails-reversed");
    await s4Lift(d, page);
    await d.place("resistor", "w3", "a3");
  }
});
// A protected loop with the LED reversed gets the same polarity line in either series order, and flipping lights it.
for (const [tag, where, parts, leg] of [
  ["resistor-first", "resistor w3-a3, LED b5 to b3, jumper c5-x5", [["resistor", "w3", "a3"], ["led", "b5", "b3"], ["jumper1", "c5", "x5"]], "b3"],
  ["led-first", "resistor x6-a6, LED b6 to w4, jumper e9-f9", [["resistor", "x6", "a6"], ["led", "b6", "w4"], ["jumper1", "e9", "f9"]], "b6"],
]) {
  gate(`s4-reversed-${tag}`, { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
    await s4Bare(d);
    for (const [part, a, b] of parts) await d.place(part, a, b);
    let s = await d.snap();
    t.ok(s.prompt !== L("l4.s4.promptSwitchOn"), `${where}, switch off: the chip does not promise light`, s.prompt);
    await d.act("switch");
    s = await d.snap();
    t.eq([s.s4line, s.ledLit, s.benchState, s.primary.ready], [L("l4.s4.wrongReversedLed"), "false", "dark", false], `${where}: the reversed line, dark, Continue locked`);
    t.lacks(s.s4line, ["resistor"], `${where}: the line points the longer leg at battery plus, not at the resistor`);
    await shot("reversed");
    await d.menu(leg, "flip");
    s = await d.snap();
    t.eq([s.ledLit, s.primary.ready], ["true", true], `${where}: flipping the LED lights the beacon`);
  });
}

/** Each rail's stripe as drawn, and what the other pair is called. */
const railProbe = (page) =>
  page.evaluate(() => {
    const out = { rails: {} };
    for (const g of document.querySelectorAll("[data-rail]")) {
      const cs = getComputedStyle(g.querySelector(".l4-rail-stripe"));
      out.rails[g.dataset.rail] = { powered: g.dataset.powered, feed: g.dataset.feed, carries: g.dataset.carries ?? null, dashed: cs.strokeDasharray !== "none", width: parseFloat(cs.strokeWidth), stroke: cs.stroke };
    }
    out.names = Object.fromEntries([...document.querySelectorAll("[data-rail-name]")].map((e) => [e.dataset.railName, { text: e.textContent.trim(), bridged: e.dataset.bridged ?? null }]));
    const chip = document.querySelector('[data-chip="power"]');
    out.chip = [...chip.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    out.aria = chip.querySelector("[data-other-rails]")?.textContent.trim() ?? null;
    out.hidden = chip.querySelector("[data-other-rails]") ? getComputedStyle(chip.querySelector("[data-other-rails]")).position === "absolute" : null;
    return out;
  });

// Each rail is drawn from what feeds it: the battery, a jumper from a battery rail, or nothing. One feed, two feeds,
// crossed feeds, under the fort clip and mirrored on the right rails.
for (const [setup, seed] of [["standard", 4], ["rightPower", 1], ["covered", 7]]) {
  gate(`rail-feeds-${setup}`, { query: "?review=1", reduced: true, seed }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    const right = b.P === "y";
    const [P, M, oP, oM] = right ? ["RP", "RM", "LP", "LM"] : ["LP", "LM", "RP", "RM"];
    const [cP, cM] = right ? ["w", "x"] : ["y", "z"];
    const other = right ? "left" : "right";
    const battery = (carries) => ({ powered: "true", feed: "battery", carries, dashed: false, width: 4.5 });
    const NONE = { powered: "false", feed: "none", carries: null, dashed: true, width: 3 };
    const check = async (where, want, label, aria) => {
      const g = await railProbe(page);
      const pick = (rail) => {
        const { stroke, ...rest } = g.rails[rail];
        void stroke;
        return rest;
      };
      t.eq([pick(P), pick(M)], [battery("plus"), battery("minus")], `${where}: the battery pair is solid and heavy`);
      t.eq([pick(oP), pick(oM)], want, `${where}: each rail of the other pair is drawn from what feeds it`);
      for (const rail of [oP, oM]) {
        const fed = g.rails[rail];
        if (fed.feed === "jumper") t.eq(fed.stroke, g.rails[fed.carries === "plus" ? P : M].stroke, `${where}: ${rail} is in the colour of the battery ${fed.carries} rail it is joined to`);
        else t.ok(fed.stroke !== g.rails[P].stroke && fed.stroke !== g.rails[M].stroke, `${where}: ${rail}, fed by nothing, is in neither battery colour`, fed.stroke);
      }
      t.eq(g.names[other], { text: L(label), bridged: String(want.filter((x) => x.feed === "jumper").length) }, `${where}: the other pair is named "${L(label)}"`);
      t.eq([g.chip, g.aria], [L(right ? "l4.canvas.rightRailsPowered" : "l4.canvas.leftRailsPowered"), aria ? L(aria) : null], `${where}: the power chip names the battery pair${aria ? " and tells a screen reader about the bridge" : ", with nothing more to say"}`);
      if (aria) t.ok(g.hidden, `${where}: the bridge line is for screen readers only`);
      t.note(where, { rails: g.rails, names: g.names, aria: g.aria });
      const s = await d.snap();
      t.eq([s.benchState, s.cutoffMark], ["off", false], `${where}: switch off, no cutoff`);
    };
    const JP = { powered: "true", feed: "jumper", carries: "plus", dashed: false, width: 3 };
    const JM = { powered: "true", feed: "jumper", carries: "minus", dashed: false, width: 3 };
    await check("no jumper", [NONE, NONE], "l4.canvas.railUnpowered", null);
    await d.place("jumper1", `${b.P}${b.r[0]}`, `${cP}${b.r[0]}`);
    await check("one feed, plus to the far plus rail", [JP, NONE], "l4.canvas.railOneBridged", "l4.canvas.railOneBridgedAria");
    await shot("one-rail-fed");
    await d.place("jumper2", `${b.M}${b.r[1]}`, `${cM}${b.r[1]}`);
    await check("two feeds", [JP, JM], "l4.canvas.railBothBridged", "l4.canvas.railBothBridgedAria");
    await shot("both-rails-fed");
    // The reviewer's board: the loop on the far pair lights through the two feeds.
    const og = [b.far[4], b.far[3]];
    await d.place("resistor", `${cP}${b.r[3]}`, `${og[0]}${b.r[3]}`);
    await d.place("led", `${og[1]}${b.r[3]}`, `${cM}${b.r[5] ?? b.r[4] + 1}`);
    await d.act("switch");
    let s = await d.snap();
    t.eq([s.ledLit, s.benchState], ["true", "lit"], "a protected loop on the far pair lights through the two feeds");
    const lit = await railProbe(page);
    t.eq([lit.rails[oP].powered, lit.rails[oM].powered, lit.names[other]?.text ?? L("l4.canvas.railBothBridged"), lit.aria], ["true", "true", L("l4.canvas.railBothBridged"), L("l4.canvas.railBothBridgedAria")], "lit: the far pair is drawn powered and named bridged, never unpowered");
    t.lacks(JSON.stringify(lit.names), [L("l4.canvas.railUnpowered")], "lit: nothing on the board calls the far pair unpowered");
    await shot("lit-through-bridged-rails");
  });
}
// The reviewer's board played for real: the loop on the far pair, lit through two feeds, earns +30 and the far pair
// is never called unpowered.
gate("rail-feeds-plus30", { query: "?review=1", reduced: true, seed: 4, timeout: 300000 }, async ({ t, d, page, shot }) => {
  await d.toS5();
  const b = await d.board();
  const right = b.P === "y";
  const [oP, oM] = right ? ["LP", "LM"] : ["RP", "RM"];
  const [cP, cM] = right ? ["w", "x"] : ["y", "z"];
  const other = right ? "left" : "right";
  await d.place("jumper1", `${b.P}${b.r[0]}`, `${cP}${b.r[0]}`);
  // One feed only: the loop on the far pair stays dark.
  await d.place("resistor", `${cP}${b.r[3]}`, `${b.far[4]}${b.r[3]}`);
  await d.place("led", `${b.far[3]}${b.r[3]}`, `${cM}${b.r[4]}`);
  await d.act("switch");
  let s = await d.snap();
  let g = await railProbe(page);
  t.eq([s.ledLit, s.solved, g.rails[oP].feed, g.rails[oM].feed, g.names[other]?.text ?? null], ["false", null, "jumper", "none", L("l4.canvas.railOneBridged")], "plus fed to the far pair, no return: dark, one rail drawn fed, the pair named one side rail bridged");
  await d.place("jumper2", `${b.M}${b.r[1]}`, `${cM}${b.r[1]}`);
  s = await d.snap();
  g = await railProbe(page);
  t.eq([s.ledLit, s.solved?.outcome, s.results], ["true", "unaided", [L("l4.s5.xpUnaided")]], "the return wire lights it: unaided, +30");
  t.eq([g.rails[oP].powered, g.rails[oM].powered, g.rails[oP].dashed, g.rails[oM].dashed, g.aria], ["true", "true", false, false, L("l4.canvas.railBothBridgedAria")], "both far rails are drawn powered, solid, and the chip tells a screen reader they are bridged");
  t.lacks(`${JSON.stringify(g.names)} ${s.stageLabel}`, [L("l4.canvas.railUnpowered")], "nothing calls the far pair unpowered");
  await shot("lit-plus30-through-bridged-rails");
});
// Crossed feeds: plus to the far minus rail and minus to the far plus rail. Each rail takes the colour it carries.
gate("rail-feeds-crossed", { query: "?review=1", reduced: true, seed: 4 }, async ({ t, d, page, shot }) => {
  await d.skipTo("s5");
  const b = await d.board();
  await d.place("jumper1", `w${b.r[0]}`, `z${b.r[0]}`);
  let g = await railProbe(page);
  t.eq([g.rails.RM.feed, g.rails.RM.carries, g.rails.RM.stroke === g.rails.LP.stroke, g.rails.RP.feed, g.names.right.text, g.aria], ["jumper", "plus", true, "none", L("l4.canvas.railOneCrossed"), L("l4.canvas.railOneCrossedAria")], "plus to the far minus rail: that rail carries plus, in the plus colour, and is named crossed");
  await d.place("jumper2", `x${b.r[1]}`, `y${b.r[1]}`);
  g = await railProbe(page);
  t.eq([g.rails.RM.carries, g.rails.RP.carries, g.rails.RM.stroke === g.rails.LP.stroke, g.rails.RP.stroke === g.rails.LM.stroke, g.rails.RP.dashed, g.rails.RM.dashed], ["plus", "minus", true, true, false, false], "crossed feeds: the far minus rail carries plus and the far plus rail carries minus, each solid in the colour it carries");
  t.eq([g.names.right.text, g.aria], [L("l4.canvas.railBothCrossed"), L("l4.canvas.railBothCrossedAria")], "crossed feeds are named crossed, on the board and for a screen reader");
  const s = await d.snap();
  t.eq([s.benchState, s.cutoffMark], ["off", false], "no short: each far rail joins one battery rail");
  await shot("crossed-feeds");
  // A loop on the far pair that follows the marks printed on it is reversed; following the colours lights it.
  await d.place("resistor", `z${b.r[3]}`, `j${b.r[3]}`);
  await d.place("led", `i${b.r[3]}`, `y${b.r[4]}`);
  await d.act("switch");
  t.eq((await d.snap()).ledLit, "true", "a loop from the rail that carries plus to the rail that carries minus lights");
});

// A complete loop on the rails the battery is not wired to: named on Screen 4 and on Screen 5, with the battery rails
// cued, before any generic open line.
gate("unpowered-loop-s4", { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
  await s4Bare(d);
  await d.place("resistor", "y5", "j5");
  await d.place("led", "i5", "i7");
  await d.place("jumper1", "h7", "z7");
  let s = await d.snap();
  t.eq([s.sw.on, s.prompt], [false, L("l4.s4.promptPoweredRails")], "a complete loop on the right rails, switch off: the chip sends the loop to the battery rails, not to the switch");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.s4line, s.prompt, s.ledLit, s.benchState, s.primary.ready], [L("l4.s4.wrongUnpoweredRails"), L("l4.s4.promptPoweredRails"), "false", "dark", false], "switch on: the unpowered rails line and prompt, dark, Continue locked");
  await shot("unpowered-loop-s4");
  await d.menu("i5", "flip");
  s = await d.snap();
  t.eq([s.s4line, s.prompt], [L("l4.s4.wrongUnpoweredRails"), L("l4.s4.promptPoweredRails")], "the same loop with the LED reversed: still the unpowered rails line, before polarity");
});
for (const [setup, seed] of [["standard", 4], ["rightPower", 1], ["covered", 7]]) {
  gate(`unpowered-loop-s5-${setup}`, { query: "?review=1", reduced: true, seed }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    const right = b.P === "y";
    const [cP, cM] = right ? ["w", "x"] : ["y", "z"];
    const og = [b.far[4], b.far[3], b.far[2]];
    await d.act("hint");
    await d.act("hint");
    await d.act("switch");
    await d.place("resistor", `${cP}${b.r[0]}`, `${og[0]}${b.r[0]}`);
    await d.place("led", `${og[1]}${b.r[0]}`, `${og[1]}${b.r[2]}`);
    await d.place("jumper1", `${og[2]}${b.r[2]}`, `${cM}${b.r[2]}`);
    const cueCheck = async (where) => {
      const s = await d.snap();
      t.eq([s.hint?.text, s.hintAbout, s.hintCues, s.ledLit, s.benchState, s.solved], [L("l4.s5.hint2UnpoweredRails"), "unpoweredRails", ["rail:", "rail:"], "false", "dark", null], `${where}: the unpowered rails line, both battery rails cued, dark, no credit`);
      t.lacks(s.hint.text, [L("l4.s5.hint2Open").replace(/^Hint 2: /, "")], `${where}: not the generic open line`);
      const g = await page.evaluate(
        ({ P, M }) => {
          const mid = (e) => {
            const r = e.getBoundingClientRect();
            return { x: r.x + r.width / 2, top: r.top, bottom: r.bottom };
          };
          const clip = document.querySelector("[data-clip] rect")?.getBoundingClientRect();
          return { cues: [...document.querySelectorAll('[data-hint-cue="rail"]')].map(mid).sort((a, b) => a.x - b.x), cols: [P, M].map((c) => mid(document.querySelector(`[data-hole="${c}10"]`)).x).sort((a, b) => a - b), clipBottom: clip ? clip.bottom : null };
        },
        { P: b.P, M: b.M },
      );
      t.ok(g.cues.length === 2 && g.cues.every((c, i) => Math.abs(c.x - g.cols[i]) <= 1), `${where}: the two cues sit on the battery plus and minus rails`, JSON.stringify(g));
      if (g.clipBottom !== null) t.ok(g.cues.every((c) => c.top >= g.clipBottom), `${where}: the cues start below the fort clip`, JSON.stringify(g));
    };
    await cueCheck("a complete loop on the other pair");
    await shot("unpowered-loop-hint2");
    await d.menu(`${og[1]}${b.r[0]}`, "flip");
    await cueCheck("the same loop with the LED reversed");
  });
}

// The grid's one tab stop never rests under the fort clip.
gate("covered-initial-focus", { query: "?review=1", reduced: true, seed: 7 }, async ({ t, d, page, shot }) => {
  await d.skipTo("s5");
  t.eq((await d.board()).variant, "covered", "this seed deals the fort clip setup");
  const tab = () =>
    page.evaluate(() => {
      const stops = [...document.querySelectorAll('.l4-hole[tabindex="0"]')];
      const a = document.activeElement;
      return { stops: stops.map((e) => [e.dataset.hole, e.dataset.blocked ?? null, e.getAttribute("aria-disabled")]), focus: a?.dataset.hole ?? null, focusBlocked: a?.dataset.blocked ?? null, focusName: a?.getAttribute("aria-label") ?? null };
    });
  let f = await tab();
  t.eq(f.stops, [["a5", null, null]], "on entry the grid's tab stop is a5, the first open hole of column a");
  await page.locator('.l4-tray[data-part="led"]').focus();
  await page.keyboard.press("Enter");
  await d.settle(80);
  f = await tab();
  t.eq([f.focus, f.focusBlocked], ["a5", null], "taking the LED from the tray with Enter lands on a5, an open hole");
  t.lacks(f.focusName ?? "", ["blocked"], "the focused hole is not announced as blocked");
  await shot("tray-enter-lands-on-open-hole");
  await page.keyboard.press("Enter");
  await d.settle(80);
  let s = await d.snap();
  t.eq([s.inHand, s.placing?.part], [1, "led"], "Enter seats the first leg there");
  t.lacks(s.live ?? "", ["covered by the fort clip"], "and nothing says the hole is covered");
  await page.keyboard.press("Escape");
  // Arrow keys can still walk onto the clip (the holes are there, and say they are blocked); the tab stop left
  // there moves back to an open row when focus leaves the grid and a part is taken.
  await page.locator('[data-hole="e5"]').focus();
  await page.keyboard.press("ArrowUp");
  await d.settle(60);
  f = await tab();
  t.eq([f.focus, f.focusBlocked], ["e4", "true"], "ArrowUp from e5 reaches e4 under the clip");
  const ring = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement);
    return { outline: cs.outlineColor, plate: getComputedStyle(document.querySelector("[data-clip] rect")).fill };
  });
  t.ok(ratio(rgbOf(ring.outline).rgb, rgbOf(ring.plate).rgb) >= 3, "the focus ring on the fort clip has 3:1 against the clip", JSON.stringify(ring));
  t.note("clip focus ring", { ...ring, ratio: Number(ratio(rgbOf(ring.outline).rgb, rgbOf(ring.plate).rgb).toFixed(2)) });
  await shot("focus-ring-on-clip");
  f = await tab();
  t.eq(f.stops.map((x) => x[0]), ["e5"], "with the cursor under the clip the tab stop is e5, the first open hole of that column");
  await page.locator('.l4-tray[data-part="resistor"]').focus();
  await page.keyboard.press("Enter");
  await d.settle(80);
  f = await tab();
  t.eq([f.focus, f.focusBlocked], ["e5", null], "taking the resistor then lands on e5, never under the clip");
});
// The same after Screen 4 ends with the cursor on a row the clip will cover.
gate("covered-focus-after-s4", { query: "?review=1", reduced: true, seed: 7 }, async ({ t, d, page }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.place("led", "b3", "b5");
  await d.place("jumper1", "c5", "x5");
  await page.locator('[data-hole="e3"]').focus();
  await d.act("switch");
  await d.primary();
  await d.waitScreen("s5");
  await d.settle(120);
  let variant = (await d.board()).variant;
  // Skip-only review deals the next setup on Replay; walk to the covered one.
  for (let i = 0; i < 4 && variant !== "covered"; i += 1) {
    await d.solve();
    if (!(await page.locator('[data-action="deal"]').count())) break;
    await d.act("deal");
    await d.settle(120);
    variant = (await d.board()).variant;
  }
  t.eq(variant, "covered", "the fort clip setup is on the bench");
  const stops = await page.evaluate(() => [...document.querySelectorAll('.l4-hole[tabindex="0"]')].map((e) => [e.dataset.hole, e.dataset.blocked ?? null]));
  t.ok(stops.length === 1 && stops[0][1] === null && Number(stops[0][0].slice(1)) >= 5, "the tab stop is on an open row", JSON.stringify(stops));
  await page.locator('.l4-tray[data-part="led"]').focus();
  await page.keyboard.press("Enter");
  await d.settle(80);
  const f = await page.evaluate(() => [document.activeElement?.dataset.hole ?? null, document.activeElement?.dataset.blocked ?? null]);
  t.ok(f[0] !== null && f[1] === null && Number(f[0].slice(1)) >= 5, "taking the LED lands on an open hole", JSON.stringify(f));
});

/** Mutations of the live region caused by one action, the text it holds afterwards, and that text untrimmed. */
async function liveDuring(page, d, fn) {
  await page.evaluate(() => {
    const p = document.querySelector("p[data-live]");
    if (window.__l4obs?.target !== p) {
      window.__l4obs?.observer.disconnect();
      const observer = new MutationObserver((list) => (window.__l4live += list.length));
      observer.observe(p, { childList: true, characterData: true, subtree: true });
      window.__l4obs = { target: p, observer };
    }
    window.__l4live = 0;
  });
  await fn();
  await d.settle(80);
  return { n: await page.evaluate(() => window.__l4live), live: (await d.snap()).live, raw: await page.evaluate(() => document.querySelector("p[data-live]").textContent) };
}

// Screen 2: choosing a radio repeats no announcement; a real announcement repeated is a different text node each time.
gate("s2-radios-quiet", { query: "?review=1", reduced: true }, async ({ t, d, page }) => {
  await d.skipTo("s2");
  const entry = (await d.snap()).live;
  for (const i of [0, 1, 2, 3, 1]) {
    const m = await liveDuring(page, d, () => d.pick("predict", i));
    t.eq([m.n, m.live], [0, entry], `Predict: clicking option ${i} changes nothing in the live region`);
  }
  await page.locator('.il-options input[type="radio"]:checked').focus();
  for (const key of ["ArrowDown", "ArrowDown", "ArrowUp"]) {
    const m = await liveDuring(page, d, () => page.keyboard.press(key));
    t.eq([m.n, m.live], [0, entry], `Predict: ${key} on the radios changes nothing in the live region`);
  }
  const commit = await liveDuring(page, d, () => d.primary());
  t.ok(commit.n >= 1 && commit.live !== entry, "committing the prediction makes a new announcement", JSON.stringify(commit));
  for (const i of [0, 2, 1]) {
    const m = await liveDuring(page, d, () => d.pick("why", i));
    t.eq([m.n, m.live], [0, commit.live], `Why: clicking option ${i} changes nothing in the live region`);
  }
  // An announcement that is made twice is not the same text twice: the repeat differs by one unspoken space, in a
  // new node, so a screen reader that compares text or nodes speaks it again.
  const cross = async () => {
    await page.locator('[data-hole="e4"]').focus();
    await page.keyboard.press("ArrowRight");
  };
  const first = await liveDuring(page, d, cross);
  const second = await liveDuring(page, d, cross);
  const third = await liveDuring(page, d, cross);
  t.ok(first.n >= 1 && second.n >= 1 && third.n >= 1, "stepping over the trench three times changes the live region each time", JSON.stringify([first.n, second.n, third.n]));
  t.eq([second.live, third.live], [first.live, first.live], "the words are the same each time");
  t.ok(first.raw !== second.raw && second.raw !== third.raw && first.raw.trim() === second.raw.trim(), "each repeat's text differs from the one before by white space only", JSON.stringify([first.raw, second.raw, third.raw]));
  t.ok(!/[^\S\u00A0 ]/.test(second.raw.replace(first.live, "")) , "the difference is a plain or no-break space, nothing spoken");
});

// A lit LED across the trench: its body is painted over the row number and over a jumper placed after it, so the
// bright core and the flat-edge bar keep 3:1 on rendered pixels.
for (const [mode, row, seed, size] of [...DEPTH_MODES.flatMap((m) => [[m, 1, 4], [m, 6, 7]]), [DEPTH_MODES[0], 6, 7, { width: 1024, height: 768 }]]) {
  gate(`lit-core-trench-e${row}f${row}-${mode.tag}${size ? "-1024x768" : ""}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    t.eq((await d.board()).variant, seed === 7 ? "covered" : "standard", "the expected setup is on the bench");
    await d.place("resistor", `w${row}`, `a${row}`);
    await d.place("led", `e${row}`, `f${row}`);
    // The return jumper goes down after the LED and runs back over it.
    await d.place("jumper1", `g${row}`, `x${row}`);
    await d.act("switch");
    await d.settle(150);
    const s = await d.snap();
    t.eq([s.ledLit, s.benchState], ["true", "lit"], `resistor w${row}-a${row}, LED e${row}-f${row}, then jumper g${row}-x${row}: lit`);
    const p = await page.evaluate((row) => {
      const led = document.querySelector('[data-seated="led"]');
      const body = led.querySelector("circle.l4-body");
      const flat = led.querySelector(".l4-led-flat");
      const m = body.getScreenCTM();
      const at = (q) => [m.a * q.x + m.c * q.y + m.e, m.b * q.x + m.d * q.y + m.f];
      const f = flat.getPointAtLength(flat.getTotalLength() / 2);
      const c = { x: Number(body.getAttribute("cx")), y: Number(body.getAttribute("cy")) };
      const top = (pt) => {
        const e = document.elementsFromPoint(pt[0], pt[1]).find((x) => x.closest("svg.il-art") && x.tagName !== "svg" && getComputedStyle(x).pointerEvents !== "none");
        return e ? e.getAttribute("class") : null;
      };
      const after = (x, y) => !!(x.compareDocumentPosition(y) & Node.DOCUMENT_POSITION_FOLLOWING);
      const num = document.querySelector(`[data-rownum="${row}"]`);
      const jumper = document.querySelector('[data-seated="jumper1"]');
      const nb = num.getBoundingClientRect();
      const cb = led.querySelector(".l4-led-core").getBoundingClientRect();
      const out = {
        core: at(c),
        bar: at(f),
        bodyNear: at({ x: c.x + ((f.x - c.x) * 9.5) / 13.5, y: c.y + ((f.y - c.y) * 9.5) / 13.5 }),
        bodyFar: at({ x: c.x - ((f.x - c.x) * 10.5) / 13.5, y: c.y - ((f.y - c.y) * 10.5) / 13.5 }),
        bodyUp: at({ x: c.x, y: c.y - 10.5 }),
        bodyDown: at({ x: c.x, y: c.y + 10.5 }),
        order: [after(jumper, num), after(num, body), after(jumper, body)],
        numberUnderCore: nb.left < cb.right && cb.left < nb.right && nb.top < cb.bottom && cb.top < nb.bottom,
        coreCss: getComputedStyle(led.querySelector(".l4-led-core")).fill,
        bodyCss: getComputedStyle(body).fill,
        barCss: getComputedStyle(flat).stroke,
      };
      out.tops = [top(out.core), top(out.bodyFar)];
      return out;
    }, row);
    t.eq(p.order, [true, true, true], "paint order: the jumper, then the row number, then the LED body");
    t.ok(p.numberUnderCore, `row ${row}'s number lies under the LED's core`);
    const px = await pixelsAt(page, [p.core, p.bar, p.bodyNear, p.bodyFar, p.bodyUp, p.bodyDown]);
    const sum = (a, c) => Math.abs(a[0] - c[0]) + Math.abs(a[1] - c[1]) + Math.abs(a[2] - c[2]);
    const body = px[3];
    t.ok(sum(px[2], body) < 40 && sum(px[4], body) < 40 && sum(px[5], body) < 40, "the body is one colour on every side of the core: no jumper and no number shows through it", JSON.stringify(px.slice(2)));
    const core = ratio(px[0], body);
    const bar = ratio(px[1], px[2]);
    t.ok(core >= 3, `the lit core's pixels have 3:1 against the body's pixels`, `${core.toFixed(2)}:1 ${JSON.stringify([px[0], body])}`);
    t.ok(bar >= 3, `the flat-edge bar's pixels have 3:1 against the body's pixels`, `${bar.toFixed(2)}:1 ${JSON.stringify([px[1], px[2]])}`);
    if (!mode.forced) t.ok(sum(px[0], rgbOf(p.coreCss).rgb) < 24, "the core's pixels are the core's own colour", JSON.stringify([px[0], p.coreCss]));
    t.note("measured", { core: Number(core.toFixed(2)), bar: Number(bar.toFixed(2)), pixels: { core: px[0], bar: px[1], body }, css: { core: p.coreCss, body: p.bodyCss, bar: p.barCss } });
    await shot("lit-led-under-jumper");
  });
}

// Normal colours: every state mark has 3:1 against what it sits on, and the tester's resting probe letters 4.5:1.
gate("normal-contrast", { query: "?review=1", reduced: true, seed: 7, timeout: 300000 }, async ({ t, d, page, shot }) => {
  const css = (sel, prop, pseudo) => page.evaluate(({ sel, prop, pseudo }) => (document.querySelector(sel) ? getComputedStyle(document.querySelector(sel), pseudo ?? undefined)[prop] : null), { sel, prop, pseudo });
  const measured = {};
  const need = (name, fg, bg, min = 3) => {
    const a = rgbOf(fg);
    const b = rgbOf(bg);
    const r = a && b ? ratio(a.a < 1 ? blend(a.rgb, b.rgb, a.a) : a.rgb, b.rgb) : 0;
    measured[name] = Number(r.toFixed(2));
    t.ok(r >= min, `${name}: at least ${min}:1`, `${r.toFixed(2)}:1 ${fg} on ${bg}`);
  };
  // Screen 1: the tester's probe letters before a probe is placed.
  const probe = await page.evaluate(() => {
    const g = [...document.querySelectorAll(".l4-tester g")].find((x) => x.getAttribute("opacity") && x.getAttribute("opacity") !== "1");
    return g ? { opacity: Number(g.getAttribute("opacity")), fill: getComputedStyle(g.querySelector("text")).fill, face: getComputedStyle(g.querySelector(".l4-fc-surface")).fill } : null;
  });
  t.ok(!!probe, "Screen 1 shows a resting probe");
  if (probe) need("resting probe letter on its face", `rgba(${rgbOf(probe.fill).rgb.join(",")},${probe.opacity})`, probe.face, 4.5);
  // Screen 4, guided: the strip cue against the board, a control's border against the bench.
  await d.skipTo("s4");
  await d.s4Demo();
  await d.poke('.l4-tray[data-part="led"]');
  const board = await css('[data-surface="board"]', "fill");
  const bench = await css(".l4-bench", "backgroundColor");
  t.ok((await page.locator(".l4-cue").count()) > 0, "Screen 4 draws a strip cue for the LED in hand");
  need("Screen 4 strip cue on the board", await css(".l4-cue", "stroke"), board);
  await d.act("cancel-place");
  need("tray control border on the bench", await css(".l4-tray", "borderTopColor"), bench);
  need("seated slot border on the bench", await css(".l4-seated-slot", "borderTopColor"), bench);
  need("seated slot border on its own face", await css(".l4-seated-slot", "borderTopColor"), await css(".l4-seated-slot", "backgroundColor"));
  // The unlit LED's flat-edge bar, the plus and minus stripes and leads.
  await d.place("led", "b3", "b5");
  need("unlit LED flat-edge bar on its body", await css(".l4-led-flat", "stroke"), await css(".l4-led circle.l4-body", "fill"));
  need("unlit LED body on the board", await css(".l4-led circle.l4-body", "fill"), board);
  need("battery plus stripe on the board", await css('[data-rail="LP"] .l4-rail-stripe', "stroke"), board);
  need("battery minus stripe on the board", await css('[data-rail="LM"] .l4-rail-stripe', "stroke"), board);
  need("unfed rail stripe on the board", await css('[data-rail="RP"] .l4-rail-stripe', "stroke"), board);
  need("plus lead on the board", await css('[data-lead="plus"] .l4-lead-wire', "stroke"), board);
  need("minus lead on the board", await css('[data-lead="minus"] .l4-lead-wire', "stroke"), board);
  await d.place("jumper1", "c5", "x5");
  await d.act("switch");
  need("on switch thumb on its track", await css(".l4-switch-knob", "backgroundColor", "::after"), await css(".l4-switch-knob", "backgroundColor"));
  need("lit LED flat-edge bar on its body", await css(".l4-led-flat", "stroke"), await css(".l4-led circle.l4-body", "fill"));
  need("lit LED core on its body", await css(".l4-led-core", "fill"), await css(".l4-led circle.l4-body", "fill"));
  need("lit LED body on the board", await css(".l4-led circle.l4-body", "fill"), board);
  // The same three on rendered pixels.
  const pts = await page.evaluate(() => {
    const knob = document.querySelector(".l4-switch-knob").getBoundingClientRect();
    const body = document.querySelector(".l4-led circle.l4-body");
    const flat = document.querySelector(".l4-led-flat");
    const m = body.getScreenCTM();
    const at = (q) => [m.a * q.x + m.c * q.y + m.e, m.b * q.x + m.d * q.y + m.f];
    const f = flat.getPointAtLength(flat.getTotalLength() / 2);
    const c = { x: Number(body.getAttribute("cx")), y: Number(body.getAttribute("cy")) };
    return [[knob.x + (knob.width * 27) / 38, knob.y + knob.height / 2], [knob.x + (knob.width * 9) / 38, knob.y + knob.height / 2], at(c), at(f), at({ x: c.x - ((f.x - c.x) * 10.5) / 13.5, y: c.y - ((f.y - c.y) * 10.5) / 13.5 })];
  });
  const px = await pixelsAt(page, pts);
  const pixel = { thumb: ratio(px[0], px[1]), core: ratio(px[2], px[4]), bar: ratio(px[3], px[4]) };
  for (const [k, r] of Object.entries(pixel)) t.ok(r >= 3, `rendered pixels, ${k}: at least 3:1`, `${r.toFixed(2)}:1`);
  measured.pixels = Object.fromEntries(Object.entries(pixel).map(([k, r]) => [k, Number(r.toFixed(2))]));
  await shot("s4-lit");
  await d.primary();
  await d.waitScreen("s5");
  await d.settle(120);
  // Screen 5: every jumper's jacket, Reset board, the Hint 2 cues.
  const b = await d.board();
  await d.place("jumper1", `c${b.r[1]}`, `d${b.r[2]}`);
  await d.place("jumper2", `g${b.r[1]}`, `h${b.r[2]}`);
  await d.place("jumper3", `c${b.r[4]}`, `d${b.r[5] ?? b.r[4]}`);
  for (const j of ["jumper1", "jumper2", "jumper3"]) {
    need(`${j} jacket on the board`, await css(`[data-seated="${j}"] .l4-jacket`, "stroke"), board);
    need(`${j} jacket on its halo`, await css(`[data-seated="${j}"] .l4-jacket`, "stroke"), await css(`[data-seated="${j}"] .l4-fc-halo`, "stroke"));
  }
  need("Reset board border on the bench", await css('[data-action="reset-board"]', "borderTopColor"), bench);
  await d.act("reset-board");
  await d.act("hint");
  await d.act("hint");
  // Hint 2 with the resistor seated and the switch off points at the switch.
  await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  need("Hint 2 cue around a control, on the bench", await css('.l4-ctl[data-hint-cue="true"]', "outlineColor"), bench);
  await d.act("switch");
  need("on switch track on the switch", await css(".l4-switch-knob", "backgroundColor"), await css(".l4-switch", "backgroundColor"));
  await d.place("jumper1", `${b.P}${b.r[4]}`, `${b.M}${b.r[4]}`);
  need("Hint 2 rail cue on the board", await css('[data-hint-cue="rail"]', "stroke"), board);
  need("Hint 2 part cue on the board", await css('[data-hint-cue="part"]', "stroke"), board);
  await shot("s5-hint2-cues");
  // Reported, not gated: the progress segments are shared runner styles, outside this lesson's files.
  const segs = await page.evaluate(() => [...document.querySelectorAll(".sio-seg")].map((e) => [e.dataset.state, getComputedStyle(e).backgroundColor]));
  const chrome = await css(".sio-chrome", "backgroundColor");
  t.note("shared progress segments (not gated)", { segs, chrome });
  t.note("measured", measured);
});

/** Does each control's text sit inside its own border, and on how many lines? */
const textFit = (page, selector) =>
  page.evaluate((selector) => {
    return [...document.querySelectorAll(selector)].map((el) => {
      const sb = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      const inner = { l: sb.left + parseFloat(cs.borderLeftWidth), r: sb.right - parseFloat(cs.borderRightWidth), t: sb.top + parseFloat(cs.borderTopWidth), b: sb.bottom - parseFloat(cs.borderBottomWidth) };
      let gap = Infinity;
      const tops = new Set();
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          gap = Math.min(gap, r.left - inner.l, inner.r - r.right, r.top - inner.t, inner.b - r.bottom);
          tops.add(Math.round(r.top));
        }
      }
      return { id: el.dataset.part || el.dataset.action || el.dataset.zoneCaption || el.className, text: el.textContent.replace(/\s+/g, " ").trim().slice(0, 40), gap: Number(gap.toFixed(2)), lines: tops.size, w: Number(sb.width.toFixed(1)), h: Number(sb.height.toFixed(1)), fits: el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1, font: parseFloat(cs.fontSize) };
    });
  }, selector);

// Screen 3's zone captions fit their box at both supported sizes.
for (const size of [{ width: 1024, height: 768 }, { width: 1280, height: 640 }]) {
  for (const mode of DEPTH_MODES) {
    gate(`s3-captions-${size.width}x${size.height}-${mode.tag}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
      await d.skipTo("s3");
      await d.act("cutaway");
      for (const zone of ["row", "trench", "rail"]) {
        await d.poke(`[data-zone-btn="${zone}"]`);
        const [c] = await textFit(page, ".l4-caption:not(.l4-note)");
        t.ok(c.fits && c.gap >= 2 && c.lines <= 3, `${zone} caption: its words sit at least 2 px inside its border, on three lines at most`, JSON.stringify(c));
        const g = await page.evaluate(() => {
          const box = (e) => {
            const r = e.getBoundingClientRect();
            return { x: r.x, y: r.y, r: r.right, b: r.bottom };
          };
          return { caption: box(document.querySelector(".l4-caption:not(.l4-note)")), button: box(document.querySelector('[data-action="cutaway"]')), stage: box(document.querySelector(".l4-stage")), scale: Number(document.querySelector(".l4-stage").dataset.scale) };
        });
        const apart = Math.max(g.caption.x - g.button.r, g.button.x - g.caption.r, g.caption.y - g.button.b, g.button.y - g.caption.b);
        t.ok(apart >= CLEARANCE * Math.min(1, g.scale) - 0.6, `${zone} caption: 8 px clear of the cutaway button`, `${apart.toFixed(1)} px`);
        t.ok(g.caption.x >= g.stage.x - 0.6 && g.caption.r <= g.stage.r + 0.6 && g.caption.y >= g.stage.y - 0.6 && g.caption.b <= g.stage.b + 0.6, `${zone} caption: inside the stage`, JSON.stringify(g));
        t.note(`${zone} caption`, c);
        if (zone !== "row") await shot(`caption-${zone}`);
      }
      await copyChecks(t, page, "Screen 3 captions");
    });
  }
}

// Windows 1200 to 1279 px wide: tall ones take the stacked layout at full size; nothing shrinks under 44 px there.
for (const size of [{ width: 1200, height: 800 }, { width: 1240, height: 768 }, { width: 1279, height: 900 }]) {
  gate(`mid-width-${size.width}x${size.height}`, { ...size, query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    const s = await d.snap();
    t.eq(s.layout, "stacked", `${size.width}x${size.height} takes the stacked layout`);
    const m = await page.evaluate(() => {
      const box = (e) => e.getBoundingClientRect();
      const holes = [...document.querySelectorAll(".l4-hole")].map(box);
      const ctls = [...document.querySelectorAll(".l4-ctl:not(.l4-switch)")].map(box);
      const sw = box(document.querySelector(".l4-switch"));
      const swText = document.querySelector(".l4-switch span:last-child");
      const range = document.createRange();
      range.selectNodeContents(swText);
      return { scale: Number(document.querySelector(".l4-stage").dataset.scale), hole: [Math.min(...holes.map((b) => b.width)), Math.min(...holes.map((b) => b.height))], ctl: Math.min(...ctls.map((b) => b.height)), sw: sw.height, swLines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, doc: [document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight] };
    });
    t.ok(m.scale >= 1, "the stage is at full size or larger", String(m.scale));
    t.ok(m.hole[0] >= CELL_MIN - EPS && m.hole[1] >= CELL_MIN - EPS, "every hole cell is at least 44 px", JSON.stringify(m.hole));
    t.ok(m.ctl >= CONTROL_MIN - EPS, "every tray control is at least 44 px tall", String(m.ctl));
    t.ok(m.sw >= SWITCH_MIN - EPS && m.swLines === 1, "the switch is at least 48 px tall and its words are on one line", JSON.stringify([m.sw, m.swLines]));
    t.ok(m.doc[0] <= m.doc[2] && m.doc[1] <= m.doc[3], "the page does not scroll", JSON.stringify(m.doc));
    const slots = await textFit(page, ".l4-slot, .l4-reset");
    t.ok(slots.every((x) => x.fits && x.gap >= 3 && x.lines <= 2), "every tray control's words sit 3 px inside its border on two lines at most", JSON.stringify(slots.filter((x) => !(x.fits && x.gap >= 3 && x.lines <= 2))));
    t.note("measured", m);
    await shot("s5-entry");
  });
}

// Windows smaller than both supported sizes (under 1280 wide and under 768 tall): the stage shrinks, as it must, and
// the words on its controls shrink with it, so no control's text spills over its border.
for (const size of [{ width: 1024, height: 640 }, { width: 1200, height: 640 }, { width: 1240, height: 700 }]) {
  gate(`below-minimum-${size.width}x${size.height}`, { ...size, query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    const s = await d.snap();
    t.eq(s.layout, size.width < 1200 ? "stacked" : "landscape", "the layout that keeps the stage largest");
    const scale = await page.evaluate(() => Number(document.querySelector(".l4-stage").dataset.scale));
    t.ok(scale < 1, "the stage is under full size here (reported as a known limit, not a supported size)", String(scale));
    const check = async (where) => {
      const ctls = await textFit(page, ".l4-ctl, .l4-placing");
      const bad = ctls.filter((x) => !(x.fits && x.gap >= 1));
      t.none(bad.map((x) => JSON.stringify(x)), `${where}: every control's words stay inside its border`);
      return ctls;
    };
    const tray = await check("tray on entry");
    await d.poke('.l4-tray[data-part="resistor"]');
    await check("placing the resistor");
    const b = await d.board();
    await d.holes(`${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
    await d.place("led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`);
    await check("two parts seated");
    await d.poke('.l4-seated-slot[data-part="led"]');
    await check("the LED's four actions open");
    const holeW = await page.evaluate(() => document.querySelector(".l4-hole").getBoundingClientRect().width);
    t.note("known limit", { scale, holePx: Number(holeW.toFixed(1)), trayFontPx: tray[0]?.font, note: "below both supported window sizes: targets are under 44 px" });
    await shot("actions-open");
  });
}

// Reset board on Screen 5: a board cleared with the switch off reads as the starting board again.
gate("s5-reset-line", { query: "?review=1", reduced: true, seed: 4 }, async ({ t, d }) => {
  await d.skipTo("s5");
  const b = await d.board();
  await d.place("jumper1", `c${b.r[1]}`, `d${b.r[2]}`);
  let s = await d.snap();
  t.has(s.live, L("l4.s5.neutralDark"), "one jumper down, switch off: the still-dark line");
  await d.act("reset-board");
  s = await d.snap();
  t.has(s.live, L("l4.s5.neutralInitial"), "Reset board with the switch off: the starting line");
  t.lacks(s.live, [L("l4.s5.neutralDark")], "and not the still-dark line");
  t.eq(s.observation?.text ?? null, L("l4.s5.neutralInitial"), "the rail's observation says the same");
  await d.act("switch");
  await d.place("jumper1", `c${b.r[1]}`, `d${b.r[2]}`);
  await d.act("reset-board");
  s = await d.snap();
  t.has(s.live, L("l4.s5.neutralDark"), "Reset board with the switch on: the still-dark line, which names the switch");
});

// ── Fifth repair ──────────────────────────────────────────────────────────────

const SETUPS = [["standard", 4], ["rightPower", 1], ["covered", 7]];
const systemColours = (page) =>
  page.evaluate(() => {
    const probe = document.createElement("span");
    document.body.append(probe);
    const out = {};
    for (const name of ["Canvas", "CanvasText", "Highlight", "GrayText"]) {
      probe.style.color = name;
      out[name] = getComputedStyle(probe).color;
    }
    probe.remove();
    return out;
  });

// Screen 4: a bare LED straight across the rails the battery is not wired to is never called a loop to move. Either
// way round, with the starter resistor, with none, or with one that feeds nothing, it is sent through the resistor.
gate("s4-bare-far-led", { query: "?review=1", reduced: true, timeout: 300000 }, async ({ t, d, page, shot }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  const MOVE = [L("l4.s4.promptPoweredRails"), L("l4.s4.wrongUnpoweredRails"), L("l4.s4.promptSwitchOn"), L("l4.s4.wrongReversedLed")];
  for (const [what, resistor] of [["the starter resistor w3-a3", ["w3", "a3"]], ["no resistor", null], ["a stray resistor c8-c9", ["c8", "c9"]]]) {
    for (const [a, b] of [["y6", "z6"], ["z6", "y6"]]) {
      const where = `${what}, LED longer leg ${a}, flat-edge leg ${b}`;
      await s4Lift(d, page);
      if (resistor) await d.place("resistor", ...resistor);
      await d.place("led", a, b);
      let s = await d.snap();
      t.eq([s.sw.on, s.prompt], [false, L("l4.s4.promptKeepResistor")], `${where}, switch off: the chip routes the LED through the resistor`);
      t.lacks(`${s.rail} ${s.prompt}`, MOVE, `${where}, switch off: nothing says move a loop, flip the switch or turn the LED`);
      await d.act("switch");
      s = await d.snap();
      t.eq([s.s4line, s.prompt, s.benchState, s.ledLit, s.cutoffMark, s.primary.ready], [L("l4.s4.wrongResistorUnseated"), L("l4.s4.promptKeepResistor"), "dark", "false", false, false], `${where}, switch on: the resistor line and chip, dark, no cutoff, Continue locked`);
      t.lacks(`${s.rail} ${s.prompt} ${s.live}`, MOVE, `${where}, switch on: nothing says move a loop, flip the switch or turn the LED`);
      if (what.startsWith("the starter") && a === "z6") await shot("bare-far-led-reversed");
      // Every part down: the same.
      await d.place("jumper1", "e9", "f9");
      s = await d.snap();
      t.eq([s.seated.length, s.s4line, s.prompt], [resistor ? 3 : 2, L("l4.s4.wrongResistorUnseated"), L("l4.s4.promptKeepResistor")], `${where}, the jumper down too: still the resistor line and chip`);
    }
  }
  // A half-built loop fed through the resistor is not bare: the resistor from battery plus to the far plus rail, the
  // LED across the far pair. The return wire then lights it.
  await s4Lift(d, page);
  await d.place("resistor", "w6", "y6");
  await d.place("led", "y8", "z8");
  let s = await d.snap();
  t.ok(s.prompt !== L("l4.s4.promptKeepResistor") && s.prompt !== L("l4.s4.promptSwitchOn"), "resistor from battery plus to the far plus rail, LED across the far pair, switch off: not the resistor chip, not the switch chip", s.prompt);
  await d.act("switch");
  s = await d.snap();
  t.ok(s.s4line !== L("l4.s4.wrongResistorUnseated") && s.ledLit === "false" && !s.cutoffMark, "switch on: dark, no cutoff, and not told to place a resistor that is already in the path", JSON.stringify([s.s4line, s.ledLit, s.cutoffMark]));
  t.note("fed through the resistor, open", { prompt: s.prompt, line: s.s4line });
  await d.place("jumper1", "z9", "x9");
  s = await d.snap();
  t.eq([s.ledLit, s.primary.ready], ["true", true], "the return wire from the far minus rail to battery minus lights it");
});

// Screen 4: a protected loop on the far pair with the LED first in series is still named as a loop to move.
gate("unpowered-loop-s4-led-first", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await s4Bare(d);
  await d.place("led", "y5", "j5");
  await d.place("resistor", "i5", "i7");
  await d.place("jumper1", "h7", "z7");
  let s = await d.snap();
  t.eq([s.sw.on, s.prompt], [false, L("l4.s4.promptPoweredRails")], "LED y5-j5, resistor i5-i7, jumper h7-z7, switch off: the chip sends the loop to the battery rails");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.s4line, s.prompt, s.ledLit, s.benchState, s.primary.ready], [L("l4.s4.wrongUnpoweredRails"), L("l4.s4.promptPoweredRails"), "false", "dark", false], "switch on: the unpowered rails line and chip, dark, Continue locked");
  await d.menu("y5", "flip");
  s = await d.snap();
  t.eq([s.s4line, s.prompt], [L("l4.s4.wrongUnpoweredRails"), L("l4.s4.promptPoweredRails")], "the same loop with the LED reversed: still the unpowered rails line");
});

// Screen 5, every setup: a bare LED across the far pair gets the protection line and the resistor cue, switch off
// and on, either way round; a protected loop there (LED first) is the one that is told to move.
for (const [setup, seed] of SETUPS) {
  gate(`s5-bare-far-led-${setup}`, { query: "?review=1", reduced: true, seed, timeout: 300000 }, async ({ t, d, shot }) => {
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    const [cP, cM] = b.P === "y" ? ["w", "x"] : ["y", "z"];
    await d.act("hint");
    await d.act("hint");
    const clear = async () => {
      await d.setSwitch(false);
      if ((await d.snap()).seated.length) await d.act("reset-board");
    };
    for (const [what, resistor, cue] of [["no resistor", null, "resistor"], ["a stray resistor", [`${b.g[2]}${b.r[3]}`, `${b.g[2]}${b.r[4]}`], "part:resistor"]]) {
      for (const [a, c] of [[cP, cM], [cM, cP]]) {
        const where = `${what}, LED longer leg ${a}${b.r[1]}, flat-edge leg ${c}${b.r[1]}`;
        await clear();
        if (resistor) await d.place("resistor", ...resistor);
        await d.place("led", `${a}${b.r[1]}`, `${c}${b.r[1]}`);
        let s = await d.snap();
        t.eq([s.sw.on, s.hint?.text, s.hintAbout, s.hintCues], [false, L("l4.s5.hint2Unprotected"), "unprotected", [cue]], `${where}, switch off: the protection line and the resistor cue, before the switch`);
        await d.act("switch");
        s = await d.snap();
        t.eq([s.hint?.text, s.hintAbout, s.hintCues, s.ledLit, s.benchState, s.cutoffMark, s.solved], [L("l4.s5.hint2Unprotected"), "unprotected", [cue], "false", "dark", false, null], `${where}, switch on: the same line and cue, dark, no cutoff, no credit`);
        t.lacks(`${s.hint.text} ${s.rail}`, [L("l4.s5.hint2UnpoweredRails"), L("l4.s5.hint2Polarity"), L("l4.s5.hint2Switch")], `${where}: never the move-the-loop line, the polarity line or the switch line`);
        if (!resistor && a === cM) await shot("bare-far-led-reversed");
      }
    }
    // LED first, then the resistor, on the far pair: a protected loop, named as one to move, either way round.
    await clear();
    const og = [b.far[4], b.far[3], b.far[2]];
    await d.place("led", `${cP}${b.r[0]}`, `${og[0]}${b.r[0]}`);
    await d.place("resistor", `${og[1]}${b.r[0]}`, `${og[1]}${b.r[2]}`);
    await d.place("jumper1", `${og[2]}${b.r[2]}`, `${cM}${b.r[2]}`);
    let s = await d.snap();
    t.eq([s.hint?.text, s.hintCues], [L("l4.s5.hint2Switch"), ["switch"]], "a protected LED-first loop on the far pair, switch off: the switch line (nothing would trip)");
    await d.act("switch");
    for (const turn of ["forward", "reversed"]) {
      s = await d.snap();
      t.eq([s.hint?.text, s.hintAbout, s.hintCues, s.ledLit, s.solved], [L("l4.s5.hint2UnpoweredRails"), "unpoweredRails", ["rail:", "rail:"], "false", null], `a protected LED-first loop on the far pair, LED ${turn}: the unpowered rails line, both battery rails cued`);
      if (turn === "forward") await d.menu(`${cP}${b.r[0]}`, "flip");
    }
  });
}

/** The sign disc at the head of each rail's stripe: what the rail carries, drawn as a shape. */
const carryProbe = (page) =>
  page.evaluate(() => {
    const out = {};
    for (const g of document.querySelectorAll("[data-rail]")) {
      const c = g.querySelector(".l4-carry");
      if (!c) {
        out[g.dataset.rail] = null;
        continue;
      }
      const disc = c.querySelector(".l4-carry-disc");
      const mark = c.querySelector(".l4-carry-mark");
      const ring = c.querySelector(".l4-carry-ring");
      out[g.dataset.rail] = { sign: mark.textContent.trim(), crossed: c.dataset.carryCrossed, ring: !!ring, disc: getComputedStyle(disc).fill, mark: getComputedStyle(mark).fill, ringStroke: ring ? getComputedStyle(ring).stroke : null, px: Number(disc.getBoundingClientRect().width.toFixed(1)) };
    }
    return out;
  });
const RAIL_LIVE = ["l4.canvas.railOneBridgedAria", "l4.canvas.railBothBridgedAria", "l4.canvas.railOneCrossedAria", "l4.canvas.railBothCrossedAria", "l4.canvas.railBothSamePlusAria", "l4.canvas.railBothSameMinusAria", "l4.canvas.railUnpoweredLive"].map(L);
const RAIL_KINDS = {
  none: ["l4.canvas.railUnpowered", null],
  one: ["l4.canvas.railOneBridged", "l4.canvas.railOneBridgedAria"],
  oneCrossed: ["l4.canvas.railOneCrossed", "l4.canvas.railOneCrossedAria"],
  both: ["l4.canvas.railBothBridged", "l4.canvas.railBothBridgedAria"],
  bothCrossed: ["l4.canvas.railBothCrossed", "l4.canvas.railBothCrossedAria"],
  bothPlus: ["l4.canvas.railBothSamePlus", "l4.canvas.railBothSamePlusAria"],
  bothMinus: ["l4.canvas.railBothSameMinus", "l4.canvas.railBothSameMinusAria"],
};

// What the other rail pair really carries, without relying on colour: a sign disc on each jumper-fed rail (ringed
// when it is the side opposite the printed mark), the pair's name, the power chip's screen-reader line, the stage
// label, and one live line per change. Straight, crossed and same-side feeds, mirrored, under the clip, and in both
// forced palettes. A rail short says nothing about the pair and draws no disc.
for (const [mode, setup, seed] of [...SETUPS.map(([setup, seed]) => [DEPTH_MODES[0], setup, seed]), [DEPTH_MODES[1], "standard", 4], [DEPTH_MODES[2], "standard", 4], [DEPTH_MODES[2], "rightPower", 1], [DEPTH_MODES[1], "covered", 7]]) {
  gate(`rail-polarity-${setup}-${mode.tag}`, { forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed, timeout: 300000 }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    const right = b.P === "y";
    const [oP, oM] = right ? ["LP", "LM"] : ["RP", "RM"];
    const [cP, cM] = right ? ["w", "x"] : ["y", "z"];
    const other = right ? "left" : "right";
    const PLUS = L("l4.canvas.symbolPlus");
    const MINUS = L("l4.canvas.symbolMinus");
    const sys = mode.forced ? await systemColours(page) : null;
    const entryLabel = (await d.snap()).stageLabel;
    /** One bench action, then everything that says what the far pair carries. `said` is the live line the action
     * must add exactly once (null: no word about the pair). */
    const step = async (where, action, kind, carries, said, { short = false } = {}) => {
      const m = await liveDuring(page, d, action);
      const s = await d.snap();
      const g = await railProbe(page);
      const c = await carryProbe(page);
      const [label, aria] = RAIL_KINDS[kind];
      const name = await page.evaluate((side) => {
        const e = document.querySelector(`[data-rail-name="${side}"]`);
        return e ? { text: e.textContent.trim(), kind: e.dataset.railsKind ?? null } : null;
      }, other);
      t.eq(name, { text: L(label), kind }, `${where}: the far pair is named "${L(label)}"`);
      t.eq(g.aria, aria ? L(aria) : null, `${where}: the power chip's screen-reader line`);
      if (aria) t.has(s.stageLabel, L(aria).replace(/\.$/, ""), `${where}: the stage label says the same`);
      else t.eq(s.stageLabel, entryLabel, `${where}: the stage label says nothing about the far pair`);
      const want = (sign) => (sign ? { sign: sign[0], crossed: String(sign[1]), ring: sign[1] } : null);
      const got = (x) => (x ? { sign: x.sign, crossed: x.crossed, ring: x.ring } : null);
      t.eq([got(c[oP]), got(c[oM])], [want(carries[0]), want(carries[1])], `${where}: each fed rail shows the sign it carries on a disc, ringed when it is not its printed mark`);
      t.eq([c[right ? "RP" : "LP"], c[right ? "RM" : "LM"]], [null, null], `${where}: the battery rails carry no disc`);
      for (const rail of [oP, oM]) {
        const x = c[rail];
        if (!x) continue;
        if (sys) t.eq([x.disc, x.mark, x.ringStroke ?? sys.CanvasText], [sys.CanvasText, sys.Canvas, sys.CanvasText], `${where}: ${rail}'s disc is CanvasText with a Canvas sign`);
        else t.ok(ratio(rgbOf(x.disc).rgb, rgbOf(x.mark).rgb) >= 4.5 && (!x.ring || x.ringStroke === x.disc), `${where}: ${rail}'s sign has 4.5:1 on its disc`, JSON.stringify(x));
      }
      const count = (text) => m.live.split(text).length - 1;
      if (said) {
        t.ok(m.n >= 1 && count(L(said)) === 1, `${where}: the change is said once ("${L(said).slice(0, 48)}")`, m.live);
        t.lacks(m.live, RAIL_LIVE.filter((x) => x !== L(said)), `${where}: and no other word about the pair`);
      } else t.lacks(m.live, RAIL_LIVE, `${where}: the live line says nothing about the far pair`);
      t.eq([s.benchState, s.cutoffMark], ["off", false], `${where}: switch off, no cutoff`);
      if (short) t.eq(await page.locator(".l4-carry").count(), 0, `${where}: no sign disc anywhere during a rail short`);
      t.note(where, { name, aria: g.aria, carry: c, live: m.live });
    };
    const r = b.r;
    const lift = (leg) => () => d.menu(leg, "remove");
    await step("one straight feed, plus to the far plus rail", () => d.place("jumper1", `${b.P}${r[0]}`, `${cP}${r[0]}`), "one", [[PLUS, false], null], "l4.canvas.railOneBridgedAria");
    await step("a jumper elsewhere", () => d.place("jumper3", `${b.g[2]}${r[3]}`, `${b.g[3]}${r[4]}`), "one", [[PLUS, false], null], null);
    await step("that jumper lifted", lift(`${b.g[2]}${r[3]}`), "one", [[PLUS, false], null], null);
    await step("two straight feeds", () => d.place("jumper2", `${b.M}${r[1]}`, `${cM}${r[1]}`), "both", [[PLUS, false], [MINUS, false]], "l4.canvas.railBothBridgedAria");
    await shot("straight-feeds");
    await step("the minus feed lifted", lift(`${cM}${r[1]}`), "one", [[PLUS, false], null], "l4.canvas.railOneBridgedAria");
    await step("the plus feed lifted", lift(`${cP}${r[0]}`), "none", [null, null], "l4.canvas.railUnpoweredLive");
    await step("one crossed feed, plus to the far minus rail", () => d.place("jumper1", `${b.P}${r[0]}`, `${cM}${r[0]}`), "oneCrossed", [null, [PLUS, true]], "l4.canvas.railOneCrossedAria");
    await step("two crossed feeds", () => d.place("jumper2", `${b.M}${r[1]}`, `${cP}${r[1]}`), "bothCrossed", [[MINUS, true], [PLUS, true]], "l4.canvas.railBothCrossedAria");
    await shot("crossed-feeds");
    await step("the minus feed lifted again", lift(`${cP}${r[1]}`), "oneCrossed", [null, [PLUS, true]], "l4.canvas.railOneCrossedAria");
    await step("both far rails on battery plus", () => d.place("jumper2", `${b.P}${r[1]}`, `${cP}${r[1]}`), "bothPlus", [[PLUS, false], [PLUS, true]], "l4.canvas.railBothSamePlusAria");
    await shot("both-plus");
    await step("Reset board", () => d.act("reset-board"), "none", [null, null], "l4.canvas.railUnpoweredLive");
    await step("one straight feed, minus to the far minus rail", () => d.place("jumper1", `${b.M}${r[0]}`, `${cM}${r[0]}`), "one", [null, [MINUS, false]], "l4.canvas.railOneBridgedAria");
    await step("both far rails on battery minus", () => d.place("jumper2", `${b.M}${r[1]}`, `${cP}${r[1]}`), "bothMinus", [[MINUS, true], [MINUS, false]], "l4.canvas.railBothSameMinusAria");
    await shot("both-minus");
    // A rail short: battery plus onto a far rail that carries minus. The pair is named plainly, nothing about it is
    // said, and no rail shows a sign.
    await step("a rail short through the far plus rail", () => d.place("jumper3", `${b.P}${r[2]}`, `${cP}${r[2]}`), "both", [null, null], null, { short: true });
    await shot("rail-short");
    await step("the short lifted", lift(`${b.P}${r[2]}`), "bothMinus", [[MINUS, true], [MINUS, false]], "l4.canvas.railBothSameMinusAria");
    await step("Reset board again", () => d.act("reset-board"), "none", [null, null], "l4.canvas.railUnpoweredLive");
  });
}

// Under the fort clip every arrow steps one hole from the hole that has focus (the tab stop rests on row 5).
gate("covered-grid-keys", { query: "?review=1", reduced: true, seed: 7 }, async ({ t, d, page, shot }) => {
  await d.skipTo("s5");
  t.eq((await d.board()).variant, "covered", "this seed deals the fort clip setup");
  const at = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      return [a?.dataset.hole ?? null, a?.dataset.blocked ?? null, [...document.querySelectorAll('.l4-hole[tabindex="0"]')].map((e) => e.dataset.hole).join(",")];
    });
  const walk = async (label, keys, want) => {
    const seen = [];
    for (const key of keys) {
      await page.keyboard.press(key);
      await d.settle(40);
      seen.push(await at());
    }
    t.eq(seen.map((x) => x[0]), want, label);
    for (const [hole, blocked, stop] of seen) {
      const covered = Number(hole.slice(1)) <= 4;
      t.eq([blocked, stop], [covered ? "true" : null, covered ? `${hole[0]}5` : hole], `${label}: ${hole} ${covered ? "says it is covered and the tab stop rests on row 5 of its column" : "is open and is the tab stop"}`);
    }
  };
  await page.locator('[data-hole="e5"]').focus();
  await walk("ArrowUp from e5 reaches every covered row, then stops at the edge", ["ArrowUp", "ArrowUp", "ArrowUp", "ArrowUp", "ArrowUp"], ["e4", "e3", "e2", "e1", "e1"]);
  await shot("focus-on-e1");
  await walk("ArrowDown comes back one row at a time", ["ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown", "ArrowDown"], ["e2", "e3", "e4", "e5", "e6"]);
  await walk("left, up, right and down under the clip each step one hole", ["ArrowUp", "ArrowUp", "ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown", "ArrowDown"], ["e5", "e4", "d4", "d3", "e3", "e4", "e5"]);
  await walk("PageUp then ArrowDown", ["PageUp", "ArrowDown", "ArrowDown"], ["e1", "e2", "e3"]);
  await walk("Home, End and PageDown from a covered row", ["Home", "ArrowRight", "End", "ArrowLeft", "PageDown"], ["w3", "x3", "z3", "y3", "y10"]);
  await d.hole("e2");
  t.eq((await at())[0], "e2", "a click on covered e2 focuses it");
  await walk("a click on e2, then ArrowDown", ["ArrowDown", "ArrowDown"], ["e3", "e4"]);
  // Stepping over the trench under the clip is still announced.
  await page.keyboard.press("ArrowRight");
  await d.settle(40);
  const s = await d.snap();
  t.eq([(await at())[0], s.live], ["f4", fill(L("l4.canvas.trenchCrossedLive"), { hole: "f4" })], "ArrowRight from e4 crosses the trench to f4 and says so");
  t.eq([s.seated, s.placing, s.inHand], [[], null, 0], "walking the covered rows placed nothing");
});

// Screen 2: a radio pick after a keyboard trench note leaves that note alone, on Predict and on Why.
gate("s2-radios-after-trench-note", { query: "?review=1", reduced: true }, async ({ t, d, page }) => {
  await d.skipTo("s2");
  const cross = async (from, key, to) => {
    await page.locator(`[data-hole="${from}"]`).focus();
    await page.keyboard.press(key);
    await d.settle(60);
    const note = fill(L("l4.canvas.trenchCrossedLive"), { hole: to });
    t.eq((await d.snap()).live, note, `${key} from ${from} announces the step over the trench to ${to}`);
    return note;
  };
  let note = await cross("e4", "ArrowRight", "f4");
  for (const i of [0, 2]) {
    const m = await liveDuring(page, d, () => d.pick("predict", i));
    t.eq([m.n, m.live], [0, note], `Predict: clicking option ${i} after the note changes nothing in the live region`);
  }
  await page.locator('.il-options input[type="radio"]:checked').focus();
  for (const key of ["ArrowDown", "ArrowUp"]) {
    const m = await liveDuring(page, d, () => page.keyboard.press(key));
    t.eq([m.n, m.live], [0, note], `Predict: ${key} on the radios after the note changes nothing`);
  }
  const commit = await liveDuring(page, d, () => d.primary());
  t.ok(commit.n >= 1 && commit.live !== note, "committing the prediction makes a new announcement", JSON.stringify(commit));
  note = await cross("f4", "ArrowLeft", "e4");
  for (const i of [0, 3]) {
    const m = await liveDuring(page, d, () => d.pick("why", i));
    t.eq([m.n, m.live], [0, note], `Why: clicking option ${i} after the note changes nothing in the live region`);
  }
  await page.locator('.il-options input[type="radio"]:checked').focus();
  const m = await liveDuring(page, d, () => page.keyboard.press("ArrowDown"));
  t.eq([m.n, m.live], [0, note], "Why: ArrowDown on the radios after the note changes nothing");
  t.eq((await d.snap()).probes, "", "no probe was placed");
});

// Forced colours: the safety cutoff's diamond and the lit dot's rim are system colours.
for (const scheme of ["light", "dark"]) {
  gate(`forced-cutoff-dot-${scheme}`, { forced: true, scheme, query: "?review=1", reduced: true, seed: 4 }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    const b = await d.board();
    const sys = await systemColours(page);
    const dot = () =>
      page.evaluate(() => {
        const pill = document.querySelector(".il-pill");
        const e = pill.querySelector(".il-pill-dot");
        const cs = getComputedStyle(e);
        const box = e.getBoundingClientRect();
        return { cutoff: pill.dataset.cutoff ?? null, lit: pill.dataset.lit ?? null, bg: cs.backgroundColor, border: [cs.borderTopColor, cs.borderRightColor, cs.borderBottomColor, cs.borderLeftColor], width: cs.borderTopWidth, pillBorder: getComputedStyle(pill).borderTopColor, pillStyle: getComputedStyle(pill).borderTopStyle, centre: [box.x + box.width / 2, box.y + box.height / 2], edge: [box.x + box.width / 2, box.y + 1] };
      });
    await d.place("jumper1", `${b.P}${b.r[0]}`, `${b.M}${b.r[0]}`);
    await d.act("switch");
    let s = await d.snap();
    t.eq([s.benchState, s.pill], ["cutoff", L("l4.status.cutoffTripped")], "a rail short with the switch on trips the cutoff");
    let m = await dot();
    t.eq([m.cutoff, m.bg, m.border], ["true", sys.Canvas, [sys.CanvasText, sys.CanvasText, sys.CanvasText, sys.CanvasText]], "the cutoff diamond is Canvas with a CanvasText border");
    t.eq([m.pillBorder, m.pillStyle], [sys.CanvasText, "dashed"], "the cutoff pill has a dashed CanvasText border");
    t.ok(ratio(rgbOf(sys.CanvasText).rgb, rgbOf(sys.Canvas).rgb) >= 3, "CanvasText has 3:1 on Canvas");
    const px = await pixelsAt(page, [m.centre]);
    t.ok(ratio(px[0], rgbOf(sys.Canvas).rgb) < 1.1, "the diamond's centre pixels are the Canvas colour", JSON.stringify([px[0], sys.Canvas]));
    t.note("cutoff dot", m);
    await shot("cutoff-dot");
    await d.setSwitch(false);
    await d.act("reset-board");
    await d.solve();
    s = await d.snap();
    m = await dot();
    t.eq([s.ledLit, m.lit, new Set(m.border).size, m.border[0]], ["true", "true", 1, sys.Highlight], "lit: the dot's rim is the Highlight colour");
    await shot("lit-dot");
  });
}

/** One-column reflow: what the page, the top bar, the bench and the rail measure. */
const reflowProbe = (page) =>
  page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const box = (e) => {
      const b = e.getBoundingClientRect();
      return { x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, r: Math.round(b.right * 10) / 10, b: Math.round(b.bottom * 10) / 10 };
    };
    const holes = [...document.querySelectorAll(".l4-hole")].map((e) => e.getBoundingClientRect());
    const name = q(".sio-lesson-name");
    const top = q(".l4-bench-top");
    const wrap = q(".il-stage-wrap");
    let font = Infinity;
    for (const e of document.querySelectorAll(".l4-stage .l4-ctl, .l4-stage .l4-placing")) if (e.textContent.trim()) font = Math.min(font, parseFloat(getComputedStyle(e).fontSize) * (e.getBoundingClientRect().width / (e.offsetWidth || 1)));
    return {
      doc: [document.documentElement.scrollWidth, innerWidth],
      columns: getComputedStyle(q(".sio-main")).gridTemplateColumns.split(" ").length,
      bench: box(q(".sio-bench-pane")),
      rail: box(q(".sio-rail")),
      hole: holes.length ? Math.round(Math.min(...holes.map((b) => Math.min(b.width, b.height))) * 10) / 10 : null,
      name: { text: name.textContent.trim(), clipped: name.scrollWidth > name.clientWidth + 1, ...box(name) },
      bar: [...q(".sio-chrome").querySelectorAll("button, a")].map((e) => ({ label: (e.textContent.trim() || e.getAttribute("aria-label") || "").slice(0, 24), clipped: e.scrollWidth > e.clientWidth + 1, ...box(e) })),
      top: { scroll: top.scrollWidth, client: top.clientWidth, ...box(top) },
      stage: [wrap.scrollWidth, wrap.clientWidth],
      font: Number.isFinite(font) ? Math.round(font * 10) / 10 : null,
    };
  });

// Narrow and zoomed windows (1280x720 at 200 %, 1440x900 at 200 %, 1280 px at 400 %): one column, nothing over the
// rail, the top bar whole, holes at 92 % of full size or more, and the whole lesson played with real clicks to +30.
for (const size of [{ width: 640, height: 360 }, { width: 720, height: 450 }, { width: 320, height: 512 }]) {
  gate(`zoom-reflow-${size.width}x${size.height}`, { ...size, reduced: true, seed: 4, timeout: 400000 }, async ({ t, d, page, shot }) => {
    const measured = {};
    const stop = async (where) => {
      const m = await reflowProbe(page);
      measured[where] = m;
      t.ok(m.doc[0] <= m.doc[1], `${where}: the page does not scroll sideways`, JSON.stringify(m.doc));
      t.eq(m.columns, 1, `${where}: one column`);
      t.ok(m.bench.b <= m.rail.y + 0.5 && m.top.b <= m.rail.y + 0.5, `${where}: the bench and its top bar end above the rail`, JSON.stringify([m.bench, m.top, m.rail]));
      t.ok(m.top.scroll <= m.top.client + 1 && m.top.x >= 0 && m.top.r <= m.doc[1] + 0.5, `${where}: the bench's top bar does not spill`, JSON.stringify(m.top));
      t.ok(m.hole === null || m.hole >= 40, `${where}: every hole is at least 40 px`, String(m.hole));
      t.ok(m.name.text === L("l4.meta.title") && !m.name.clipped && m.name.x >= 0 && m.name.r <= m.doc[1] + 0.5, `${where}: the lesson's name is whole and on the page`, JSON.stringify(m.name));
      t.ok(m.bar.length >= 2 && m.bar.every((x) => !x.clipped && x.x >= 0 && x.r <= m.doc[1] + 0.5 && x.r - x.x >= 1), `${where}: every top-bar button is whole and on the page`, JSON.stringify(m.bar));
      t.ok(m.font === null || m.font >= 10.5, `${where}: bench control words are at least 10.5 px`, String(m.font));
      await shot(where);
    };
    await stop("s1");
    await d.s1();
    await stop("s2-predict");
    // Every radio takes a real click: nothing lies over it.
    const hit = await page.evaluate(() =>
      [...document.querySelectorAll(".il-options label")].map((label) => {
        label.scrollIntoView({ block: "center" });
        const b = label.getBoundingClientRect();
        const top = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
        return top?.closest("label") === label ? "ok" : `${top?.tagName}.${top?.getAttribute("class")}`;
      }),
    );
    t.eq(hit, ["ok", "ok", "ok", "ok"], "Screen 2: nothing intercepts a click on any of the four radio options");
    await d.s2();
    await stop("s3");
    await d.s3();
    await stop("s4-entry");
    await d.s4Demo();
    await stop("s4-handover");
    await d.place("led", "b3", "b5");
    await d.place("jumper1", "c5", "x5");
    await d.act("switch");
    let s = await d.snap();
    t.eq([s.ledLit, s.primary.ready], ["true", true], "Screen 4 built with real clicks lights");
    await stop("s4-lit");
    await d.primary();
    await d.waitScreen("s5");
    await d.settle(120);
    await stop("s5-entry");
    const b = await d.solve();
    await d.settle(200);
    s = await d.snap();
    t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")]], `the ${b.variant} setup solved with real clicks: unaided, +30`);
    await stop("s5-solved");
    await copyChecks(t, page, "s5-solved");
    t.note("measured", measured);
  });
}

// Text size alone (the reader's font size doubled, no page zoom) on every screen at four window sizes: one column,
// every word about twice its size (rail, top bar, bench controls, board print), nothing clipped, no sideways page
// scroll, every control reached by Tab and shown when focused, the solved Screen 5 card and its three buttons whole.
const textProbe = (page, floor = 21) =>
  page.evaluate((floor) => {
    const q = (s) => document.querySelector(s);
    const root = q(".l4-root");
    const eff = (e) => parseFloat(getComputedStyle(e).fontSize) * (e.getBoundingClientRect().width / (e.offsetWidth || 1));
    const clipped = [];
    const small = [];
    let benchFont = Infinity;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim()) continue;
      const e = n.parentElement;
      if (!(e instanceof HTMLElement) || e.closest(".sr-only, [aria-hidden='true'], [data-live]")) continue;
      const cs = getComputedStyle(e);
      if (cs.visibility === "hidden" || cs.display === "none") continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const tag = `${e.className && typeof e.className === "string" ? e.className.split(" ")[0] : e.tagName}:${n.textContent.trim().slice(0, 18)}`;
      let x = true;
      let y = true;
      for (let a = e; a && a !== root.parentElement; a = a.parentElement) {
        const s = getComputedStyle(a);
        const b = a.getBoundingClientRect();
        if (x && s.overflowX !== "visible") {
          if (s.overflowX === "auto" || s.overflowX === "scroll") x = false;
          else if (r.right > b.right + 1 || r.left < b.left - 1) clipped.push(`${tag} x by ${a.className.split(" ")[0]} ${Math.round(Math.max(r.right - b.right, b.left - r.left))}px`);
        }
        if (y && s.overflowY !== "visible") {
          if (s.overflowY === "auto" || s.overflowY === "scroll") y = false;
          else if (r.bottom > b.bottom + 1 || r.top < b.top - 1) clipped.push(`${tag} y by ${a.className.split(" ")[0]} ${Math.round(Math.max(r.bottom - b.bottom, b.top - r.top))}px`);
        }
      }
      if (x && (r.left < -0.5 || r.right > innerWidth + 0.5)) clipped.push(`${tag} off the page ${Math.round(r.left)}..${Math.round(r.right)}`);
      const px = eff(e);
      if (e.closest(".sio-bench-pane")) {
        benchFont = Math.min(benchFont, px);
      }
      if (px < floor) small.push(`${tag} ${px.toFixed(1)}px`);
    }
    const print = [...root.querySelectorAll(".l4-stage svg text")].map((e) => e.getBoundingClientRect().height).filter((h) => h > 0);
    const holes = [...document.querySelectorAll(".l4-hole")].map((e) => e.getBoundingClientRect().width);
    const segs = [...document.querySelectorAll(".sio-seg")].map((e) => Math.round(e.getBoundingClientRect().width * 10) / 10);
    const body = q(".il-card-body");
    const wrap = q(".il-stage-wrap");
    return {
      text: root.dataset.text ?? null,
      scale: Number(getComputedStyle(root).getPropertyValue("--l4-text")),
      columns: getComputedStyle(q(".sio-main")).gridTemplateColumns.split(" ").length,
      doc: [document.documentElement.scrollWidth, innerWidth],
      page: [document.documentElement.scrollHeight, innerHeight],
      clipped: [...new Set(clipped)],
      small: [...new Set(small)],
      benchFont: Number.isFinite(benchFont) ? Math.round(benchFont * 10) / 10 : null,
      print: print.length ? Math.round(Math.min(...print) * 10) / 10 : null,
      hole: holes.length ? Math.round(Math.min(...holes) * 10) / 10 : null,
      segs,
      body: body ? [body.scrollHeight, body.clientHeight, getComputedStyle(body).overflowY] : null,
      stage: wrap ? [wrap.scrollWidth, wrap.clientWidth, getComputedStyle(wrap).overflowX] : null,
    };
  }, floor);

/** Tab from the top of the page through every stop: which controls took focus, and whether each was on screen and
 * not covered when it did. A radio group is one stop. */
async function tabChecks(t, page, where) {
  const want = await page.evaluate(() => {
    const map = new Map();
    const names = {};
    for (const e of document.querySelectorAll(".l4-root button, .l4-root a[href], .l4-root input, .l4-root [tabindex]")) {
      const b = e.getBoundingClientRect();
      if (e.disabled || e.tabIndex < 0 || b.width === 0 || b.height === 0 || getComputedStyle(e).visibility === "hidden") continue;
      const id = e.type === "radio" ? `radio:${e.name}` : `${map.size}`;
      map.set(e, id);
      names[id] = (e.dataset.hole ? `hole ${e.dataset.hole}` : e.dataset.action || e.getAttribute("aria-label") || e.textContent.trim() || e.name || e.tagName).slice(0, 28);
    }
    window.__l4tab = map;
    document.activeElement?.blur?.();
    window.scrollTo(0, 0);
    return names;
  });
  const ids = Object.keys(want);
  const seen = new Map();
  for (let i = 0; i < ids.length * 2 + 8 && seen.size < ids.length; i += 1) {
    await page.keyboard.press("Tab");
    const at = await page.evaluate(() => {
      const e = document.activeElement;
      const id = window.__l4tab.get(e);
      if (!id) return null;
      const b = e.getBoundingClientRect();
      const cx = b.x + b.width / 2;
      const cy = b.y + b.height / 2;
      const top = document.elementFromPoint(cx, cy);
      const label = e.type === "radio" || e.type === "checkbox" ? e.closest("label") : null;
      return { id, shown: cx >= 0 && cx <= innerWidth && cy >= 0 && cy <= innerHeight && b.top >= -1 && b.bottom <= innerHeight + 1 + Math.max(0, b.height - innerHeight), hit: !!top && (top === e || e.contains(top) || top.contains(e) || (label && (label === top || label.contains(top)))), box: [Math.round(b.x), Math.round(b.y), Math.round(b.right), Math.round(b.bottom)], over: top ? `${top.tagName}.${top.getAttribute("class")}` : null };
    });
    if (at && !seen.has(at.id)) seen.set(at.id, at);
  }
  await page.evaluate(() => {
    delete window.__l4tab;
    document.activeElement?.blur?.();
    window.scrollTo(0, 0);
  });
  t.none(ids.filter((id) => !seen.has(id)).map((id) => want[id]), `${where}: Tab reaches every control (${ids.length} stops)`);
  t.none([...seen.values()].filter((x) => !x.shown).map((x) => `${want[x.id]} ${JSON.stringify(x.box)}`), `${where}: each control is on screen when Tab lands on it`);
  t.none([...seen.values()].filter((x) => !x.hit).map((x) => `${want[x.id]} under ${x.over}`), `${where}: nothing covers a control that has focus`);
}

const TEXT_SIZES = [{ width: 1280, height: 640 }, { width: 1280, height: 720 }, { width: 1024, height: 768 }, { width: 1440, height: 900 }];
const glyphHeights = (page) =>
  page.evaluate(() => {
    const h = (sel) => {
      const e = document.querySelector(sel);
      if (!e) return null;
      const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        if (!n.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        return Math.round(range.getClientRects()[0].height * 100) / 100;
      }
      return null;
    };
    return { name: h(".sio-lesson-name"), heading: h("#l4-heading"), text: h(".il-card-body .il-text"), primary: h('[data-primary="true"]'), skip: h(".il-skip"), lock: h(".il-lock-line"), pill: h(".il-pill"), chip: h(".l4-bench-top .il-chip") };
  });
for (const size of TEXT_SIZES) {
  for (const review of [false, true]) {
    gate(`text-zoom-200-${size.width}x${size.height}${review ? "-review" : ""}`, { ...size, reduced: true, seed: 4, query: review ? "?review=1" : "", timeout: 400000 }, async ({ t, d, page, shot }) => {
      const measured = {};
      const before = await glyphHeights(page);
      await page.evaluate(() => (document.documentElement.style.fontSize = "32px"));
      await d.settle(250);
      const after = await glyphHeights(page);
      for (const key of Object.keys(before)) {
        if (before[key] === null) continue;
        const by = after[key] / before[key];
        // Line boxes snap to whole pixels, so a small line can be a pixel off exactly double.
        t.ok(by >= 1.85 && by <= 2.15, `${key}: its words are twice as tall at twice the font size`, `${before[key]} to ${after[key]} (${by.toFixed(2)}x)`);
      }
      t.note("glyph heights", { before, after });
      const stop = async (where, { tab = true } = {}) => {
        const m = await textProbe(page);
        measured[where] = m;
        t.eq([m.text, m.scale, m.columns], ["large", 2, 1], `${where}: large-text layout, one column, text factor 2`);
        t.ok(m.doc[0] <= m.doc[1], `${where}: the page does not scroll sideways`, JSON.stringify(m.doc));
        t.none(m.clipped, `${where}: no word is cut off by its box or the page edge`);
        t.none(m.small, `${where}: every word is at least 21 px (twice 10.5 px)`);
        t.ok(m.print === null || m.print >= 18, `${where}: the board's printed marks are about twice their size`, String(m.print));
        t.ok(m.hole === null || m.hole >= 80, `${where}: holes are about twice their size (80 px or more)`, String(m.hole));
        t.ok(!m.body || m.body[0] <= m.body[1] + 1, `${where}: the card's text is all shown, the page scrolls instead`, JSON.stringify(m.body));
        if (review) t.ok(m.segs.length === 5 && m.segs.every((w) => w >= 20), `${where}: every progress segment is at least 20 px wide`, JSON.stringify(m.segs));
        if (tab) await tabChecks(t, page, where);
        await shot(where);
      };
      await stop("s1");
      await d.s1();
      await stop("s2-predict");
      const chip = await page.evaluate(() => {
        const c = document.querySelector(".il-guess-chip")?.getBoundingClientRect();
        const b = document.querySelector(".il-card-body").getBoundingClientRect();
        return c ? [Math.round(c.left - b.left), Math.round(b.right - c.right)] : null;
      });
      t.ok(chip && chip[0] >= 0 && chip[1] >= 0, "Screen 2: Student Ohmie's Untested chip is inside the card", JSON.stringify(chip));
      await d.s2();
      await stop("s3");
      await d.s3();
      await stop("s4-entry");
      await d.s4Demo();
      await d.place("led", "b3", "b5");
      await d.place("jumper1", "c5", "x5");
      await d.act("switch");
      let s = await d.snap();
      t.eq([s.ledLit, s.primary.ready], ["true", true], "Screen 4 built with real clicks lights");
      await stop("s4-lit");
      await d.primary();
      await d.waitScreen("s5");
      await d.settle(120);
      await stop("s5-entry");
      const b = await d.solve();
      await d.settle(200);
      s = await d.snap();
      t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")]], `the ${b.variant} setup solved with real clicks: unaided, +30`);
      await stop("s5-solved");
      // The three buttons under the solved card: each one whole on screen once scrolled to, and nothing over it.
      const footer = await page.evaluate(() =>
        ["deal", "coming-soon", "restart"].map((name) => {
          const e = document.querySelector(`[data-action="${name}"]`);
          if (!e) return `${name}: missing`;
          e.scrollIntoView({ block: "center" });
          const r = e.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          const whole = r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5;
          return whole && top && (top === e || e.contains(top)) ? "ok" : `${name}: ${JSON.stringify([Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)])} under ${top?.tagName}.${top?.getAttribute("class")}`;
        }),
      );
      t.eq(footer, ["ok", "ok", "ok"], "solved Screen 5: Practice another layout, the next lesson and Replay from start are each whole on screen when scrolled to");
      await shot("s5-solved-footer");
      await copyChecks(t, page, "s5-solved");
      t.note("measured", measured);
    });
  }
}

// Text sizes between: 125 % and 150 % take the same one-column layout, every word grown by the factor, on each screen.
// 110 % stays in the two-pane layout with nothing cut off (there only the rail and the top bar grow).
for (const [pct, size] of [[110, { width: 1280, height: 720 }], [125, { width: 1024, height: 768 }], [150, { width: 1280, height: 640 }], [150, { width: 1440, height: 900 }]]) {
  gate(`text-zoom-${pct}-${size.width}x${size.height}`, { ...size, query: "?review=1", reduced: true, seed: 4, timeout: 300000 }, async ({ t, d, page, shot }) => {
    const k = pct / 100;
    await page.evaluate((px) => (document.documentElement.style.fontSize = `${px}px`), 16 * k);
    await d.settle(250);
    for (const screen of ["s1", "s2", "s3", "s4", "s5"]) {
      await d.skipTo(screen);
      const m = await textProbe(page, pct >= 120 ? 10.5 * k : 10.5);
      t.eq([m.text, Math.round(m.scale * 100)], [pct >= 120 ? "large" : null, pct], `${screen}: ${pct >= 120 ? "large-text layout" : "the usual layout"}, text factor ${k}`);
      if (pct >= 120) t.eq(m.columns, 1, `${screen}: one column`);
      t.ok(m.doc[0] <= m.doc[1], `${screen}: the page does not scroll sideways`, JSON.stringify(m.doc));
      t.none(m.clipped, `${screen}: no word is cut off by its box or the page edge`);
      t.none(m.small, `${screen}: every word is at least ${pct >= 120 ? (10.5 * k).toFixed(1) : "10.5"} px`);
      if (pct >= 120) t.ok(m.hole >= 44 * k * 0.98, `${screen}: holes grow with the text`, String(m.hole));
      await tabChecks(t, page, screen);
      t.note(screen, m);
      await shot(screen);
    }
  });
}

// Screen 3 with Engineering depth open between 821 and 860 px tall at 1400 px wide: the rail does not overflow.
for (const height of [821, 825, 833, 859, 860]) {
  for (const mode of DEPTH_MODES.slice(0, 2)) {
    gate(`s3-depth-1400x${height}-${mode.tag}`, { width: 1400, height, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
      await d.skipTo("s3");
      await d.act("cutaway");
      for (const zone of ["row", "trench", "rail"]) await d.poke(`[data-zone-btn="${zone}"]`);
      await d.poke(".il-depth-toggle");
      const s = await d.snap();
      t.ok(!!s.depthText, "Screen 3: Engineering depth is open", s.depthText ?? "none");
      const m = await page.evaluate(() => {
        const rail = document.querySelector(".il-card-body");
        const rb = rail.getBoundingClientRect();
        const hb = document.querySelector("#l4-heading").getBoundingClientRect();
        const db = document.querySelector(".il-depth-text")?.getBoundingClientRect();
        const pb = document.querySelector('[data-primary="true"]').getBoundingClientRect();
        return { scroll: rail.scrollHeight, client: rail.clientHeight, top: rail.scrollTop, docScroll: document.documentElement.scrollHeight, inner: innerHeight, heading: { top: hb.top, bottom: hb.bottom, h: hb.height }, depthBottom: db ? db.bottom : null, railBottom: rb.bottom, primaryBottom: pb.bottom };
      });
      t.ok(m.scroll <= m.client && m.top === 0, "the rail has 0 px of overflow", `${m.scroll}/${m.client}, scrolled ${m.top}`);
      t.ok(m.docScroll <= m.inner, "the page does not scroll", `${m.docScroll}/${m.inner}`);
      t.ok(m.heading.h > 0 && m.heading.top >= 0 && m.heading.bottom <= m.inner, "the heading is on screen", JSON.stringify(m.heading));
      t.ok(m.depthBottom !== null && m.depthBottom <= m.railBottom + 0.5, "the open depth line ends inside the rail", `${m.depthBottom} vs ${m.railBottom}`);
      t.ok(m.primaryBottom <= m.inner, "Continue is on screen", `${m.primaryBottom} vs ${m.inner}`);
      t.note("fit", `${m.scroll}/${m.client}`);
      await copyChecks(t, page, "Screen 3 depth open");
      await shot("s3-depth-open");
    });
  }
}

// Escape: closes a part's actions and goes back to what opened them; cancels a placement from the tray, from Cancel
// and from the switch; and never flips the switch.
gate("escape-everywhere", { query: "?review=1", reduced: true }, async ({ t, d, page }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  const focusOf = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      return a?.classList.contains("l4-slot") ? `slot:${a.dataset.part}` : a?.dataset.hole ? `hole:${a.dataset.hole}` : a?.dataset.action ? `action:${a.dataset.action}` : (a?.tagName ?? "none");
    });
  const key = async (k) => {
    await page.keyboard.press(k);
    await d.settle(80);
  };
  const slot = page.locator('.l4-seated-slot[data-part="resistor"]');
  // Opened from the dock slot with the keyboard: Escape inside the actions returns to that slot.
  await slot.focus();
  await key("Enter");
  let s = await d.snap();
  t.eq([s.menu?.part, await focusOf(), s.seatedSlots.resistor.open], ["resistor", "action:move-a", "true"], "Enter on the seated resistor's slot opens its actions and focuses the first");
  await key("Escape");
  s = await d.snap();
  t.eq([s.menu, await focusOf(), s.seatedSlots.resistor.open, s.seated], [null, "slot:resistor", "false", ["resistor"]], "Escape inside the actions closes them and returns focus to the slot that opened them");
  // Escape on the expanded slot itself closes them too.
  await key("Enter");
  await slot.focus();
  t.eq((await d.snap()).menu?.part, "resistor", "the actions are open with focus back on the slot");
  await key("Escape");
  s = await d.snap();
  t.eq([s.menu, await focusOf()], [null, "slot:resistor"], "Escape on the expanded slot closes the actions; focus stays on the slot");
  // Opened from a hole: Escape returns to that hole.
  await page.locator('[data-hole="a3"]').focus();
  await key("Enter");
  t.eq([(await d.snap()).menu?.part, await focusOf()], ["resistor", "action:move-a"], "Enter on the resistor's leg at a3 opens its actions");
  await key("Escape");
  s = await d.snap();
  t.eq([s.menu, await focusOf(), s.seated], [null, "hole:a3", ["resistor"]], "Escape closes them and returns focus to a3");
  // A part in hand: Escape cancels from the part's own slot, from Cancel placement and from the switch.
  const take = async () => {
    await page.locator('.l4-tray[data-part="led"]').focus();
    await key("Enter");
    const now = await d.snap();
    t.eq([now.placing?.part, now.slots[1]], ["led", "led:hand"], "the LED is in hand");
  };
  for (const [where, selector, back] of [["the LED's own dock slot", '.l4-slot[data-part="led"]', "slot:led"], ["Cancel placement", '[data-action="cancel-place"]', null], ["the switch", '[data-action="switch"]', "action:switch"], ["another tray part", '.l4-tray[data-part="jumper1"]', "slot:jumper1"]]) {
    await take();
    await page.locator(selector).focus();
    await key("Escape");
    s = await d.snap();
    t.eq([s.placing, s.inHand, s.tray, s.sw.on, s.seated], [null, 0, ["led", "jumper1"], false, ["resistor"]], `Escape on ${where} puts the LED back on the tray; the switch stays off and nothing else changes`);
    const f = await focusOf();
    if (back) t.eq(f, back, `Escape on ${where}: focus stays there`);
    else t.ok(f.startsWith("hole:"), `Escape on ${where} (which goes away): focus moves to the hole grid`, f);
  }
  // One leg down, then Escape from the grid: the whole placement is cancelled.
  await take();
  await key("ArrowDown");
  await key("ArrowDown");
  await key("Enter");
  t.eq((await d.snap()).inHand, 1, "one LED leg is down");
  await key("Escape");
  s = await d.snap();
  t.eq([s.placing, s.inHand, s.tray], [null, 0, ["led", "jumper1"]], "Escape on the grid with one leg down cancels the placement");
  // Nothing open, nothing in hand: Escape changes nothing.
  await page.locator('[data-action="switch"]').focus();
  const was = JSON.stringify(await d.snap());
  await key("Escape");
  t.eq(JSON.stringify(await d.snap()), was, "Escape on the switch with nothing open changes nothing");
});

// The smaller repairs: state marks at 3:1 in normal colours, the QA skip button at 44 px, the battery rail name out
// of the way of More help's rail outlines, LED sign halos, and the locked next lesson named once.
for (const [setup, seed] of SETUPS.slice(0, 2)) {
  gate(`fifth-minor-${setup}`, { query: "?review=1", reduced: true, seed, timeout: 300000 }, async ({ t, d, page, shot }) => {
    const skip = await page.evaluate(() => {
      const b = document.querySelector(".il-skip").getBoundingClientRect();
      return [b.width, b.height];
    });
    t.ok(skip[1] >= 44 && skip[0] >= 44, "the Next page button is at least 44 px each way", JSON.stringify(skip));
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    const side = b.P === "y" ? "right" : "left";
    const behind = () =>
      page.evaluate(() => {
        const painted = (start) => {
          for (let n = start; n; n = n.parentElement) {
            const bg = getComputedStyle(n).backgroundColor;
            if (bg !== "transparent" && !/^rgba\(.*,\s*0\)$/.test(bg)) return bg;
          }
          return "rgb(255, 255, 255)";
        };
        const chip = document.querySelector('[data-chip="power"]');
        const pill = document.querySelector(".il-pill");
        const dot = pill.querySelector(".il-pill-dot");
        return { chip: { border: getComputedStyle(chip).borderTopColor, on: painted(chip.parentElement), fill: getComputedStyle(chip).backgroundColor }, dot: { lit: pill.dataset.lit ?? null, border: getComputedStyle(dot).borderTopColor, on: painted(pill) } };
      });
    let m = await behind();
    let r = ratio(rgbOf(m.chip.border).rgb, rgbOf(m.chip.on).rgb);
    t.ok(r >= 3, `the ${side} power chip's border has 3:1 against the bar it sits on`, `${r.toFixed(2)}:1 ${JSON.stringify(m.chip)}`);
    t.note("power chip", { ...m.chip, ratio: Number(r.toFixed(2)) });
    // More help's rail outlines: the battery pair's name steps aside; the other ways of telling the pair stay.
    await d.act("hint");
    let s = await d.snap();
    t.eq(s.railNames[side]?.powered, "true", "after hint 1 the battery rails are named on the board");
    await d.act("hint");
    await d.place("jumper1", `${b.P}${b.r[0]}`, `${b.M}${b.r[0]}`);
    s = await d.snap();
    t.eq([s.hintAbout, s.hintCues.filter((c) => c === "rail:").length, s.railNames[side] ?? null], ["short", 2, null], "More help outlines the battery rails: their name on the board steps aside");
    t.eq([s.powerChip, s.railsPowered.length >= 2, s.ferrules.length], [{ side, text: L(side === "right" ? "l4.canvas.rightRailsPowered" : "l4.canvas.leftRailsPowered") }, true, 2], "the power chip, the heavy stripes and the lead ferrules still say which pair has the battery");
    await shot("hint2-rails-name-aside");
    await d.menu(`${b.P}${b.r[0]}`, "remove");
    s = await d.snap();
    t.eq([s.hintAbout, s.railNames[side]?.powered], ["open", "true"], "the short lifted: the outlines go and the name comes back");
    // A seated LED's signs have a board-coloured halo.
    await d.solve();
    const marks = await page.evaluate(() => [...document.querySelectorAll('[data-seated="led"] .l4-led-mark')].map((e) => ({ text: e.textContent.trim(), stroke: getComputedStyle(e).stroke, width: parseFloat(getComputedStyle(e).strokeWidth), order: getComputedStyle(e).paintOrder })));
    t.eq(marks.map((x) => x.text), [L("l4.canvas.symbolPlus"), L("l4.canvas.symbolMinus")], "the seated LED shows its plus and minus signs");
    t.ok(marks.every((x) => x.stroke !== "none" && x.width >= 3 && x.order.startsWith("stroke")), "each sign has a halo painted under it", JSON.stringify(marks));
    m = await behind();
    r = ratio(rgbOf(m.dot.border).rgb, rgbOf(m.dot.on).rgb);
    t.ok(m.dot.lit === "true" && r >= 3, "lit: the status dot's rim has 3:1 against the pill", `${r.toFixed(2)}:1 ${JSON.stringify(m.dot)}`);
    t.note("lit dot", { ...m.dot, ratio: Number(r.toFixed(2)) });
    const next = await page.evaluate(() => {
      const e = document.querySelector('[data-action="coming-soon"]');
      return e ? { label: e.getAttribute("aria-label"), described: e.getAttribute("aria-description"), disabled: e.getAttribute("aria-disabled"), text: e.textContent.trim() } : null;
    });
    t.eq(next, { label: L("l4.runner.nextLockedAria"), described: null, disabled: "true", text: L("l4.runner.nextComingSoon") }, "the locked next lesson is named once, as locked, with no second description");
    await shot("solved");
  });
}

// ── Full playthroughs ─────────────────────────────────────────────────────────

const PLAYS = [
  { name: "play-1280x640", width: 1280, height: 640, seed: 7 },
  { name: "play-1280x640-reduced", width: 1280, height: 640, reduced: true, seed: 20 },
  { name: "play-1280x640-forced", width: 1280, height: 640, forced: true, seed: 33 },
  { name: "play-1280x640-forced-reduced", width: 1280, height: 640, forced: true, reduced: true, seed: 46 },
  { name: "play-1024x768", width: 1024, height: 768, seed: 59 },
  { name: "play-1280x800", width: 1280, height: 800, seed: 72 },
  { name: "play-1440x900", width: 1440, height: 900, seed: 85 },
  // Dark forced colours (the system palette inverted), and the windows between the short and the tall ones.
  { name: "play-1280x640-forced-dark", width: 1280, height: 640, forced: true, scheme: "dark", seed: 1 },
  { name: "play-1280x640-forced-dark-reduced", width: 1280, height: 640, forced: true, scheme: "dark", reduced: true, seed: 4 },
  { name: "play-1024x768-forced-dark", width: 1024, height: 768, forced: true, scheme: "dark", seed: 7 },
  { name: "play-1024x768-forced", width: 1024, height: 768, forced: true, seed: 2 },
  { name: "play-1280x720", width: 1280, height: 720, seed: 3 },
  { name: "play-1366x768", width: 1366, height: 768, seed: 5 },
  // Between 1200 and 1279 px wide: stacked at full size when the window is tall enough.
  { name: "play-1200x800", width: 1200, height: 800, seed: 9 },
  { name: "play-1240x768", width: 1240, height: 768, seed: 11 },
];
for (const [index, play] of PLAYS.entries()) {
  // Different seeds so the playthroughs between them meet all three Screen 5 setups.
  void index;
  gate(play.name, { ...play, timeout: 300000 }, async ({ t, d, page, shot, opts }) => {
    const sizes = {};
    const contrast = {};
    const pixels = {};
    const stop = async (name, screenNo) => {
      const s = await d.snap();
      t.eq([s.progress, s.heading, s.h1], [fill(L("l4.runner.progressAria"), { current: String(screenNo), total: "5" }), fill(L("l4.runner.progressAria"), { current: String(screenNo), total: "5" }), [L("l4.meta.title")]], `${name}: progress line and one h1`);
      sizes[name] = geoChecks(t, await geoProbe(page), name);
      await copyChecks(t, page, name);
      if (opts.forced) {
        // Both forced palettes: computed paints at every stop, rendered pixels where the named marks are in the clear.
        // Entrances fade in over 180 to 240 ms: measure the settled picture.
        if (!opts.reduced) await page.waitForTimeout(320);
        const c = await contrastChecks(t, page, name);
        contrast[name] = [c.worstMark, c.worstText, c.paints];
        contrast.system = c.sys;
        if (["s1-entry", "s1-connected", "s3-cutaway", "s4-entry", "s4-lit", "s5-entry", "s5-solved"].includes(name)) pixels[name] = await pixelChecks(t, page, name);
      }
      await shot(name);
      return s;
    };
    let s = await stop("s1-entry", 1);
    t.eq(s.layout, layoutOf(opts), "the stage layout follows the window");
    t.eq(await page.evaluate(() => document.querySelector(".l4-root").dataset.reducedMotion), opts.reduced ? "true" : "false", "reduced motion is read from the system");
    t.none(await cueProbe(page), "Screen 1: no cue");
    await d.holes("a1", "b1");
    await stop("s1-connected", 1);
    await d.hole("a3");
    await stop("s1-done", 1);
    await d.primary();
    await d.waitScreen("s2");
    await stop("s2-predict", 2);
    // The longest feedback pair: unsure, unsure.
    await d.pick("predict", 3);
    await stop("s2-predict-picked", 2);
    await d.primary();
    await d.pick("why", 3);
    await stop("s2-why-picked", 2);
    await d.primary();
    await stop("s2-test", 2);
    await d.s2Readings();
    await stop("s2-test-done", 2);
    await d.primary();
    await stop("s2-explain", 2);
    t.none(await answerProbe(page), "Screen 2 before the pick: the strip rule is nowhere on the page");
    await d.poke('[data-reconcile="1"]');
    await stop("s2-explain-picked", 2);
    await d.poke(".il-depth-toggle");
    s = await stop("s2-depth-open", 2);
    t.eq(s.depthText, L("l4.s2.eng"), "Engineering depth is open on Screen 2");
    await d.primary();
    await d.waitScreen("s3");
    await stop("s3-entry", 3);
    await d.act("cutaway");
    const c = await copperProbe(page);
    t.ok(c.jaws === 140 && c.worst <= 0.5, "cutaway copper within 0.5 px of every hole", `jaws ${c.jaws}, worst ${c.worst.toFixed(3)}`);
    await stop("s3-cutaway", 3);
    for (const zone of ["row", "trench", "rail"]) {
      await d.poke(`[data-zone-btn="${zone}"]`);
      await stop(`s3-zone-${zone}`, 3);
    }
    if (opts.reduced) t.eq(await page.evaluate(() => getComputedStyle(document.querySelector(".l4-face")).transitionDuration), "0s", "under reduced motion the cutaway does not animate");
    await d.primary();
    await d.waitScreen("s4");
    await stop("s4-entry", 4);
    await d.act("prof-build");
    await stop("s4-demo-step1", 4);
    if (opts.reduced) {
      s = await d.snap();
      t.eq([s.profSteps, s.profBtn], [["current", "todo", "todo"], { resting: false }], "reduced motion: the worked build is static steps, one press each");
      for (let i = 0; i < 3; i += 1) await d.act("prof-build");
      await stop("s4-demo-lit", 4);
      await d.act("prof-build");
    }
    await page.waitForSelector('.l4-tray[data-part="led"]', { timeout: 12000 });
    s = await stop("s4-handover", 4);
    t.eq([s.profPhase, s.profSteps, s.slots, s.trayGroup], ["build", ["done", "current", "todo"], ["resistor:seated", "led:tray", "jumper1:tray"], { role: "group", name: L("l4.canvas.partsTrayAria"), buttons: 3 }], "handover: the learner's own steps, and every part in its dock slot");
    await powerChecks(t, page, d, "s4-handover", "left", layoutOf(opts));
    await d.poke('.l4-tray[data-part="led"]');
    await stop("s4-placing", 4);
    t.eq(await page.locator(".l4-cue").count(), 1, "Screen 4: a guided cue marks the strip for the LED's first leg");
    await d.holes("b3", "b5");
    await d.hole("b5");
    await stop("s4-part-actions", 4);
    await d.hole("b5");
    await d.place("jumper1", "w6", "x6");
    await d.act("switch");
    s = await stop("s4-cutoff", 4);
    t.eq(s.cutoffMark, true, "the safety cutoff shows on the stage");
    await d.menu("w6", "move-a");
    await d.hole("c5");
    await stop("s4-lit", 4);
    await d.primary();
    await d.waitScreen("s5");
    s = await stop("s5-entry", 5);
    t.none(await cueProbe(page), "Screen 5: no cue");
    const b = await d.board();
    t.note("variant", b.variant);
    await powerChecks(t, page, d, "s5-entry", b.variant === "rightPower" ? "right" : "left", layoutOf(opts));
    t.eq([s.slots, s.trayGroup], [["resistor:tray", "led:tray", "jumper1:tray", "jumper2:tray", "jumper3:tray"], { role: "group", name: L("l4.canvas.partsTrayAria"), buttons: 6 }], "Screen 5: five parts and Reset board in one named group");
    await d.poke('.l4-tray[data-part="resistor"]');
    await stop("s5-placing", 5);
    t.none(await cueProbe(page), "Screen 5 with a part in hand: no cue");
    await d.holes(`${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
    await d.place("led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`);
    await d.hole(`${b.g[1]}${b.r[0]}`);
    await stop("s5-part-actions", 5);
    await d.hole(`${b.g[1]}${b.r[0]}`);
    await d.place("jumper1", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`);
    await d.place("jumper2", `${b.g[3]}${b.r[3]}`, `${b.far[1]}${b.r[4]}`);
    await d.place("jumper3", `${b.far[2]}${b.r[3]}`, `${b.far[3]}${b.r[4]}`);
    s = await stop("s5-all-seated", 5);
    t.eq(s.slots, ["resistor:seated", "led:seated", "jumper1:seated", "jumper2:seated", "jumper3:seated"], "every seated part keeps its dock slot");
    t.eq(Object.values(s.seatedSlots).every((slot) => slot.name && slot.text && slot.open === "false"), true, "each seated slot says where its part sits");
    await d.poke('.l4-seated-slot[data-part="jumper3"]');
    s = await stop("s5-slot-actions", 5);
    t.eq([s.menu, s.seatedSlots.jumper3.open], [{ part: "jumper3", items: ["move-a", "move-b", "remove"] }, "true"], "a seated slot opens its part's actions under the board");
    await d.poke('.l4-seated-slot[data-part="jumper3"]');
    await d.act("switch");
    await d.settle(200);
    s = await stop("s5-solved", 5);
    t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")]], "full playthrough, no hint, no skip: unaided, +30 (spare jumpers on unrelated strips change nothing)");
    const fort = await page.evaluate(() => {
      const box = (sel) => {
        const b = document.querySelector(sel).getBoundingClientRect();
        return { x: b.x, y: b.y, w: b.width, h: b.height };
      };
      return { arch: box(".l4-vignette-arch"), mount: box(".l4-vignette-mount"), glow: box(".l4-vignette-glow"), frame: box(".l4-vignette > rect") };
    });
    t.ok(fort.mount.y < fort.arch.y + 0.5 && fort.mount.y + fort.mount.h >= fort.arch.y - 0.5 && fort.mount.y + fort.mount.h <= fort.arch.y + 6, "the beacon's mount rests on the top of the fort's arch", JSON.stringify(fort));
    t.ok(Math.abs(fort.mount.x + fort.mount.w / 2 - (fort.arch.x + fort.arch.w / 2)) <= 1, "the beacon is centred on the arch");
    t.ok(inside(fort.glow, fort.frame) && inside(fort.arch, fort.frame), "the fort and the beacon's glow sit inside the vignette");
    await d.act("bump");
    await stop("s5-bumped", 5);
    await d.act("deal");
    await d.settle(150);
    await d.act("hint");
    await d.act("hint");
    await stop("s5-practice-hints", 5);
    await d.solve();
    await stop("s5-practice-solved", 5);
    await d.act("restart");
    await d.settle(150);
    s = await stop("s1-after-replay", 1);
    t.eq([s.screen, s.pill], ["s1", L("l4.canvas.breadboard")], "Replay from start returns to a bare Screen 1");
    t.note("sizes", sizes);
    if (opts.forced) {
      t.note("contrast", contrast);
      t.note("pixels", pixels);
    }
  });
}

// ── Sixth repair ──────────────────────────────────────────────────────────────

// Screen 4, every part down and the switch on: the chip and the line say what the board really lacks, and the move
// they name, carried out with real clicks while the switch stays on, never trips the cutoff (and lights the beacon
// where it finishes the loop). `null` for the resistor keeps the starter seat w3-a3.
const S4_ADVISED = [
  ["led-first-open", [["resistor", "c3", "c5"], ["led", "w3", "a3"], ["jumper1", "e6", "x6"]], "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop", [["e6", "move-a", "e5"]]],
  ["led-first-reversed", [["resistor", "c3", "c5"], ["led", "a3", "w3"], ["jumper1", "e5", "x5"]], "l4.s4.promptFlipLed", "l4.s4.wrongReversedLed", [["a3", "flip"]]],
  ["moved-resistor-return", [["resistor", "w6", "a6"], ["led", "c6", "c8"], ["jumper1", "e9", "x9"]], "l4.s4.promptJumper", "l4.s4.wrongOpenLoop", [["e9", "move-a", "e8"]]],
  ["moved-resistor-bypass", [["resistor", "w6", "a6"], ["led", "c6", "c8"], ["jumper1", "e8", "b6"]], "l4.s4.promptJumper", "l4.s4.wrongLedJumperBypass", [["b6", "move-b", "x6"]]],
  ["minus-side-resistor", [["resistor", "a5", "x5"], ["led", "c3", "c5"], ["jumper1", "w2", "a2"]], "l4.s4.promptCloseLoop", "l4.s4.wrongOpenLoop", [["a2", "move-b", "a3"]]],
  ["not-in-series", [["resistor", "a5", "x5"], ["led", "w6", "b7"], ["jumper1", "c8", "d9"]], "l4.s4.promptKeepResistor", "l4.s4.wrongResistorUnseated", [["b7", "move-b", "b5"]]],
  ["starter-short-of-rail", [null, ["led", "c3", "c5"], ["jumper1", "e5", "e8"]], "l4.s4.promptJumper", "l4.s4.wrongOpenLoop", [["e8", "move-b", "x8"]]],
  ["starter-jumper-off-strip", [null, ["led", "c3", "c5"], ["jumper1", "e6", "x5"]], "l4.s4.promptJumper", "l4.s4.wrongRowMismatch", [["e6", "move-a", "e5"]]],
  ["starter-led-off-row", [null, ["led", "c4", "c5"], ["jumper1", "e5", "x5"]], "l4.s4.promptConnectResistorStrip", "l4.s4.wrongRowMismatch", [["c4", "move-a", "c3"]]],
  // Astra e6252: the LED's longer leg straight on battery plus. The minus return would put it across the battery.
  ["bare-led-with-plus-jumper", [null, ["led", "w6", "b7"], ["jumper1", "w8", "a7"]], "l4.s4.promptKeepResistor", "l4.s4.wrongResistorUnseated", [["w6", "move-a", "c3", "l4.s4.promptKeepResistor"], ["w8", "move-a", "x8"]]],
  // Fable e6256: a return sent to the unpowered minus rail is that, not a row error.
  ["unpowered-return", [null, ["led", "c3", "c5"], ["jumper1", "e5", "z5"]], "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturn", [["z5", "move-b", "x5"]]],
  // Tenth repair (Leo low 1): the same with a rail fed through the resistor beside it. Only the return jumper is missing.
  ["unpowered-return-resistor-fed", [["resistor", "w5", "y5"], ["led", "y6", "c6"], ["jumper1", "e6", "z6"]], "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturn", [["z6", "move-b", "x9"]]],
  // Ninth repair (Astra e6454, Leo e6461 and e6468, Fable L4): one series end already on its battery rail, the other in a
  // far rail. The chip closes the loop, the line names the one end, and moving the leg or bridging with the jumper lights.
  ["return-end-leo", [["resistor", "w5", "y5"], ["led", "y6", "z6"], ["jumper1", "a7", "b7"]], "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturnEnd", [["z6", "move-b", "x6"]]],
  ["return-end-astra-jumper", [["resistor", "w3", "y3"], ["led", "y5", "z5"], ["jumper1", "b7", "a7"]], "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturnEnd", [["b7", "move-a", "z9", "l4.s4.promptCloseLoop"], ["a7", "move-b", "x9"]]],
  ["return-end-astra-jumper-minus-first", [["resistor", "w3", "y3"], ["led", "y5", "z5"], ["jumper1", "b7", "a7"]], "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturnEnd", [["a7", "move-b", "x9", "l4.s4.promptCloseLoop"], ["b7", "move-a", "z9"]]],
  ["return-end-fable", [["resistor", "w3", "y3"], ["led", "y6", "z6"], ["jumper1", "a8", "a9"]], "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturnEnd", [["z6", "move-b", "x6"]]],
  ["return-end-starter-leg", [null, ["led", "c3", "z5"], ["jumper1", "e6", "e8"]], "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredReturnEnd", [["z5", "move-b", "x5"]]],
  ["feed-end", [["resistor", "x5", "z5"], ["led", "y6", "z6"], ["jumper1", "a7", "b7"]], "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredFeedEnd", [["y6", "move-a", "w6"]]],
  ["feed-end-jumper", [["resistor", "x5", "z5"], ["led", "y6", "z6"], ["jumper1", "a7", "b7"]], "l4.s4.promptCloseLoop", "l4.s4.wrongUnpoweredFeedEnd", [["a7", "move-a", "y7", "l4.s4.promptCloseLoop"], ["b7", "move-b", "w7"]]],
];
for (const [tag, parts, chip, line, moves] of S4_ADVISED) {
  gate(`s4-advised-${tag}`, { query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
    await d.skipTo("s4");
    await d.s4Demo();
    if (parts[0]) {
      await d.poke('.l4-seated-slot[data-part="resistor"]');
      await d.poke('[data-menu] [data-action="remove"]');
    }
    for (const p of parts) if (p) await d.place(...p);
    let s = await d.snap();
    const SWITCH_WORDS = [L("l4.s4.prompt"), L("l4.s4.promptSwitchOn")];
    t.eq([s.sw.on, s.seated.length, s.prompt, s.s4line], [false, 3, L(chip), null], "every part down, switch off: the chip names what the board lacks and no line shows yet");
    await d.act("switch");
    s = await d.snap();
    t.eq([s.prompt, s.s4line, s.pill, s.benchState, s.cutoffMark, s.ledLit], [L(chip), L(line), L("l4.status.beaconDark"), "dark", false, "false"], `switch on: ${chip} and ${line}, dark, no cutoff`);
    t.has(s.live, L(line), "the line is said");
    if (/Unpowered(Return|Feed)End$/.test(line)) t.lacks(s.rail + s.live, [L("l4.s4.wrongUnpoweredRails"), L("l4.s4.promptPoweredRails")], "one missing end: nothing calls the whole loop unpowered or sends it to the battery rails");
    t.ok(!SWITCH_WORDS.includes(s.prompt), "no chip speaks of switching on while the switch is on", s.prompt);
    await shot("advice");
    const chips = [];
    for (const [i, [leg, action, to, still]] of moves.entries()) {
      await d.menu(leg, action);
      if (to) await d.hole(to);
      s = await d.snap();
      chips.push(s.prompt);
      const last = i === moves.length - 1;
      t.eq([s.sw.on, s.benchState === "cutoff", s.cutoffMark, s.pill === L("l4.status.cutoffTripped")], [true, false, false, false], `${action}${to ? ` to ${to}` : ""} with the switch on: the cutoff does not trip`);
      // The jumper still holds the LED's other strip on battery plus, beside the resistor: the minus return is not offered.
      if (!last) t.eq([s.ledLit, s.prompt], ["false", L(still)], `dark, and the chip is still ${still}`);
      else t.eq([s.ledLit, s.benchState, s.primary.ready, s.prompt], ["true", "lit", true, L("l4.s4.promptSolved")], "the advised move lights the protected beacon and opens Continue");
    }
    t.note("chips after each move", chips);
    await shot("carried-out");
    void page;
  });
}

// Screen 5, Fable e6256: an LED across the far rails with the resistor feeding one of them is a valid partial series
// path. It is finished with two jumpers and nothing moved: +30 with no hint; with both hints, no cue on the resistor,
// no unprotected line, +25. Astra e6252: a resistor in parallel with that LED protects nothing and is still sent in
// line; following the hint lights the beacon with no cutoff.
for (const hinted of [false, true]) {
  gate(`s5-partial-series-${hinted ? "hinted" : "unhinted"}`, { reduced: true, seed: 4 }, async ({ t, d, shot }) => {
    await d.toS5();
    const b = await d.board();
    t.eq(b.variant, "standard", "this seed deals the standard setup");
    await d.place("led", "y5", "z5");
    await d.place("resistor", "j7", "y7");
    await d.setSwitch(true);
    let s = await d.snap();
    t.eq([s.benchState, s.cutoffMark, s.ledLit], ["dark", false, "false"], "LED y5-z5 with the resistor j7-y7, switch on: dark, no cutoff");
    if (hinted) {
      await d.act("hint");
      await d.act("hint");
      s = await d.snap();
      t.eq([s.hint?.level, s.hint?.text, s.hintAbout, s.hintCues], ["2", L("l4.s5.hint2Open"), "open", []], "More help: the open-loop line, nothing marked");
      t.ok(s.hint.text !== L("l4.s5.hint2Unprotected") && s.hintAbout !== "unprotected", "Hint 2 does not call the protected LED unprotected", `${s.hintAbout}: ${s.hint.text}`);
      t.ok(!s.hintCues.includes("part:resistor"), "Hint 2 puts no cue on the resistor, which stays where it is", JSON.stringify(s.hintCues));
      t.note("hint 2", { about: s.hintAbout, text: s.hint.text, cues: s.hintCues });
      await shot("hint-2");
    }
    await d.place("jumper1", "w7", "f7");
    s = await d.snap();
    t.eq([s.benchState, s.cutoffMark, s.ledLit], ["dark", false, "false"], "the plus feed w7-f7 down: still dark, no cutoff");
    await d.place("jumper2", "z9", "x9");
    await d.settle(200);
    s = await d.snap();
    t.eq(s.seated, ["jumper1", "jumper2", "led", "resistor"], "resistor and LED were never moved");
    t.eq([s.ledLit, s.cutoffMark, s.solved, s.results], hinted ? ["true", false, { outcome: "assisted", line: L("l4.s5.solvedAssisted") }, [L("l4.s5.xpAssisted")]] : ["true", false, { outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")]], hinted ? "the return z9-x9 lights it: assisted, +25" : "the return z9-x9 lights it: unaided, +30");
    await shot("lit");
  });
}
gate("s5-parallel-resistor-hint", { reduced: true, seed: 4 }, async ({ t, d, shot }) => {
  await d.toS5();
  t.eq((await d.board()).variant, "standard", "this seed deals the standard setup");
  await d.place("led", "y7", "z7");
  await d.place("resistor", "y8", "z8");
  await d.place("jumper1", "w9", "y9");
  await d.setSwitch(true);
  await d.act("hint");
  await d.act("hint");
  let s = await d.snap();
  t.eq([s.hint?.text, s.hintAbout, s.hintCues, s.benchState, s.cutoffMark], [L("l4.s5.hint2Unprotected"), "unprotected", ["part:resistor"], "dark", false], "LED y7-z7, resistor y8-z8 beside it, plus feed w9-y9: Hint 2 still sends the resistor in line, dark, no cutoff");
  await shot("hint-2");
  // What the hint asks: the resistor in line (it takes the feed's place), then the return.
  await d.menu("w9", "remove");
  await d.menu("y8", "remove");
  await d.place("resistor", "w9", "y9");
  s = await d.snap();
  t.eq([s.benchState, s.cutoffMark, s.ledLit], ["dark", false, "false"], "the resistor from battery plus to the far plus rail: dark, no cutoff");
  await d.place("jumper1", "z10", "x10");
  await d.settle(200);
  s = await d.snap();
  t.eq([s.ledLit, s.cutoffMark, s.solved, s.results], ["true", false, { outcome: "assisted", line: L("l4.s5.solvedAssisted") }, [L("l4.s5.xpAssisted")]], "the return z10-x10 lights it with no cutoff: assisted, +25");
  await shot("lit");
});

/** Painted geometry in board units (the board face is 1 unit per SVG user unit): carry discs with their ring's outer
 * stroke edge, the board's rounded face, the stage, the fort clip with its feet, the printed rail signs, Hint 2 rings
 * and rail outlines. */
const paintedProbe = (page) =>
  page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const face = q('[data-surface="board"]');
    const fb = face.getBoundingClientRect();
    const k = fb.width / Number(face.getAttribute("width"));
    const u = (b) => ({ x: (b.x - fb.x) / k, y: (b.y - fb.y) / k, w: b.width / k, h: b.height / k });
    const sw = (e) => parseFloat(getComputedStyle(e).strokeWidth) || 0;
    const circle = (e) => {
      const b = u(e.getBoundingClientRect());
      return { x: b.x + b.w / 2, y: b.y + b.h / 2, r: b.w / 2 + sw(e) / 2 };
    };
    const rect = (e) => {
      const b = u(e.getBoundingClientRect());
      const h = getComputedStyle(e).stroke === "none" ? 0 : sw(e) / 2;
      return { x: b.x - h, y: b.y - h, w: b.w + 2 * h, h: b.h + 2 * h };
    };
    const svg = face.ownerSVGElement;
    const clip = q(".l4-clip");
    const along = (e) => {
      const m = e.getScreenCTM();
      const total = e.getTotalLength();
      const pts = [];
      for (let l = 0; l <= total; l += 0.5) {
        const p = e.getPointAtLength(l);
        pts.push({ x: (m.a * p.x + m.c * p.y + m.e - fb.x) / k, y: (m.b * p.x + m.d * p.y + m.f - fb.y) / k });
      }
      return { half: sw(e) / 2, length: total, dash: getComputedStyle(e).strokeDasharray, pts };
    };
    return {
      scale: k,
      face: { w: Number(face.getAttribute("width")), h: Number(face.getAttribute("height")), rx: Number(face.getAttribute("rx")), stroke: sw(face) },
      stage: u(svg.getBoundingClientRect()),
      discs: [...document.querySelectorAll("[data-rail]")].flatMap((g) => {
        const c = g.querySelector(".l4-carry");
        if (!c) return [];
        const outer = c.querySelector(".l4-carry-ring") ?? c.querySelector(".l4-carry-disc");
        return [{ rail: g.dataset.rail, ringed: !!c.querySelector(".l4-carry-ring"), ...circle(outer), sign: u(g.querySelector("text:not(.l4-carry-mark)").getBoundingClientRect()) }];
      }),
      signs: [...document.querySelectorAll("[data-rail] text:not(.l4-carry-mark)")].map((e) => u(e.getBoundingClientRect())),
      clip: clip ? { body: rect(clip.querySelector("rect.l4-fc-surface")), feet: [...clip.querySelectorAll("rect.l4-fc-fill")].map(rect) } : null,
      rings: [...document.querySelectorAll('.l4-hintcue[data-hint-cue="part"]')].map((e) => ({ part: e.dataset.hintPart, ...circle(e) })),
      outlines: [...document.querySelectorAll('.l4-hintcue[data-hint-cue="rail"]')].map(rect),
      // Painted lines as points along their centre line (board units) with half their stroke: the rail outlines with
      // their gaps, the battery lead wires, the Screen 3 zone outlines.
      outlinePts: [...document.querySelectorAll('.l4-hintcue[data-hint-cue="rail"]')].map(along),
      leadPts: [...document.querySelectorAll(".l4-lead-wire")].map(along),
      ferrules: [...document.querySelectorAll(".l4-ferrule")].map((e) => ({ rail: e.dataset.ferrule, ...rect(e) })),
      stripes: [...document.querySelectorAll("[data-rail] .l4-rail-stripe")].map((e) => ({ rail: e.parentElement.dataset.rail, ...rect(e) })),
      zones: [...document.querySelectorAll(".l4-zone")].map((e) => ({ zone: e.dataset.zone, ...rect(e) })),
      caption: q(".l4-caption") ? u(q(".l4-caption").getBoundingClientRect()) : null,
      rails: Object.fromEntries([...document.querySelectorAll("[data-rail]")].map((g) => [g.dataset.rail, { neutral: g.dataset.neutral ?? null, carries: g.dataset.carries ?? null, feed: g.dataset.feed ?? null, stroke: getComputedStyle(g.querySelector(".l4-rail-stripe")).stroke, disc: !!g.querySelector(".l4-carry") }])),
    };
  });
/** Gap between a painted circle and a rectangle (negative when they overlap). */
const circleRectGap = (c, r) => Math.hypot(Math.max(r.x - c.x, 0, c.x - (r.x + r.w)), Math.max(r.y - c.y, 0, c.y - (r.y + r.h))) - c.r;
/** Gap between a painted circle and a painted line given as points with half its stroke (Infinity with no points). */
const circleLineGap = (c, line) => Math.min(Infinity, ...line.pts.map((p) => Math.hypot(p.x - c.x, p.y - c.y) - c.r - line.half));
/** Every painted gap around the Hint 2 part rings, in board units: to the rail outlines, the battery lead ferrules, the
 * lead wires, the board face (its stroke and rounded corners), the fort clip and the caption under the board. */
function ringGaps(m) {
  return m.rings.map((ring) => ({
    part: ring.part,
    at: [ring.x, ring.y, ring.r].map((n) => Math.round(n * 100) / 100),
    outline: Math.min(Infinity, ...m.outlinePts.map((o) => circleLineGap(ring, o))),
    ferrule: Math.min(Infinity, ...m.ferrules.map((f) => circleRectGap(ring, f))),
    lead: Math.min(Infinity, ...m.leadPts.map((w) => circleLineGap(ring, w))),
    face: faceGap(ring, m.face),
    clip: m.clip ? circleRectGap(ring, m.clip.body) : Infinity,
    caption: m.caption ? circleRectGap(ring, m.caption) : Infinity,
  }));
}
/** The rings and outlines of one Hint 2 board keep clear of each other and of the art around them, strokes included. */
function ringClearChecks(t, m, where, { rings, outlines }) {
  const gaps = ringGaps(m);
  const round = (g) => JSON.stringify(Object.fromEntries(Object.entries(g).map(([key, v]) => [key, typeof v === "number" && Number.isFinite(v) ? Math.round(v * 100) / 100 : v])));
  t.eq([m.rings.length, m.outlinePts.length], [rings, outlines], `${where}: ${rings} part ring${rings === 1 ? "" : "s"} and ${outlines} rail outline${outlines === 1 ? "" : "s"}`);
  for (const g of gaps) {
    t.ok(g.outline >= 3.5, `${where}, ${g.part}: the ring's stroke is 3.5 units or more from every rail outline's stroke`, round(g));
    t.ok(g.ferrule >= 1.9, `${where}, ${g.part}: 1.9 units or more from each battery lead ferrule's outline`, round(g));
    t.ok(g.lead >= 2, `${where}, ${g.part}: 2 units or more from the battery lead wires`, round(g));
    t.ok(g.face >= 0.5, `${where}, ${g.part}: inside the board's edge`, round(g));
    t.ok(g.clip >= 2, `${where}, ${g.part}: 2 units or more below the fort clip`, round(g));
    t.ok(g.caption >= 2, `${where}, ${g.part}: 2 units or more above the caption under the board`, round(g));
    t.ok(Math.min(g.outline, g.ferrule, g.lead, g.clip, g.caption) * m.scale >= 1.5, `${where}, ${g.part}: at least 1.5 px of that on screen at this window's scale`, `${m.scale.toFixed(3)} ${round(g)}`);
  }
  for (const o of m.outlinePts) t.ok(o.length >= 100 && o.dash !== "none", `${where}: the rest of each rail outline is still drawn, dashed`, `${o.length.toFixed(1)} ${o.dash}`);
  return gaps;
}
/** Gap between a painted circle and the inside of the board face's stroke, rounded corners included. */
const faceGap = (c, f) => {
  const half = f.stroke / 2;
  const ax = Math.min(c.x, f.w - c.x);
  const ay = Math.min(c.y, f.h - c.y);
  if (ax < f.rx && ay < f.rx) return f.rx - half - Math.hypot(f.rx - ax, f.rx - ay) - c.r;
  return Math.min(ax, ay) - half - c.r;
};
const CARRY_BOARDS = {
  standard: [["jumper1", "w1", "z1"], ["jumper2", "x2", "y2"]],
  rightPower: [["jumper1", "z1", "x1"], ["jumper2", "z2", "w2"]],
  covered: [["jumper1", "w5", "z5"], ["jumper2", "x6", "y6"]],
};
// Darren e6268: a carried-polarity disc, measured from its painted edge (the ring's stroke included), stays 2 px or
// more inside the board's rounded face and the stage, above the fort clip's border and away from the printed rail
// sign. Then a third jumper shorts the two fed rails: their stripes take neither side's colour and no disc is drawn.
for (const [setup, seed] of SETUPS) {
  for (const size of [{ width: 1280, height: 640 }, { width: 1024, height: 768 }]) {
    for (const mode of DEPTH_MODES) {
      gate(`carry-clear-${setup}-${size.width}x${size.height}-${mode.tag}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed }, async ({ t, d, page, shot }) => {
        await d.skipTo("s5");
        const b = await d.board();
        t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
        for (const p of CARRY_BOARDS[setup]) await d.place(...p);
        const m = await paintedProbe(page);
        t.eq(m.discs.length, 2, "both far rails carry a disc");
        t.ok(m.discs.some((x) => x.ringed), "at least one disc is ringed (a crossed feed), the widest case");
        for (const c of m.discs) {
          const gaps = {
            face: faceGap(c, m.face),
            stage: Math.min(c.x - c.r - m.stage.x, m.stage.x + m.stage.w - (c.x + c.r), c.y - c.r - m.stage.y),
            sign: Math.min(...m.signs.map((r) => circleRectGap(c, r))),
            clip: m.clip ? circleRectGap(c, m.clip.body) : null,
          };
          const round = Object.fromEntries(Object.entries(gaps).map(([key, v]) => [key, v === null ? null : Math.round(v * 100) / 100]));
          t.ok(gaps.face >= 2, `${c.rail}: the painted disc is 2 px or more inside the board's stroke and rounded corner`, JSON.stringify(round));
          t.ok(gaps.stage >= 2, `${c.rail}: 2 px or more inside the stage`, JSON.stringify(round));
          t.ok(gaps.sign >= 2, `${c.rail}: 2 px or more from every printed rail sign`, JSON.stringify(round));
          t.ok(gaps.clip === null ? setup !== "covered" : gaps.clip >= 2, `${c.rail}: 2 px or more above the fort clip's border`, JSON.stringify(round));
          t.ok(gaps.face * m.scale >= 1.5 && gaps.stage * m.scale >= 1.5, `${c.rail}: and at least 1.5 px of that on screen at this window's scale`, `${m.scale.toFixed(3)} ${JSON.stringify(round)}`);
          t.note(`${c.rail} gaps`, round);
        }
        t.note("scale", m.scale);
        await shot("discs");
        // A third jumper makes the rail short through the fed rails: across the far pair where it carries both sides,
        // from a far rail to battery plus where both far rails carry minus.
        const far = b.P === "y" ? ["w", "x"] : ["y", "z"];
        const row = b.r[3];
        await d.place("jumper3", `${far[0]}${row}`, setup === "rightPower" ? `${b.P}${row}` : `${far[1]}${row}`);
        const n = await paintedProbe(page);
        const [fP, fM, bP, bM] = b.P === "y" ? ["LP", "LM", "RP", "RM"] : ["RP", "RM", "LP", "LM"];
        t.eq([n.rails[fP].neutral, n.rails[fM].neutral, n.rails[fP].carries, n.rails[fM].carries], ["true", "true", null, null], "rail short with both far rails bridged: both fed rails are neutral and claim no side");
        t.eq([n.rails[bP].neutral, n.rails[bM].neutral], [null, null], "the battery rails keep their own sides");
        t.eq(n.discs.length, 0, "no sign disc during the short");
        t.ok(n.rails[fP].stroke === n.rails[fM].stroke, "both neutral stripes are one colour", JSON.stringify([n.rails[fP].stroke, n.rails[fM].stroke]));
        if (!mode.forced) t.ok(n.rails[fP].stroke !== n.rails[bP].stroke && n.rails[fP].stroke !== n.rails[bM].stroke, "and it is neither battery plus nor battery minus", JSON.stringify(n.rails));
        const s = await d.snap();
        t.eq([s.benchState, s.cutoffMark], ["off", false], "switch off: nothing tripped");
        await shot("short-neutral");
      });
    }
  }
}

// Darren e6268: on the covered setup a short across w5-x5, right under the fort clip, with More help open. The part
// ring stays clear of the clip, the clip's feet end flush with it, and the rail outlines stop short of the ring.
for (const size of [{ width: 1280, height: 640 }, { width: 1024, height: 768 }]) {
  for (const mode of DEPTH_MODES) {
    gate(`covered-short-hint2-${size.width}x${size.height}-${mode.tag}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed: 7 }, async ({ t, d, page, shot }) => {
      await d.skipTo("s5");
      const b = await d.board();
      t.eq(b.variant, "covered", "this seed deals the covered setup");
      await d.place("jumper1", "w5", "x5");
      await d.act("hint");
      await d.act("hint");
      const s = await d.snap();
      t.eq([s.hint?.text, s.hintAbout, s.hintCues], [L("l4.s5.hint2Short"), "short", ["part:jumper1", "rail:", "rail:"]], "jumper w5-x5, More help: the short line, the jumper ringed, both battery rails outlined");
      const m = await paintedProbe(page);
      const ring = m.rings[0];
      const bottom = m.clip.body.y + m.clip.body.h;
      t.ok(ring && circleRectGap(ring, m.clip.body) >= 2, "the ring is 2 px or more below the fort clip", JSON.stringify([ring, m.clip.body]));
      t.ok(m.clip.feet.length >= 2 && m.clip.feet.every((f) => f.y + f.h <= bottom + 0.01), "the clip's feet end flush with the clip", JSON.stringify([m.clip.feet, bottom]));
      t.ok(ring && m.clip.feet.every((f) => circleRectGap(ring, f) >= 2), "the ring is 2 px or more from each foot", JSON.stringify(m.clip.feet));
      t.eq(m.outlines.length, 2, "two rail outlines");
      t.ok(m.outlines.every((o) => o.h >= 44 && o.y >= bottom), "each rail outline starts below the clip", JSON.stringify([bottom, m.outlines]));
      // Tenth repair: the outlines are paths with the ring's stretch left out, measured along their painted line.
      t.ok(ring && m.outlinePts.every((o) => circleLineGap(ring, o) >= 2), "each rail outline's stroke stops 2 px or more short of the ring's", JSON.stringify(ring && m.outlinePts.map((o) => circleLineGap(ring, o))));
      ringClearChecks(t, m, "w5-x5 under the clip", { rings: 1, outlines: 2 });
      t.note("painted", { ring, clip: m.clip, outlines: m.outlines, scale: m.scale });
      await shot("hint-2");
    });
  }
}

// Tenth repair (Darren P1, Neon F1, Astra 1): Screen 5 More help with a part ring beside the rail outlines. The ring
// never meets a rail outline (rows 1 to 10, jumper either way round), a battery lead ferrule, the lead wires, the
// board's edge or the caption under the board, with one jumper, two and three. Painted strokes are measured.
const RING_BOARDS = {
  standard: [
    ...Array.from({ length: 10 }, (_, i) => i + 1).flatMap((row) => [[`w${row}-x${row}`, [["jumper1", `w${row}`, `x${row}`]], 1, 2], [`x${row}-w${row}`, [["jumper1", `x${row}`, `w${row}`]], 1, 2]]),
    ["Darren's pair", [["jumper1", "w6", "a6"], ["jumper2", "e6", "x6"]], 2, 2],
    ["Astra's chain", [["jumper1", "w6", "a6"], ["jumper2", "b6", "f7"], ["jumper3", "g7", "x7"]], 3, 2],
    ["three shorts", [["jumper1", "w2", "x2"], ["jumper2", "x9", "w10"], ["jumper3", "w5", "x6"]], 0, 2],
    ["down the plus rail and across", [["jumper1", "w8", "w3"], ["jumper2", "w9", "x9"]], 1, 2],
  ],
  rightPower: [
    ...[1, 6, 10].flatMap((row) => [[`y${row}-z${row}`, [["jumper1", `y${row}`, `z${row}`]], 1, 2], [`z${row}-y${row}`, [["jumper1", `z${row}`, `y${row}`]], 1, 2]]),
    ["Astra's chain, mirrored", [["jumper1", "z6", "j6"], ["jumper2", "i6", "e7"], ["jumper3", "d7", "y7"]], 3, 2],
  ],
  covered: [...[5, 6, 9, 10].flatMap((row) => [[`w${row}-x${row}`, [["jumper1", `w${row}`, `x${row}`]], 1, 2], [`x${row}-w${row}`, [["jumper1", `x${row}`, `w${row}`]], 1, 2]])],
};
for (const [setup, seed, size, mode] of [
  ...DEPTH_MODES.flatMap((m) => [["standard", 4, { width: 1280, height: 640 }, m], ["standard", 4, STACKED, m]]),
  ["rightPower", 1, { width: 1280, height: 640 }, DEPTH_MODES[0]],
  ["rightPower", 1, STACKED, DEPTH_MODES[2]],
  ["covered", 7, { width: 1280, height: 640 }, DEPTH_MODES[1]],
  ["covered", 7, STACKED, DEPTH_MODES[0]],
]) {
  gate(`s5-hint2-ring-clear-${setup}-${size.width}x${size.height}-${mode.tag}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed, timeout: 400000 }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    t.eq((await d.board()).variant, setup, `this seed deals the ${setup} setup`);
    await d.act("hint");
    await d.act("hint");
    const worst = {};
    for (const [name, seats, rings, outlines] of RING_BOARDS[setup]) {
      for (const seat of seats) await d.place(...seat);
      const s = await d.snap();
      t.eq([s.hintAbout, s.sw.on, s.cutoffMark], ["short", false, false], `${name}: More help names the rail short, switch off, nothing tripped`);
      const m = await paintedProbe(page);
      for (const g of ringClearChecks(t, m, name, { rings, outlines })) for (const key of ["outline", "ferrule", "lead", "face", "clip", "caption"]) worst[key] = Math.min(worst[key] ?? Infinity, g[key]);
      if (/^(w10-x10|x10-w10|y10-z10|w6-x6|Darren|Astra|w5-x5)/.test(name)) await shot(name.replace(/[^a-z0-9]+/gi, "-").toLowerCase());
      for (const [, a] of seats) await d.menu(a, "remove");
    }
    t.note("least painted gaps, board units", Object.fromEntries(Object.entries(worst).map(([key, v]) => [key, Number.isFinite(v) ? Math.round(v * 100) / 100 : null])));
  });
}
// Neon F1, second board: the long jumper b10 to j10 that bypasses the LED in row 10, switch on. Its ring stays on the
// board, above the lead wires and the caption, either way round.
for (const size of [{ width: 1280, height: 640 }, STACKED]) {
  for (const mode of [DEPTH_MODES[0], DEPTH_MODES[2]]) {
    gate(`s5-hint2-ring-row10-bypass-${size.width}x${size.height}-${mode.tag}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed: 4 }, async ({ t, d, page, shot }) => {
      await d.skipTo("s5");
      await d.place("resistor", "w6", "a6");
      await d.place("led", "a10", "f10");
      await d.act("hint");
      await d.act("hint");
      for (const [a, b] of [["b10", "j10"], ["j10", "b10"]]) {
        await d.place("jumper1", a, b);
        await d.setSwitch(true);
        const s = await d.snap();
        t.eq([s.hintAbout, s.hintCues, s.cutoffMark], ["ledJumperBypassUnique", ["part:jumper1"], false], `jumper ${a}-${b}, switch on: More help names that jumper and rings it`);
        const m = await paintedProbe(page);
        const [g] = ringClearChecks(t, m, `${a}-${b}`, { rings: 1, outlines: 0 });
        const ring = m.rings[0];
        t.ok(ring.y + ring.r <= m.face.h - 8, `${a}-${b}: the ring's stroke ends above the band the battery leads run in`, JSON.stringify([ring, m.face.h]));
        t.note(`${a}-${b} gaps`, g);
        await shot(`${a}-${b}`);
        await d.setSwitch(false);
        await d.menu(a, "remove");
      }
    });
  }
}

// Tenth repair (Neon F2): Screen 3's "Inspect side power rails" outline keeps its stroke inside each rail's stripe.
for (const size of [{ width: 1280, height: 640 }, STACKED]) {
  for (const mode of DEPTH_MODES) {
    gate(`s3-rail-zone-clear-${size.width}x${size.height}-${mode.tag}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
      await d.skipTo("s3");
      for (const cutaway of [false, true]) {
        if (cutaway) await d.act("cutaway");
        await d.poke('[data-zone-btn="rail"]');
        const m = await paintedProbe(page);
        const where = cutaway ? "cutaway open" : "cutaway closed";
        const zones = m.zones.filter((z) => z.zone === "rail");
        t.eq([zones.length, m.stripes.length], [4, 4], `${where}: four rail zone outlines and four rail stripes`);
        const gaps = zones.map((z) => {
          const stripe = m.stripes.reduce((best, x) => (Math.abs(x.x + x.w / 2 - (z.x + z.w / 2)) < Math.abs(best.x + best.w / 2 - (z.x + z.w / 2)) ? x : best));
          // The stripe runs beside the zone: the gap is sideways, between the two painted strokes.
          return { rail: stripe.rail, gap: Math.round(Math.max(stripe.x - (z.x + z.w), z.x - (stripe.x + stripe.w)) * 100) / 100, others: Math.round(Math.min(...m.stripes.filter((x) => x !== stripe).map((x) => Math.max(x.x - (z.x + z.w), z.x - (x.x + x.w)))) * 100) / 100 };
        });
        for (const g of gaps) {
          t.ok(g.gap >= 1.9, `${where}, ${g.rail}: the zone outline's stroke is 1.9 units or more inside the rail's stripe`, JSON.stringify(g));
          t.ok(g.gap * m.scale >= 1.5, `${where}, ${g.rail}: at least 1.5 px of that on screen`, `${m.scale.toFixed(3)} ${JSON.stringify(g)}`);
          t.ok(g.others >= 1.9, `${where}, ${g.rail}: and clear of the other rails' stripes`, JSON.stringify(g));
        }
        t.note(`${where} gaps`, gaps);
        await shot(cutaway ? "rail-zone-cutaway" : "rail-zone");
        await d.poke('[data-zone-btn="rail"]');
      }
    });
  }
}

// Tenth repair, advisories (Leo low 3 and 5, Darren 3 and 4, Astra 2 and 3, Fable F2).

// More help on an empty switched-off board asks for the loop, not for the switch. The switch line comes back once the
// resistor or the LED is seated.
gate("s5-hint2-empty-board", { query: "?review=1", reduced: true, seed: 4 }, async ({ t, d, shot }) => {
  await d.skipTo("s5");
  await d.act("hint");
  await d.act("hint");
  let s = await d.snap();
  t.eq([s.sw.on, s.seated.length, s.hint?.text, s.hintAbout, s.hintCues], [false, 0, L("l4.s5.hint2Open"), "open", []], "empty board, switch off, More help: the open-loop line, nothing marked");
  t.lacks(s.rail + s.live, [L("l4.s5.hint2Switch")], "nothing asks for the switch");
  await shot("empty");
  await d.place("jumper1", "c3", "c5");
  s = await d.snap();
  t.eq([s.hint?.text, s.hintCues], [L("l4.s5.hint2Open"), []], "a jumper alone: still the open-loop line");
  await d.place("resistor", "w6", "a6");
  s = await d.snap();
  t.eq([s.hint?.text, s.hintAbout, s.hintCues], [L("l4.s5.hint2Switch"), "switch", ["switch"]], "the resistor seated: the switch line, the switch marked");
  await d.menu("w6", "remove");
  await d.place("led", "b6", "b8");
  s = await d.snap();
  t.eq([s.hint?.text, s.hintAbout], [L("l4.s5.hint2Switch"), "switch"], "the LED seated alone: the switch line");
  await d.menu("b6", "remove");
  await d.menu("c3", "remove");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.sw.on, s.hint?.text, s.cutoffMark], [true, L("l4.s5.hint2Open"), false], "the empty board switched on: the open-loop line");
});

// A rail that stops being fed through the resistor, under a bridge that stays: the pair is said again without the
// resistor sentence, on Screen 4 and Screen 5, by lifting the resistor and by moving its far end away.
for (const [tag, screen, jumper, res, bridgeKey] of [
  ["s4-astra", "s4", ["x8", "z8"], ["w3", "y5"], "l4.canvas.railOneBridgedAria"],
  ["s5-leo", "s5", ["x7", "z7"], ["w5", "y5"], "l4.canvas.railOneBridgedAria"],
  ["s5-crossed", "s5", ["w7", "z7"], ["x5", "y5"], "l4.canvas.railOneCrossedAria"],
]) {
  gate(`rail-feed-removed-live-${tag}`, { query: "?review=1", reduced: true, seed: 4 }, async ({ t, d, shot }) => {
    if (screen === "s4") await s4Bare(d);
    else await d.skipTo("s5");
    const fedLine = L("l4.canvas.railResistorFedAria");
    await d.place("jumper1", ...jumper);
    let s = await d.snap();
    const bridge = L(bridgeKey);
    const told = (x) => [x.stageLabel.includes(bridge), x.stageLabel.includes(fedLine)];
    t.eq([told(s), s.live.includes(bridge)], [[true, false], true], "the bridge alone: the stage's label names the bridged pair, and it is said");
    await d.place("resistor", ...res);
    s = await d.snap();
    t.eq([told(s), s.live.includes(fedLine)], [[true, true], true], "the resistor to the other far rail: both sentences in the stage's label, the resistor rail said");
    await shot("mixed");
    await d.menu(res[1], "remove");
    s = await d.snap();
    t.eq([told(s), s.live.split(bridge).length - 1, s.live.includes(fedLine)], [[true, false], 1, false], "the resistor lifted: the pair is said again, once, without the resistor sentence");
    await d.place("resistor", ...res);
    s = await d.snap();
    t.eq([s.live.includes(fedLine), s.live.includes(bridge)], [true, false], "the resistor back: only its own rail is said");
    await d.menu(res[1], "move-b");
    s = await d.snap();
    t.eq([s.live.split(bridge).length - 1, s.live.includes(fedLine)], [1, false], "its far end lifted to move: the pair is said again, once");
    await d.hole(`a${res[1].slice(1)}`);
    s = await d.snap();
    t.eq([told(s), s.live.includes(bridge)], [[true, false], false], "the end set down in the grid: nothing more is said about the rails");
    // A change that leaves the feeds alone says nothing about them.
    await d.place("led", "c8", "c9");
    s = await d.snap();
    t.lacks(s.live, [bridge, fedLine], "the LED seated in the grid: no rail sentence");
  });
}

/** Rail names and LED marks against the painted wires and stripes (screen px): each rail name's box with the wire
 * points under it, each LED mark's box (its halo included) with its least gap to a rail stripe's painted box. */
const printProbe = (page) =>
  page.evaluate(() => {
    const sw = (e) => parseFloat(getComputedStyle(e).strokeWidth) || 0;
    const k = document.querySelector('[data-surface="board"]').getBoundingClientRect().width / Number(document.querySelector('[data-surface="board"]').getAttribute("width"));
    const wires = [...document.querySelectorAll("[data-parts] path.l4-fc-line")].map((e) => {
      const m = e.getScreenCTM();
      const total = e.getTotalLength();
      const pts = [];
      for (let l = 0; l <= total; l += 0.5) {
        const p = e.getPointAtLength(l);
        pts.push([m.a * p.x + m.c * p.y + m.e, m.b * p.x + m.d * p.y + m.f]);
      }
      return { half: (sw(e) * k) / 2, pts };
    });
    const stripes = [...document.querySelectorAll("[data-rail] .l4-rail-stripe")].map((e) => {
      const b = e.getBoundingClientRect();
      const h = (sw(e) * k) / 2;
      return { rail: e.parentElement.dataset.rail, l: b.left - h, r: b.right + h, t: b.top, b: b.bottom };
    });
    return {
      scale: k,
      wires: wires.length,
      names: [...document.querySelectorAll(".l4-rail-name")].map((e) => {
        const b = e.getBoundingClientRect();
        let under = 0;
        for (const w of wires) for (const [x, y] of w.pts) if (x >= b.left - w.half && x <= b.right + w.half && y >= b.top - w.half && y <= b.bottom + w.half) under++;
        return { side: e.dataset.railName, top: Math.round(b.top), bottom: Math.round(b.bottom), under };
      }),
      marks: [...document.querySelectorAll(".l4-led-mark")].map((e) => {
        const b = e.getBoundingClientRect();
        const h = (sw(e) * k) / 2;
        // Only the stripes level with the mark count: the gap is sideways.
        const gaps = stripes.filter((x) => x.t <= b.bottom && x.b >= b.top).map((x) => Math.max(x.l - (b.right + h), b.left - h - x.r));
        return { text: e.textContent.trim(), x: Math.round((b.left + b.right) / 2), gap: Math.round((Math.min(...gaps) / k) * 100) / 100 };
      }),
    };
  });

// Astra 2, Darren 3: a jumper from w1 to x10 (and the other way, and on the right rails). The pair's name is printed
// only where the wire really leaves room, and never over it.
for (const [tag, screen, seed, seats, side] of [
  ["s4-astra", "s4", 4, [["w1", "x10"], ["x10", "w1"], ["x1", "w10"]], "left"],
  ["s5-right", "s5", 1, [["y1", "z10"], ["z10", "y1"], ["z1", "y9"]], "right"],
]) {
  gate(`rail-name-diagonal-${tag}`, { query: "?review=1", reduced: true, seed }, async ({ t, d, page, shot }) => {
    if (screen === "s4") await s4Bare(d);
    else await d.skipTo("s5");
    const empty = await printProbe(page);
    t.eq(empty.names.map((n) => [n.side, n.under]).sort(), [["left", 0], ["right", 0]], "the empty board prints both rail pairs' names");
    for (const part of ["jumper1", "resistor"])
      for (const [a, b] of seats) {
        await d.place(part, a, b);
        const m = await printProbe(page);
        const name = m.names.find((n) => n.side === side);
        t.ok(m.wires >= 1 && (!name || name.under === 0), `${part} ${a}-${b}: the ${side} pair's name is left out or lies over no part of the wire`, JSON.stringify(m.names));
        t.ok(m.names.some((n) => n.side !== side && n.under === 0), `${part} ${a}-${b}: the other pair's name is printed as before`, JSON.stringify(m.names));
        if (part === "jumper1" && a === seats[0][0]) await shot(`${a}-${b}`);
        t.note(`${part} ${a}-${b}`, m.names);
        await d.menu(a, "remove");
      }
  });
}

// Darren 4: an LED standing in an outer rail (w3 to w5, z5 to z3) had its + and − on the rail's stripe. Each mark now
// stands on the side of its leg away from the stripe, in every rail and either way round.
for (const mode of DEPTH_MODES) {
  gate(`led-marks-off-stripes-${mode.tag}`, { forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed: 4 }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    for (const [a, b] of [["w3", "w5"], ["w5", "w3"], ["x3", "x5"], ["x5", "x3"], ["y3", "y5"], ["z5", "z3"], ["z3", "z5"], ["w2", "b4"], ["a4", "z6"]]) {
      await d.place("led", a, b);
      const m = await printProbe(page);
      t.eq(m.marks.map((x) => x.text).sort(), [L("l4.canvas.symbolPlus"), L("l4.canvas.symbolMinus")].sort(), `LED ${a}-${b}: both marks are printed`);
      t.ok(m.marks.every((x) => x.gap >= 1), `LED ${a}-${b}: each mark, halo included, is 1 unit or more from every rail stripe's paint`, JSON.stringify(m.marks));
      const s = await d.snap();
      t.eq(s.cutoffMark, false, `LED ${a}-${b}: switch off, nothing tripped`);
      if (a === "w3" || a === "z5") await shot(`led-${a}-${b}`);
      await d.menu(a, "remove");
    }
  });
}

// ── Seventh repair (e6333, e6339, e6345) ──────────────────────────────────────

// A resistor-LED junction tied to a battery rail (straight, or through a jumper) is not a loop to move to the battery
// rails: Screen 4 keeps the resistor chip with the switch off and on and says the resistor line once on, with no cue
// at rest; Screen 5's More help is the resistor line with the resistor alone marked. Nothing trips.
const TAPPED = [
  ["plus-jumper", ["y5", "j5"], ["i5", "z7"], ["w7", "h5"]],
  ["minus-jumper", ["j7", "z7"], ["y5", "i7"], ["x8", "h7"]],
  ["direct-plus", ["w6", "y6"], ["w5", "z5"], null],
  ["direct-minus", ["x6", "z6"], ["y5", "x5"], null],
];
const MIRROR_COL = Object.fromEntries([..."wxabcdefghijyz"].map((c) => [c, { w: "y", x: "z", y: "w", z: "x" }[c] ?? "jihgfedcba"["abcdefghij".indexOf(c)]]));
for (const [tag, res, led, jumper] of TAPPED) {
  for (const flip of [false, true]) {
    gate(`s4-tapped-${tag}${flip ? "-flipped" : ""}`, { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
      await s4Bare(d);
      // Either seating order: the flipped boards seat the jumper and LED before the resistor.
      const parts = [["resistor", ...res], ["led", ...(flip ? [led[1], led[0]] : led)], ...(jumper ? [["jumper1", ...jumper]] : [])];
      for (const p of flip ? [...parts].reverse() : parts) await d.place(...p);
      let s = await d.snap();
      t.eq([s.sw.on, s.prompt, s.s4line, s.cues, s.hintCues], [false, L("l4.s4.promptKeepResistor"), null, [], []], "switch off: the resistor chip, no line, no cue at rest");
      await d.act("switch");
      s = await d.snap();
      t.eq([s.prompt, s.s4line, s.benchState, s.cutoffMark, s.ledLit, s.cues], [L("l4.s4.promptKeepResistor"), L("l4.s4.wrongResistorUnseated"), "dark", false, "false", []], "switch on: the resistor chip and line, dark, no cutoff, no cue");
      t.has(s.live, L("l4.s4.wrongResistorUnseated"), "the resistor line is said");
      t.lacks(s.rail + s.live, [L("l4.s4.promptPoweredRails"), L("l4.s4.wrongUnpoweredRails"), L("l4.s4.wrongUnpoweredReturn"), L("l4.s4.promptSwitchOn")], "nothing sends this board to the battery rails or the switch");
      await shot("advice");
    });
  }
  for (const [setup, seed] of SETUPS) {
    gate(`s5-tapped-${tag}-${setup}`, { query: "?review=1", reduced: true, seed }, async ({ t, d, shot }) => {
      await d.skipTo("s5");
      const b = await d.board();
      t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
      const at = (h) => `${setup === "rightPower" ? MIRROR_COL[h[0]] : h[0]}${Number(h.slice(1)) + (setup === "covered" ? 2 : 0)}`;
      await d.act("hint");
      await d.act("hint");
      await d.place("resistor", ...res.map(at));
      await d.place("led", ...led.map(at));
      if (jumper) await d.place("jumper1", ...jumper.map(at));
      const want = [L("l4.s5.hint2Unprotected"), "unprotected", ["part:resistor"]];
      let s = await d.snap();
      t.eq([s.sw.on, s.hint?.text, s.hintAbout, s.hintCues], [false, ...want], "switch off: More help is the resistor line, the resistor alone marked (no rails, no switch)");
      await d.setSwitch(true);
      s = await d.snap();
      t.eq([s.hint?.text, s.hintAbout, s.hintCues, s.benchState, s.cutoffMark, s.solved], [...want, "dark", false, null], "switch on: the same, dark, no cutoff, no credit");
      t.lacks(s.rail + s.live, [L("l4.s5.hint2UnpoweredRails")], "nothing calls it a loop on the unpowered rails");
      await shot("hint-2");
    });
  }
}
// Fable F2: the row line never sends the jumper into a rail. The chip stays, and its move lights.
gate("s4-row-line-rail-leg", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.place("led", "y5", "x5");
  await d.place("jumper1", "w7", "e7");
  await d.act("switch");
  let s = await d.snap();
  t.eq([s.prompt, s.s4line, s.benchState, s.cutoffMark], [L("l4.s4.promptConnectResistorStrip"), L("l4.s4.wrongOpenLoop"), "dark", false], "starter resistor, LED y5 to the minus rail, jumper w7-e7, switch on: the strip chip and the open-loop line, not the row line");
  await d.menu("y5", "move-a");
  await d.hole("c3");
  s = await d.snap();
  t.eq([s.ledLit, s.cutoffMark, s.primary.ready], ["true", false, true], "the chip's move, longer leg to row 3, lights with no cutoff");
});

// ── Eighth repair (e6385 Astra, e6387 and e6394 Leo, e6389 Darren, e6395 Neon, e6408 Fable) ───────────────────────────
// Screen 4 cues are checked with the end that is really seated; a return that already stands marks nothing.
for (const [tag, led, first, second] of [["astra", ["b3", "x5"], "w7", "x7"], ["darren", ["c3", "x5"], "w5", "x6"]]) {
  gate(`s4-cue-returned-${tag}`, { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
    await d.skipTo("s4");
    await d.s4Demo();
    await d.place("led", ...led);
    let s = await d.snap();
    t.eq([s.sw.on, s.prompt, s.s4line, s.cues], [false, L("l4.s4.promptSwitchOn"), L("l4.s4.wrongSwitchOff"), []], `starter resistor, LED ${led.join(" to ")}, switch off: the loop is complete and waits for its switch`);
    await d.poke('.l4-tray[data-part="jumper1"]');
    s = await d.snap();
    t.eq([s.placing?.part, s.cues], ["jumper1", []], "jumper in hand: nothing is marked, the return already stands");
    await d.hole(first);
    s = await d.snap();
    t.eq([s.inHand, s.cues, s.prompt], [1, [], L("l4.s4.promptSwitchOn")], `first end in ${first} (battery plus): still nothing marked, and the chip still names the switch`);
    await shot("no-cue");
    // The strip the old cue marked: the minus rail. Seating there is a rail short.
    await d.hole(second);
    s = await d.snap();
    t.eq([s.prompt, s.cues], [L("l4.s4.promptRemoveShortBeforePower"), []], "the learner's own second end in the minus rail is named as a short before any power");
    await d.act("switch");
    s = await d.snap();
    t.eq([s.cutoffMark, s.s4line, s.primary.ready], [true, L("l4.s4.wrongShort"), false], "under power it trips the cutoff: that is why it is never marked");
  });
}
gate("s4-cue-plus-anchor", { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.place("led", "c3", "c5");
  await d.poke('.l4-tray[data-part="jumper1"]');
  let s = await d.snap();
  t.eq([s.prompt, s.cues], [L("l4.s4.promptJumper"), ["L5"]], "LED c3-c5, jumper in hand: the missing return is asked for and the shorter leg's strip is marked");
  await d.hole("w5");
  s = await d.snap();
  t.eq([s.prompt, s.cues], [L("l4.s4.promptCloseLoop"), []], "first end on battery plus: nothing is marked and the chip no longer sends this wire to minus");
  await shot("plus-first");
  await d.hole("e7");
  await d.act("switch");
  s = await d.snap();
  t.eq([s.prompt, s.s4line, s.benchState, s.cutoffMark], [L("l4.s4.promptCloseLoop"), L("l4.s4.wrongOpenLoop"), "dark", false], "jumper w5-e7, switch on: the close-the-loop chip and the open-loop line, not the row line");
  for (const end of ["move-a", "move-b"]) {
    await d.menu("e7", end);
    s = await d.snap();
    t.eq([end, s.inHand, s.cues], [end, 1, []], `${end}: the end left seated is on neither strip of the return, so nothing is marked`);
    await d.act("cancel-place");
  }
  // The same wire from row 3: the return is still asked for, but nothing is marked from row 3 (the old cue made a bypass).
  await d.menu("e7", "remove");
  await d.poke('.l4-tray[data-part="jumper1"]');
  await d.hole("b3");
  s = await d.snap();
  t.eq(s.cues, [], "first end in row 3: nothing marked");
  await d.hole("e7");
  s = await d.snap();
  t.eq([s.prompt, s.s4line, s.cutoffMark], [L("l4.s4.promptJumper"), L("l4.s4.wrongOpenLoop"), false], "jumper b3-e7: the return chip with the open-loop line");
  // The genuine return: minus end right, other end in the wrong row. Chip, row line, cue, lit.
  await d.menu("e7", "move-a");
  await d.hole("x7");
  s = await d.snap();
  t.eq([s.prompt, s.s4line], [L("l4.s4.promptJumper"), L("l4.s4.wrongRowMismatch")], "jumper x7-e7: a real return jumper off the shorter leg's strip gets the row line");
  await d.menu("e7", "move-b");
  s = await d.snap();
  t.eq(s.cues, ["L5"], "its free end lifted: the shorter leg's strip is marked");
  await shot("genuine-cue");
  await d.hole("d5");
  s = await d.snap();
  t.eq([s.ledLit, s.cutoffMark, s.primary.ready], ["true", false, true], "seated in the marked strip: lit, no cutoff");
});
gate("s4-cue-led-own-strip", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.poke('.l4-tray[data-part="led"]');
  let s = await d.snap();
  t.eq(s.cues, ["L3"], "LED from the tray: row 3 is marked for the longer leg");
  await d.holes("c5", "c3");
  await d.menu("c5", "move-a");
  s = await d.snap();
  t.eq([s.inHand, s.cues], [1, []], "LED seated backwards c5-c3, longer leg lifted: row 3 holds its other leg and is not marked");
  await d.act("cancel-place");
  await d.menu("c5", "remove");
  await d.place("led", "c4", "c5");
  await d.menu("c4", "move-a");
  s = await d.snap();
  t.eq(s.cues, ["L3"], "LED c4-c5, longer leg lifted: row 3 is free of its other leg and is marked");
  await d.hole("d3");
  s = await d.snap();
  t.eq([s.prompt, s.cues], [L("l4.s4.promptJumper"), []], "seated in row 3: the return is asked for next");
});
// Battery rails advice never where moving the jumper's far-rail end trips. [tag, resistor or null (starter), LED,
// jumper, the jumper leg's hole, where the old advice sent it, what that does]
const FAR_JUMPER = [
  ["astra", ["y5", "z5"], ["w7", "a7"], ["z7", "b7"], "move-a", "x7", "unprotected"],
  ["fable-a", ["y5", "z5"], ["w5", "a3"], ["z6", "b3"], "move-a", "x6", "unprotected"],
  ["leo-a", ["y7", "z7"], ["w5", "f5"], ["g5", "y5"], "move-b", "x5", "unprotected"],
  ["fable-b", null, ["b3", "y5"], ["w6", "z5"], "move-b", "x5", "short"],
  ["darren", null, ["c3", "y5"], ["w1", "z5"], "move-b", "x5", "short"],
  ["leo-b", ["y4", "c3"], ["w3", "a3"], ["w7", "z4"], "move-b", "x4", "short"],
];
for (const [tag, res, led, jumper, end, to, kind] of FAR_JUMPER) {
  gate(`s4-far-jumper-${tag}`, { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
    if (res) {
      await s4Bare(d);
      await d.place("resistor", ...res);
    } else {
      await d.skipTo("s4");
      await d.s4Demo();
    }
    await d.place("led", ...led);
    await d.place("jumper1", ...jumper);
    const rails = [L("l4.s4.promptPoweredRails"), L("l4.s4.wrongUnpoweredRails"), L("l4.s4.wrongUnpoweredReturn")];
    let s = await d.snap();
    t.eq([s.sw.on, s.prompt, s.s4line, s.cues], [false, L("l4.s4.promptCloseLoop"), null, []], "switch off: the close-the-loop chip, no line, no cue");
    t.lacks(s.rail + s.live, rails, "switch off: nothing sends this board to the battery rails");
    await d.act("switch");
    s = await d.snap();
    t.eq([s.prompt, s.s4line, s.benchState, s.cutoffMark], [L("l4.s4.promptCloseLoop"), L("l4.s4.wrongOpenLoop"), "dark", false], "switch on: the close-the-loop chip and the open-loop line, dark, no cutoff");
    t.lacks(s.rail + s.live, rails, "switch on: nothing sends this board to the battery rails");
    await shot("advice");
    // Why: the jumper's far-rail end moved to the battery rail of the same sign trips the cutoff.
    await d.menu(jumper[end === "move-a" ? 0 : 1], end);
    s = await d.snap();
    t.eq(s.cues, [], "the jumper's far end lifted: nothing is marked");
    await d.hole(to);
    s = await d.snap();
    t.eq([s.cutoffMark, s.s4line], [true, L(kind === "short" ? "l4.s4.wrongShort" : "l4.s4.wrongUnprotected")], `that end moved to ${to}: the safety cutoff (${kind})`);
  });
}
// A loop standing alone on the far rails, jumper and all, is still sent over, and each end moves safely.
gate("s4-far-loop-with-jumper", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await s4Bare(d);
  await d.place("resistor", "y5", "j5");
  await d.place("led", "i5", "i7");
  await d.place("jumper1", "h7", "z7");
  await d.act("switch");
  let s = await d.snap();
  t.eq([s.prompt, s.s4line], [L("l4.s4.promptPoweredRails"), L("l4.s4.wrongUnpoweredRails")], "isolated loop on the right rails: the rails chip and line stay");
  await d.menu("z7", "move-b");
  await d.hole("x7");
  s = await d.snap();
  t.eq([s.cutoffMark, s.benchState], [false, "dark"], "the jumper's rail end moved to the left minus rail: no cutoff");
  await d.menu("y5", "move-a");
  await d.hole("w5");
  s = await d.snap();
  t.eq([s.ledLit, s.cutoffMark, s.primary.ready], ["true", false, true], "the resistor's rail end moved to the left plus rail: lit");
});

// ── Tenth repair (Fable e6515 and e6517, Leo e6516) ───────────────────────────
// The rails chip and line ask for the whole loop to be carried to the battery rails. Where that transfer, followed to
// the end like for like, trips the cutoff, the board is only open: the close-the-loop chip, the open-loop line, and
// nothing that names the battery rails as the place to move a loop.
const RAILS_ADVICE = ["l4.s4.promptPoweredRails", "l4.s4.wrongUnpoweredRails"];
// Fable's exact board, built the way the report says: the starter resistor's end 1 moved to y1, LED longer leg y2 and
// flat leg z1, jumper w1 to w2. Then the old instruction carried out move by move, switch on and switch off.
for (const live of [true, false]) {
  gate(`s4-transfer-fable-junction-${live ? "on" : "off"}`, { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
    const rails = RAILS_ADVICE.map(L);
    await d.skipTo("s4");
    await d.s4Demo();
    await d.menu("w3", "move-a");
    await d.hole("y1");
    await d.place("led", "y2", "z1");
    await d.place("jumper1", "w1", "w2");
    let s = await d.snap();
    t.eq([s.sw.on, s.seated.length, s.prompt, s.s4line], [false, 3, L("l4.s4.promptCloseLoop"), null], "resistor y1-a3, LED y2-z1, jumper w1-w2, switch off: the close-the-loop chip, no line");
    t.lacks(s.rail + s.live, rails, "switch off: nothing sends a loop to the battery rails");
    await d.act("switch");
    s = await d.snap();
    t.eq([s.prompt, s.s4line, s.benchState, s.cutoffMark], [L("l4.s4.promptCloseLoop"), L("l4.s4.wrongOpenLoop"), "dark", false], "switch on: the close-the-loop chip and the open-loop line, dark, no cutoff");
    t.lacks(s.rail + s.live, rails, "switch on: nothing sends a loop to the battery rails");
    await shot("advice");
    if (!live) await d.act("switch");
    // The transfer the old line asked for, like for like. The chip is recorded after every move.
    const told = [];
    for (const [leg, action, to] of [["y1", "move-a", "w3"], ["y2", "move-a", "w5"]]) {
      await d.menu(leg, action);
      await d.hole(to);
      s = await d.snap();
      told.push([to, s.prompt, s.s4line]);
      t.eq([s.cutoffMark, s.benchState === "cutoff"], [false, false], `${leg} carried to ${to}: no cutoff yet`);
      t.lacks(s.rail + s.live, rails, `${leg} carried to ${to}: still nothing sends a loop to the battery rails`);
      t.eq(s.prompt, L("l4.s4.promptKeepResistor"), `${leg} carried to ${to}: the chip asks for the LED through the resistor`);
    }
    await d.menu("z1", "move-b");
    await d.hole("x5");
    s = await d.snap();
    told.push(["x5", s.prompt, s.s4line]);
    // Why the rails advice is gone: this last leg puts the LED straight across the battery.
    if (live) t.eq([s.cutoffMark, s.s4line], [true, L("l4.s4.wrongUnprotected")], "z1 carried to x5 with the switch on: the safety cutoff (LED straight across the battery)");
    else {
      t.eq([s.cutoffMark, s.prompt, s.s4line], [false, L("l4.s4.promptKeepResistor"), null], "z1 carried to x5 with the switch off: the chip still asks for the resistor, no line");
      t.ok(s.prompt !== L("l4.s4.prompt") && s.prompt !== L("l4.s4.promptSwitchOn"), "the chip never offers the switch for that board", s.prompt);
    }
    t.note("chip and line after each move", told);
    await shot("carried-out");
  });
}
// Leo's other boards with no rails advice: the resistor across the far rails, a jumper across the far rails under a
// whole loop and under one missing end.
for (const [tag, res, led, jumper] of [
  ["resistor-across", ["y1", "z1"], ["y2", "a3"], ["a8", "a9"]],
  ["jumper-across-loop", ["y1", "a3"], ["b3", "a5"], ["y2", "z1"]],
  ["jumper-across-end", ["w5", "a5"], ["b5", "y5"], ["y6", "z6"]],
]) {
  gate(`s4-transfer-open-${tag}`, { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
    const far = [...RAILS_ADVICE, "l4.s4.wrongUnpoweredReturn", "l4.s4.wrongUnpoweredReturnEnd", "l4.s4.wrongUnpoweredFeedEnd"].map(L);
    await s4Bare(d);
    await d.place("resistor", ...res);
    await d.place("led", ...led);
    await d.place("jumper1", ...jumper);
    let s = await d.snap();
    t.eq([s.sw.on, s.prompt, s.s4line], [false, L("l4.s4.promptCloseLoop"), null], "switch off: the close-the-loop chip, no line");
    t.lacks(s.rail + s.live, far, "switch off: no far-rail line or chip");
    await d.act("switch");
    s = await d.snap();
    t.eq([s.prompt, s.s4line, s.benchState, s.cutoffMark], [L("l4.s4.promptCloseLoop"), L("l4.s4.wrongOpenLoop"), "dark", false], "switch on: the close-the-loop chip and the open-loop line, dark, no cutoff");
    t.lacks(s.rail + s.live, far, "switch on: no far-rail line or chip");
    await shot("advice");
  });
}
// A protected loop standing on the far rails keeps the rails advice, and the whole transfer is carried out safely:
// like for like and swapped, every end, with the switch on all the way.
for (const [tag, moves] of [
  ["direct", [["y5", "move-a", "w5"], ["z7", "move-b", "x7"]]],
  ["direct-minus-first", [["z7", "move-b", "x7"], ["y5", "move-a", "w5"]]],
  ["swapped", [["y5", "move-a", "x5"], ["z7", "move-b", "w7"]]],
]) {
  gate(`s4-transfer-safe-${tag}`, { query: "?review=1", reduced: true }, async ({ t, d }) => {
    await s4Bare(d);
    await d.place("resistor", "y5", "j5");
    await d.place("led", "i5", "i7");
    await d.place("jumper1", "h7", "z7");
    let s = await d.snap();
    t.eq([s.sw.on, s.prompt], [false, L("l4.s4.promptPoweredRails")], "a protected loop on the right rails, switch off: the rails chip");
    await d.act("switch");
    s = await d.snap();
    t.eq([s.prompt, s.s4line], RAILS_ADVICE.map(L), "switch on: the rails chip and line");
    const told = [];
    for (const [i, [leg, action, to]] of moves.entries()) {
      await d.menu(leg, action);
      await d.hole(to);
      s = await d.snap();
      told.push([to, s.prompt, s.s4line]);
      t.eq([s.cutoffMark, s.benchState === "cutoff"], [false, false], `${leg} carried to ${to} with the switch on: no cutoff`);
      if (i === moves.length - 1 && tag !== "swapped") t.eq([s.ledLit, s.primary.ready], ["true", true], "the whole loop on the battery rails: lit, Continue open");
    }
    if (tag === "swapped") t.eq([s.ledLit, s.s4line], ["false", L("l4.s4.wrongReversedLed")], "carried over swapped: dark and safe, the reversed LED line");
    t.note("chip and line after each move", told);
  });
}
for (const [tag, led, jumper] of [["astra", ["b3", "x5"], ["c3", "x4"]], ["darren", ["c3", "x5"], ["e3", "x6"]]]) {
  gate(`s4-return-already-made-${tag}`, { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
    await d.skipTo("s4");
    await d.s4Demo();
    await d.place("led", ...led);
    await d.place("jumper1", ...jumper);
    let s = await d.snap();
    t.eq([s.sw.on, s.prompt], [false, L("l4.s4.promptCloseLoop")], "switch off: no return is asked for, the LED already reaches minus");
    await d.act("switch");
    s = await d.snap();
    t.eq([s.prompt, s.s4line, s.benchState], [L("l4.s4.promptCloseLoop"), L("l4.s4.wrongLedJumperBypass"), "dark"], "switch on: the close-the-loop chip with the bypass line");
    t.lacks(s.rail, [L("l4.s4.promptJumper")], "the minus-return chip is not shown");
    await shot("advice");
    await d.menu(jumper[0], "remove");
    s = await d.snap();
    t.eq([s.ledLit, s.cutoffMark, s.primary.ready], ["true", false, true], "the jumper lifted: lit");
  });
}
// The bypass on the guided order (the return still missing) keeps the return chip.
gate("s4-return-bypass-genuine", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.place("led", "c3", "c5");
  await d.place("jumper1", "d3", "d5");
  await d.act("switch");
  let s = await d.snap();
  t.eq([s.prompt, s.s4line], [L("l4.s4.promptJumper"), L("l4.s4.wrongLedJumperBypass")], "jumper d3-d5 across the LED: the return chip and the bypass line");
  await d.menu("d3", "move-a");
  s = await d.snap();
  t.eq(s.cues, ["LM"], "its row 3 end lifted, the other on the shorter leg's strip: the minus rail is marked");
  await d.hole("x3");
  s = await d.snap();
  t.eq([s.ledLit, s.cutoffMark], ["true", false], "seated there: lit");
});
// The row line needs a real return jumper and an LED clear of the rails; real row errors keep it in both move orders.
gate("s4-row-line-needs-return", { query: "?review=1", reduced: true }, async ({ t, d }) => {
  await s4Bare(d);
  await d.place("resistor", "w1", "a3");
  await d.place("led", "x1", "a4");
  await d.place("jumper1", "w2", "y1");
  await d.act("switch");
  let s = await d.snap();
  t.eq([s.prompt, s.s4line, s.cutoffMark], [L("l4.s4.promptKeepResistor"), L("l4.s4.wrongResistorUnseated"), false], "Darren: LED longer leg in the minus rail, jumper from plus: the resistor chip and line agree, no row line");
  await d.menu("w2", "remove");
  await d.menu("x1", "remove");
  await d.place("led", "c3", "c5");
  for (const [a, b] of [["e7", "f7"], ["w7", "e7"], ["b3", "e7"]]) {
    await d.place("jumper1", a, b);
    s = await d.snap();
    t.eq([`${a}-${b}`, s.s4line, s.cutoffMark], [`${a}-${b}`, L("l4.s4.wrongOpenLoop"), false], `LED c3-c5, jumper ${a}-${b} (no end in the minus rail): the open-loop line, not the row line`);
    await d.menu(b, "remove");
  }
});
for (const order of ["led-first", "jumper-first"]) {
  gate(`s4-row-line-real-${order}`, { query: "?review=1", reduced: true }, async ({ t, d }) => {
    await d.skipTo("s4");
    await d.s4Demo();
    await d.place("led", "c4", "c5");
    await d.place("jumper1", "x7", "e7");
    await d.act("switch");
    let s = await d.snap();
    t.eq([s.prompt, s.s4line], [L("l4.s4.promptConnectResistorStrip"), L("l4.s4.wrongRowMismatch")], "LED c4-c5, jumper x7-e7: a real return and two row errors get the row line");
    const moves = [async () => { await d.menu("c4", "move-a"); await d.hole("d3"); }, async () => { await d.menu("e7", "move-b"); await d.hole("d5"); }];
    if (order === "jumper-first") moves.reverse();
    await moves[0]();
    s = await d.snap();
    t.eq([s.cutoffMark, s.ledLit], [false, "false"], "the first of the line's two moves: no cutoff, not lit yet");
    await moves[1]();
    s = await d.snap();
    t.eq([s.ledLit, s.cutoffMark, s.primary.ready], ["true", false, true], "the second: lit");
  });
}
// The rail name steps aside for a Screen 4 cue on its own pair.
gate("s4-rail-name-cue", { query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.place("led", "c3", "c5");
  let s = await d.snap();
  t.ok(!!s.railNames.left && !!s.railNames.right, "at rest both rail pairs are named", JSON.stringify(s.railNames));
  await d.poke('.l4-tray[data-part="jumper1"]');
  s = await d.snap();
  t.eq([s.cues, !!s.railNames.left], [["L5"], true], "the row cue leaves the battery rails' name in place");
  await d.hole("e5");
  s = await d.snap();
  t.eq([s.cues, !!s.railNames.left, !!s.railNames.right], [["LM"], false, true], "the minus rail cue: the left pair's name steps aside, the right pair's stays");
  const overlap = await page.evaluate(() => {
    const hit = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const cue = document.querySelector('[data-cue="LM"]').getBoundingClientRect();
    return [...document.querySelectorAll("[data-rail-name]")].filter((e) => hit(e.getBoundingClientRect(), cue)).map((e) => e.dataset.railName);
  });
  t.eq(overlap, [], "no rail name touches the cue outline");
  await railCueChecks(t, page, '[data-cue="LM"]', "the minus rail cue");
  await shot("minus-cue");
  await d.hole("x5");
  s = await d.snap();
  t.eq([s.cues, !!s.railNames.left], [[], true], "the jumper seated: the name is back");
});
// A rail of the other pair fed through the resistor (Leo e6394, F5): named, a solid stripe in no side's colour, no disc.
const RES_FED = [["s4", 7, {}], ["standard", 4, {}], ["rightPower", 1, {}], ["covered", 7, {}], ["standard-forced-dark", 4, { forced: true, scheme: "dark" }], ["covered-forced-light", 7, { forced: true, scheme: "light" }], ["standard-1024x768", 4, { width: 1024, height: 768 }], ["rightPower-1440x900", 1, { width: 1440, height: 900 }]];
for (const [tag, seed, extra] of RES_FED) {
  gate(`rail-resistor-fed-${tag}`, { query: "?review=1", reduced: true, seed, ...extra }, async ({ t, d, page, shot }) => {
    const setup = tag.split("-")[0];
    if (setup === "s4") await s4Bare(d);
    else await d.skipTo("s5");
    const b = setup === "s4" ? { variant: "s4" } : await d.board();
    if (setup !== "s4") t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    const at = (h) => `${setup === "rightPower" ? MIRROR_COL[h[0]] : h[0]}${Number(h.slice(1)) + (setup === "covered" ? 2 : 0)}`;
    const far = setup === "rightPower" ? "LP" : "RP";
    const farMinus = setup === "rightPower" ? "LM" : "RM";
    const side = setup === "rightPower" ? "left" : "right";
    const fed = await liveDuring(page, d, () => d.place("resistor", at("w5"), at("y5")));
    let r = await railProbe(page);
    t.eq([r.rails[far].powered, r.rails[far].feed, r.rails[far].carries, r.rails[far].dashed, r.rails[far].width], ["true", "resistor", null, false, 3], "the far plus rail is fed through the resistor: a solid light stripe that claims neither side");
    t.eq([r.rails[farMinus].powered, r.rails[farMinus].feed, r.rails[farMinus].dashed], ["false", "none", true], "the far minus rail stays unfed and dashed");
    const strokes = [r.rails[far].stroke, r.rails.LP.stroke === r.rails[far].stroke ? null : "p", r.rails[farMinus].stroke === r.rails[far].stroke ? null : "m"];
    if (!extra.forced) t.ok(r.rails[far].stroke !== r.rails[setup === "rightPower" ? "RP" : "LP"].stroke && r.rails[far].stroke !== r.rails[setup === "rightPower" ? "RM" : "LM"].stroke && r.rails[far].stroke !== r.rails[farMinus].stroke, "its stripe is in neither battery side's colour nor the idle colour", JSON.stringify(strokes));
    t.eq((await carryProbe(page))[far], null, "no sign disc: it carries neither side outright");
    t.eq([r.names[side]?.text, r.names[side]?.bridged, r.aria], [L("l4.canvas.railResistorFed"), "0", L("l4.canvas.railResistorFedAria")], "the pair's name and the power chip's screen-reader line say it is fed through the resistor");
    t.eq(fed.live.split(L("l4.canvas.railResistorFedAria")).length - 1, 1, "said once when the resistor is seated");
    if (extra.forced) t.eq(await nameInk(page, side), { kind: "resistorFed", gray: false, ink: true }, "forced colours: the resistor-fed pair's name is in CanvasText, not GrayText (Neon e6465)");
    let s = await d.snap();
    t.has(s.stageLabel, L("l4.canvas.railResistorFedAria").replace(/\.$/, ""), "the stage label carries it");
    const names = await railNameProbe(page);
    t.none(names.filter((n) => n.hits.length > 0).map((n) => `${n.side} over ${n.hits}`), "the rail names sit clear of every part");
    await shot("fed");
    // Lifting the resistor: unpowered again, said once. A jumper bridge takes the name over.
    const gone = await liveDuring(page, d, () => d.menu(at("w5"), "remove"));
    r = await railProbe(page);
    t.eq([r.rails[far].powered, r.rails[far].feed, r.rails[far].dashed, r.names[side]?.text, r.aria], ["false", "none", true, L("l4.canvas.railUnpowered"), null], "resistor lifted: the rail is unfed and dashed again, the pair unpowered");
    t.eq(gone.live.split(L("l4.canvas.railUnpoweredLive")).length - 1, 1, "unpowered again is said once");
    if (extra.forced) t.eq(await nameInk(page, side), { kind: "none", gray: true, ink: false }, "forced colours: only the unpowered pair's name is in GrayText");
    await d.place("resistor", at("w5"), at("y5"));
    const bridged = await liveDuring(page, d, () => d.place("jumper1", at("x8"), at("z8")));
    r = await railProbe(page);
    const BOTH = `${L("l4.canvas.railOneBridgedAria")} ${L("l4.canvas.railResistorFedAria")}`;
    t.eq([r.rails[far].feed, r.rails[far].powered, r.rails[far].dashed, r.rails[far].width, r.rails[farMinus].feed, r.names[side]?.text, r.aria], ["resistor", "true", false, 3, "jumper", L("l4.canvas.railOneBridged"), BOTH], "a jumper bridge beside it: the resistor rail keeps its solid stripe, the pair is named for the bridge, and the chip says both (ninth repair)");
    t.has(bridged.live, BOTH, "and the bridge is said with the resistor rail");
    if (extra.forced) t.eq(await nameInk(page, side), { kind: "one", gray: false, ink: true }, "forced colours: the bridged pair's name is in CanvasText, not GrayText");
    const back = await liveDuring(page, d, () => d.menu(at("x8"), "remove"));
    t.eq(back.live.split(L("l4.canvas.railResistorFedAria")).length - 1, 1, "the bridge lifted: fed through the resistor again, said once");
    // The beacon lights through that rail, and the name stays true while it does.
    await d.place("led", at("y7"), at("x7"));
    await d.setSwitch(true);
    s = await d.snap();
    t.eq([s.ledLit, s.cutoffMark], ["true", false], "an LED from that rail to battery minus lights: the rail was never unpowered");
    r = await railProbe(page);
    t.eq([r.rails[far].feed, r.rails[far].dashed, r.aria], ["resistor", false, L("l4.canvas.railResistorFedAria")], "lit: still fed through the resistor");
    await shot("lit");
  });
}
// ── Ninth repair (e6454 Astra, e6461 and e6468 Leo, e6464 Darren, e6465 Neon) ────────────────────────────────────────
/** A rail pair's printed name: its kind, and whether its ink is the system's GrayText or CanvasText (forced colours). */
function nameInk(page, side) {
  return page.evaluate((side) => {
    const el = document.querySelector(`[data-rail-name="${side}"]`);
    if (!el) return null;
    const system = (colour) => {
      const d = document.createElement("div");
      d.style.color = colour;
      document.body.appendChild(d);
      const v = getComputedStyle(d).color;
      d.remove();
      return v;
    };
    const fill = getComputedStyle(el).fill;
    return { kind: el.dataset.railsKind ?? null, gray: fill === system("GrayText"), ink: fill === system("CanvasText") };
  }, side);
}
/** Every rail cue outline matching the selector, stroke included, stays at least 1 board px clear of every lead
 * ferrule and every rail stripe (their strokes included too). */
async function railCueChecks(t, page, selector, where) {
  const found = await page.evaluate((selector) => {
    const scale = document.querySelector('[data-surface="board"]').getBoundingClientRect().width / 655.5;
    const gap = (a, b) => Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom) / scale;
    const out = [];
    for (const cue of document.querySelectorAll(selector)) {
      const c = cue.getBoundingClientRect();
      for (const el of document.querySelectorAll(".l4-ferrule, [data-rail] .l4-rail-stripe")) out.push({ with: el.dataset.ferrule ? `ferrule ${el.dataset.ferrule}` : `stripe ${el.parentElement.dataset.rail}`, gap: Math.round(gap(c, el.getBoundingClientRect()) * 100) / 100 });
    }
    return { cues: document.querySelectorAll(selector).length, ferrules: document.querySelectorAll(".l4-ferrule").length, out };
  }, selector);
  t.ok(found.cues > 0 && found.ferrules === 2, `${where}: outlines and both ferrules are drawn`, JSON.stringify([found.cues, found.ferrules]));
  const close = found.out.filter((o) => o.gap < 0.95);
  t.eq(close, [], `${where}: at least 1 px clear of both lead ferrules and every rail stripe, strokes included`);
  t.note(`${where}: nearest`, found.out.sort((a, b) => a.gap - b.gap).slice(0, 3));
}
// A rail cue on Screen 4 in forced colours and in the stacked layout, and a cue on a far rail (no ferrule there).
for (const [tag, extra] of [["forced-dark", { forced: true, scheme: "dark" }], ["forced-light", { forced: true, scheme: "light" }], ["1024x768", { width: 1024, height: 768 }], ["1280x720", { width: 1280, height: 720 }]]) {
  gate(`s4-rail-cue-clearance-${tag}`, { query: "?review=1", reduced: true, ...extra }, async ({ t, d, page, shot }) => {
    await d.skipTo("s4");
    await d.s4Demo();
    await d.place("led", "c3", "c5");
    await d.poke('.l4-tray[data-part="jumper1"]');
    await d.hole("e5");
    const s = await d.snap();
    t.eq(s.cues, ["LM"], "LED c3-c5, the jumper's first end in e5: the minus rail is marked");
    await railCueChecks(t, page, '[data-cue="LM"]', "the minus rail cue");
    await shot("minus-cue");
  });
}
// Mixed feeds (Astra, Leo, Darren): one far rail bridged by a jumper, the other fed through the resistor, in both
// directions. Each rail keeps its own stripe, the pair keeps the bridge's name, and the beacon lights through them.
const MIXED = [["s4", 7, {}], ["standard", 4, {}], ["rightPower", 1, {}], ["covered", 7, {}], ["standard-forced-dark", 4, { forced: true, scheme: "dark" }], ["s4-forced-light", 7, { forced: true, scheme: "light" }], ["standard-1024x768", 4, { width: 1024, height: 768 }]];
for (const [tag, seed, extra] of MIXED) for (const way of ["resistor-plus", "resistor-minus"]) {
  gate(`rail-mixed-feeds-${way}-${tag}`, { query: "?review=1", reduced: true, seed, ...extra }, async ({ t, d, page, shot }) => {
    const setup = tag.split("-")[0];
    if (setup === "s4") await s4Bare(d);
    else await d.skipTo("s5");
    if (setup !== "s4") t.eq((await d.board()).variant, setup, `this seed deals the ${setup} setup`);
    const at = (h) => `${setup === "rightPower" ? MIRROR_COL[h[0]] : h[0]}${Number(h.slice(1)) + (setup === "covered" ? 2 : 0)}`;
    const farPlus = setup === "rightPower" ? "LP" : "RP";
    const farMinus = setup === "rightPower" ? "LM" : "RM";
    const side = setup === "rightPower" ? "left" : "right";
    const BOTH = `${L("l4.canvas.railOneBridgedAria")} ${L("l4.canvas.railResistorFedAria")}`;
    const rail = (r, id) => [r.rails[id].feed, r.rails[id].powered, r.rails[id].dashed, r.rails[id].width];
    let r;
    if (way === "resistor-plus") {
    // Direction one: the far plus rail through the resistor, then the far minus rail bridged to battery minus.
    await d.place("resistor", at("w3"), at("y3"));
    r = await railProbe(page);
    t.eq(rail(r, farPlus), ["resistor", "true", false, 3], "resistor from battery plus to the far plus rail: a solid stripe");
    const bridged = await liveDuring(page, d, () => d.place("jumper1", at("x3"), at("z3")));
    r = await railProbe(page);
    t.eq([rail(r, farPlus), rail(r, farMinus), r.rails[farMinus].carries], [["resistor", "true", false, 3], ["jumper", "true", false, 3], "minus"], "a jumper bridges the far minus rail: the resistor rail keeps its solid stripe beside it (Darren 27b)");
    t.eq([r.names[side]?.text, r.aria], [L("l4.canvas.railOneBridged"), BOTH], "the pair keeps the bridge's name; the chip's screen-reader line says both rails");
    t.eq(bridged.live.split(BOTH).length - 1, 1, "said once");
    t.eq((await carryProbe(page))[farPlus], null, "no sign disc on the resistor rail");
    if (extra.forced) t.eq(await nameInk(page, side), { kind: "one", gray: false, ink: true }, "forced colours: the pair's name is in CanvasText");
    await d.place("led", at("y6"), at("z6"));
    await d.setSwitch(true);
    const s = await d.snap();
    r = await railProbe(page);
    t.eq([s.ledLit, s.cutoffMark, rail(r, farPlus), rail(r, farMinus)], ["true", false, ["resistor", "true", false, 3], ["jumper", "true", false, 3]], "LED across the far pair, switch on: lit, and neither rail it runs through is drawn unpowered");
    await shot("lit-resistor-plus");
    return;
    }
    // Direction two: the far plus rail bridged to battery plus, the far minus rail through the resistor.
    await d.place("jumper1", at("w7"), at("y7"));
    const fed = await liveDuring(page, d, () => d.place("resistor", at("x5"), at("z5")));
    r = await railProbe(page);
    // With both parts across the pair's corridor the covered board has no clear stretch for the name: it is left out.
    t.eq([rail(r, farPlus), r.rails[farPlus].carries, rail(r, farMinus), r.names[side]?.text ?? L("l4.canvas.railOneBridged"), r.aria], [["jumper", "true", false, 3], "plus", ["resistor", "true", false, 3], L("l4.canvas.railOneBridged"), BOTH], "the other way round: the bridged plus rail and the resistor-fed minus rail each keep their own stripe");
    t.eq([fed.live.split(L("l4.canvas.railResistorFedAria")).length - 1, fed.live.includes(L("l4.canvas.railOneBridgedAria"))], [1, false], "under the standing bridge only the resistor rail is said, once");
    await d.place("led", at("y6"), at("z6"));
    await d.setSwitch(true);
    const s = await d.snap();
    r = await railProbe(page);
    t.eq([s.ledLit, s.cutoffMark, rail(r, farPlus), rail(r, farMinus)], ["true", false, ["jumper", "true", false, 3], ["resistor", "true", false, 3]], "lit through both, each rail drawn fed");
    if (extra.forced) t.eq(await nameInk(page, side), { kind: "one", gray: false, ink: true }, "forced colours: the pair's name is in CanvasText");
    await shot("lit-resistor-minus");
  });
}
// The same on a scored board: Leo's Screen 5 repro lights for +30 with the resistor rail drawn fed.
gate("s5-mixed-feeds-plus30", { reduced: true, seed: 4, timeout: 300000 }, async ({ t, d, page, shot }) => {
  await d.toS5();
  t.eq((await d.board()).variant, "standard", "this seed deals the standard setup");
  await d.place("jumper1", "x7", "z7");
  await d.place("resistor", "w5", "y5");
  await d.place("led", "y7", "z8");
  let r = await railProbe(page);
  t.eq([r.rails.RP.feed, r.rails.RP.dashed, r.rails.RM.feed], ["resistor", false, "jumper"], "jumper x7-z7, resistor w5-y5, LED y7-z8: the far plus rail is fed through the resistor");
  await d.setSwitch(true);
  const s = await d.snap();
  r = await railProbe(page);
  t.eq([s.ledLit, s.cutoffMark, r.rails.RP.feed, r.rails.RP.powered, r.rails.RP.dashed], ["true", false, "resistor", "true", false], "switch on: lit, the rail still solid");
  t.has(s.rail, L("l4.s5.xpUnaided"), "+30 unaided");
  await shot("plus30");
});
// A rail short hiding a bare LED (Astra P3, Leo e6468): the chip promises no reset; with the short lifted the cutoff
// stays for the unprotected LED, with the resistor chip and line.
gate("s4-short-masks-bare-led", { query: "?review=1", reduced: true }, async ({ t, d, shot }) => {
  await d.skipTo("s4");
  await d.s4Demo();
  await d.place("led", "w6", "x6");
  await d.place("jumper1", "w7", "x7");
  await d.act("switch");
  let s = await d.snap();
  t.eq([s.benchState, s.cutoffMark, s.prompt, s.s4line], ["cutoff", true, L("l4.s4.promptRemoveShort"), L("l4.s4.wrongShort")], "starter resistor, LED w6-x6, jumper w7-x7, switch on: the cutoff, with the short's chip and line");
  t.ok(!/reset/i.test(s.prompt + s.s4line), "neither promises that the cutoff resets", s.prompt);
  await shot("short");
  await d.menu("w7", "remove");
  s = await d.snap();
  t.eq([s.benchState, s.cutoffMark, s.prompt, s.s4line], ["cutoff", true, L("l4.s4.promptKeepResistor"), L("l4.s4.wrongUnprotected")], "the short lifted: the cutoff stays for the LED straight across the rails, now with the resistor chip and line");
  await shot("short-lifted");
});

// An unsafe far transfer on Screen 5 gets the open line with nothing marked (Leo e6394).
for (const [setup, seed] of SETUPS) {
  gate(`s5-far-jumper-open-${setup}`, { query: "?review=1", reduced: true, seed }, async ({ t, d, shot }) => {
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    const at = (h) => `${setup === "rightPower" ? MIRROR_COL[h[0]] : h[0]}${Number(h.slice(1)) + (setup === "covered" ? 1 : 0)}`;
    await d.act("hint");
    await d.act("hint");
    await d.place("resistor", at("y6"), at("z6"));
    await d.place("led", at("w7"), at("a7"));
    await d.place("jumper1", at("z8"), at("b7"));
    await d.setSwitch(true);
    let s = await d.snap();
    t.eq([s.hint?.text, s.hintAbout, s.hintCues, s.benchState, s.cutoffMark], [L("l4.s5.hint2Open"), "open", [], "dark", false], "resistor across the far rails, LED from battery plus, jumper to the far minus rail: the open line, nothing marked");
    t.lacks(s.rail + s.live, [L("l4.s5.hint2UnpoweredRails")], "it is not called a loop on the unpowered rails");
    await shot("hint-2");
    await d.menu(at("z8"), "move-a");
    await d.hole(at("x8"));
    s = await d.snap();
    t.eq([s.cutoffMark, s.observation?.text ?? s.rail.includes(L("l4.s5.rejectUnprotected"))], [true, s.observation?.text ?? true], "the jumper's far end moved to battery minus trips the cutoff: that is why the rails line is withheld");
    t.has(s.rail, L("l4.s5.rejectUnprotected"), "the cutoff names the unprotected LED");
  });
}
// Neon e6395: every dealt setup is said once with the deal (covered rows, which rails hold the battery).
for (const [first, seed] of SETUPS) {
  gate(`s5-deal-setup-live-${first}`, { reduced: true, seed, timeout: 300000 }, async ({ t, d, page }) => {
    await d.toS5();
    const seenKinds = new Set();
    for (let i = 0; i < 5; i += 1) {
      await d.act("hint");
      await d.solve();
      let s = await d.snap();
      const fresh = s.deal === L("l4.s5.tryFreshBtn");
      t.ok(s.deal === L("l4.s5.tryFreshBtn") || s.deal === L("l4.s5.practiceAnotherBtn"), `deal ${i + 1}: a next-board button is offered`, String(s.deal));
      const dealt = await liveDuring(page, d, () => d.act("deal"));
      const b = await d.board();
      s = await d.snap();
      const said = Object.entries(SETUP_ARIA).filter(([, line]) => dealt.live.includes(line)).map(([k]) => k);
      // The clip line contains no other setup line and vice versa, so exactly one key matches.
      t.eq([said, dealt.live.split(SETUP_ARIA[b.variant]).length - 1, dealt.live.endsWith(SETUP_ARIA[b.variant])], [[b.variant], 1, true], `deal ${i + 1} (${fresh ? "fresh" : "practice"}, ${b.variant}): the announcement ends with this setup's line, once`);
      t.has(dealt.live, L("l4.s5.neutralInitial"), `deal ${i + 1}: the usual entry words are still said`);
      t.eq([s.stageLabel?.includes(SETUP_ARIA[b.variant].replace(/\.$/, "")), s.clip, s.power], [true, b.variant === "covered", b.variant === "rightPower" ? "RP" : "LP"], `deal ${i + 1}: the stage label and the bench agree with what was said`);
      seenKinds.add(`${fresh ? "fresh" : "practice"}:${b.variant}`);
    }
    t.note("deals", [...seenKinds]);
    t.ok([...seenKinds].some((k) => k.startsWith("fresh:")) && [...seenKinds].some((k) => k.startsWith("practice:")), "fresh and practice deals were both made", [...seenKinds].join(" "));
  });
}
// Neon e6395: the Sound button is a plain button whose name is its action; it claims no pressed state either way.
gate("sound-button-states", { reduced: true }, async ({ t, d, page }) => {
  const probe = async () => {
    const dom = await page.evaluate(() => {
      const b = document.querySelector(".sio-icon-btn");
      return { label: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed"), sound: b.dataset.sound, glyph: b.textContent.trim(), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height };
    });
    const cdp = await page.context().newCDPSession(page);
    const { nodes } = await cdp.send("Accessibility.getFullAXTree");
    await cdp.detach();
    const ax = nodes.filter((n) => n.role?.value === "button" && [L("l4.runner.soundOnAria"), L("l4.runner.soundOffAria")].includes(n.name?.value));
    return { dom, ax: ax.map((n) => ({ name: n.name.value, pressed: n.properties?.find((p) => p.name === "pressed")?.value?.value ?? null })) };
  };
  const stored = await storageSnapshot(page);
  let p = await probe();
  t.eq([p.dom.label, p.dom.pressed, p.dom.sound, p.dom.glyph], [L("l4.runner.soundOffAria"), null, "on", "🔊"], "sound on: the button is named for its action, Turn sound off, with no aria-pressed");
  t.eq(p.ax, [{ name: L("l4.runner.soundOffAria"), pressed: null }], "sound on: one button in the accessibility tree, no pressed state");
  t.ok(p.dom.w >= CONTROL_MIN && p.dom.h >= CONTROL_MIN, "the button is a full-size target", `${p.dom.w}x${p.dom.h}`);
  await d.poke(".sio-icon-btn");
  p = await probe();
  t.eq([p.dom.label, p.dom.pressed, p.dom.sound, p.dom.glyph], [L("l4.runner.soundOnAria"), null, "off", "🔇"], "sound off: named Turn sound on, with no aria-pressed");
  t.eq(p.ax, [{ name: L("l4.runner.soundOnAria"), pressed: null }], "sound off: one button in the accessibility tree, no pressed state");
  // Keyboard: Enter on the focused button turns sound back on.
  await page.focus(".sio-icon-btn");
  await page.keyboard.press("Enter");
  await d.settle();
  p = await probe();
  t.eq([p.dom.label, p.dom.pressed, p.dom.sound], [L("l4.runner.soundOffAria"), null, "on"], "Enter turns sound back on: Turn sound off again, still no aria-pressed");
  // The shared Sound preference is kept in local storage by the app shell (not by this lesson). It is recorded here
  // and put back, so the gate's own storage check still covers everything else.
  const after = await storageSnapshot(page);
  t.note("soundPreferenceStored", after === stored ? "nothing" : await page.evaluate((before) => JSON.stringify(Object.entries(localStorage).filter(([k, v]) => !JSON.parse(before)[0].some(([k0, v0]) => k0 === k && v0 === v))), stored));
  await page.evaluate((before) => {
    const [local] = JSON.parse(before);
    localStorage.clear();
    for (const [k, v] of local) localStorage.setItem(k, v);
  }, stored);
});
// Darren: hover styles only where a fine pointer can hover.
gate("hover-fine-pointer-only", { reduced: true }, async ({ t, d, page }) => {
  const rules = await page.evaluate(() => {
    const out = [];
    const walk = (list, media) => {
      for (const rule of list) {
        if (rule.cssRules && rule.conditionText !== undefined) walk(rule.cssRules, [...media, rule.conditionText]);
        else if (rule.selectorText && /\.l4-[\w-]*[^,{]*:hover/.test(rule.selectorText)) out.push({ selector: rule.selectorText, media, sets: [...rule.style].join(",") });
      }
    };
    for (const sheet of document.styleSheets) {
      try {
        walk(sheet.cssRules, []);
      } catch {
        /* a sheet the page cannot read holds none of the lesson's rules */
      }
    }
    return out;
  });
  t.ok(rules.length >= 3, "the lesson's hover rules were found", String(rules.length));
  // The one rule left outside only clears the hole's hover fill in forced colours: it adds no hover style.
  const loose = rules.filter((r) => !r.media.some((m) => /hover:\s*hover/.test(m) && /pointer:\s*fine/.test(m)) && !(r.media.some((m) => /forced-colors/.test(m)) && r.sets.split(",").every((prop) => prop.startsWith("background"))));
  t.none(loose.map((r) => `${r.selector} @ ${r.media.join(" & ") || "no media"}`), "every hover style sits inside (hover: hover) and (pointer: fine)");
  const fine = await page.evaluate(() => matchMedia("(hover: hover) and (pointer: fine)").matches);
  const box = await page.locator('[data-hole="c4"]').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await d.settle(80);
  const bg = await page.evaluate(() => getComputedStyle(document.querySelector('[data-hole="c4"]')).backgroundColor);
  t.eq([fine, bg !== "rgba(0, 0, 0, 0)"], [true, true], "with a mouse the hovered hole still shows its tint");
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
console.log(`Build a Beacon gates: ${selected.length} gates, ${JOBS} at a time, host ${HOST}, copy SHA ${COPY_SHA} (${COPY_KEYS} keys)`);
await Promise.all(
  Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
    while (queue.length) {
      const g = queue.shift();
      const r = await runGate(browser, g);
      results.push(r);
      console.log(`${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(30)} ${String(r.passes).padStart(3)} pass ${String(r.fails).padStart(2)} fail ${r.secs.toFixed(1).padStart(6)} s`);
      for (const line of r.failed) console.log(`     ${line.slice(0, 520)}`);
    }
  }),
);
await browser.close();
results.sort((a, b) => selected.findIndex((g) => g.name === a.name) - selected.findIndex((g) => g.name === b.name));
const total = results.reduce((n, r) => n + r.passes, 0);
const failed = results.reduce((n, r) => n + r.fails, 0);
const summary = [
  `Build a Beacon gates ${new Date().toISOString()} host ${HOST} copy SHA ${COPY_SHA} (${COPY_KEYS} keys)`,
  ...results.map((r) => `${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(30)} ${r.passes} pass ${r.fails} fail ${r.secs} s`),
  `${failed ? "FAILED" : "ALL PASS"}: ${results.length} gates, ${total} checks passed, ${failed} failed, ${((Date.now() - started) / 1000).toFixed(0)} s`,
].join("\n");
writeFileSync(join(OUT, "summary.txt"), `${summary}\n`);
writeFileSync(join(OUT, "summary.json"), `${JSON.stringify({ host: HOST, copySha: COPY_SHA, copyKeys: COPY_KEYS, results }, null, 2)}\n`);
console.log(summary.split("\n").at(-1));
process.exit(failed ? 1 : 0);
