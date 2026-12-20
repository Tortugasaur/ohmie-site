# HAND-OFF: "Inside the wire" desktop view (Electronics lesson 2, item 564)

Branch `Tortugasaur/web-guest-lesson-desktop`, local only (no push, deploy, production, marketing or iOS). Written
2026-12-20. Read `docs/HANDOFF-switch-it-on-desktop.md` first for the shared bench, tokens and rules.

## READ FIRST: sequence superseded (coordinator, 2026-12-20, Luigi Q6 and Q11)

The old 18-lesson order is superseded. Desktop Section 1 is now four lessons:
1. Instant Loop: reuse Switch it on (electronics:0, fixes a5907a1, under re-review).
2. Inside Copper & Insulation: ONE lesson combining the wire bench below and the material bench, with a two-step +/-
   push/pull. No salt water, no balloon.
3. Wire Your First Circuit: battery, resistor, LED polarity, hidden breadboard strips, a working LED.
4. Ship & Debug: open row, reversed LED, bypass, simulated overvoltage hook.
Keep existing IDs and progress intact; no standalone salt-water lesson, no old-sequence unlock; no production, billing,
free access, iOS or canonical content changes; never claim 18 is the new total. Start local preview sequencing and
reusable components; Leo and Darren specs are forthcoming. Retain current mode and layout pending clarification.
Everything below was built for the old "Inside the wire" lesson and is meant to be reused for lesson 2 of the new
Section 1. The Conductors & insulators plan at the end is superseded (its material bench folds into lesson 2, minus
salt water). Ask Collin which existing lesson id carries each new lesson before registering anything.

## Mapping decided (Collin, 2026-12-20, msgs f735b4d380af and 357e0fa71d4e): build this, do not re-ask

Desktop-only Section 1 roadmap, preview only:
1. `0` Instant Loop: source reference electronics:0 (Switch it on bench as built).
2. `2` Inside Copper & Insulation: source reference electronics:2 (wire bench + material bay, no salt water/balloon).
3. `11` Wire Your First Circuit: source reference electronics:11 (new bench).
4. `ship-and-debug`: a distinct desktop-only key (NOT a numeric lesson id) that replaces the old Section 1 review 28;
   28 is provenance only.
Rules: do not repurpose 15 (Section 4 debugging) or 17 (Build the flashlight); keep both visible, gray and disabled as
genuine upcoming lessons. Hide folded 3, 10, 26 and old 28 from this desktop roadmap and guard their stale URLs
(`/learn/3`, `/learn/10`, `/learn/26`, `/learn/28` and course/roadmap links: Coming soon or redirect, never a runner).
Isolate preview state: no legacy XP, no completion inheritance, no progress migration, no shared completion writes
(the desktop preview lessons must not call progress.completeLesson / guestPreviewStore for the iOS ids; keep their
results in a separate preview store). Keep current mode and layout. No production, billing, free access, iOS or
canonical content changes; never claim 18 is the total.

Model done: `lib/readiness/desktopSection1.ts` (+ test): `DESKTOP_SECTION_1` entries, hidden 3/10/26/28, upcoming
15/17, `isHiddenOnDesktopRoadmap`, `desktopPreviewStorageKey`. Not wired anywhere yet.

NEXT FIRST (Collin msg f5ca35e06b8a, 2026-12-20): Leo and Darren PASSED Switch it on at a5907a1. Enable it as
"Instant Loop" from Home and Courses in the private development preview only (preview builds: dev or
NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true), with isolated progress (switch SwitchItOnLesson's completion writes from
progress.completeLesson / guestPreviewStore / logWebLessonSession to the desktop preview store keyed by
`desktopPreviewStorageKey("instant-loop")`; QA route keeps saving nothing) and the existing QA URL /qa/switch-it-on kept.
Keep every other lesson disabled. Verify in Playwright Chromium both click paths (Home card and Courses roadmap) and
the direct link at http://100.92.54.71:5173, then reply to Collin (msg f5ca35e06b8a) with the live URL and screenshot
evidence under ~/Developer/ohmie-decks/assets/. Then continue the roadmap and revised lessons below.

Remaining work, in order: (a) desktop Section 1 roadmap model (ordered entries with source id or desktop key,
hidden/folded set, disabled upcoming set) + tests, wired into Home/Courses/CourseRoadmap and the route guards in
`lib/curriculum/engines.ts` / `LessonExperience`; (b) isolated preview completion store and switch the bespoke runners
to it; (c) Inside Copper & Insulation runner on the wire bench (design below) plus the material bay with a two-step
+/- push/pull, no salt water; (d) Wire Your First Circuit bench; (e) Ship & Debug bench (open row, reversed LED,
bypass, simulated overvoltage hook). Coordinate copy/design with the forthcoming Leo and Darren specs. Each: keyboard,
reduced motion, 1440/1280/1024 zero scroll, private QA route, stays closed in readiness until reviewed.

## Done

- Model: `lib/lesson/insideTheWire/wireBench.ts` (jacketed jumper ends, strip only while unclipped, faults, replay pool,
  atom pulls, IN/OUT count) and `script.ts` (Leo's copy, `wireHintFor`, budgets). Tests in `wireBench.test.ts`.
- Runner logic: `wireLesson.ts` (+ test): `WIRE_CARD_ORDER`, `benchForCard`, `electricalBench` (a clip on plastic is
  open for glow/drift/readouts/schematic), `jacketedEnds`, `guidedWireWrong` + `guidedWrongLine` (each line only while
  its claim is true), `CLIP_SHORT_NAMES`, `clipEndObservation` (close-up caption), `describeWireChange` (aria-live,
  strip refusal), `WireAttempt` glue (`startWireAttempt`, `wireAttemptBench`, `noteWireChange`, `wireSolvedLine`).
- `lib/lesson/switchItOn/attempt.ts` is generic (`FaultAttempt<S>`, `noteChange`).
- `components/lesson/insideTheWire/WireInsets.tsx`: SVG zoom windows for the CircuitBench `center` slot, compiled,
  not yet mounted or seen in a browser: `TraySample`, `AtomZoom` (2/8/18/1 shells, inner snap-back, outer wander),
  `Lattice` (atoms vibrate in place, loose electrons drift toward +), `InOutCounter`, `ClipCloseUp`. CSS `.itw-*` at the
  end of `app/globals.css`.
- `CircuitBench` optional props (Switch it on renders unchanged without them): `electrical`, `jackets` (draws a plastic
  sleeve vs a copper neck, shape not color), `onClipActivate` + `selectedClip` (clip becomes an Inspect button with a
  dashed selection ring), `center(box)` (SVG for the free middle, `CENTER_BOX` 284..716 x 176..536, replaces the
  schematic while it returns content), `toolbar` (HTML under the drawing).

## Design decided (build this)

Bench pane = `CircuitBench` with `bench` = WireBenchState (structurally a BenchState), `electrical={electricalBench(s)}`,
`jackets={jacketedEnds(s)}`, `statusText={wireStatusPill(s)}`. Cards 1-3 push starts 0 (`benchForCard`).

1. strip-sample: `center` = tray with a loose virtual sample (red jacket), SVG role=button "Strip the virtual wire
   sample"; stripped shows bare copper strands + label "Bare copper". Goal: `stripTraySample`. Push hidden, clips inert.
2. copper-atoms: `center` = one Cu atom, shells 2/8/18/1 (Bohr-style rings), faint neighbours at the edges. Two SVG
   buttons: an inner (shell 2) electron "snaps back" (CSS spring, none under reduced motion, tag "Snaps back"), the
   outer electron "wanders" to a neighbour (tag "Wanders"). Goal `atomGoalDone(recordPull(...))`; outer before inner
   does not count (live line says so).
3. who-moves: `center` = lattice 5x3 copper atoms vibrating in place, loose electrons (blue, minus sign) jittering;
   drift toward battery + at `wireDrift(state)` (rAF refs like `Electrons`). Reduced motion: static, arrows when
   drifting. Legend: "Copper atom (stays in place)", "Loose electron". pushControl on. Goal: `wireDrift > 0`.
4. predict-count: bench locked until the right pick (like Switch it on Card 4); then `center` = IN/OUT counters
   (`WIRE_PREDICT.counterLabels`), accumulate `dt * 12 * wireDrift` (setInterval 250 ms, fine under reduced motion);
   push slider live after so IN = OUT at any push.
5. fault-guided: `GUIDED_WIRE_FAULT`; clips `onClipActivate` = inspect (select + `inspectClip` action + sound
   `ff_look.wav`), `center` = clip close-up (jaws on plastic sleeve or copper strands) with caption
   `CLIP_SHORT_NAMES` + `clipEndObservation`; `toolbar` = [Unclip | Clip on] [Strip jacket] [Close], focus moves to the
   toolbar on inspect, Escape returns to the clip. Wrong lines from `guidedWireWrong`; `guidedTrace` after a wrong
   action (uses the electrical bench, stops at the jacket). Success: `WIRE_GUIDED_FAULT_COPY.success`.
6. fault-unaided + replays: same controls; `WireAttempt`; neutral `wireNeutralLine(touched)` (touch only when the
   state object changed); Show hint = `requestHelp` + `wireHintFor(state)`; Reset bench; solved lines; Replay fresh fault
   (unaided) after an assisted solve; `dealWireReplayFault(previous)`.
7. recap: `WIRE_RECAP`; next "Continue: Conductors & insulators" gated on `isLessonPlayableOnWeb(lesson 3)`; replay;
   guest note/sign-up as Switch it on; working lit bench on entry and after an abandoned replay; XP 30 unaided /
   25 assisted with the same upgrade rule as Switch it on (`topUpOnly`, `guestPreviewStore.upgradeXp`).

Sounds: strip `ff_inside.wav`, inspect `ff_look.wav`, refused `ff_denied.wav`, inner pull `board_pluck_1.wav`, outer
pull `ff_away.wav`, plus the Switch it on set. Register `"electronics:2": "insideTheWire"` in `lib/lesson/bespokeLessons.ts`
and branch in `LessonExperience`; add `/qa/inside-the-wire` (copy `app/qa/switch-it-on/page.tsx`, LESSON_ID 2). Do NOT
add electronics:2 to readiness. Verify: keyboard-only walk, mouse centers, reduced motion, 1440x900 / 1280x800 /
1024x768 zero page scroll, then report to Collin with a review page under `~/Developer/ohmie-decks/`.

Then Conductors & insulators (lesson 3): read branch `abfe825ec3ce9697fa84f3140743b1bd24bb22a5` read-only first; model
(6 materials: copper strip, aluminum foil, rubber, glass, dry wood, salt water; core/jacket simulated sample; variant C
at 0% push never passes in either edit order) with tests, then view. Simulated material probes only, no live tools,
cord repair, shock or safety claims.

Browser checks: Playwright Chromium (`/home/luigi/.cache/ms-playwright/chromium-1223/chrome-linux64/chrome`, module
`/home/luigi/ohmie-trio/node_modules/playwright-core/index.mjs`); not the agent-browser Lightpanda engine. Example
script: `/home/luigi/.orca/chat-scratch/b46b86ac87a733369eea5e94505a4781/qa/fix1.mjs`.
