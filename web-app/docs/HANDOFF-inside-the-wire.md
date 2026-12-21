# HAND-OFF: "Inside the wire" desktop view (Electronics lesson 2, item 564)

Branch `Tortugasaur/web-guest-lesson-desktop`, local only (no push, deploy, production, marketing or iOS). Written
2026-12-20. Read `docs/HANDOFF-switch-it-on-desktop.md` first for the shared bench, tokens and rules.

## READ FIRST: state after Inside Copper & Insulation (2026-12-20, late)

DONE (commit "feat(web-app): Inside Copper & Insulation desktop lesson behind private QA route"): desktop Chapter 1
lesson 2 runs at `/qa/inside-copper-insulation` (saves nothing). `electronics:2` is registered as bespoke
`insideCopperInsulation` (`components/lesson/insideTheWire/InsideCopperLesson.tsx`, insets in `MaterialInsets.tsx` +
`WireInsets.tsx`) and writes only to `desktopPreviewStore("inside-copper-insulation")`; it stays CLOSED in readiness
until Leo and Darren review. Model: `lib/lesson/insideTheWire/materials.ts` (Card 3 push/pull, 5 solid samples + bay,
two-layer classifier A/B/C; C never passes at 0% push in either order) with `materials.test.ts`; copy in `script.ts`
(web-copy strings marked); glue in `wireLesson.ts`. Verified in Chromium: mouse walk at 1440x900, 1280x800, 1024x768
(zero page scroll, no console errors), keyboard-only with reduced motion, QA saves no key, /learn/2 and /try?lesson=2
show Coming soon. Review page: http://training-pc.tailf7435c.ts.net:8791/inside-copper-review.html. QA scripts:
/home/luigi/.orca/chat-scratch/365f52f598cb0db06e9bde6faee41a46/qa/icw-mouse.mjs, icw-keys.mjs, icw-closed.mjs.

Quality rules (Collin msg_3f12ee69b18f, /home/luigi/.orca/bots/coordinator-collin/memory/ohmie-quality.md): every new
string goes through Humanizer (Neon High), every visual gets independent Astra and Fable design takes, all electronics
engineering gets separate Astra and Fable audits. Collin runs them; do not duplicate. Flag new text, visuals and
engineering changes for coverage before acceptance.

NEXT: Wire Your First Circuit (source 11), then Ship & Debug (desktop key, provenance 28) per Leo's spec
http://training-pc.tailf7435c.ts.net:8791/ch1-section1-reordered-specs.html sections 3-4 and Darren's Part B (Collin
msg_8ca01667fb58). Grade by topology; never "dark = zero current" (same-strip bypass at 3 V = 13.6 mA, 6 V doubled
battery = 18.2 mA, 20 mA only as the selected virtual part limit, no smoke or damage claims). Add the Ship & Debug
teaser (Leo's L3 Card 8 Up Next) to `desktopChapter1.ts`.

## Earlier state at d89213e (2026-12-20, evening)

DONE and reported to Collin (reply msg_bef47e431e92; review page
http://training-pc.tailf7435c.ts.net:8791/desktop-ch1-roadmap-review.html, QA scripts in
/home/luigi/.orca/chat-scratch/b473b7c1609f401b19166e4d8043fc9a/qa/roadmap.mjs and keys.mjs):
- `lib/readiness/desktopChapter1.ts` (+ test) is the ONE model for Home's Chapter 1 map, the Courses roadmap, counts,
  resume, next and Up Next: 15 lessons 4/3/4/4 numbered 1-15 (Leo's order, Collin msgs b2f0c81d1046, 8ca01667fb58):
  Build Your First Circuit (instant-loop 0, inside-copper-insulation 2, wire-first-circuit 11, ship-and-debug
  [provenance 28]), Voltage & Current (4, 5, 22), Resistance & Ohm's Law (205, 23, 24, 210), Schematics, Ground & Real
  Builds (reading-schematics [provenance 10], 43, 15 "Debugging with a meter", 17). Hidden: 1, 3, 10, 18, 25, 26, 27,
  28, 29 (stale /learn and /try links show Coming soon). Every entry has a desktop key; source ids are references only.
- Isolated progress: `lib/readiness/desktopPreviewStore.ts` (localStorage `ohmie.desktopPreview.ch1.<key>`, best
  result kept, `upgradeToUnaided`), `lib/readiness/useDesktopChapter1.ts` (completion hook, desktop-ordered resume).
  SwitchItOnLesson writes only there (no progress.completeLesson, guestPreviewStore or logWebLessonSession); QA route
  saves nothing. A test forbids opening any Chapter 1 source lesson without a bespoke (isolated) runner: every new
  lesson runner MUST write to desktopPreviewStore, never LessonRunner's shared progress.
- `electronics:0` is "preview" in webReadiness (Instant Loop). Everything else closed until Leo and Darren review.
- UI: `components/course/DesktopChapterOne.tsx` (roadmap + Home map), `LessonNode.tsx` (shared node, neutral step
  number on Coming soon), CourseRoadmap renders the desktop chapter for basics in preview builds, `--cta` #1677A8.
  Exit returns to origin via `from=home`. Next order: `lib/curriculum/nextLesson.ts`. Loader shows desktop titles.

NEXT: Inside Copper & Insulation (source 2) per Leo's revised Section 1 spec
http://training-pc.tailf7435c.ts.net:8791/ch1-section1-reordered-specs.html and Darren's Part A item 2 (in Collin
msg_8ca01667fb58): 8 cards, detached wire sample, copper atom pulls, NEW two-step +/- push/pull (Card 3), IN/OUT
predict, 5 solid samples (copper strip, aluminum foil, rubber, glass, dry wood; no salt water, no balloon), guided
jacket fault, unaided two-layer classifier with replay variants A/B/C (C at 0% push must never pass), recap Up Next
Wire Your First Circuit. Reuse the wire bench model and WireInsets below. Register it as a bespoke lesson for
electronics:2 writing to desktopPreviewStore("inside-copper-insulation"), add a /qa route, keep it closed in readiness.
Later lessons: derive LED readings from topology, never "dark = zero current"; 6 V - 2 V over 220 ohm = 18.2 mA; use
20 mA only as the selected virtual part limit; no smoke or damage claims (Collin msg c8c573a2af2c, Leo revision).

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
