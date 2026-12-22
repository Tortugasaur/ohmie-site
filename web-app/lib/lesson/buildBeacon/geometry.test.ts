// Build a Beacon geometry: Darren's shared 654 x 472 breadboard map (the same map Lesson 5 uses). 44 px tiled hole
// cells with no overlap, the trench gap, both stage layouts inside their budgets, control sizes and clearances, the
// cutaway copper registered to the holes, lead routing and keyboard movement.
import { describe, expect, it } from "vitest";
import { COLS, HOLES, RAILS, ROWS, STRIPS, colOf, holesOf, rowOf, sameStrip, type HoleId } from "./board";
import {
  BODY_REACH,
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
  actionSlot,
  jumperD,
  leadFerrule,
  FERRULE_STROKE,
  RAIL_CUE,
  RAIL_STRIPE_DX,
  RAIL_STRIPE_W,
  railCueBox,
  partNear,
  railNameLength,
  railNameSpot,
  railPairLabel,
  MAX_SCALE,
  PITCH,
  STACK_BELOW_PX,
  STACKED_QUERY,
  layoutFor,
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
    // Fourth repair: from 1200 to 1279 px wide a window tall enough for the stacked stage takes it at full size,
    // where the landscape stage would shrink its 44 px holes.
    expect([layoutFor(1024, 768), layoutFor(1199, 640), layoutFor(1200, 800), layoutFor(1240, 768), layoutFor(1279, 900)]).toEqual(["stacked", "stacked", "stacked", "stacked", "stacked"]);
    expect([layoutFor(1200, 640), layoutFor(1279, 767), layoutFor(1280, 640), layoutFor(1280, 800), layoutFor(1440, 900)]).toEqual(["landscape", "landscape", "landscape", "landscape", "landscape"]);
    expect(STACKED_QUERY).toBe("(max-width: 1199px), (max-width: 1279px) and (min-height: 768px)");
    // Screen 3's caption has room for three lines when stacked, inside the stage, off the board, 8 px off the button.
    expect(inside(layout.zoneCaption, stage)).toBe(true);
    expect(boxesOverlap(layout.zoneCaption, board)).toBe(false);
    expect(boxesOverlap(layout.zoneCaption, layout.stripButton, CLEARANCE_PX)).toBe(false);
    expect(layout.zoneCaption.h).toBeGreaterThanOrEqual(layout.id === "stacked" ? 60 : 40);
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

describe("a rail's cue outline (Neon e6465, Darren e6464)", () => {
  it("stays clear of the lead ferrule, the rail stripe and every hole recess, stroke widths included", () => {
    const half = RAIL_CUE.stroke / 2;
    for (const rail of RAILS) {
      const cue = railCueBox(rail);
      const holes = holesOf(rail).map(holePoint);
      const cx = holes[0].x;
      // Around every hole of the rail, with air between the outline's inner edge and each recess.
      expect(cue.x + cue.w / 2).toBe(cx);
      expect(cue.x + half).toBeLessThanOrEqual(cx - HOLE_RECESS / 2 - 1);
      expect(cue.y + half).toBeLessThanOrEqual(holes[0].y - HOLE_RECESS / 2 - 1);
      expect(cue.y + cue.h - half).toBeGreaterThanOrEqual(holes[9].y + HOLE_RECESS / 2 + 1);
      // Above the ferrule under row 10: at least 1 px between the outline's outer edge and the ferrule's own edge.
      const f = leadFerrule(rail);
      expect(f.y - FERRULE_STROKE / 2 - (cue.y + cue.h + half)).toBeGreaterThanOrEqual(1);
      // Beside the stripe, at its heaviest (the battery's own rail): at least 1 px between the two strokes.
      const stripe = cx + RAIL_STRIPE_DX[rail];
      const gap = RAIL_STRIPE_DX[rail] > 0 ? stripe - RAIL_STRIPE_W.battery / 2 - (cue.x + cue.w + half) : cue.x - half - (stripe + RAIL_STRIPE_W.battery / 2);
      expect(gap).toBeGreaterThanOrEqual(1);
      // Inside its own column's cell, so it never reads as the next rail's.
      expect(cue.x - half).toBeGreaterThan(cx - PITCH / 2);
      expect(cue.x + cue.w + half).toBeLessThan(cx + PITCH / 2);
    }
  });
});

describe.each(Object.values(LAYOUTS))("the $id stage: power, actions and part presses", (layout) => {
  const stage: Box = { x: 0, y: 0, w: layout.w, h: layout.h };

  it("ends each lead in a ferrule under its own rail's row 10 hole and no other", () => {
    for (const rail of RAILS) {
      const f = leadFerrule(rail);
      const last = holePoint(holesOf(rail)[9]);
      // Centred on the rail's column, starting just below the hole's recess and ending on the lead's terminal.
      expect(f.x + f.w / 2).toBe(last.x);
      expect(f.y).toBeGreaterThan(last.y + HOLE_RECESS / 2);
      expect(f.y - (last.y + HOLE_RECESS / 2)).toBeLessThanOrEqual(6);
      expect(f.y + f.h).toBe(railTerminal(rail).y);
      expect(f.h).toBeGreaterThanOrEqual(8);
      // Inside its own column's cell width: it can never be read as the neighbouring rail's.
      for (const other of RAILS) if (other !== rail) expect(Math.abs(f.x + f.w / 2 - railTerminal(other).x)).toBeGreaterThanOrEqual(PITCH);
      const side = rail[1] === "P" ? "plus" : "minus";
      const path = leadPath(layout, rail, side);
      expect(path[3]).toEqual({ x: layout.board.x + f.x + f.w / 2, y: layout.board.y + f.y + f.h });
    }
  });

  it("leaves the holder from inside the holder, and never points right-rail power at the left rails", () => {
    for (const side of ["left", "right"] as const) for (const lead of ["plus", "minus"] as const) {
      const from = layout.leadFrom[side][lead];
      expect(from.x, `${side} ${lead}`).toBeGreaterThanOrEqual(layout.holder.x + 8);
      expect(from.x, `${side} ${lead}`).toBeLessThanOrEqual(layout.holder.x + layout.holder.w - 8);
      expect([layout.holder.y, layout.holder.y + layout.holder.h]).toContain(from.y);
    }
    expect(Math.abs(layout.leadFrom.right.plus.x - layout.leadFrom.right.minus.x)).toBeGreaterThanOrEqual(20);
    if (layout.id === "stacked") {
      // The holder sits under the left rails here. Left power rises straight into them; right power leaves to the
      // right of both left rail columns.
      expect(layout.leadFrom.left.plus.x).toBe(colX("w"));
      expect(layout.leadFrom.left.minus.x).toBe(colX("x"));
      expect([layout.leadFrom.right.plus.x, layout.leadFrom.right.minus.x]).toEqual([122, 146]);
      for (const lead of ["plus", "minus"] as const) expect(layout.leadFrom.right[lead].x).toBeGreaterThan(colX("x") + PITCH / 2);
      // The lead nearer the board's right side leaves on the right, so the two never cross on their way out.
      expect(leadPath(layout, "RM", "minus")[0].x).toBeGreaterThan(leadPath(layout, "RP", "plus")[0].x);
    }
  });

  it("prints each rail pair's name between its own two columns", () => {
    expect(railPairLabel("left").x).toBe((colX("w") + colX("x")) / 2);
    expect(railPairLabel("right").x).toBe((colX("y") + colX("z")) / 2);
    expect(railPairLabel("left").y).toBe((rowY(1) + rowY(10)) / 2);
    // Under the fort clip the name moves to the middle of the open rows, with room for its upright text.
    const clipped = railPairLabel("left", [1, 2, 3, 4]);
    expect(clipped.y).toBe((rowY(5) + rowY(10)) / 2);
    expect(clipped.y - 90).toBeGreaterThan(coverBox([1, 2, 3, 4])!.y + coverBox([1, 2, 3, 4])!.h);
    expect(clipped.y + 90).toBeLessThan(BOARD_H);
  });

  it("lays the action row out in equal 44 px buttons, 8 px apart, inside the stage and clear of the holes", () => {
    expect(inside(layout.actions, stage)).toBe(true);
    for (const id of HOLES) expect(boxesOverlap(layout.actions, stageCell(layout, id), CLEARANCE_PX), id).toBe(false);
    for (const slot of DOCK_SLOTS) expect(boxesOverlap(layout.actions, layout.slots[slot], CLEARANCE_PX), slot).toBe(false);
    expect(boxesOverlap(layout.actions, layout.switch, CLEARANCE_PX)).toBe(false);
    expect(boxesOverlap(layout.actions, layout.holder, CLEARANCE_PX)).toBe(false);
    for (const count of [3, 4]) {
      const slots = Array.from({ length: count }, (_, i) => actionSlot(layout, i, count));
      for (const [i, box] of slots.entries()) {
        expect(inside(box, layout.actions)).toBe(true);
        expect(Math.min(box.w, box.h)).toBeGreaterThanOrEqual(CONTROL_MIN_PX);
        if (i > 0) expect(box.x - (slots[i - 1].x + slots[i - 1].w)).toBeCloseTo(CLEARANCE_PX, 6);
      }
      expect(slots[0].x).toBe(layout.actions.x);
      expect(slots[count - 1].x + slots[count - 1].w).toBeCloseTo(layout.actions.x + layout.actions.w, 6);
    }
    // Cancel and the placing line: one place, then the other three as one.
    const cancel = actionSlot(layout, 0, 4);
    const line = actionSlot(layout, 1, 4, 3);
    expect(line.x - (cancel.x + cancel.w)).toBeCloseTo(CLEARANCE_PX, 6);
    expect(line.x + line.w).toBeCloseTo(layout.actions.x + layout.actions.w, 6);
  });
});

describe("a press on a seated part's body", () => {
  const placed = { resistor: { a: "w3", b: "a3" }, led: { a: "c3", b: "c5" }, jumper1: { a: "e5", b: "x5" }, jumper2: { a: "d7", b: "g7" } } as const;
  const mid = (a: HoleId, b: HoleId) => ({ x: (holePoint(a).x + holePoint(b).x) / 2, y: (holePoint(a).y + holePoint(b).y) / 2 });

  it("finds the part whose body the press lands on", () => {
    expect(partNear(placed, mid("w3", "a3"))).toBe("resistor");
    expect(partNear(placed, holePoint("x3"))).toBe("resistor");
    expect(partNear(placed, holePoint("c4"))).toBe("led");
    expect(partNear(placed, { x: holePoint("c4").x + BODY_REACH, y: holePoint("c4").y })).toBe("led");
    // Over the trench, where there is no hole.
    expect(partNear(placed, { x: TRENCH.x + TRENCH.w / 2, y: rowY(7) + 14 })).toBe("jumper2");
  });

  it("follows a jumper's arc, not the straight line between its holes", () => {
    const d = jumperD("e5", "x5");
    const [, cx, cy] = d.match(/Q ([\d.-]+) ([\d.-]+)/)!.map(Number);
    const a = holePoint("e5");
    const b = holePoint("x5");
    const top = { x: 0.25 * a.x + 0.5 * cx + 0.25 * b.x, y: 0.25 * a.y + 0.5 * cy + 0.25 * b.y };
    expect(Math.abs(top.y - a.y)).toBeGreaterThan(10);
    expect(partNear({ jumper1: placed.jumper1 }, top)).toBe("jumper1");
    expect(partNear({ jumper1: placed.jumper1 }, { x: top.x, y: top.y + (top.y > a.y ? 1 : -1) * (BODY_REACH + 1) })).toBeNull();
  });

  it("finds nothing away from every part, and takes the nearest of two", () => {
    expect(partNear(placed, holePoint("h1"))).toBeNull();
    expect(partNear(placed, holePoint("a9"))).toBeNull();
    expect(partNear({}, holePoint("c4"))).toBeNull();
    expect(partNear(placed, { x: holePoint("c4").x + BODY_REACH + 1, y: holePoint("c4").y })).toBeNull();
    const two = { resistor: { a: "a1", b: "e1" }, led: { a: "a2", b: "e2" } } as const;
    expect(partNear(two, { x: holePoint("c1").x, y: holePoint("c1").y + 12 })).toBe("resistor");
    expect(partNear(two, { x: holePoint("c2").x, y: holePoint("c2").y - 12 })).toBe("led");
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

describe("rail pair names keep clear of parts that cross the rails", () => {
  const LEFT = "Left rails powered (+ / −)";
  const len = railNameLength(LEFT);
  it("stays home on an empty board and moves to a clear stretch when a part crosses", () => {
    expect(railNameSpot("left", [], [], len)).toEqual(railPairLabel("left"));
    for (const seats of [[{ a: "w6", b: "a6" }], [{ a: "w9", b: "x9" }], [{ a: "w6", b: "a6" }, { a: "w9", b: "x9" }]] as const) {
      for (const blocked of [[], [1, 2, 3, 4]]) {
        const at = railNameSpot("left", blocked, seats, len);
        if (blocked.length && seats.length === 2) {
          expect(at).toBeNull();
          continue;
        }
        expect(at).not.toBeNull();
        for (const seat of seats) expect(Math.abs(at!.y - rowY(Number(seat.a.slice(1))))).toBeGreaterThanOrEqual(len / 2 + PITCH / 2);
        if (blocked.length) expect(at!.y - len / 2).toBeGreaterThanOrEqual(coverBox(blocked)!.y + coverBox(blocked)!.h);
        expect(at!.y + len / 2).toBeLessThanOrEqual(rowY(10) + PITCH / 2);
      }
    }
    // A part that stays on one side of the pair's centre line does not move the name.
    expect(railNameSpot("left", [], [{ a: "x5", b: "c5" }, { a: "g6", b: "z6" }], len)).toEqual(railPairLabel("left"));
    expect(railNameSpot("right", [], [{ a: "g6", b: "z6" }], railNameLength("Unpowered side rail"))!.y).not.toBe(railPairLabel("right").y);
  });
});
