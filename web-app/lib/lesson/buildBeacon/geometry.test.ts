// Build a Beacon geometry: Darren's shared 654 x 472 breadboard map (the same map Lesson 5 uses). 44 px tiled hole
// cells with no overlap, the trench gap, both stage layouts inside their budgets, control sizes and clearances, the
// cutaway copper registered to the holes, lead routing and keyboard movement.
import { describe, expect, it } from "vitest";
import { COLS, HOLES, RAILS, ROWS, STRIPS, colOf, holesOf, rowOf, sameStrip, type HoleId } from "./board";
import {
  BOARD_H,
  BOARD_W,
  BOTTOM_BAND,
  CELL_MIN_PX,
  CLEARANCE_PX,
  CONTROL_MIN_PX,
  COPPER_HALF,
  DOCK_SLOTS,
  GRID_KEYS,
  HOLE_RECESS,
  LAYOUTS,
  LEAD_LANE,
  MAX_SCALE,
  PITCH,
  STACK_BELOW_PX,
  SWITCH_MIN_PX,
  TOP_BAND,
  TRENCH,
  TRENCH_EXTRA,
  boxContains,
  boxesOverlap,
  colX,
  coverBox,
  crossedTrench,
  gridMove,
  holeCell,
  holePoint,
  leadPath,
  railTerminal,
  rowY,
  stageCell,
  stripBox,
  type Box,
} from "./geometry";

const inside = (inner: Box, outer: Box) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;

describe("the shared board map", () => {
  it("is 654 x 472 with a 44 pitch, a 26 trench gap and ten rows", () => {
    expect([BOARD_W, BOARD_H, PITCH, TRENCH_EXTRA]).toEqual([654, 472, 44, 26]);
    expect(PITCH).toBeGreaterThanOrEqual(CELL_MIN_PX);
    expect(COLS.map(colX)).toEqual([28, 72, 116, 160, 204, 248, 292, 362, 406, 450, 494, 538, 582, 626]);
    expect(ROWS.map(rowY)).toEqual([46, 90, 134, 178, 222, 266, 310, 354, 398, 442]);
    expect(TOP_BAND + ROWS.length * PITCH + BOTTOM_BAND).toBe(BOARD_H);
    expect(colX("f") - colX("e")).toBe(PITCH + TRENCH_EXTRA);
  });

  it("tiles 140 hole cells of 44 x 44 inside the board with no overlap", () => {
    const cells = HOLES.map((id) => ({ id, box: holeCell(id) }));
    expect(cells).toHaveLength(140);
    const board: Box = { x: 0, y: 0, w: BOARD_W, h: BOARD_H };
    for (const { id, box } of cells) {
      expect([box.w, box.h], id).toEqual([44, 44]);
      expect(inside(box, board), id).toBe(true);
      expect(boxContains(box, holePoint(id)), id).toBe(true);
    }
    for (let i = 0; i < cells.length; i += 1) for (let j = i + 1; j < cells.length; j += 1) expect(boxesOverlap(cells[i].box, cells[j].box), `${cells[i].id} ${cells[j].id}`).toBe(false);
    // Neighbours touch edge to edge (tiled), except across the trench.
    expect(holeCell("a1").x).toBe(holeCell("x1").x + 44);
    expect(holeCell("a2").y).toBe(holeCell("a1").y + 44);
    expect(holeCell("f1").x - (holeCell("e1").x + 44)).toBe(26);
  });

  it("keeps the trench clear of every cell and the hole recess well inside its cell", () => {
    expect(TRENCH).toEqual({ x: 314, y: 24, w: 26, h: 440 });
    for (const id of HOLES) expect(boxesOverlap(holeCell(id), TRENCH), id).toBe(false);
    expect(PITCH - HOLE_RECESS).toBe(30);
  });

  it("draws each strip's copper under exactly its own holes", () => {
    expect(STRIPS).toHaveLength(24);
    for (const strip of STRIPS) {
      const box = stripBox(strip);
      for (const id of HOLES) expect(boxContains(box, holePoint(id)), `${strip} ${id}`).toBe(holesOf(strip).includes(id));
      // Registered: the copper's centre line is the holes' centre line, exactly.
      const mine = holesOf(strip).map(holePoint);
      if ((RAILS as readonly string[]).includes(strip)) expect(box.x + box.w / 2).toBe(mine[0].x);
      else expect(box.y + box.h / 2).toBe(mine[0].y);
      expect(boxesOverlap(box, TRENCH), strip).toBe(false);
    }
    const boxes = STRIPS.map(stripBox);
    for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) expect(boxesOverlap(boxes[i], boxes[j], 2), `${STRIPS[i]} ${STRIPS[j]}`).toBe(false);
    expect(COPPER_HALF * 2).toBeLessThan(PITCH - 4);
  });

  it("covers rows 1-4 with the fort clip and no other row", () => {
    const plate = coverBox([1, 2, 3, 4])!;
    for (const id of HOLES) expect(boxContains(plate, holePoint(id)), id).toBe(rowOf(id) <= 4);
    expect(coverBox([])).toBeNull();
  });

  it("puts each rail's battery terminal under its own column, below row 10", () => {
    for (const rail of RAILS) {
      const t = railTerminal(rail);
      expect(t.x).toBe(holePoint(holesOf(rail)[0]).x);
      expect(t.y).toBeGreaterThan(rowY(10) + PITCH / 2);
      expect(t.y).toBeLessThan(BOARD_H);
    }
    expect(LEAD_LANE.plus).toBeGreaterThan(rowY(10) + PITCH / 2);
    expect(LEAD_LANE.minus).toBeLessThan(BOARD_H);
  });
});

describe.each(Object.values(LAYOUTS))("the $id stage", (layout) => {
  const board: Box = { x: layout.board.x, y: layout.board.y, w: BOARD_W, h: BOARD_H };
  const stage: Box = { x: 0, y: 0, w: layout.w, h: layout.h };
  const controls: Array<[string, Box]> = [...DOCK_SLOTS.map((slot) => [slot, layout.slots[slot]] as [string, Box]), ["switch", layout.switch], ["stripButton", layout.stripButton]];

  it("fits its window budget at scale 1 with the board at full size", () => {
    if (layout.id === "landscape") {
      // 1280 x 640: stage pane 880 x 560.
      expect([layout.w, layout.h, layout.top]).toEqual([880, 516, 36]);
      expect(layout.h + layout.top).toBeLessThanOrEqual(560);
    } else {
      // 1024 x 768: stage pane 672 x 696.
      expect([layout.w, layout.h, layout.top]).toEqual([654, 648, 40]);
      expect(layout.w).toBeLessThanOrEqual(672);
      expect(layout.h + layout.top).toBeLessThanOrEqual(696);
    }
    expect(inside(board, stage)).toBe(true);
    expect(STACK_BELOW_PX).toBe(1200);
    expect(MAX_SCALE).toBe(1.18);
    expect(PITCH * MAX_SCALE).toBeGreaterThan(51.9);
  });

  it("keeps every control inside the stage, at least 44 px (48 for the switch), 8 px clear of the others and of the hole grid", () => {
    for (const [name, box] of controls) {
      expect(inside(box, stage), name).toBe(true);
      expect(Math.min(box.w, box.h), name).toBeGreaterThanOrEqual(name === "switch" ? SWITCH_MIN_PX : CONTROL_MIN_PX);
      for (const id of HOLES) expect(boxesOverlap(box, stageCell(layout, id), CLEARANCE_PX), `${name} ${id}`).toBe(false);
    }
    for (let i = 0; i < controls.length; i += 1) for (let j = i + 1; j < controls.length; j += 1) expect(boxesOverlap(controls[i][1], controls[j][1], CLEARANCE_PX), `${controls[i][0]} ${controls[j][0]}`).toBe(false);
  });

  it("keeps the dock art off the board and off the controls", () => {
    for (const [name, box] of [["holder", layout.holder], ["tester", layout.tester], ["vignette", layout.vignette], ["caption", layout.caption]] as Array<[string, Box]>) {
      expect(inside(box, stage), name).toBe(true);
      expect(boxesOverlap(box, board), name).toBe(false);
    }
    expect(boxesOverlap(layout.holder, layout.switch, CLEARANCE_PX)).toBe(false);
    expect(boxesOverlap(layout.holder, layout.stripButton)).toBe(false);
    for (const slot of DOCK_SLOTS) expect(boxesOverlap(layout.holder, layout.slots[slot], CLEARANCE_PX), slot).toBe(false);
    // The solved vignette takes the tray's place and stays clear of the switch and the strip button.
    expect(boxesOverlap(layout.vignette, layout.switch, CLEARANCE_PX)).toBe(false);
    expect(boxesOverlap(layout.vignette, layout.stripButton, CLEARANCE_PX)).toBe(false);
    expect(boxesOverlap(layout.caption, layout.stripButton, CLEARANCE_PX)).toBe(false);
    // The tester (Screens 1-2) sits where the battery and tray go (Screens 4-5): never both at once.
    expect(boxesOverlap(layout.tester, layout.stripButton, CLEARANCE_PX)).toBe(false);
  });

  it("routes both battery leads below row 10 to their own rail without crossing, for either rail pair", () => {
    for (const [plus, minus] of [["LP", "LM"], ["RP", "RM"]] as const) {
      const p = leadPath(layout, plus, "plus");
      const m = leadPath(layout, minus, "minus");
      for (const path of [p, m]) {
        expect(path).toHaveLength(4);
        // Axis-aligned, and never above the bottom edge of row 10.
        for (let i = 1; i < path.length; i += 1) expect(path[i].x === path[i - 1].x || path[i].y === path[i - 1].y).toBe(true);
        for (const pt of path) expect(pt.y).toBeGreaterThanOrEqual(layout.board.y + rowY(10) + PITCH / 2);
      }
      expect(p[3]).toEqual({ x: layout.board.x + railTerminal(plus).x, y: layout.board.y + railTerminal(plus).y });
      expect(m[3]).toEqual({ x: layout.board.x + railTerminal(minus).x, y: layout.board.y + railTerminal(minus).y });
      // Lanes differ, and neither lead's vertical runs cut through the other's lane run.
      expect(p[1].y).not.toBe(m[1].y);
      const cuts = (vertical: [typeof p[0], typeof p[0]], lane: [typeof p[0], typeof p[0]]) =>
        vertical[0].x > Math.min(lane[0].x, lane[1].x) && vertical[0].x < Math.max(lane[0].x, lane[1].x) && lane[0].y > Math.min(vertical[0].y, vertical[1].y) && lane[0].y < Math.max(vertical[0].y, vertical[1].y);
      for (const [a, b] of [[p, m], [m, p]]) {
        expect(cuts([a[0], a[1]], [b[1], b[2]]), `${plus} start`).toBe(false);
        expect(cuts([a[2], a[3]], [b[1], b[2]]), `${plus} end`).toBe(false);
      }
    }
  });
});

describe("keyboard movement on the hole grid", () => {
  it("steps one hole per arrow and stops at the edges", () => {
    expect(gridMove("e4", "ArrowRight")).toBe("f4");
    expect(gridMove("f4", "ArrowLeft")).toBe("e4");
    expect(gridMove("a4", "ArrowLeft")).toBe("x4");
    expect(gridMove("x4", "ArrowLeft")).toBe("w4");
    expect(gridMove("w4", "ArrowLeft")).toBe("w4");
    expect(gridMove("z4", "ArrowRight")).toBe("z4");
    expect(gridMove("c1", "ArrowUp")).toBe("c1");
    expect(gridMove("c10", "ArrowDown")).toBe("c10");
    expect(gridMove("c4", "ArrowDown")).toBe("c5");
    expect(gridMove("c4", "ArrowUp")).toBe("c3");
  });

  it("jumps to the row ends and to rows 1 and 10", () => {
    expect(gridMove("c4", "Home")).toBe("w4");
    expect(gridMove("c4", "End")).toBe("z4");
    expect(gridMove("c4", "PageUp")).toBe("c1");
    expect(gridMove("c4", "PageDown")).toBe("c10");
  });

  it("reaches every hole from every hole and always lands on a real hole", () => {
    for (const id of HOLES) for (const key of GRID_KEYS) expect(HOLES).toContain(gridMove(id, key));
    const seen = new Set<HoleId>(["w1"]);
    const queue: HoleId[] = ["w1"];
    while (queue.length) {
      const at = queue.shift()!;
      for (const key of GRID_KEYS) {
        const next = gridMove(at, key);
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    expect(seen.size).toBe(140);
  });

  it("knows a step over the trench, and that such a step never stays on one strip", () => {
    expect(crossedTrench("e4", "f4")).toBe(true);
    expect(crossedTrench("f9", "e9")).toBe(true);
    expect(crossedTrench("d4", "e4")).toBe(false);
    expect(crossedTrench("e4", "e5")).toBe(false);
    expect(crossedTrench("x4", "a4")).toBe(false);
    for (const id of HOLES) for (const key of GRID_KEYS) {
      const next = gridMove(id, key);
      if (crossedTrench(id, next)) expect(sameStrip(id, next)).toBe(false);
    }
    expect(colOf("e4")).toBe("e");
  });
});
