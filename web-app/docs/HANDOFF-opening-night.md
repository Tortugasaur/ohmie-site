# Handoff: Opening Night (Section 1 lesson 5, item 644)

Worktree `/home/luigi/orca/workspaces/ohmie-site/fort-lesson-5`, branch `Tortugasaur/fort-lesson-5-opening-night`
(cut from Instant Loop `72a70a7`). Private route: `/qa/section1-l5` (`?review=1` adds the QA Next page skip). Local
commits only: no push, PR, deploy, shared registry, `app/globals.css` or unlock.

## State: playable, all gates green

Five screens, one blanket fort story, on the private route. Nothing is public and nothing is unlocked.

| What | Where |
| --- | --- |
| Copy (sole source, byte for byte) | `lib/lesson/openingNight5/source/opening_night_5screen_canonical.json`, SHA-256 `f2f216c083cb9aa81c2070603172442772d8655ddfc11e92282074b2f95c9cc0` (review e6069), 245 keys `l5.*`, 3 questions (keys 2, 1, 0) |
| Generated copy contract | `lib/lesson/openingNight5/contract.ts` (`node scripts/opening-night/build-copy.mjs`, `--check` in CI style) |
| Model: netlist grading, five screens, credit rules, names and live lines | `lib/lesson/openingNight5/lesson.ts` |
| Geometry: 654 x 472 board, 44 px tiles, wide and stacked stages | `lib/lesson/openingNight5/geometry.ts` |
| Bench stage, fort entrance, two-lamp tease, runner | `components/lesson/openingNight5/{BoardStage,FortEntrance,OpeningNight5Lesson}.tsx` |
| Lesson-local styles | `components/lesson/openingNight5/openingNight5.css` |
| Route | `app/qa/section1-l5/page.tsx` |
| Browser gates | `scripts/opening-night/gates.mjs` |

Teaching contract: Leo's `l5_handoff_collin.txt`
(`/home/luigi/.orca/agy-sessions/34361306207018fc0a240e5b044d6739/brain/97a93599-d5ee-4a9e-a2a4-6d8b908c3fb4/scratch/`).
Design: Darren's `/home/luigi/.orca/chat-scratch/bdf9694dcd520da27c5c8531fd1da471/handoffs/l5-opening-night-handoff.md`.

## How to verify

From `web-app` (`node_modules` is installed in this worktree only):

1. `npx tsc --noEmit`
2. `npx vitest run lib/lesson/openingNight5` (104 tests: lesson, geometry, copy contract)
3. `npx vite dev --port 5195 --strictPort`, then `node scripts/opening-night/gates.mjs` (64 gates; evidence in
   `/tmp/on5-gates`: `summary.txt`, `summary.json`, `shots/<gate>/`). `--only a,b,prefix*` runs a subset.

Gates: the whole lesson at 1280x640 (normal, reduced motion, forced colors, both, forced colors in the dark
scheme), stacked 1024x768 (normal, both, forced colors dark), 1280x720, 1280x800, 1280x970, 1366x768 and
1440x900; all four Screen 5 layouts in both repair orders at 1280x640 and 1024x768; credit and restart, hints,
every layout hinted until none is fresh, QA skip; a keyboard-only run. Review 4e26a6f regressions: Screen 2
repaired another way (`s2-alt-clip`, `s2-alt-resistor` at both windows, `s2-alt-equivalent`), Screen 5 by reseating
(`s5-alt-reseat`), a full hole refused with and without the safety cutoff and with hint 2 open
(`refusal-<window>-<mode>`), layouts used up by skipped runs (`s5-skip-used-up`, `s5-skipped-exhausted`,
`s5-direct-skip-A..D`), and `assets` (sounds decode, icon, both portraits). Any 4xx from the dev server fails a
gate. Review 21fdc2b regressions: Screen 2 lit the intended way and four other ways (`s2-alt-*`, with
`s2-alt-reroute` and `s2-alt-rail`), Screen 4 lines from connectivity and manual equivalents in all three rounds at
both windows (`s4-connectivity-<window>`, reduced motion), mastered skips with layouts unseen and used up plus the
+25 and no-credit negatives (`s5-mastered-skip`, `s5-mastered-skip-exhausted`, `s5-assisted-skip`), the rail short
with Hint 2 (`s5-rail-short-hint-<window>`), focus kept under hover in normal and both forced palettes
(`focus-hover-<mode>`), and the same refusal announced each time (`refusal-repeat`). Every audit now also measures
the status pill and the lock chip against every target (8 px), the holder, the board face and the wires, and in
forced colors the contrast of the rocker's I on its key (4.5:1 at least). The run's smallest measured values are
the last line of `summary.txt`. Each audit checks rendered hit sizes (44 px, switch 48 px), tile pitch, overlaps and
8 px clearance, page and rail overflow (Screen 3 with Engineering depth open included), forbidden content, unfilled
templates, accessible names (power feed holes with their wire), the Professor portrait, reduced-motion animations,
the hardware as drawn (feed tips on the board face, a clip on plastic clear of the copper, LED leg lengths, the
unlit dome), the friends clear of the crate and each other, and in forced colors a 7:1 stroke contrast for wires,
rails, legs and outlines against the canvas. Every live line read is checked for a repeated sentence. Screenshots
wait for images to decode and animations to finish.

## Decisions in the code

- **Grading is by netlist** (union-find over cells, rails, strips, clips, jumper, resistor, LED direction), never by
  comparison with a stored answer. Only `lit` solves; `unprotected` and `shorted` trip the safety cutoff.
- **Board:** `L+ L- | a-e | trench | f-j | R+ R-`, ten rows. a-e sit beside the left rails, f-j beside the right
  rails. Rails join strips only through a part. The power jumpers are fixed in the bottom-row rail holes.
- **Credit:** unaided +30 only for a first or fresh unseen layout with no hint and no skipped screen. A hinted layout
  stays assisted (+25) across reset and navigation. Session XP is the best single result, so retries never add.
  Practice and skipped runs pay 0.
- **Screen 2** locks everything but the switch and the LED flip until the dark first fix was seen under power.
- **Stage:** wide (880 x 560) from 1264 px window width; narrower windows stack the dock under the board, so tiles
  never render under 44 px.
- **Names and live lines** all come from the copy (keys `l5.canvas.*`, `l5.clip.*`, `l5.part.*`, `l5.led.*`,
  `l5.live.*`, `l5.s*.switchAria`). `changeLine(before, after)` builds the announcement from the board before and
  after a change: what moved, where it is now, and whether the beacon lit up, went dark or stayed dark. It never says
  whether the move was a fix. One thing is said once: a guided round's success line is said alone, a Screen 5
  partial repair is the hardware action alone (`l5.s5.neutralStillDark` is on screen only), a solve says lit once,
  and the status pill is never echoed.
- **Screen 2 diagnosis** comes from the board's connections (`s2Need`), never from the order the learner took.
  After the dark flip it checks in order: switch off, safety cutoff, copper alone would light it (clip), exactly
  the original jumper-only fault (jumper: nothing but the jumper differs from the good board and seating it home
  would light it), otherwise the neutral `l5.s2.test.promptStillOpen` and `nudgeStillOpen`. A part is named only
  when the circuit says it is the one thing left. Once both repairs were tested the prompt is removed and lit is
  said once: `l5.s2.liveBothFixedLit` only when the board equals the built one (LED flipped back, nothing else
  moved), otherwise `l5.s2.liveEquivalentLit`.
- **Screen 4 lines** (`s4LineKey`) come from connectivity too, in this order: switch off, unprotected, rail short,
  copper alone would light it (round 1: no extra line, its prompt already asks for copper; rounds 2 and 3:
  `l5.s4.wrongClipPlastic`), a part outside the round's own set moved (`l5.s4.wrongOtherPart`, neutral). A round's
  own set is never blamed: the plus clip (round 1), either jumper end (round 2), the LED and both its legs (round
  3). Round 3 lit with the LED and its legs left as dealt says `l5.s4.round3SuccessEquivalent`.
- **Skipped and practice runs:** a layout solved in a skipped run stays in `seen` and never returns as a fresh
  beacon. A direct Screen 5 skip of an unsolved fresh layout gives it back. With nothing unseen the lines are
  `skippedPriorSolvedExhausted` and (skipped practice beacon) `skippedRecapExhausted`. An unaided best comes
  before all of that, whatever is unseen: a direct skip says `skippedRecapMastered`, a solve after an earlier skip
  says `skippedPriorSolvedMastered`. The session best is hidden
  at zero. Practice lines follow this attempt's hints only (`attempt.hintLevel > 0`); the mastered strings appear
  only after +30. After +30 every deal is practice, from any layout.
- **Lifting a leg:** Enter or Space lifts, arrows travel, Enter or Space sets down, Escape puts back. A hole that
  already holds a leg or a power feed wire refuses a second one; the leg stays lifted. The refusal is one
  `l5.part.occupiedLive` line (hole and part once), said in the live region and shown as a feedback line in the
  rail (`data-bench-note`), never on the stage, until the next move. Each announcement is a new node (keyed by a
  counter), so the same refusal twice changes the live region twice and the rail line arrives again.
- **Screen 5 Hint 2 for rows** outlines every hole a lead can sit in, both pairs of rails included, so a lead
  shorting the rails is inside it.
- **Status pill and lock chip:** wide stage, the pill sits at the top of the dock and the holder and switch sit
  24 and 14 units lower, so Screen 3's first checkpoint stands clear under the pill. Stacked stage, the lock chip
  stands beside the pill, right of the minus feed wire (`DOCK.stacked.lock`).
- **Forced colors:** the rocker's I is HighlightText on its Highlight key; a hovered hole's ring is CanvasText and
  never replaces the focus ring (the hover rule excludes `:focus-visible` in every palette).
- **Flip LED:** `l5.led.flipLabel` is the visible label under the tile and the hover title; the accessible name
  starts with `l5.led.flipAria`, then the orientation.
- **Solved inset:** the rocker switch and both clips are drawn in every board picture; the inset has no tab stop,
  role or control.

## Candidate art, not cleared for public release

- **Professor Ohmie portrait:** `public/lesson/instant-loop/professor-ohmie-72.png`, the Instant Loop export Darren
  verified for the private preview. Shown in the right rail only, 38 px, decorative (`alt=""`), beside the Professor
  Ohmie label; if the image fails to load the header is the label alone. Never on the circuit stage. **Candidate
  only: needs sign-off before any public use.**
- **Arriving friends:** faceless back-view shapes (Darren's proposal). **Provisional for the private preview**,
  waiting on Luigi.
- Student Ohmie is the approved Instant Loop PNG.

## Gaps and open points

- **For Leo (copy use):** places where the copy gave a key but not its exact use, wired as follows.
  - A name inside a sentence takes a lower-case first letter ("moved to row 6, column c"; "LED ..." keeps its
    capitals). The templates are otherwise untouched.
  - `l5.part.actionCancel` is appended to the name of the lifted leg's own hole ("..., occupied by ... . Cancel leg
    move."). `l5.part.legPosAria` is announced when a lifted leg is put back.
  - `l5.canvas.switchAria` names the switch on Screen 3 (shown, not operable). Screens 1, 2, 4 and 5 use their own keys.
  - `l5.canvas.bareCopper` and `l5.canvas.plasticJacket` are now hover titles on the clip drawing; the clip's name is
    `l5.clip.stateCopper` / `stateJacket`.
  - The two power feed holes are named `{hole}, occupied by plus/minus power feed wire` (`l5.canvas.holeOccupiedAria`
    with `l5.part.powerFeedPlus/Minus`).
  - **`l5.s2.liveOneFixedDark` is retired** (in the copy, used nowhere): the coordinator's rule is
    `liveFlippedDark` + `nudgeSecondFault` only. `contract.test.ts` lists it under `retired`.
  - **Rounds 1 and 2 have no equivalent success line.** Screen 2 and round 3 now have one. Round 1 can only be
    lit by copper. Round 2 lit by another row (short leg e6 to e7) says `round2Success` ("Wrong breadboard row
    fixed"), which is still true of the board.
  - A hole that holds a power feed wire says nothing when pressed with no leg lifted (its name already says what
    is in it; there is no line for it).
- **Not built:** drag for clips and leads (never required by the design; click and keyboard cover every move). The
  600 to 900 ms stillness beat after the dark first fix is a CSS delay on the nudge line only; the live region
  announces at once.
- **Out of scope here, needed before public unlock:** PostHog learning measures (`lib/analytics` is shared).
  `learningMeasures(state)` in `lesson.ts` already computes them.
- No screen-reader pass with real assistive technology has been done; names and live text are checked by gates only.
- Native speech and voice control are unverified: no screen reader or speech engine is installed on this machine.
  Sound playback is proven only as decode plus element play in headless Chromium.
- **Unreachable audio, kept on purpose:** `ff_mode.wav` (switch on, beacon lit) is wired but never plays. The
  switch locks once a screen is solved, so every switch-on that lights the beacon is a solve and plays
  `ff_found.wav` (with the streak chime on a paid Screen 5 solve). Three reviewers confirmed it; the solved sound
  was left as it is. The `assets` gate proves the file is served and decodes; the play gates do not expect it.
- **Session-only scoring, reload limitation:** seen layouts, hints and the session best live in memory only. A
  page reload forgets them (hint 2 on a layout, reload, the same layout pays +30). Fine for the QA route; needs
  persistence before any public unlock. Scoring rules were not changed in this pass.
- A direct Screen 5 skip gives the layout back unhinted even after one fault was fixed on it (QA skip only).
