"use client";

// Inside the Wire five screens: the one bench every screen shares. Two AA cells, the amber plus-side wire, the bulb,
// the slate return wire with the rocker switch, and one test gap on the return side between two clips. The panel
// inside the loop changes with the screen: contact lens and fort nook (1), sample tray (2), wire cutaway (3),
// inspection close-up (4), cable rack, then the restored nook and the next-lesson teaser (5). Controls are real
// buttons laid over the art. Screen 5 shows no cue: every rack cell and both clips look the same whatever the cable.

import { L2 } from "@/lib/lesson/insideWire5/contract";
import {
  BENCH,
  CALLOUTS,
  holderCallout,
  GAP,
  INSPECT,
  LENS,
  MAT_S4,
  NOOK_S1,
  NOOK_S5,
  PROBE,
  RACK,
  SAMPLE_GAP,
  STAGE_H,
  STAGE_W,
  TEASER,
  TRAY,
  boxCenter,
  boxSize,
  clipHitCenter,
  clipPoint,
  type Box,
} from "@/lib/lesson/insideWire5/geometry";
import {
  CLIP_IDS,
  LAYERS,
  SAMPLE_CONDUCTS,
  SAMPLE_IDS,
  SAMPLE_NAMES,
  VARIANTS,
  WIRE_LABELS,
  cableInGap,
  clipLive,
  controlsLive,
  coverExposed,
  isLit,
  probeLive as probeTakesPress,
  probeReading,
  probeStatus,
  s5ClipState,
  wireClipState,
  wireGeometry,
  type Action,
  type ClipId,
  type ClipPos,
  type Lesson,
} from "@/lib/lesson/insideWire5/lesson";
import { Bulb, COLORS, Callout, GlowDefs, Rocker, Stage, Wire, at, useStageScale } from "@/components/lesson/instantLoop5/art";
import { BulbStamp, ClipPart, Cutaway, ExtWire, Holder, Lead, Nook, ProbeArt, SHAPE, SampleArt, SideView, Teaser, bowAt } from "./art";

const hit = (box: Box) => {
  const c = boxCenter(box);
  const s = boxSize(box);
  return at(c.x, c.y, STAGE_W, STAGE_H, s.w, s.h);
};

/** Close-up x for a gap x (Screen 4's panel shows the whole wire at 1.6x). */
const zoom = (x: number) => 440 + (x - 440) * 1.6;

export function Bench({ state, label, reduced, lockedBy, act }: { state: Lesson; label: string; reduced: boolean; lockedBy?: string; act: (action: Action) => void }) {
  const { screen, bench, s2, s3, s4 } = state;
  const attempt = state.attempt;
  const live = controlsLive(state);
  const lit = isLit(state);
  const cable = cableInGap(state);
  const solved = screen === "s5" && !!attempt?.solved;
  const profRunning = screen === "s4" && s4.demoStep > 0 && !s4.demoDone;

  const pos = (clip: ClipId): ClipPos => (screen === "s2" || screen === "s3" ? "tip" : bench[clip]);
  const point = (clip: ClipId) => clipPoint(screen, clip, pos(clip));

  // Cover probe: Screens 4 and 5. Lowered while Professor shows step 2, and once the learner has probed this wire.
  const hasProbe = screen === "s4" || screen === "s5";
  const reading = probeReading(state);
  const bow = screen === "s5" ? GAP.bow : 0;
  const surfaceY = GAP.y - bowAt(PROBE.tips[0], GAP.x0, GAP.x1, bow) - (cable && coverExposed(cable) ? GAP.core : GAP.jacket) / 2 - 1;
  const probeLive = probeTakesPress(state);

  // One switch, one name on every screen (the Screen 3 key carries the same words).
  const switchLabel = screen === "s3" ? L2["l2.s3.switchAria"] : L2["l2.s1.switchAria"];
  const clipLabel = (clip: ClipId) => (screen === "s5" ? (clip === "left" ? L2["l2.s5.leftClipAria"] : L2["l2.s5.rightClipAria"]) : clip === "left" ? L2["l2.s4.leftClipAria"] : L2["l2.s4.rightClipAria"]);
  const clipState = (clip: ClipId) => (screen === "s5" ? s5ClipState(clip, bench[clip]) : wireClipState(clip, bench[clip]));

  // A finished Screen 4 or Screen 5 bench takes no input: its locked controls leave the Tab order, so Tab goes from
  // Sound straight to the rail's buttons.
  const out = (screen === "s5" || (screen === "s4" && s4.done)) && !live ? -1 : undefined;
  // Screen 5 before a cable is picked: the clips and the cover probe wait for a wire, and the task line says so.
  const needsWire = screen === "s5" && live && attempt?.selected == null ? "iw5-s5-prompt" : undefined;
  const described = (...ids: Array<string | undefined>) => ids.filter(Boolean).join(" ") || undefined;

  const overlay = (
    <>
      <button
        type="button"
        role="switch"
        aria-checked={bench.switchClosed}
        aria-label={switchLabel}
        aria-disabled={!live || undefined}
        aria-describedby={lockedBy}
        tabIndex={out}
        className="il-hit il-hit-switch"
        data-control="switch"
        style={at(BENCH.switchCenter.x, BENCH.switchCenter.y, STAGE_W, STAGE_H, 84, 56)}
        onClick={() => live && act({ type: "toggleSwitch" })}
      />

      {screen === "s1"
        ? (["jacket", "tip"] as const).map((to) => {
            const c = clipHitCenter("s1", "right", to);
            return (
              <button
                key={to}
                type="button"
                className="il-hit iw5-hit-target"
                data-control="clip-target"
                data-to={to}
                aria-label={to === "tip" ? L2["l2.s1.clipCopperAria"] : L2["l2.s1.clipJacketAria"]}
                aria-pressed={bench.right === to}
                style={at(c.x, c.y, STAGE_W, STAGE_H, 44, 44)}
                onClick={() => act({ type: "moveClip", clip: "right", to })}
              />
            );
          })
        : null}

      {screen === "s4" || screen === "s5"
        ? CLIP_IDS.map((clip) => {
            const c = clipHitCenter(screen, clip, bench[clip]);
            const on = clipLive(state, clip);
            return (
              <button
                key={clip}
                type="button"
                className="il-hit iw5-hit-clip"
                data-control="clip"
                data-clip={clip}
                data-pos={bench[clip]}
                aria-label={clipLabel(clip)}
                aria-describedby={described(`iw5-desc-clip-${clip}`, lockedBy, needsWire)}
                aria-disabled={!on || undefined}
                tabIndex={out}
                style={at(c.x, c.y, STAGE_W, STAGE_H, 44, 44)}
                onClick={() => on && act({ type: "moveClip", clip })}
              />
            );
          })
        : null}

      {hasProbe && !solved ? (
        <button
          type="button"
          className="il-hit iw5-hit-probe"
          data-control="probe"
          aria-label={screen === "s4" ? L2["l2.s4.coverProbeAria"] : L2["l2.s5.testCoverBtn"]}
          aria-describedby={described("iw5-desc-probe", lockedBy, needsWire)}
          aria-disabled={!probeLive || undefined}
          tabIndex={out}
          style={at(PROBE.hit.x, PROBE.hit.y, STAGE_W, STAGE_H, PROBE.hit.w, PROBE.hit.h)}
          onClick={() => probeLive && act({ type: "probe" })}
        />
      ) : null}

      {/* Clip place and cover reading as real description text (aria-describedby), kept out of sight. */}
      {screen === "s4" || screen === "s5"
        ? CLIP_IDS.map((clip) => (
            <span key={clip} id={`iw5-desc-clip-${clip}`} data-desc={`clip-${clip}`} hidden>
              {clipState(clip)}
            </span>
          ))
        : null}
      {hasProbe && !solved ? (
        <span id="iw5-desc-probe" data-desc="probe" hidden>
          {probeStatus(reading)}
        </span>
      ) : null}

      {screen === "s2"
        ? SAMPLE_IDS.map((id, i) => {
            const tested = s2.tested.includes(id);
            const conducts = SAMPLE_CONDUCTS[id];
            const status = tested ? (conducts ? L2["l2.s2.sampleTestedLit"] : L2["l2.s2.sampleTestedDark"]) : L2["l2.s2.sampleUntested"];
            return (
              <button
                key={id}
                type="button"
                className="il-hit iw5-cell iw5-sample-card"
                data-control="sample"
                data-sample={id}
                data-tested={tested ? (conducts ? "lit" : "dark") : "no"}
                aria-pressed={s2.sample === id}
                aria-disabled={!live || undefined}
                aria-describedby={lockedBy}
                style={hit(TRAY[i])}
                onClick={() => live && act({ type: "placeSample", sample: id })}
              >
                <svg viewBox="0 0 100 30" className="iw5-cell-art" aria-hidden="true">
                  <SampleArt id={id} x0={8} x1={92} y={15} />
                </svg>
                <span className="iw5-cell-name">{SAMPLE_NAMES[id]}</span>
                <span className="iw5-cell-status">
                  {tested ? <BulbStamp lit={conducts} /> : null}
                  <span>{status}</span>
                </span>
              </button>
            );
          })
        : null}

      {screen === "s3"
        ? LAYERS.map((layer, i) => (
            <button key={layer} type="button" className="il-hit iw5-cell iw5-inspect" data-control="inspect" data-layer={layer} aria-pressed={s3.view === layer} data-seen={s3.inspected.includes(layer) ? "true" : "false"} style={hit(INSPECT[i])} onClick={() => act({ type: "inspect", layer })}>
              <span className="iw5-cell-name">{layer === "copper" ? L2["l2.s3.inspectCopperBtn"] : L2["l2.s3.inspectJacketBtn"]}</span>
            </button>
          ))
        : null}

      {screen === "s5" && attempt && !solved
        ? VARIANTS[attempt.variant].map((kind, slot) => (
            <button
              key={slot}
              type="button"
              className="il-hit iw5-cell iw5-rack-cell"
              data-control="rack"
              data-slot={slot}
              data-shape={SHAPE[kind]}
              aria-label={wireGeometry(kind, slot)}
              aria-pressed={attempt.selected === slot}
              aria-disabled={!live || undefined}
              tabIndex={out}
              style={hit(RACK[slot])}
              onClick={() => live && act({ type: "selectWire", slot })}
            >
              <span className="iw5-cell-name">{WIRE_LABELS[slot]}</span>
              <svg viewBox="0 0 110 44" className="iw5-cell-art" aria-hidden="true">
                <ExtWire kind={kind} x0={6} x1={104} y={22} tip={20} jacket={12} core={6.5} />
              </svg>
            </button>
          ))
        : null}
    </>
  );

  const panel =
    screen === "s1" ? (
      <>
        <SideView box={LENS} label="lens" x0={LENS.left - 40} x1={LENS.right - 34} tip={118} leftTip={0} jacket={48} core={22} jaws={[{ x: bench.right === "tip" ? LENS.right - 96 : LENS.left + 110, onCopper: bench.right === "tip" }]} />
        <Nook box={NOOK_S1} lit={lit} on={bench.switchClosed} />
      </>
    ) : screen === "s3" ? (
      <Cutaway view={s3.view} on={bench.switchClosed} reduced={reduced} />
    ) : screen === "s4" ? (
      <SideView
        box={MAT_S4}
        label="mat"
        x0={zoom(GAP.x0)}
        x1={zoom(GAP.x1)}
        tip={GAP.tip * 1.6}
        jacket={34}
        core={16}
        jaws={CLIP_IDS.map((clip) => ({ x: zoom(clipPoint("s4", clip, bench[clip]).x), onCopper: bench[clip] === "tip" }))}
        probeTips={reading ? PROBE.tips.map(zoom) : undefined}
      />
    ) : screen === "s5" && solved ? (
      <g className="iw5-insets">
        <Nook box={NOOK_S5} lit />
        <Teaser box={TEASER} />
      </g>
    ) : null;

  return (
    <Stage width={STAGE_W} height={STAGE_H} label={label} overlay={overlay} className="iw5-stage">
      <GlowDefs />
      <g className={screen === "s3" ? "iw5-recede" : undefined}>
        <Holder />
        <Wire points={BENCH.plus} side="plus" />
        <Wire points={BENCH.returnA} side="minus" />
        <Wire points={BENCH.returnB} side="minus" />
        <Wire points={BENCH.returnC} side="minus" />
        {CLIP_IDS.map((clip) => (
          <Lead key={clip} anchor={BENCH.leadAnchor[clip]} point={point(clip)} />
        ))}
        {screen === "s2" ? s2.sample ? <SampleArt id={s2.sample} x0={SAMPLE_GAP.x0} x1={SAMPLE_GAP.x1} y={SAMPLE_GAP.y} /> : null : cable ? <ExtWire kind={cable} x0={GAP.x0} x1={GAP.x1} y={GAP.y} bow={bow} /> : null}
        {CLIP_IDS.map((clip) => (
          <ClipPart key={clip} clip={clip} point={point(clip)} pos={pos(clip)} />
        ))}
      </g>

      <rect x={BENCH.housing.x} y={BENCH.housing.y} width={BENCH.housing.w} height={BENCH.housing.h} rx={12} fill="#ECE8DE" stroke="#9B958A" strokeWidth={1.6} aria-hidden="true" />
      <Rocker x={BENCH.switchCenter.x} y={BENCH.switchCenter.y} scale={BENCH.rockerScale} on={bench.switchClosed} />
      <Bulb cx={BENCH.bulb.cx} cy={BENCH.bulb.cy} r={BENCH.bulb.r} lit={lit} socket={BENCH.bulb.socket} />

      {panel}

      {hasProbe && !solved ? <ProbeArt lowered={reading !== null} lit={reading === "lit"} surfaceY={surfaceY} /> : null}

      {/* Screen 4: Professor's worked check. Step 1 marks both bare ends; after step 2 a ring marks the bare tip the
          right clip should grip. Screen 5 never draws either. */}
      {screen === "s4" && profRunning && s4.demoStep === 1
        ? CLIP_IDS.map((clip) => {
            const p = clipPoint("s4", clip, "tip");
            return <circle key={clip} className="iw5-prof-end" cx={p.x} cy={p.y} r={22} fill="none" stroke={COLORS.trace} strokeWidth={3.5} aria-hidden="true" />;
          })
        : null}
      {screen === "s4" && s4.demoDone && !s4.done && bench.right !== "tip" ? (
        <g className="iw5-target" aria-hidden="true">
          <circle cx={clipPoint("s4", "right", "tip").x} cy={GAP.y} r={21} fill="none" stroke="#FFFFFF" strokeWidth={6} />
          <circle cx={clipPoint("s4", "right", "tip").x} cy={GAP.y} r={21} fill="none" stroke={COLORS.target} strokeWidth={3} />
        </g>
      ) : null}

      <HolderCallout />
      <Callout {...CALLOUTS.switch} title={bench.switchClosed ? L2["l2.canvas.switchOn"] : L2["l2.canvas.switchOff"]} />
      {screen === "s1" ? (
        <>
          <Callout {...CALLOUTS.copper} title={L2["l2.canvas.bareCopper"]} />
          <Callout {...CALLOUTS.jacket} title={L2["l2.canvas.plasticJacket"]} />
        </>
      ) : null}
      {screen === "s2" ? <Callout {...CALLOUTS.gap} title={L2["l2.canvas.testGap"]} /> : null}
      {hasProbe && !solved ? <Callout {...CALLOUTS.probe} title={L2["l2.canvas.coverProbe"]} /> : null}
    </Stage>
  );
}

/** The holder's name tag, placed for the stage scale it is drawn at. */
function HolderCallout() {
  return <Callout {...holderCallout(useStageScale())} title={L2["l2.canvas.batteryPack"]} />;
}
