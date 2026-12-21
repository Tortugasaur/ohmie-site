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
//   s4-*          no build before the worked example, a worked build that cannot be rushed, every guided wrong line
//                 (resistor in one strip, LED in one row, reversed LED, switch off, row mismatch, rail short,
//                 unprotected LED), Continue only on a lit protected beacon
//   s5-*          no cue on entry or while placing, every must-never case (switch off, short, unprotected, resistor
//                 bypassed two ways, LED in one strip, LED bypassed, open gap, reversed), either part order, no
//                 jumpers, across the trench, three jumpers, right rails, covered rows, unaided / assisted /
//                 practice / skipped outcomes, hint latch through reset, skip and Replay from start, exhausted
//                 setups, the optional fort-bump preview
//   tick-*, keys-*  two presses in one tick, double clicks, a solved bench that locks, grid keys and Escape
//   keyboard-run  the whole lesson with Tab, Space, Enter and arrows only
//   play-*        full playthroughs at 1280x640 (normal, reduced, forced, forced+reduced), 1024x768, 1280x800 and
//                 1440x900: rendered hole cells (44 px, tiled, no overlap, each one hit), control sizes and
//                 clearance, rail overflow on every screen and Screen 2 step, label sizes, canonical copy only, no
//                 voltage / resistance value / meter / schematic in DOM, SVG or accessible names, screenshots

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
if (COPY_KEYS !== 249) throw new Error(`contract.ts parse found ${COPY_KEYS} keys, expected 249`);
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
const CUE_SELECTORS = [".l4-cue", ".l4-copper", ".l4-zone", ".l4-tag", ".il-prof", ".l4-flash", ".l4-caption"];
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
const HINT2 = ["l4.s5.hint2Switch", "l4.s5.hint2Cutoff", "l4.s5.hint2Polarity", "l4.s5.hint2Open"].map(L);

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

async function openPage(browser, { width = 1280, height = 640, reduced = false, forced = false, query = "", seed = 7 }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? "reduce" : "no-preference",
    forcedColors: forced ? "active" : "none",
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
  const missing = new Set();
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on("response", (r) => {
    if (r.status() < 400 || new URL(r.url()).host !== HOST) return;
    const path = new URL(r.url()).pathname;
    // public/curriculum (sounds) and public/brand are gitignored assets: a worktree without them answers 404.
    if (/^\/(curriculum|brand)\//.test(path)) missing.add(path);
    else errors.push(`${r.status()} ${path}`);
  });
  page.on("request", (r) => {
    if (r.method() !== "GET" && new URL(r.url()).host === HOST && !/\/(_next|__nextjs|@|__)/.test(new URL(r.url()).pathname)) writes.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  await page.goto(`http://${HOST}${ROUTE}${query}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".l4-root", { timeout: 60000 });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  const storage = await storageSnapshot(page);
  return { ctx, page, errors, blocked, writes, storage, missing };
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
        caption: q(".l4-caption") ? { zone: q(".l4-caption").dataset.zoneCaption, text: txt(".l4-caption") } : null,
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
  /** The three required readings from a bare bench: half-row, across the trench, two rows of one column. */
  const s2Readings = () => holes("c4", "e4", "f4", "e6", "e4");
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
    if (session.missing.size) t.note("gitignoredAssetsMissing", [...session.missing].sort());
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
      await d.pick("predict", p);
      await fits("Predict");
      await d.primary();
      await d.pick("why", w);
      await fits("Why?");
      await d.primary();
      await d.s2Readings();
      await fits("Test");
      await d.primary();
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
      await d.poke(".il-depth-toggle");
      s = await d.snap();
      t.eq(s.depthText, L("l4.s2.eng"), "Engineering depth shows its line");
      await d.primary();
      await d.waitScreen("s3");
    });
  }
}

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
  t.eq([s.s4line, s.prompt], [L("l4.s4.wrongSameRowLed"), L("l4.s4.promptJumper")], "the LED-in-one-row line shows");
  await d.menu("b3", "remove");
  s = await d.snap();
  t.eq([s.seated, s.tray], [["resistor"], ["led", "jumper1"]], "Remove to tray returns the LED");
  // Reversed LED in a complete loop.
  await d.place("led", "b5", "b3");
  s = await d.snap();
  t.eq(s.prompt, L("l4.s4.promptJumper"), "with the LED seated the prompt asks for the jumper");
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
  t.eq([s.text, s.observation, s.hint, s.hintBtn, s.resetBtn], [L("l4.s5.text"), { state: "off", text: L("l4.s5.neutralInitial") }, null, L("l4.s5.showHintBtn"), { resting: true }], "the entry lines show; the hint is opt-in");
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
  // 10. Reversed LED in a complete loop, then Flip LED around: the earlier mistakes cost nothing.
  await d.place("resistor", `${P}${r[0]}`, `${g[0]}${r[0]}`);
  await d.place("led", `${g[1]}${r[2]}`, `${g[1]}${r[0]}`);
  await d.place("jumper1", `${g[2]}${r[2]}`, `${M}${r[2]}`);
  await dark("reversed LED in a complete loop");
  await d.menu(`${g[1]}${r[0]}`, "flip");
  await d.settle(150);
  s = await d.snap();
  t.eq([s.solved, s.results, s.ledLit, s.pill], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")], "true", L("l4.status.beaconLit")], "Flip LED around lights it: unaided, +30 (no hint was used)");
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
  t.eq(s.hint.text, L("l4.s5.hint2Cutoff"), "hint 2 follows the board: cutoff");
  await d.act("reset-board");
  await d.place("resistor", `${b.P}${b.r[0]}`, `${b.g[0]}${b.r[0]}`);
  await d.place("led", `${b.g[1]}${b.r[2]}`, `${b.g[1]}${b.r[0]}`);
  await d.place("jumper1", `${b.g[2]}${b.r[2]}`, `${b.M}${b.r[2]}`);
  s = await d.snap();
  t.eq(s.hint.text, L("l4.s5.hint2Polarity"), "hint 2 follows the board: reversed LED");
  t.ok(HINT2.includes(s.hint.text), "hint 2 is one of the four canonical lines");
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
  t.eq(await page.locator('[data-menu] [data-action="move-a"]').getAttribute("aria-description"), L("l4.part.ledLongLeg"), "Move end 1 names the LED's longer leg");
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
  for (const id of ["c4", "e4", "f4", "e6", "e4"]) await pressHole(id);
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

// ── Full playthroughs ─────────────────────────────────────────────────────────

const PLAYS = [
  { name: "play-1280x640", width: 1280, height: 640 },
  { name: "play-1280x640-reduced", width: 1280, height: 640, reduced: true },
  { name: "play-1280x640-forced", width: 1280, height: 640, forced: true },
  { name: "play-1280x640-forced-reduced", width: 1280, height: 640, forced: true, reduced: true },
  { name: "play-1024x768", width: 1024, height: 768 },
  { name: "play-1280x800", width: 1280, height: 800 },
  { name: "play-1440x900", width: 1440, height: 900 },
];
for (const [index, play] of PLAYS.entries()) {
  // Different seeds so the playthroughs between them meet all three Screen 5 setups.
  gate(play.name, { ...play, seed: 7 + index * 13, timeout: 300000 }, async ({ t, d, page, shot, opts }) => {
    const sizes = {};
    const stop = async (name, screenNo) => {
      const s = await d.snap();
      t.eq([s.progress, s.heading, s.h1], [fill(L("l4.runner.progressAria"), { current: String(screenNo), total: "5" }), fill(L("l4.runner.progressAria"), { current: String(screenNo), total: "5" }), [L("l4.meta.title")]], `${name}: progress line and one h1`);
      sizes[name] = geoChecks(t, await geoProbe(page), name);
      await copyChecks(t, page, name);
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
    await d.poke('[data-reconcile="1"]');
    await stop("s2-explain-picked", 2);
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
    await stop("s4-handover", 4);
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
    await stop("s5-all-seated", 5);
    await d.act("switch");
    await d.settle(200);
    s = await stop("s5-solved", 5);
    t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("l4.s5.solvedUnaided") }, [L("l4.s5.xpUnaided")]], "full playthrough, no hint, no skip: unaided, +30 (spare jumpers on unrelated strips change nothing)");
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
