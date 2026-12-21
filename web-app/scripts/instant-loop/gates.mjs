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
if (COPY_KEYS !== 202) throw new Error(`contract.ts parse found ${COPY_KEYS} keys, expected 202`);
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

async function openPage(browser, { width = 1280, height = 800, reduced = false, forced = false, query = "", seed = 7 }) {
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
    if (reduced) await act("prof-trace");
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

/** Clip controls whose centre lies on the drawn hint band (the wide stroke of its first path). */
function regionClips(page) {
  return page.evaluate(() => {
    const band = document.querySelector(".il5-hint-region path");
    if (!band) return null;
    const inverse = band.getScreenCTM().inverse();
    return [...document.querySelectorAll(".il-hit-clip")]
      .filter((b) => {
        const r = b.getBoundingClientRect();
        return band.isPointInStroke(new DOMPoint(r.left + r.width / 2, r.top + r.height / 2).matrixTransform(inverse));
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
  await d.primary();
  await d.waitScreen("s2");
  s = await d.snap();
  t.eq([s.sw, s.pill, s.heading], [false, L("il5.status.lampOff"), SCREEN_OF(2)], "the rocker's off state carries into the cutaway");
  t.eq(s.live, L("il5.s2.entryLive"), "Screen 2 entry is announced");
  await d.toS2Test();
  s = await d.snap();
  t.eq([s.step, s.nudge, s.primary.ready], ["test", L("il5.s2.test.nudgeSwitchOn"), false], "a lamp left off reaches Test with the switch-on line");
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
  t.eq([s.lit, s.primary.ready, s.nudge, s.promptDone], [true, false, null, "false"], "no credit: the wire was opened while the lamp was already off");
  // No credit: both wires open at once. Each state says what to do next.
  await d.clip("plus");
  s = await d.snap();
  t.eq([s.nudge, s.live], [L("il5.s2.test.nudgeReconnect"), `${wireOpen("plus")} ${L("il5.s2.test.nudgeReconnect")}`], "a clean powered open: the lamp went dark, said once");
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
  t.eq([s.lit, s.primary.ready, s.nudge], [true, false, null], "no credit: the other wire was opened and closed mid-cycle");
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
  t.eq([s.pill, s.live, s.primary.ready, s.bulbLit], [L("il5.status.openCircuit"), L("il5.s3.liveOpen"), false, "false"], "switch off: open circuit, lamp off, still locked");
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
  t.eq(s.live, `${L("il5.s4.liveModelDone")} ${L("il5.s4.textRepair")}`, "the worked trace result is announced when the sweep ends");
  t.ok(s.focus !== "body", "focus is kept inside the lesson when the trace button goes", s.focus);
  // Detour 1: switch off, then the clip. The line follows the loop as it stands.
  await d.sw();
  s = await d.snap();
  t.eq([s.s4line, s.pill, s.target], [L("il5.s4.wrongSwitch"), L("il5.status.lampOff"), true], "switch off: targeted line; the ring stays on the clip that is still open");
  await d.clip(GUIDED);
  s = await d.snap();
  t.eq([s.open, s.primary.ready, s.bulbLit], [[], false, "false"], "no credit: clip closed with the switch off");
  t.eq([s.s4line, s.prompt, s.target], [L("il5.s4.wrongSwitchAfterFix"), L("il5.s4.promptCloseLoop"), false], "the line and the prompt now ask for the switch (not for a clip that is already on); the ring is gone");
  t.eq(s.live, `${fill(L("il5.clip.stateClosed"), { name: CLIP_NAME[GUIDED] })} ${L("il5.s4.wrongSwitchAfterFix")}`, "that state is announced");
  await shot("s4-clip-on-switch-off");
  await d.sw();
  s = await d.snap();
  t.eq([s.primary.ready, s.s4line, s.pill, s.target, s.prompt], [true, L("il5.s4.successRestored"), L("il5.status.closedCircuit"), false, L("il5.s4.prompt")], "restored after a detour: the plainer success line");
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
  await d.settle(2900);
  let s = await d.snap();
  t.eq([s.profSteps, s.profBtn, s.target, s.open], [["current", "todo"], true, false, [GUIDED]], "reduced motion: step 1 stays until the button is pressed again");
  await d.clip(GUIDED);
  t.eq((await d.snap()).open, [GUIDED], "reduced motion: clips locked on step 1");
  await d.act("prof-trace");
  s = await d.snap();
  t.eq([s.profSteps, s.target, s.profBtn, s.lockedChip], [["done", "done"], true, false, false], "reduced motion: the second press shows step 2 and the target, and the repair opens at once");
  t.eq(s.live, `${L("il5.s4.step2Label")}. ${L("il5.s4.liveModelDone")} ${L("il5.s4.textRepair")}`, "reduced motion: step 2 and the result are announced together");
  await d.clip("switchBattery");
  s = await d.snap();
  t.eq([s.s4line, s.open.sort(), s.target], [L("il5.s4.wrongOtherClip"), [GUIDED, "switchBattery"].sort(), true], "another clip opened: targeted line");
  t.eq(s.live, `${fill(L("il5.clip.stateOpen"), { name: CLIP_NAME.switchBattery })} ${L("il5.s4.wrongOtherClip")}`, "the detour is announced");
  await d.clip(GUIDED);
  s = await d.snap();
  t.eq([s.primary.ready, s.lit, s.target], [false, false, false], "no credit: the loose clip closed while another is open; the ring leaves the closed clip");
  t.eq([s.s4line, s.prompt], [L("il5.s4.wrongOtherClipAfterFix"), L("il5.s4.promptCloseLoop")], "the line and the prompt ask for the remaining gap");
  await d.sw();
  s = await d.snap();
  t.eq([s.s4line, s.prompt], [L("il5.s4.wrongSwitchAndOtherClip"), L("il5.s4.promptCloseLoop")], "switch off as well: the line names both");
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
  t.eq([s.s4line, s.primary.ready, s.target, s.promptDone, s.prompt], [L("il5.s4.success"), true, false, "true", L("il5.s4.prompt")], "a clean repair gets the trace-method success line");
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
    // The first burst that lands after the sweep may legitimately close the clip: that ends the loop.
    if (s.ring || s.open.join() !== GUIDED || !s.sw || s.screen !== "s4" || Date.now() - started > 9000) break;
    await d.settle(30);
  }
  const ms = Date.now() - started;
  t.ok(ms >= 2300 && ms < 9000, `nothing on the bench changed for ${bursts} bursts of presses on the button, the loose clip, the switch and Continue: the repair opens only after both waits (about 2.4 s)`, `${ms} ms, open ${s.open}, switch ${s.sw}`);
  t.eq(seen, ["current,todo", "done,current", "done,done"], "the trace still shows step 1, then step 2, then done");
  t.note("rapidInput", { bursts, ms });
  if (s.open.length) await d.clip(GUIDED);
  s = await d.snap();
  t.eq([s.s4line, s.sw, s.open, s.primary.ready], [L("il5.s4.success"), true, [], true], "one press on the loose clip after the trace repairs it cleanly; the switch was never flipped");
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
  t.eq(await regionClips(page), CLIP_IDS.filter((id) => PLUS.has(id) === (side === "plus")), "the band covers every clip on that side, never one clip");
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
  t.eq([s.step, s.primary.ready], ["test", true], "a clean open and reconnect then Next in one tick: the cycle counts, the Next that was still locked when pressed does not");
  await d.primary();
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
