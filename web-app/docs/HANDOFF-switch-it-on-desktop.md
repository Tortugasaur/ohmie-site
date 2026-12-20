# HAND-OFF: desktop guest lesson "Switch it on" + Home/Courses readiness gating (items 558, 563, 564)

Branch `Tortugasaur/web-guest-lesson-desktop`, worktree `~/orca/workspaces/ohmie-site/sevengill`. Local only: no push,
deploy, DNS, production, marketing or iOS changes. Written 2026-12-20 at the context checkpoint.

## State

1. `b5ebcaa` carries the main checkout's uncommitted web-app work (Dec 13) as-is; `~/Developer/ohmie-site` is untouched.
2. Readiness gating and the Home / Courses split are DONE (item 563), tests 146/146, tsc clean.
3. "Switch it on" model, geometry, cards and goals are DONE and tested (`lib/lesson/switchItOn/`). The bench VIEW is NOT
   built: `components/lesson/switchItOn/SwitchItOnLesson.tsx` is a placeholder, and `electronics:0` is deliberately absent
   from `lib/readiness/webReadiness.ts`, so Home shows the lesson as Coming soon. Re-add `"electronics:0": "preview"` only
   when the view passes its checks (coordinator: enable after checks and review).
4. No browser screenshots taken yet. Route smoke check: all main routes return 200 with no build errors.

Dev preview (Tailscale only): `systemctl --user status ohmie-webapp-dev-sevengill` serves this worktree on
`http://training-pc.tailf7435c.ts.net:5173/` (bound 100.92.54.71:5173, vite live reload). Curriculum symlinks:
`node web-app/scripts/link-dev-curriculum.mjs` (gitignored `public/curriculum`, `public/brand`, `public/labs`).

## What exists (read these first)

- `lib/readiness/webReadiness.ts`: the single readiness source, stable ids, default unavailable. Statuses `ready` and
  `preview` (preview opens only in dev or `NEXT_PUBLIC_WEB_PREVIEW_CONTENT=true`). Open now: course `electronics` only.
- `lib/curriculum/engines.ts`: `isLessonPlayableOnWeb` = readiness AND renderable (`isLessonRenderableOnWeb` keeps the old
  logic plus bespoke lessons). Every route, roadmap node, next, resume, guest and try path reads it.
  `components/lesson/LessonExperience.tsx` is the last gate before any runner. Roadmap nodes for closed lessons are
  `aria-disabled` "Coming soon" buttons (the old iOS handoff modal is now unreachable dead code in CourseRoadmap).
  Closed courses: `/course/<id>` shows `ComingSoonPanel`; closed labs: hub button disabled, `/labs/<id>` Coming soon.
- Routes: Home `/` (Chapter 1 entry, course and lab previews, disabled breadboard card); Courses `/courses`;
  `/home` redirects to `/`. Nav `aria-current` in `components/shell/DesktopShell.tsx`.
- `lib/lesson/switchItOn/circuit.ts`: series loop (switch, variable push 0..1 in 5% steps, six clips, layouts a/b
  mirrored), idealized readouts (3.0 V x push, lamp 12 ohm, I = V/R, lamp V = I x R, loop ohm infinite when open),
  fault setups (Card 6 guided: return clip `lampOut` off; Card 7: layout b, push 0, `lampIn` off), Leo's 3-variant
  replay pool (never repeats), `statusPill` (names the loop only while teaching), `describeChange` (aria-live lines).
- `lib/lesson/switchItOn/geometry.ts`: viewBox 1000x620 coordinates, leads, clip posts, loose-tip pull-back, electron
  path (− around to +), `traceFromPlus` for the guided dashed trace.
- `lib/lesson/switchItOn/script.ts`: Leo's 8 cards verbatim (strings marked "web copy, not Leo's" need his pass),
  `UNAIDED_CHECK_COPY` (Leo's 2026-12-20 revision), copy budgets pinned by `script.test.ts`.
- `lib/lesson/switchItOn/goals.ts`: per-card success rules from Leo's section 4.
- `app/globals.css` (end): `.sio-*` tokens, Rubik @font-face (`public/fonts/rubik`, OFL from the iOS app), buttons,
  focus ring, reduced motion. SFX files to use (in `/curriculum/sounds`): switch `ff_mode.wav`, clip on `ff_fix.wav`,
  clip off `ff_open.wav`, battery check `ff_look.wav`, switch on but dark `ff_probe_dead.wav`, fault fixed
  `ff_found.wav`, right/wrong `answer_right.wav`/`answer_wrong.wav`, finish `playSfx("complete")`.

## Next steps, in order

1. Build `CircuitBench.tsx` (SVG: battery holder with vertical "Battery push" slider as `role="slider"`, knife switch,
   fort lamp with Off / Dim glow / Bright badge and rays, three leads with clips, electron cutaway animated by rAF
   refs, schematic overlay and readouts in Engineering depth, guided dashed trace) and replace the placeholder
   `SwitchItOnLesson.tsx` with the runner (56px top chrome, 8-segment progress, `Core | Engineering depth`, sound,
   review-only `Next page` behind `?review=1` in preview builds; right rail card; completion recording copied from
   `LessonRunner` handleStepAdvance: guestPreviewStore / progress.completeLesson / logWebLessonSession).
2. Implement Card 7 and replay per `UNAIDED_CHECK_COPY`: neutral lines only, `Show hint` marks the attempt assisted
   (sticky through resets and navigation within the attempt), hints only when their condition holds, assisted solve
   shows `solvedAssisted` + `Replay fresh fault (unaided)`, only a fresh unassisted solve counts as unaided mastery.
   Replay prompt text must match the randomized state. Gap: Leo has no string for "both faults still open" yet.
3. Recap "Continue: Inside the wire" must be gated on `isLessonOpenOnWeb("electronics", 2)` (closed now: disabled
   Coming soon); guests still get the sign-up CTA (D-1874).
4. Browser verification (screenshots to `~/Developer/ohmie-decks/assets/switch-it-on/`, links via
   `http://training-pc.tailf7435c.ts.net:8791/`): 1440x900, 1280x800, 1024x768 with zero page scroll (relax pane
   minimums at 1024), states: open, closed lit, Card 6 unfixed and fixed, Card 7 unfixed, assisted and fixed,
   Engineering depth, reduced motion, recap/replay; keyboard-only completion; Home/Courses nav, disabled and ready
   cases, direct URLs (`/learn/2`, `/course/robotics`, `/labs/pcb-explorer`). Then add `electronics:0: "preview"`.
5. Item 564 next lessons in order: Inside the wire (2), then Conductors & insulators (3), from Leo's final specs at
   `~/Developer/ohmie-decks/ch1-next2-desktop-specs.html` (served on :8791) with the coordinator overrides: detached
   virtual wire samples only, no live tools, cord repair, shock or safety claims, neutral unaided checks with
   assisted Help, L3 variant C must not pass at 0% push in either edit order. Keep 23 disabled, no 45 remap; check
   branch `abfe825ec3ce9697fa84f3140743b1bd24bb22a5` read-only before section 3.

## Design rules to keep (Darren, item 558, with coordinator corrections)

Locked 100dvh split (bench left ~60-64%, card rail 380-440px, stacked below 960px, max 1360px, 24px padding). Bench
card 22px radius, mat `#F3EFE6`, faint grid, flat. Card `#FFFFFF`, 16px radius, `#E5E2DA` border. Primary CTA
`#1677A8` / edge `#105A80` with white text (4.95:1; `#1B86BD` fails at 4.05:1); completion CTA `#58CC02` with
`#3C3C3C` text. Electrons `#2EA8E6` with dark minus; copper `#C8763E`; supply insulation `#D94A38`, return `#3D434C`.
Never color alone: switch angle, gap, glow rays and text badges carry state. Label values idealized and show supply
voltage separately from lamp voltage. Focus ring uses `#1677A8` (the spec's `#2EA8E6` is 2.67:1, below 3:1).
Deviations already chosen: state pill reports only switch and lamp during fault finding (Darren's
"Loop still open" would give the fault away); no distinct Student/Professor Ohmie art exists, so the strip uses
`OhmieAvatar` moods with name labels; continuity highlight off during unaided checks.
