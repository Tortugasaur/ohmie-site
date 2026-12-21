// Run rules shared by the desktop preview benches (Instant Loop, Inside Copper & Insulation, and the breadboard
// lessons). From Astra's independent review (2026-12-20, Collin msg_cb01c43e9238):
// - The "Next page" review skip exists only on the private QA route in a preview build, never on a learner route.
// - A completion is recorded only after the lesson's check was actually passed in this run, never after a skip.
// - A solved check freezes its bench, so no later edit can leave success text or an enabled Continue behind.
// - During an unaided check that is unsolved and unassisted, Engineering depth shows neutral readings only: a schematic
//   gap mark or an infinite loop resistance points at the fault, so those count as help.
// Pure, pinned by lessonGates.test.ts.

/** Whether the "Next page" review skip may show. Only the private QA route in a preview build, with ?review=1. */
export function reviewSkipAllowed(input: { qa: boolean; previewBuild: boolean; reviewParam: string | null }): boolean {
  return input.qa && input.previewBuild && input.reviewParam === "1";
}

/** A completion needs the lesson's check passed in this run, with no card skipped by the review button. */
export function mayRecordCompletion(input: { checkPassed: boolean; skipped: boolean }): boolean {
  return input.checkPassed && !input.skipped;
}

/** A solved attempt keeps the bench as solved: further edits are ignored until a fresh deal or the next card. */
export function benchFrozen(attempt: { solved: boolean } | null | undefined): boolean {
  return Boolean(attempt?.solved);
}

/**
 * Engineering depth shows neutral readings (no schematic gap marks, no loop resistance) while an unaided check is
 * running, unsolved and unassisted. After Help or the solve it shows everything again.
 */
export function engineeringNeutral(input: {
  unaidedActive: boolean;
  attempt: { solved: boolean; assisted: boolean } | null | undefined;
}): boolean {
  const { unaidedActive, attempt } = input;
  return unaidedActive && Boolean(attempt) && !attempt!.solved && !attempt!.assisted;
}
