# Handoff: Opening Night (Section 1 lesson 5, item 644)

Worktree `/home/luigi/orca/workspaces/ohmie-site/fort-lesson-5`, branch `Tortugasaur/fort-lesson-5-opening-night`
(cut from Instant Loop `72a70a7`). Private route: `/qa/section1-l5` (`?review=1` adds the QA Next page skip). Local
commits only: no push, PR, deploy, shared registry, `app/globals.css` or unlock.

## State: playable, all gates green

Five screens, one blanket fort story, on the private route. Nothing is public and nothing is unlocked.

| What | Where |
| --- | --- |
| Copy (sole source, byte for byte) | `lib/lesson/openingNight5/source/opening_night_5screen_canonical.json`, SHA-256 `99c77f4f2f030e595931bc4a0d2c07458d67e58b21bdd931c4182860143d77cf` (Leo e6501, taken in full), 264 keys `l5.*`, 3 questions (keys 2, 1, 0) |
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
2. `npx vitest run lib/lesson/openingNight5` (151 tests: lesson, geometry, copy contract; the exhaustive Screen 4 test takes about 45 s)
3. `node scripts/opening-night/build-copy.mjs --check` (copy contract matches the source JSON)
4. `npx vite dev --host 127.0.0.1 --port 5195 --strictPort`, then
   `node scripts/opening-night/gates.mjs --host 127.0.0.1:5195` (225 gates, about 40 minutes; evidence in `/tmp/on5-gates`:
   `summary.txt`, `summary.json`, `shots/<gate>/`). `--only a,b,prefix*` runs a subset. A worker's processes are
   stopped when the worker exits, so a preview that must outlive it runs in `orca terminal create --keep-open`.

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
the last line of `summary.txt`. Review 7580d5c regressions: the whole lesson again at 1024x640 (normal, reduced
motion, forced colors, both, forced dark), 1263x640 (normal, both, forced dark), the breakpoint edges 1225x640,
1226x640, 1264x640, 1024x763, 1024x764, 1280x681 and 1226x800; Screen 4's one diagnosis in every round
(`s4-diagnosis-<window>`: short, cutoff, switch off, extra clip faults, same-net moves, equivalent fixes, round 2
c7 to L+1 and L-6 to R-6, round 3 plus clip on plastic then flip); Screen 2's row blame (`s2-row-blame-<window>`:
flip, then L-6 to R-6, then c7 to c6 and c7 to f6); a feed hole pressed with no leg lifted, twice (`feed-fixed`);
one focus box in the short stacked window (`compact-focus-1024x640-<mode>`). Every audit also checks the stage mode
for the window, that the page never scrolls, and in short stacked windows takes a second `--dock` shot with the bench
scrolled to the dock. Each audit checks rendered hit sizes (44 px, switch 48 px), tile pitch, overlaps and
8 px clearance, page and rail overflow (Screen 3 with Engineering depth open included), forbidden content, unfilled
templates, accessible names (power feed holes with their wire), the Professor portrait, reduced-motion animations,
the hardware as drawn (feed tips on the board face, a clip on plastic clear of the copper, LED leg lengths, the
unlit dome), the friends clear of the crate and each other, and in forced colors a 7:1 stroke contrast for wires,
rails, legs and outlines against the canvas. Every live line read is checked for a repeated sentence. Screenshots
wait for images to decode and animations to finish. Review 2819465 regressions: the rail never overflows and no
text is under 13 px in a sweep of 10 widths by 26 heights, in normal, forced and forced dark palettes
(`rail-fit-<palette>`: Screen 2 Predict, Test with the feed line, all 16 Explain pairs, Screen 3 with depth open,
Screen 4, Screen 5 with a hint, solved skipped, unaided and practice with a best); Screen 5 says a changed open
Hint 2 once, after the hardware and cutoff lines (`s5-hint2-live-<window>`, `s5-hint2-live-A`: clips, switch, LED,
an unpowered rail lead, a rail short); Screen 4's done text and success line by every route
(`s4-done-text`); the short stacked bench brings the asked-about region into view without moving the page or
focus (`bench-scroll-<window>-<mode>` at 1024x640 and 1225x640, normal and reduced motion); Screen 1's close-up
line said again as a new node and the Inspect toggle clear of the board and pill (`s1-inspect-<window>-<mode>`).

Review c935d0c regressions: fault recovery on Screens 2, 4 and 5 (`recovery-s2-<window>`, `recovery-s4-<window>`,
`recovery-s5-D-<window>`, `recovery-s5-B-<window>` at 1280x640 and 1024x640: a rail short and an unprotected LED,
tripped then cut by the switch or a clip, and wired while already off; the warning, prompt, frame, honest status,
nothing asking for power or copper, the hazard cleared while off, Check 1 or 2 back once, and the suggested move
made with no cutoff); a held Inspect press, its pressed look and every frame of the change of view
(`inspect-press-<window>-<mode>`); zoom windows 640x320, 720x450 and 853x427 (`zoom-<window>`: one column, no
sideways scroll, targets 24 px or more, nothing over the status pill); non-text contrast (`contrast-normal`); the
sound toggle (`sound-toggle`); focus after a lit round and a new round, and Flip LED in view for round 3
(`round-focus-<window>`); keyboard focus kept whole in the scrolling bench and the more-below mark
(`focus-scroll-1024x640-<mode>`). Unit tests add random walks over Screens 2, 4 and 5 that make every suggested
move (switch on, clips to copper, flip) and require that none trips the cutoff.

Review 9837b40 regressions (217 gates in all): a wiring fault that is tripped, waiting behind the switch or a clip,
or one LED flip away, on Screens 2, 4 and 5 (`fault-s2-<window>`, `fault-s4-<window>`, `fault-s5-B-<window>`,
`fault-s5-C-<window>` at 1280x640, 1225x640, 1024x640, 1024x512, 1024x442, 960x542, 853x427 and 640x320, plus
forced colours: the warning whole in the window at the point of action, focus where it was and clear of the
banner, the line said once in the one polite region, nothing shown or said asking for power, copper or a flip,
then the suggested moves made to a lit beacon with no cutoff); the same runs under Chromium's own page zoom
(`realzoom-<percent>-<window>-<run>`: 125% at 1024x512 and 1024x442, 150% at 960x542 and 853x427, 175% at
731x366, 200% at 640x320); short windows (`short-window-<window>`); the scroll cue on the pane's bottom edge at
every scroll offset (`scroll-cue-<window>-<mode>`); focus rings on the dark entrance and the strip dashes
(`s1-focus-contrast-<window>`, `s1-focus-forced-dark`); Screen 3's fourth hotspot (`s3-hotspot-focus-keys`,
`-pointer`); column letters clear of the row frame (`col-labels-<window>`); an alternate lit Screen 2 repair
carried into Screen 3 (`s2-equivalent-into-s3`). Unit tests add whole-stack random walks: every key in
`instructionKeys` for every reachable board, and each suggested move made, with no cutoff.

Review e7bb0c6 regressions (225 gates in all): `font-size-<px>-1280x640` (browser font size 20, 24 and 32 px: one
column, the rail grown by the same factor, no sideways scroll, overlap or clipped card), `narrow-320x568`,
`s2-predict-fit-1024x620` and `-1226x634`, `copper-contrast`, `heading-focus`; the fault gates now expect the
fault paragraph, prompt and hints on Screens 4 and 5. Unit tests: Astra's three repros, every Screen 4 hazard
diagnosis in every round, Hint 1 and Hint 2 said once on each change, assisted kept after the fault clears, and the
whole-stack random walk with the checklist lines banned beside a fault and fault lines banned on a clear board.

## Decisions in the code

- **Fault guidance first on Screens 4 and 5 (review e7bb0c6; Astra e6497, Leo e6501):** while `wiringFault(board)`
  stands (tripped, waiting behind the switch or a clip, or one flip away) every slot is the fault's own. Screen 4:
  paragraph `l5.s2.test.textHazard` (not `textChanged`), with the prompt, line and frame as before. Screen 5:
  `s5EntryText` is `textHazard`, `s5Prompt` is `promptCutoff`, `promptBeforePower` or `promptBeforeFlip`, Hint 1 is
  `hint1Hazard`, Hint 2 is `hint2Short` (frame: Check 3) or `hint2Unprotected` (frame: Check 4). Show hint and More
  help say that hint and still latch assisted. An open hint whose text changed is said once after the hardware line
  and the warning; unchanged, never again. The moment the fault clears, the usual paragraph, prompt, observation
  and hints are back, with assisted kept.
- **Round 3 lit (Fable):** `round3Success` does not say the beacon lit, so the live line says the status
  (`l5.status.beaconLit`) ahead of it.
- **Browser font size (Neon):** type in the shell and the lesson is in px. The lesson reads the browser's default
  font size (`useFontScale`), and from 1.1 times sets `data-font-scaled` and `--on5-font-scale`: one column, and
  the rail and fault banner scaled by `zoom`, as page zoom would.
- **Under 640 px of window:** the stage keeps its 640 px layout and the bench scrolls sideways (holes 41 px, no
  overlay overlaps); the rail and the lesson grid reflow.
- **Copper strands** `#B5652F`: 3.6:1 on the locked clip plate, 4.1:1 on the open one.
- **Heading focus:** `#on5-heading:focus-visible` draws a teal outline (the shared rule removes it).

- **Flip hazard and the fault banner (review 9837b40; Astra e6396, Leo e6405):** `flipHazard(board)` is a board one
  LED flip from the cutoff; `wiringFault(board)` is `active` (tripped), `latent` (waiting behind the switch or a
  clip) or `flip`. Priority everywhere: tripped, waiting, one flip away, then the switch, the clips and the rest.
  - Screen 2's paragraph follows the board (`s2TextKey`: `textDone`, `textHazard`, `text` until the dark first fix,
    `textAfterFlip`, `textChanged`); `promptBeforeFlip` with `l5.s5.warnFlipUnprotected` come before the switch and
    the clips. A lit board other than the built beacon sets `s2.equivalent` and Screen 3 opens with
    `textFromEquivalent` on the standard beacon.
  - Screen 4: diagnosis `flipUnprotected` (frame: LED and resistor). Screen 5: the observation and live line say
    the flip warning and Hint 2 names Check 4.
  - The warning at the point of action: in one column an `aria-hidden`, press-proof banner (`.on5-fault`, sticky
    at the top, CSS only) repeats the rail's own line; in two columns the rail scrolls its own line into view
    (`data-fault-line`). Focus is never moved and the line is said once, by the one polite region.

- **Fault recovery (Astra e6288, Leo e6299):** `hazard(board)` is what the cutoff would say with the switch on and
  both clips on copper (`shorted`, `unprotected` or null); `latentHazard` is the same while nothing has tripped.
  `evaluate`, the status pill and scoring are unchanged, so a de-energized board never says Safety cutoff. No dealt
  board (Screen 2, the three rounds, layouts A to D) has a hazard. Priority everywhere: the tripped cutoff, then the
  waiting hazard, then the switch, the clips and the rest.
  - Screen 2: `promptCutoff` + `nudgeCutoff`, then `promptBeforePower` + `l5.s5.warnShortOff` or
    `warnUnprotectedOff`, then `promptSwitchOn` and the earlier order.
  - Screen 4: diagnoses `shortedOff` (frame: every hole and rail) and `unprotectedOff` (frame: LED and resistor),
    both with `textChanged` and `promptBeforePower`.
  - Screen 5: the observation line is `rejectShort` / `rejectUnprotected` when tripped, `warnShortOff` /
    `warnUnprotectedOff` when waiting, and is said on each dark change while the hazard stands, followed by a
    changed Hint 2 once. `earliestFailing` names Check 3 (short) or Check 4 (unprotected) before Check 1 and 2.

- **Grading is by netlist** (union-find over cells, rails, strips, clips, jumper, resistor, LED direction), never by
  comparison with a stored answer. Only `lit` solves; `unprotected` and `shorted` trip the safety cutoff.
- **Board:** `L+ L- | a-e | trench | f-j | R+ R-`, ten rows. a-e sit beside the left rails, f-j beside the right
  rails. Rails join strips only through a part. The power jumpers are fixed in the bottom-row rail holes.
- **Credit:** unaided +30 only for a first or fresh unseen layout with no hint and no skipped screen. A hinted layout
  stays assisted (+25) across reset and navigation. Session XP is the best single result, so retries never add.
  Practice and skipped runs pay 0.
- **Screen 2** locks everything but the switch and the LED flip until the dark first fix was seen under power.
- **Stage:** wide (880 x 560) from 1226 px window width (`WIDE_QUERY`), with the rail clamped
  `clamp(316px, 100vw - 910px, 352px)`; narrower windows stack the dock under the board. Tiles never render under
  44 px: a stacked window under 763 px tall keeps the stage at full size and scrolls the bench (`.on5-bench`)
  vertically, never the page (at 763 px the stage fits to the pixel and nothing scrolls); the scroll resets on each
  screen and view. In that scrolling bench what the rail asks about is brought into view (the framed region,
  Screen 3's next numbered checkpoint, on Screen 2 the LED flip and the switch until the dark first fix): the bench
  alone moves, by the least that shows it (none when it is already whole), at once with no animated scroll, and
  focus stays where it is.
- **Compact rail:** the shared shell compacts its cards only up to 680 px tall; the lesson repeats that compaction
  from 681 to 763 px at every width. A tighter block covers windows up to 1263 px wide and 800 px tall, and 681 to
  708 px tall at any width. Screen 2 Explain before the pick is the fullest rail and has its own blocks (every
  width up to 680 px tall, the narrow rail up to 800 px, and `data-s2-step="explain-open"` on the root for the
  last padding cuts). Lesson text never goes under 13 px and options stay 44 px. The shared shell's own 12.5 px
  depth-locked line under 681 px is untouched.
- **Also one column up to 1226 px wide when under 635 px tall** (Screen 2 Predict ran 5 to 15 px over its card
  there, Fable).
- **Under 1024 px of window width or 620 px of height** (a zoomed desktop window; lesson-local rule, review
  9837b40, Darren) the lesson is one column: the stacked stage takes the full width at its own height and the
  page scrolls. 1024x640 and larger keep two columns.
- **Scrolling bench:** keyboard focus inside the bench (`:focus-visible`) is never scrolled out by a frame change;
  round 3 brings Flip LED into view; while more lies below, the pane around the bench (`.sio-bench-pane[data-more]`, which does not scroll) shows a
  soft bottom edge, a dashed line in forced colours.
- **Dark entrance focus:** two-tone rings on the switch and Inspect (white outside, teal inside), 3:1 or more
  against the night, floor and crate. Strip dashes `#8A8271` (3.59:1). Screen 3's fourth hotspot moves focus to
  the heading; hotspots 1 to 3 do not. Column letters sit 2 units higher, clear of the row frame.
- **Focus:** a lit Screen 2 test or guided round, and a new round, move focus to the heading (the pressed part or
  footer button is locked at that moment).
- **Colours:** soft frame `#1787C6` and plus wire and rail `#C26B0A`, both 3.4:1 or more on the mat and board.
- **Sound toggle:** the label is the action ("Turn sound off"); no `aria-pressed`.
- **Inspect:** centred by layout (auto margins), never by transform, so the shared pressed transform moves it 2 px
  and a change of view has nothing to animate; pressed has its own fill and border (Highlight in forced colours).
- **Screen 1 close-up:** in the wide stage the Inspect toggle stands in the dock column under the status pill (a
  44 px button cannot clear the board in the 44-unit band above it when the stage draws under full size). Closing
  the close-up says the line again as a new node (`liveSeq`) when the text did not change.
- **Names and live lines** all come from the copy (keys `l5.canvas.*`, `l5.clip.*`, `l5.part.*`, `l5.led.*`,
  `l5.live.*`, `l5.s*.switchAria`). `changeLine(before, after)` builds the announcement from the board before and
  after a change: what moved, where it is now, and whether the beacon lit up, went dark or stayed dark. It never says
  whether the move was a fix. One thing is said once: a guided round's success line is said alone, a Screen 5
  partial repair is the hardware action alone (`l5.s5.neutralStillDark` is on screen only), a solve says lit once,
  and the status pill is never echoed.
- **One diagnosis** (`diagnose(board, good)`) reads the board's connections and feeds Screens 2 and 4; the order
  the learner took never matters. In order: switch off, lit, safety cutoff (unprotected, shorted), a clip on plastic
  (clip if copper alone would light it, otherwise open), row, LED (turning it around alone would light it), open.
  **Row is blamed only when** one jumper end sits in the powered minus rail, the other in a strip on the built side,
  and moving that strip end alone into the built row lights the beacon. A part is named only when the circuit says
  it is the one thing left.
- **Screen 2** (`s2Need`) uses it after the dark flip: switch off, safety cutoff, clip, row, otherwise the neutral
  `l5.s2.test.promptStillOpen` and `nudgeStillOpen`. With L-6 moved to R-6 the row is not blamed (no single strip
  end restores light) until the rail end is back. Once both repairs were tested the prompt is removed and lit is
  said once: `l5.s2.liveBothFixedLit` only when the board equals the built one (LED flipped back, nothing else
  moved), otherwise `l5.s2.liveEquivalentLit`.
- **Screen 4** (`s4Diagnosis`, `s4View`): Professor's text, the prompt, the framed region, the feedback line and
  the live line all come from that one diagnosis, in every round (`data-s4-diagnosis` on Professor's card):

  | Diagnosis | Text | Prompt | Frame | Line |
  | --- | --- | --- | --- | --- |
  | clean (the round's own fault is the one thing left) | the round's | the round's | the round's point | none |
  | switch | `l5.s4.textChanged` | `l5.s4.promptSwitchOn` | switch | `l5.s4.wrongSwitchOff` |
  | unprotected | `textChanged` | `l5.s2.test.promptCutoff` | LED | `l5.s4.wrongUnprotected` |
  | shorted | `textChanged` | `l5.s2.test.promptCutoff` | whole board with rails | `l5.s5.rejectShort` |
  | clip | `textChanged` | `l5.s2.test.promptClipCopper` | clip | `l5.s4.wrongClipPlastic` |
  | other | `textChanged` | `l5.s2.test.promptStillOpen` | none | `l5.s4.wrongOtherPart` |

  Clean is: round 1, the plus clip alone on plastic; round 2, `row`; round 3, `led`. The cutoff and still-open
  prompts are Screen 2's keys because the copy has no Screen 4 ones. This replaces the old rule that a round's own
  parts are never blamed: a round's guidance now stays only while its own fault is the one thing left, so round 3
  with the LED legs swapped by hand halfway, or round 1 with the minus clip on plastic, shows the neutral or clip
  line where 7580d5c showed none. Off the round's own path the clip prompt asks for every clip
  (`promptClipCopper`), so one or both clips on plastic read true.
  **A lit round** shows `l5.s4.textDone` and one success line (`s4SuccessKey`, Leo e6196 and e6200): round 2 says
  `round2Success` only when the resistor, the LED by leg and the jumper sit on the same nets as the built board (a
  slide along a strip or rail counts), otherwise `round2SuccessEquivalent`; round 3 says `round3Success` when the
  LED was turned by moving its legs (not flipped, leg nets differ from the round's start) or its legs sit on the
  built board's nets, otherwise `round3SuccessEquivalent`.
- **Check 3 takes in the rails:** its frame on Screens 3 and 4 runs from the left plus rail to the right minus rail
  over the parts' own rows (`checkZone(..., "row", true)`), matching the copy's rail wording; `earliestFailing` is
  unchanged.
- **Skipped and practice runs:** a layout solved in a skipped run stays in `seen` and never returns as a fresh
  beacon. A direct Screen 5 skip of an unsolved fresh layout gives it back as dealt. The hint credit is kept: a
  layout a hint was shown on stays assisted (+25) when it returns; only the hint text and level and any partial
  repair are dropped. With nothing unseen the lines are
  `skippedPriorSolvedExhausted` and (skipped practice beacon) `skippedRecapExhausted`. An unaided best comes
  before all of that, whatever is unseen: a direct skip says `skippedRecapMastered`, a solve after an earlier skip
  says `skippedPriorSolvedMastered`. The session best is hidden
  at zero. Practice lines follow this attempt's hints only (`attempt.hintLevel > 0`); the mastered strings appear
  only after +30. After +30 every deal is practice, from any layout.
- **Lifting a leg:** Enter or Space lifts, arrows travel, Enter or Space sets down, Escape puts back. A hole that
  already holds a leg or a power feed wire refuses a second one; the leg stays lifted. The refusal is one
  `l5.part.occupiedLive` line (hole and part once), said in the live region and shown as a feedback line in the
  rail (`data-bench-note`), never on the stage, until the next move. Each announcement is a new node (keyed by a
  counter), so the same refusal twice changes the live region twice and the rail line arrives again. A power feed
  hole pressed with no leg lifted says and shows `l5.part.powerFeedFixedLive` the same way, a new node each press.
- **Screen 5 Hint 2 for rows** outlines every hole a lead can sit in, both pairs of rails included, so a lead
  shorting the rails is inside it. While Hint 2 is open, a move that changes which check it names says the new
  hint text once in the live line, after the hardware line and any cutoff line; an unchanged hint is not said again.
- **Status pill and lock chip:** wide stage, the pill sits at the top of the dock and the holder and switch sit
  24 and 14 units lower, so Screen 3's first checkpoint stands clear under the pill. Stacked stage, the lock chip
  stands beside the pill, right of the minus feed wire (`DOCK.stacked.lock`), and checkpoint 1 sits 38 units lower.
- **Focus:** a focused target shows one focus box (the hit area's own outline is off; the drawn ring is the box).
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
  - **Round 1 has no equivalent success line** and needs none: it can only be lit by copper. Screen 2 and rounds
    2 and 3 have one.
  - The Student portrait keeps its `alt` (`l5.char.student`): it is the only use of that key and the contract test
    requires every key to be used. Say if it should be decorative and the key retired.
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
- A direct Screen 5 skip gives the layout back as dealt even after one fault was fixed on it (QA skip only). A
  returned hinted layout shows no sign that it is already assisted until the result.
- Under reduced motion a repeated refusal does not pulse again; the line is still a new node and is said again.
- Under reduced motion Professor's second step ends the check at once, so step 2's frame is never drawn; its caption is
  still said, with the done line and round 1's text.
- **Shared shell, not changed here:** rail type is set in px (shell and lesson alike), so a larger browser default
  font size does not enlarge it; browser zoom to 200% does and is gated with Chromium's real page zoom. The QA skip and close buttons are the
  shell's.
- **Simulated cutoff:** the safety cutoff clears by itself and the copy never says real AA cells have none (Fable,
  for Leo). Battery holder art: both leads leave beside the lower cell, which reads as one cell in circuit (Fable,
  art, before public use).
- **Accessibility leftovers (Neon P3):** SVG `<title>` nodes show as groups in the accessibility tree; locked
  controls keep a disabled Tab stop; Flip LED while an LED leg is lifted keeps that end lifted (announced truly).
- Touch, trackpad and other browser engines are untested. Real zoom is Chromium's own page zoom set as the
  profile default through `chrome://settings` in headless Chromium, not through the browser menu.
- **Shared limitations, not changed here (no shared edits):**
  - The shell header (title, chapter, Private QA preview, Next page, sound) is px and is not scaled by the browser
    font size; nor are the stage's own labels, status pill and Inspect, which scale with page zoom only.
  - The shell header overflows the page sideways at narrow widths: from 440 px with `?review=1` (131 px at 320 px),
    16 px at 320 px without it. The lesson's own grid does not overflow.
  - Shell badge text is 12 px and "Up next" 11 px, under the lesson's 13 px floor. The QA-only Next page is 36 px
    tall. Under WCAG text spacing the rail card scrolls with no scroll cue.

- The QA-only Next page skip is 36 px tall (shared shell, private route only). The status pill clears the nearest
  target by 7.7 px at its tightest, accepted by Darren.
