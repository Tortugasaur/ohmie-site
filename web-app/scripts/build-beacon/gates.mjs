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
if (COPY_KEYS !== 268) throw new Error(`contract.ts parse found ${COPY_KEYS} keys, expected 268`);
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
        hintCues: all(".l4-hintcue, [data-hint-cue]").map((e) => (e.dataset.hintCue === "true" ? e.dataset.action || e.dataset.part : `${e.dataset.hintCue}:${e.closest("[data-seated]")?.dataset.seated ?? ""}`)).sort(),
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
    if (box && box.y + box.height > page.viewportSize().height) {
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
  t.eq(s.railNames, { left: named.left, right: named.right }, `${where}: each rail pair is named on the board, powered or unpowered`);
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
  t.eq([s.prompt, s.profSteps], [L("l4.s4.promptConnectResistorStrip"), ["done", "done", "current"]], "a reversed LED is across two strips but closes no loop: the prompt asks for the longer leg on the resistor's strip");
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
  t.eq([s.hint, s.hintBtn], [{ level: "2", text: L("l4.s5.hint2Switch") }, null], "More help gives hint 2 for the board as it stands (switch off) and the button goes");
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
  t.eq(s.seatedSlots, { resistor: { text: fill(L("l4.part.dockSeatedChip"), { part: L("l4.canvas.seriesResistor"), hole1: "+3", hole2: "a3" }), name: fill(L("l4.part.seatedSummary"), { part: L("l4.canvas.seriesResistor"), leg1: L("l4.part.resistorEnd1"), hole1: fill(L("l4.canvas.holeRailLeftPlus"), { row: "3" }), leg2: L("l4.part.resistorEnd2"), hole2: "a3" }), open: "false" } }, "the seated resistor keeps its dock slot, with where it sits");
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
  t.eq([s.profSteps, s.seatedSlots.resistor.text], [["done", "current", "todo"], fill(L("l4.part.dockSeatedChip"), { part: L("l4.canvas.seriesResistor"), hole1: "a3", hole2: "+3" })], "the resistor reseated a3 then +3 ticks step 1 again");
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
  t.eq([s.hint.text, s.hintAbout, s.hintCues], [L("l4.s5.hint2Switch"), "switch", ["switch"]], "More help on an empty board with the switch off: the switch, and only the switch, is marked");
  for (const [name, build, about, key, cues, named] of HINT_CASES) {
    // Built with the switch off, the switch still comes first.
    await d.setSwitch(false);
    if ((await d.snap()).seated.length) await d.act("reset-board");
    for (const [part, h1, h2] of build(b)) await d.place(part, h1, h2);
    s = await d.snap();
    t.eq([s.hint.text, s.hintCues], [L("l4.s5.hint2Switch"), ["switch"]], `${name}, switch off: the switch comes first`);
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

// Stacked dock: a seated slot's text keeps clear of its border.
for (const mode of DEPTH_MODES) {
  gate(`stacked-slots-1024x768-${mode.tag}`, { width: 1024, height: 768, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true }, async ({ t, d, page, shot }) => {
    await d.skipTo("s5");
    const b = await d.board();
    t.eq((await d.snap()).layout, "stacked", "1024x768 is the stacked layout");
    await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
    await d.place("led", `${b.g[1]}${b.r[0]}`, `${b.g[1]}${b.r[2]}`);
    await d.place("jumper1", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`);
    await d.place("jumper2", `${b.g[3]}${b.r[3]}`, `${b.far[1]}${b.r[4]}`);
    await d.place("jumper3", `${b.far[2]}${b.r[3]}`, `${b.far[3]}${b.r[4]}`);
    const slots = await page.evaluate(() =>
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
        return { part: slot.dataset.part, gap: Number(gap.toFixed(2)), w: sb.width, h: sb.height, fits: slot.scrollHeight <= slot.clientHeight + 1 && slot.scrollWidth <= slot.clientWidth + 1 };
      }),
    );
    t.eq(slots.length, 5, "five seated slots");
    for (const slot of slots) t.ok(slot.gap >= 2 && slot.fits, `${slot.part}: the seated slot's text sits at least 2 px inside its border`, JSON.stringify(slot));
    t.note("slots", slots);
    if (mode.forced) t.note("contrast", await contrastChecks(t, page, "all parts seated"));
    await shot("seated-slots");
  });
}

// A rail pair's name keeps clear of parts that cross its rails: it moves along the pair to a clear stretch. With no
// clear stretch it stays home, painted over the parts on its halo.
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
        if (l.clear === "true") {
          t.eq(l.hits, [], `${where}: ${l.side} rail name's box meets no seated part`);
          t.ok(l.ink >= was.ink * 0.9 && l.ink <= was.ink * 1.15, `${where}: ${l.side} rail name is drawn whole on its clear stretch`, `${l.ink} label-coloured pixels, ${was.ink} on the empty board`);
        } else {
          t.ok(!shifted, `${where}: with no clear stretch the ${l.side} rail name stays home`, JSON.stringify([was.box, l.box]));
          t.note(`${where} ${l.side} ink`, keptInk(t, was, l, `${where}: ${l.side} rail name, painted over the parts,`));
        }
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
    // Six open rows under the fort clip leave no stretch long enough between row 6 and row 9.
    t.eq(both.map((l) => l.clear).sort(), setup === "covered" ? ["false", "false"] : ["true", "true"], setup === "covered" ? "under the fort clip there is no clear stretch: the names stay home on their halo" : "both names sit on a clear stretch");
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

// Row numbers in the trench: painted after the parts on a halo, never hidden by a wire, none on covered rows.
for (const [mode, setup, seed, size] of [...DEPTH_MODES.flatMap((m) => [[m, "standard", 4], [m, "covered", 7]]), [DEPTH_MODES[0], "standard", 4, STACKED], [DEPTH_MODES[2], "covered", 7, STACKED]]) {
  gate(`row-numbers-over-wires-${setup}-${mode.tag}${size ? "-1024x768" : ""}`, { ...size, forced: !!mode.forced, scheme: mode.scheme ?? "light", query: "?review=1", reduced: true, seed }, async ({ t, d, page, shot }) => {
    if (size) t.eq((await d.snap()).layout, "stacked", "this window uses the stacked layout");
    await d.skipTo("s5");
    const b = await d.board();
    t.eq(b.variant, setup, `this seed deals the ${setup} setup`);
    const probe = async () => {
      const labels = await page.evaluate(() => {
        const parts = document.querySelector("[data-parts]");
        return [...document.querySelectorAll("[data-rownum]")].map((e) => {
          const r = e.getBoundingClientRect();
          return { row: Number(e.dataset.rownum), box: [Math.floor(r.x), Math.floor(r.y), Math.ceil(r.width), Math.ceil(r.height)], fill: getComputedStyle(e).fill, halo: parseFloat(getComputedStyle(e).strokeWidth), order: getComputedStyle(e).paintOrder, afterParts: !!(parts.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING) && !parts.contains(e) };
        });
      });
      const masks = await inkMasks(page, labels);
      return labels.map((l, i) => ({ ...l, mask: masks[i], ink: masks[i].reduce((n, v) => n + v, 0) }));
    };
    const open = setup === "covered" ? [5, 6, 7, 8, 9, 10] : [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    const before = await probe();
    t.eq(before.map((l) => l.row), open, setup === "covered" ? "rows 5 to 10 are numbered; the four rows under the fort clip have no number" : "all ten rows are numbered");
    t.ok(before.every((l) => l.afterParts && l.halo >= 3.5 && l.halo <= 4 && l.order.startsWith("stroke")), "every number is painted after the parts group, on a halo 3.5 to 4 px wide drawn under its glyph", JSON.stringify(before.map((l) => [l.row, l.afterParts, l.halo, l.order])));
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
    for (const l of after) {
      t.ok(l.afterParts, `row ${l.row}: its number is painted after the parts`);
      inks[l.row] = keptInk(t, before.find((x) => x.row === l.row), l, `row ${l.row}: the number, under a part or not,`);
    }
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
    return { n: await page.evaluate(() => window.__l4live), live: (await d.snap()).live };
  };
  const twice = async (where, fn, want) => {
    const first = await during(fn);
    const second = await during(fn);
    t.ok(first.n >= 1 && second.n >= 1, `${where}: the live region changes on the first and on the repeat`, JSON.stringify([first.n, second.n]));
    t.eq(second.live, first.live, `${where}: the repeat says the same words`);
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
  t.eq([(await d.snap()).cutawayPressed, on.live === off.live], ["false", true], "closing repeats the words (there is no canonical closed line); the button's pressed state tells which");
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
      // Over the trench the row number is painted on top of the LED's centre, so the core is measured only off the trench.
      if (name === "down the board") t.ok(core >= 3, `lit LED ${name}: the core's pixels have 3:1 against the body's pixels`, `${core.toFixed(2)}:1`);
      t.ok(thumb >= 3, `lit LED ${name}: the on switch's thumb still has 3:1 against its track`, `${thumb.toFixed(2)}:1`);
      measured[name] = { bar: Number(bar.toFixed(2)), core: Number(core.toFixed(2)), thumb: Number(thumb.toFixed(2)), pixels: { bar: px[0], body: px[1], thumb: px[4], track: px[5] } };
      await shot(`lit-led-${name.replace(/ /g, "-")}`);
    }
    t.note("measured", measured);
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
    t.eq(s.layout, opts.width < 1200 ? "stacked" : "landscape", "the stage layout follows the window");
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
    await powerChecks(t, page, d, "s4-handover", "left", opts.width < 1200 ? "stacked" : "landscape");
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
    await powerChecks(t, page, d, "s5-entry", b.variant === "rightPower" ? "right" : "left", opts.width < 1200 ? "stacked" : "landscape");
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
