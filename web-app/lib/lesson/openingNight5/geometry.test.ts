import { describe, expect, it } from "vitest";
import { ALL_HOLES, BENCH_BOARD, CHECK_IDS, END_IDS, VARIANT_IDS, occupied, roundBoard, variantBoard, withFaults, S2_FAULTS, type Board } from "./lesson";
import { BOARD, CELL, CLEARANCE, DOCK, HANDLE_PITCH, STAGE, boardBox, center, checkHotspot, checkZone, gap, holeBox, holeCenter, inside, nextHole, overlap, powerPath, stageBox, type Box, type StageMode } from "./geometry";

const MODES: StageMode[] = ["wide", "stacked"];
const BOARDS: Board[] = [BENCH_BOARD, withFaults(BENCH_BOARD, S2_FAULTS), roundBoard(0), roundBoard(1), roundBoard(2), ...VARIANT_IDS.map(variantBoard)];
const dist = (a: Box, b: Box) => Math.hypot(center(a).x - center(b).x, center(a).y - center(b).y);

describe.each(MODES)("%s stage", (mode) => {
  it("the board is 654 x 472 and sits inside the stage", () => {
    expect(boardBox(mode)).toMatchObject({ w: 654, h: 472 });
    expect(inside(boardBox(mode), stageBox(mode))).toBe(true);
    expect(BOARD.padX * 2 + 14 * CELL + 26).toBe(BOARD.w);
    expect(BOARD.padY * 2 + 10 * CELL).toBe(BOARD.h);
  });

  it("all 140 hole tiles are 44 x 44, tile without overlap and stay on the board", () => {
    const boxes = ALL_HOLES.map((h) => holeBox(mode, h));
    for (const b of boxes) {
      expect(b.w).toBe(44);
      expect(b.h).toBe(44);
      expect(inside(b, boardBox(mode))).toBe(true);
    }
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) expect(overlap(boxes[i], boxes[j])).toBe(false);
    // The trench is an extra 26 px between e and f.
    expect(holeBox(mode, "f1").x - holeBox(mode, "e1").x).toBe(CELL + 26);
    expect(holeBox(mode, "b1").x - holeBox(mode, "a1").x).toBe(CELL);
  });

  it("the switch is at least 48 px, clips and the LED flip at least 44 px, all 52 px apart with 8 px clear", () => {
    const d = DOCK[mode];
    expect(Math.min(d.switch.w, d.switch.h)).toBeGreaterThanOrEqual(48);
    const handles = [d.switch, d.clip.plus, d.clip.minus, d.flip];
    for (const h of handles) {
      expect(Math.min(h.w, h.h)).toBeGreaterThanOrEqual(44);
      expect(inside(h, stageBox(mode))).toBe(true);
      expect(overlap(h, boardBox(mode))).toBe(false);
      expect(gap(h, boardBox(mode))).toBeGreaterThanOrEqual(CLEARANCE);
      expect(overlap(h, d.holder)).toBe(false);
    }
    for (let i = 0; i < handles.length; i++)
      for (let j = i + 1; j < handles.length; j++) {
        expect(dist(handles[i], handles[j])).toBeGreaterThanOrEqual(HANDLE_PITCH);
        expect(gap(handles[i], handles[j])).toBeGreaterThanOrEqual(CLEARANCE);
      }
    expect(inside(d.holder, stageBox(mode))).toBe(true);
    expect(overlap(d.holder, boardBox(mode))).toBe(false);
  });

  it.each(BOARDS.map((b, i) => [i, b] as const))("starting layout %i: no two parts share a hole and movable ends start 52 px apart", (_, board) => {
    const holes = occupied(board);
    expect(new Set(holes).size).toBe(holes.length);
    const ends = END_IDS.map((id) => holeBox(mode, board.ends[id]));
    for (let i = 0; i < ends.length; i++) for (let j = i + 1; j < ends.length; j++) expect(dist(ends[i], ends[j])).toBeGreaterThanOrEqual(HANDLE_PITCH);
  });

  it("power jumpers end in their rail holes and stay on the stage", () => {
    for (const side of ["L", "R"] as const)
      for (const lead of ["plus", "minus"] as const) {
        const path = powerPath(mode, side, lead);
        expect(path.at(-1)).toEqual(holeCenter(mode, `${side}${lead === "plus" ? "+" : "-"}10`));
        for (const p of path) expect(p.x >= 0 && p.y >= 0 && p.x <= STAGE[mode].w && p.y <= STAGE[mode].h).toBe(true);
      }
  });

  it("the four checkpoint hotspots are 44 x 44, on the stage, apart, and clear of the dock handles", () => {
    const spots = CHECK_IDS.map((id) => checkHotspot(mode, BENCH_BOARD, id));
    const d = DOCK[mode];
    for (const s of spots) {
      expect(s.w).toBe(44);
      expect(s.h).toBe(44);
      expect(inside(s, stageBox(mode))).toBe(true);
      for (const h of [d.switch, d.clip.plus, d.clip.minus, d.flip]) expect(overlap(s, h)).toBe(false);
    }
    for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(gap(spots[i], spots[j])).toBeGreaterThanOrEqual(CLEARANCE);
  });

  it("every check zone stays on the stage for every layout; the Screen 5 row zone never frames a row", () => {
    for (const board of BOARDS)
      for (const id of CHECK_IDS)
        for (const tight of [true, false]) {
          const z = checkZone(mode, board, id, tight);
          expect(z.x >= 0 && z.y >= 0 && z.x + z.w <= STAGE[mode].w && z.y + z.h <= STAGE[mode].h).toBe(true);
        }
    const rows = VARIANT_IDS.map((id) => JSON.stringify(checkZone(mode, variantBoard(id), "row", false)));
    expect(new Set(rows).size).toBe(1);
  });
});

describe("grid travel", () => {
  it("arrow keys cross the trench and both rails, and stop at the edges", () => {
    expect(nextHole("e4", "ArrowRight")).toBe("f4");
    expect(nextHole("a4", "ArrowLeft")).toBe("L-4");
    expect(nextHole("L+4", "ArrowLeft")).toBe("L+4");
    expect(nextHole("R-4", "ArrowRight")).toBe("R-4");
    expect(nextHole("c1", "ArrowUp")).toBe("c1");
    expect(nextHole("c10", "ArrowDown")).toBe("c10");
    expect(nextHole("c5", "ArrowDown")).toBe("c6");
  });
});

describe("review 21fdc2b layout repairs", () => {
  it("the Screen 5 row hint frames every hole a lead can sit in, the rails included", () => {
    for (const mode of ["wide", "stacked"] as StageMode[]) {
      const z = checkZone(mode, BENCH_BOARD, "row", false);
      for (const h of ["L+1", "L-10", "a1", "j10", "R+1", "R-10"]) expect(inside(holeBox(mode, h), z)).toBe(true);
      expect(inside(z, stageBox(mode))).toBe(true);
    }
  });

  it("Screen 3's first checkpoint stands below the status pill in the wide stage", () => {
    // The pill is HTML, about 34 px tall at any scale; the wide stage is never drawn under scale 1.
    const pillBottom = DOCK.wide.pill.y + 34;
    const spot = checkHotspot("wide", BENCH_BOARD, "switch");
    expect(spot.y - pillBottom).toBeGreaterThanOrEqual(CLEARANCE);
    expect(overlap(spot, DOCK.wide.holder)).toBe(false);
  });
});

describe("review 2819465 layout repairs", () => {
  it("Screen 3's Check 3 frame runs rail to rail over the parts' own rows, for every layout", () => {
    for (const mode of ["wide", "stacked"] as StageMode[])
      for (const board of BOARDS) {
        const z = checkZone(mode, board, "row", true);
        const rows = END_IDS.map((id) => Number(board.ends[id].match(/\d+$/)![0]));
        const [first, last] = [Math.min(...rows), Math.max(...rows)];
        // Every lead, and all four rails across the rows the parts use.
        for (const id of END_IDS) expect(inside(holeBox(mode, board.ends[id]), z)).toBe(true);
        for (const rail of ["L+", "L-", "R+", "R-"]) for (const row of [first, last]) expect(inside(holeBox(mode, `${rail}${row}`), z)).toBe(true);
        // Still a frame around those rows only, not the whole board.
        const holds = (h: string) => ((c) => c.x >= z.x && c.x <= z.x + z.w && c.y >= z.y && c.y <= z.y + z.h)(holeCenter(mode, h));
        if (first > 1) expect(holds(`a${first - 1}`)).toBe(false);
        if (last < 10) expect(holds(`a${last + 1}`)).toBe(false);
        expect(inside(z, stageBox(mode))).toBe(true);
      }
  });

  it("the wider Check 3 frame keeps every numbered checkpoint on the stage, apart, and off the dock handles", () => {
    for (const mode of ["wide", "stacked"] as StageMode[])
      for (const board of BOARDS) {
        const spots = CHECK_IDS.map((id) => checkHotspot(mode, board, id));
        const d = DOCK[mode];
        for (const s of spots) {
          expect(inside(s, stageBox(mode))).toBe(true);
          for (const h of [d.switch, d.clip.plus, d.clip.minus, d.flip]) expect(overlap(s, h)).toBe(false);
        }
        for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) expect(gap(spots[i], spots[j])).toBeGreaterThanOrEqual(CLEARANCE);
      }
  });
});
