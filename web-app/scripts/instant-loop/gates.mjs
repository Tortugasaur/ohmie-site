#!/usr/bin/env node
// Instant Loop, five screens: browser gates for the private QA route /qa/instant-loop (item 564).
// Every gate opens its own browser context (seeded Math.random, every host but the dev server blocked), plays the real
// lesson with real pointer clicks and keys, and prints PASS / FAIL lines. Exit code 1 when any check fails.
//
//   node scripts/instant-loop/gates.mjs [--host HOST:PORT] [--out DIR] [--only a,b,prefix*] [--jobs N] [--list]
//
// Needs the dev server running (npm run dev). Browser: IL_PLAYWRIGHT_CORE (playwright-core index.mjs) and IL_CHROME
// (Chromium executable) override the training-pc defaults. Evidence goes to --out: logs/<gate>.txt, shots/<gate>/,
// records/<gate>.json, summary.txt and summary.json.
//
// Gates:
//   s1-*, s2-*, s3-*, s4-*   every "must never earn credit" case on Screens 1-4 (locked Continue, skipped prompts, arrow
//                            keys, unpowered or interrupted wire cycles, a plus-only test, wires left open, trace only /
//                            switch only, locked clips, detours), the drag trace, a worked trace that cannot be rushed
//                            and never draws across a gap
//   s2-rail-*                Screen 2 Explain for all 16 answer pairs x both reconcile picks x both test routes: lines,
//                            locks and a rail that fits, at 1280x640 in four modes and at three more window sizes
//   s4-astra-hold            the held repair sequence (battery plus opened, switch off, return clip repaired, switch
//                            on, battery plus repaired) and the switch-only case: Professor's paragraph stays history,
//                            chip, guidance, lock line and spoken line all follow the loop
//   s4-matrix-*              all 128 switch and clip configurations by live clicks at 1280x640 in four modes: bucket,
//                            chip, guidance, lock, spoken line, ring, Continue and a rail that fits
//   s4-motion-change         reduced motion double clicks and a motion preference change in the middle of the demo
//   s123-predicates          copy v4 state predicates on Screens 1-3 (lit then off, carried-off switch, switch test)
//   s3-pen-hover             a hovering pen traces nothing; a pen in contact does
//   focus-order, s2-evidence-colors, tick-footer, rail-cliffs   keyboard order from the lesson's own focus, a finished
//                            bench out of the Tab order, focus ring widths, no green on the explanation that does not
//                            fit, a footer press in the same tick, and rail fit on both sides of every layout breakpoint
//   s5-matrix-*              all 128 Screen 5 switch and clip states by live clicks, before hints, with Hint 1 and with
//                            More help: one neutral goal, neutral observation, pill, accessible names and states,
//                            hint text and band, spoken line (hint changes only after opt-in), no cue, a rail that fits
//   s5-switch-only-*         the switch as the only break (and with one or several clips open) at each hint level, on
//                            first, fresh, practice and replayed faults; the switch alone solves, scored on hints only
//   s5-skipped-latch         a skipped solve never puts a seen clip back or erases a hint latch; skipped benches locked
//   focus-dpr-*              3 px focus rings at device pixel ratios 1, 1.5, 2 and 3
//   rail-cliffs-minus        the minus-only Explain route at every height from 640 to 770 px and for all 16 answer pairs
//   s5-*                     no cue on entry, unaided / assisted / practice / skipped outcomes, practice only after
//                            unaided mastery, hint latch through skip and Replay from start, exhausted setups, skipped
//                            solves that keep their spot fresh, session best never lowered
//   tick-*, interrupt-*      two actions in one tick, double clicks, solved bench locks, the zoom and the worked trace
//   keyboard-run             the whole lesson with Tab, Space, Enter and arrows only
//   geo-*                    1280x640 in normal, reduced, forced and forced+reduced: real clicks on both prong tips, the
//                            grip and the gap of every open jaw, hit sizes, hit / label / bulb overlap
//   play-*                   full playthroughs at 1024x768, 1280x800, 1440x900 and 1280x640 (plus reduced, forced and
//                            forced+reduced): rail overflow, progress line, canonical copy only, no electrons / sliders /
//                            meters, screenshots of every screen and Screen 2 step

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ── Setup ─────────────────────────────────────────────────────────────────────

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const HOST = arg("host", "training-pc.tailf7435c.ts.net:5173");
const OUT = arg("out", "/tmp/il5-gates");
const JOBS = Math.max(1, Number(arg("jobs", "4")));
const ONLY = arg("only", "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const PW = process.env.IL_PLAYWRIGHT_CORE ?? "/home/luigi/ohmie-trio/node_modules/playwright-core/index.mjs";
const CHROME = process.env.IL_CHROME ?? "/home/luigi/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome";

const here = dirname(fileURLToPath(import.meta.url));
const contractSrc = readFileSync(join(here, "../../lib/lesson/instantLoop5/contract.ts"), "utf8");
/** The generated copy contract, key for key (values are one-line JSON strings). */
const IL5 = Object.fromEntries([...contractSrc.matchAll(/^\s*"(il5\.[^"]+)":\s*("(?:[^"\\]|\\.)*"),?$/gm)].map((m) => [m[1], JSON.parse(m[2])]));
const COPY_SHA = /Canonical copy SHA-256 ([0-9a-f]{64})/.exec(contractSrc)?.[1] ?? "unknown";
const COPY_KEYS = Object.keys(IL5).length;
if (COPY_KEYS !== 213) throw new Error(`contract.ts parse found ${COPY_KEYS} keys, expected 213`);
const L = (key) => {
  if (!(key in IL5)) throw new Error(`missing contract key ${key}`);
  return IL5[key];
};
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? `{${k}}`);

const CLIP_IDS = ["batteryPlus", "lampIn", "lampOut", "switchBulb", "switchBattery", "batteryMinus"];
const GUIDED = "lampOut";
const MASTERY = CLIP_IDS.filter((id) => id !== GUIDED);
const PLUS = new Set(["batteryPlus", "lampIn"]);
const CLIP_NAME = Object.fromEntries(CLIP_IDS.map((id) => [id, L(`il5.clip.${id}`)]));
const WIRE_NAME = { plus: L("il5.s2.clipPlusAria"), minus: L("il5.s2.clipMinusAria") };
/** The open jaw as drawn, in its own frame (geometry.ts JAW_SHAPE). */
const JAW = { prongTop: { x: 16, y: -11 }, prongBottom: { x: 16, y: 11 }, grip: { x: -19, y: 0 } };
const JAW_POINTS = ["prongTop", "prongBottom", "grip", "gap"];
const MIN_LABEL_PX = 10.5;
const SCREEN_OF = (n) => fill(L("il5.runner.progressAria"), { current: String(n), total: "5" });
const XP_WORDS = ["+30", "+25", "XP"];
const HINT_TEXTS = ["il5.s5.hint1", "il5.s5.hint2Plus", "il5.s5.hint2Minus", "il5.s5.hint2Switch", "il5.s5.hint2Both"].map(L);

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

const storageSnapshot = (page) => page.evaluate(() => JSON.stringify([Object.entries(localStorage).sort(), Object.entries(sessionStorage).sort(), document.cookie]));

async function openPage(browser, { width = 1280, height = 800, reduced = false, forced = false, query = "", seed = 7, dpr = 1 }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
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
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error" && !/net::ERR_FAILED|Failed to load resource/.test(m.text())) errors.push(m.text());
  });
  page.on("request", (r) => {
    if (r.method() !== "GET" && new URL(r.url()).host === HOST && !/\/(_next|__nextjs)/.test(new URL(r.url()).pathname)) writes.push(`${r.method()} ${new URL(r.url()).pathname}`);
  });
  await page.goto(`http://${HOST}/qa/instant-loop${query}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".il5-root", { timeout: 60000 });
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
      const primary = q('[data-primary="true"]');
      const a = document.activeElement;
      const hintEl = q("[data-hint]");
      const solvedEl = q("[data-solved]");
      return {
        screen: q(".il5-root").dataset.screen,
        step: q(".il5-step")?.dataset.step ?? null,
        pill: txt(".il-pill"),
        lit: q(".il-pill")?.dataset.lit === "true",
        bulbLit: q("svg.il-art .il-bulb")?.dataset.lit ?? null,
        live: txt('[data-live="true"]'),
        heading: txt(".il5-heading .sr-only"),
        mode: txt(".il5-heading .il-phase"),
        progress: q(".sio-progress")?.getAttribute("aria-label") ?? null,
        segs: all(".sio-seg").map((e) => e.dataset.state[0]).join(""),
        primary: primary ? { label: primary.textContent.trim(), ready: primary.getAttribute("aria-disabled") !== "true" } : null,
        lock: txt(".il-lock-line"),
        sw: q('[data-control="switch"]')?.getAttribute("aria-checked") === "true",
        open: all(".il-hit-clip[data-open]").map((e) => e.dataset.clip),
        lockedChip: !!q(".il-chip-lock"),
        chips: Object.fromEntries(all(".il-chip[data-chip]").map((e) => [e.dataset.chip, e.dataset.state])),
        traced: all(".il5-trace[data-trace]").length,
        rail: q(".sio-rail").innerText.replace(/\s+/g, " ").trim(),
        text: txt(".il-card-body .il-text"),
        prof: txt(".il-prof-text"),
        nudge: txt('[data-nudge="true"]'),
        retry: txt('[data-retry="true"]'),
        sweeps: all(".il5-sweep").length,
        sweepAnims: document.getAnimations().filter((an) => an.animationName === "il5-sweep" && an.playState === "running").length,
        tracePaths: all(".il5-prof-trace .il5-trace").length,
        s4line: txt('[data-s4-line="true"]'),
        profSteps: all(".il5-prof-steps li").map((e) => e.dataset.state),
        profBtn: !!q('[data-action="prof-trace"]'),
        target: !!q(".il5-target"),
        profSwitch: !!q(".il5-prof-switch"),
        hint: hintEl ? { level: hintEl.dataset.hint, text: hintEl.textContent.trim() } : null,
        hintBtn: txt('[data-action="hint"]'),
        region: q(".il5-hint-region")?.dataset.hintRegion ?? null,
        solved: solvedEl ? { outcome: solvedEl.dataset.solved, line: solvedEl.textContent.trim() } : null,
        observation: txt(".il-observation"),
        results: all(".il-result").map((e) => e.textContent.trim()),
        deal: txt('[data-action="deal"]'),
        restart: !!q('[data-action="restart"]'),
        comingSoon: q('[data-action="coming-soon"]')?.getAttribute("aria-disabled") ?? null,
        insets: !!q(".il5-insets"),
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
        guess: txt(".il-guess p"),
        prompt: q(".il-prompt") ? [...q(".il-prompt").childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim() : null,
        h1: all("h1").map((e) => e.textContent.trim()),
        progressRole: q(".sio-progress")?.getAttribute("role") ?? null,
        ring: !!q(".il5-target"),
        skip: !!q('[data-action="skip"]'),
        radios: all('.il-options input[type="radio"]').map((e) => e.checked),
        focus: !a || a === document.body ? "body" : a.id || a.dataset.action || a.dataset.clip || a.dataset.control || (a.dataset.primary ? "primary" : "") || (a.dataset.step ? "step" : "") || a.dataset.reconcile || a.name || a.className || a.tagName,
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
  const waitScreen = (s) => page.waitForFunction((s) => document.querySelector(".il5-root")?.dataset.screen === s, s, { timeout: 8000 });
  const sw = () => poke('[data-control="switch"]');
  const clip = (id) => poke(`.il-hit-clip[data-clip="${id}"]`);
  const primary = () => poke('[data-primary="true"]');
  const act = (name) => poke(`[data-action="${name}"]`);
  const pick = async (group, index) => {
    await page.locator(`input[name="il5-${group}"]`).nth(index).check();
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
    await sw();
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
  const passS2 = async ({ predict = 2, why = 1, wires = ["minus"], reconcile = 0, leaveOff = false } = {}) => {
    await toS2Test({ predict, why });
    if (!(await snap()).sw) await sw();
    for (const wire of wires) {
      await clip(wire);
      await clip(wire);
    }
    await primary();
    await poke(`[data-reconcile="${reconcile}"]`);
    if (leaveOff) await sw();
    await primary();
    await waitScreen("s3");
    await settle(80);
  };
  const passS3 = async () => {
    for (let i = 0; i < 4; i += 1) await act("trace");
    await sw();
    await sw();
    await primary();
    await waitScreen("s4");
    await settle(80);
  };
  const profTrace = async () => {
    await act("prof-trace");
    await page.waitForSelector(".il5-target", { timeout: 6000 });
    await settle(80);
  };
  const passS4 = async () => {
    await profTrace();
    await clip(GUIDED);
    await primary();
    await waitScreen("s5");
    await settle(80);
  };
  /** A fresh lesson in the same browser context. */
  const reload = async () => {
    await page.goto(page.url(), { waitUntil: "domcontentloaded" });
    await page.waitForSelector('.il5-root[data-screen="s1"] [data-control="switch"]', { timeout: 60000 });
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
  const toS5 = async () => {
    await toS4();
    await passS4();
  };
  /** Close every open clip (Screen 5: the single loose one when nothing else was touched). */
  const solve = async () => {
    const before = await snap();
    if (!before.sw) await sw();
    for (const id of before.open) await clip(id);
    return before.open;
  };
  const tabTo = async (selector, max = 70) => {
    for (let i = 0; i < max; i += 1) {
      await page.keyboard.press("Tab");
      if (await page.evaluate((s) => !!document.activeElement?.matches(s), selector)) return true;
    }
    return false;
  };
  return { settle, snap, poke, waitScreen, reload, sw, clip, primary, act, pick, sameTick, passS1, toS2Test, passS2, passS3, profTrace, passS4, toS2, toS3, toS4, toS5, solve, tabTo };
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
    t.ok(errors.length === 0, "no console or page errors", errors.join(" | ").slice(0, 400));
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

/** Screen points of an open clip: both prong tips and the grip from the drawn jaw's CTM, and the gap (button centre). */
function jawPoints(page, id) {
  return page.evaluate(
    ({ id, jaw }) => {
      const g = document.querySelector(`svg.il-art .il-clip[data-clip="${id}"] > g`);
      const btn = document.querySelector(`.il-hit-clip[data-clip="${id}"]`);
      if (!g || !btn) return null;
      const m = g.getScreenCTM();
      const map = (p) => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });
      const r = btn.getBoundingClientRect();
      return { prongTop: map(jaw.prongTop), prongBottom: map(jaw.prongBottom), grip: map(jaw.grip), gap: { x: r.left + r.width / 2, y: r.top + r.height / 2 } };
    },
    { id, jaw: JAW },
  );
}

/** What a point hits: the owning .il-hit control's clip id / class, or the top element. */
function hitAt(page, p) {
  return page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    const hit = el?.closest(".il-hit");
    if (hit) return hit.dataset.clip ?? hit.dataset.seg ?? hit.dataset.control ?? "il-hit";
    return el ? `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(" ")[0]}` : "none";
  }, p);
}

/**
 * Stage geometry as rendered: every control's edges and corners hit itself, no two controls (or a control and another
 * clip's raised jaw) intersect, no label box sits on a control, a jaw, another label or the bulb glass, and everything
 * is inside the viewport.
 */
function geoProbe(page) {
  return page.evaluate(() => {
    const name = (el) => el.dataset.clip ?? (el.dataset.seg !== undefined ? `seg${el.dataset.seg}` : (el.dataset.control ?? "hit"));
    const hits = [...document.querySelectorAll(".il-hit")].map((el) => ({ el, r: el.getBoundingClientRect(), name: name(el), owner: name(el) }));
    const jaws = [...document.querySelectorAll(".il-hit-jaw")].map((el) => ({ el, r: el.getBoundingClientRect(), name: `${name(el.parentElement)}.jaw`, owner: name(el.parentElement) }));
    const callouts = [...document.querySelectorAll("svg.il-art .il-callout > rect")].map((el) => ({ r: el.getBoundingClientRect(), name: `label "${el.parentNode.textContent.slice(0, 24)}"`, owner: null }));
    const glassEl = document.querySelector("svg.il-art .il5-glass");
    const glass = glassEl ? [{ r: glassEl.getBoundingClientRect(), name: "bulb glass", owner: null }] : [];
    // The fort inset's own box is its frame (the nested drawing bleeds past it and is clipped).
    const insets = [...document.querySelectorAll(".il5-insets > rect")].map((el, i) => ({ r: el.getBoundingClientRect(), name: i === 0 ? "fort book inset" : "teaser inset", owner: null }));
    const cut = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;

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
    const controls = [...hits, ...jaws];
    for (let i = 0; i < controls.length; i += 1)
      for (let j = i + 1; j < controls.length; j += 1) if (controls[i].owner !== controls[j].owner && cut(controls[i].r, controls[j].r)) overlaps.push(`${controls[i].name} x ${controls[j].name}`);
    const labelHits = [];
    for (const c of callouts) {
      for (const o of [...controls, ...glass]) if (cut(c.r, o.r)) labelHits.push(`${c.name} x ${o.name}`);
      for (const o of callouts) if (o !== c && cut(c.r, o.r) && c.name < o.name) labelHits.push(`${c.name} x ${o.name}`);
    }
    const insetHits = [];
    for (const i of insets) for (const o of [...callouts, ...glass]) if (cut(i.r, o.r)) insetHits.push(`${i.name} x ${o.name}`);
    const outside = [...hits, ...jaws, ...callouts, ...glass].filter(({ r }) => r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight).map((o) => o.name);
    let minLabel = { px: Infinity, text: "" };
    for (const tEl of document.querySelectorAll("svg.il-art text")) {
      if (!tEl.textContent.trim()) continue;
      const m = tEl.getScreenCTM();
      if (!m) continue;
      const px = parseFloat(getComputedStyle(tEl).fontSize) * Math.hypot(m.a, m.b);
      if (px < minLabel.px) minLabel = { px: +px.toFixed(2), text: tEl.textContent.trim().slice(0, 30) };
    }
    const side = (list) => (list.length ? +Math.min(...list.map(({ r }) => Math.min(r.width, r.height))).toFixed(1) : null);
    return {
      controls: hits.length,
      minClip: side(hits.filter((h) => h.el.classList.contains("il-hit-clip") || h.el.classList.contains("il-hit-seg"))),
      minSwitch: side(hits.filter((h) => h.el.dataset.control === "switch")),
      borders: [...new Set(hits.map((h) => getComputedStyle(h.el).borderTopStyle))],
      misses,
      overlaps,
      labelHits,
      insetHits,
      outside,
      minLabel,
      scale: document.querySelector(".il-stage")?.dataset.scale,
    };
  });
}

function geoChecks(t, g, where, { forced = false } = {}) {
  t.none(g.misses, `${where}: every control's centre, edges and corners hit itself (${g.controls} controls)`);
  t.none(g.overlaps, `${where}: no two controls or raised jaws overlap`);
  t.none(g.labelHits, `${where}: no label box on a control, a jaw, another label or the bulb glass`);
  t.none(g.outside, `${where}: controls and labels inside the viewport`);
  if (g.minClip !== null) t.ok(g.minClip >= 43.9, `${where}: clip and segment targets at least 44 px`, `min ${g.minClip}`);
  if (g.minSwitch !== null) t.ok(g.minSwitch >= 47.9, `${where}: switch target at least 48 px`, `min ${g.minSwitch}`);
  t.ok(g.minLabel.px >= MIN_LABEL_PX, `${where}: smallest art label at least ${MIN_LABEL_PX} px`, `${g.minLabel.px} px "${g.minLabel.text}" at scale ${g.scale}`);
  if (forced) t.ok(g.borders.every((b) => b === "solid" || b === "dashed"), `${where}: forced colours draw a border on every control`, g.borders.join(","));
}

/** Real clicks on both prong tips, the grip and the gap of one open clip; each must hit that clip and close it. */
async function jawClicks(t, page, d, id, where, points = JAW_POINTS) {
  const bad = [];
  for (const point of points) {
    if (!(await d.snap()).open.includes(id)) await d.clip(id);
    const pts = await jawPoints(page, id);
    if (!pts) {
      bad.push(`${point}: no jaw drawn`);
      continue;
    }
    const owner = await hitAt(page, pts[point]);
    await page.mouse.click(pts[point].x, pts[point].y);
    await d.settle();
    const closed = !(await d.snap()).open.includes(id);
    if (owner !== id || !closed) bad.push(`${point} -> ${owner}${closed ? "" : ", still open"}`);
  }
  t.none(bad, `${where}: ${id} closes from a real click on ${points.join(", ")}`);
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
      chrome: Math.round(document.querySelector(".sio-chrome").getBoundingClientRect().height),
      stage: [Math.round(stage.width), Math.round(stage.height)],
      running: document.getAnimations().filter((a) => a.playState === "running").length,
    };
  });
}

/** Every text and accessible label inside the lesson is canonical copy (or a number, a mark, or two canonical lines joined). */
function copyAudit(page) {
  return page.evaluate(
    ({ values, progress }) => {
      const known = new Set(values);
      const root = document.querySelector(".il5-root");
      const marks = /^[\s✕🔒︎▸▾✓→○🔇🔊·]+$/u;
      const okText = (s) => known.has(s) || marks.test(s) || /^[1-5]( \/ 5)?$/.test(s) || progress.includes(s);
      const strange = [];
      for (const el of root.querySelectorAll("*")) {
        if (el.closest('[data-live="true"]') || el.tagName === "STYLE" || el.tagName === "SCRIPT") continue;
        const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").replace(/\s+/g, " ").trim();
        if (own && !okText(own)) strange.push(`text "${own.slice(0, 80)}"`);
        for (const attr of ["aria-label", "aria-description", "title", "alt", "placeholder"]) {
          const v = el.getAttribute(attr);
          if (!v || okText(v)) continue;
          const parts = v.split(". ").map((p) => p.replace(/\.$/, ""));
          if (parts.length > 1 && parts.every((p) => known.has(p) || known.has(`${p}.`))) continue;
          strange.push(`${attr} "${v.slice(0, 80)}"`);
        }
      }
      const banned = root.querySelectorAll('.il-electrons, .il-electron, [class*="electron"], input[type="range"], [role="slider"], [role="meter"], meter, [class*="slider"], [class*="meter"], [class*="drift"], .il-strip, video, canvas').length;
      const words = (root.innerText.match(/\b(electrons?|drift|ammeter|voltmeter|multimeter|meter|slider|supply voltage|race)\b/gi) ?? []).join(",");
      return { strange: [...new Set(strange)], banned, words };
    },
    { values: Object.values(IL5), progress: [1, 2, 3, 4, 5].map(SCREEN_OF) },
  );
}

/** Screen 5 cue leak probe: every clip control and every drawn clip is the same apart from the open state itself. */
function cueProbe(page) {
  return page.evaluate(() => {
    const btns = [...document.querySelectorAll(".il-hit-clip")];
    const skip = new Set(["data-clip", "aria-label", "style", "aria-checked", "data-open"]);
    const sig = (el) => [...el.attributes].filter((a) => !skip.has(a.name)).map((a) => `${a.name}=${a.value}`).sort().join("|");
    const css = (el) => {
      const c = getComputedStyle(el);
      return [c.outlineStyle, c.backgroundColor, c.borderTopStyle, c.borderTopColor, c.boxShadow, c.animationName, c.opacity, c.cursor].join("|");
    };
    const arts = [...document.querySelectorAll("svg.il-art .il-clip")];
    const askip = new Set(["data-clip", "data-side", "transform", "data-open"]);
    const asig = (el) => `${[...el.attributes].filter((a) => !askip.has(a.name)).map((a) => `${a.name}=${a.value}`).sort().join("|")}|${getComputedStyle(el).animationName}|${getComputedStyle(el).filter}`;
    const jawCss = [...document.querySelectorAll(".il-hit-jaw")].map((el) => {
      const c = getComputedStyle(el);
      return [c.backgroundColor, c.outlineStyle, c.boxShadow, c.animationName].join("|");
    });
    return {
      btnSigs: [...new Set(btns.map(sig))],
      btnCss: [...new Set(btns.map(css))],
      artSigs: [...new Set(arts.map(asig))],
      jawCss: [...new Set(jawCss)],
      names: btns.map((b) => b.getAttribute("aria-label")),
      order: btns.map((b) => b.dataset.clip),
      tabStops: btns.filter((b) => b.tabIndex === 0).length,
      cues: [...document.querySelectorAll(".il5-target, .il5-hint-region, [data-hint], .il-prof, .il5-insets, .il5-prof-trace, .il5-prof-switch, .il5-trace, .il5-seg-badge, .il-hit-seg, [data-action='deal'], [data-action='restart'], [data-action='prof-trace'], [data-action='trace']")].map((e) => e.getAttribute("class") ?? e.dataset.action),
    };
  });
}

/** Clip controls whose centre lies on the drawn hint band (the wide strokes of its runs, which stop at every gap). */
function regionClips(page) {
  return page.evaluate(() => {
    const bands = [...document.querySelectorAll(".il5-hint-band")];
    if (!bands.length) return null;
    const inverse = bands[0].getScreenCTM().inverse();
    return [...document.querySelectorAll(".il-hit-clip")]
      .filter((b) => {
        const r = b.getBoundingClientRect();
        const point = new DOMPoint(r.left + r.width / 2, r.top + r.height / 2).matrixTransform(inverse);
        return bands.some((band) => band.isPointInStroke(point));
      })
      .map((b) => b.dataset.clip);
  });
}

/** A point of the art (viewBox units) in screen px. */
function artPoint(page, p) {
  return page.evaluate(({ x, y }) => {
    const m = document.querySelector("svg.il-art").getScreenCTM();
    return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
  }, p);
}

/** Move the mouse through art points, pressed (a drag) or not (a hover). */
async function mousePath(page, points, { press = true } = {}) {
  const pts = [];
  for (const p of points) pts.push(await artPoint(page, p));
  await page.mouse.move(pts[0].x, pts[0].y);
  if (press) await page.mouse.down();
  for (const p of pts.slice(1)) await page.mouse.move(p.x, p.y, { steps: 10 });
  if (press) await page.mouse.up();
  await page.waitForTimeout(60);
}

/** The loop model's wires as drawn (geometry.ts LOOP), for the drag trace. */
const WIRE_PATH = [
  { x: 196, y: 252 }, { x: 250, y: 252 }, { x: 250, y: 120 }, { x: 300, y: 120 }, { x: 300, y: 82 }, { x: 320, y: 45.8 }, { x: 340, y: 82 }, { x: 340, y: 120 },
  { x: 540, y: 120 }, { x: 540, y: 400 }, { x: 250, y: 400 },
];
const SEG_BADGES = [{ x: 250, y: 186 }, { x: 372, y: 48 }, { x: 440, y: 120 }, { x: 300, y: 400 }];

/**
 * Overlay lines against the loop's real gaps: every sampled point of the given paths stays out of each open clip's
 * gap, and off the blade's span while the switch is open. Also the red of the old break ticks, anywhere on the stage.
 */
function overlayProbe(page, selector) {
  return page.evaluate((selector) => {
    const clips = [...document.querySelectorAll("svg.il-art .il-clip")].map((g) => {
      const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute("transform"));
      return { id: g.dataset.clip, x: +m[1], y: +m[2], open: g.dataset.open === "true" };
    });
    const switchOn = document.querySelector('[data-control="switch"]')?.getAttribute("aria-checked") === "true";
    const paths = [...document.querySelectorAll(selector)];
    const bad = new Set();
    let length = 0;
    for (const p of paths) {
      const total = p.getTotalLength();
      length += total;
      for (let d = 0; d <= total; d += 1.5) {
        const pt = p.getPointAtLength(d);
        for (const c of clips) if (c.open && Math.hypot(pt.x - c.x, pt.y - c.y) < 12) bad.add(`in the ${c.id} gap`);
        if (!switchOn && Math.abs(pt.x - 540) < 1 && pt.y > 180 && pt.y < 260) bad.add("across the open switch");
      }
    }
    return { paths: paths.length, length: Math.round(length), bad: [...bad] };
  }, selector);
}

/** The physical gap: bare wire is drawn under a closed clip and none under an open one; nothing red marks a gap. */
function gapProbe(page) {
  return page.evaluate(() => {
    const wires = [...document.querySelectorAll("svg.il-art .il5-wire path")];
    const drawn = (x, y) => wires.some((p) => p.isPointInStroke(new DOMPoint(x, y)));
    const wrong = [];
    for (const g of document.querySelectorAll("svg.il-art .il-clip")) {
      const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(g.getAttribute("transform"));
      const [x, y] = [+m[1], +m[2]];
      const near = [[x, y], [x - 6, y], [x + 6, y], [x, y - 6], [x, y + 6]].filter(([a, b]) => drawn(a, b)).length;
      const open = g.dataset.open === "true";
      if (open && near > 0) wrong.push(`${g.dataset.clip} is open but wire is drawn across it`);
      if (!open && near < 2) wrong.push(`${g.dataset.clip} is closed but its wire has a gap`);
    }
    const html = document.querySelector(".il-stage").outerHTML;
    return { wrong, red: /#C62F25|rgb\(198, ?47, ?37\)/i.test(html), ticks: document.querySelectorAll(".il5-gap").length };
  });
}

function gapChecks(t, gap, where) {
  t.none(gap.wrong, `${where}: an open clip leaves a real gap in its wire, a closed clip none`);
  t.eq([gap.red, gap.ticks], [false, 0], `${where}: no red break tick or other coloured gap mark`);
}

/** Rail and top-bar targets: every button, link and option is at least 44 px (the QA Next page button is not a learner control). */
function railTargets(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".sio-chrome a, .sio-chrome button:not(.il-skip), .sio-rail button, .sio-rail label.il-option")]
      .map((el) => ({ r: el.getBoundingClientRect(), name: (el.getAttribute("aria-label") ?? el.textContent).trim().slice(0, 30) }))
      .filter(({ r }) => r.width > 0 && Math.min(r.width, r.height) < 43.9)
      .map(({ r, name }) => `${name} ${r.width.toFixed(0)}x${r.height.toFixed(0)}`),
  );
}

async function railFits(t, page, where) {
  await page.mouse.move(2, 2);
  const r = await railState(page);
  t.ok(r.overflow <= 1 && r.buttonsInView && !r.pageScroll[0] && !r.pageScroll[1], `${where}: the rail fits without scrolling`, `overflow ${r.overflow} px, buttons in view ${r.buttonsInView}, page scroll ${r.pageScroll}`);
}

/** Entry state of Screen 5 (or a fresh deal): one loose mastery clip and nothing that points at it. */
async function checkNoCue(t, page, d, where) {
  await page.mouse.move(2, 2);
  await d.settle(80);
  const s = await d.snap();
  const cue = await cueProbe(page);
  t.eq(s.open.length, 1, `${where}: exactly one clip is loose`);
  t.ok(MASTERY.includes(s.open[0]), `${where}: the loose clip is not the guided one`, s.open.join(","));
  t.eq(s.pill, L("il5.status.lampDarkSwitchOn"), `${where}: the pill says only what the bench shows`);
  t.none(cue.cues, `${where}: no target ring, hint band, hint line, Professor, trace or insets`);
  t.eq(cue.btnSigs.length, 1, `${where}: all six clip controls carry the same attributes apart from the open state`);
  t.eq(cue.btnCss.length, 1, `${where}: all six clip controls are styled the same`);
  t.eq(cue.artSigs.length, 1, `${where}: all six drawn clips carry the same attributes (none dimmed or animated)`);
  t.ok(cue.jawCss.length <= 1 && !/rgb\((?!0, 0, 0)/.test(cue.jawCss[0]?.split("|")[0] ?? ""), `${where}: the raised jaw's click area is unpainted`, cue.jawCss.join(" ; "));
  t.eq(cue.order, CLIP_IDS, `${where}: clip controls stay in loop order (the loose one is not moved first)`);
  t.eq(cue.names, CLIP_IDS.map((id) => CLIP_NAME[id]), `${where}: clip names are the fixed canonical names`);
  t.eq(cue.tabStops, 6, `${where}: one Tab stop per clip`);
  t.lacks(s.rail, [...Object.values(CLIP_NAME), ...HINT_TEXTS, L("il5.char.professor"), ...XP_WORDS], `${where}: the rail names no clip, hint, Professor or XP`);
  t.lacks(s.live, [...Object.values(CLIP_NAME), ...HINT_TEXTS], `${where}: the live line names no clip or hint`);
  t.eq([s.hintBtn, s.hint, s.region], [L("il5.s5.showHintBtn"), null, null], `${where}: hints are opt-in (Show hint only)`);
  t.eq(s.observation, L("il5.s5.neutralInitial"), `${where}: neutral observation line`);
  gapChecks(t, await gapProbe(page), where);
  return s;
}

// ── Gates: Screens 1-4, no credit ─────────────────────────────────────────────

gate("s1-no-credit", {}, async ({ t, page, d, shot }) => {
  let s = await d.snap();
  t.eq([s.screen, s.heading, s.progress, s.segs], ["s1", SCREEN_OF(1), SCREEN_OF(1), "ctttt"], "Screen 1: progress line and bar say Screen 1 of 5");
  t.eq([s.h1, s.progressRole], [[L("il5.meta.title")], "img"], "one h1 (the lesson title); the progress bar is one labelled image");
  t.eq([s.primary, s.lock], [{ label: L("il5.runner.continue"), ready: false }, L("il5.s1.lockContinue")], "Continue is locked before the lamp is lit, with its reason");
  t.eq([s.pill, s.text], [L("il5.status.lampOff"), L("il5.s1.text")], "dark fort, switch off");
  await d.primary();
  await page.locator('[data-primary="true"]').focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  await d.settle(700);
  t.eq((await d.snap()).screen, "s1", "a click, Enter and Space on the locked Continue stay on Screen 1");
  t.eq(await page.evaluate(() => document.querySelectorAll(".il-options, [data-reconcile], .il-hit-clip, [data-action]").length), 0, "Screen 1 has no quiz, clips or extra buttons");
  await d.sw();
  s = await d.snap();
  t.eq([s.pill, s.lit, s.live, s.text, s.primary.ready], [L("il5.status.lampLit"), true, L("il5.s1.liveLit"), L("il5.s1.afterLit"), true], "switch on lights the book and opens Continue");
  await shot("s1-lit");
  await d.sw();
  s = await d.snap();
  t.eq([s.pill, s.live, s.primary.ready], [L("il5.status.lampOff"), L("il5.s1.liveOff"), true], "switching off again keeps Continue open (the lamp was lit once)");
  t.eq([s.text, s.prompt, s.lock], [L("il5.s1.afterLitOff"), null, null], "lit then off: the rail says the book is dark again (never that it is bright), with Continue still open");
  await shot("s1-lit-then-off");
  await d.sw();
  t.eq((await d.snap()).text, L("il5.s1.afterLit"), "on again: the rail says the book is bright");
  await d.sw();
  t.eq((await d.snap()).text, L("il5.s1.afterLitOff"), "off again: dark again");
  await d.primary();
  await d.waitScreen("s2");
  s = await d.snap();
  t.eq([s.sw, s.pill, s.heading], [false, L("il5.status.lampOff"), SCREEN_OF(2)], "the rocker's off state carries into the cutaway");
  t.eq(s.live, L("il5.s2.entryLive"), "Screen 2 entry is announced");
  await d.toS2Test();
  s = await d.snap();
  t.eq([s.step, s.nudge, s.primary.ready], ["test", L("il5.s2.test.nudgeSwitchOn"), false], "a lamp left off reaches Test with the switch-on line");
  t.eq(s.prompt, L("il5.s2.test.promptSwitchOn"), "a lamp left off: the Test chip asks for the switch first");
  await shot("s2-test-carried-off");
  await d.sw();
  s = await d.snap();
  t.eq([s.prompt, s.nudge, s.retry, s.lit], [L("il5.s2.test.prompt"), null, null, true], "switched on: the chip is the wire test, with no nudge");
});

gate("s2-no-credit", {}, async ({ t, page, d, shot }) => {
  await d.toS2();
  let s = await d.snap();
  t.eq([s.step, s.primary, s.lock], ["predict", { label: L("il5.runner.nextStep"), ready: false }, L("il5.s2.lockPredict")], "Predict: Next is locked until a prediction is picked");
  t.eq([s.lockedChip, s.depthLocked, s.depthToggle, s.prof, s.guessChip], [true, true, false, null, L("il5.s2.studentChipUntested")], "Predict: controls locked, depth locked, no Professor, guess untested");
  await d.clip("minus");
  await d.clip("plus");
  await d.sw();
  s = await d.snap();
  t.eq([s.open, s.sw, s.lit], [[], true, true], "Predict: clicks on the locked clips and rocker change nothing");
  await d.primary();
  t.eq((await d.snap()).step, "predict", "Predict cannot be skipped");
  await page.locator('input[name="il5-predict"]').first().focus();
  for (const key of ["ArrowDown", "ArrowDown", "ArrowRight", "ArrowUp", "Enter"]) await page.keyboard.press(key);
  s = await d.snap();
  t.eq([s.step, s.radios.filter(Boolean).length, s.primary.ready], ["predict", 1, true], "arrow keys and Enter on the options move the pick and never commit");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary, s.lock, s.lockedChip, s.focus], ["why", { label: L("il5.s2.commitTest"), ready: false }, L("il5.s2.lockWhy"), true, "step"], "Why?: locked until a reason is picked; focus on the new prompt");
  await d.primary();
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.step, s.open], ["why", []], "Why? cannot be skipped and the clips stay locked");
  await page.locator('input[name="il5-why"]').first().focus();
  for (const key of ["ArrowDown", "ArrowDown", "ArrowDown", "Enter"]) await page.keyboard.press(key);
  t.eq((await d.snap()).step, "why", "arrow keys on the reasons never commit");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary, s.lock, s.lockedChip, s.promptDone], ["test", { label: L("il5.runner.nextStep"), ready: false }, L("il5.s2.test.lockContinue"), false, "false"], "Test: controls live, Next locked until one clean cycle");

  const wireOpen = (w) => fill(L("il5.clip.stateOpen"), { name: WIRE_NAME[w] });
  const wentDark = (w) => fill(L("il5.s2.liveOpenedDark"), { clip: WIRE_NAME[w] });
  const relit = (w) => fill(L("il5.s2.liveReconnectedLit"), { clip: WIRE_NAME[w] });
  const DARK = L("il5.status.lampDarkSwitchOn");
  // No credit: a wire opened and reconnected with the switch off.
  await d.sw();
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.pill, s.nudge], [L("il5.status.lampOff"), L("il5.s2.test.nudgeSwitchOn")], "wire opened with the switch off: targeted line asks for the switch");
  t.eq(s.live, `${wireOpen("minus")} ${L("il5.s2.test.nudgeSwitchOn")}`, "live line for an unpowered open");
  // No credit: opened unpowered, switch turned on while open, then reconnected.
  await d.sw();
  s = await d.snap();
  t.eq([s.pill, s.nudge, s.live], [DARK, L("il5.s2.test.nudgeReconnectRemaining"), `${DARK}. ${L("il5.s2.test.nudgeReconnectRemaining")}`], "switch on with that wire loose: one wire is still loose (it did not just go dark)");
  await shot("s2-test-open");
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.lit, s.primary.ready, s.promptDone], [true, false, "false"], "no credit: the wire was opened while the lamp was already off");
  t.eq([s.retry, s.text, s.live], [L("il5.s2.test.text"), null, `${relit("minus")} ${L("il5.s2.test.text")}`], "that attempt could not count: the test instruction is shown once, as the nudge, and spoken");
  await shot("s2-test-retry-nudge");
  // No credit: both wires open at once. Each state says what to do next.
  await d.clip("plus");
  s = await d.snap();
  t.eq([s.nudge, s.live], [L("il5.s2.test.nudgeReconnect"), `${wireOpen("plus")} ${L("il5.s2.test.nudgeReconnect")}`], "a clean powered open: the lamp went dark, said once");
  t.eq([s.retry, s.text], [null, L("il5.s2.test.text")], "the retry nudge clears with the next change; the instruction is plain text again");
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.open.sort(), s.pill, s.nudge], [["minus", "plus"], DARK, L("il5.s2.test.nudgeReconnectBoth")], "both wires open: the line says both are loose");
  t.eq(s.live, `${wireOpen("minus")} ${L("il5.s2.test.nudgeReconnectBoth")}`, "both wires open is announced");
  await shot("s2-test-both-open");
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.nudge, s.lit], [L("il5.s2.test.nudgeReconnectRemaining"), false], "one of two reconnected: the remaining wire is asked for");
  await d.clip("plus");
  s = await d.snap();
  t.eq([s.lit, s.primary.ready, s.retry, s.text], [true, false, L("il5.s2.test.text"), null], "no credit: the other wire was opened and closed mid-cycle, and the nudge says how to test");
  await d.clip("minus");
  await d.clip("plus");
  await d.clip("minus");
  await d.clip("plus");
  s = await d.snap();
  t.eq([s.lit, s.primary.ready, s.depthLocked, s.prof], [true, false, true, null], "no credit: crossed opens; depth and Professor still closed");
  // No credit: powered open, switch off and on while open, reconnect.
  await d.clip("minus");
  await d.sw();
  t.eq((await d.snap()).nudge, L("il5.s2.test.nudgeSwitchOn"), "switch off with a wire open: the switch is asked for first");
  await d.sw();
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.lit, s.primary.ready], [true, false], "no credit: the switch was flipped between the open and the reconnect");
  await d.primary();
  t.eq((await d.snap()).step, "test", "Test cannot be skipped");
  // No credit: a clean powered cycle on the plus wire only. It is said why, and what to test.
  await d.clip("plus");
  await d.clip("plus");
  s = await d.snap();
  t.eq([s.lit, s.primary.ready, s.lock, s.promptDone], [true, false, L("il5.s2.test.lockContinue"), "false"], "no credit: a clean cycle on the plus wire alone leaves Next locked");
  t.eq([s.nudge, s.live], [L("il5.s2.test.nudgeTestMinus"), `${relit("plus")} ${L("il5.s2.test.nudgeTestMinus")}`], "the plus-only test gets its own line: now test the minus-side wire");
  await shot("s2-test-plus-only");
  await d.primary();
  t.eq((await d.snap()).step, "test", "a plus-only test cannot move on");
  // Credit: one clean powered open and reconnect of the minus-side wire.
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.nudge, s.live], [L("il5.s2.test.nudgeReconnect"), `${wireOpen("minus")} ${L("il5.s2.test.nudgeReconnect")}`], "clean minus open: the lamp went dark is announced once");
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.live, s.primary.ready, s.promptDone, s.nudge, s.lock], [relit("minus"), true, "true", null, null], "one clean powered cycle on the minus-side wire opens Next");
  // A wire left open after the test: Next locks again until it is reconnected. The credit stays.
  await d.clip("plus");
  s = await d.snap();
  t.eq([s.primary.ready, s.lock, s.nudge, s.promptDone], [false, L("il5.s2.test.lockReconnect"), L("il5.s2.test.nudgeReconnectBeforeNext"), "true"], "a wire left open locks Next with its reason; the test stays done");
  t.eq(s.live, `${wentDark("plus")} ${L("il5.s2.test.nudgeReconnectBeforeNext")}`, "the open wire is announced with the reconnect line");
  await shot("s2-test-reconnect-lock");
  await d.primary();
  t.eq((await d.snap()).step, "test", "Next does nothing while a wire is open");
  await d.sw();
  t.eq((await d.snap()).nudge, L("il5.s2.test.nudgeReconnectBeforeNext"), "with the test complete, the reconnect line wins over the switch line");
  await d.sw();
  await d.clip("plus");
  s = await d.snap();
  t.eq([s.primary.ready, s.nudge, s.lit], [true, null, true], "reconnected: Next opens again without a new test");
  await d.primary();
  s = await d.snap();
  t.eq([s.step, s.primary, s.lock], ["explain", { label: L("il5.runner.continue"), ready: false }, L("il5.s2.lockReconcile")], "Explain: Continue locked until the one reconcile pick");
  t.eq([s.depthLocked, s.depthToggle, s.prof, s.guessChip, s.reconcileBtns], [true, false, null, L("il5.s2.studentChipDidNotHold"), 2], "Explain before the pick: depth locked, no Professor, guess marked Didn't hold");
  t.eq(s.guess, L("il5.s2.studentDidNotHoldBoth"), "both wires were tested cleanly: the Student line says either wire");
  await d.primary();
  t.eq((await d.snap()).screen, "s2", "Explain cannot be skipped");
  await d.poke('[data-reconcile="1"]');
  s = await d.snap();
  t.eq(s.reconcileBtns, 0, "the reconcile pick is locked after one answer");
  t.eq(s.evidence, [{ picked: false, fits: true, badge: L("il5.s2.badgeFits") }, { picked: true, fits: false, badge: L("il5.s2.badgeCheck") }], "both explanations are shown against the evidence, the picked one marked");
  t.eq([s.prof, s.depthToggle, s.primary.ready], [L("il5.s2.reconcile.explain"), true, true], "after the pick: Professor explains, depth opens, Continue opens (no penalty for the other pick)");
  t.ok(s.focus !== "body", "focus is kept inside the lesson after the reconcile buttons go", s.focus);
  // A wire opened after the pick: the lamp cannot unfold with a gap. Nothing earned is taken back.
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.primary.ready, s.lock, s.nudge], [false, L("il5.s2.explain.lockReconnectBeforeUnfold"), L("il5.s2.explain.nudgeReconnectBeforeUnfold")], "a wire open after the pick locks Continue: reconnect before unfolding");
  t.eq([s.prof, s.depthToggle, s.evidence.length, s.reconcileBtns], [L("il5.s2.reconcile.explain"), true, 2, 0], "the pick, the Professor's line and Engineering depth stay (credit preserved)");
  t.eq(s.live, `${wentDark("minus")} ${L("il5.s2.explain.nudgeReconnectBeforeUnfold")}`, "the open wire is announced with the unfold line");
  await shot("s2-explain-wire-open");
  await d.primary();
  t.eq((await d.snap()).screen, "s2", "Continue does nothing while a wire is open");
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.primary.ready, s.nudge, s.lock], [true, null, null], "reconnected: Continue opens again");
  await page.locator(".il-depth-toggle").click();
  t.eq((await d.snap()).depthText, L("il5.s2.eng"), "Engineering depth shows the canonical text");
  await shot("s2-explained-depth");
  t.lacks((await d.snap()).rail, XP_WORDS, "Screen 2 shows no XP");
  await d.primary();
  await d.waitScreen("s3");
  s = await d.snap();
  t.eq([s.pill, s.sw, s.bulbLit], [L("il5.status.closedCircuit"), true, "true"], "the lamp unfolds whole and lit");
});

/** Leo's sixteen prediction and reason pairs (lesson.ts s2FeedbackKey). */
const pairKey = (predict, why) => {
  const whyKey = why === 1;
  if (predict === 2) return whyKey ? "il5.s2.fb.bothMatched" : why === 3 ? "il5.s2.fb.outcomeUncertainWhy" : "il5.s2.fb.outcomeOnly";
  if (predict === 3) return whyKey ? "il5.s2.fb.uncertainWithReason" : "il5.s2.fb.uncertainExplored";
  return whyKey ? "il5.s2.fb.reasonOnly" : "il5.s2.fb.neitherMatched";
};

// Screen 2 Explain, every answer combination: 16 prediction and reason pairs x both reconcile picks x both test
// routes (minus wire only, plus then minus). Each gets its one pair line, the Student line for what was tested, the
// live line, and a rail that fits with Engineering depth collapsed: before the pick, after it, and with a wire open
// after it (the unfold nudge and its lock line).
for (const [tag, w, h, mode] of [
  ["1280x640", 1280, 640, {}],
  ["1280x640-reduced", 1280, 640, { reduced: true }],
  ["1280x640-forced", 1280, 640, { forced: true }],
  ["1280x640-forced-reduced", 1280, 640, { forced: true, reduced: true }],
  ["1024x768", 1024, 768, { reduced: true }],
  ["1280x800", 1280, 800, { reduced: true }],
  ["1440x900", 1440, 900, { reduced: true }],
]) {
  gate(`s2-rail-${tag}`, { width: w, height: h, ...mode, timeout: 900000 }, async ({ t, page, d, shot }) => {
    const bad = [];
    const sizes = {};
    let worst = { overflow: -Infinity, at: "" };
    let n = 0;
    for (let predict = 0; predict < 4; predict += 1) {
      for (let why = 0; why < 4; why += 1) {
        for (const reconcile of [0, 1]) {
          for (const wires of [["minus"], ["plus", "minus"]]) {
            const id = `p${predict} w${why} r${reconcile} ${wires.join("+")}`;
            const fail = (what) => bad.push(`${id}: ${what}`);
            if (n > 0) {
              await page.goto(`http://${HOST}/qa/instant-loop`, { waitUntil: "domcontentloaded" });
              await page.waitForSelector('.il5-root[data-screen="s1"] [data-control="switch"]', { timeout: 60000 });
              await d.settle(150);
            }
            n += 1;
            await d.toS2();
            await d.toS2Test({ predict, why });
            for (const wire of wires) {
              await d.clip(wire);
              await d.clip(wire);
            }
            await d.primary();
            const key = pairKey(predict, why);
            const student = L(wires.length === 2 ? "il5.s2.studentDidNotHoldBoth" : "il5.s2.studentDidNotHold");
            const measure = async (state) => {
              await page.mouse.move(2, 2);
              const r = await railState(page);
              if (r.overflow > worst.overflow) worst = { overflow: r.overflow, at: `${id} ${state}` };
              if (r.overflow > 1) fail(`${state}: rail overflows ${r.overflow} px`);
              if (!r.buttonsInView || r.pageScroll[0] || r.pageScroll[1]) fail(`${state}: footer outside the viewport or the page scrolls`);
              return r.overflow;
            };
            let s = await d.snap();
            if (s.step !== "explain") fail(`step ${s.step}`);
            if (s.pair !== key || s.pairText !== L(key)) fail(`pair line ${s.pair}`);
            if (s.guess !== student) fail(`student line "${s.guess}"`);
            if (s.live !== `${student} ${L(key)} ${L("il5.s2.reconcile.stem")}`) fail(`live "${s.live}"`);
            if (!s.rail.includes(L(`il5.s2.predict.opt${predict}`)) || !s.rail.includes(L(`il5.s2.why.opt${why}`))) fail("prediction or reason not echoed");
            const before = await measure("before the pick");
            await d.poke(`[data-reconcile="${reconcile}"]`);
            s = await d.snap();
            if (JSON.stringify(s.evidence.map((e) => e.picked)) !== JSON.stringify([reconcile === 0, reconcile === 1])) fail("picked mark");
            if (!s.primary.ready || s.prof !== L("il5.s2.reconcile.explain") || !s.depthToggle || s.nudge) fail("after the pick: Continue, Professor and depth open, no nudge");
            const after = await measure("after the pick");
            const wire = wires.at(-1) === "minus" && reconcile === 0 ? "minus" : "plus";
            await d.clip(wire);
            s = await d.snap();
            if (s.primary.ready || s.lock !== L("il5.s2.explain.lockReconnectBeforeUnfold") || s.nudge !== L("il5.s2.explain.nudgeReconnectBeforeUnfold")) fail(`wire open after the pick: lock "${s.lock}" nudge "${s.nudge}"`);
            const open = await measure("wire open after the pick");
            if (n === 6) await shot("explain-wire-open");
            await d.clip(wire);
            s = await d.snap();
            if (!s.primary.ready || s.nudge || s.lock) fail("reconnected: Continue opens again");
            sizes[id] = [before, after, open];
          }
        }
      }
    }
    t.eq(n, 64, "all 64 combinations played (16 pairs x 2 reconcile picks x 2 test routes)");
    t.none(bad, "every combination: pair line, Student line, live line, locks and nudges, and a rail that fits before the pick, after it and with a wire open");
    t.note("worstRailOverflow", worst);
    t.note("railOverflow", sizes);
  });
}

gate("s3-trace-then-switch", {}, async ({ t, page, d, shot }) => {
  await d.toS3();
  let s = await d.snap();
  t.eq([s.heading, s.pill, s.sw, s.live], [SCREEN_OF(3), L("il5.status.closedCircuit"), true, L("il5.s3.entryLive")], "Screen 3 opens on the same lamp, switch still on");
  t.eq([s.chips, s.primary.ready, s.lock, s.depthLocked], [{ trace: "todo", switch: "todo" }, false, L("il5.s3.lockContinue"), true], "both jobs needed, Continue and depth locked");
  t.eq(await page.evaluate(() => document.querySelectorAll(".il-hit-clip").length), 0, "Screen 3 has no clip controls");
  await d.poke('.il-hit-seg[data-seg="2"]');
  await d.poke('.il-hit-seg[data-seg="3"]');
  await d.poke('.il-hit-seg[data-seg="1"]');
  t.eq((await d.snap()).traced, 0, "a later segment pressed first is ignored");
  await d.poke('.il-hit-seg[data-seg="0"]');
  await d.poke('.il-hit-seg[data-seg="0"]');
  s = await d.snap();
  t.eq([s.traced, s.live], [1, `${L("il5.s3.seg1Aria")}.`], "segment 1 traces once; pressing it again does nothing");
  await d.poke('.il-hit-seg[data-seg="1"]');
  await d.act("trace");
  t.eq((await d.snap()).traced, 3, "segments and the Trace next segment button share one order");
  await d.act("trace");
  s = await d.snap();
  t.eq([s.traced, s.chips, s.nudge, s.primary.ready, s.depthLocked, s.prof], [4, { trace: "done", switch: "todo" }, L("il5.s3.nudgeSwitch"), false, true, null], "trace only: no credit, the line asks for the switch");
  t.eq(s.live, `${L("il5.s3.seg4Aria")}. ${L("il5.s3.liveTraced")} ${L("il5.s3.nudgeSwitch")}`, "trace finished is announced with what is missing");
  await d.act("trace");
  t.eq((await d.snap()).traced, 4, "a fifth trace press does nothing");
  await d.primary();
  t.eq((await d.snap()).screen, "s3", "trace only cannot continue");
  await d.sw();
  s = await d.snap();
  t.eq([s.pill, s.live, s.primary.ready, s.bulbLit], [L("il5.status.openCircuit"), `${L("il5.s3.liveOpen")} ${L("il5.s3.nudgeSwitchClose")}`, false, "false"], "switch off: open circuit, lamp off, still locked");
  t.eq(s.nudge, L("il5.s3.nudgeSwitchClose"), "open seen: the line asks for the closed circuit only");
  await shot("s3-open");
  await d.sw();
  s = await d.snap();
  t.eq([s.pill, s.chips, s.primary.ready, s.prof, s.depthToggle, s.nudge], [L("il5.status.closedCircuit"), { trace: "done", switch: "done" }, true, L("il5.s3.explain"), true, null], "off then on: both jobs done, Professor explains, depth and Continue open");
  t.eq(s.live, `${L("il5.s3.liveClosed")} ${L("il5.s3.explain")}`, "closing the circuit is announced with the explanation");
  t.lacks(s.rail, XP_WORDS, "Screen 3 shows no XP");
});

gate("s3-switch-then-trace-keys", {}, async ({ t, page, d }) => {
  await d.passS1();
  await d.passS2({ wires: ["minus"], leaveOff: true });
  let s = await d.snap();
  t.eq([s.pill, s.sw], [L("il5.status.openCircuit"), false], "a rocker left off carries into the loop model as an open circuit");
  await d.sw();
  s = await d.snap();
  t.eq([s.chips.switch, s.primary.ready], ["todo", false], "one flip is not a comparison");
  await d.sw();
  s = await d.snap();
  t.eq([s.chips, s.nudge, s.primary.ready, s.depthLocked], [{ trace: "todo", switch: "done" }, L("il5.s3.nudgeTrace"), false, true], "switch only: no credit, the line asks for the trace");
  await d.primary();
  t.eq((await d.snap()).screen, "s3", "switch only cannot continue");
  // Keyboard trace: segment buttons with Enter and Space, then the rail button.
  await page.locator('.il-hit-seg[data-seg="1"]').focus();
  await page.keyboard.press("Enter");
  t.eq((await d.snap()).traced, 0, "Enter on a later segment does nothing");
  await page.locator('.il-hit-seg[data-seg="0"]').focus();
  await page.keyboard.press("Enter");
  await page.locator('.il-hit-seg[data-seg="1"]').focus();
  await page.keyboard.press("Space");
  await page.locator('[data-action="trace"]').focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  s = await d.snap();
  t.eq([s.traced, s.chips, s.primary.ready, s.pill], [4, { trace: "done", switch: "done" }, true, L("il5.status.openCircuit")], "keyboard trace finishes the screen (switch may stay off)");
  t.eq(await page.evaluate(() => [...document.querySelectorAll(".il-hit-seg")].map((b) => b.getAttribute("aria-pressed")).join(",")), "true,true,true,true", "segment buttons report pressed");
  await d.primary();
  await d.waitScreen("s4");
  s = await d.snap();
  t.eq([s.pill, s.sw, s.open, s.heading], [L("il5.status.lampDarkSwitchOn"), true, [GUIDED], SCREEN_OF(4)], "Screen 4 always starts switch on, lamp dark, return clip loose");
});

gate("s3-drag-trace", {}, async ({ t, page, d, shot }) => {
  await d.toS3();
  // Nothing but a pressed pointer on the path, in loop order, traces.
  await mousePath(page, WIRE_PATH, { press: false });
  t.eq((await d.snap()).traced, 0, "moving over the whole loop without pressing traces nothing");
  await mousePath(page, [SEG_BADGES[2], { x: 540, y: 120 }, { x: 540, y: 400 }, SEG_BADGES[3]]);
  t.eq((await d.snap()).traced, 0, "a drag that starts on segment 3 traces nothing");
  await mousePath(page, [SEG_BADGES[3], { x: 540, y: 400 }, { x: 540, y: 120 }, SEG_BADGES[2], { x: 340, y: 120 }, { x: 320, y: 45.8 }, { x: 300, y: 110 }]);
  let s = await d.snap();
  t.eq([s.traced, s.sw], [0, true], "a drag backwards from segment 4 to segment 2 traces nothing and flips nothing");
  await mousePath(page, WIRE_PATH.slice(0, 3));
  s = await d.snap();
  t.eq([s.traced, s.live], [1, `${L("il5.s3.seg1Aria")}.`], "a pressed drag along the plus wire traces segment 1");
  await mousePath(page, WIRE_PATH.slice(2));
  s = await d.snap();
  t.eq([s.traced, s.chips, s.sw], [4, { trace: "done", switch: "todo" }, true], "a pressed drag along the wires, through the bulb and past the switch traces the rest in order (the switch is not flipped)");
  t.eq(s.live, `${L("il5.s3.seg4Aria")}. ${L("il5.s3.liveTraced")} ${L("il5.s3.nudgeSwitch")}`, "the finished drag trace is announced with what is missing");
  t.eq([s.primary.ready, s.nudge], [false, L("il5.s3.nudgeSwitch")], "a drag trace alone earns nothing: Continue still needs the switch");
  await shot("s3-drag-traced");
  await d.primary();
  t.eq((await d.snap()).screen, "s3", "trace only cannot continue");
  // Badge to badge, and a press on the next badge.
  await d.reload();
  await d.toS3();
  const first = await artPoint(page, SEG_BADGES[0]);
  await page.mouse.move(first.x, first.y);
  await page.mouse.down();
  await d.settle();
  t.eq((await d.snap()).traced, 1, "pressing down on the next badge traces it at once");
  await page.mouse.up();
  await d.settle();
  t.eq((await d.snap()).traced, 1, "the click that ends that press does not trace a second segment");
  await mousePath(page, [SEG_BADGES[1], SEG_BADGES[3], SEG_BADGES[2]]);
  t.eq((await d.snap()).traced, 3, "a drag from badge 2 over badge 4 to badge 3 traces 2 and 3 (badge 4 came out of order)");
  await mousePath(page, [SEG_BADGES[2], SEG_BADGES[3]]);
  t.eq((await d.snap()).traced, 4, "badge to badge finishes the trace");
  await d.sw();
  await d.sw();
  s = await d.snap();
  t.eq([s.chips, s.primary.ready], [{ trace: "done", switch: "done" }, true], "drag trace plus the switch comparison opens Continue");
});

gate("s4-no-credit", {}, async ({ t, page, d, shot }) => {
  await d.toS4();
  let s = await d.snap();
  t.eq([s.live, s.prof, s.profSteps, s.lockedChip], [L("il5.s4.entryLive"), L("il5.s4.textModel"), ["todo", "todo"], true], "Screen 4 entry: Professor's trace first, controls locked");
  t.eq([s.primary.ready, s.lock, s.target, s.profSwitch], [false, L("il5.s4.lockContinue"), false, false], "Continue locked; nothing rings the loose clip before the trace");
  gapChecks(t, await gapProbe(page), "Screen 4 entry");
  await d.clip(GUIDED);
  await d.sw();
  await d.clip("lampIn");
  s = await d.snap();
  t.eq([s.open, s.sw], [[GUIDED], true], "clips and switch are locked before the trace");
  await d.primary();
  t.eq((await d.snap()).screen, "s4", "the repair cannot be skipped");
  await d.act("prof-trace");
  s = await d.snap();
  t.eq([s.profSteps, s.profSwitch, s.target, s.live], [["current", "todo"], true, false, `${L("il5.s4.step1Label")}.`], "step 1 rings the switch");
  await d.clip(GUIDED);
  t.eq((await d.snap()).open, [GUIDED], "clips stay locked during step 1");
  await shot("s4-step1");
  await page.waitForSelector(".il5-target", { timeout: 6000 });
  s = await d.snap();
  t.eq([s.profSteps, s.profBtn, s.prof, s.lockedChip, s.prompt], [["done", "done"], false, L("il5.s4.textRepair"), false, L("il5.s4.prompt")], "step 2 follows by itself, then the repair opens");
  t.eq(s.live, `${L("il5.s4.liveModelDone")} ${L("il5.s4.prompt")}`, "the worked trace result is announced when the sweep ends, with the one live action");
  t.eq(s.lock, L("il5.s4.lockCloseCircuit"), "after the trace the lock line asks only for the circuit");
  t.ok(s.focus !== "body", "focus is kept inside the lesson when the trace button goes", s.focus);
  // Detour 1: switch off, then the clip. The line follows the loop as it stands.
  await d.sw();
  s = await d.snap();
  t.eq([s.s4line, s.pill, s.target, s.prompt], [L("il5.s4.wrongSwitch"), L("il5.status.lampOff"), true, L("il5.s4.promptSwitchAndReturn")], "switch off: targeted line and chip; the ring stays on the clip that is still open");
  await d.clip(GUIDED);
  s = await d.snap();
  t.eq([s.open, s.primary.ready, s.bulbLit], [[], false, "false"], "no credit: clip closed with the switch off");
  t.eq([s.s4line, s.prompt, s.target], [L("il5.s4.wrongSwitchAfterFix"), L("il5.s4.promptSwitchOn"), false], "the line and the prompt now ask for the switch (not for a clip that is already on); the ring is gone");
  t.eq(s.live, `${fill(L("il5.clip.stateClosed"), { name: CLIP_NAME[GUIDED] })} ${L("il5.s4.wrongSwitchAfterFix")}`, "that state is announced");
  await shot("s4-clip-on-switch-off");
  await d.sw();
  s = await d.snap();
  t.eq([s.primary.ready, s.s4line, s.pill, s.target, s.prompt], [true, L("il5.s4.successRestored"), L("il5.status.closedCircuit"), false, L("il5.s4.promptSolved")], "restored after a detour: the plainer success line");
  await d.clip(GUIDED);
  await d.sw();
  s = await d.snap();
  t.eq([s.open, s.sw, s.lit], [[], true, true], "the repaired bench is locked");
  await shot("s4-restored");
  t.lacks(s.rail, XP_WORDS, "Screen 4 shows no XP");
});

gate("s4-other-clip", { reduced: true }, async ({ t, page, d }) => {
  await d.toS4();
  await d.act("prof-trace");
  await d.settle(300);
  let s = await d.snap();
  t.eq([s.profSteps, s.profBtn, s.target, s.open, s.lockedChip], [["current", "todo"], true, false, [GUIDED], true], "reduced motion: step 1 is a static highlight, bench locked");
  await d.clip(GUIDED);
  t.eq((await d.snap()).open, [GUIDED], "reduced motion: clips locked on step 1");
  await page.waitForSelector(".il5-target", { timeout: 6000 });
  s = await d.snap();
  t.eq([s.profSteps, s.target, s.profBtn, s.lockedChip, s.sweeps, s.sweepAnims], [["done", "done"], true, false, false, 0, 0], "reduced motion: step 2 and the target follow by themselves with nothing sweeping, then the repair opens");
  t.eq(s.live, `${L("il5.s4.liveModelDone")} ${L("il5.s4.prompt")}`, "reduced motion: the result is announced with the one live action");
  await d.clip("switchBattery");
  s = await d.snap();
  t.eq([s.s4line, s.open.sort(), s.target], [L("il5.s4.wrongOtherClip"), [GUIDED, "switchBattery"].sort(), true], "another clip opened: targeted line");
  t.eq(s.live, `${fill(L("il5.clip.stateOpen"), { name: CLIP_NAME.switchBattery })} ${L("il5.s4.wrongOtherClip")}`, "the detour is announced");
  await d.clip(GUIDED);
  s = await d.snap();
  t.eq([s.primary.ready, s.lit, s.target], [false, false, false], "no credit: the loose clip closed while another is open; the ring leaves the closed clip");
  t.eq([s.s4line, s.prompt], [L("il5.s4.wrongOtherClipAfterFix"), L("il5.s4.promptCloseLoop")], "the line and the prompt ask for every open clip");
  await d.sw();
  s = await d.snap();
  t.eq([s.s4line, s.prompt], [L("il5.s4.wrongSwitchAndOtherClip"), L("il5.s4.promptSwitchAndAllClips")], "switch off as well: the line and the chip name both");
  await d.sw();
  t.eq((await d.snap()).s4line, L("il5.s4.wrongOtherClipAfterFix"), "switch back on: the remaining gap again");
  await d.clip("switchBattery");
  s = await d.snap();
  t.eq([s.primary.ready, s.s4line], [true, L("il5.s4.successRestored")], "every clip closed: restored line (not the clean success)");
  t.eq(await page.evaluate(() => document.querySelector(".il5-root").dataset.reducedMotion), "true", "reduced motion is detected");
});

gate("s4-clean", {}, async ({ t, d, shot }) => {
  await d.toS4();
  await d.profTrace();
  await shot("s4-target");
  await d.clip(GUIDED);
  const s = await d.snap();
  t.eq([s.s4line, s.primary.ready, s.target, s.promptDone, s.prompt], [L("il5.s4.success"), true, false, "true", L("il5.s4.promptSolved")], "a clean repair gets the trace-method success line and the solved chip");
  t.eq(s.live, `${fill(L("il5.clip.stateClosed"), { name: CLIP_NAME[GUIDED] })} ${L("il5.s4.success")}`, "the repair is announced");
  await d.primary();
  await d.waitScreen("s5");
  t.eq((await d.snap()).live, L("il5.s5.entryLive"), "Screen 5 entry is announced");
});

// The animated worked trace cannot be rushed: hammering the button, the loose clip and the switch changes nothing
// until the sweep has reached the gap.
gate("s4-rapid-input", {}, async ({ t, page, d }) => {
  await d.toS4();
  const started = Date.now();
  await d.act("prof-trace");
  const seen = [];
  let bursts = 0;
  let s;
  for (;;) {
    await d.sameTick(['[data-action="prof-trace"]', `.il-hit-clip[data-clip="${GUIDED}"]`, '[data-control="switch"]', '[data-action="prof-trace"]', '[data-primary="true"]']);
    bursts += 1;
    s = await d.snap();
    const steps = s.profSteps.join(",");
    if (seen.at(-1) !== steps) seen.push(steps);
    // The first burst that lands after the sweep may legitimately close the clip and, in the same tick, press the
    // Continue that the repair just opened: that ends the loop.
    if (s.ring || s.open.join() !== GUIDED || !s.sw || s.screen !== "s4" || Date.now() - started > 9000) break;
    await d.settle(30);
  }
  const ms = Date.now() - started;
  t.ok(ms >= 2300 && ms < 9000, `nothing on the bench changed for ${bursts} bursts of presses on the button, the loose clip, the switch and Continue: the repair opens only after both waits (about 2.4 s)`, `${ms} ms, open ${s.open}, switch ${s.sw}`);
  t.eq(seen.slice(0, 2), ["current,todo", "done,current"], "the trace still shows step 1, then step 2");
  t.note("rapidInput", { bursts, ms, endedOn: s.screen });
  if (s.screen === "s5") {
    t.eq([s.heading, s.open.length], [SCREEN_OF(5), 1], "the burst that landed after the trace repaired the clip and pressed the Continue it opened: Screen 5, one fresh fault");
  } else {
    if (s.open.length) await d.clip(GUIDED);
    s = await d.snap();
    t.eq([s.s4line, s.sw, s.open, s.primary.ready], [L("il5.s4.success"), true, [], true], "one press on the loose clip after the trace repairs it cleanly; the switch was never flipped");
  }
});

// Professor's trace and the target ring follow the loop as it stands: never a line across an open clip or the open
// switch, never a ring on a clip that is already on.
for (const [tag, mode] of [
  ["normal", {}],
  ["reduced", { reduced: true }],
]) {
  gate(`s4-stale-overlays-${tag}`, mode, async ({ t, page, d, shot }) => {
    await d.toS4();
    await d.profTrace();
    await d.settle(1300);
    const check = async (where, ring) => {
      const o = await overlayProbe(page, ".il5-prof-trace path");
      const s = await d.snap();
      t.ok(o.bad.length === 0 && o.paths >= 2 && o.length > 100, `${where}: the trace is drawn and stops at every gap`, `${o.paths} paths, ${o.length} long, ${o.bad.join(" | ")}`);
      t.eq(s.ring, ring, `${where}: target ring ${ring ? "on the open return clip" : "gone"}`);
      gapChecks(t, await gapProbe(page), where);
    };
    await check("return clip loose", true);
    for (const id of CLIP_IDS.filter((c) => c !== GUIDED)) {
      await d.clip(id);
      await check(`${id} also open`, true);
      await d.clip(id);
    }
    await d.sw();
    await check("switch off", true);
    await d.clip("batteryMinus");
    await check("switch off and battery minus open", true);
    await shot("s4-trace-two-gaps-switch-off");
    await d.sw();
    // The return clip closed while another gap is open: the trace runs through it to the real gap.
    await d.clip(GUIDED);
    await check("return clip on, battery minus open", false);
    await shot("s4-trace-other-gap");
    await d.clip("lampIn");
    await check("return clip on, two other clips open", false);
    await d.sw();
    await check("return clip on, two other clips open, switch off", false);
    await d.clip("lampIn");
    await d.clip("batteryMinus");
    await check("every clip on, switch off", false);
    await d.clip(GUIDED);
    await check("return clip opened again, switch off", true);
    await d.sw();
    await d.clip(GUIDED);
    const s = await d.snap();
    t.eq([s.s4line, s.ring, s.primary.ready], [L("il5.s4.successRestored"), false, true], "repaired after the detours");
  });
}

// ── Gates: Screen 5 ───────────────────────────────────────────────────────────

gate("s5-entry-no-cue", {}, async ({ t, page, d, shot }) => {
  await d.toS5();
  let s = await checkNoCue(t, page, d, "Screen 5 entry");
  t.eq([s.heading, s.progress, s.segs, s.text, s.primary], [SCREEN_OF(5), SCREEN_OF(5), "ddddc", L("il5.s5.text"), null], "Screen 5 of 5, canonical task text, no Continue");
  await shot("s5-entry");
  const loose = s.open[0];
  // Free experimentation: the pill and the observation never name a gap.
  const other = CLIP_IDS.find((id) => id !== loose && PLUS.has(id) !== PLUS.has(loose));
  await d.clip(other);
  s = await d.snap();
  t.eq([s.pill, s.observation], [L("il5.status.lampDarkSwitchOn"), L("il5.s5.neutralStillDark")], "two open clips read the same as one");
  t.eq(s.live, `${fill(L("il5.clip.stateOpen"), { name: CLIP_NAME[other] })} ${L("il5.s5.neutralStillDark")}`, "the live line reports only the learner's own change");
  await d.sw();
  s = await d.snap();
  t.eq([s.pill, s.hint, s.region], [L("il5.status.lampOff"), null, null], "switch off: Switch off · Lamp off, still no hint");
  await d.clip(loose);
  s = await d.snap();
  t.eq([s.solved, s.observation], [null, L("il5.s5.neutralStillDark")], "closing the loose clip with the switch off and another clip open solves nothing");
  await d.sw();
  t.eq((await d.snap()).solved, null, "switch on with the other clip open: still dark");
  await d.clip(other);
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("il5.s5.xpUnaided")]], "exploring costs nothing: fixed without hints is unaided");
});

gate("s5-unaided-then-practice", {}, async ({ t, page, d, shot }) => {
  await d.toS5();
  const first = (await d.snap()).open[0];
  await d.solve();
  let s = await d.snap();
  t.eq(s.solved, { outcome: "unaided", line: L("il5.s5.solvedUnaided") }, "first independent repair without hints: unaided line");
  t.eq([s.results, s.pill, s.bulbLit], [[L("il5.s5.xpUnaided")], L("il5.status.closedCircuit"), "true"], "this run +30 XP, no session-best line, lamp lit");
  t.eq([s.insets, s.upnext, s.comingSoon, s.restart, s.deal], [true, L("il5.s5.nextMystery"), "true", true, L("il5.s5.practiceAnotherBtn")], "book restored, plastic vs copper teaser, next lesson Coming soon (disabled), Replay from start");
  t.eq(s.live, `${fill(L("il5.clip.stateClosed"), { name: CLIP_NAME[first] })} ${L("il5.s5.solvedUnaided")} ${L("il5.s5.bookRestoredLive")} ${L("il5.s5.xpUnaided")}`, "the result is announced");
  t.eq([s.hintBtn, s.skip, s.focus], [null, false, "il5-heading"], "no hint button once solved; focus on the heading above the result");
  await shot("s5-solved-unaided");
  // Solved bench locks.
  await d.clip(first);
  await d.clip("lampOut");
  await d.sw();
  await d.act("coming-soon");
  s = await d.snap();
  t.eq([s.open, s.sw, s.solved?.outcome, s.results, s.screen], [[], true, "unaided", [L("il5.s5.xpUnaided")], "s5"], "the solved bench and the Coming soon button are locked");
  // Unaided mastery is earned once. Every later fault is practice, hints or not, on unseen spots too.
  const dealt = [first];
  for (const hinted of [false, true, false, true]) {
    await d.act("deal");
    s = await checkNoCue(t, page, d, `practice fault ${dealt.length}`);
    t.ok(s.open[0] !== dealt.at(-1), "the next fault is in a different spot", `${dealt.at(-1)} -> ${s.open[0]}`);
    dealt.push(s.open[0]);
    t.eq([s.text, s.live, s.focus], [L("il5.s5.replayTextPracticeMastered"), `${L("il5.s5.replayTextPracticeMastered")} ${L("il5.s5.neutralInitial")}`, "il5-heading"], "after unaided mastery the next fault is extra practice, and says so");
    if (hinted) await d.act("hint");
    await d.solve();
    s = await d.snap();
    t.eq(s.solved, { outcome: "practice", line: L(hinted ? "il5.s5.solvedPracticeMasteredAssisted" : "il5.s5.solvedPracticeMasteredNoHint") }, `practice ${hinted ? "with a hint" : "without hints"}: practice line`);
    t.eq([s.results, s.deal], [[L("il5.s5.xpPracticeMastered"), L("il5.s5.bestUnaided")], L("il5.s5.practiceAnotherBtn")], "no XP for this run; Session best +30 (unaided) kept");
    t.lacks(s.rail, ["This run: +30", "This run: +25"], "mastery is never paid twice");
    await railFits(t, page, "practice solved");
  }
  await shot("s5-practice-mastered");
  t.note("dealt", dealt);
  // Replay from start: still practice.
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  t.eq([s.text, s.live], [L("il5.s5.replayTextPracticeMastered"), `${L("il5.s5.replayTextPracticeMastered")} ${L("il5.s5.neutralInitial")}`], "after Replay from start, Screen 5 is extra practice");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["practice", [L("il5.s5.xpPracticeMastered"), L("il5.s5.bestUnaided")]], "a replayed run cannot earn unaided mastery again");
});

gate("s5-hints-assisted", {}, async ({ t, page, d, shot }) => {
  await d.toS5();
  const loose = (await d.snap()).open[0];
  const side = PLUS.has(loose) ? "plus" : "minus";
  await d.act("hint");
  let s = await d.snap();
  t.eq([s.hint, s.region, s.hintBtn, s.live], [{ level: "1", text: L("il5.s5.hint1") }, null, L("il5.s5.moreHelpBtn"), L("il5.s5.hint1")], "hint 1: method only, no band");
  t.lacks(s.rail, Object.values(CLIP_NAME), "hint 1 names no clip");
  await shot("s5-hint1");
  await d.act("hint");
  s = await d.snap();
  t.eq([s.hint, s.region, s.hintBtn], [{ level: "2", text: L(side === "plus" ? "il5.s5.hint2Plus" : "il5.s5.hint2Minus") }, side, null], "hint 2: the whole wire run on the loose side; no third hint");
  t.eq(await regionClips(page), CLIP_IDS.filter((id) => PLUS.has(id) === (side === "plus") && id !== loose), "the band covers every connected clip on that side (the whole run, never one clip)");
  const band = await overlayProbe(page, ".il5-hint-band");
  t.ok(band.bad.length === 0 && band.paths >= 2 && band.length > 60, "the band's tint stops on both sides of the gap too (it never bridges it)", `${band.paths} paths, ${band.length} long, ${band.bad.join(" | ")}`);
  const line = await overlayProbe(page, ".il5-hint-line");
  t.ok(line.bad.length === 0 && line.paths >= 2 && line.length > 60, "the band's dashed centre line stops on both sides of the gap (it never bridges it)", `${line.paths} paths, ${line.length} long, ${line.bad.join(" | ")}`);
  gapChecks(t, await gapProbe(page), "hint 2");
  t.eq(await page.evaluate(() => document.querySelectorAll(".il5-target").length), 0, "no ring on the loose clip");
  t.lacks(s.rail, Object.values(CLIP_NAME), "hint 2 names no clip");
  const cue = await cueProbe(page);
  t.eq([cue.btnSigs.length, cue.artSigs.length], [1, 1], "with hints shown every clip is still drawn and marked the same");
  await shot("s5-hint2");
  await d.sw();
  s = await d.snap();
  t.eq([s.hint?.text, s.region], [L("il5.s5.hint2Switch"), null], "hint 2 with the switch off: switch first, no band");
  await d.sw();
  const other = CLIP_IDS.find((id) => id !== loose);
  await d.clip(other);
  s = await d.snap();
  t.eq([s.hint?.text, s.region], [L("il5.s5.hint2Both"), null], "hint 2 with two clips open: no band");
  await d.clip(other);
  await d.solve();
  s = await d.snap();
  t.eq(s.solved, { outcome: "assisted", line: L("il5.s5.solvedAssisted") }, "solved after hints: assisted line");
  t.eq([s.results, s.deal], [[L("il5.s5.xpAssisted")], L("il5.s5.tryFreshBtn")], "this run +25 XP, never +30; a fresh fault is offered");
  t.lacks(s.rail, ["+30"], "no unaided XP anywhere after hints");
  await shot("s5-solved-assisted");
  await d.act("deal");
  s = await checkNoCue(t, page, d, "fresh fault after an assisted solve");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results, s.deal], ["unaided", [L("il5.s5.xpUnaided")], L("il5.s5.practiceAnotherBtn")], "the fresh fault without hints earns unaided mastery");
  // Mastery is earned: a later hinted run is practice and the session best stays.
  await d.act("deal");
  await d.act("hint");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "practice", line: L("il5.s5.solvedPracticeMasteredAssisted") }, [L("il5.s5.xpPracticeMastered"), L("il5.s5.bestUnaided")]], "a later hinted run is practice and keeps Session best +30 (unaided)");
  t.lacks(s.rail, ["This run: +25", "This run: +30"], "no XP line for the practice run");
});

gate("s5-hint-latch", { query: "?review=1" }, async ({ t, page, d, shot }) => {
  await d.toS5();
  const loose = (await d.snap()).open[0];
  await d.act("hint");
  await d.act("skip");
  let s = await d.snap();
  t.eq([s.text, s.results, s.deal, s.restart, s.solved, s.skip], [L("il5.s5.skippedRecap"), [L("il5.s5.xpSkipped")], null, true, null, false], "Next page on Screen 5: skipped recap, This run 0 XP, no deal, Replay from start only");
  t.eq(s.live, L("il5.s5.skippedRecap"), "the skip is announced");
  t.lacks(s.rail, ["+30", "+25"], "a skipped run shows no XP");
  await d.clip(loose);
  await d.sw();
  s = await d.snap();
  t.eq([s.open, s.sw, s.hintBtn], [[loose], true, null], "the skipped bench is locked and offers no hint");
  await shot("s5-skipped");
  await d.act("restart");
  s = await d.snap();
  t.eq([s.screen, s.heading, s.pill, s.focus], ["s1", SCREEN_OF(1), L("il5.status.lampOff"), "il5-heading"], "Replay from start returns to Screen 1, switch off, focus on the heading");
  await d.toS5();
  s = await d.snap();
  t.eq([s.open, s.hint?.level], [[loose], "1"], "the unsolved fault comes back in the same spot with its hint still showing");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["assisted", [L("il5.s5.xpAssisted")]], "the hint taken before the skip and the restart still makes it assisted");
  t.lacks(s.rail, ["+30"], "no unaided XP after a hint, a skip and a restart");
});

gate("s5-skip-zero", { query: "?review=1" }, async ({ t, d, shot }) => {
  let s = await d.snap();
  t.eq(s.skip, true, "review mode shows Next page in the top bar");
  for (const n of [2, 3, 4, 5]) {
    await d.act("skip");
    s = await d.snap();
    t.eq([s.screen, s.heading], [`s${n}`, SCREEN_OF(n)], `Next page reaches Screen ${n} of 5`);
  }
  const loose = s.open[0];
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results, s.deal, s.text, s.upnext], [{ outcome: "skipped", line: L("il5.s5.skippedPriorSolved") }, [L("il5.s5.xpSkipped")], null, null, L("il5.s5.nextMystery")], "a run that skipped earlier screens earns nothing even when repaired: one line that says why, 0 XP, no deal");
  t.lacks(s.rail, [L("il5.s5.skippedRecap"), L("il5.s5.solvedUnaided")], "the lit lamp is not described as an unsolved preview or as mastery");
  t.lacks(s.rail, ["+30", "+25"], "no XP on a skipped run");
  await shot("s5-skipped-solved");
  await d.sameTick(['[data-action="restart"]', '[data-action="restart"]']);
  await d.settle(120);
  s = await d.snap();
  t.eq([s.screen, s.skip], ["s1", true], "Replay from start (double click) lands on Screen 1");
  await d.toS5();
  s = await d.snap();
  t.ok(s.open.length === 1 && s.open[0] !== loose, "the replay deals a fresh spot", `${loose} -> ${s.open.join(",")}`);
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("il5.s5.xpUnaided")]], "a full unskipped replay on a fresh fault earns unaided mastery");
});

// Five assisted solves use up the five spots: the fifth says so, and everything after is practice.
for (const [tag, mode] of [
  ["", {}],
  ["-forced-reduced", { forced: true, reduced: true }],
]) {
  gate(`s5-exhausted${tag}`, { width: 1280, height: 640, ...mode, timeout: 300000 }, async ({ t, page, d, shot }) => {
    await d.toS5();
    const dealt = [];
    for (let n = 1; n <= 9; n += 1) {
      let s = await d.snap();
      const loose = s.open[0];
      dealt.push(loose);
      const practice = n > 5;
      const hinted = !practice || n === 7 || n === 9;
      if (practice) {
        if (n === 6) s = await checkNoCue(t, page, d, "first practice fault");
        t.eq([s.text, s.open.length, s.hint, s.region], [L("il5.s5.replayTextPractice"), 1, null, null], `deal ${n}: practice text, one loose clip, no cue`);
      }
      if (hinted) {
        await d.act("hint");
        await d.act("hint");
        await railFits(t, page, `deal ${n} with both hints`);
      }
      await d.solve();
      s = await d.snap();
      if (n < 5) t.eq([s.solved, s.results, s.deal], [{ outcome: "assisted", line: L("il5.s5.solvedAssisted") }, [L("il5.s5.xpAssisted")], L("il5.s5.tryFreshBtn")], `deal ${n} (${loose}): assisted, +25, a fresh fault is offered`);
      else if (n === 5) t.eq([s.solved, s.results, s.deal], [{ outcome: "assisted", line: L("il5.s5.solvedAssistedExhausted") }, [L("il5.s5.xpAssisted")], L("il5.s5.practiceAnotherBtn")], `deal 5 (${loose}): the last unseen spot solved with hints says every spot has appeared and offers practice, not a fresh fault`);
      else t.eq([s.solved, s.results, s.deal], [{ outcome: "practice", line: L(hinted ? "il5.s5.solvedPracticeAssisted" : "il5.s5.solvedPracticeNoHint") }, [L("il5.s5.xpPracticeOnly"), L("il5.s5.bestAssisted")], L("il5.s5.practiceAnotherBtn")], `deal ${n} (${loose}): practice repeat${hinted ? " with hints" : ""}, no XP, session best +25 kept`);
      t.lacks(s.rail, ["+30"], `deal ${n}: no unaided XP`);
      await railFits(t, page, `deal ${n} solved`);
      if (n === 5) await shot("s5-assisted-exhausted");
      if (n === 6) await shot("s5-practice-solved");
      // A double click on the deal button deals once.
      await d.sameTick(['[data-action="deal"]', '[data-action="deal"]']);
      await d.settle(120);
    }
    t.eq([...dealt.slice(0, 5)].sort(), [...MASTERY].sort(), "the first five deals are the five mastery spots, each once (double clicks never burn a spot)");
    t.ok(!dealt.includes(GUIDED), "the guided clip is never dealt");
    t.none(dealt.slice(1).map((id, i) => (id === dealt[i] ? `deal ${i + 2} repeats ${id}` : null)).filter(Boolean), "no deal repeats the clip dealt just before it");
    t.note("dealt", dealt);
    // Replay from start keeps what the session has seen: Screen 5 comes back as practice.
    await d.solve();
    await d.act("restart");
    await d.toS5();
    let s = await d.snap();
    t.eq([s.text, s.live, s.open.length], [L("il5.s5.replayTextPractice"), `${L("il5.s5.replayTextPractice")} ${L("il5.s5.neutralInitial")}`, 1], "after Replay from start with every spot seen, Screen 5 is a practice fault");
    await d.solve();
    s = await d.snap();
    t.eq([s.solved?.outcome, s.results], ["practice", [L("il5.s5.xpPracticeOnly"), L("il5.s5.bestAssisted")]], "the replayed practice fault never certifies and keeps the session best");
    t.lacks(s.rail, ["This run: +30", "This run: +25"], "no new XP on an exhausted setup");
  });
}

// A solve in a skipped run certifies nothing, so it does not use up its spot: after five of them a clean run still
// gets a fresh fault and earns unaided mastery.
gate("s5-skipped-pool", { query: "?review=1", reduced: true, timeout: 300000 }, async ({ t, d, shot }) => {
  const dealt = [];
  for (let n = 1; n <= 5; n += 1) {
    for (let i = 0; i < 4; i += 1) await d.act("skip");
    let s = await d.snap();
    dealt.push(s.open[0]);
    await d.solve();
    s = await d.snap();
    t.eq([s.solved, s.results, s.deal], [{ outcome: "skipped", line: L("il5.s5.skippedPriorSolved") }, [L("il5.s5.xpSkipped")], null], `skipped run ${n} (${dealt.at(-1)}): lit, 0 XP, no deal`);
    if (n === 1) await shot("s5-skipped-solved");
    await d.act("restart");
  }
  t.note("dealtInSkippedRuns", dealt);
  await d.toS5();
  let s = await d.snap();
  t.eq([s.text, s.live, s.open.length], [L("il5.s5.text"), L("il5.s5.entryLive"), 1], "after five skipped solves a clean run still gets a real fault (not practice)");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved, s.results], [{ outcome: "unaided", line: L("il5.s5.solvedUnaided") }, [L("il5.s5.xpUnaided")]], "and earns unaided mastery, +30");
});

// ── Gates: same tick, locks, interruptions ────────────────────────────────────

gate("tick-hint-then-solve", { reduced: true }, async ({ t, d }) => {
  await d.toS5();
  const loose = (await d.snap()).open[0];
  await d.sameTick(['[data-action="hint"]', `.il-hit-clip[data-clip="${loose}"]`]);
  await d.settle(120);
  const s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["assisted", [L("il5.s5.xpAssisted")]], "Show hint and the fix in one tick: assisted, +25");
  t.lacks(s.rail, ["+30"], "no unaided XP");
});

gate("tick-solve-then-hint", { reduced: true }, async ({ t, d }) => {
  await d.toS5();
  const loose = (await d.snap()).open[0];
  await d.sameTick([`.il-hit-clip[data-clip="${loose}"]`, `.il-hit-clip[data-clip="${loose}"]`, '[data-action="hint"]', '[data-control="switch"]']);
  await d.settle(120);
  let s = await d.snap();
  t.eq([s.solved?.outcome, s.results, s.open, s.sw, s.hint], ["unaided", [L("il5.s5.xpUnaided")], [], true, null], "the fix, a second click, Show hint and the switch in one tick: solved once, unaided, bench locked");
  await d.sameTick(['[data-action="deal"]', '[data-action="hint"]', '[data-action="deal"]']);
  await d.settle(120);
  s = await d.snap();
  t.eq([s.open.length, s.solved, s.hint], [1, null, null], "deal twice in one tick: one fresh fault, no hint");
});

gate("tick-s2", { reduced: true }, async ({ t, d }) => {
  await d.toS2();
  await d.pick("predict", 0);
  await d.sameTick(['[data-primary="true"]', '[data-primary="true"]']);
  await d.settle(120);
  let s = await d.snap();
  t.eq([s.step, s.primary.ready], ["why", false], "a double click on Next moves one step, not two");
  await d.pick("why", 0);
  await d.primary();
  await d.sameTick(['.il-hit-clip[data-clip="minus"]', '[data-control="switch"]', '[data-control="switch"]', '.il-hit-clip[data-clip="minus"]']);
  await d.settle(120);
  s = await d.snap();
  t.eq([s.lit, s.primary.ready], [true, false], "open, switch off, switch on, reconnect in one tick: applied in order, no credit");
  await d.sameTick(['.il-hit-clip[data-clip="minus"]', '.il-hit-clip[data-clip="minus"]', '[data-primary="true"]']);
  await d.settle(120);
  s = await d.snap();
  t.eq([s.step, s.primary.ready, s.lock], ["explain", false, L("il5.s2.lockReconcile")], "a clean open and reconnect then Next in one tick: applied in order, so the cycle counts and then Next moves on (one step only)");
  await d.sameTick(['[data-reconcile="1"]', '[data-reconcile="0"]']);
  await d.settle(120);
  s = await d.snap();
  t.eq(s.evidence.map((e) => e.picked), [false, true], "two reconcile picks in one tick: only the first counts");
});

gate("interrupt-zoom", {}, async ({ t, page, d }) => {
  await d.sw();
  await d.sameTick(['[data-primary="true"]', '[data-primary="true"]']);
  let s = await d.snap();
  t.eq(s.screen, "s1", "Continue starts the zoom into the lamp (Screen 1 still up)");
  t.eq(await page.evaluate(() => !!document.querySelector(".il-zooming")), true, "the fort is zooming");
  t.eq([s.lock, s.primary.ready], [null, false], "during the zoom the button rests without a lock line (the work is done)");
  await d.sw();
  await d.primary();
  await page.keyboard.press("Enter");
  await d.waitScreen("s2");
  await d.settle(700);
  s = await d.snap();
  t.eq([s.screen, s.step, s.sw, s.lit], ["s2", "predict", true, true], "clicks during the zoom change nothing: Screen 2, Predict, switch still on");
  t.eq(s.focus, "il5-heading", "focus lands on the new screen's heading");
});

gate("interrupt-s4-trace", { query: "?review=1" }, async ({ t, page, d }) => {
  await d.toS4();
  await d.sameTick(['[data-action="prof-trace"]', '[data-action="prof-trace"]']);
  await d.settle(100);
  let s = await d.snap();
  t.eq([s.profSteps, s.target, s.lockedChip], [["current", "todo"], false, true], "two presses in one tick stay on step 1 (the second never jumps the switch check)");
  await page.waitForSelector(".il5-target", { timeout: 6000 });
  await d.settle(1500);
  s = await d.snap();
  t.eq([s.profSteps, s.target, s.open, s.screen], [["done", "done"], true, [GUIDED], "s4"], "the trace then runs to its end by itself, once");
  await d.act("skip");
  s = await d.snap();
  t.eq(s.screen, "s5", "Next page leaves Screen 4");
  // A worked trace left mid-way must not fire on Screen 5.
  await d.act("skip");
  await d.act("restart");
  await d.act("skip");
  await d.act("skip");
  await d.act("skip");
  t.eq((await d.snap()).screen, "s4", "back on Screen 4 through the review skip");
  await d.act("prof-trace");
  await d.act("skip");
  const before = await d.snap();
  await d.settle(3000);
  const after = await d.snap();
  t.eq([after.screen, after.open, after.live, after.target, after.hint], ["s5", before.open, before.live, false, null], "leaving Screen 4 on step 1: the pending step never fires on Screen 5");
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
  await go('[data-control="switch"]', "Space", "the fort lamp switch");
  t.eq((await d.snap()).lit, true, "Space on the switch lights the lamp");
  t.eq(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), "solid", "the focused switch shows a focus ring");
  await go('[data-primary="true"]', "Enter", "Continue");
  await d.waitScreen("s2");
  await d.settle(200);
  t.eq((await d.snap()).focus, "il5-heading", "Screen 2: focus on the heading");
  // Screen 2
  await go('input[name="il5-predict"]', "Space", "the prediction options");
  await key("ArrowDown");
  await key("ArrowDown");
  let s = await d.snap();
  t.eq([s.step, s.radios], ["predict", [false, false, true, false]], "Space and arrows pick a prediction without committing");
  await go('[data-primary="true"]', "Enter", "Next");
  await go('input[name="il5-why"]', "Space", "the reason options");
  await key("ArrowDown");
  await go('[data-primary="true"]', "Space", "Test inside the lamp");
  t.eq((await d.snap()).step, "test", "Space on the step button commits");
  await go('.il-hit-clip[data-clip="minus"]', "Space", "the minus-side clip");
  t.eq((await d.snap()).open, ["minus"], "Space opens the wire clip");
  await key("Enter");
  s = await d.snap();
  t.eq([s.open, s.primary.ready], [[], true], "Enter reconnects it: one clean cycle by keyboard");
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
  await go('.il-hit-seg[data-seg="0"]', "Enter", "segment 1");
  await go('[data-action="trace"]', "Enter", "Trace next segment");
  await key("Enter");
  await key("Space");
  await go('[data-control="switch"]', "Space", "the model switch");
  await key("Space");
  s = await d.snap();
  t.eq([s.traced, s.chips, s.primary.ready], [4, { trace: "done", switch: "done" }, true], "Screen 3 finished by keyboard");
  await go('[data-primary="true"]', "Enter", "Continue");
  await d.waitScreen("s4");
  // Screen 4
  await go('[data-action="prof-trace"]', "Enter", "Watch Professor trace");
  await page.waitForSelector(".il5-target", { timeout: 6000 });
  await d.settle(100);
  t.ok((await d.snap()).focus !== "body", "focus stays in the lesson when the worked trace finishes", (await d.snap()).focus);
  await go(`.il-hit-clip[data-clip="${GUIDED}"]`, "Space", "the loose return clip");
  t.eq((await d.snap()).s4line, L("il5.s4.success"), "Space reconnects the loose clip");
  await go('[data-primary="true"]', "Enter", "Continue");
  await d.waitScreen("s5");
  // Screen 5
  const loose = (await d.snap()).open[0];
  const stops = [];
  for (let i = 0; i < 12; i += 1) {
    await page.keyboard.press("Tab");
    const id = await page.evaluate(() => document.activeElement?.dataset?.clip ?? document.activeElement?.dataset?.control ?? document.activeElement?.dataset?.action ?? null);
    if (id) stops.push(id);
  }
  t.eq(stops.filter((id) => CLIP_IDS.includes(id) || id === "switch").slice(0, 7), ["switch", ...CLIP_IDS], "Screen 5 Tab order: switch, then the six clips in loop order (the loose one is not first)");
  await go(`.il-hit-clip[data-clip="${loose}"]`, "Enter", "the loose clip");
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["unaided", [L("il5.s5.xpUnaided")]], "the whole lesson by keyboard ends in unaided mastery");
  t.eq(s.focus, "il5-heading", "focus moves from the locked clip to the heading above the result");
  await shot("keyboard-solved");
  await go('[data-action="coming-soon"]', "Enter", "Coming soon");
  t.eq((await d.snap()).screen, "s5", "Enter on Coming soon does nothing");
  await go('[data-action="deal"]', "Enter", "Practice another fault");
  s = await d.snap();
  t.eq([s.open.length, s.focus], [1, "il5-heading"], "a new fault by keyboard, focus on the heading");
  await d.tabTo('[data-action="hint"]');
  await key("Enter");
  await key("Enter");
  s = await d.snap();
  t.eq(s.hint?.level, "2", "Show hint and More help by keyboard");
  t.ok(s.focus !== "body", "focus stays in the lesson when the hint button goes", s.focus);
});

// ── Gates: geometry and jaws at 1280x640 ──────────────────────────────────────

for (const [tag, mode] of [
  ["normal", {}],
  ["reduced", { reduced: true }],
  ["forced", { forced: true }],
  ["forced-reduced", { forced: true, reduced: true }],
]) {
  gate(`geo-${tag}`, { width: 1280, height: 640, ...mode, timeout: 300000 }, async ({ t, page, d, shot, opts }) => {
    const forced = !!opts.forced;
    const probe = async (where) => {
      geoChecks(t, await geoProbe(page), where, { forced });
      t.none(await railTargets(page), `${where}: rail and top-bar buttons, links and options at least 44 px`);
    };
    const dot = () =>
      page.evaluate(() => {
        const c = getComputedStyle(document.querySelector(".il-pill-dot"));
        return [c.backgroundColor, c.borderTopColor, c.boxShadow].join(" | ");
      });
    await probe("S1 dark");
    const darkDot = await dot();
    await d.passS1();
    const litDot = await dot();
    t.ok(darkDot !== litDot, "the status pill's dot is drawn differently lit and dark (not by text alone)", `${darkDot} vs ${litDot}`);
    t.note("pillDot", { dark: darkDot, lit: litDot });
    t.eq((await d.snap()).h1.length, 1, "one h1");
    await probe("S2 Predict (locked)");
    await d.toS2Test();
    for (const wire of ["plus", "minus"]) await jawClicks(t, page, d, wire, "S2");
    await d.clip("plus");
    await probe("S2 plus wire open");
    await d.clip("minus");
    await probe("S2 both wires open");
    await shot("s2-both-open");
    for (const wire of ["minus", "plus"]) await jawClicks(t, page, d, wire, "S2 with the other wire open", ["prongTop", "grip"]);
    await d.clip("minus");
    await d.clip("minus");
    await d.primary();
    await d.poke('[data-reconcile="0"]');
    await probe("S2 Explain");
    await d.primary();
    await d.waitScreen("s3");
    await d.settle(300);
    await probe("S3 start");
    for (const i of [0, 1, 2, 3]) await d.poke(`.il-hit-seg[data-seg="${i}"]`);
    await d.sw();
    await probe("S3 traced, switch off");
    await shot("s3-traced-open");
    await d.sw();
    await d.primary();
    await d.waitScreen("s4");
    await d.settle(300);
    await probe("S4 locked");
    await d.profTrace();
    await probe("S4 target shown");
    await shot("s4-target");
    for (const id of CLIP_IDS.filter((c) => c !== GUIDED)) await jawClicks(t, page, d, id, "S4", ["prongBottom", "gap"]);
    await jawClicks(t, page, d, GUIDED, "S4", [JAW_POINTS[["normal", "reduced", "forced", "forced-reduced"].indexOf(tag)]]);
    t.eq((await d.snap()).s4line, L("il5.s4.successRestored"), "S4: repaired after free exploration");
    await d.primary();
    await d.waitScreen("s5");
    await d.settle(300);
    await probe("S5 entry");
    await shot("s5-entry");
    const loose = (await d.snap()).open[0];
    // Keep lampOut open so the loop stays dark while every other jaw is clicked shut from all four points.
    await d.clip(GUIDED);
    for (const id of CLIP_IDS.filter((c) => c !== GUIDED)) await jawClicks(t, page, d, id, "S5");
    await d.clip(loose);
    await jawClicks(t, page, d, GUIDED, "S5");
    for (const id of CLIP_IDS) if (!(await d.snap()).open.includes(id)) await d.clip(id);
    t.eq((await d.snap()).open, CLIP_IDS, "S5: all six clips open at once");
    await probe("S5 all six open");
    await shot("s5-all-open");
    await d.act("hint");
    await d.act("hint");
    for (const id of CLIP_IDS.filter((c) => c !== loose)) await d.clip(id);
    let s = await d.snap();
    t.eq([s.open, s.region], [[loose], PLUS.has(loose) ? "plus" : "minus"], "S5: back to the single loose clip, band on its side");
    await probe("S5 hint band");
    await shot("s5-hint-band");
    await d.clip(loose);
    s = await d.snap();
    t.eq(s.solved?.outcome, "assisted", "S5: solved (assisted, since hints were opened)");
    const g = await geoProbe(page);
    geoChecks(t, g, "S5 solved", { forced });
    t.none(g.insetHits, "S5 solved: the fort book and teaser insets sit clear of labels and the bulb");
    await shot("s5-solved");
  });
}

// ── Gates: matrix playthroughs ────────────────────────────────────────────────

for (const [w, h, mode, tag] of [
  [1024, 768, {}, "1024x768"],
  [1280, 800, {}, "1280x800"],
  [1440, 900, {}, "1440x900"],
  [1280, 640, {}, "1280x640"],
  [1280, 640, { reduced: true }, "1280x640-reduced"],
  [1280, 640, { forced: true }, "1280x640-forced"],
  [1280, 640, { forced: true, reduced: true }, "1280x640-forced-reduced"],
  [1024, 768, { forced: true, reduced: true }, "1024x768-forced-reduced"],
]) {
  gate(`play-${tag}`, { width: w, height: h, ...mode, timeout: 300000 }, async ({ t, page, d, shot, opts }) => {
    const sizes = {};
    const stop = async (name, n, { depthOpen = false } = {}) => {
      await page.mouse.move(2, 2);
      await d.settle(opts.reduced ? 120 : 420);
      const s = await d.snap();
      const r = await railState(page);
      const c = await copyAudit(page);
      const g = await geoProbe(page);
      const bad = [];
      if (s.heading !== SCREEN_OF(n) || s.progress !== SCREEN_OF(n)) bad.push(`progress "${s.heading}" / "${s.progress}"`);
      if (s.segs !== "d".repeat(n - 1) + "c" + "t".repeat(5 - n)) bad.push(`bar ${s.segs}`);
      if (!depthOpen && r.overflow > 1) bad.push(`rail overflows ${r.overflow} px`);
      if (!r.buttonsInView) bad.push("a footer button is outside the viewport");
      if (r.pageScroll[0] || r.pageScroll[1]) bad.push(`page scrolls ${r.pageScroll}`);
      if (!r.stageInView) bad.push("stage outside the viewport");
      if (r.chrome > 56) bad.push(`top bar ${r.chrome} px`);
      if (opts.reduced && r.running) bad.push(`${r.running} animations running under reduced motion`);
      if (c.strange.length) bad.push(`non-canonical: ${c.strange.slice(0, 4).join(" ; ")}`);
      if (c.banned || c.words) bad.push(`banned parts: ${c.banned} elements, words "${c.words}"`);
      if (g.misses.length || g.overlaps.length || g.labelHits.length || g.outside.length) bad.push(`geometry: ${[...g.misses, ...g.overlaps, ...g.labelHits, ...g.outside].slice(0, 4).join(" ; ")}`);
      if (g.minLabel.px < MIN_LABEL_PX) bad.push(`label ${g.minLabel.px} px "${g.minLabel.text}"`);
      if ((g.minClip ?? 99) < 43.9 || (g.minSwitch ?? 99) < 47.9) bad.push(`targets clip ${g.minClip} switch ${g.minSwitch}`);
      const small = await railTargets(page);
      if (small.length) bad.push(`rail targets under 44 px: ${small.slice(0, 4).join(" ; ")}`);
      if (s.h1.length !== 1) bad.push(`${s.h1.length} h1`);
      t.none(bad, `${name}: Screen ${n} of 5, rail fits, canonical copy only, no electrons / sliders / meters, geometry clean, 44 px targets, one h1`);
      sizes[name] = { stage: r.stage, scale: g.scale, railOverflow: r.overflow, minLabel: g.minLabel.px };
      await shot(name);
      return s;
    };
    await stop("s1-dark", 1);
    await d.sw();
    await stop("s1-lit", 1);
    await d.primary();
    await d.waitScreen("s2");
    await stop("s2-predict", 2);
    await d.pick("predict", 0);
    await d.primary();
    await stop("s2-why", 2);
    await d.pick("why", 1);
    await d.primary();
    await stop("s2-test", 2);
    await d.clip("plus");
    await stop("s2-test-plus-open", 2);
    await d.clip("minus");
    await stop("s2-test-both-open", 2);
    await d.clip("minus");
    await d.clip("plus");
    await d.clip("plus");
    await d.clip("plus");
    await stop("s2-test-plus-only", 2);
    await d.clip("minus");
    await stop("s2-test-minus-open", 2);
    await d.clip("minus");
    await stop("s2-test-done", 2);
    await d.clip("plus");
    let s2 = await stop("s2-test-reconnect-lock", 2);
    t.eq([s2.primary.ready, s2.lock, s2.nudge], [false, L("il5.s2.test.lockReconnect"), L("il5.s2.test.nudgeReconnectBeforeNext")], "a wire left open after the test locks Next");
    await d.clip("plus");
    await d.primary();
    await stop("s2-explain", 2);
    await d.poke('[data-reconcile="0"]');
    await stop("s2-explained", 2);
    await d.clip("minus");
    s2 = await stop("s2-explain-wire-open", 2);
    t.eq([s2.primary.ready, s2.lock, s2.nudge], [false, L("il5.s2.explain.lockReconnectBeforeUnfold"), L("il5.s2.explain.nudgeReconnectBeforeUnfold")], "a wire open after the pick locks Continue");
    await d.clip("minus");
    await page.locator(".il-depth-toggle").click();
    await stop("s2-depth-open", 2, { depthOpen: true });
    await page.locator(".il-depth-toggle").click();
    await d.primary();
    await d.waitScreen("s3");
    await stop("s3-start", 3);
    await d.act("trace");
    await d.act("trace");
    await stop("s3-two-traced", 3);
    await d.act("trace");
    await d.act("trace");
    await d.sw();
    await stop("s3-open-circuit", 3);
    await d.sw();
    await stop("s3-done", 3);
    await d.primary();
    await d.waitScreen("s4");
    await stop("s4-start", 4);
    await d.profTrace();
    await stop("s4-traced", 4);
    await d.clip(GUIDED);
    await stop("s4-fixed", 4);
    await d.primary();
    await d.waitScreen("s5");
    let s = await stop("s5-entry", 5);
    await d.act("hint");
    await stop("s5-hint1", 5);
    await d.act("hint");
    await stop("s5-hint2", 5);
    await d.solve();
    s = await stop("s5-solved-assisted", 5);
    t.eq([s.solved?.outcome, s.results], ["assisted", [L("il5.s5.xpAssisted")]], "playthrough with hints: assisted, +25");
    await d.act("deal");
    await stop("s5-fresh", 5);
    await d.solve();
    s = await stop("s5-solved-unaided", 5);
    t.eq([s.solved?.outcome, s.results], ["unaided", [L("il5.s5.xpUnaided")]], "fresh fault without hints: unaided, +30");
    await d.act("restart");
    s = await stop("s1-after-replay", 1);
    t.eq([s.screen, s.pill], ["s1", L("il5.status.lampOff")], "Replay from start returns to a dark Screen 1");
    t.note("sizes", sizes);
  });
}

// ── Gates: round 3 (copy v4 predicates, Astra's hold, 128 configurations, pointer, motion, focus, layout cliffs) ──

/** Screen 4 after the worked trace: bucket, chip key and guidance key for a loop, written out here independently of
 * lesson.ts (v4-predicates.md, the eight buckets). */
function s4Expect(sw, open) {
  const guidedOn = !open.includes(GUIDED);
  const others = open.filter((id) => id !== GUIDED).length;
  if (sw && open.length === 0) return { bucket: 1, prompt: "il5.s4.promptSolved", line: null };
  if (sw && !guidedOn && others === 0) return { bucket: 2, prompt: "il5.s4.prompt", line: null };
  if (sw && !guidedOn) return { bucket: 3, prompt: "il5.s4.promptCloseAllClips", line: "il5.s4.wrongOtherClip" };
  if (sw && guidedOn) return { bucket: 4, prompt: "il5.s4.promptCloseLoop", line: "il5.s4.wrongOtherClipAfterFix" };
  if (!guidedOn && others === 0) return { bucket: 5, prompt: "il5.s4.promptSwitchAndReturn", line: "il5.s4.wrongSwitch" };
  if (!guidedOn) return { bucket: 6, prompt: "il5.s4.promptSwitchAndAllClips", line: "il5.s4.wrongSwitchAndMultipleClips" };
  if (open.length === 0) return { bucket: 7, prompt: "il5.s4.promptSwitchOn", line: "il5.s4.wrongSwitchAfterFix" };
  return { bucket: 8, prompt: "il5.s4.promptSwitchAndAllClips", line: "il5.s4.wrongSwitchAndOtherClip" };
}
const s4Pill = (sw, open) => L(!sw ? "il5.status.lampOff" : open.length === 0 ? "il5.status.closedCircuit" : "il5.status.lampDarkSwitchOn");
const clipSaid = (id, on) => fill(L(on ? "il5.clip.stateClosed" : "il5.clip.stateOpen"), { name: CLIP_NAME[id] });

/** One Screen 4 state against the loop, as a list of mismatches. `changed` is the control just pressed. */
function s4Mismatches(s, sw, open, changed, { success = "il5.s4.successRestored" } = {}) {
  const want = s4Expect(sw, open);
  const lit = sw && open.length === 0;
  const bad = [];
  const line = lit ? L(success) : want.line ? L(want.line) : null;
  if (s.sw !== sw || [...s.open].sort().join() !== [...open].sort().join()) bad.push(`bench is switch ${s.sw} open ${s.open}`);
  if (s.prof !== L("il5.s4.textRepair")) bad.push(`Professor paragraph "${s.prof}"`);
  if (s.prompt !== L(want.prompt)) bad.push(`chip "${s.prompt}"`);
  if (s.promptDone !== String(lit)) bad.push(`chip done ${s.promptDone}`);
  if (s.s4line !== line) bad.push(`guidance "${s.s4line}"`);
  if (s.lock !== (lit ? null : L("il5.s4.lockCloseCircuit"))) bad.push(`lock line "${s.lock}"`);
  if (s.primary.ready !== lit) bad.push(`Continue ready ${s.primary.ready}`);
  if (s.lit !== lit || s.bulbLit !== String(lit)) bad.push(`lamp lit ${s.lit}/${s.bulbLit}`);
  if (s.pill !== s4Pill(sw, open)) bad.push(`pill "${s.pill}"`);
  if (s.ring !== open.includes(GUIDED)) bad.push(`ring ${s.ring}`);
  if (changed) {
    const said = changed === "switch" ? `${s4Pill(sw, open)}.` : clipSaid(changed, !open.includes(changed));
    if (s.live !== `${said} ${line ?? L(want.prompt)}`) bad.push(`spoken "${s.live}"`);
  }
  return { bad, bucket: want.bucket };
}

gate("s4-astra-hold", { width: 1280, height: 640 }, async ({ t, page, d, shot }) => {
  await d.toS4();
  let s = await d.snap();
  t.eq([s.prof, s.lock, s.prompt], [L("il5.s4.textModel"), L("il5.s4.lockContinue"), null], "before the trace: the model paragraph and the watch-the-trace lock line; no action chip yet");
  await d.profTrace();
  let sw = true;
  let open = [GUIDED];
  const check = async (where, changed, opts) => {
    s = await d.snap();
    const { bad, bucket } = s4Mismatches(s, sw, open, changed, opts);
    t.none(bad, `${where} (bucket ${bucket}): historical Professor paragraph, chip, guidance, lock line, spoken line, ring, pill and Continue all agree with the loop`);
    t.lacks(`${s.rail} ${s.live}`, ["Leave the switch on", "Reconnect it to close the circuit", "Close the remaining gap"], `${where}: no retired instruction`);
    const o = await overlayProbe(page, ".il5-prof-trace path");
    t.ok(o.bad.length === 0 && (o.paths >= 2 || (sw && open.length === 0)), `${where}: the worked trace stops at every real gap`, `${o.paths} paths, ${o.bad.join(" | ")}`);
    await railFits(t, page, where);
    return s;
  };
  await check("trace ended, return clip loose", null);
  t.eq(s.live, `${L("il5.s4.liveModelDone")} ${L("il5.s4.prompt")}`, "the demo ends with what was found and the one live action");
  // Astra's sequence: battery plus opened, switch off, return clip repaired, switch on, battery plus repaired.
  await d.clip("batteryPlus");
  open = [GUIDED, "batteryPlus"];
  await check("1 battery plus opened", "batteryPlus");
  await d.sw();
  sw = false;
  await check("2 switch off: three breaks", "switch");
  t.eq([s.s4line, s.prompt], [L("il5.s4.wrongSwitchAndMultipleClips"), L("il5.s4.promptSwitchAndAllClips")], "three breaks: the switch and every open clip are asked for (never one clip that 'closes the loop')");
  await shot("astra-2-three-breaks");
  await d.clip(GUIDED);
  open = ["batteryPlus"];
  await check("3 return clip repaired, switch still off", GUIDED);
  await shot("astra-3-return-on-switch-off");
  await d.sw();
  sw = true;
  await check("4 switch on: battery plus is the only break", "switch");
  t.lacks(`${s.prof} ${s.prompt} ${s.s4line} ${s.lock}`, ["Reconnect the loose return clip", "reconnect the loose bulb return clip", "including the bulb return clip", "Reconnect it"], "with the return clip connected, nothing visible asks for it again");
  t.eq([s.primary.ready, s.lit], [false, false], "still dark and locked: the return repair alone earns nothing");
  await d.primary();
  t.eq((await d.snap()).screen, "s4", "Continue does nothing with battery plus open");
  await shot("astra-4-only-battery-plus-open");
  // Following the on-screen instruction never reopens the return clip: the chip and line ask for open clips only.
  await d.clip("batteryPlus");
  open = [];
  await check("5 battery plus repaired", "batteryPlus");
  t.eq([s.primary.ready, s.s4line, s.prompt, s.lockedChip], [true, L("il5.s4.successRestored"), L("il5.s4.promptSolved"), false], "the correct final repair is what lights the bulb and opens Continue");
  await shot("astra-5-solved");
  await d.clip(GUIDED);
  await d.sw();
  s = await d.snap();
  t.eq([s.open, s.sw, s.primary.ready], [[], true, true], "the solved bench is locked");
  // The switch-only case.
  await d.reload();
  await d.toS4();
  await d.profTrace();
  await d.sw();
  sw = false;
  open = [GUIDED];
  await check("switch off, return clip loose", "switch");
  t.eq([s.s4line, s.prompt], [L("il5.s4.wrongSwitch"), L("il5.s4.promptSwitchAndReturn")], "switch off with the return clip loose: turn it back on and reconnect (never 'leave the switch on')");
  await d.clip(GUIDED);
  open = [];
  await check("switch alone remaining", GUIDED);
  t.eq([s.s4line, s.prompt, s.ring, s.primary.ready], [L("il5.s4.wrongSwitchAfterFix"), L("il5.s4.promptSwitchOn"), false, false], "switch alone remaining: only the switch is asked for");
  await shot("astra-switch-only");
  await d.sw();
  sw = true;
  await check("switch on: solved", "switch");
  await d.primary();
  await d.waitScreen("s5");
  t.eq((await d.snap()).heading, SCREEN_OF(5), "the repaired lamp continues to Screen 5");
});

// All 128 configurations by live clicks, in Gray-code order from the starting fault (only the return clip open),
// ending on the one solved state. Bit 0 is the return clip, bits 1-5 the other clips, bit 6 the switch.
const MATRIX_BITS = [GUIDED, ...MASTERY, "switch"];
for (const [tag, mode] of [
  ["normal", {}],
  ["reduced", { reduced: true }],
  ["forced", { forced: true }],
  ["forced-reduced", { forced: true, reduced: true }],
]) {
  gate(`s4-matrix-${tag}`, { width: 1280, height: 640, ...mode, timeout: 400000 }, async ({ t, page, d, shot }) => {
    await d.toS4();
    await d.profTrace();
    const counts = {};
    const bad = [];
    const overflow = [];
    const traceBad = [];
    const seen = new Set();
    let worst = 0;
    const stateOf = (g) => ({ sw: (g & 64) === 0, open: MATRIX_BITS.slice(0, 6).filter((_, i) => g & (1 << i)) });
    const visit = async (g, changed) => {
      const { sw, open } = stateOf(g);
      const s = await d.snap();
      const r = s4Mismatches(s, sw, open, changed, { success: "il5.s4.successRestored" });
      counts[r.bucket] = (counts[r.bucket] ?? 0) + 1;
      seen.add(g);
      for (const b of r.bad) bad.push(`${sw ? "on" : "off"} [${open.join(",")}]: ${b}`);
      const rail = await railState(page);
      worst = Math.max(worst, rail.overflow);
      if (rail.overflow > 1 || !rail.buttonsInView || rail.pageScroll[0] || rail.pageScroll[1]) overflow.push(`${sw ? "on" : "off"} [${open.join(",")}]: ${rail.overflow} px`);
      const o = await overlayProbe(page, ".il5-prof-trace path");
      if (o.bad.length) traceBad.push(`${sw ? "on" : "off"} [${open.join(",")}]: ${o.bad.join(", ")}`);
      return s;
    };
    await visit(1, null);
    for (let k = 2; k <= 128; k += 1) {
      const g = (k % 128) ^ ((k % 128) >> 1);
      const prev = (k - 1) ^ ((k - 1) >> 1);
      const bit = Math.log2(g ^ prev);
      const control = MATRIX_BITS[bit];
      if (control === "switch") await d.sw();
      else await d.clip(control);
      const s = await visit(g, control);
      if (k === 44 || k === 90) await shot(`matrix-${k}-bucket-${s4Expect(s.sw, s.open).bucket}`);
    }
    t.eq(seen.size, 128, "all 128 switch and clip configurations were reached by live clicks");
    t.eq(counts, { 1: 1, 2: 1, 3: 31, 4: 31, 5: 1, 6: 31, 7: 1, 8: 31 }, "the eight buckets hold 1 + 1 + 31 + 31 + 1 + 31 + 1 + 31 configurations");
    t.none(bad, "every configuration: historical Professor paragraph, action chip, guidance line, lock line, spoken line, target ring, pill, bulb and Continue agree with the switch and the open clips");
    t.none(overflow, "every configuration: the rail fits at 1280x640 without scrolling");
    t.none(traceBad, "every configuration: the worked trace never crosses an open clip or the open switch");
    t.note("worstRailOverflow", worst);
    const s = await d.snap();
    t.eq([s.primary.ready, s.s4line, s.sw, s.open], [true, L("il5.s4.successRestored"), true, []], "the walk ends on the only lit configuration, and only there is Continue open");
    geoChecks(t, await geoProbe(page), "solved bench", { forced: !!mode.forced });
  });
}

// Reduced motion double clicks, and a motion preference change in the middle of the worked trace.
gate("s4-motion-change", { reduced: true, timeout: 300000 }, async ({ t, page, d, shot }) => {
  const untilTarget = async (started) => {
    await page.waitForSelector(".il5-target", { timeout: 8000 });
    return Date.now() - started;
  };
  const lockedNow = async (where) => {
    await d.clip(GUIDED);
    await d.sw();
    const s = await d.snap();
    t.eq([s.open, s.sw, s.lockedChip, s.ring, s.primary.ready], [[GUIDED], true, true, false, false], `${where}: the bench is locked, nothing rings the clip, a clip press and a switch press change nothing`);
    return s;
  };
  // A: reduced motion, a double click and a triple press in one tick.
  await d.toS4();
  let started = Date.now();
  const box = await page.locator('[data-action="prof-trace"]').boundingBox();
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await d.sameTick(['[data-action="prof-trace"]', '[data-action="prof-trace"]', '[data-action="prof-trace"]']);
  await d.settle(60);
  let s = await lockedNow("reduced motion, double click");
  t.eq([s.profSteps, s.profSwitch, s.sweeps], [["current", "todo"], true, 0], "reduced motion: a double click and three more presses stay on step 1 (the switch check is not skipped)");
  await shot("reduced-double-click-step1");
  await d.settle(700);
  s = await lockedNow("reduced motion, 0.9 s in");
  t.eq(s.profSteps, ["current", "todo"], "reduced motion: step 1 holds");
  let ms = await untilTarget(started);
  s = await d.snap();
  t.ok(ms >= 2300, `reduced motion: the repair opens only after both static steps have had their time (about 2.4 s)`, `${ms} ms`);
  t.eq([s.profSteps, s.sweeps, s.sweepAnims, s.tracePaths > 0, s.lockedChip], [["done", "done"], 0, 0, true, false], "reduced motion: static trace, nothing animates, then the bench opens");
  t.note("reducedDoubleClickMs", ms);
  // B: started under reduced motion, preference changed to motion after the first press, then pressed again.
  await d.reload();
  await d.toS4();
  started = Date.now();
  await d.act("prof-trace");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await d.settle(40);
  await d.sameTick(['[data-action="prof-trace"]']);
  await d.settle(40);
  s = await lockedNow("static start, motion turned on, pressed again (40 ms sample)");
  t.eq([s.profSteps, s.sweeps, s.sweepAnims], [["current", "todo"], 0, 0], "the second press does not jump to step 2 and no sweep starts");
  t.eq(await page.evaluate(() => document.querySelector(".il5-root").dataset.reducedMotion), "false", "the preference change was seen by the lesson");
  const samples = [];
  for (;;) {
    s = await d.snap();
    samples.push([Date.now() - started, s.profSteps.join(), s.lockedChip, s.ring, s.sweeps, s.sweepAnims]);
    if (s.ring || Date.now() - started > 8000) break;
    await d.clip(GUIDED);
    await d.settle(60);
  }
  ms = Date.now() - started;
  t.ok(ms >= 2300 && s.ring, "a demo begun static keeps its clock: the bench opens only after about 2.4 s", `${ms} ms`);
  t.none(samples.filter(([, , locked, ring, sweeps, anims]) => (!locked || ring) && (sweeps > 0 || anims > 0)).map((x) => x.join(" ")), "controls never unlock while a sweep is drawn or running");
  t.none(samples.filter(([, , , , sweeps, anims]) => sweeps > 0 || anims > 0).map((x) => x.join(" ")), "a demo begun static stays static after the preference change (no sweep at any sample)");
  t.eq((await d.snap()).open, [GUIDED], "the presses on the loose clip during the demo changed nothing");
  t.note("staticStartSamples", samples.length);
  await shot("static-start-motion-on-done");
  await d.clip(GUIDED);
  t.eq((await d.snap()).s4line, L("il5.s4.success"), "after the demo one press repairs the clip cleanly");
  // C: started with motion, preference changed to reduced during step 2.
  await d.reload();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await d.toS4();
  started = Date.now();
  await d.act("prof-trace");
  await page.waitForFunction(() => document.querySelectorAll(".il5-prof-steps li")[1]?.dataset.state === "current", null, { timeout: 5000 });
  await d.settle(200);
  s = await d.snap();
  t.ok(s.sweeps > 0 && s.sweepAnims > 0, "with motion, step 2 sweeps", `${s.sweeps} paths, ${s.sweepAnims} running`);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await d.settle(60);
  s = await lockedNow("animated start, motion reduced during step 2");
  t.eq([s.sweeps, s.sweepAnims, s.tracePaths > 0], [0, 0, true], "the sweep stops and the trace is shown whole");
  ms = await untilTarget(started);
  t.ok(ms >= 2300, "the bench still opens only when step 2 has had its time", `${ms} ms`);
  s = await d.snap();
  t.eq([s.sweeps, s.sweepAnims, s.lockedChip], [0, 0, false], "after the demo nothing sweeps (later edits redraw the trace without replaying it)");
  // After the demo, a clip edit that adds trace runs never replays the sweep, with motion on again.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await d.clip("batteryMinus");
  await d.clip("lampIn");
  s = await d.snap();
  t.eq([s.sweeps, s.sweepAnims], [0, 0], "edits after the demo redraw the trace at once: no sweep runs while the controls are live");
});

gate("s123-predicates", {}, async ({ t, page, d, shot }) => {
  // Screen 2 with the lamp carried off: the stem is true either way and the Test chip asks for the switch first.
  await d.passS1({ leaveOff: true });
  let s = await d.snap();
  t.eq([s.sw, s.pill], [false, L("il5.status.lampOff")], "the lamp arrives off");
  t.has(s.rail, L("il5.s2.predict.stem"), "the prediction stem (while the switch is on) is shown");
  await d.toS2Test();
  s = await d.snap();
  t.eq([s.prompt, s.nudge], [L("il5.s2.test.promptSwitchOn"), L("il5.s2.test.nudgeSwitchOn")], "Test, lamp off: switch-first chip and line");
  await d.clip("minus");
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.prompt, s.primary.ready, s.promptDone], [L("il5.s2.test.promptSwitchOn"), false, "false"], "a wire cycle with the switch off earns nothing and the chip still asks for the switch");
  await d.sw();
  s = await d.snap();
  t.eq([s.prompt, s.lit, s.retry], [L("il5.s2.test.prompt"), true, L("il5.s2.test.text")], "switched on after wires moved in the dark: the wire-test chip, and the instruction as the nudge");
  await d.clip("minus");
  await d.clip("minus");
  s = await d.snap();
  t.eq([s.primary.ready, s.promptDone, s.prompt, s.retry], [true, "true", L("il5.s2.test.prompt"), null], "a clean powered cycle completes the test");
  await d.sw();
  s = await d.snap();
  t.eq([s.prompt, s.promptDone, s.primary.ready], [L("il5.s2.test.prompt"), "true", true], "switched off after the test: the chip stays the finished test (never switch-first again), Next stays open");
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  await d.primary();
  await d.waitScreen("s3");
  // Screen 3, arrived with the switch off.
  s = await d.snap();
  t.eq([s.sw, s.pill, s.text, s.prompt], [false, L("il5.status.openCircuit"), L("il5.s3.text"), L("il5.s3.prompt")], "the lamp unfolds off; the text and chip ask for the trace and a switch test in either order");
  t.eq(s.chips, { trace: "todo", switch: "todo" }, "both jobs open");
  t.eq(await page.evaluate(() => document.querySelector('.il-chip[data-chip="switch"]').textContent.trim()), L("il5.s3.chipSwitchNeeded"), "the chip reads Switch test: needed");
  for (let i = 0; i < 4; i += 1) await d.act("trace");
  s = await d.snap();
  t.eq([s.nudge, s.live], [L("il5.s3.nudgeSwitch"), `${L("il5.s3.seg4Aria")}. ${L("il5.s3.liveTraced")} ${L("il5.s3.nudgeSwitch")}`], "traced, switch untouched: test the switch both ways");
  await shot("s3-off-traced");
  await d.sw();
  s = await d.snap();
  t.eq([s.sw, s.nudge, s.live, s.primary.ready], [true, L("il5.s3.nudgeSwitchOpen"), `${L("il5.s3.liveClosed")} ${L("il5.s3.nudgeSwitchOpen")}`, false], "switched on first (closed seen): the line asks for the open circuit, shown and spoken");
  await shot("s3-closed-seen");
  await d.sw();
  s = await d.snap();
  t.eq([s.nudge, s.primary.ready, s.chips, s.live], [null, true, { trace: "done", switch: "done" }, `${L("il5.s3.liveOpen")} ${L("il5.s3.explain")}`], "then off: both states seen, Continue opens with the switch off");
  t.eq(await page.evaluate(() => document.querySelector('.il-chip[data-chip="switch"]').textContent.trim()), L("il5.s3.chipSwitchDone"), "the chip reads Switch test: done");
  // Screen 3, arrived with the switch on: off first.
  await d.reload();
  await d.toS3();
  for (let i = 0; i < 4; i += 1) await d.act("trace");
  await d.sw();
  s = await d.snap();
  t.eq([s.sw, s.nudge, s.live], [false, L("il5.s3.nudgeSwitchClose"), `${L("il5.s3.liveOpen")} ${L("il5.s3.nudgeSwitchClose")}`], "switched off first (open seen): the line asks for the closed circuit");
  await d.sw();
  t.eq((await d.snap()).primary.ready, true, "then on: done");
});

/** Pen input through CDP: a hover (no contact, zero buttons) or a contact drag, through art points. */
async function penPath(page, points, { contact }) {
  const cdp = await page.context().newCDPSession(page);
  const pts = [];
  for (const p of points) pts.push(await artPoint(page, p));
  const send = (type, p, extra = {}) => cdp.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, pointerType: "pen", button: "none", buttons: 0, ...extra });
  await send("mouseMoved", pts[0]);
  if (contact) await send("mousePressed", pts[0], { button: "left", buttons: 1, clickCount: 1 });
  for (let i = 1; i < pts.length; i += 1) {
    for (let k = 1; k <= 10; k += 1) {
      const q = { x: pts[i - 1].x + ((pts[i].x - pts[i - 1].x) * k) / 10, y: pts[i - 1].y + ((pts[i].y - pts[i - 1].y) * k) / 10 };
      await send("mouseMoved", q, contact ? { button: "left", buttons: 1 } : {});
    }
  }
  if (contact) await send("mouseReleased", pts.at(-1), { button: "left", buttons: 0, clickCount: 1 });
  await cdp.detach();
  await page.waitForTimeout(80);
}

gate("s3-pen-hover", {}, async ({ t, page, d, shot }) => {
  await d.toS3();
  await page.evaluate(() => {
    window.__pen = { hover: 0, contact: 0, untrusted: 0 };
    document.querySelector(".il-stage").addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType !== "pen") return;
        if (!e.isTrusted) window.__pen.untrusted += 1;
        else if (e.buttons === 0) window.__pen.hover += 1;
        else window.__pen.contact += 1;
      },
      true,
    );
  });
  // Astra's repro: a hovering pen over the four segments, then the switch twice.
  await penPath(page, [{ x: 250, y: 186 }, { x: 320, y: 46 }, { x: 440, y: 120 }, { x: 300, y: 400 }], { contact: false });
  await penPath(page, WIRE_PATH, { contact: false });
  let pen = await page.evaluate(() => window.__pen);
  let s = await d.snap();
  t.ok(pen.hover >= 20 && pen.contact === 0 && pen.untrusted === 0, "the browser delivered trusted pen moves with zero buttons (a hover)", JSON.stringify(pen));
  t.eq([s.traced, s.chips.trace], [0, "todo"], "a hovering pen over all four segments and along the whole loop traces nothing");
  await d.sw();
  await d.sw();
  s = await d.snap();
  t.eq([s.primary.ready, s.chips], [false, { trace: "todo", switch: "done" }], "hover then two switch presses: Continue stays locked (no trace credit)");
  await shot("pen-hover-no-credit");
  // A mouse hover after a finished press traces nothing either (the press ended with its release).
  await mousePath(page, WIRE_PATH.slice(0, 2));
  await mousePath(page, WIRE_PATH, { press: false });
  t.eq((await d.snap()).traced, 0, "a short press that traces nothing, then a hover along the loop: still nothing");
  // A pen in contact traces, in order.
  await penPath(page, WIRE_PATH, { contact: true });
  pen = await page.evaluate(() => window.__pen);
  s = await d.snap();
  t.ok(pen.contact >= 20, "the browser delivered pen moves in contact", JSON.stringify(pen));
  t.eq([s.traced, s.chips, s.primary.ready], [4, { trace: "done", switch: "done" }, true], "a pen drag in contact along the loop traces all four segments");
  // The keyboard and button alternatives are untouched.
  await d.reload();
  await d.toS3();
  await penPath(page, WIRE_PATH, { contact: false });
  await d.act("trace");
  await d.poke('.il-hit-seg[data-seg="1"]');
  t.eq((await d.snap()).traced, 2, "after a pen hover, the step button and the numbered segment button still trace");
});

gate("s2-evidence-colors", { reduced: true }, async ({ t, page, d, shot }) => {
  const GREEN = "rgb(143, 212, 94)";
  const rows = () =>
    page.evaluate(() =>
      [...document.querySelectorAll(".il-evidence")].map((e) => {
        const c = getComputedStyle(e);
        return { fits: e.dataset.fits, picked: e.dataset.picked, border: c.borderTopColor, bg: c.backgroundColor, badge: e.querySelector(".il-badge").dataset.tone };
      }),
    );
  await d.toS2();
  await d.toS2Test();
  await d.clip("minus");
  await d.clip("minus");
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  let r = await rows();
  t.eq([r[0].fits, r[0].picked, r[1].fits, r[1].picked, r[1].badge], ["true", "true", "false", "false", "bad"], "right pick: the other row is the one that does not fit");
  t.ok(r[1].border !== GREEN && r[1].bg !== "rgb(246, 253, 240)", "the unpicked explanation that does not fit has no green border or tint next to its Check evidence badge", JSON.stringify(r[1]));
  t.ok(r[0].border === "rgb(22, 119, 168)", "the picked explanation that fits keeps its picked (blue) border", r[0].border);
  await shot("evidence-right-pick");
  await d.reload();
  await d.toS2();
  await d.toS2Test();
  await d.clip("minus");
  await d.clip("minus");
  await d.primary();
  await d.poke('[data-reconcile="1"]');
  r = await rows();
  t.ok(r[0].border === GREEN && r[0].picked === "false", "wrong pick: the unpicked explanation that fits is the green one", JSON.stringify(r[0]));
  t.ok(r[1].border === "rgb(229, 72, 77)" && r[1].picked === "true", "wrong pick: the picked explanation that does not fit is red", JSON.stringify(r[1]));
  await shot("evidence-wrong-pick");
});

gate("focus-order", { reduced: true }, async ({ t, page, d, shot }) => {
  const active = () =>
    page.evaluate(() => {
      const a = document.activeElement;
      return !a || a === document.body ? "body" : a.id || a.dataset.control || a.dataset.clip || (a.dataset.seg !== undefined ? `seg${a.dataset.seg}` : "") || a.dataset.action || (a.dataset.primary ? "primary" : "") || (a.dataset.step ? "step" : "") || a.name || a.className;
    });
  const tab = async () => {
    await page.keyboard.press("Tab");
    await d.settle(40);
    return active();
  };
  const benchStops = () => page.evaluate(() => [...document.querySelectorAll(".sio-bench-pane .il-hit")].filter((e) => e.tabIndex === 0).length);
  // Screen 2 Predict: the bench is locked, so Tab from the heading goes on to the options.
  await d.passS1();
  t.eq(await active(), "il5-heading", "Screen 2: the lesson puts focus on the heading");
  t.eq(await tab(), "il5-predict", "Predict (bench locked): Tab goes to the options, not the locked bench");
  t.eq(await page.evaluate(() => getComputedStyle(document.activeElement.closest(".il-option")).outlineWidth), "3px", "at 1x the focused option's ring is 3 px (never under 2.5 px)");
  await page.keyboard.press("Space");
  await d.primary();
  await d.pick("why", 1);
  await d.primary();
  t.eq(await active(), "step", "Test: focus on the step prompt");
  t.eq(await tab(), "switch", "Test (bench live): Tab from the prompt goes to the bench's first control");
  t.eq([await tab(), await tab()].sort(), ["minus", "plus"], "then the two wire clips");
  const afterBench = await tab();
  t.ok(afterBench === "primary" || afterBench.includes("btn") || afterBench === "body" || afterBench.includes("sio"), "then on into the rail", afterBench);
  await page.keyboard.press("Shift+Tab");
  await d.settle(40);
  t.ok(["minus", "plus"].includes(await active()), "Shift+Tab goes back to the bench");
  await d.clip("minus");
  await d.clip("minus");
  await d.primary();
  await d.poke('[data-reconcile="0"]');
  await d.primary();
  await d.waitScreen("s3");
  await d.settle(120);
  t.eq(await active(), "il5-heading", "Screen 3: focus on the heading");
  t.eq(await tab(), "switch", "Screen 3: Tab from the heading goes to the model switch");
  t.eq(await tab(), "seg0", "then the next segment");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  await d.settle(40);
  t.ok((await active()) !== "body", "Shift+Tab from the bench leaves backwards without a trap", await active());
  await d.passS3();
  t.eq(await active(), "il5-heading", "Screen 4: focus on the heading");
  t.eq(await benchStops(), 0, "Screen 4 before the trace: the locked bench has no Tab stop");
  t.eq(await tab(), "prof-trace", "Screen 4 before the trace (bench locked): Tab goes to Watch Professor trace");
  await page.keyboard.press("Shift+Tab");
  await d.settle(40);
  t.ok(!["switch", ...CLIP_IDS].includes(await active()), "Shift+Tab from Watch Professor trace does not enter the locked bench", await active());
  await page.keyboard.press("Tab");
  await d.settle(40);
  t.eq(await active(), "prof-trace", "and Tab comes back to Watch Professor trace");
  await page.keyboard.press("Enter");
  await d.settle(200);
  t.eq(await benchStops(), 0, "during the worked trace the locked bench has no Tab stop");
  await page.waitForSelector(".il5-target", { timeout: 6000 });
  await d.settle(120);
  t.eq(await active(), "il5-heading", "when the trace button goes, focus is put on the heading");
  t.eq(await benchStops(), 7, "Screen 4 after the trace: switch and six clips are Tab stops");
  t.eq(await tab(), "switch", "Screen 4 after the trace: Tab from the heading goes to the bench");
  // Screen 4 solved by keyboard: the bench locks, focus moves to the heading, and Tab goes straight to Continue.
  await d.tabTo(`.il-hit-clip[data-clip="${GUIDED}"]`);
  await page.keyboard.press("Space");
  await d.settle(150);
  let s4 = await d.snap();
  t.eq([s4.primary.ready, await active(), await benchStops()], [true, "il5-heading", 0], "Screen 4 solved by keyboard: focus on the heading, no locked bench control left in the Tab order");
  t.eq(await tab(), "primary", "Tab from the heading goes straight to Continue");
  const s4stops = [];
  for (let i = 0; i < 10; i += 1) s4stops.push(await tab());
  t.none(s4stops.filter((x) => x === "switch" || CLIP_IDS.includes(x)), "Tab never lands on the finished Screen 4 bench");
  await page.keyboard.press("Shift+Tab");
  await d.settle(40);
  t.ok(!["switch", ...CLIP_IDS].includes(await active()), "nor does Shift+Tab", await active());
  await shot("focus-s4-solved");
  await d.primary();
  await d.waitScreen("s5");
  await d.settle(120);
  t.eq([await active(), await benchStops()], ["il5-heading", 7], "Screen 5: focus on the heading; switch and six clips are Tab stops");
  t.eq(await tab(), "switch", "Screen 5: Tab from the heading goes to the bench");
  // Solve by keyboard: the bench locks, focus moves to the heading, and the finished bench leaves the Tab order.
  const loose = (await d.snap()).open[0];
  await d.tabTo(`.il-hit-clip[data-clip="${loose}"]`);
  await page.keyboard.press("Space");
  await d.settle(150);
  const s = await d.snap();
  t.eq([!!s.solved, await active(), await benchStops()], [true, "il5-heading", 0], "solved: focus on the heading and no finished bench control left in the Tab order");
  t.eq(await tab(), "deal", "Tab from the heading goes straight to the next action");
  const stops = [];
  for (let i = 0; i < 12; i += 1) stops.push(await tab());
  t.none(stops.filter((x) => x === "switch" || CLIP_IDS.includes(x)), "Tab never lands on the locked bench after the solve");
  await shot("focus-solved");
});

gate("tick-footer", { reduced: true }, async ({ t, d }) => {
  await d.sameTick(['[data-primary="true"]']);
  await d.settle(80);
  t.eq((await d.snap()).screen, "s1", "a locked Continue pressed alone does nothing");
  await d.sameTick(['[data-primary="true"]', '[data-control="switch"]', '[data-primary="true"]']);
  await d.waitScreen("s2");
  let s = await d.snap();
  t.eq([s.screen, s.sw, s.step], ["s2", true, "predict"], "locked press, switch, Continue in one tick: only the press after the switch counts, and it moves one screen");
  await d.toS2Test();
  await d.sameTick(['[data-primary="true"]', '.il-hit-clip[data-clip="plus"]', '.il-hit-clip[data-clip="plus"]', '[data-primary="true"]']);
  await d.settle(80);
  s = await d.snap();
  t.eq([s.step, s.primary.ready], ["test", false], "a plus-only cycle and Next in one tick: no credit, still on Test");
  await d.sameTick(['.il-hit-clip[data-clip="minus"]', '[data-primary="true"]', '.il-hit-clip[data-clip="minus"]']);
  await d.settle(80);
  s = await d.snap();
  t.eq([s.step, s.primary.ready], ["test", true], "Next pressed while the wire is still open does nothing; the reconnect after it earns the credit");
  await d.sameTick(['[data-primary="true"]', '[data-primary="true"]', '[data-reconcile="0"]', '[data-primary="true"]']);
  await d.settle(80);
  s = await d.snap();
  t.eq([s.screen, s.step, s.reconcileBtns], ["s2", "explain", 2], "a double Next lands on Explain once; the reconcile buttons did not exist in that tick, so nothing was picked or skipped");
  await d.sameTick(['[data-reconcile="0"]', '.il-hit-clip[data-clip="minus"]', '[data-primary="true"]']);
  await d.settle(80);
  s = await d.snap();
  t.eq([s.screen, s.primary.ready, s.lock], ["s2", false, L("il5.s2.explain.lockReconnectBeforeUnfold")], "pick, open a wire, Continue in one tick: Continue is refused with the wire open");
  await d.sameTick(['.il-hit-clip[data-clip="minus"]', '[data-primary="true"]']);
  await d.waitScreen("s3");
  t.eq((await d.snap()).heading, SCREEN_OF(3), "reconnect and Continue in one tick: the whole lamp unfolds");
});

// Rail fit on both sides of every layout breakpoint, for the fullest rail states. The supported floor is 1024x640.
gate("rail-cliffs", { reduced: true, timeout: 600000 }, async ({ t, page, d, shot }) => {
  const WIDTHS = [1024, 1100, 1101, 1152, 1280, 1366, 1400, 1401, 1440, 1920];
  const HEIGHTS = [640, 660, 680, 681, 700, 720, 760, 761, 768, 800, 820, 821, 860, 900, 1000, 1001, 1080];
  const table = {};
  const bad = [];
  let worst = { overflow: 0, at: "" };
  const sweep = async (name) => {
    table[name] = {};
    for (const h of HEIGHTS) {
      for (const w of WIDTHS) {
        await page.setViewportSize({ width: w, height: h });
        await d.settle(30);
        await page.evaluate(() => {
          document.querySelector(".il-card-body").scrollTop = 0;
        });
        const r = await railState(page);
        const heading = await page.evaluate(() => {
          const b = document.querySelector(".il-card-body").getBoundingClientRect();
          const h2 = document.querySelector("#il5-heading").getBoundingClientRect();
          return h2.top >= b.top - 0.5;
        });
        if (r.overflow > 0) table[name][`${w}x${h}`] = r.overflow;
        if (r.overflow > worst.overflow) worst = { overflow: r.overflow, at: `${name} ${w}x${h}` };
        if (r.overflow > 1 || !r.buttonsInView || r.pageScroll[0] || r.pageScroll[1] || !heading) bad.push(`${name} ${w}x${h}: overflow ${r.overflow} px${r.buttonsInView ? "" : ", footer out of view"}${heading ? "" : ", heading clipped"}`);
      }
    }
    await page.setViewportSize({ width: 1280, height: 800 });
    await d.settle(40);
  };
  await d.sw();
  await d.sw();
  await sweep("s1 lit then off");
  await d.sw();
  await d.primary();
  await d.waitScreen("s2");
  await sweep("s2 predict");
  await d.pick("predict", 1);
  await d.primary();
  await sweep("s2 why");
  await d.pick("why", 1);
  await d.primary();
  await sweep("s2 test");
  await d.clip("minus");
  await d.clip("plus");
  await sweep("s2 test both open");
  await d.clip("minus");
  await d.clip("plus");
  await sweep("s2 test retry nudge");
  await d.clip("plus");
  await d.clip("plus");
  await sweep("s2 test plus-only nudge");
  await d.clip("minus");
  await d.clip("minus");
  await d.clip("plus");
  await sweep("s2 test reconnect lock");
  await d.clip("plus");
  await d.primary();
  await sweep("s2 explain before the pick");
  await d.poke('[data-reconcile="0"]');
  await sweep("s2 explain picked");
  await page.locator(".il-depth-toggle").click();
  await sweep("s2 explain picked, depth open");
  await d.clip("minus");
  await sweep("s2 explain wire open, depth open");
  await page.setViewportSize({ width: 1280, height: 640 });
  await shot("explain-wire-open-depth-open-1280x640");
  await page.setViewportSize({ width: 1101, height: 821 });
  await shot("explain-wire-open-depth-open-1101x821");
  await page.locator(".il-depth-toggle").click();
  await sweep("s2 explain wire open");
  await d.clip("minus");
  await page.setViewportSize({ width: 1101, height: 821 });
  await shot("explain-picked-1101x821");
  await page.setViewportSize({ width: 1280, height: 681 });
  await d.primary();
  await d.waitScreen("s3");
  for (let i = 0; i < 4; i += 1) await d.act("trace");
  await sweep("s3 traced, switch nudge");
  await d.sw();
  await d.sw();
  await page.locator(".il-depth-toggle").click();
  await sweep("s3 done, depth open");
  await d.primary();
  await d.waitScreen("s4");
  await sweep("s4 start");
  await d.profTrace();
  await d.clip("batteryPlus");
  await d.sw();
  await sweep("s4 switch off, return and another clip open");
  await d.clip(GUIDED);
  await sweep("s4 switch off, return on, another clip open");
  await d.sw();
  await d.clip("batteryPlus");
  await sweep("s4 restored");
  await d.primary();
  await d.waitScreen("s5");
  await d.act("hint");
  await d.act("hint");
  await sweep("s5 hint 2");
  await d.solve();
  await sweep("s5 solved with hints");
  t.none(bad, `every fullest rail state fits at ${WIDTHS.length} widths x ${HEIGHTS.length} heights (1024-1920 by 640-1080), on both sides of the 680, 760, 820, 1000, 1100 and 1400 px breakpoints, with the heading in view`);
  t.note("worstRailOverflow", worst);
  t.note("railOverflowOverZero", table);
  // Predict just above the old 680 px rule (was 14 px over at 1280x681).
  await d.reload();
  await page.setViewportSize({ width: 1280, height: 681 });
  await d.passS1();
  await railFits(t, page, "Predict at 1280x681");
  await shot("predict-1280x681");
});


// ── Gates: round 4 (copy v5 Screen 5 predicates, skipped solves, high-DPR rings, minus-only rail) ────────────────

/** Lines retired with copy v4: they told the learner to fix a loose clip whatever the bench showed. */
const RETIRED_S5 = [
  "Find and fix the loose clip.",
  "Use the same trace method to find and fix the loose clip.",
  "Confirm the switch is on, then trace both wires",
  "Close the switch first, then check every clip",
];

/** The hint the v5 predicates give for a loop, written from the circuit. */
function s5HintExpect(level, sw, open) {
  if (level === 0) return { text: null, region: null };
  if (level === 1) return { text: L("il5.s5.hint1"), region: null };
  if (!sw) return { text: L("il5.s5.hint2Switch"), region: null };
  if (open.length >= 2) return { text: L("il5.s5.hint2Both"), region: null };
  return PLUS.has(open[0]) ? { text: L("il5.s5.hint2Plus"), region: "plus" } : { text: L("il5.s5.hint2Minus"), region: "minus" };
}

/** Everything a learner or a screen reader can read on Screen 5 apart from the live line: rail text, the stage's
 * accessible name, and each bench control's name and state. */
function s5Access(page) {
  return page.evaluate(() => {
    const root = document.querySelector(".il5-root");
    const clips = [...root.querySelectorAll(".il-hit-clip")].map((b) => ({ id: b.dataset.clip, name: b.getAttribute("aria-label"), role: b.getAttribute("role"), checked: b.getAttribute("aria-checked"), disabled: b.getAttribute("aria-disabled") }));
    const sw = root.querySelector('[data-control="switch"]');
    const labels = [...root.querySelectorAll("[aria-label], [aria-description]")].map((e) => `${e.getAttribute("aria-label") ?? ""} ${e.getAttribute("aria-description") ?? ""}`.trim());
    return {
      clips,
      sw: { name: sw.getAttribute("aria-label"), role: sw.getAttribute("role"), checked: sw.getAttribute("aria-checked"), disabled: sw.getAttribute("aria-disabled") },
      stage: root.querySelector("svg.il-art").getAttribute("aria-label"),
      // The rail and every accessible name, without the live region.
      tree: `${root.querySelector(".sio-rail").innerText} ${labels.join(" ")}`.replace(/\s+/g, " "),
      targets: root.querySelectorAll(".il5-target").length,
      bands: root.querySelectorAll(".il5-hint-band").length,
    };
  });
}

/** One unsolved Screen 5 state against the predicates. `entry` is the entry paragraph for this kind of attempt. */
async function s5StateBad(page, d, { level, sw, open, entry, first, changed, was }) {
  const s = await d.snap();
  const a = await s5Access(page);
  const bad = [];
  const eq = (got, want, what) => {
    if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: got ${JSON.stringify(got)?.slice(0, 160)} want ${JSON.stringify(want)?.slice(0, 160)}`);
  };
  const pill = L(sw ? "il5.status.lampDarkSwitchOn" : "il5.status.lampOff");
  const want = s5HintExpect(level, sw, open);
  eq([s.sw, s.open], [sw, CLIP_IDS.filter((id) => open.includes(id))], "bench");
  eq(s.prompt, L("il5.s5.prompt"), "goal");
  eq(s.promptDone, "false", "goal mark");
  eq(s.text, entry, "entry paragraph");
  eq(s.observation, L(first ? "il5.s5.neutralInitial" : "il5.s5.neutralStillDark"), "observation");
  eq([s.pill, s.lit, s.bulbLit], [pill, false, "false"], "pill and bulb");
  eq([s.hint?.text ?? null, s.region], [want.text, want.region], "hint and band");
  eq(s.hint?.level ?? null, level === 0 ? null : String(level), "hint level");
  eq(s.hintBtn, level === 0 ? L("il5.s5.showHintBtn") : level === 1 ? L("il5.s5.moreHelpBtn") : null, "hint button");
  eq([s.solved, s.results, s.deal, s.lockedChip, s.primary], [null, [], null, false, null], "unsolved, no result, bench live");
  // Accessible names and states: fixed names, each switch control's checked state is the bench itself.
  eq(a.stage, `${L("il5.s5.paneAria")}. ${pill}.`, "stage name");
  eq(a.clips.map((c) => [c.id, c.name, c.role, c.checked, c.disabled]), CLIP_IDS.map((id) => [id, CLIP_NAME[id], "switch", String(!open.includes(id)), null]), "clip names and states");
  eq([a.sw.name, a.sw.role, a.sw.checked, a.sw.disabled], [L("il5.s3.switchAria"), "switch", String(sw), null], "switch name and state");
  eq([a.targets, a.bands > 0], [0, want.region !== null], "no ring; a band only for a one-sided hint");
  // Nothing readable says a clip is the fault unless More help was asked for and it is true.
  const leaks = [...RETIRED_S5, ...(level === 0 ? HINT_TEXTS : HINT_TEXTS.filter((h) => h !== want.text))].filter((n) => a.tree.includes(n));
  if (leaks.length) bad.push(`readable text leaks: ${leaks.map((x) => x.slice(0, 50)).join(" | ")}`);
  const named = Object.values(CLIP_NAME).filter((n) => s.rail.includes(n));
  if (named.length) bad.push(`the rail names a clip: ${named.join(", ")}`);
  if (changed) {
    const said = changed === "switch" ? `${pill}.` : clipSaid(changed, !open.includes(changed));
    const synced = want.text && was && was.text !== want.text ? ` ${want.text}` : "";
    eq(s.live, `${said} ${L("il5.s5.neutralStillDark")}${synced}`, "spoken line");
  }
  return { s, bad };
}

for (const [tag, level, mode] of [
  ["h0-normal", 0, { width: 1280, height: 640 }],
  ["h1-reduced", 1, { width: 1280, height: 640, reduced: true }],
  ["h2-floor", 2, { width: 1024, height: 640 }],
  ["h2-forced", 2, { width: 1280, height: 640, forced: true }],
  ["h0-forced-reduced", 0, { width: 1280, height: 640, forced: true, reduced: true }],
  ["h2-reduced", 2, { width: 1280, height: 640, reduced: true }],
]) {
  gate(`s5-matrix-${tag}`, { ...mode, timeout: 500000 }, async ({ t, page, d, shot }) => {
    await d.toS5();
    let s = await checkNoCue(t, page, d, "Screen 5 entry");
    t.eq([s.prompt, s.live, s.text], [L("il5.s5.prompt"), L("il5.s5.entryLive"), L("il5.s5.text")], "entry: the neutral goal, the v5 entry line and the task paragraph");
    const dealt = s.open[0];
    for (let i = 0; i < level; i += 1) await d.act("hint");
    if (level) t.eq((await d.snap()).live, s5HintExpect(level, true, [dealt]).text, `hint ${level} is spoken when it is asked for`);
    const bits = [dealt, ...CLIP_IDS.filter((id) => id !== dealt), "switch"];
    const stateOf = (g) => ({ sw: (g & 64) === 0, open: bits.slice(0, 6).filter((_, i) => g & (1 << i)) });
    const bad = [];
    const overflow = [];
    const bridged = [];
    const cueBad = [];
    const hints = {};
    const seen = new Set();
    let worst = 0;
    let was = s5HintExpect(level, true, [dealt]);
    const visit = async (g, changed) => {
      const { sw, open } = stateOf(g);
      const where = `${sw ? "on" : "off"} [${open.join(",")}]`;
      const r = await s5StateBad(page, d, { level, sw, open, entry: L("il5.s5.text"), first: changed === null, changed, was });
      for (const b of r.bad) bad.push(`${where}: ${b}`);
      const want = s5HintExpect(level, sw, open);
      const key = want.text === null ? "none" : Object.keys(IL5).find((k) => k.startsWith("il5.s5.hint") && IL5[k] === want.text);
      hints[key] = (hints[key] ?? 0) + 1;
      was = want;
      seen.add(g);
      const rail = await railState(page);
      worst = Math.max(worst, rail.overflow);
      if (rail.overflow > 1 || !rail.buttonsInView || rail.pageScroll[0] || rail.pageScroll[1]) overflow.push(`${where}: ${rail.overflow} px`);
      if (want.region) {
        for (const sel of [".il5-hint-band", ".il5-hint-line"]) {
          const o = await overlayProbe(page, sel);
          if (o.bad.length) bridged.push(`${where}: ${sel} ${o.bad.join(", ")}`);
        }
      }
      const cue = await cueProbe(page);
      if (cue.btnSigs.length !== 1 || cue.btnCss.length !== 1 || cue.artSigs.length !== 1) cueBad.push(`${where}: ${cue.btnSigs.length} control signatures, ${cue.btnCss.length} control styles, ${cue.artSigs.length} art signatures`);
      const gap = await gapProbe(page);
      if (gap.wrong.length || gap.red || gap.ticks) cueBad.push(`${where}: ${gap.wrong.join(", ")} red ${gap.red} ticks ${gap.ticks}`);
      return r.s;
    };
    await page.mouse.move(2, 2);
    // State 1 is the dealt fault. With hints asked for, the bench is still untouched, so the entry observation stays.
    await visit(1, null);
    for (let k = 2; k <= 127; k += 1) {
      const g = k ^ (k >> 1);
      const prev = (k - 1) ^ ((k - 1) >> 1);
      const control = bits[Math.log2(g ^ prev)];
      if (control === "switch") await d.sw();
      else await d.clip(control);
      await page.mouse.move(2, 2);
      const st = await visit(g, control);
      // The switch-only state (every clip on, switch off) and two more, for the record.
      if (g === 64) await shot(`h${level}-switch-only`);
      if (k === 44 || k === 90) await shot(`h${level}-state-${k}-${st.sw ? "on" : "off"}-${st.open.length}-open`);
    }
    t.eq(seen.size, 127, "all 127 unsolved switch and clip states were reached by live clicks");
    t.eq(Object.entries(hints).sort(), Object.entries(level === 0 ? { none: 127 } : level === 1 ? { "il5.s5.hint1": 127 } : { "il5.s5.hint2Plus": 2, "il5.s5.hint2Minus": 4, "il5.s5.hint2Both": 57, "il5.s5.hint2Switch": 64 }).sort(), level === 2 ? "More help: 64 switch-first, 57 both sides, 2 plus side, 4 minus side" : level === 1 ? "Hint 1 is the same method line in all 127 states" : "no hint in any of the 127 states");
    t.none(bad, "every unsolved state: one neutral goal, entry paragraph, neutral observation, pill, bulb, hint, band, hint button, accessible names and states, and the spoken line agree with the switch and the open clips; nothing readable tells of a loose clip that is not there");
    t.none(overflow, `every state: the rail fits at ${mode.width}x${mode.height} without scrolling`);
    t.none(bridged, "every one-sided hint: band and centre line stop at the gap");
    t.none(cueBad, "every state: all six clips are drawn and marked alike; an open clip is a real gap with no coloured mark");
    t.note("worstRailOverflow", worst);
    t.note("dealt", dealt);
    // The walk ends on the switch-only state (every clip on, switch off). The 128th state is the only lit one.
    s = await d.snap();
    t.eq([s.sw, s.open], [false, []], "the walk ends with the switch as the only break");
    await d.sw();
    s = await d.snap();
    t.eq([s.solved?.outcome, s.results, s.pill, s.bulbLit], level === 0 ? ["unaided", [L("il5.s5.xpUnaided")], L("il5.status.closedCircuit"), "true"] : ["assisted", [L("il5.s5.xpAssisted")], L("il5.status.closedCircuit"), "true"], level === 0 ? "126 edits without a hint cost nothing: unaided, +30" : "with hints: assisted, +25, never +30");
    geoChecks(t, await geoProbe(page), "solved bench", { forced: !!mode.forced });
    await shot(`h${level}-solved`);
  });
}

// Astra's hold on 8d06a7d: switch off, reconnect the loose clip, so the switch is the only break. Also the switch off
// with one and with several clips open. Before hints, with Hint 1 and with More help, on a first fault, fresh faults,
// practice faults (after unaided mastery, and after every spot appeared) and a replayed fault.
for (const [tag, mode] of [
  ["normal", { width: 1024, height: 640 }],
  ["forced-reduced", { width: 1024, height: 768, forced: true, reduced: true }],
]) {
  gate(`s5-switch-only-${tag}`, { ...mode, timeout: 500000 }, async ({ t, page, d, shot }) => {
    /** One attempt: hints, then switch off (one gap), two more clips (several gaps), back, the loose clip (no gap), then the switch. */
    const attempt = async (label, level, entry, outcome) => {
      await page.mouse.move(2, 2);
      let s = await d.snap();
      const dealt = s.open[0];
      t.eq([s.open.length, s.text, s.prompt, s.observation], [1, entry, L("il5.s5.prompt"), L("il5.s5.neutralInitial")], `${label}: one loose clip, its entry paragraph, the neutral goal`);
      for (let i = 0; i < level; i += 1) await d.act("hint");
      const bad = [];
      let was = s5HintExpect(level, true, [dealt]);
      const check = async (sw, open, changed) => {
        const r = await s5StateBad(page, d, { level, sw, open, entry, first: false, changed, was });
        for (const b of r.bad) bad.push(`${sw ? "on" : "off"} [${open.join(",")}]: ${b}`);
        was = s5HintExpect(level, sw, open);
      };
      const extra = CLIP_IDS.filter((id) => id !== dealt && id !== GUIDED).slice(0, 2);
      await d.sw();
      await check(false, [dealt], "switch");
      await d.clip(extra[0]);
      await check(false, [dealt, extra[0]], extra[0]);
      await d.clip(extra[1]);
      await check(false, [dealt, ...extra], extra[1]);
      await d.clip(extra[0]);
      await check(false, [dealt, extra[1]], extra[0]);
      await d.clip(extra[1]);
      await check(false, [dealt], extra[1]);
      // The repro: the loose clip goes back on with the switch off. Every clip is connected; the switch is the only break.
      await d.clip(dealt);
      await check(false, [], dealt);
      s = await d.snap();
      const a = await s5Access(page);
      t.none(bad, `${label}, hint level ${level}: switch off with one, two, three and no clips open reads true (goal, observation, pill, hint, accessible states, spoken line)`);
      t.eq([s.prompt, s.hint?.text ?? null, s.region, s.pill], [L("il5.s5.prompt"), level === 0 ? null : L(level === 1 ? "il5.s5.hint1" : "il5.s5.hint2Switch"), null, L("il5.status.lampOff")], `${label}, hint level ${level}: with the switch as the only break the goal is "${L("il5.s5.prompt")}" and ${level === 0 ? "no hint shows" : "the hint makes any clip search conditional on the lamp staying dark"}`);
      t.none(RETIRED_S5.filter((x) => a.tree.includes(x) || (s.live ?? "").includes(x)), `${label}, hint level ${level}: nothing shown, named or spoken tells the learner to fix a loose clip`);
      t.eq(a.clips.map((c) => c.checked), CLIP_IDS.map(() => "true"), `${label}: every clip reads connected to a screen reader`);
      if (level > 0) t.ok(/If the lamp stays dark/.test(s.hint.text), `${label}, hint level ${level}: the hint's clip search is conditional`, s.hint.text);
      if (label === "first fault" || label === "practice after mastery 3") await shot(`${label.replace(/\s+/g, "-")}-h${level}-switch-only`);
      await railFits(t, page, `${label}, hint level ${level}, switch only`);
      // The switch alone ends the attempt.
      await d.sw();
      s = await d.snap();
      t.eq([s.solved?.outcome, s.results[0], s.open, s.sw], [outcome.outcome, L(outcome.xp), [], true], `${label}, hint level ${level}: the switch alone restores the light: ${outcome.outcome}`);
      t.eq(s.live, [`${L("il5.status.closedCircuit")}.`, s.solved.line, L("il5.s5.bookRestoredLive"), L(outcome.xp)].join(" "), `${label}: the result is announced with the switch as the last step`);
      t.lacks(s.rail, outcome.outcome === "unaided" ? ["+25"] : outcome.outcome === "assisted" ? ["+30"] : ["This run: +30", "This run: +25"], `${label}: no XP the run did not earn`);
    };
    const UNAIDED = { outcome: "unaided", xp: "il5.s5.xpUnaided" };
    const ASSISTED = { outcome: "assisted", xp: "il5.s5.xpAssisted" };
    const PRACTICE_M = { outcome: "practice", xp: "il5.s5.xpPracticeMastered" };
    const PRACTICE = { outcome: "practice", xp: "il5.s5.xpPracticeOnly" };

    // Session A: first fault unhinted (+30), then practice after mastery at each hint level, then a replay.
    await d.toS5();
    await attempt("first fault", 0, L("il5.s5.text"), UNAIDED);
    for (const level of [0, 1, 2]) {
      await d.act("deal");
      await attempt(`practice after mastery ${level + 1}`, level, L("il5.s5.replayTextPracticeMastered"), PRACTICE_M);
    }
    await d.act("restart");
    await d.toS5();
    await attempt("replayed run after mastery", 2, L("il5.s5.replayTextPracticeMastered"), PRACTICE_M);

    // Session B: first fault with Hint 1 (+25), fresh faults with More help, Hint 1 and no hint (+30).
    await d.reload();
    await d.toS5();
    await attempt("first fault", 1, L("il5.s5.text"), ASSISTED);
    await d.act("deal");
    await attempt("fresh fault 1", 2, L("il5.s5.replayTextFresh"), ASSISTED);
    await d.act("deal");
    await attempt("fresh fault 2", 1, L("il5.s5.replayTextFresh"), ASSISTED);
    await d.act("deal");
    await attempt("fresh fault 3", 0, L("il5.s5.replayTextFresh"), UNAIDED);

    // Session C: first fault with More help (+25), then Replay from start: an unseen fault, unhinted (+30).
    await d.reload();
    await d.toS5();
    await attempt("first fault", 2, L("il5.s5.text"), ASSISTED);
    await d.act("restart");
    await d.toS5();
    await attempt("replayed run, unseen fault", 0, L("il5.s5.text"), UNAIDED);

    // Session D: every spot used up with hints, then practice at each hint level (no XP, +25 kept).
    await d.reload();
    await d.toS5();
    for (let n = 1; n <= 5; n += 1) {
      await d.act("hint");
      await d.solve();
      await d.act("deal");
    }
    for (const level of [0, 1, 2]) {
      await attempt(`practice, every spot seen ${level + 1}`, level, L("il5.s5.replayTextPractice"), PRACTICE);
      const s = await d.snap();
      t.eq(s.results, [L("il5.s5.xpPracticeOnly"), L("il5.s5.bestAssisted")], "practice keeps Session best +25 and pays nothing");
      await d.act("deal");
    }
  });
}

// Neon 1: a solve in a skipped run (QA Next page) gives back only the spot its own deal took. It never puts back a
// clip that was already seen, and never a clip whose hints were shown.
gate("s5-skipped-latch", { query: "?review=1", reduced: true, timeout: 400000 }, async ({ t, page, d, shot }) => {
  const benchStops = () => page.evaluate(() => [...document.querySelectorAll(".sio-bench-pane .il-hit")].filter((e) => e.tabIndex === 0).length);
  const skipToS5 = async () => {
    for (let i = 0; i < 4; i += 1) await d.act("skip");
    await d.settle(80);
  };
  // Repro A: every spot used up with hints, then a skipped practice solve, then a clean run.
  await d.toS5();
  const dealt = [];
  for (let n = 1; n <= 5; n += 1) {
    dealt.push((await d.snap()).open[0]);
    await d.act("hint");
    await d.solve();
    if (n < 5) await d.act("deal");
  }
  let s = await d.snap();
  t.eq([[...dealt].sort(), s.solved?.line, s.deal], [[...MASTERY].sort(), L("il5.s5.solvedAssistedExhausted"), L("il5.s5.practiceAnotherBtn")], "five assisted solves use up the five spots");
  for (let round = 1; round <= 3; round += 1) {
    await d.act("restart");
    await skipToS5();
    s = await d.snap();
    t.eq([s.text, s.open.length], [L("il5.s5.replayTextPractice"), 1], `skipped run ${round}: a practice fault`);
    const clip = s.open[0];
    await d.solve();
    s = await d.snap();
    t.eq([s.solved, s.results, s.deal], [{ outcome: "skipped", line: L("il5.s5.skippedPriorSolved") }, [L("il5.s5.xpSkipped"), L("il5.s5.bestAssisted")], null], `skipped run ${round} (${clip}): lit, 0 XP, session best +25 kept, no deal`);
    t.eq(await benchStops(), 0, `skipped run ${round}: the solved bench is out of the Tab order`);
  }
  await d.act("restart");
  await d.toS5();
  s = await d.snap();
  t.eq([s.text, s.live], [L("il5.s5.replayTextPractice"), `${L("il5.s5.replayTextPractice")} ${L("il5.s5.neutralInitial")}`], "the clean run after the skipped solves is still a practice fault: no seen clip came back");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["practice", [L("il5.s5.xpPracticeOnly"), L("il5.s5.bestAssisted")]], "and it pays nothing: practice, session best +25 kept");
  t.lacks(s.rail, ["+30"], "no unaided XP after an exhausted pool, whatever was skipped");
  await shot("exhausted-then-skipped-solve-then-clean-run");

  // Repro B: More help on the first fault, Next page, Replay from start, skip back, solve it in the skipped run.
  await d.reload();
  await d.toS5();
  const hinted = (await d.snap()).open[0];
  await d.act("hint");
  await d.act("hint");
  await d.act("skip");
  s = await d.snap();
  t.eq([s.text, s.results, await benchStops()], [L("il5.s5.skippedRecap"), [L("il5.s5.xpSkipped")], 0], "Next page on Screen 5: skipped recap, and the locked bench leaves the Tab order");
  t.ok(s.focus !== "body" && !["switch", ...CLIP_IDS].includes(s.focus), "focus stays in the lesson and off the locked bench", s.focus);
  const stops = [];
  for (let i = 0; i < 10; i += 1) {
    await page.keyboard.press("Tab");
    stops.push(await page.evaluate(() => document.activeElement?.dataset?.clip ?? document.activeElement?.dataset?.control ?? ""));
  }
  t.none(stops.filter(Boolean), "Tab never lands on the skipped bench");
  await shot("s5-skipped-bench-locked");
  await d.act("restart");
  await skipToS5();
  s = await d.snap();
  t.eq([s.open, s.hint?.level, s.hint?.text], [[hinted], "2", s5HintExpect(2, true, [hinted]).text], "skipping back to Screen 5: the same fault, More help still latched");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["skipped", [L("il5.s5.xpSkipped")]], "solved in the skipped run: 0 XP");
  // The hinted clip keeps its spot: it is never dealt as a fresh fault again.
  const later = [];
  for (let n = 1; n <= 4; n += 1) {
    if (n === 1) {
      await d.act("restart");
      await d.toS5();
    } else await d.act("deal");
    s = await d.snap();
    later.push(s.open[0]);
    t.eq([s.hint, s.text], [null, L(n === 1 ? "il5.s5.text" : "il5.s5.replayTextFresh")], `clean fault ${n} (${s.open[0]}): an unseen spot with no hint showing`);
    await d.act("hint");
    await d.solve();
    s = await d.snap();
    t.eq([s.solved?.outcome, s.results], ["assisted", [L("il5.s5.xpAssisted")]], `clean fault ${n}: assisted, +25`);
  }
  t.eq([[...later].sort(), later.includes(hinted)], [MASTERY.filter((id) => id !== hinted).sort(), false], "the four later fresh faults are the four other spots: the hinted clip never came back as fresh");
  t.eq([s.solved?.line, s.deal], [L("il5.s5.solvedAssistedExhausted"), L("il5.s5.practiceAnotherBtn")], "after them every spot has appeared: only practice is offered");
  await d.act("deal");
  await d.solve();
  s = await d.snap();
  t.eq([s.solved?.outcome, s.results], ["practice", [L("il5.s5.xpPracticeOnly"), L("il5.s5.bestAssisted")]], "an unhinted solve now is practice: the skipped solve bought no +30");
  t.note("hinted", hinted);
  t.note("laterFresh", later);
});

// Neon 2: focus rings are 3 px at every device pixel ratio (2.5 px computed to 2 px at 2x and 3x as well as 1x).
for (const dpr of [1, 1.5, 2, 3]) {
  gate(`focus-dpr-${dpr}`, { reduced: true, dpr }, async ({ t, page, d, shot }) => {
    const ring = () =>
      page.evaluate(() => {
        const a = document.activeElement;
        const el = a?.matches(".il-options input") ? a.closest(".il-option") : a;
        const c = getComputedStyle(el);
        return { who: el.className.split(" ").find((x) => /sio-exit|il-option|il-hit|sio-btn|sio-icon-btn/.test(x)) ?? el.tagName, width: c.outlineWidth, style: c.outlineStyle, dpr: devicePixelRatio };
      });
    const widths = {};
    const stop = async (selector, name) => {
      const ok = await d.tabTo(selector);
      const r = await ring();
      widths[name] = r.width;
      t.ok(ok && r.style === "solid" && parseFloat(r.width) >= 2.5 && r.width === "3px", `${name}: 3 px solid focus ring at ${dpr}x`, JSON.stringify(r));
      return r;
    };
    t.eq(await page.evaluate(() => devicePixelRatio), dpr, `the page runs at ${dpr}x`);
    await stop(".sio-exit", "exit link");
    await stop('[data-control="switch"]', "Screen 1 switch");
    await shot(`s1-switch-ring-${dpr}x`);
    await page.keyboard.press("Space");
    await stop('[data-primary="true"]', "Continue");
    await d.primary();
    await d.waitScreen("s2");
    await d.settle(80);
    await stop(".il-options input", "Predict option");
    await shot(`s2-option-ring-${dpr}x`);
    await page.keyboard.press("Space");
    await d.primary();
    await d.pick("why", 1);
    await d.primary();
    await stop('.il-hit-clip[data-clip="minus"]', "Screen 2 wire clip");
    await d.clip("minus");
    await d.clip("minus");
    await d.primary();
    await stop("[data-reconcile]", "Explain option button");
    await d.poke('[data-reconcile="0"]');
    await d.primary();
    await d.waitScreen("s3");
    await stop('.il-hit-seg[data-seg="0"]', "Screen 3 segment");
    await d.passS3();
    await d.passS4();
    await stop(".il-hit-clip", "Screen 5 clip");
    await shot(`s5-clip-ring-${dpr}x`);
    await stop('[data-action="hint"]', "Show hint");
    t.note("outlineWidths", widths);
  });
}

// Neon 3: the minus-only Explain route (the longest Student Ohmie result line) overflowed the 356 px rail by up to
// 17 px from 681 to 697 px of height. Every height from 640 to 770 px at the narrow widths, then all 16 answer pairs
// at the sizes around the old cliff.
gate("rail-cliffs-minus", { reduced: true, timeout: 900000 }, async ({ t, page, d, shot }) => {
  const measure = async (w, h) => {
    await page.setViewportSize({ width: w, height: h });
    await d.settle(25);
    return page.evaluate(() => {
      const body = document.querySelector(".il-card-body");
      body.scrollTop = 0;
      const buttons = [...document.querySelectorAll(".il-primary button")].map((b) => b.getBoundingClientRect());
      const se = document.scrollingElement;
      const h2 = document.querySelector("#il5-heading").getBoundingClientRect();
      const last = body.lastElementChild.getBoundingClientRect();
      const b = body.getBoundingClientRect();
      return {
        overflow: Math.round(body.scrollHeight - body.clientHeight),
        fits: buttons.every((r) => r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth) && se.scrollWidth <= innerWidth && se.scrollHeight <= innerHeight && h2.top >= b.top - 0.5 && last.bottom <= b.bottom + 1.5,
        more: body.dataset.more === "true",
      };
    });
  };
  const toExplain = async (predict, why) => {
    await d.passS1();
    await d.toS2Test({ predict, why });
    await d.clip("minus");
    await d.clip("minus");
    await d.primary();
    await d.settle(80);
  };
  await toExplain(2, 1);
  let s = await d.snap();
  t.eq([s.step, s.guess], ["explain", L("il5.s2.studentDidNotHold")], "the minus-only route shows the longest Student Ohmie result line");
  const WIDTHS = [1024, 1040, 1060, 1080, 1100, 1101, 1152, 1280];
  const sweep = async (name) => {
    const bad = [];
    let worst = 0;
    for (const w of WIDTHS) {
      for (let h = 640; h <= 770; h += 1) {
        const r = await measure(w, h);
        worst = Math.max(worst, r.overflow);
        if (r.overflow > 1 || !r.fits || r.more) bad.push(`${w}x${h}: ${r.overflow} px`);
      }
    }
    t.none(bad, `${name}: fits at every height from 640 to 770 px at ${WIDTHS.join(", ")} px wide (no fade, footer and Engineering depth line in view)`);
    t.note(`worst ${name}`, worst);
  };
  await sweep("Explain before the pick (minus only, reason: one closed loop)");
  await page.setViewportSize({ width: 1024, height: 681 });
  await shot("explain-minus-only-1024x681");
  await page.setViewportSize({ width: 1100, height: 697 });
  await shot("explain-minus-only-1100x697");
  await page.setViewportSize({ width: 1024, height: 761 });
  await shot("explain-minus-only-1024x761");
  await d.poke('[data-reconcile="1"]');
  await sweep("Explain after the pick (minus only)");
  await page.locator(".il-depth-toggle").click();
  await sweep("Explain after the pick, Engineering depth open (minus only)");
  await page.locator(".il-depth-toggle").click();
  await d.clip("minus");
  await sweep("Explain after the pick, minus wire open again (reconnect line)");
  // All 16 answer pairs before the pick, at the sizes on both sides of the 680 and 760 px rules.
  const SIZES = [[1024, 680], [1024, 681], [1024, 689], [1024, 697], [1024, 698], [1024, 760], [1024, 761], [1060, 681], [1100, 681], [1100, 697], [1101, 681], [1280, 681], [1280, 761]];
  const pairBad = [];
  let pairWorst = { overflow: 0, at: "" };
  for (let predict = 0; predict < 4; predict += 1) {
    for (let why = 0; why < 4; why += 1) {
      await page.setViewportSize({ width: 1280, height: 800 });
      await d.reload();
      await toExplain(predict, why);
      for (const [w, h] of SIZES) {
        const r = await measure(w, h);
        if (r.overflow > pairWorst.overflow) pairWorst = { overflow: r.overflow, at: `predict ${predict} why ${why} ${w}x${h}` };
        if (r.overflow > 1 || !r.fits || r.more) pairBad.push(`predict ${predict} why ${why} ${w}x${h}: ${r.overflow} px`);
      }
    }
  }
  t.none(pairBad, `all 16 answer pairs on the minus-only route fit before the pick at ${SIZES.length} sizes around the 680 and 760 px rules`);
  t.note("worstPair", pairWorst);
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
console.log(`Instant Loop five-screen gates: ${selected.length} gates, ${JOBS} at a time, host ${HOST}, copy SHA ${COPY_SHA} (${COPY_KEYS} keys)`);
await Promise.all(
  Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
    while (queue.length) {
      const g = queue.shift();
      const r = await runGate(browser, g);
      results.push(r);
      console.log(`${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(28)} ${String(r.passes).padStart(3)} pass ${String(r.fails).padStart(2)} fail ${r.secs.toFixed(1).padStart(6)} s`);
      for (const line of r.failed) console.log(`     ${line.slice(0, 420)}`);
    }
  }),
);
await browser.close();
results.sort((a, b) => selected.findIndex((g) => g.name === a.name) - selected.findIndex((g) => g.name === b.name));
const total = results.reduce((n, r) => n + r.passes, 0);
const failed = results.reduce((n, r) => n + r.fails, 0);
const summary = [
  `Instant Loop five-screen gates ${new Date().toISOString()} host ${HOST} copy SHA ${COPY_SHA} (${COPY_KEYS} keys)`,
  ...results.map((r) => `${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(28)} ${r.passes} pass ${r.fails} fail ${r.secs} s`),
  `${failed ? "FAILED" : "ALL PASS"}: ${results.length} gates, ${total} checks passed, ${failed} failed, ${((Date.now() - started) / 1000).toFixed(0)} s`,
].join("\n");
writeFileSync(join(OUT, "summary.txt"), `${summary}\n`);
writeFileSync(join(OUT, "summary.json"), `${JSON.stringify({ host: HOST, copySha: COPY_SHA, copyKeys: COPY_KEYS, results }, null, 2)}\n`);
console.log(summary.split("\n").at(-1));
process.exit(failed ? 1 : 0);
