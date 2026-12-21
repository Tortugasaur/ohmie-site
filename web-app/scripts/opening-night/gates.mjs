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

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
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
if (Object.keys(L5).length !== 236) throw new Error(`contract.ts parse found ${Object.keys(L5).length} keys, expected 236`);
const L = (key) => {
  if (!(key in L5)) throw new Error(`missing contract key ${key}`);
  return L5[key];
};

const WINDOWS = { "1280x640": [1280, 640], "1024x768": [1024, 768], "1280x800": [1280, 800], "1440x900": [1440, 900] };
const MODES = { normal: {}, reduced: { reducedMotion: "reduce" }, forced: { forcedColors: "active" }, both: { reducedMotion: "reduce", forcedColors: "active" } };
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
  const browser = await chromium.launch({ executablePath: CHROME });
  const context = await browser.newContext({ viewport: { width, height }, ...MODES[opts.mode ?? "normal"] });
  await context.route("**/*", (route) => (new URL(route.request().url()).host === HOST ? route.continue() : route.abort()));
  await context.addInitScript(`Math.random = () => ${opts.seed ?? 0};`);
  const page = await context.newPage();
  const fails = [];
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  let checks = 0;
  const t = {
    page,
    name,
    opts,
    reduced: (opts.mode ?? "normal") === "reduced" || opts.mode === "both",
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
      await page.screenshot({ path: join(dir, `${label}.png`) });
    },
  };
  try {
    await page.goto(`http://${HOST}/qa/section1-l5?review=1`, { waitUntil: "networkidle" });
    await page.waitForSelector(".on5-root");
    await fn(t);
    t.ok(errors.length === 0, `page errors: ${errors.join(" | ")}`);
  } catch (e) {
    fails.push(`threw: ${String(e).split("\n")[0]}`);
    await t.shot("failure").catch(() => {});
  }
  await browser.close();
  results.push({ name, checks, fails });
  console.log(`${fails.length ? "FAIL" : "PASS"} ${name} (${checks} checks)${fails.map((f) => `\n   - ${f}`).join("")}`);
}

// ── Driving ──────────────────────────────────────────────────────────────────
const pill = (p) => p.locator(".on5-top .il-pill").innerText();
const liveText = (p) => p.locator("[data-live]").innerText();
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

/** Rendered geometry and content checks for the screen as it stands. */
async function audit(t, label) {
  const { page } = t;
  await t.shot(label);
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
      anims: document.getAnimations().map((a) => ({ d: a.effect?.getComputedTiming().duration ?? 0, n: a.effect?.getComputedTiming().iterations ?? 1 })),
    };
  });
  const over = (a, b) => a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5;
  const gapOf = (a, b) => Math.max(a.x - (b.x + b.w), b.x - (a.x + a.w), a.y - (b.y + b.h), b.y - (a.y + a.h));
  t.ok(m.doc.sw <= m.doc.w && m.doc.sh <= m.doc.h, `${label}: page scrolls (${m.doc.sw}x${m.doc.sh} in ${m.doc.w}x${m.doc.h})`);
  t.ok(m.rail <= 1, `${label}: rail overflows by ${m.rail}px`);
  // Names from the copy: this screen's switch, the grid, every hole by its place, no empty or unfilled name.
  for (const name of m.switches) t.eq(name, L(SWITCH_NAMES[m.screen]), `${label}: switch name`);
  for (const name of m.grid) t.eq(name, L("l5.canvas.gridAria"), `${label}: grid name`);
  t.ok(m.names.every((n) => n && n.trim() && !/[{}]|undefined/.test(n)), `${label}: an empty or unfilled accessible name`);
  if (m.cells.length) t.eq(m.cells.filter((c) => c === L("l5.canvas.cellGlyph")).length, 2, `${label}: AA cell labels`);
  if (m.holes.length) {
    const holeNames = await page.evaluate(() => [...document.querySelectorAll(".on5-view [data-hole]")].map((e) => [e.getAttribute("data-hole"), e.getAttribute("aria-label"), e.getAttribute("data-end")]));
    for (const [h, name, end] of holeNames) t.ok(end ? name.startsWith(`${holeName(h)}, `) : name === holeName(h), `${label}: hole ${h} is named ${JSON.stringify(name)}`);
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
  if (t.reduced) t.ok(m.anims.every((a) => a.d <= 150 && a.n !== Infinity), `${label}: animation over 150ms or looping under reduced motion`);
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
  t.ok((await liveText(page)).includes(L("l5.s2.liveOneFixedDark")), "s2 live line for the dark first fix");
  t.ok((await liveText(page)).startsWith(F("l5.led.liveFlippedDark", { longHole: holeName("e4"), shortHole: holeName("e6") })), `s2 live line opens with the flip as it stands: ${await liveText(page)}`);
  await click(page, '[data-control="switch"]');
  t.ok((await liveText(page)).startsWith(L("l5.live.switchOff")), "s2 live line for the switch off");
  await click(page, '[data-control="switch"]');
  t.ok((await liveText(page)).startsWith(L("l5.live.switchOnDark")), "s2 live line for the switch on, dark");
  t.eq(await page.locator("[data-nudge]").innerText(), L("l5.s2.test.nudgeSecondFault"), "s2 second-fault nudge");
  t.ok(!(await primaryReady(page)), "s2 Next open after one fix");
  await audit(t, "s2-test-dark");
  await moveEnd(page, "jmpA", "c6");
  t.ok((await liveText(page)).startsWith(F("l5.part.liveMovedLit", { leg: L("l5.part.jumperLeg1"), hole: holeName("c6") })), `s2 live line for the jumper: ${await liveText(page)}`);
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
  const soon = page.locator('[data-action="coming-soon"]');
  t.eq(JSON.stringify([await soon.getAttribute("aria-label"), await soon.getAttribute("aria-disabled"), (await soon.innerText()).trim()]), JSON.stringify([L("l5.runner.nextLockedAria"), "true", L("l5.runner.nextComingSoon")]), `${label}: locked next`);
  await audit(t, `${label}-fort`);
}

// ── Gates ────────────────────────────────────────────────────────────────────
const PLAYS = [["1280x640", "normal"], ["1280x640", "reduced"], ["1280x640", "forced"], ["1280x640", "both"], ["1024x768", "normal"], ["1024x768", "both"], ["1280x800", "normal"], ["1440x900", "normal"]];
for (const [window, mode] of PLAYS)
  await gate(`play-${window}-${mode}`, { window, mode, seed: 0.25 }, async (t) => {
    t.eq(await t.page.locator(".on5-root").getAttribute("data-mode"), window === "1024x768" ? "stacked" : "wide", "stage mode");
    await toS5(t);
    await audit(t, "s5-entry");
    await solveS5(t, "B");
    t.eq(await t.page.locator("[data-solved]").getAttribute("data-solved"), "unaided", "s5 outcome");
    t.ok((await railText(t.page)).includes(L("l5.s5.xpUnaided")), "s5 +30 line");
    await fortChecks(t, "s5");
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
        // What the first repair announces: the control that moved and a dark beacon, then the same neutral line.
        const said = await liveText(page);
        const expectLine = first[0] === "clip" ? F("l5.clip.liveToCopperDark", { clip: L(`l5.clip.${first[1]}Aria`) }) : first[0] === "flip" ? null : `moved to ${holeName(first[2]).replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}. The beacon remains dark.`;
        t.ok(expectLine ? said.includes(expectLine) : /^LED flipped\. Longer leg in .+, flat edge in .+\. The beacon remains dark\./.test(said), `one fix: live line ${JSON.stringify(said)}`);
        t.ok(said.endsWith(L("l5.s5.neutralStillDark")), `one fix: live line does not end on the neutral line: ${said}`);
        t.ok(!LEAK.test(said.replace(L("l5.s5.neutralStillDark"), "")), `one fix: the live line leaks: ${said}`);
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
  t.eq(await liveText(page), F("l5.part.occupiedLive", { hole: holeName("c4") }), "full hole line");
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

if (!argv.includes("--list")) {
  mkdirSync(OUT, { recursive: true });
  const failed = results.filter((r) => r.fails.length);
  const summary = `${results.length} gates, ${results.reduce((n, r) => n + r.checks, 0)} checks, ${failed.length} failed${failed.map((r) => `\nFAIL ${r.name}: ${r.fails.join("; ")}`).join("")}\n`;
  writeFileSync(join(OUT, "summary.txt"), summary);
  writeFileSync(join(OUT, "summary.json"), JSON.stringify({ host: HOST, results }, null, 1));
  console.log(summary);
  process.exit(failed.length ? 1 : 0);
}
