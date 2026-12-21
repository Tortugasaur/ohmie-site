#!/usr/bin/env node
// Instant Loop (Lesson 1) browser gates for the private QA route /qa/instant-loop (item 564, round 3).
// Every gate opens its own browser context (seeded Math.random, every host but the dev server blocked), plays the real
// lesson with real clicks and keys, and prints PASS / FAIL lines. Exit code 1 when any check fails.
//
//   node scripts/instant-loop/gates.mjs [--host HOST:PORT] [--out DIR] [--only a,b,prefix*] [--jobs N] [--list]
//
// Needs the dev server running (npm run dev). Browser: IL_PLAYWRIGHT_CORE (playwright-core index.mjs) and IL_CHROME
// (Chromium executable) override the training-pc defaults. Evidence goes to --out: logs/<gate>.txt, shots/<gate>/,
// records/<gate>.json, summary.txt and summary.json.
//
// Gates: scoring and no-credit cases (Cards 5-8, replays, exhaustion through deal 7+, Replay from start with prior
// +25 / +30, a legitimate fresh upgrade), same-tick help and post-solve edits, skip, Card 4 timeline (strip and live
// parity, first-glow freeze at +30 s / +60 s, Replay turn-on, Pause, reduced static step), hit geometry at 1280x640 in
// normal / forced / reduced / forced+reduced (real clicks on both prong tips, grip and gap of every open clip,
// neighbours, one Tab stop per clip, bulb vs callouts, plate label, Card 2 AA box vs e-, rail, readout), Card 8 Pause
// with an inert stage, keyboard flow and storage, Card 1 to 3 transitions, Card 2-5 prompt records, and full
// playthroughs at 1024x768, 1280x800, 1440x900, 1280x640, reduced and forced.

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
const OUT = arg("out", "/tmp/il-gates");
const JOBS = Math.max(1, Number(arg("jobs", "4")));
const ONLY = arg("only", "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const PW = process.env.IL_PLAYWRIGHT_CORE ?? "/home/luigi/ohmie-trio/node_modules/playwright-core/index.mjs";
const CHROME = process.env.IL_CHROME ?? "/home/luigi/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome";

const here = dirname(fileURLToPath(import.meta.url));
const contractSrc = readFileSync(join(here, "../../lib/lesson/instantLoop/contract.ts"), "utf8");
/** The generated copy contract, key for key (values are one-line JSON strings). */
const IL = Object.fromEntries([...contractSrc.matchAll(/^\s*"(l1\.[^"]+)":\s*("(?:[^"\\]|\\.)*"),?$/gm)].map((m) => [m[1], JSON.parse(m[2])]));
const COPY_SHA = /Canonical copy SHA-256 ([0-9a-f]{64})/.exec(contractSrc)?.[1] ?? "unknown";
if (Object.keys(IL).length < 250) throw new Error(`contract.ts parse found only ${Object.keys(IL).length} keys`);
const L = (key) => {
  if (!(key in IL)) throw new Error(`missing contract key ${key}`);
  return IL[key];
};

const CLIP_IDS = ["supplyPlus", "lampIn", "lampOut", "switchBulb", "switchSupply", "supplyMinus"];
const PLUS = new Set(["supplyPlus", "lampIn"]);
/** The open jaw as drawn, in its own frame (SupplyBench JAW_SHAPE). */
const JAW = { prongTop: { x: 16, y: -11 }, prongBottom: { x: 16, y: 11 }, grip: { x: -19, y: 0 } };
const MIN_LABEL_PX = 10.25;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const REPLAY_RE = new RegExp(`^\\s*(${[L("l1.c8.replayLabel"), L("l1.c7.replayUnaidedLabel"), L("l1.c7.replayPracticeLabel")].map(esc).join("|")})\\s*$`);
const HINTS = ["l1.c7.hintLoopClosedNoPush", "l1.c7.hintPushOnGapOpen", "l1.c7.hintSwitchAndGap", "l1.c7.hintSwitchOnly", "l1.c7.hintBothOpen"].map(L);
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, k) => values[k] ?? `{${k}}`);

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
    this.log(`${cond ? "PASS" : "FAIL"} ${label}${detail ? ` [${detail}]` : ""}`);
    return cond;
  }
  eq(actual, expected, label) {
    const same = JSON.stringify(actual) === JSON.stringify(expected);
    return this.ok(same, label, same ? "" : `got ${JSON.stringify(actual)?.slice(0, 300)} want ${JSON.stringify(expected)?.slice(0, 300)}`);
  }
  has(text, needle, label) {
    return this.ok((text ?? "").includes(needle), label, (text ?? "").includes(needle) ? "" : `"${needle.slice(0, 70)}" not in "${(text ?? "").slice(0, 220)}"`);
  }
  lacks(text, needles, label) {
    const leaked = needles.filter((n) => n && (text ?? "").includes(n));
    return this.ok(leaked.length === 0, label, leaked.length ? `leaked: ${leaked.map((s) => s.slice(0, 60)).join(" | ")}` : "");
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

async function openPage(browser, { width = 1280, height = 800, reduced = false, forced = false, query = "", seed = 7 }) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    reducedMotion: reduced ? "reduce" : "no-preference",
    forcedColors: forced ? "active" : "none",
  });
  await ctx.route((url) => url.host !== HOST, (route) => route.abort());
  await ctx.addInitScript(MULBERRY, seed);
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto(`http://${HOST}/qa/instant-loop${query}`, { waitUntil: "networkidle" });
  await page.waitForSelector(".il-root", { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);
  return { ctx, page, errors };
}

/** Lesson driver: selectors, the standard walk and the fault fix, all through real Playwright input. */
function driver(page, { reduced = false } = {}) {
  const settle = (ms = 90) => page.waitForTimeout(ms);
  const d = {
    settle,
    live: async () => (await page.locator(".sio-bench-pane > [aria-live=polite]").textContent()) ?? "",
    rail: async () => (await page.locator(".il-card").textContent()) ?? "",
    body: () => page.evaluate(() => document.body.textContent ?? ""),
    cardNo: async () => Number(/Card (\d+)/.exec((await page.locator(".il-position .sr-only").textContent()) ?? "")?.[1] ?? 0),
    contBtn: () => page.getByRole("button", { name: L("l1.runner.continue"), exact: true }),
    contEnabled: async () => (await d.contBtn().getAttribute("aria-disabled")) !== "true",
    async cont() {
      const before = await d.cardNo();
      await d.contBtn().click();
      await page.waitForFunction((b) => !document.querySelector(".il-position .sr-only")?.textContent?.includes(`Card ${b} of`), before, { timeout: 8000 });
      await settle(150);
    },
    /** Replay Continue: back to the recap (same card number when the replay started on Card 8). */
    async leave() {
      await d.contBtn().click();
      await page.waitForFunction((label) => [...document.querySelectorAll(".il-phase")].some((e) => e.textContent === label), L("l1.runner.modeRecap"), { timeout: 8000 });
      await settle(150);
    },
    sw: () => page.locator(".il-hit-switch, .il-hit-rocker").first(),
    swOn: async () => (await d.sw().getAttribute("aria-checked")) === "true",
    async toggle() {
      await d.sw().click();
      await settle();
    },
    clip: (id) => page.locator(`.il-hit-clip[data-clip="${id}"]`),
    async flip(id) {
      await d.clip(id).click();
      await settle();
    },
    openClips: () => page.evaluate(() => [...document.querySelectorAll(".il-hit-clip[data-open]")].map((e) => e.dataset.clip)),
    pct: async () => Number(await page.getByRole("slider").getAttribute("aria-valuenow")),
    async key(k) {
      await page.getByRole("slider").focus();
      await page.keyboard.press(k);
      await settle();
    },
    radio: (g, i) => page.getByRole("radiogroup").nth(g).getByRole("radio").nth(i).check(),
    async lock() {
      await page.getByRole("button", { name: L("l1.peoe.commitButton") }).click();
      await settle();
    },
    async rec(i) {
      await page.locator(".il-reconcile button").nth(i).click();
      await settle();
    },
    recCount: () => page.locator(".il-reconcile button").count(),
    helpBtn: () => page.getByRole("button", { name: L("l1.c7.showHintLabel") }),
    async help() {
      await d.helpBtn().click();
      await settle();
    },
    results: async () => (await page.locator(".il-result").allTextContents()).map((s) => s.trim()),
    sides: async () => (await page.locator(".il-side-pills li").allTextContents()).map((s) => s.trim()),
    pill: async () => ((await page.locator(".il-pill").textContent()) ?? "").trim(),
    faultText: async () => ((await page.locator(".il-card .il-text").first().textContent()) ?? "").trim(),
    feedback: async () => (await page.locator(".il-card .il-feedback").allTextContents()).map((s) => s.trim()),
    replayBtn: () => page.locator(".il-card button").filter({ hasText: REPLAY_RE }).first(),
    replayLabel: async () => ((await d.replayBtn().textContent()) ?? "").trim(),
    /** Press the replay button (Card 7 secondary, replay rail or Card 8) and wait for the fresh, unsolved deal. */
    async deal() {
      const label = await d.replayLabel();
      await d.replayBtn().click();
      await d.helpBtn().waitFor({ timeout: 8000 });
      await settle(150);
      return label;
    },
    async replayFromStart() {
      await page.getByRole("button", { name: L("l1.runner.replayLesson") }).click();
      await page.waitForFunction(() => document.querySelector(".il-position .sr-only")?.textContent?.includes("Card 1 of"), null, { timeout: 8000 });
      await settle(150);
    },
    // The standard walk (Leo's correct picks; any pick is accepted, so the picks only keep verdicts stable).
    async c1(endOn = true) {
      await d.toggle();
      if (!endOn) await d.toggle();
      await d.cont();
    },
    async c2(endOn = true) {
      await d.radio(0, 1);
      await d.radio(1, 2);
      await d.lock();
      if (await d.swOn()) await d.toggle();
      await d.toggle();
      await d.rec(0);
      if (!endOn) await d.toggle();
      await d.cont();
    },
    async c3() {
      await d.radio(0, 1);
      await d.lock();
      if (!(await d.swOn())) await d.toggle();
      await d.key("End");
      await d.key("Home");
      await d.rec(1);
      await d.cont();
    },
    async c4() {
      await d.radio(0, 1);
      await d.radio(1, 3);
      await d.lock();
      await d.toggle();
      if (reduced) {
        await settle(200);
        await page.getByRole("button", { name: L("l1.c4.showGlowAria") }).click();
      }
      await page.locator(".il-reconcile button").first().waitFor({ timeout: 10000 });
      await d.rec(0);
      await d.cont();
    },
    async c5predict() {
      await d.radio(0, 3);
      await d.radio(1, 1);
      await d.lock();
    },
    async c5() {
      await d.c5predict();
      for (const id of ["lampIn", "switchBulb"]) {
        await d.flip(id);
        await d.flip(id);
      }
      await d.rec(1);
      await d.cont();
    },
    async c6() {
      await d.flip("lampOut");
      await d.cont();
    },
    /** Walk from Card 1 to the start of card n (2..7) along the standard path. */
    async to(n) {
      const steps = [d.c1, d.c2, d.c3, d.c4, d.c5, d.c6];
      for (let i = 0; i < n - 1; i += 1) await steps[i]();
    },
    /** Fix whatever fault is dealt (switch, supply, then each open clip), optionally pressing Show hint first. */
    async fix({ help = false } = {}) {
      if (help) await d.help();
      if (!(await d.swOn())) await d.toggle();
      if ((await d.pct()) === 0) await d.key("End");
      for (const id of await d.openClips()) await d.flip(id);
    },
  };
  return d;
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
    const shot = async (name, target = page) => {
      mkdirSync(shotDir, { recursive: true });
      await page.waitForTimeout(250);
      await target.screenshot({ path: join(shotDir, `${name}.png`) });
    };
    const work = g.fn({ t, page, d, shot, opts: g.opts, errors });
    let timer;
    const limit = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`gate timed out after ${g.opts.timeout ?? 240000} ms`)), g.opts.timeout ?? 240000);
    });
    await Promise.race([work, limit]).finally(() => clearTimeout(timer));
    t.ok(errors.length === 0, "no console or page errors", errors.join(" | ").slice(0, 400));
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

const rectsOverlap = (a, b, min = 0.5) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > min && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > min;

/** Screen points of an open clip: both prong tips and the grip from the drawn jaw's CTM, and the gap (button centre). */
function jawPoints(page, id) {
  return page.evaluate(
    ({ id, ids, jaw }) => {
      const g = document.querySelectorAll("svg.il-art .il-clip")[ids.indexOf(id)]?.querySelector(":scope > g");
      const btn = document.querySelector(`.il-hit-clip[data-clip="${id}"]`);
      if (!g || !btn) return null;
      const m = g.getScreenCTM();
      const map = (p) => ({ x: m.a * p.x + m.c * p.y + m.e, y: m.b * p.x + m.d * p.y + m.f });
      const r = btn.getBoundingClientRect();
      return { prongTop: map(jaw.prongTop), prongBottom: map(jaw.prongBottom), grip: map(jaw.grip), gap: { x: r.left + r.width / 2, y: r.top + r.height / 2 } };
    },
    { id, ids: CLIP_IDS, jaw: JAW },
  );
}

/** What a point hits: the owning .il-hit control's clip id / class, or the top element. */
function hitAt(page, p) {
  return page.evaluate(({ x, y }) => {
    const el = document.elementFromPoint(x, y);
    const hit = el?.closest(".il-hit");
    if (hit) return hit.dataset.clip ?? [...hit.classList].find((c) => c.startsWith("il-hit-")) ?? "il-hit";
    return el ? `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(" ")[0]}` : "none";
  }, p);
}

/** Every other bench control still owns its own centre. */
function neighbourCentres(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll(".il-hit")]
      .map((el) => {
        const r = el.getBoundingClientRect();
        const got = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest(".il-hit");
        return got === el ? null : `${el.dataset.clip ?? el.className} centre -> ${got?.dataset.clip ?? got?.className ?? "none"}`;
      })
      .filter(Boolean),
  );
}

/** hits.mjs: every control's edges and corners hit itself; no two hit rects intersect. */
function hitProbe(page) {
  return page.evaluate(() => {
    const rects = [...document.querySelectorAll(".il-hit")].map((el) => ({ el, r: el.getBoundingClientRect(), name: el.dataset.clip ?? el.getAttribute("aria-label") }));
    const misses = [];
    for (const { el, r, name } of rects) {
      const rad = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
      const k = Math.max(3, rad * 0.3 + 2);
      const pts = [[r.left + 2, r.top + r.height / 2], [r.right - 2, r.top + r.height / 2], [r.left + r.width / 2, r.top + 2], [r.left + r.width / 2, r.bottom - 2], [r.left + k, r.top + k], [r.right - k, r.top + k], [r.left + k, r.bottom - k], [r.right - k, r.bottom - k]];
      for (const [x, y] of pts) {
        if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
        const got = document.elementFromPoint(x, y)?.closest(".il-hit");
        if (got !== el) misses.push(`${name}@${x.toFixed(0)},${y.toFixed(0)}`);
      }
    }
    const overlaps = [];
    for (let i = 0; i < rects.length; i += 1)
      for (let j = i + 1; j < rects.length; j += 1) {
        const a = rects[i].r;
        const b = rects[j].r;
        if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0) overlaps.push(`${rects[i].name} x ${rects[j].name}`);
      }
    return { controls: rects.length, minSide: Math.min(...rects.map(({ r }) => Math.min(r.width, r.height))), misses, overlaps };
  });
}

/** Smallest rendered SVG label (CSS px) on the stage. */
function minLabel(page) {
  return page.evaluate(() => {
    let min = { px: Infinity, text: "" };
    for (const t of document.querySelectorAll("svg.il-art text")) {
      if (!t.textContent.trim()) continue;
      const m = t.getScreenCTM();
      if (!m) continue;
      const px = parseFloat(getComputedStyle(t).fontSize) * Math.hypot(m.a, m.b);
      if (px < min.px) min = { px, text: t.textContent.trim().slice(0, 30) };
    }
    return min;
  });
}

function railState(page) {
  return page.evaluate(() => {
    const body = document.querySelector(".il-card-body");
    const primary = document.querySelector(".il-primary button");
    const pr = primary?.getBoundingClientRect();
    return {
      overflow: Math.round(body.scrollHeight - body.clientHeight),
      cue: body.dataset.more === "true",
      primaryInView: pr ? pr.top >= 0 && pr.bottom <= innerHeight : null,
    };
  });
}

function stageRect(page) {
  return page.evaluate(() => {
    const r = document.querySelector(".il-stage").getBoundingClientRect();
    return { x: +r.left.toFixed(1), y: +r.top.toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1) };
  });
}

/** Card 4 bulb glass vs every callout box and badge; also the glass inside the viewport and the stage. */
function bulbClear(page) {
  return page.evaluate(() => {
    const glass = document.querySelector(".il-bulb circle.il-fade-fill")?.getBoundingClientRect();
    const stage = document.querySelector(".il-stage").getBoundingClientRect();
    if (!glass) return { error: "no bulb" };
    const boxes = [...document.querySelectorAll("svg.il-art .il-callout > rect")].map((r) => ({ r: r.getBoundingClientRect(), text: r.parentNode.textContent.slice(0, 30) }));
    const hits = boxes.filter(({ r }) => Math.min(r.right, glass.right) - Math.max(r.left, glass.left) > 0.5 && Math.min(r.bottom, glass.bottom) - Math.max(r.top, glass.top) > 0.5).map((b) => b.text);
    const inView = glass.top >= 0 && glass.left >= 0 && glass.bottom <= innerHeight && glass.right <= innerWidth;
    const inStage = glass.top >= stage.top - 0.5 && glass.bottom <= stage.bottom + 0.5 && glass.left >= stage.left - 0.5 && glass.right <= stage.right + 0.5;
    return { glass: [glass.left, glass.top, glass.width, glass.height].map((n) => +n.toFixed(1)), callouts: boxes.length, overlaps: hits, inView, inStage };
  });
}

function textRect(page, text) {
  return page.evaluate((text) => {
    const el = [...document.querySelectorAll("svg.il-art text")].find((t) => t.textContent.trim() === text);
    const r = el?.getBoundingClientRect();
    return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
  }, text);
}

function ringPos(page) {
  return page.evaluate(() => {
    const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(document.querySelector(".il-marker-ring")?.getAttribute("transform") ?? "");
    return m ? { x: +m[1], y: +m[2] } : null;
  });
}

function electronSnapshot(page) {
  return page.evaluate(() => [...document.querySelectorAll(".il-electrons > g:not(.il-marker-ring)")].slice(0, 8).map((g) => g.getAttribute("transform")).join(";"));
}

function stripState(page) {
  return page.evaluate(() => {
    const steps = [...document.querySelectorAll(".il-strip-step")];
    return {
      active: steps.findIndex((s) => s.dataset.state === "active") + 1,
      current: steps.findIndex((s) => s.getAttribute("aria-current") === "step") + 1,
      title: document.querySelector(".il-strip-step[data-state=active] .il-strip-title")?.textContent ?? "",
    };
  });
}

// ── Gates: scoring and no-credit ──────────────────────────────────────────────

gate("c5-cycles", { seed: 51 }, async ({ t, d, page, shot }) => {
  await d.to(5);
  await d.c5predict();
  const sides = async (label, plus, minus) => {
    const got = await d.sides();
    t.eq(got, [minus ? L("l1.c5.sideProgress.minusCounted") : L("l1.c5.sideProgress.minusNeeded"), plus ? L("l1.c5.sideProgress.plusCounted") : L("l1.c5.sideProgress.plusNeeded")], `${label}: side pills`);
  };
  const lives = [];
  const act = async (fn) => {
    await fn();
    lives.push(await d.live());
  };
  const notDone = async (label) => {
    t.eq(await d.recCount(), 0, `${label}: no Reconcile offered`);
    t.ok(!(await d.contEnabled()), `${label}: Continue still locked`);
  };
  const supply = () => page.getByRole("switch", { name: L("l1.bench.supplySwitchAria") });
  await sides("after Lock", false, false);

  // a. Unpowered (switch off): a cycle with the lamp dark counts nothing.
  lives.length = 0;
  await act(() => supply().click());
  await act(() => d.flip("lampIn"));
  await act(() => d.flip("lampIn"));
  await act(() => supply().click());
  await sides("unpowered switch-off cycle", false, false);
  t.lacks(lives.join(" "), [L("l1.c5.sideProgress.plusCounted")], "unpowered switch-off cycle: live never says counted");
  await notDone("unpowered switch-off cycle");

  // a2. Unpowered (supply at 0%).
  lives.length = 0;
  await act(() => d.key("Home"));
  await act(() => d.flip("lampOut"));
  await act(() => d.flip("lampOut"));
  await act(() => d.key("End"));
  await sides("unpowered 0% cycle", false, false);
  t.lacks(lives.join(" "), [L("l1.c5.sideProgress.minusCounted")], "unpowered 0% cycle: live never says counted");
  await notDone("unpowered 0% cycle");

  // b. Interrupted by the switch while the clip is open.
  lives.length = 0;
  await act(() => d.flip("lampIn"));
  await act(() => supply().click());
  await act(() => supply().click());
  await act(() => d.flip("lampIn"));
  await sides("switch-interrupted cycle", false, false);
  t.lacks(lives.join(" "), [L("l1.c5.sideProgress.plusCounted")], "switch-interrupted cycle: live never says counted");
  await notDone("switch-interrupted cycle");

  // c. Interrupted by 0% supply while the clip is open.
  lives.length = 0;
  await act(() => d.flip("supplyPlus"));
  await act(() => d.key("Home"));
  await act(() => d.key("End"));
  await act(() => d.flip("supplyPlus"));
  await sides("0%-interrupted cycle", false, false);
  t.lacks(lives.join(" "), [L("l1.c5.sideProgress.plusCounted")], "0%-interrupted cycle: live never says counted");
  await notDone("0%-interrupted cycle");

  // d. Multiple gaps: a second opening voids the first cycle; reclosing into a dark lamp counts nothing.
  lives.length = 0;
  await act(() => d.flip("lampIn"));
  await act(() => d.flip("lampOut"));
  await shot("multiple-gaps");
  t.eq(await d.pill(), L("l1.c5.statusPillOpen"), "two open gaps: Card 5 open pill");
  await act(() => d.flip("lampOut"));
  await act(() => d.flip("lampIn"));
  await sides("multiple-gap cycles", false, false);
  t.lacks(lives.join(" "), [L("l1.c5.sideProgress.plusCounted"), L("l1.c5.sideProgress.minusCounted")], "multiple-gap cycles: live never says counted");
  await notDone("multiple-gap cycles");

  // e. Same-side cycles: two plus-side cycles still leave the minus side needed.
  lives.length = 0;
  await act(() => d.flip("lampIn"));
  await act(() => d.flip("lampIn"));
  t.has(lives.join(" "), `${L("l1.c5.sideProgress.plusCounted")}.`, "first powered plus cycle: live says counted");
  await act(() => d.flip("supplyPlus"));
  await act(() => d.flip("supplyPlus"));
  await sides("two plus-side cycles", true, false);
  t.lacks(lives.join(" "), [L("l1.c5.liveDone")], "two plus-side cycles: no done line");
  await notDone("two plus-side cycles");

  // f. One powered minus-side cycle completes Observe.
  await d.flip("switchSupply");
  await d.flip("switchSupply");
  t.eq(await d.live(), L("l1.c5.liveDone"), "powered minus cycle: done line, live");
  t.eq(await d.recCount(), 2, "powered minus cycle: Reconcile offered");
  await d.rec(1);
  t.ok(await d.contEnabled(), "reconcile pick enables Continue");
  await shot("done");
});

gate("c6c7-supply-first", { seed: 61 }, async ({ t, d, page, shot }) => {
  await d.to(6);
  t.eq(await d.openClips(), ["lampOut"], "Card 6 entry: the return gap at the bulb return end is the one open clip");
  t.eq(await d.pct(), 100, "Card 6 entry: full supply");
  t.ok(await d.swOn(), "Card 6 entry: switch on");
  t.eq(await d.faultText(), L("l1.c6.text"), "Card 6 entry text");
  await page.locator(".il-hit-readout").click();
  await d.settle();
  t.has(await d.live(), L("l1.c6.wrongBattery"), "Card 6 supply check: full voltage line, live");
  t.has(await d.rail(), L("l1.c6.wrongBattery"), "Card 6 supply check: full voltage line, visible");
  await shot("c6-checked");
  await d.flip("lampOut");
  t.has(await d.rail(), L("l1.c6.success"), "Card 6 fixed: explanation visible");
  t.has(await d.live(), L("l1.c6.success"), "Card 6 fixed: explanation live");
  await d.cont();

  t.eq(await d.openClips(), ["lampIn"], "Card 7 entry: a different clip (bulb supply end) is open");
  t.eq(await d.pct(), 0, "Card 7 entry: supply at 0%");
  t.lacks(await d.body(), HINTS, "Card 7 entry: no hint text anywhere before Show hint");
  t.eq(await d.helpBtn().getAttribute("aria-expanded"), "false", "Card 7 entry: hint closed");
  t.has(await d.live(), L("l1.c7.neutralInitial"), "Card 7 entry: neutral live line");
  await shot("c7-entry");
  await d.key("End");
  t.ok(!(await d.contEnabled()), "supply alone does not solve: Continue locked");
  t.has(await d.live(), L("l1.c7.neutralAfterChange"), "supply alone: neutral live line");
  t.has(await d.rail(), L("l1.c7.neutralAfterChange"), "supply alone: neutral visible line");
  t.lacks(await d.body(), [...HINTS, L("l1.c7.solvedUnaided"), L("l1.c7.solvedAssisted")], "supply alone: no hint or solved text");
  await d.contBtn().click({ force: true });
  await d.settle(200);
  t.eq(await d.cardNo(), 7, "unsolved: pressing Continue stays on Card 7");
  await d.flip("lampIn");
  t.has(await d.rail(), L("l1.c7.solvedUnaided"), "supply then clip: unaided solve, visible");
  t.has(await d.live(), L("l1.c7.solvedUnaided"), "supply then clip: unaided solve, live");
  t.ok(await d.contEnabled(), "solved: Continue enabled");
  await shot("c7-solved");
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunUnaided")], "Card 8: +30 unaided, visible");
  t.has(await d.live(), L("l1.c8.thisRunUnaided"), "Card 8: +30 unaided, live");
});

gate("c7-clip-first", { seed: 62 }, async ({ t, d }) => {
  await d.to(7);
  await d.flip("lampIn");
  t.ok(!(await d.contEnabled()), "clip alone does not solve: Continue locked");
  t.has(await d.live(), L("l1.c7.neutralAfterChange"), "clip alone: neutral live line");
  t.lacks(await d.body(), [...HINTS, L("l1.c7.solvedUnaided")], "clip alone: no hint or solved text");
  await d.key("End");
  t.has(await d.rail(), L("l1.c7.solvedUnaided"), "clip then supply: unaided solve, visible");
  t.has(await d.live(), L("l1.c7.solvedUnaided"), "clip then supply: unaided solve, live");
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunUnaided")], "Card 8: +30 unaided");
});

gate("c7-help-sametick", { seed: 63 }, async ({ t, d, page }) => {
  await d.to(7);
  await d.key("End");
  // Show hint and the solving clip in the same tick: help is recorded first, so the solve is assisted.
  await page.evaluate((hint) => {
    [...document.querySelectorAll(".il-card button")].find((b) => b.textContent.trim() === hint).click();
    document.querySelector('.il-hit-clip[data-clip="lampIn"]').click();
  }, L("l1.c7.showHintLabel"));
  await d.settle(150);
  t.has(await d.rail(), L("l1.c7.solvedAssisted"), "help + clip same tick: assisted, visible");
  t.has(await d.live(), L("l1.c7.solvedAssisted"), "help + clip same tick: assisted, live");
  t.lacks(await d.body(), [L("l1.c7.solvedUnaided")], "help + clip same tick: never unaided");
  t.eq(await d.replayLabel(), L("l1.c7.replayUnaidedLabel"), "assisted Card 7 offers an unaided fresh replay");
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunAssisted")], "Card 8: +25 assisted, visible");
  t.has(await d.live(), L("l1.c8.thisRunAssisted"), "Card 8: +25 assisted, live");
  t.lacks(await d.body(), [L("l1.c8.thisRunUnaided")], "Card 8: no unaided line");
});

gate("c7-action-then-help", { seed: 64 }, async ({ t, d, page }) => {
  await d.to(7);
  await d.key("End");
  // The fix lands before Show hint in the same tick: the hint never showed, so the solve stays unaided and help is a no-op.
  await page.evaluate((hint) => {
    const help = [...document.querySelectorAll(".il-card button")].find((b) => b.textContent.trim() === hint);
    document.querySelector('.il-hit-clip[data-clip="lampIn"]').click();
    help.click();
  }, L("l1.c7.showHintLabel"));
  await d.settle(150);
  t.has(await d.rail(), L("l1.c7.solvedUnaided"), "clip + help same tick: solve recorded first, unaided");
  t.lacks(await d.body(), HINTS, "clip + help same tick: no hint shown after the solve");
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunUnaided")], "Card 8: +30 unaided");
});

gate("postsolve-sametick", { seed: 65 }, async ({ t, d, page }) => {
  const sameTick = (selectors) =>
    page.evaluate((selectors) => {
      for (const s of selectors) {
        if (s === "Home" || s === "End") document.querySelector(".il-track").dispatchEvent(new KeyboardEvent("keydown", { key: s, bubbles: true }));
        else document.querySelector(s).click();
      }
    }, selectors);
  await d.to(6);
  await sameTick(['.il-hit-clip[data-clip="lampOut"]', ".il-hit-switch"]);
  await d.settle(150);
  t.ok(await d.swOn(), "Card 6 fix + switch same tick: switch stays on");
  t.eq(await d.pill(), L("l1.c1.statusPillLit"), "Card 6 fix + switch same tick: lamp stays lit");
  t.has(await d.rail(), L("l1.c6.success"), "Card 6 fix + switch same tick: the lone fix is reported");
  await sameTick([".il-hit-switch", '.il-hit-clip[data-clip="lampIn"]', "Home"]);
  await d.settle(150);
  t.ok((await d.swOn()) && (await d.pct()) === 100 && (await d.openClips()).length === 0, "Card 6 after the fix: later edits are locked");
  await d.cont();

  await d.key("End");
  await sameTick(['.il-hit-clip[data-clip="lampIn"]', ".il-hit-switch", "Home"]);
  await d.settle(150);
  t.ok(await d.swOn(), "Card 7 solve + switch + 0% same tick: switch stays on");
  t.eq(await d.pct(), 100, "Card 7 solve + switch + 0% same tick: supply stays at 100%");
  t.eq(await d.pill(), L("l1.c1.statusPillLit"), "Card 7 solve + edits same tick: lamp stays lit");
  t.has(await d.rail(), L("l1.c7.solvedUnaided"), "Card 7 solve + edits same tick: solved unaided");
  await d.cont();

  await d.deal();
  // Whatever practice variant is dealt, the last fixing action and two undoing edits land in one tick.
  const [open] = await d.openClips();
  if (open && (await d.pct()) === 0) await d.key("End");
  const fixer = open ? `.il-hit-clip[data-clip="${open}"]` : "End";
  await sameTick([fixer, ".il-hit-switch", open ? fixer : "Home"]);
  await d.settle(150);
  t.ok((await d.swOn()) && (await d.openClips()).length === 0 && (await d.pct()) === 100, `replay (${open ?? "zero supply"}) solve + switch + undo same tick: stays solved and lit`);
  t.eq(await d.pill(), L("l1.c1.statusPillLit"), "replay solve + edits same tick: lamp stays lit");
});

gate("skip-all", { seed: 71, query: "?review=1" }, async ({ t, d, page, shot }) => {
  const visited = [];
  for (let i = 0; i < 7; i += 1) {
    visited.push(await d.cardNo());
    await page.getByRole("button", { name: L("l1.runner.nextPage") }).click();
    await d.settle(250);
  }
  t.eq(visited, [1, 2, 3, 4, 5, 6, 7], "Next page on every card from Card 1, Predict included");
  t.eq(await d.cardNo(), 8, "skip lands on Card 8");
  t.has(await d.rail(), L("l1.c8.textSkipped"), "skipped recap text, visible");
  t.has(await d.live(), L("l1.c8.textSkipped"), "skipped recap text, live");
  t.eq(await d.results(), [], "skipped: no result lines");
  t.lacks(`${await d.body()} ${await d.live()}`, ["+25 XP", "+30 XP", L("l1.c8.thisRunPracticeOnly")], "skipped: no XP anywhere");
  await shot("c8-skipped");
});

gate("skip-after-solve", { seed: 72, query: "?review=1" }, async ({ t, d, page }) => {
  await d.to(7);
  await d.fix();
  t.has(await d.rail(), L("l1.c7.solvedUnaided"), "Card 7 solved unaided");
  await page.getByRole("button", { name: L("l1.runner.nextPage") }).click();
  await d.settle(250);
  t.eq(await d.results(), [], "solved then skipped: no XP");
  t.has(await d.live(), L("l1.c8.textSkipped"), "solved then skipped: skipped text, live");
  await d.deal();
  await d.fix();
  t.eq(await page.locator(".il-card .il-prompt[data-done=true]").count(), 1, "replay after a skip: solved");
  await d.leave();
  t.eq(await d.results(), [], "replay after a skip: still no XP");
  t.lacks(await d.live(), ["+25 XP", "+30 XP"], "replay after a skip: live has no XP");
});

gate("unsolved-and-assisted", { seed: 73 }, async ({ t, d }) => {
  await d.to(7);
  t.ok(!(await d.contEnabled()), "unsolved Card 7: Continue aria-disabled");
  await d.contBtn().click({ force: true });
  await d.settle(200);
  t.eq(await d.cardNo(), 7, "unsolved Card 7: Continue does nothing");
  await d.help();
  t.eq(await d.live(), L("l1.c7.hintBothOpen"), "Show hint: the both-rules hint, live");
  t.has(await d.rail(), L("l1.c7.hintBothOpen"), "Show hint: the both-rules hint, visible");
  t.ok(!(await d.contEnabled()), "hint alone does not unlock Continue");
  await d.key("End");
  t.has(await d.rail(), L("l1.c7.hintPushOnGapOpen"), "hint follows the bench: gap still open");
  await d.flip("lampIn");
  t.has(await d.rail(), L("l1.c7.solvedAssisted"), "assisted solve, visible");
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunAssisted")], "Card 8: +25 assisted");
  t.eq(await d.replayLabel(), L("l1.c8.replayLabel"), "Card 8 replay label while unseen setups remain");
});

/** Solve the current deal; returns the open clip it had. */
async function solveDeal(d, help) {
  const [open] = await d.openClips();
  await d.fix({ help });
  return open ?? null;
}

gate("exhaust-prior25", { seed: 81, timeout: 480000 }, async ({ t, d, page, shot }) => {
  await d.to(7);
  const seen = [...(await d.openClips())];
  await d.fix({ help: true });
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunAssisted")], "run 1: +25 assisted");
  // Deals 2-6: every compound setup not yet seen, solved with help (mastery stays open).
  for (let deal = 2; deal <= 6; deal += 1) {
    const label = await d.deal();
    const [open] = await d.openClips();
    t.ok(open && !seen.includes(open), `deal ${deal} (${label}): fresh compound clip ${open}`);
    t.eq(await d.pct(), 0, `deal ${deal}: compound (supply at 0%)`);
    t.lacks(`${await d.rail()} ${await d.live()}`, [L("l1.replay.practiceOnlyText")], `deal ${deal}: not practice`);
    seen.push(open);
    await d.fix({ help: true });
    t.has(await d.rail(), L("l1.c7.solvedAssisted"), `deal ${deal}: assisted solve`);
    const want = deal < 6 ? L("l1.c7.replayUnaidedLabel") : L("l1.c7.replayPracticeLabel");
    t.eq(await d.replayLabel(), want, `deal ${deal}: replay label ${deal < 6 ? "promises a fresh fault" : "says practice (pool exhausted)"}`);
  }
  t.eq([...seen].sort(), [...CLIP_IDS].sort(), "all six compound clips dealt");
  // Deal 7: practice only, solved unaided; never upgrades.
  await d.deal();
  const [p7] = await d.openClips();
  t.ok(seen.includes(p7), `deal 7: repeats a seen clip (${p7})`);
  t.eq(await d.faultText(), L("l1.replay.practiceOnlyText"), "deal 7: practice intro, visible");
  t.ok((await d.live()).startsWith(L("l1.replay.practiceOnlyText")), "deal 7: practice intro, live");
  await shot("deal7-practice");
  await d.fix();
  t.has(await d.rail(), L("l1.replay.practiceOnlySolvedNoHint"), "deal 7 unaided: practice solved line, visible");
  t.has(await d.live(), L("l1.replay.practiceOnlySolvedNoHint"), "deal 7 unaided: practice solved line, live");
  t.lacks(await d.body(), [L("l1.c7.solvedUnaided")], "deal 7 unaided: no unaided mastery line");
  t.eq(await d.replayLabel(), L("l1.c7.replayPracticeLabel"), "deal 7: Practice another fault");
  // Deal 8: practice with help.
  await d.deal();
  t.eq(await d.faultText(), L("l1.replay.practiceOnlyText"), "deal 8: practice intro");
  await d.fix({ help: true });
  t.has(await d.rail(), L("l1.replay.practiceOnlySolvedAssisted"), "deal 8 assisted: practice solved line");
  await d.leave();
  t.eq(await d.results(), [L("l1.c8.thisRunAssisted")], "after practice deals: run stays +25, no upgrade");
  t.lacks(`${await d.body()} ${await d.live()}`, ["+30 XP"], "after practice deals: no +30 anywhere");
  t.eq(await d.replayLabel(), L("l1.c7.replayPracticeLabel"), "Card 8 replay label says practice");
  await shot("c8-after-practice");
  // Replay from start: Card 7 is a practice repeat; an unaided solve earns nothing and the +25 best is kept.
  await d.replayFromStart();
  await d.to(7);
  t.eq(await d.faultText(), L("l1.replay.practiceOnlyText"), "restart 1 Card 7: practice intro, visible");
  t.has(await d.live(), L("l1.replay.practiceOnlyText"), "restart 1 Card 7: practice intro, live");
  t.ok(seen.includes((await d.openClips())[0]), "restart 1 Card 7: a seen clip");
  await d.fix();
  t.has(await d.rail(), L("l1.replay.practiceOnlySolvedNoHint"), "restart 1 Card 7 unaided: practice solved line");
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunPracticeOnly"), L("l1.c8.bestAssistedSession")], "restart 1 Card 8: practice repeat, session best +25 kept (visible)");
  const live1 = await d.live();
  t.ok(live1.includes(L("l1.c8.thisRunPracticeOnly")) && live1.includes(L("l1.c8.bestAssistedSession")), "restart 1 Card 8: practice repeat and best, live");
  t.lacks(`${await d.body()} ${live1}`, ["+30 XP"], "restart 1: no +30");
  await shot("restart1-c8");
  // A replay deal now is practice too, and an unaided solve still never upgrades.
  await d.deal();
  t.eq(await d.faultText(), L("l1.replay.practiceOnlyText"), "restart 1 replay: practice intro");
  await d.fix();
  await d.leave();
  t.eq(await d.results(), [L("l1.c8.thisRunPracticeOnly"), L("l1.c8.bestAssistedSession")], "restart 1 after an unaided practice replay: unchanged");
  // Second restart, assisted.
  await d.replayFromStart();
  await d.to(7);
  t.eq(await d.faultText(), L("l1.replay.practiceOnlyText"), "restart 2 Card 7: practice intro");
  await d.fix({ help: true });
  t.has(await d.rail(), L("l1.replay.practiceOnlySolvedAssisted"), "restart 2 Card 7 assisted: practice solved line");
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunPracticeOnly"), L("l1.c8.bestAssistedSession")], "restart 2 Card 8: practice repeat, best +25 kept");
  t.record.seen = seen;
});

gate("exhaust-prior30", { seed: 82, timeout: 480000 }, async ({ t, d, shot }) => {
  await d.to(7);
  const seen = [...(await d.openClips())];
  await d.fix();
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunUnaided")], "run 1: +30 unaided");
  await d.replayFromStart();
  await d.to(7);
  const [c7b] = await d.openClips();
  t.ok(c7b && !seen.includes(c7b), `run 2 Card 7: a fresh compound clip (${c7b})`);
  t.eq(await d.faultText(), L("l1.c7.text"), "run 2 Card 7: normal intro (not practice)");
  seen.push(c7b);
  await d.fix({ help: true });
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunAssisted"), L("l1.c8.bestUnaidedSession")], "run 2 Card 8: +25 this run, session best +30");
  for (let deal = 3; deal <= 6; deal += 1) {
    await d.deal();
    const [open] = await d.openClips();
    t.ok(open && !seen.includes(open), `run 2 deal ${deal}: fresh clip ${open}`);
    seen.push(open);
    await d.fix({ help: true });
  }
  await d.deal();
  t.eq(await d.faultText(), L("l1.replay.practiceOnlyText"), "run 2 deal 7: practice");
  await d.fix();
  await d.leave();
  t.eq(await d.results(), [L("l1.c8.thisRunAssisted"), L("l1.c8.bestUnaidedSession")], "run 2 after an unaided practice deal: no upgrade, best +30 kept");
  await d.replayFromStart();
  await d.to(7);
  t.eq(await d.faultText(), L("l1.replay.practiceOnlyText"), "run 3 Card 7: practice intro");
  await d.fix();
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunPracticeOnly"), L("l1.c8.bestUnaidedSession")], "run 3 Card 8: practice repeat, session best +30 kept (visible)");
  const live = await d.live();
  t.ok(live.includes(L("l1.c8.thisRunPracticeOnly")) && live.includes(L("l1.c8.bestUnaidedSession")), "run 3 Card 8: same lines live");
  await shot("run3-c8");
  t.record.seen = seen;
});

gate("upgrade-from-c7", { seed: 83 }, async ({ t, d }) => {
  await d.to(7);
  await d.fix({ help: true });
  t.eq(await d.replayLabel(), L("l1.c7.replayUnaidedLabel"), "Card 7 assisted: unaided replay offered");
  await d.deal();
  const [open] = await d.openClips();
  t.ok(open && open !== "lampIn", `fresh deal opens a new clip (${open})`);
  t.lacks(await d.rail(), [L("l1.replay.practiceOnlyText")], "fresh deal is not practice");
  await d.fix();
  t.has(await d.rail(), L("l1.c7.solvedUnaided"), "fresh unaided solve, visible");
  t.has(await d.live(), L("l1.c7.solvedUnaided"), "fresh unaided solve, live");
  await d.leave();
  t.eq(await d.results(), [L("l1.c8.thisRunUnaided")], "Card 8: upgraded to +30");
  t.has(await d.live(), L("l1.c8.thisRunUnaided"), "Card 8: +30, live");
});

gate("upgrade-from-c8", { seed: 84 }, async ({ t, d }) => {
  await d.to(7);
  await d.fix({ help: true });
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunAssisted")], "Card 8: +25 first");
  await d.deal();
  await d.fix();
  t.has(await d.rail(), L("l1.c7.solvedUnaided"), "fresh unaided replay solve");
  t.eq(await d.replayLabel(), L("l1.c8.replayLabel"), "after mastery the replay label stops promising unaided");
  await d.leave();
  t.eq(await d.results(), [L("l1.c8.thisRunUnaided")], "Card 8: upgraded +25 -> +30");
  await d.deal();
  await d.fix({ help: true });
  await d.leave();
  t.eq(await d.results(), [L("l1.c8.thisRunUnaided")], "a later assisted practice deal keeps +30");
});

// ── Gates: Card 4 ─────────────────────────────────────────────────────────────

gate("c4-timeline", { seed: 41, timeout: 240000 }, async ({ t, d, page, shot }) => {
  await d.to(4);
  const s0 = await stageRect(page);
  await d.radio(0, 1);
  await d.radio(1, 3);
  await d.lock();
  t.eq(await stageRect(page), s0, "stage keeps one size across Lock");
  const sample = (dur) =>
    page.evaluate(async (dur) => {
      const read = (t0) => {
        const steps = [...document.querySelectorAll(".il-strip-step")];
        const halo = document.querySelector(".il-bulb circle.il-fade");
        return {
          t: Math.round(performance.now() - t0),
          active: steps.findIndex((s) => s.dataset.state === "active") + 1,
          current: steps.findIndex((s) => s.getAttribute("aria-current") === "step") + 1,
          glow: parseFloat(halo?.getAttribute("opacity") ?? "0") > 0,
          live: document.querySelector(".sio-bench-pane > [aria-live=polite]")?.textContent ?? "",
        };
      };
      const out = [];
      const t0 = performance.now();
      while (performance.now() - t0 < dur) {
        out.push(read(t0));
        await new Promise((r) => setTimeout(r, 100));
      }
      return out;
    }, dur);
  await d.sw().click();
  const samples = await sample(4300);
  const T1 = L("l1.c4.stripT1Title");
  const T2 = L("l1.c4.stripT2Title");
  const bad = samples.filter((s) => s.active !== s.current || (s.active === 3) !== s.glow || (s.active === 2 && !s.live.startsWith(T1)) || (s.active === 3 && !s.live.startsWith(T2)));
  t.ok(bad.length === 0, "every 100 ms sample: strip, aria-current, bulb glow and live agree (Step 3 only with glow)", bad.slice(0, 3).map((s) => JSON.stringify(s)).join(" "));
  const at = (ms) => samples.reduce((best, s) => (Math.abs(s.t - ms) < Math.abs(best.t - ms) ? s : best));
  t.eq(at(1000).active, 2, "1.0 s: Step 2 (drift)");
  t.eq(at(2600).active, 2, "2.6 s: still Step 2 while the filament heats");
  const firstGlow = samples.find((s) => s.glow)?.t ?? null;
  t.ok(firstGlow !== null && firstGlow >= 3100 && firstGlow <= 3700, "first glow (Step 3) lands at about 3.2 s", `${firstGlow} ms`);
  t.eq(at(3400).active === 3 || (firstGlow !== null && firstGlow > 3400 && firstGlow <= 3700), true, "3.4 s: Step 3 at glow (within one 80 ms tick)");
  t.ok(at(4200).live.includes(L("l1.c4.liveDone")), "glow: result line in live");
  t.note("firstGlowMs", firstGlow);
  t.note("samples", samples.map((s) => `${s.t}:${s.active}${s.glow ? "g" : ""}`).join(" "));

  // Frozen at first glow.
  const chips = async () => (await page.locator(".il-chips .il-chip").allTextContents()).map((s) => s.trim());
  t.eq(await chips(), [L("l1.c4.frozenChip")], "frozen chip at first glow");
  t.eq(await page.getByRole("button", { name: L("l1.c4.replayGlowAria") }).count(), 1, "Replay turn-on replaces Pause");
  t.eq(await page.getByRole("button", { name: L("l1.motion.pauseLabel") }).count(), 0, "no Pause while frozen");
  const svgText = await page.locator("svg.il-art").textContent();
  t.has(svgText, L("l1.c4.bulbCalloutFirstGlow"), "bulb callout: first glow line");
  t.has(svgText, L("l1.c4.markerCalloutFirstGlow"), "marker callout: first glow line");
  t.eq(await d.recCount(), 2, "Reconcile offered at glow");
  const r0 = await ringPos(page);
  const e0 = await electronSnapshot(page);
  await page.waitForTimeout(1000);
  t.eq(await electronSnapshot(page), e0, "electrons frozen after first glow");
  const distA = (r) => (r ? Math.hypot(r.x - 540, r.y - 178) : Infinity);
  t.ok(distA(r0) <= 46, "ring at first glow within 46 art units of (540,178)", `${JSON.stringify(r0)} d=${distA(r0).toFixed(1)}`);
  await shot("glow-frozen");
  const glowAt = Date.now();
  await page.waitForTimeout(Math.max(0, 30000 - (Date.now() - glowAt) - 1000));
  const r30 = await ringPos(page);
  t.ok(r30 && Math.hypot(r30.x - r0.x, r30.y - r0.y) < 0.5 && distA(r30) <= 46, "+30 s dwell: ring unchanged", JSON.stringify(r30));
  await page.waitForTimeout(30000);
  const r60 = await ringPos(page);
  t.ok(r60 && Math.hypot(r60.x - r0.x, r60.y - r0.y) < 0.5 && distA(r60) <= 46, "+60 s dwell: ring unchanged", JSON.stringify(r60));
  t.eq(await chips(), [L("l1.c4.frozenChip")], "+60 s: still frozen");
  t.note("ring", { glow: r0, s30: r30, s60: r60, distToA: +distA(r60).toFixed(1) });
  await shot("dwell-60s");
  t.eq(await stageRect(page), s0, "stage size unchanged after 60 s");

  // Replay turn-on before the pick: Reconcile stays, Step 2 replays, freezes again at glow.
  await page.getByRole("button", { name: L("l1.c4.replayGlowAria") }).click();
  await d.settle(300);
  t.eq((await stripState(page)).active, 2, "Replay turn-on: Step 2 again");
  t.eq(await chips(), [], "Replay turn-on: frozen chip gone while replaying");
  t.eq(await d.recCount(), 2, "Replay turn-on before the pick: Reconcile options kept");
  const replayFocus = await page.evaluate(() => document.activeElement?.getAttribute("aria-label"));
  t.eq(replayFocus, L("l1.motion.pauseLabel"), "Replay turn-on: focus stays on the same button (now Pause)");
  const rStart = await ringPos(page);
  t.ok(distA(rStart) <= 46, "Replay turn-on: ring re-picked near A", JSON.stringify(rStart));
  await page.waitForFunction((chip) => document.querySelector(".il-chips")?.textContent?.includes(chip), L("l1.c4.frozenChip"), { timeout: 6000 });
  t.ok(true, "replay freezes again at glow");
  await d.rec(0);
  t.ok(await d.contEnabled(), "pick after a replay enables Continue");
  // Replay turn-on after the pick keeps the evidence and Continue.
  await page.getByRole("button", { name: L("l1.c4.replayGlowAria") }).click();
  await d.settle(300);
  t.ok((await page.locator(".il-evidence").count()) >= 1 && (await d.rail()).includes(L("l1.c4.reconcile.explain")), "Replay turn-on after the pick: evidence and explanation kept");
  t.ok(await d.contEnabled(), "Replay turn-on after the pick: Continue stays enabled");
  // Pause holds the replayed timeline before glow.
  await page.getByRole("button", { name: L("l1.motion.pauseLabel") }).click();
  const held = await stripState(page);
  await page.waitForTimeout(4000);
  t.eq((await stripState(page)).active, held.active, "Pause holds the strip for 4 s");
  t.ok(held.active === 2, "Pause caught the replay before glow", JSON.stringify(held));
  t.eq(await chips(), [L("l1.motion.pausedChip")], "Paused chip while held");
  await shot("paused");
  await page.getByRole("button", { name: L("l1.motion.playLabel") }).click();
  await page.waitForFunction((chip) => document.querySelector(".il-chips")?.textContent?.includes(chip), L("l1.c4.frozenChip"), { timeout: 6000 });
  t.ok(true, "Play resumes to glow and freezes");
  t.eq(await stageRect(page), s0, "stage keeps one size through replay, pause and freeze");
});

for (const [w, h] of [
  [1280, 800],
  [1280, 640],
]) {
  gate(`c4-reduced-${w}x${h}`, { width: w, height: h, reduced: true, seed: 42 }, async ({ t, d, page, shot }) => {
    await d.to(4);
    const s0 = await stageRect(page);
    await d.radio(0, 1);
    await d.radio(1, 3);
    await d.lock();
    await d.toggle();
    await d.settle(300);
    t.eq((await stripState(page)).active, 2, "reduced: switch on shows Step 2");
    t.has(await d.rail(), L("l1.c4.staticCompare"), "reduced: static comparison note in the rail");
    t.eq(await page.getByRole("button", { name: L("l1.c4.showGlowAria") }).count(), 1, "reduced: Show filament glow in the rail");
    t.eq(await page.locator(".il-card .il-show-glow").count(), 1, "reduced: the glow button lives in the rail, not the stage");
    t.eq(await d.recCount(), 0, "reduced: no Reconcile before the glow step");
    t.eq(await page.getByRole("button", { name: L("l1.motion.pauseLabel") }).count(), 0, "reduced: no Pause button");
    await page.waitForTimeout(4000);
    t.eq((await stripState(page)).active, 2, "reduced: the static dark step holds (4 s)");
    const halo = await page.evaluate(() => parseFloat(document.querySelector(".il-bulb circle.il-fade")?.getAttribute("opacity") ?? "0"));
    t.eq(halo, 0, "reduced static step: bulb dark");
    const clear = await bulbClear(page);
    t.ok(clear.inView && clear.inStage && clear.overlaps.length === 0, "reduced static step: bulb visible, inside the stage, clear of callouts", JSON.stringify(clear));
    t.eq(await stageRect(page), s0, "reduced: stage keeps one size at the static step");
    const rail = await railState(page);
    t.note("railAtStaticStep", rail);
    await shot("static-step");
    await page.getByRole("button", { name: L("l1.c4.showGlowAria") }).click();
    await d.settle(200);
    t.eq((await stripState(page)).active, 3, "Show filament glow: Step 3");
    t.ok((await d.live()).startsWith(L("l1.c4.stripT2Title")) && (await d.live()).includes(L("l1.c4.liveDone")), "Show filament glow: Step 3 and result, live");
    t.eq(await d.recCount(), 2, "Show filament glow: Reconcile offered");
    t.ok(await page.evaluate(() => document.activeElement?.classList.contains("il-summary")), "Show filament glow: focus moves to the summary");
    t.eq(await stageRect(page), s0, "reduced: stage keeps one size at glow");
    const clearGlow = await bulbClear(page);
    t.ok(clearGlow.inView && clearGlow.overlaps.length === 0, "reduced glow: bulb visible and clear", JSON.stringify(clearGlow));
    await shot("glow");
  });
}

// ── Gates: geometry and controls at 1280x640 ──────────────────────────────────

const MODES = {
  normal: {},
  forced: { forced: true },
  reduced: { reduced: true },
  "forced-reduced": { forced: true, reduced: true },
};

for (const [mode, flags] of Object.entries(MODES)) {
  gate(`geometry-${mode}`, { width: 1280, height: 640, seed: 91, timeout: 300000, ...flags }, async ({ t, d, page, shot }) => {
    const labelMins = [];
    const probeHits = async (label) => {
      const p = await hitProbe(page);
      t.ok(p.misses.length === 0 && p.overlaps.length === 0, `${label}: ${p.controls} controls, edges hit themselves, no overlaps`, `${p.misses.join(" ")} ${p.overlaps.join(" ")}`.trim());
      t.ok(p.minSide >= 43.5, `${label}: every hit box at least 44 px`, `${p.minSide.toFixed(1)}`);
    };
    const label = async (where) => labelMins.push({ where, ...(await minLabel(page)) });
    const rails = {};

    // Card 1 to Card 2.
    await d.toggle();
    await d.cont();
    rails.c2predict = await railState(page);
    await d.radio(0, 1);
    await d.radio(1, 2);
    await d.lock();
    await d.settle(400);
    // Card 2 observe (lamp on): the AA holder callout box and the e- badges stay apart.
    const aa = await page.evaluate((title) => {
      const box = [...document.querySelectorAll("svg.il-art .il-callout")].find((g) => g.textContent.includes(title))?.querySelector("rect")?.getBoundingClientRect();
      const badges = [...document.querySelectorAll("svg.il-art text")].filter((t) => t.textContent.trim() === "e⁻").map((t) => t.parentNode.getBoundingClientRect());
      const callouts = [...document.querySelectorAll("svg.il-art .il-callout > rect")].map((r) => r.getBoundingClientRect());
      const ov = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
      return { box: !!box, badges: badges.length, aaHits: box ? badges.filter((b) => ov(b, box)).length : -1, anyCalloutHits: badges.filter((b) => callouts.some((c) => ov(b, c))).length, gapAboveBox: box ? Math.min(...badges.map((b) => box.top - b.bottom).filter((g) => g > -200)) : null };
    }, L("l1.canvas.holderTitle"));
    t.ok(aa.box && aa.badges >= 2 && aa.aaHits === 0, "Card 2: AA holder callout clear of every e- badge", JSON.stringify(aa));
    t.eq(aa.anyCalloutHits, 0, "Card 2: no e- badge under any callout");
    await probeHits("Card 2 observe");
    await label("c2 observe");
    await shot("c2-observe");
    await d.toggle();
    await d.toggle();
    await d.rec(0);
    await d.cont();
    rails.c3predict = await railState(page);
    await d.c3();

    // Card 4: bulb vs callouts, fixed plate label inside the plate.
    rails.c4predict = await railState(page);
    const plate = await page.evaluate(() => {
      const r = document.querySelector('svg.il-art rect[x="36"][y="212"]')?.getBoundingClientRect();
      return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null;
    });
    const plateLabel = await textRect(page, L("l1.c4.fixedSupplyPlate"));
    t.ok(plate && plateLabel && plateLabel.left >= plate.left + 1 && plateLabel.right <= plate.right - 1 && plateLabel.top >= plate.top + 1 && plateLabel.bottom <= plate.bottom - 1, "Card 4: fixed plate label inside the plate", JSON.stringify({ plate, plateLabel }));
    const c4off = await bulbClear(page);
    t.ok(c4off.inView && c4off.overlaps.length === 0, "Card 4 predict: bulb clear of callouts", JSON.stringify(c4off));
    await d.radio(0, 1);
    await d.radio(1, 3);
    await d.lock();
    await d.toggle();
    if (flags.reduced) {
      await d.settle(300);
      const clearStatic = await bulbClear(page);
      t.ok(clearStatic.inView && clearStatic.overlaps.length === 0, "Card 4 static step: bulb clear", JSON.stringify(clearStatic));
      await page.getByRole("button", { name: L("l1.c4.showGlowAria") }).click();
    }
    await page.locator(".il-reconcile button").first().waitFor({ timeout: 10000 });
    await d.settle(300);
    const c4glow = await bulbClear(page);
    t.ok(c4glow.inView && c4glow.overlaps.length === 0, "Card 4 glow: bulb clear of callouts", JSON.stringify(c4glow));
    await probeHits("Card 4 glow");
    await label("c4 glow");
    await shot("c4-glow");
    await d.rec(0);
    await d.cont();

    // Card 5: every clip's raised jaw, by real clicks.
    rails.c5predict = await railState(page);
    await d.c5predict();
    const readout = await page.evaluate((title) => {
      const t = [...document.querySelectorAll("svg.il-art text")].find((e) => e.textContent.trim() === title)?.getBoundingClientRect();
      const b = document.querySelector(".il-hit-readout")?.getBoundingClientRect();
      return t && b ? { titleBottom: +t.bottom.toFixed(1), readoutTop: +b.top.toFixed(1), gap: +(b.top - t.bottom).toFixed(1) } : null;
    }, L("l1.bench.supplyPlateTitle"));
    t.ok(readout && readout.gap >= 3, "Card 5: supply readout button starts at least 3 px below the plate title", JSON.stringify(readout));
    const jawLog = [];
    for (const id of CLIP_IDS) {
      await d.flip(id);
      t.eq(await d.clip(id).getAttribute("aria-checked"), "false", `${id}: opened`);
      const pts = await jawPoints(page, id);
      if (!pts) {
        t.ok(false, `${id}: jaw drawn`);
        continue;
      }
      if (id === "lampIn") await shot(`c5-open-${id}`);
      t.eq(await neighbourCentres(page), [], `${id} open: every other control keeps its centre`);
      for (const part of ["prongTop", "prongBottom", "grip", "gap"]) {
        const p = pts[part];
        const owner = await hitAt(page, p);
        t.eq(owner, id, `${id} ${part} (${p.x.toFixed(0)},${p.y.toFixed(0)}) belongs to its own clip`);
        await page.mouse.click(p.x, p.y);
        await d.settle(110);
        const closed = (await d.clip(id).getAttribute("aria-checked")) === "true";
        t.ok(closed, `${id} ${part}: a real click closes the clip`);
        jawLog.push(`${id}.${part}@${p.x.toFixed(0)},${p.y.toFixed(0)}->${owner}${closed ? " closed" : " NOT closed"}`);
        if (part !== "gap" && closed) {
          await page.mouse.click(pts.gap.x, pts.gap.y);
          await d.settle(110);
          t.eq(await d.clip(id).getAttribute("aria-checked"), "false", `${id}: reopened from the gap`);
        }
      }
    }
    t.note("jawClicks", jawLog);
    // One Tab stop per clip, with a clip open (its jaw area is part of the same button).
    await d.flip("lampOut");
    const tabs = await page.evaluate(() => {
      const wrap = document.querySelector(".il-stage-wrap");
      const tabbable = [...wrap.querySelectorAll("button, [tabindex]")].filter((el) => el.tabIndex >= 0 && !el.closest("[inert]"));
      const jaws = [...wrap.querySelectorAll(".il-hit-jaw")].map((el) => ({ tab: el.tabIndex, inButton: !!el.closest(".il-hit-clip"), aria: el.getAttribute("aria-hidden") }));
      return { tabbable: tabbable.map((el) => el.dataset.clip ?? [...el.classList].find((c) => c.startsWith("il-hit-"))), jaws };
    });
    t.eq(tabs.tabbable, ["il-hit-switch", ...CLIP_IDS, "il-hit-readout"], "bench tab stops: switch, six clips, readout");
    t.ok(tabs.jaws.length === 1 && tabs.jaws.every((j) => j.tab < 0 && j.inButton && j.aria === "true"), "the jaw area is not a Tab stop and sits inside its clip button", JSON.stringify(tabs.jaws));
    await d.sw().focus();
    const seq = [];
    for (let i = 0; i < 7; i += 1) {
      await page.keyboard.press("Tab");
      seq.push(await page.evaluate(() => document.activeElement?.dataset.clip ?? [...(document.activeElement?.classList ?? [])].find((c) => c.startsWith("il-hit-")) ?? document.activeElement?.tagName));
    }
    t.eq(seq, [...CLIP_IDS, "il-hit-readout"], "Tab from the switch visits each clip exactly once, open one included");
    await page.keyboard.press("Shift+Tab");
    await d.flip("lampOut");
    await probeHits("Card 5 observe");
    await label("c5 observe");
    if ((await d.recCount()) === 0) {
      for (const id of ["lampIn", "switchBulb"]) {
        await d.flip(id);
        await d.flip(id);
      }
    }
    await d.rec(1);
    await shot("c5-legend");
    await d.cont();

    // Card 6: the guided gap by a real prong click.
    const p6 = await jawPoints(page, "lampOut");
    for (const part of ["prongTop", "prongBottom", "grip", "gap"]) t.eq(await hitAt(page, p6[part]), "lampOut", `Card 6 lampOut ${part} belongs to the clip`);
    t.eq(await neighbourCentres(page), [], "Card 6: every other control keeps its centre");
    await label("c6");
    await shot("c6-fault");
    await page.mouse.click(p6.prongBottom.x, p6.prongBottom.y);
    await d.settle(150);
    t.has(await d.rail(), L("l1.c6.success"), "Card 6: a real click on the lower prong fixes the gap");
    await d.cont();

    // Card 7.
    await d.key("End");
    const p7 = await jawPoints(page, "lampIn");
    for (const part of ["prongTop", "prongBottom", "grip", "gap"]) t.eq(await hitAt(page, p7[part]), "lampIn", `Card 7 lampIn ${part} belongs to the clip`);
    await page.mouse.click(p7.prongTop.x, p7.prongTop.y);
    await d.settle(150);
    t.has(await d.rail(), L("l1.c7.solvedUnaided"), "Card 7: a real click on the upper prong completes the fix");
    await d.cont();

    // Card 8: still stage, working Pause.
    const inert = await page.evaluate(() => ({
      stage: document.querySelector(".il-stage-wrap")?.hasAttribute("inert"),
      slider: document.querySelector(".il-slider")?.hasAttribute("inert"),
      pauseInert: !!document.querySelector(".il-pause")?.closest("[inert]"),
    }));
    if (flags.reduced) {
      t.eq(inert.stage && inert.slider, true, "Card 8: stage and slider inert");
      t.eq(await page.locator(".il-pause").count(), 0, "Card 8 reduced: no motion to pause");
    } else {
      t.eq(inert, { stage: true, slider: true, pauseInert: false }, "Card 8: stage and slider inert, Pause outside them");
      await page.getByRole("button", { name: L("l1.motion.pauseLabel") }).click();
      await d.settle(150);
      t.eq(await page.getByRole("button", { name: L("l1.motion.playLabel") }).count(), 1, "Card 8: Pause works (Play shown)");
      t.eq((await page.locator(".il-chips .il-chip").allTextContents()).map((s) => s.trim()), [L("l1.motion.pausedChip")], "Card 8: Paused chip");
      const e0 = await electronSnapshot(page);
      await page.waitForTimeout(600);
      t.eq(await electronSnapshot(page), e0, "Card 8: electrons hold while paused");
      await page.getByRole("button", { name: L("l1.motion.playLabel") }).click();
    }
    await page.locator(".il-position").focus();
    const order = [];
    for (let i = 0; i < 8; i += 1) {
      await page.keyboard.press("Tab");
      order.push(await page.evaluate(() => {
        const a = document.activeElement;
        return a?.classList.contains("il-hit") || a?.getAttribute("role") === "slider" ? `BENCH:${a.className}` : (a?.getAttribute("aria-label") || a?.textContent || "").trim().slice(0, 30);
      }));
    }
    t.ok(order.every((o) => !o.startsWith("BENCH:")), "Card 8: Tab never enters the still bench", order.join(" | "));
    await shot("c8");
    const worst = labelMins.reduce((a, b) => (b.px < a.px ? b : a));
    t.ok(worst.px >= MIN_LABEL_PX - 0.05, "smallest stage label at least 10.25 px", `${worst.px.toFixed(2)} px "${worst.text}" (${worst.where})`);
    t.note("rails", rails);
    t.note("labelMins", labelMins.map((l) => `${l.where} ${l.px.toFixed(2)}`));
  });
}

// ── Gates: transitions, prompts, keyboard ─────────────────────────────────────

const C2_CONCLUSIONS = ["l1.c2.reconcile.explain", "l1.c2.eng", "l1.c2.reconcile.opt0", "l1.c2.reconcile.opt1", "l1.c2.liveDidNotHold", "l1.peoe.quad.neitherHeld", "l1.peoe.quad.bothHeld", "l1.c2.legendOn"];
const C3_CONCLUSIONS = ["l1.c3.reconcile.explain", "l1.c3.eng", "l1.c3.reconcile.opt0", "l1.c3.reconcile.opt1", "l1.poe.outcome.held", "l1.poe.outcome.notHeld"];

for (const on of [true, false]) {
  gate(`transitions-${on ? "on" : "off"}`, { seed: 11 }, async ({ t, d, page, shot }) => {
    const before = { c1: { text: await d.faultText(), prompt: await page.evaluate(() => [...document.querySelector(".il-prompt").childNodes].filter((n) => !n.classList?.contains("il-prompt-mark")).map((n) => n.textContent).join("").trim()) } };
    t.eq(before.c1, { text: L("l1.c1.text"), prompt: L("l1.c1.prompt") }, "Card 1: text and prompt before first light");
    t.ok(!(await d.contEnabled()), "Card 1: Continue locked before first light");
    await shot("c1-off");
    await d.toggle();
    t.eq(await d.live(), L("l1.c1.liveLit"), "Card 1: lights on the first press, live");
    await shot("c1-on");
    if (!on) {
      await d.toggle();
      t.eq(await d.live(), L("l1.c1.liveOff"), "Card 1: switched back off, live");
      t.ok(await d.contEnabled(), "Card 1: Continue stays open after the first light");
      await shot("c1-off-again");
    }
    const zoomDir = join(OUT, "shots", `transitions-${on ? "on" : "off"}`);
    mkdirSync(zoomDir, { recursive: true });
    await d.contBtn().click();
    await page.waitForTimeout(230);
    await page.screenshot({ path: join(zoomDir, "c1-zoom-mid.png") });
    await page.waitForFunction(() => document.querySelector(".il-position .sr-only")?.textContent?.includes("Card 2 of"), null, { timeout: 6000 });
    await d.settle(250);
    t.eq(await d.swOn(), on, `Card 2: entered with the switch ${on ? "on" : "off"} (state kept)`);
    const entry = L(on ? "l1.c2.entryVeiledOn" : "l1.c2.entryVeiledOff");
    t.eq(((await page.locator(".il-caption").textContent()) ?? "").trim(), entry, "Card 2: entry caption names the kept state");
    t.eq(await d.live(), entry, "Card 2: entry live line");
    t.eq(await d.sw().getAttribute("aria-disabled"), "true", "Card 2 Predict: switch locked");
    await d.sw().click({ force: true });
    t.eq(await d.swOn(), on, "Card 2 Predict: a locked press changes nothing");
    t.lacks(await d.body(), C2_CONCLUSIONS.map(L), "Card 2 Predict: no answer in the DOM");
    t.eq(await page.locator(".il-electrons").count(), 0, "Card 2 Predict: wire veiled (no electrons)");
    await shot("c2-entry");
    await d.radio(0, 1);
    await d.radio(1, 2);
    await d.lock();
    const obs = on ? ["l1.c2.observe.text", "l1.c2.observe.prompt"] : ["l1.c2.observe.textFromOff", "l1.c2.observe.promptFromOff"];
    t.has(await d.rail(), L(obs[0]), "Card 2 Observe: text follows the lamp state");
    t.has(await d.rail(), L(obs[1]), "Card 2 Observe: prompt follows the lamp state");
    await shot("c2-observe");
    if (on) await d.toggle();
    await d.toggle();
    t.has(await d.live(), L("l1.c2.liveDidNotHold"), "Card 2: the guess did not hold, live");
    await d.rec(0);
    if (!on) await d.toggle();
    await shot("c2-done");
    await d.cont();
    t.eq(await d.swOn(), on, `Card 3: bench entered with the switch ${on ? "on" : "off"} (state kept)`);
    t.eq(((await page.locator(".il-banner").textContent()) ?? "").trim(), L("l1.c3.supplySwap"), "Card 3: supply swap banner visible");
    t.eq(await d.live(), L(on ? "l1.c3.entryOn" : "l1.c3.entryOff"), "Card 3: entry live line names the kept state");
    t.eq(await d.pill(), fill(L("l1.c3.statusPill"), { state: L(on ? "l1.c3.stateOn" : "l1.c3.stateOff"), pct: "50", V: "1.50" }), "Card 3: pill shows the kept switch at 50%");
    t.eq(await page.getByRole("slider").getAttribute("aria-disabled"), "true", "Card 3 Predict: slider locked");
    await d.key("End");
    t.eq(await d.pct(), 50, "Card 3 Predict: a locked slider ignores keys");
    t.lacks(await d.body(), C3_CONCLUSIONS.map(L), "Card 3 Predict: no answer in the DOM");
    const glowOn = await page.evaluate(() => parseFloat(document.querySelector(".il-bulb circle.il-fade")?.getAttribute("opacity") ?? "0") > 0);
    t.eq(glowOn, on, `Card 3: the same series loop, lamp ${on ? "lit at 50%" : "dark"}`);
    await shot("c3-entry");
  });
}

for (const [w, h] of [
  [1280, 640],
  [1280, 800],
]) {
  gate(`prompts-${w}x${h}`, { width: w, height: h, seed: 12 }, async ({ t, d, page }) => {
    const snap = () =>
      page.evaluate(() => {
        const txt = (sel) => [...document.querySelectorAll(`.il-card ${sel}`)].map((e) => [...e.childNodes].filter((n) => !n.classList?.contains("il-prompt-mark")).map((n) => n.textContent).join("").trim()).filter(Boolean);
        const body = document.querySelector(".il-card-body");
        const pr = document.querySelector(".il-primary button")?.getBoundingClientRect();
        return {
          stems: txt(".il-stem"),
          why: txt(".il-why"),
          text: txt(".il-text"),
          prompts: txt(".il-prompt"),
          nudges: txt(".il-feedback"),
          lockLine: txt(".il-lock-line"),
          groups: [...document.querySelectorAll(".il-card [role=radiogroup]")].map((g) => ({ label: document.getElementById(g.getAttribute("aria-labelledby"))?.textContent.trim(), options: g.querySelectorAll("input[type=radio]").length })),
          reconcileButtons: document.querySelectorAll(".il-reconcile button").length,
          railOverflowPx: Math.round(body.scrollHeight - body.clientHeight),
          railCue: body.dataset.more === "true",
          primaryInView: pr ? pr.top >= 0 && pr.bottom <= innerHeight : null,
        };
      });
    const record = {};
    const lockedPress = {
      c2: async () => {
        await d.sw().click({ force: true });
        return d.swOn();
      },
      c3: async () => {
        await d.key("End");
        return d.pct();
      },
      c4: async () => {
        await d.sw().click({ force: true });
        return d.swOn();
      },
      c5: async () => {
        await d.clip("lampIn").click({ force: true });
        return d.clip("lampIn").getAttribute("aria-checked");
      },
    };
    const lockedWant = { c2: true, c3: 50, c4: false, c5: "true" };
    const observeSteps = {
      c2: async () => {
        await d.toggle();
        await d.toggle();
      },
      c3: async () => {
        await d.key("End");
        await d.key("Home");
      },
      c4: async () => {
        await d.toggle();
        if (await d.recCount()) return;
        await page.locator(".il-reconcile button").first().waitFor({ timeout: 10000 });
      },
      c5: async () => {
        for (const id of ["lampIn", "switchBulb"]) {
          await d.flip(id);
          await d.flip(id);
        }
      },
    };
    const picks = { c2: [[0, 1], [1, 2]], c3: [[0, 1]], c4: [[0, 1], [1, 3]], c5: [[0, 3], [1, 1]] };
    const recPick = { c2: 0, c3: 1, c4: 0, c5: 1 };
    await d.toggle();
    await d.cont();
    for (const id of ["c2", "c3", "c4", "c5"]) {
      const predict = await snap();
      t.eq(await lockedPress[id](), lockedWant[id], `${id} Predict: bench input ignored until Lock`);
      for (const [g, i] of picks[id]) await d.radio(g, i);
      const ready = await snap();
      await d.lock();
      const observe = await snap();
      await observeSteps[id]();
      await d.settle(200);
      const reconcile = await snap();
      await d.rec(recPick[id]);
      const done = await snap();
      const groups = predict.groups.length + (reconcile.reconcileButtons > 0 ? 1 : 0);
      const options = predict.groups.reduce((n, g) => n + g.options, 0) + reconcile.reconcileButtons;
      record[id] = {
        promptsInOrder: [
          ...predict.groups.map((g) => `answer: ${g.label} (${g.options} options)`),
          `lock line before picks: ${predict.lockLine.join(" / ")}`,
          `observe text: ${observe.text.join(" / ")}`,
          ...observe.prompts.map((p) => `observe prompt: ${p}`),
          ...observe.nudges.map((p) => `observe nudge: ${p}`),
          `answer: ${reconcile.stems.join(" / ")} (${reconcile.reconcileButtons} buttons)`,
        ],
        answerGroups: groups,
        individualInputs: options,
        railOverflowPx: { predict: predict.railOverflowPx, predictPicked: ready.railOverflowPx, observe: observe.railOverflowPx, reconcile: reconcile.railOverflowPx, done: done.railOverflowPx },
        railCue: { predict: predict.railCue, done: done.railCue },
        lockButtonInView: predict.primaryInView,
      };
      t.ok(predict.primaryInView === true, `${id} Predict: Lock button in view`);
      t.ok(!predict.railOverflowPx || predict.railCue, `${id} Predict: rail overflow shows the scroll cue`, `${predict.railOverflowPx}px`);
      await d.cont();
    }
    const baseline = ["c2", "c3", "c4", "c5"].map((id) => record[id].answerGroups);
    t.eq(baseline, [3, 2, 3, 3], "answer groups per card (predict, why, reconcile): baseline 3+2+3+3");
    const derived = baseline.map((n, i) => n - (i === 0 || i === 2 ? 1 : 0) - (i === 1 ? 1 : 0));
    t.eq(derived, [2, 1, 2, 3], "derived without Why on Cards 2 and 4 and without the Card 3 Reconcile input: 2+1+2+3");
    t.note("cards", record);
    t.note("individualInputs", ["c2", "c3", "c4", "c5"].map((id) => record[id].individualInputs));
  });
}

gate("keyboard-flow", { seed: 13, timeout: 240000 }, async ({ t, d, page, shot }) => {
  const focused = () =>
    page.evaluate(() => {
      const el = document.activeElement;
      return el ? (el.getAttribute("aria-label") || el.closest("label")?.textContent || el.textContent || el.tagName).trim().slice(0, 80) : "";
    });
  const tabTo = async (pred, max = 40) => {
    for (let i = 0; i < max; i += 1) {
      await page.keyboard.press("Tab");
      if (pred(await focused())) return true;
    }
    return false;
  };
  const unnamed = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("button, [role=switch], [role=slider], a, input")]
        .filter((el) => !el.closest("[aria-hidden=true]"))
        .filter((el) => !(el.getAttribute("aria-label") || el.getAttribute("aria-labelledby") || (el.textContent || "").trim() || (el.closest("label")?.textContent || "").trim()))
        .map((el) => el.outerHTML.slice(0, 80)),
    );
  t.eq(await unnamed(), [], "Card 1: every control named");
  t.ok(await tabTo((n) => n === L("l1.c1.switchAria")), "Card 1: Tab reaches the lamp switch");
  await page.keyboard.press("Space");
  t.ok(await d.swOn(), "Card 1: Space lights the lamp");
  t.ok(await tabTo((n) => n === L("l1.runner.continue")), "Card 1: Tab reaches Continue");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(800);
  t.eq(await d.cardNo(), 2, "Card 1: Enter continues");
  t.ok(await page.evaluate(() => document.activeElement?.classList.contains("il-position")), "Card 2: focus on the heading");
  t.eq(await unnamed(), [], "Card 2: every control named");
  t.ok(await tabTo((n) => n.startsWith(L("l1.c2.predict.opt0"))), "Card 2: Tab reaches the prediction group");
  await page.keyboard.press("ArrowDown");
  t.ok(await tabTo((n) => n.startsWith(L("l1.c2.why.opt0"))), "Card 2: Tab reaches the reason group");
  await page.keyboard.press("Space");
  t.ok(await tabTo((n) => n === L("l1.peoe.commitButton")), "Card 2: Tab reaches Lock");
  await page.keyboard.press("Enter");
  await d.settle(200);
  t.ok(await page.evaluate(() => document.activeElement?.classList.contains("il-text")), "Card 2 Lock: focus moves to the Observe text");
  await d.sw().focus();
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await d.settle(200);
  t.eq(await d.recCount(), 2, "Card 2: off then on by keyboard opens Reconcile");
  await page.locator(".il-reconcile button").nth(1).focus();
  await page.keyboard.press("Enter");
  await d.settle(150);
  t.ok(await page.evaluate(() => document.activeElement?.classList.contains("il-summary")), "Card 2 pick: focus on the revealed summary");
  t.ok(await tabTo((n) => n.includes(L("l1.runner.depthToggle")), 4), "Card 2: depth toggle follows the summary");
  await page.keyboard.press("Enter");
  t.has(await d.rail(), L("l1.c2.eng"), "Card 2: depth opens by keyboard");
  const ring = await page.evaluate(() => {
    const cs = getComputedStyle(document.activeElement);
    return `${cs.outlineStyle} ${cs.outlineWidth}`;
  });
  t.ok(/solid|auto/.test(ring) && parseFloat(ring.split(" ")[1]) >= 2, "focus ring visible on rail buttons", ring);
  await d.cont();
  await d.radio(0, 1);
  await d.lock();
  await page.getByRole("slider").focus();
  for (let i = 0; i < 12; i += 1) await page.keyboard.press(i % 2 ? "Home" : "End");
  await d.settle(150);
  t.eq(await d.recCount(), 2, "Card 3: fast Home/End completes both thresholds");
  t.ok((await d.live()).split(". ").length <= 4, "Card 3: one live line after fast input", (await d.live()).slice(0, 100));
  await page.getByRole("slider").focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowRight");
  await d.settle(120);
  t.eq(await d.pct(), 10, "Card 3: two arrow steps in a row both count (relative steps)");
  await d.rec(1);
  await d.cont();
  await d.radio(0, 1);
  await d.radio(1, 3);
  await d.lock();
  await d.sw().focus();
  await page.keyboard.press("Space");
  await page.getByRole("button", { name: L("l1.motion.pauseLabel") }).focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(3500);
  t.eq((await stripState(page)).title, L("l1.c4.stripT1Title"), "Card 4: keyboard Pause holds the timeline at Step 2");
  t.has(await d.rail(), L("l1.c4.pausedAdvancePrompt"), "Card 4 paused: Press Play prompt");
  await page.keyboard.press("Enter");
  await page.waitForTimeout(3600);
  t.eq(await d.recCount(), 2, "Card 4: Play resumes to glow");
  t.eq(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), L("l1.c4.replayGlowAria"), "Card 4: focus stays on the same button as it becomes Replay turn-on");
  await d.rec(0);
  await d.cont();
  await d.c5predict();
  for (const id of ["lampIn", "supplyMinus"]) {
    await d.clip(id).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Enter");
    await d.settle(100);
  }
  t.eq(await d.recCount(), 2, "Card 5: keyboard cycles on both sides open Reconcile");
  await d.rec(1);
  const supply = page.getByRole("switch", { name: L("l1.bench.supplySwitchAria") });
  for (let i = 0; i < 9; i += 1) await supply.click({ delay: 0 });
  await d.settle(150);
  t.ok((await supply.getAttribute("aria-checked")) === "false" && (await d.pill()) === L("l1.c1.statusPillOff"), "Card 5: nine fast presses end off and the pill agrees", await d.pill());
  await supply.click();
  await d.cont();
  await d.c6();
  await d.clip("lampIn").focus();
  await page.keyboard.press("Space");
  await page.getByRole("slider").focus();
  await page.keyboard.press("End");
  await d.settle(150);
  t.has(await d.rail(), L("l1.c7.solvedUnaided"), "Card 7: solved by keyboard alone");
  await d.cont();
  t.eq(await d.results(), [L("l1.c8.thisRunUnaided")], "Card 8: +30 by keyboard");
  await shot("c8");
  // Replay from start, Back remount, reload: nothing persists.
  await d.replayFromStart();
  t.ok(!(await d.swOn()) && !(await d.contEnabled()), "Replay from start: Card 1 dark and locked");
  await d.toggle();
  await d.cont();
  await page.getByRole("link", { name: L("l1.runner.exitAria") }).click();
  await page.waitForURL((u) => !u.pathname.includes("instant-loop"));
  await page.goBack();
  await page.waitForSelector(".il-root");
  await d.settle(400);
  t.ok((await d.cardNo()) === 1 && !(await d.swOn()), "Back remounts fresh at Card 1");
  await page.reload({ waitUntil: "networkidle" });
  await page.waitForSelector(".il-root");
  t.eq(await d.cardNo(), 1, "reload starts at Card 1");
  await d.toggle();
  const c = d.contBtn();
  await c.click();
  await c.click({ force: true }).catch(() => {});
  await c.click({ force: true }).catch(() => {});
  await page.waitForTimeout(900);
  t.eq(await d.cardNo(), 2, "Continue pressed three times during the zoom lands on Card 2");
  const keys = await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }));
  t.note("storageKeys", keys);
  t.eq([...keys.local, ...keys.session].filter((k) => /instant|loop|^il[._-]|fault|score/i.test(k)), [], "no lesson progress or score in localStorage or sessionStorage");
});

// ── Gates: matrix playthroughs ────────────────────────────────────────────────

const MATRIX = [
  ["1024x768", { width: 1024, height: 768 }],
  ["1280x800", { width: 1280, height: 800 }],
  ["1440x900", { width: 1440, height: 900 }],
  ["1280x640", { width: 1280, height: 640 }],
  ["reduced", { width: 1280, height: 800, reduced: true }],
  ["forced", { width: 1280, height: 800, forced: true }],
];
for (const [tag, size] of MATRIX) {
  gate(`matrix-${tag}`, { ...size, seed: 101, timeout: 240000 }, async ({ t, d, page, shot }) => {
    const transcript = [];
    const log = async (label) => transcript.push(`${label.padEnd(16)} | ${(await d.live()).slice(0, 160)}`);
    const hits = async (label) => {
      const p = await hitProbe(page);
      t.ok(p.misses.length === 0 && p.overlaps.length === 0, `${label}: hit boxes clean`, `${p.misses.join(" ")} ${p.overlaps.join(" ")}`.trim());
    };
    let worst = Infinity;
    const lab = async () => {
      worst = Math.min(worst, (await minLabel(page)).px);
    };
    await shot("c1-off");
    await d.toggle();
    await log("c1 on");
    await shot("c1-on");
    await d.cont();
    await log("c2 entry");
    await shot("c2-predict");
    await d.radio(0, 1);
    await d.radio(1, 2);
    await d.lock();
    await shot("c2-observe-on");
    await hits("c2");
    await lab();
    await d.toggle();
    await log("c2 off");
    await shot("c2-observe-off");
    await d.toggle();
    await log("c2 on again");
    await d.rec(0);
    await page.getByRole("button", { name: L("l1.runner.depthToggle") }).click();
    await shot("c2-done-depth");
    await d.cont();
    await log("c3 entry");
    await shot("c3-predict");
    await d.radio(0, 1);
    await d.lock();
    await d.key("End");
    await log("c3 100");
    await shot("c3-high");
    await lab();
    await d.key("Home");
    await log("c3 0");
    await d.rec(1);
    await shot("c3-done");
    await d.cont();
    await log("c4 entry");
    await shot("c4-predict");
    await d.radio(0, 1);
    await d.radio(1, 3);
    await d.lock();
    await d.toggle();
    await page.waitForTimeout(900);
    await shot("c4-drift");
    await hits("c4");
    if (size.reduced) {
      await log("c4 static");
      await page.getByRole("button", { name: L("l1.c4.showGlowAria") }).click();
    } else {
      await page.waitForTimeout(1700);
      await shot("c4-heating");
    }
    await page.locator(".il-reconcile button").first().waitFor({ timeout: 10000 });
    await log("c4 glow");
    await shot("c4-glow");
    await d.rec(0);
    await shot("c4-done");
    await d.cont();
    await log("c5 entry");
    await shot("c5-predict");
    await d.c5predict();
    await d.flip("supplyPlus");
    await log("c5 open +");
    await shot("c5-open-plus");
    await hits("c5 open +");
    await lab();
    await d.flip("supplyPlus");
    await log("c5 reclose +");
    await d.flip("switchBulb");
    await log("c5 open -");
    await shot("c5-open-minus");
    await d.flip("switchBulb");
    await log("c5 reclose -");
    await d.rec(1);
    await shot("c5-done");
    await lab();
    await d.cont();
    await log("c6 entry");
    await shot("c6-fault");
    await page.locator(".il-hit-readout").click();
    await log("c6 check");
    await d.flip("lampOut");
    await log("c6 fixed");
    await shot("c6-done");
    await d.cont();
    await log("c7 entry");
    await shot("c7-fault");
    await d.key("End");
    await log("c7 supply");
    await d.flip("lampIn");
    await log("c7 fixed");
    await shot("c7-done");
    await d.cont();
    await log("c8 entry");
    await shot("c8-recap");
    t.eq(await d.results(), [L("l1.c8.thisRunUnaided")], "full playthrough ends +30 unaided");
    await d.deal();
    await log("replay");
    await shot("c8-replay");
    t.ok(worst >= MIN_LABEL_PX - 0.05, "smallest stage label at least 10.25 px", worst.toFixed(2));
    t.note("transcript", transcript);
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
console.log(`Instant Loop gates: ${selected.length} gates, ${JOBS} at a time, host ${HOST}, copy SHA ${COPY_SHA}`);
await Promise.all(
  Array.from({ length: Math.min(JOBS, queue.length) }, async () => {
    while (queue.length) {
      const g = queue.shift();
      const r = await runGate(browser, g);
      results.push(r);
      console.log(`${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(26)} ${String(r.passes).padStart(3)} pass ${String(r.fails).padStart(2)} fail ${r.secs.toFixed(1).padStart(6)} s`);
      for (const line of r.failed) console.log(`     ${line.slice(0, 300)}`);
    }
  }),
);
await browser.close();
results.sort((a, b) => selected.findIndex((g) => g.name === a.name) - selected.findIndex((g) => g.name === b.name));
const total = results.reduce((n, r) => n + r.passes, 0);
const failed = results.reduce((n, r) => n + r.fails, 0);
const summary = [
  `Instant Loop gates ${new Date().toISOString()} host ${HOST} copy SHA ${COPY_SHA}`,
  ...results.map((r) => `${r.fails ? "FAIL" : "PASS"} ${r.name.padEnd(26)} ${r.passes} pass ${r.fails} fail ${r.secs} s`),
  `${failed ? "FAILED" : "ALL PASS"}: ${results.length} gates, ${total} checks passed, ${failed} failed, ${((Date.now() - started) / 1000).toFixed(0)} s`,
].join("\n");
writeFileSync(join(OUT, "summary.txt"), `${summary}\n`);
writeFileSync(join(OUT, "summary.json"), `${JSON.stringify({ host: HOST, copySha: COPY_SHA, results }, null, 2)}\n`);
console.log(summary.split("\n").at(-1));
process.exit(failed ? 1 : 0);
