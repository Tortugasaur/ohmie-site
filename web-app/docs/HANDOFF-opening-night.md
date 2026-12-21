# Handoff: Opening Night (Section 1 lesson 5, item 644)

Worktree `/home/luigi/orca/workspaces/ohmie-site/fort-lesson-5`, branch `Tortugasaur/fort-lesson-5-opening-night`
(cut from Instant Loop `72a70a7`). Private route: `/qa/section1-l5` (`?review=1` adds the QA Next page skip). Local
commits only: no push, PR, deploy, shared registry, `app/globals.css` or unlock.

## State: playable, all gates green

Five screens, one blanket fort story, on the private route. Nothing is public and nothing is unlocked.

| What | Where |
| --- | --- |
| Copy (sole source, byte for byte) | `lib/lesson/openingNight5/source/opening_night_5screen_canonical.json`, SHA-256 `8886080f12d3848140caa15e956fa53ef6b1fcbbe930182931a8316354a1ceb0`, 236 keys `l5.*`, 3 questions (keys 2, 1, 0) |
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
2. `npx vitest run lib/lesson/openingNight5` (86 tests: lesson, geometry, copy contract)
3. `npx vite dev --port 5195 --strictPort`, then `node scripts/opening-night/gates.mjs` (28 gates; evidence in
   `/tmp/on5-gates`: `summary.txt`, `summary.json`, `shots/<gate>/`). `--only a,b,prefix*` runs a subset.

Gates: the whole lesson at 1280x640 (normal, reduced motion, forced colors, both), stacked 1024x768 (normal, both),
1280x800 and 1440x900; all four Screen 5 layouts in both repair orders at 1280x640 and 1024x768; credit, hints, QA
skip; a keyboard-only run. Each audit checks rendered hit sizes (44 px, switch 48 px), tile pitch, overlaps and 8 px
clearance, page and rail overflow, forbidden content, unfilled templates, accessible names, the Professor portrait
and reduced-motion animations.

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
  whether the move was a fix. The cutoff status and the screen's own line follow it.
- **Lifting a leg:** Enter or Space lifts, arrows travel, Enter or Space sets down, Escape puts back. A hole that
  already holds a leg or a power jumper refuses a second one and says so; the leg stays lifted.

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
  - `l5.runner.nextLockedAria` is the accessible name of the Coming soon button; its visible text stays
    `l5.runner.nextComingSoon`, so the name and the visible label differ.
  - `l5.canvas.bareCopper` and `l5.canvas.plasticJacket` are now hover titles on the clip drawing; the clip's name is
    `l5.clip.stateCopper` / `stateJacket`.
  - The power jumpers' two rail holes have no part name in the copy: they are named by place only.
  - A clip moved to copper on a still-dark board says "The beacon is dark."; a leg or the LED says "The beacon
    remains dark." (that is the copy's own wording per key).
- **Not built:** drag for clips and leads (never required by the design; click and keyboard cover every move). The
  600 to 900 ms stillness beat after the dark first fix is a CSS delay on the nudge line only; the live region
  announces at once.
- **Out of scope here, needed before public unlock:** PostHog learning measures (`lib/analytics` is shared).
  `learningMeasures(state)` in `lesson.ts` already computes them.
- No screen-reader pass with real assistive technology has been done; names and live text are checked by gates only.
