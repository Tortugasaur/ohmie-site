# Handoff: Opening Night (Section 1 lesson 5, item 644)

Worktree `/home/luigi/orca/workspaces/ohmie-site/fort-lesson-5`, branch `Tortugasaur/fort-lesson-5-opening-night`
(cut from Instant Loop `72a70a7`). Private route to build: `/qa/section1-l5`. No push, PR, deploy or shared files
(`app/globals.css`, registries, unlock) — lesson CSS must live in a lesson-local file imported by the component.

## State: scaffold only, superseded by Leo's contract

What is committed is a first-pass scaffold written before the teaching contract arrived. It typechecks; **no Vitest,
no component, no route and no Playwright run exists yet.** Its screen plan is wrong against the contract. Reuse the
parts listed below and rebuild the rest.

| File | Keep? |
| --- | --- |
| `lib/lesson/openingNight5/source/opening_night_5screen_canonical.json` | **Yes.** Sole copy, byte for byte, SHA-256 `6f29ff3373ceafff02559b6c99ad70ad9eee28022bd2faa9c674668716050f5c`, 181 keys `l5.*`, 3 questions (keys 2, 1, 0). |
| `source/opening_night_5screen_scaffold.json`, `contract.ts` | **Delete.** Placeholder wording, never approved. |
| `scripts/opening-night/build-copy.mjs` | Keep; set `COPY_FILE` to the canonical file, pin its SHA, emit `L5` / `L5_QUESTIONS`, drop the status flag. |
| `lib/lesson/openingNight5/lesson.ts` | Rewrite. Reusable as is: union-find `evaluate`, `dealAttempt` (seen / lastDealt / practice), hint latch, skip, restart, `learningMeasures`. |
| `lib/lesson/openingNight5/geometry.ts` | Rewrite for the full breadboard; keep the box helpers and the 44 px / no-overlap approach. |

Contract and mastery rules: `/home/luigi/.orca/agy-sessions/34361306207018fc0a240e5b044d6739/brain/97a93599-d5ee-4a9e-a2a4-6d8b908c3fb4/scratch/l5_handoff_collin.txt`
(read it first; also `l4_handoff_collin.txt` for the breadboard the learner already knows). Coordinator brief:
`msg_7bac8c29e497`. Pattern to mirror file for file: `lib/lesson/instantLoop5/*`, `components/lesson/instantLoop5/*`,
`scripts/instant-loop/{build-copy,gates}.mjs`, `app/qa/instant-loop/page.tsx`. The five screens have the same shape as
Instant Loop (Explore, Discover with Predict / Why / Test / Explain, Model, Guided, Check), so its rail, focus, step
button, 16-pair feedback and Screen 5 result code port almost line for line.

## Screens the contract requires

1. **S1 Explore.** Two gates, either order: switch confirmed on (beacon stays dark) AND board inspected (close-up).
   Chips `chipSwitch*`, `chipInspect*`. Continue never opens on one of them.
2. **S2 Discover.** Board with a reversed LED and an off-row jumper. Predict then Why, each committed by its explicit
   button (arrow keys only move the pick). Test under power: flip the LED first (must be seen dark with the switch on),
   keep that fix, move the jumper (lit). Then all 16 feedback pairs, one reconcile pick (either choice), and only then
   the wrap-up and Engineering depth.
3. **S3 Model.** Four checkpoints in order on the same beacon: switch, bare copper, shared strips, LED and resistor.
   Hotspots or the `stepBtn`; out-of-order presses do nothing.
4. **S4 Guided.** Professor's worked check first (cannot be rushed, static steps under reduced motion), then three
   single-fault rounds in order: clip on plastic, wrong row, reversed LED. Each must end lit, protected, switch on.
   Lines for switch off, cutoff, and disturbing a correct part.
5. **S5 Check.** Neutral until a hint. Four layouts (resistor from + rail to row b, LED long leg row b, short leg row
   b+2, return jumper row b+2 to − rail):
   - left rails, rows 6–8: plus clip on plastic + LED reversed
   - right rails, rows 3–5: return jumper in row 6 instead of 5 + LED reversed
   - left rails, rows 2–4: minus clip on plastic + LED short leg in f4 instead of e4
   - right rails, rows 7–9: resistor leg in row 6 instead of 7 + LED reversed

   Either repair order. Hint 1 is the checklist; hint 2 names only the earliest failing check (switch, insulation, row,
   LED). Then fort relit (`fortRelitLive`) and the two-lamp tease (`nextMystery`).

## Model decisions already made (carry over)

- **Grade by netlist, never by comparing with a stored answer.** Nodes: battery +, battery −, both rails, twenty
  five-hole strips (rows 1–10, a–e and f–j). Edges: switch, each clip only when it grips copper, jumpers, resistor.
  The LED conducts long leg to short leg. Results: `lit`, `off`, `open`, `reversed`, `bypassed` (both LED legs on one
  strip, dark), `unprotected` (LED reaches both rails with the resistor missing or both its legs on one strip:
  `rejectUnprotected`, status `cutoffTripped`), `shorted` (+ and − joined by metal: `rejectShort`). Only `lit` solves.
  The scaffold's `evaluate` already separates these with one union-find pass with the resistor and one without.
- **Movable ends must reach every hole**, or the blocked cases (bypass, short, partial and undone fixes) cannot be
  tested: switch, two clips (copper / plastic), each jumper end, each resistor leg, each LED leg, LED flip. Pick an end,
  then pick a hole; the holes are one grid with arrow-key navigation (the contract allows grid nav in place of 44 px
  holes). Clips, switch, LED flip and hints stay 44 px.
- **Credit:** unaided +30 only for a first or fresh unseen layout, lit, no hint, no skipped screen. Hints latch
  `assisted` (+25) through restart, skip and navigation. `seen` survives Replay from start; once all four have appeared,
  or after unaided mastery, deals are practice. QA skip pays 0 and gives the layout back.
- **Hardware rule:** holder shows `AA` and `+` / `−` only. Do not reuse Instant Loop's `AAHolder` (it prints
  `AA 1.5 V`); redraw it with `l5.canvas.*`. Resistor has neutral bands, no value. No meter, numbers or schematic.
- **Assets:** Student and Professor Ohmie PNGs in `public/lesson/instant-loop/` only. Friends are not an approved
  asset; the scaffold planned abstract lantern lights on the path. Darren's visual guidance has not arrived.

## Still to do, in order

1. Repoint the copy build, regenerate `contract.ts`, delete the scaffold JSON.
2. Rewrite `lesson.ts` and `lesson.test.ts`: every "must never earn credit" line in §2 of Leo's handoff is one test.
3. `geometry.ts` + test (44 px, no overlap, all four layouts and both rail sides).
4. Component, lesson-local CSS, `app/qa/section1-l5/page.tsx` (copy the Instant Loop page; preview builds only).
5. `scripts/opening-night/gates.mjs` from the Instant Loop gates: 1280x640 in normal, reduced, forced and both, real
   clicks, hit sizes and overlaps, keyboard-only run, no storage writes. Run the dev server on its own port
   (`npx vite dev --port 5195 --strictPort`); `node_modules` is already installed in this worktree only.
6. `npm run typecheck`, `npx vitest run lib/lesson/openingNight5`, gates green, then report the commit for review.

## Open questions for the coordinator

- Which side of the trench "left rails / right rails" places the parts on: assumed a–e for left, f–j for right.
- Whether a hinted learner may still earn unaided on a later fresh layout (assumed yes, as in Instant Loop and as
  `solvedAssisted` says).
- PostHog learning measures are not wired (shared `lib/analytics` is out of scope here; needed before public unlock).
