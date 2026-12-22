// Inside the Wire, five screens (private desktop Section 1 lesson 2, item 641): the pure lesson model behind
// /qa/section1-l2. One blanket fort story, carried on from Instant Loop: the fort lamp needs a safe extension wire.
//
//   S1 Explore   the extension clip grips the plastic jacket and the lamp is dark; move it to the bare copper tip with
//                the switch on (no quiz, free exploration after)
//   S2 Discover  four everyday samples across the gap: Predict, Why? (both unscored, uncertainty allowed, explicit
//                commit buttons), Test (each sample seen with the switch on), Explain (one reconcile pick)
//   S3 Model     the same wire magnified: inspect the copper core and the plastic jacket, and flip the switch off and on
//   S4 Guided    Professor Ohmie's two-step wire check (end-to-end metal path, then the outer jacket probe), then the
//                learner does both tests on Student Ohmie's wire, in either order: the lamp lit through both bare
//                ends, and the learner's own cover probe on the jacket. Professor's demo probe earns nothing.
//   S5 Check     four cables (Wire A-D), no cues: test them, connect the safe insulated wire by both bare ends with
//                the switch on, probe its cover, and confirm with Check fort extension. Exploring is free; only a
//                rejected Check fort extension counts against the attempt. +30 XP needs an unseen set passed on its
//                first Check with no hint and no skip; a pass after a rejected Check is a +25 XP recovery. Two opt-in
//                hint levels; assisted, recovered, practice and skipped runs never count as unaided mastery.
//
// One series loop throughout: two AA cells, plus-side wire, bulb, switch, and a gap on the minus side bridged by a
// wire or a sample between two clips. The cover check probe is a separate small tester with its own AA cell, its own
// indicator lamp and two tips pressed on the middle surface of the wire: its lamp lights only when both tips touch
// exposed metal, whatever the fort lamp switch and the end clips are doing. This is a simplified simulation: the
// tester reads only the short surface patch between its tips, with the fort lamp switch on or off (both electronics
// reviewers accepted the shared-copper behaviour; the copy notes that real continuity checks are done powered off). No voltage teaching, no calculations, no meters, no schematic symbols.
//
// Every rule Leo listed as "must never earn credit" is enforced here, in `step`, and pinned by lesson.test.ts. `step`
// is pure: the same state, action and random source always give the same next state, so two actions in one tick apply
// in order. All learner-facing words come from the generated copy contract.

import { L2, L2_QUESTIONS, type L2Key } from "./contract";

export const SCREENS = ["s1", "s2", "s3", "s4", "s5"] as const;
export type ScreenId = (typeof SCREENS)[number];

// ── Bench parts ───────────────────────────────────────────────────────────────

/** The two clips at the gap: `left` comes from battery minus, `right` from the switch and bulb. */
export const CLIP_IDS = ["left", "right"] as const;
export type ClipId = (typeof CLIP_IDS)[number];
/** Where a clip grips the wire: its own end tip, or the outer cover a little further in. `open`: not on the wire at
 * all (Screen 5 only: every cable goes into the gap with both clips off). */
export type ClipPos = "tip" | "jacket" | "open";

/** Screen 5 cables. valid: copper core, intact jacket, two bare tips (the only safe extension). bare: copper with no
 * jacket at all (lights the lamp, fails the cover probe). unstrippedLeft / unstrippedRight: the jacket still covers
 * that tip. nonmetal: looks insulated, but the core is not metal. */
export const CABLE_KINDS = ["valid", "bare", "unstrippedLeft", "unstrippedRight", "nonmetal"] as const;
export type CableKind = (typeof CABLE_KINDS)[number];

/** Does a clip at this position on this side touch metal that runs through the cable? */
export function clipTouchesMetal(kind: CableKind, clip: ClipId, pos: ClipPos): boolean {
  if (pos === "open") return false;
  switch (kind) {
    case "bare":
      return pos === "tip";
    case "valid":
      return pos === "tip";
    case "unstrippedLeft":
      return clip === "right" && pos === "tip";
    case "unstrippedRight":
      return clip === "left" && pos === "tip";
    case "nonmetal":
      return false;
  }
}
/** Current passes from one clip to the other through this cable. */
export const cableConducts = (kind: CableKind, left: ClipPos, right: ClipPos): boolean => clipTouchesMetal(kind, "left", left) && clipTouchesMetal(kind, "right", right);
/** The cable has an outer jacket a clip can grip (the bare wire has none, so its clips are on a tip or off). */
export const cableHasJacket = (kind: CableKind): boolean => kind !== "bare";
/** The cover probe lights only where the middle of the cable is exposed metal. */
export const coverExposed = (kind: CableKind): boolean => kind === "bare";
export const isSafeExtension = (kind: CableKind): boolean => kind === "valid";

/** Screen 2's everyday samples. */
export const SAMPLE_IDS = ["foil", "clip", "wood", "rubber"] as const;
export type SampleId = (typeof SAMPLE_IDS)[number];
export const SAMPLE_CONDUCTS: Record<SampleId, boolean> = { foil: true, clip: true, wood: false, rubber: false };

export const LAYERS = ["copper", "jacket"] as const;
export type Layer = (typeof LAYERS)[number];

/** Screen 5 cable sets: four cables each, exactly one safe extension. Across the three sets the safe wire, the bare
 * wire and the non-metal cable each change slot, and the unstripped tip changes end. */
export const VARIANT_IDS = ["set1", "set2", "set3"] as const;
export type VariantId = (typeof VARIANT_IDS)[number];
export const VARIANTS: Record<VariantId, readonly CableKind[]> = {
  set1: ["bare", "valid", "nonmetal", "unstrippedLeft"],
  set2: ["unstrippedRight", "nonmetal", "bare", "valid"],
  set3: ["valid", "bare", "unstrippedRight", "nonmetal"],
};
export const RACK_SIZE = 4;

export const UNAIDED_XP = 30;
export const ASSISTED_XP = 25;

export const WIRE_LABELS: readonly string[] = [L2["l2.s5.wireLabelA"], L2["l2.s5.wireLabelB"], L2["l2.s5.wireLabelC"], L2["l2.s5.wireLabelD"]];
export const SAMPLE_NAMES: Record<SampleId, string> = {
  foil: L2["l2.s2.sampleFoil"],
  clip: L2["l2.s2.sampleClip"],
  wood: L2["l2.s2.sampleWood"],
  rubber: L2["l2.s2.sampleRubber"],
};
export const MODE_NAMES: Record<ScreenId, string> = {
  s1: L2["l2.mode.explore"],
  s2: L2["l2.mode.discover"],
  s3: L2["l2.mode.model"],
  s4: L2["l2.mode.guided"],
  s5: L2["l2.mode.check"],
};

const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? `{${key}}`);

// ── State ─────────────────────────────────────────────────────────────────────

export interface Bench {
  switchClosed: boolean;
  left: ClipPos;
  right: ClipPos;
}

export interface S1 {
  /** The lamp lit at least once from the learner's clip on the bare copper tip with the switch on. Never cleared. */
  sawLit: boolean;
}

export type S2Step = "predict" | "why" | "test" | "explain";

export interface S2 {
  step: S2Step;
  predict: number | null;
  why: number | null;
  /** The sample clipped across the gap. */
  sample: SampleId | null;
  /** Samples seen across the gap with the switch on. Never cleared. */
  tested: SampleId[];
  /** First and only reconcile pick. */
  reconcile: number | null;
}

export interface S3 {
  /** The layer in the magnifier. */
  view: Layer | null;
  inspected: Layer[];
  /** The learner's own toggle turned the switch off / on (the state the screen opened in does not count). */
  sawOff: boolean;
  sawOn: boolean;
}

export interface S4 {
  /** Professor's worked check: 0 not started, 1 end-to-end metal path, 2 outer jacket probe. */
  demoStep: 0 | 1 | 2;
  /** Started with static steps (reduced motion): press 2 shows step 2 (the cover probe and its result) and holds it;
   * press 3 hands the bench over. Nothing waits on a timer. */
  instant: boolean;
  /** The worked check has finished. The repair opens only now, however fast the learner presses. */
  demoDone: boolean;
  /** The learner's own cover probe on Student Ohmie's wire during the repair (Professor's demo probe never sets it). */
  probed: boolean;
  /** The learner changed something other than moving the right clip onto bare copper. */
  detour: boolean;
  done: boolean;
}

/** first: the session's first independent cable set. fresh: a later set not seen yet. practice: unaided mastery is
 * already earned, or every set already appeared this session, so this set can never certify. */
export type AttemptKind = "first" | "fresh" | "practice";
/** unaided: an unseen set passed on its first Check fort extension, no hint, no skip. recovered: no hint, but at least
 * one Check was rejected first. assisted: a hint was shown. */
export type Outcome = "unaided" | "recovered" | "assisted" | "practice" | "skipped";
export type Best = "unaided" | "assisted" | "recovered" | null;
export type ProbeResult = "dark" | "lit";
/** What the last Check fort extension press found. coverUntested: the lamp is lit but this wire's cover is unprobed
 * (the same answer for the insulated wire and the bare wire, so an early Check never says which one is safe). */
export type CheckFeedback = "none" | "dark" | "bareUnsafe" | "coverUntested";

export interface Attempt {
  id: number;
  variant: VariantId;
  kind: AttemptKind;
  /** Dealt in place from the solved screen (Try a fresh cable set / Practice another cable set). */
  viaDeal: boolean;
  /** Show hint was pressed at least once. Never cleared: not by a restart, a skip or anything else. */
  assisted: boolean;
  hintLevel: 0 | 1 | 2;
  /** A cable of this set has been in the gap. Never cleared. A set explored and then left unsolved by a skip never
   * comes back as an unseen set (unless a hint or a rejected Check already caps it at +25 XP). */
  explored: boolean;
  /** Rack slot of the cable lying in the gap. */
  selected: number | null;
  /** Cover probe reading for the cable in the gap, taken since it was put there. Changing the wire clears it. */
  probe: ProbeResult | null;
  feedback: CheckFeedback;
  /** Check fort extension presses that did not pass. Any one of them caps this attempt at the +25 XP recovery. Never
   * cleared: not by a wire change, a restart, a skip or anything else. */
  rejects: number;
  solved: boolean;
}

export interface RunResult {
  outcome: Outcome;
  xp: number;
  kind: AttemptKind;
}

export interface Lesson {
  screen: ScreenId;
  bench: Bench;
  s1: S1;
  s2: S2;
  s3: S3;
  s4: S4;
  attempt: Attempt | null;
  /** Result of the solved attempt on screen, or the skipped recap. */
  result: RunResult | null;
  /** QA Next page was used somewhere in this run: the run earns no XP. */
  skipped: boolean;
  /** Cable sets dealt as a first or fresh attempt this session, skipped runs included: a set that has been on the
   * bench is never dealt as unseen again. Kept across Replay from start. */
  seen: VariantId[];
  lastDealt: VariantId | null;
  deals: number;
  /** Best result this session (never lowered, never raised by practice or a skipped run). Kept across restart. */
  best: Best;
  /** Polite live-region text for the latest change. */
  live: string;
}

export type Action =
  | { type: "toggleSwitch" }
  /** Move a clip. With `to`, the clip goes there (nothing happens if it is there already); without, it changes place. */
  | { type: "moveClip"; clip: ClipId; to?: ClipPos }
  /** Screen 2: clip a sample across the gap. */
  | { type: "placeSample"; sample: SampleId }
  | { type: "pickPredict"; index: number }
  | { type: "pickWhy"; index: number }
  /** The rail's explicit step button on Screen 2: Next (Predict), Test the samples (Why?), Next (Test). */
  | { type: "advance" }
  | { type: "reconcile"; index: number }
  /** Screen 3: put a layer in the magnifier. */
  | { type: "inspect"; layer: Layer }
  /** Watch Professor check. `instant` (reduced motion): static steps, one press each. Otherwise the press only starts
   * the check; step 2 and its end arrive by themselves. */
  | { type: "profCheck"; instant?: boolean }
  | { type: "profCheckAuto" }
  | { type: "profCheckDone" }
  /** The cover check probe (Screen 4 repair, Screen 5). */
  | { type: "probe" }
  /** Screen 5: lay a rack cable in the gap. */
  | { type: "selectWire"; slot: number }
  /** Screen 5: Check fort extension. */
  | { type: "check" }
  | { type: "hint" }
  | { type: "deal" }
  | { type: "continue" }
  | { type: "skip" }
  | { type: "restart" };

const FRESH_S2: S2 = { step: "predict", predict: null, why: null, sample: null, tested: [], reconcile: null };
const FRESH_S3: S3 = { view: null, inspected: [], sawOff: false, sawOn: false };
const FRESH_S4: S4 = { demoStep: 0, instant: false, demoDone: false, probed: false, detour: false, done: false };

export function startLesson(): Lesson {
  return {
    screen: "s1",
    // Student Ohmie's extension clip (the right one) grips the plastic jacket. The switch is on and the lamp is dark.
    bench: { switchClosed: true, left: "tip", right: "jacket" },
    s1: { sawLit: false },
    s2: FRESH_S2,
    s3: FRESH_S3,
    s4: FRESH_S4,
    attempt: null,
    result: null,
    skipped: false,
    seen: [],
    lastDealt: null,
    deals: 0,
    best: null,
    live: "",
  };
}

// ── Circuit ───────────────────────────────────────────────────────────────────

/** The cable lying in the gap on this screen (Screen 2 uses a sample instead; Screens 1, 3 and 4 use the fort wire). */
export function cableInGap(state: Lesson): CableKind | null {
  if (state.screen === "s2") return null;
  if (state.screen !== "s5") return "valid";
  const a = state.attempt;
  return a && a.selected !== null ? VARIANTS[a.variant][a.selected] : null;
}

/** Is the lamp lit? */
export function isLit(state: Lesson): boolean {
  const { bench } = state;
  if (!bench.switchClosed) return false;
  if (state.screen === "s2") return state.s2.sample !== null && SAMPLE_CONDUCTS[state.s2.sample];
  const cable = cableInGap(state);
  return cable !== null && cableConducts(cable, bench.left, bench.right);
}

// ── Gates ─────────────────────────────────────────────────────────────────────

export const s2TestDone = (s2: S2): boolean => SAMPLE_IDS.every((id) => s2.tested.includes(id));
/** Screen 2 Explain: the one reconcile pick is made, whichever option (Professor Ohmie and Engineering depth open). */
export const s2Reconciled = (s2: S2): boolean => s2.step === "explain" && s2.reconcile !== null;
export const s3LayersDone = (s3: S3): boolean => LAYERS.every((layer) => s3.inspected.includes(layer));
export const s3SwitchDone = (s3: S3): boolean => s3.sawOff && s3.sawOn;
export const s3Done = (s3: S3): boolean => s3LayersDone(s3) && s3SwitchDone(s3);

/** Stage controls (switch, clips, samples, probe, rack) take input. */
export function controlsLive(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
    case "s3":
      return true;
    case "s2":
      return state.s2.step === "test" || state.s2.step === "explain";
    case "s4":
      return state.s4.demoDone && !state.s4.done;
    case "s5":
      return !!state.attempt && !state.attempt.solved && !state.result;
  }
}

/** This clip can be moved now. Screen 1 moves only the extension clip; Screens 2 and 3 move none. */
export function clipLive(state: Lesson, clip: ClipId): boolean {
  if (!controlsLive(state)) return false;
  if (state.screen === "s1") return clip === "right";
  if (state.screen === "s4") return true;
  return state.screen === "s5" && state.attempt?.selected !== null;
}

/** The cover probe takes a press now. Screen 4: through the repair, with the switch on or off. Screen 5: once a cable
 * lies in the gap. */
export function probeLive(state: Lesson): boolean {
  if (!controlsLive(state)) return false;
  return state.screen === "s4" || (state.screen === "s5" && state.attempt?.selected != null);
}

/** The cover probe reading on show. Screen 5: the reading taken on the wire in the gap. Screen 4: the jacket reads
 * insulated while Professor shows step 2, and once the learner has probed Student Ohmie's wire; between the two it is
 * untested again, because Professor's reading is not the learner's. */
export function probeReading(state: Lesson): ProbeResult | null {
  if (state.screen === "s5") return state.attempt?.probe ?? null;
  if (state.screen === "s4" && ((state.s4.demoStep === 2 && !state.s4.demoDone) || state.s4.probed)) return "dark";
  return null;
}

/** The screen's own work is finished (Continue opens; Screen 5 has no Continue). */
export function screenDone(state: Lesson): boolean {
  switch (state.screen) {
    case "s1":
      return state.s1.sawLit;
    case "s2":
      return s2Reconciled(state.s2);
    case "s3":
      return s3Done(state.s3);
    case "s4":
      return state.s4.done;
    case "s5":
      return !!state.attempt?.solved;
  }
}

/** Engineering depth (Screens 2 and 3) opens only once the screen is finished. */
export const depthUnlocked = (state: Lesson): boolean => (state.screen === "s2" || state.screen === "s3") && screenDone(state);

/** The rail's step button is ready (Screen 2). */
export function canAdvance(state: Lesson): boolean {
  if (state.screen !== "s2") return false;
  const { step, predict, why } = state.s2;
  return step === "predict" ? predict !== null : step === "why" ? why !== null : step === "test" ? s2TestDone(state.s2) : false;
}

export const unseenVariants = (seen: readonly VariantId[]): VariantId[] => VARIANT_IDS.filter((id) => !seen.includes(id));

/** Would Check fort extension pass right now? The safe wire is in the gap, both clips grip its bare tips, the switch
 * is on (so the lamp is lit end to end), and its cover probe, taken since it went into the gap, stayed dark. */
export function extensionPasses(state: Lesson): boolean {
  const a = state.attempt;
  if (state.screen !== "s5" || !a || a.selected === null) return false;
  const kind = VARIANTS[a.variant][a.selected];
  return isSafeExtension(kind) && state.bench.left === "tip" && state.bench.right === "tip" && isLit(state) && a.probe === "dark";
}

/** Unaided mastery: an unseen cable set passed on its first Check fort extension, lamp lit and cover probed safe, with
 * no hint and no skip anywhere in the run. */
export function earnsUnaidedMastery(state: Lesson): boolean {
  const a = state.attempt;
  return !!a && a.solved && !a.assisted && a.rejects === 0 && a.kind !== "practice" && !state.skipped && state.result?.outcome === "unaided";
}

// ── Words ─────────────────────────────────────────────────────────────────────

export function statusPill(state: Lesson): string {
  if (!state.bench.switchClosed) return L2["l2.status.lampOff"];
  return isLit(state) ? L2["l2.status.lampLit"] : L2["l2.status.lampDarkSwitchOn"];
}

const PREDICT_KEY = L2_QUESTIONS.L2_S2_Predict.correctIndex;
const WHY_KEY = L2_QUESTIONS.L2_S2_Why.correctIndex;
export const UNSURE = 3;
export const RECONCILE_KEY = L2_QUESTIONS.L2_S2_Reconcile.correctIndex;

export const PREDICT_OPTIONS: readonly string[] = [L2["l2.s2.predict.opt0"], L2["l2.s2.predict.opt1"], L2["l2.s2.predict.opt2"], L2["l2.s2.predict.opt3"]];
export const WHY_OPTIONS: readonly string[] = [L2["l2.s2.why.opt0"], L2["l2.s2.why.opt1"], L2["l2.s2.why.opt2"], L2["l2.s2.why.opt3"]];
export const RECONCILE_OPTIONS: readonly string[] = [L2["l2.s2.reconcile.opt0"], L2["l2.s2.reconcile.opt1"]];

/** Leo's sixteen prediction and reason pairs (uncertainty included): one targeted line each, never a penalty. */
export function s2FeedbackKey(predict: number, why: number): L2Key {
  const whyKey = why === WHY_KEY;
  if (predict === PREDICT_KEY) return whyKey ? "l2.s2.fb.bothMatched" : why === UNSURE ? "l2.s2.fb.outcomeUncertainWhy" : "l2.s2.fb.outcomeOnly";
  if (predict === UNSURE) return whyKey ? "l2.s2.fb.uncertainWithReason" : "l2.s2.fb.uncertainExplored";
  return whyKey ? "l2.s2.fb.reasonOnly" : "l2.s2.fb.neitherMatched";
}

/** Screen 1 rail text for the bench as it stands. */
/** Screen 1 rail text: one line for each of the seven reachable states (clip place x switch x lamp lit before). */
export function s1TextKey(state: Lesson): L2Key {
  const copper = state.bench.right === "tip";
  if (!state.bench.switchClosed) {
    if (state.s1.sawLit) return copper ? "l2.s1.afterLitSwitchOffCopper" : "l2.s1.afterLitSwitchOffJacket";
    return copper ? "l2.s1.textSwitchOffCopper" : "l2.s1.textSwitchOffJacket";
  }
  if (!state.s1.sawLit) return "l2.s1.text";
  return isLit(state) ? "l2.s1.afterLit" : "l2.s1.afterLitDark";
}
/** Screen 1 prompt, shown only while the lamp is dark: it names exactly what is still missing. */
export function s1PromptKey(state: Lesson): L2Key {
  if (state.bench.switchClosed) return "l2.s1.prompt";
  return state.bench.right === "tip" ? "l2.s1.promptSwitchOn" : "l2.s1.promptSwitchAndCopper";
}
/** Screen 1 stage picture name: the switch and the clip as they are now, before and after the first light. */
export function s1SceneAriaKey(state: Lesson): L2Key {
  const copper = state.bench.right === "tip";
  if (!state.bench.switchClosed) return copper ? "l2.s1.sceneAriaSwitchOffCopper" : "l2.s1.sceneAriaSwitchOffJacket";
  return copper ? "l2.s1.sceneAriaLit" : "l2.s1.sceneAriaDark";
}

/** Screen 2 Test. */
export const s2PromptKey = (state: Lesson): L2Key => (state.bench.switchClosed ? "l2.s2.test.prompt" : "l2.s2.test.promptSwitchOn");
export const s2Nudge = (state: Lesson): string | null => (state.screen === "s2" && state.s2.step === "test" && !s2TestDone(state.s2) && !state.bench.switchClosed ? L2["l2.s2.test.nudgeSwitchOn"] : null);

/** The line under a disabled Screen 2 step button. */
export function s2LockLine(state: Lesson): string {
  const { step } = state.s2;
  if (step === "predict") return L2["l2.s2.lockPredict"];
  if (step === "why") return L2["l2.s2.lockWhy"];
  if (step === "test") return L2["l2.s2.test.lockContinue"];
  return L2["l2.s2.lockReconcile"];
}

/** Screen 3: the magnifier caption for the layer on show and the switch as it stands. */
export function s3CaptionKey(state: Lesson): L2Key | null {
  const { view } = state.s3;
  if (view === null) return null;
  const on = state.bench.switchClosed;
  if (view === "copper") return on ? "l2.s3.copperCaptionOn" : "l2.s3.copperCaptionOff";
  return on ? "l2.s3.jacketCaptionOn" : "l2.s3.jacketCaptionOff";
}

/** Screen 3: the line that says what is still missing once one of the two jobs is done. */
export function s3NudgeKey(state: Lesson): L2Key | null {
  const { s3 } = state;
  if (s3Done(s3)) return null;
  if (s3SwitchDone(s3)) return "l2.s3.nudgeLayers";
  if (!s3LayersDone(s3)) return null;
  // Both layers inspected. No toggle yet: ask for both. After one toggle the next flip is the other way from where the
  // switch stands now, so the line is chosen by the switch as it is.
  if (!s3.sawOff && !s3.sawOn) return "l2.s3.nudgeSwitchBoth";
  return state.bench.switchClosed ? "l2.s3.nudgeSwitchOff" : "l2.s3.nudgeSwitchOn";
}
export const s3Nudge = (state: Lesson): string | null => {
  const key = s3NudgeKey(state);
  return key ? L2[key] : null;
};

/** Screen 4 repair: the action chip for the bench as it stands. */
export function s4PromptKey(state: Lesson): L2Key {
  const { left, right, switchClosed } = state.bench;
  const bothOn = left === "tip" && right === "tip";
  if (state.s4.done) return "l2.s4.promptSolved";
  if (isLit(state)) return "l2.s4.promptProbeCover";
  if (!switchClosed) return bothOn ? "l2.s4.promptSwitchOn" : "l2.s4.promptSwitchAndClips";
  if (left === "jacket" && right === "jacket") return "l2.s4.promptBothClips";
  return left === "jacket" ? "l2.s4.promptLeftClip" : "l2.s4.prompt";
}

/** Screen 4 repair line: guidance for the bench as it stands while the lamp is dark, the cover probe nudge while the
 * lamp is lit and the cover is unprobed, the success line once both tests are done. The one state with no line is the
 * fault as dealt (switch on, right clip on plastic): the rail text already names it. */
export function s4LineKey(state: Lesson): L2Key | null {
  const { s4, bench } = state;
  if (s4.done) return s4.detour ? "l2.s4.successRestored" : "l2.s4.success";
  if (!s4.demoDone) return null;
  const { left, right, switchClosed } = bench;
  const bothOn = left === "tip" && right === "tip";
  if (isLit(state)) return "l2.s4.nudgeProbeCover";
  if (!switchClosed) return bothOn ? "l2.s4.wrongSwitchOff" : "l2.s4.wrongSwitchAndJacket";
  if (left === "jacket") return right === "jacket" ? "l2.s4.wrongBothOnJacket" : "l2.s4.wrongLeftOnJacket";
  return null;
}
export const s4Line = (state: Lesson): string | null => {
  const key = s4LineKey(state);
  return key ? L2[key] : null;
};
/** The line under Screen 4's locked Continue. During the worked check: watch, then fix and probe. During the repair
 * it names what is still missing: the cover probe (lamp lit), the lit lamp (cover probed), or both. */
export function s4LockKey(state: Lesson): L2Key {
  if (!state.s4.demoDone) return "l2.s4.lockContinue";
  const lit = isLit(state);
  if (lit && !state.s4.probed) return "l2.s4.lockProbeCover";
  if (state.s4.probed && !lit) return "l2.s4.lockLightLamp";
  return "l2.s4.lockFixClip";
}
export const s4LockLine = (state: Lesson): string => L2[s4LockKey(state)];
/** The worked check button. Static steps (reduced motion) take three presses, so the label says what the next press
 * does: start the check, show the jacket probe, hand the bench over. The animated check keeps one label. */
export function s4TraceBtnKey(state: Lesson): L2Key {
  const { s4 } = state;
  if (!s4.instant || s4.demoDone) return "l2.s4.traceBtn";
  return s4.demoStep === 1 ? "l2.s4.traceNextBtn" : s4.demoStep === 2 ? "l2.s4.traceHandoverBtn" : "l2.s4.traceBtn";
}

/** Screen 5 hint for the bench as it stands (only after the learner asked). */
export function s5HintKey(state: Lesson): L2Key | null {
  const a = state.attempt;
  if (state.screen !== "s5" || !a || a.solved || a.hintLevel === 0) return null;
  if (a.hintLevel === 1) return "l2.s5.hint1";
  // Hint 2 reads only what the learner can see on the bench: the switch, the lamp and the probe reading taken on this
  // wire. It never looks at what the cable is, so two lit, unprobed wires get the same line whichever they are.
  if (!state.bench.switchClosed) return "l2.s5.hint2Switch";
  // Lamp lit: probe the cover, then read the probe. Lit and probed dark is ready to confirm with Check fort extension.
  if (!isLit(state)) return "l2.s5.hint2Dark";
  return a.probe === null ? "l2.s5.hint2UntestedCover" : a.probe === "lit" ? "l2.s5.hint2Bare" : "l2.s5.hint2Ready";
}
export function s5Hint(state: Lesson): { level: 1 | 2; text: string } | null {
  const key = s5HintKey(state);
  return key ? { level: state.attempt!.hintLevel as 1 | 2, text: L2[key] } : null;
}

/** Screen 5, unsolved: the line for the last Check fort extension press (the opening line until then). */
export function s5LineKey(feedback: CheckFeedback): L2Key {
  return feedback === "dark" ? "l2.s5.rejectDark" : feedback === "bareUnsafe" ? "l2.s5.rejectBareUnsafe" : feedback === "coverUntested" ? "l2.s5.rejectCoverUntested" : "l2.s5.neutralInitial";
}
/** Screen 5 action chip: the task, or the cover probe once a Check found the lamp lit with the cover untested. */
export const s5PromptKey = (state: Lesson): L2Key => (state.attempt?.feedback === "coverUntested" && state.attempt.probe === null ? "l2.s5.promptProbeCover" : "l2.s5.prompt");

const SIDE: Record<ClipId, string> = { left: L2["l2.s5.clipSideLeft"], right: L2["l2.s5.clipSideRight"] };
/** Screen 5 clip state in neutral words: where the clip sits, never what it touches. */
export function s5ClipState(clip: ClipId, pos: ClipPos): string {
  return fill(L2[pos === "tip" ? "l2.s5.clipStateTip" : pos === "jacket" ? "l2.s5.clipStateJacket" : "l2.s5.clipStateOpen"], { side: SIDE[clip] });
}
/** Screens 1 and 4 clip state (the fort wire is known: its tips are bare copper). */
export const wireClipState = (clip: ClipId, pos: ClipPos): string => fill(L2[pos === "tip" ? "l2.s5.clipStateCopper" : "l2.s5.clipStateJacket"], { side: SIDE[clip] });

const GEOMETRY: Record<CableKind, L2Key> = {
  valid: "l2.s5.geomBothExposedCopper",
  unstrippedLeft: "l2.s5.geomCoveredLeft",
  unstrippedRight: "l2.s5.geomCoveredRight",
  bare: "l2.s5.geomBareFull",
  nonmetal: "l2.s5.geomPaleTips",
};
/** What a rack cable looks like, in Leo's observable words only. */
export const wireGeometry = (kind: CableKind, slot: number): string => fill(L2[GEOMETRY[kind]], { wire: WIRE_LABELS[slot] });

/** Cover probe status words for a reading. */
export const probeStatus = (probe: ProbeResult | null): string => L2[probe === "lit" ? "l2.canvas.coverExposed" : probe === "dark" ? "l2.canvas.coverSafe" : "l2.canvas.coverUntested"];

export interface S5View {
  /** Teaching line at the top of the rail. */
  text: string;
  /** The Check line while unsolved; the solved line after. */
  line: string;
  solved: boolean;
  thisRun: string | null;
  best: string | null;
  /** Label of the next-set button on the solved screen. */
  dealLabel: string | null;
}

const bestLine = (best: Best): string | null => (best === "unaided" ? L2["l2.s5.bestUnaided"] : best === "assisted" ? L2["l2.s5.bestAssisted"] : best === "recovered" ? L2["l2.s5.bestRecovered"] : null);

/** Screen 5 entry line for a dealt attempt. */
export function s5EntryText(state: Lesson): string {
  const a = state.attempt;
  if (!a) return "";
  if (a.kind === "practice") return state.best === "unaided" ? L2["l2.s5.replayTextPracticeMastered"] : L2["l2.s5.replayTextPractice"];
  return a.viaDeal ? L2["l2.s5.replayTextFresh"] : L2["l2.s5.text"];
}

/** After a skipped run, can a later round still pay XP? Not once unaided mastery is earned. Not once every cable set
 * has appeared, unless the unsolved set left on the bench comes back as it was dealt (see enterScreen). */
export function skippedRunExhausted(state: Lesson): boolean {
  if (state.best === "unaided") return true;
  if (unseenVariants(state.seen).length > 0) return false;
  const a = state.attempt;
  const returns = !!a && !a.solved && a.kind !== "practice" && (!a.explored || a.assisted || a.rejects > 0);
  return !returns;
}

export function s5View(state: Lesson): S5View | null {
  const a = state.attempt;
  if (state.screen !== "s5") return null;
  const outcome = state.result?.outcome ?? null;
  if (outcome === "skipped" && !a?.solved) {
    return { text: L2[skippedRunExhausted(state) ? "l2.s5.skippedRecapExhausted" : "l2.s5.skippedRecap"], line: "", solved: false, thisRun: L2["l2.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  }
  if (!a) return null;
  const text = s5EntryText(state);
  if (!a.solved || !outcome) return { text, line: L2[s5LineKey(a.feedback)], solved: false, thisRun: null, best: null, dealLabel: null };
  // A solve in a run that skipped an earlier screen: one line, no XP, only Replay from start.
  if (outcome === "skipped") return { text, line: L2[skippedRunExhausted(state) ? "l2.s5.skippedPriorSolvedExhausted" : "l2.s5.skippedPriorSolved"], solved: true, thisRun: L2["l2.s5.xpSkipped"], best: bestLine(state.best), dealLabel: null };
  const unseenLeft = unseenVariants(state.seen).length > 0;
  if (outcome === "practice") {
    const mastered = state.best === "unaided";
    const line = mastered
      ? a.assisted
        ? L2["l2.s5.solvedPracticeMasteredAssisted"]
        : L2["l2.s5.solvedPracticeMasteredNoHint"]
      : a.assisted
        ? L2["l2.s5.solvedPracticeAssisted"]
        : L2["l2.s5.solvedPracticeNoHint"];
    return { text, line, solved: true, thisRun: mastered ? L2["l2.s5.xpPracticeMastered"] : L2["l2.s5.xpPracticeOnly"], best: bestLine(state.best), dealLabel: L2["l2.s5.practiceAnotherBtn"] };
  }
  if (outcome === "unaided") return { text, line: L2["l2.s5.solvedUnaided"], solved: true, thisRun: L2["l2.s5.xpUnaided"], best: null, dealLabel: L2["l2.s5.practiceAnotherBtn"] };
  // Assisted or recovered: a fresh set is promised only while an unseen one is left.
  const recovered = outcome === "recovered";
  return {
    text,
    line: recovered ? (unseenLeft ? L2["l2.s5.solvedRecovered"] : L2["l2.s5.solvedRecoveredExhausted"]) : unseenLeft ? L2["l2.s5.solvedAssisted"] : L2["l2.s5.solvedAssistedExhausted"],
    solved: true,
    thisRun: recovered ? L2["l2.s5.xpRecovered"] : L2["l2.s5.xpAssisted"],
    best: null,
    dealLabel: unseenLeft ? L2["l2.s5.tryFreshBtn"] : L2["l2.s5.practiceAnotherBtn"],
  };
}

// ── Step ──────────────────────────────────────────────────────────────────────

const pick = <T,>(items: readonly T[], random: () => number): T => items[Math.min(items.length - 1, Math.floor(random() * items.length))];

/** Deal Screen 5's cable set. Once unaided mastery is earned, or once every set has appeared, the set is practice: it
 * can never pay XP again. Otherwise it is an unseen set. No deal repeats the set dealt last while another exists. */
function dealAttempt(state: Lesson, viaDeal: boolean, random: () => number): Lesson {
  const unseen = unseenVariants(state.seen);
  const practice = state.best === "unaided" || unseen.length === 0;
  const pool = practice ? VARIANT_IDS : unseen;
  const choices = pool.filter((id) => id !== state.lastDealt);
  const variant = pick(choices.length > 0 ? choices : pool, random);
  const kind: AttemptKind = practice ? "practice" : state.deals === 0 ? "first" : "fresh";
  const attempt: Attempt = { id: state.deals + 1, variant, kind, viaDeal, assisted: false, hintLevel: 0, explored: false, selected: null, probe: null, feedback: "none", rejects: 0, solved: false };
  return {
    ...state,
    attempt,
    result: null,
    bench: { switchClosed: true, left: "open", right: "open" },
    seen: practice || state.seen.includes(variant) ? state.seen : [...state.seen, variant],
    lastDealt: variant,
    deals: state.deals + 1,
  };
}

function enterScreen(state: Lesson, screen: ScreenId, random: () => number): Lesson {
  switch (screen) {
    case "s2":
      // The switch stays as the learner left it; the wire makes way for the sample test gap.
      return { ...state, screen, s2: FRESH_S2, bench: { switchClosed: state.bench.switchClosed, left: "tip", right: "tip" }, live: L2["l2.s2.entryLive"] };
    case "s3":
      return { ...state, screen, s3: FRESH_S3, bench: { switchClosed: state.bench.switchClosed, left: "tip", right: "tip" }, live: L2["l2.s3.entryLive"] };
    case "s4":
      // Professor's own wire first, nothing clipped yet.
      return { ...state, screen, s4: FRESH_S4, bench: { switchClosed: true, left: "jacket", right: "jacket" }, live: L2["l2.s4.entryLive"] };
    case "s5": {
      // An unsolved attempt (left by a skip) comes back as dealt, still assisted if it was, with no wire in the gap
      // and no probe reading. One that was explored with no hint and no rejected Check does not come back: its set
      // has been worked out on the bench, so it stays seen and a new set is dealt (practice once none is left).
      const left = state.attempt && !state.attempt.solved ? state.attempt : null;
      const pending = left && (!left.explored || left.assisted || left.rejects > 0) ? left : null;
      const next = pending
        ? { ...state, attempt: { ...pending, viaDeal: false, selected: null, probe: null, feedback: "none" as const }, result: null, bench: { switchClosed: true, left: "open" as const, right: "open" as const } }
        : dealAttempt(state, false, random);
      const entered = { ...next, screen };
      return { ...entered, live: entered.attempt?.kind === "practice" ? `${s5EntryText(entered)} ${L2["l2.s5.neutralInitial"]}` : L2["l2.s5.entryLive"] };
    }
    default:
      return { ...state, screen };
  }
}

/** Screen 2: a sample seen across the gap with the switch on has been tested, whatever the lamp did. */
function s2Observe(state: Lesson): Lesson {
  const { sample } = state.s2;
  if (sample === null || !state.bench.switchClosed || state.s2.tested.includes(sample)) return state;
  return { ...state, s2: { ...state.s2, tested: [...state.s2.tested, sample] } };
}

function s2SampleLive(state: Lesson): string {
  const sample = state.s2.sample;
  if (sample === null) return `${statusPill(state)}.`;
  const name = SAMPLE_NAMES[sample];
  if (!state.bench.switchClosed) return fill(L2["l2.s2.liveSampleSwitchOff"], { sample: name });
  return fill(isLit(state) ? L2["l2.s2.liveSampleLit"] : L2["l2.s2.liveSampleDark"], { sample: name });
}

function stepS1(state: Lesson, bench: Bench, moved: "clip" | "switch"): Lesson {
  const next = { ...state, bench };
  const lit = isLit(next);
  const s1 = { sawLit: state.s1.sawLit || lit };
  let live: string;
  if (moved === "clip") {
    // A lamp change is announced only when the lamp really changed: with the switch off it stays dark either way.
    if (bench.right === "jacket") live = bench.switchClosed ? L2["l2.s1.liveJacketDark"] : L2["l2.s1.liveJacketSwitchOff"];
    else live = lit ? L2["l2.s1.liveCopperLit"] : L2["l2.s1.liveCopperSwitchOff"];
  } else if (!bench.switchClosed) {
    live = bench.right === "tip" ? L2["l2.s1.liveSwitchOff"] : L2["l2.s1.liveSwitchOffJacket"];
  } else {
    live = lit ? L2["l2.s1.sceneAriaLit"] : L2["l2.s1.liveSwitchOnJacket"];
  }
  return { ...next, s1, live };
}

/** Screen 4 repair after the switch or a clip changed. Finished only with both tests in hand: the lamp lit through
 * both bare ends now, and the learner's own cover probe taken at any point of the repair. */
function stepS4(state: Lesson, bench: Bench, soleFix: boolean): Lesson {
  const moved = { ...state, bench };
  const next = { ...moved, s4: { ...state.s4, detour: state.s4.detour || !soleFix, done: isLit(moved) && state.s4.probed } };
  return { ...next, live: [`${statusPill(next)}.`, s4Line(next)].filter(Boolean).join(" ") };
}

export function step(state: Lesson, action: Action, random: () => number = Math.random): Lesson {
  switch (action.type) {
    case "toggleSwitch": {
      if (!controlsLive(state)) return state;
      const bench: Bench = { ...state.bench, switchClosed: !state.bench.switchClosed };
      if (state.screen === "s1") return stepS1(state, bench, "switch");
      if (state.screen === "s2") {
        const next = s2Observe({ ...state, bench });
        const nudge = s2Nudge(next);
        return { ...next, live: nudge ? `${s2SampleLive(next)} ${nudge}` : s2SampleLive(next) };
      }
      if (state.screen === "s3") {
        const s3 = { ...state.s3, sawOff: state.s3.sawOff || !bench.switchClosed, sawOn: state.s3.sawOn || bench.switchClosed };
        const next = { ...state, bench, s3 };
        const caption = s3CaptionKey(next);
        const tail = s3Done(s3) ? (s3Done(state.s3) ? null : L2["l2.s3.explain"]) : s3Nudge(next);
        return { ...next, live: [`${statusPill(next)}.`, caption ? L2[caption] : null, tail].filter(Boolean).join(" ") };
      }
      if (state.screen === "s4") return stepS4(state, bench, false);
      // Screen 5: nothing is judged until Check fort extension, and the last Check line no longer describes the bench.
      const next = { ...state, bench, attempt: clearFeedback(state.attempt) };
      return { ...next, live: `${statusPill(next)}.` };
    }
    case "moveClip": {
      if (!clipLive(state, action.clip)) return state;
      const from = state.bench[action.clip];
      if (state.screen !== "s5") {
        // The fort wire: a clip is on its bare tip or on its jacket, never off.
        const to: ClipPos = action.to ?? (from === "tip" ? "jacket" : "tip");
        if (to === from || to === "open") return state;
        const bench: Bench = { ...state.bench, [action.clip]: to };
        return state.screen === "s1" ? stepS1(state, bench, "clip") : stepS4(state, bench, action.clip === "right" && to === "tip");
      }
      // Screen 5: off, end tip, jacket (where the cable has one), off again. Nothing is judged until Check.
      const a = state.attempt!;
      const jacket = cableHasJacket(VARIANTS[a.variant][a.selected!]);
      const to: ClipPos = action.to ?? (from === "open" ? "tip" : from === "tip" && jacket ? "jacket" : "open");
      if (to === from || (to === "jacket" && !jacket)) return state;
      const next = { ...state, bench: { ...state.bench, [action.clip]: to }, attempt: clearFeedback(a) };
      const moved = fill(L2[to === "tip" ? "l2.s5.liveClipOnTip" : to === "jacket" ? "l2.s5.liveClipOnJacket" : "l2.s5.liveClipOpen"], { side: SIDE[action.clip], wire: WIRE_LABELS[a.selected!] });
      return { ...next, live: `${moved} ${statusPill(next)}.` };
    }
    case "placeSample": {
      if (state.screen !== "s2" || !controlsLive(state) || !SAMPLE_IDS.includes(action.sample) || state.s2.sample === action.sample) return state;
      const next = s2Observe({ ...state, s2: { ...state.s2, sample: action.sample } });
      return { ...next, live: s2SampleLive(next) };
    }
    case "pickPredict":
      return state.screen === "s2" && state.s2.step === "predict" && action.index >= 0 && action.index < PREDICT_OPTIONS.length ? { ...state, s2: { ...state.s2, predict: action.index } } : state;
    case "pickWhy":
      return state.screen === "s2" && state.s2.step === "why" && action.index >= 0 && action.index < WHY_OPTIONS.length ? { ...state, s2: { ...state.s2, why: action.index } } : state;
    case "advance": {
      if (!canAdvance(state)) return state;
      const { s2 } = state;
      if (s2.step === "predict") return { ...state, s2: { ...s2, step: "why" }, live: L2["l2.s2.why.stem"] };
      if (s2.step === "why") {
        const next = { ...state, s2: { ...s2, step: "test" as const } };
        return { ...next, live: [L2["l2.s2.test.text"], s2Nudge(next)].filter(Boolean).join(" ") };
      }
      const fb = L2[s2FeedbackKey(s2.predict ?? UNSURE, s2.why ?? UNSURE)];
      return { ...state, s2: { ...s2, step: "explain" }, live: `${L2["l2.s2.studentDidNotHold"]} ${fb} ${L2["l2.s2.reconcile.stem"]}` };
    }
    case "reconcile": {
      if (state.screen !== "s2" || state.s2.step !== "explain" || state.s2.reconcile !== null) return state;
      if (action.index < 0 || action.index >= RECONCILE_OPTIONS.length) return state;
      const badge = action.index === RECONCILE_KEY ? L2["l2.s2.badgeFits"] : L2["l2.s2.badgeCheck"];
      return { ...state, s2: { ...state.s2, reconcile: action.index }, live: `${RECONCILE_OPTIONS[action.index]}: ${badge}. ${L2["l2.s2.reconcile.explain"]}` };
    }
    case "inspect": {
      if (state.screen !== "s3" || !LAYERS.includes(action.layer) || state.s3.view === action.layer) return state;
      const s3 = { ...state.s3, view: action.layer, inspected: state.s3.inspected.includes(action.layer) ? state.s3.inspected : [...state.s3.inspected, action.layer] };
      const next = { ...state, s3 };
      const tail = s3Done(s3) ? (s3Done(state.s3) ? null : L2["l2.s3.explain"]) : s3LayersDone(s3) && !s3LayersDone(state.s3) ? s3Nudge(next) : null;
      return { ...next, live: [L2[s3CaptionKey(next)!], tail].filter(Boolean).join(" ") };
    }
    case "profCheck":
    case "profCheckAuto": {
      if (state.screen !== "s4" || state.s4.demoDone) return state;
      // Static steps (reduced motion): step 2 stays on show until the learner's third press hands the bench over.
      if (state.s4.demoStep === 2) return action.type === "profCheck" && state.s4.instant ? handOver(state, "") : state;
      if (action.type === "profCheckAuto" && state.s4.demoStep !== 1) return state;
      const starting = state.s4.demoStep === 0;
      const instant = starting ? action.type === "profCheck" && !!action.instant : state.s4.instant;
      // An animated check runs by itself once started: a second press never jumps step 1.
      if (action.type === "profCheck" && !starting && !instant) return state;
      // Step 1: Professor clips both bare ends of a wire and the lamp lights.
      if (starting) return { ...state, bench: { switchClosed: true, left: "tip", right: "tip" }, s4: { ...state.s4, demoStep: 1, instant }, live: `${L2["l2.s4.step1Label"]}.` };
      // Step 2: the cover probe on the outer jacket stays dark, and its result is announced. The animated check then
      // waits for profCheckDone; static steps wait for the learner's next press.
      return { ...state, s4: { ...state.s4, demoStep: 2 }, live: `${L2["l2.s4.step2Label"]}. ${L2["l2.s4.coverProbeResult"]}` };
    }
    case "profCheckDone": {
      // The animated check only: static steps end on the learner's own press.
      if (state.screen !== "s4" || state.s4.demoStep !== 2 || state.s4.demoDone || state.s4.instant) return state;
      return handOver(state, "");
    }
    case "probe": {
      if (!probeLive(state)) return state;
      if (state.screen === "s4") {
        // The learner's own cover test, with the switch on or off. It finishes the repair if the lamp is already lit.
        const next = { ...state, s4: { ...state.s4, probed: true, done: isLit(state) } };
        return { ...next, live: [L2["l2.s4.coverProbeResult"], s4Line(next)].filter(Boolean).join(" ") };
      }
      const a = state.attempt!;
      const probe: ProbeResult = coverExposed(VARIANTS[a.variant][a.selected!]) ? "lit" : "dark";
      // A new reading replaces whatever the last Check said about the cover.
      return { ...state, attempt: { ...a, probe, feedback: "none" }, live: fill(probe === "lit" ? L2["l2.s5.probeLitLive"] : L2["l2.s5.probeDarkLive"], { wire: WIRE_LABELS[a.selected!] }) };
    }
    case "selectWire": {
      const a = state.attempt;
      if (state.screen !== "s5" || !a || !controlsLive(state) || !Number.isInteger(action.slot) || action.slot < 0 || action.slot >= RACK_SIZE || a.selected === action.slot) return state;
      // A new wire starts clean: both clips off, no probe reading, no Check line. Nothing measured on another wire (or
      // on this one before it left the gap) carries over.
      const next = { ...state, bench: { ...state.bench, left: "open" as const, right: "open" as const }, attempt: { ...a, explored: true, selected: action.slot, probe: null, feedback: "none" as const } };
      return { ...next, live: `${fill(L2["l2.s5.liveWireSelected"], { wire: WIRE_LABELS[action.slot] })} ${statusPill(next)}.` };
    }
    case "check": {
      const a = state.attempt;
      if (state.screen !== "s5" || !a || !controlsLive(state) || a.selected === null) return state;
      if (!extensionPasses(state)) {
        // A dark lamp, then the cover: a lit lamp is never enough (the bare wire lights it too), and an unprobed
        // cover gets the same neutral answer whichever wire it is.
        const feedback: CheckFeedback = !isLit(state) ? "dark" : a.probe === "lit" ? "bareUnsafe" : "coverUntested";
        return { ...state, attempt: { ...a, feedback, rejects: a.rejects + 1 }, live: L2[s5LineKey(feedback)] };
      }
      const attempt: Attempt = { ...a, feedback: "none", solved: true };
      // +30 XP only for a pass on the attempt's first Check with no hint. A hint outranks a rejected Check in the words;
      // both pay +25 XP. Exploring before Check (wires, clips, switch, probe) never counts either way.
      const outcome: Outcome = state.skipped ? "skipped" : a.kind === "practice" ? "practice" : a.assisted ? "assisted" : a.rejects > 0 ? "recovered" : "unaided";
      const result: RunResult = { outcome, xp: outcome === "unaided" ? UNAIDED_XP : outcome === "assisted" || outcome === "recovered" ? ASSISTED_XP : 0, kind: a.kind };
      const best: Best = outcome === "unaided" ? "unaided" : (outcome === "assisted" || outcome === "recovered") && state.best === null ? outcome : state.best;
      // A solve in a skipped run certifies nothing, but its set has been on the bench: it stays seen, so it can never
      // come back as an unseen set for +30 XP.
      const next = { ...state, attempt, result, best };
      const view = s5View(next);
      return { ...next, live: [view?.line, L2["l2.s5.nookRestoredLive"], view?.thisRun].filter(Boolean).join(" ") };
    }
    case "hint": {
      const a = state.attempt;
      if (state.screen !== "s5" || !a || a.solved || state.result || a.hintLevel === 2) return state;
      const next = { ...state, attempt: { ...a, assisted: true, hintLevel: (a.hintLevel + 1) as 1 | 2 } };
      return { ...next, live: s5Hint(next)?.text ?? "" };
    }
    case "deal": {
      if (state.screen !== "s5" || !state.attempt?.solved || state.skipped) return state;
      const next = dealAttempt(state, true, random);
      return { ...next, live: `${s5EntryText(next)} ${L2["l2.s5.neutralInitial"]}` };
    }
    case "continue": {
      if (state.screen === "s5" || !screenDone(state)) return state;
      return enterScreen(state, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "skip": {
      // QA only (the component offers it with ?review=1): moves on without the screen's work and voids this run's XP.
      if (state.screen === "s5") {
        if (state.attempt?.solved || state.result) return state;
        const next = { ...state, skipped: true, result: { outcome: "skipped" as const, xp: 0, kind: state.attempt?.kind ?? "first" } };
        return { ...next, live: L2[skippedRunExhausted(next) ? "l2.s5.skippedRecapExhausted" : "l2.s5.skippedRecap"] };
      }
      return enterScreen({ ...state, skipped: true }, SCREENS[SCREENS.indexOf(state.screen) + 1], random);
    }
    case "restart": {
      // Replay from start: a new run. The session keeps what it has seen and earned, and an unsolved attempt stays
      // exactly as assisted as it was, with every rejected Check still counted.
      if (state.screen !== "s5" || !(state.attempt?.solved || state.result)) return state;
      const fresh = startLesson();
      return { ...fresh, seen: state.seen, lastDealt: state.lastDealt, deals: state.deals, best: state.best, attempt: state.attempt && !state.attempt.solved ? state.attempt : null };
    }
    default:
      return state;
  }
}

/** Screen 5: the line from the last Check fort extension goes once the bench changes. The count of rejects stays. */
const clearFeedback = (a: Attempt | null): Attempt | null => (a && a.feedback !== "none" ? { ...a, feedback: "none" } : a);

/** Screen 4: the worked check is over. Student Ohmie's wire is on the bench: switch on, left clip on bare copper, right
 * clip on the plastic jacket, lamp dark. */
function handOver(state: Lesson, lead: string): Lesson {
  return {
    ...state,
    bench: { switchClosed: true, left: "tip", right: "jacket" },
    s4: { ...state.s4, demoDone: true, probed: false, detour: false, done: false },
    live: `${lead}${L2["l2.s4.liveModelDone"]}`,
  };
}
