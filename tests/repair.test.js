import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BURST_EVERY, CENTRE, GLUE_RANGE, HOLE_TOLERANCE, GRIP_RADIUS, PRESSURE_RANGE, PUMP_HOLD_SECONDS, PUMP_STROKE, SAND_DISTANCE, SAND_RADIUS, STEPS,
  bubblesShowing, foundHole, glueResult, canTurn, holeAt, nextStep, patchSits, pumped, pumpedEnough, sanded, sandsHole, turnBetween,
} from "../lib/repair.js";

test("the lesson goes through every step in order and then ends", () => {
  assert.equal(nextStep(STEPS[0]), STEPS[1]);
  assert.equal(nextStep(STEPS.at(-1)), null);
});

test("the wheel turns from anywhere but the hub, measured the short way round (#411)", () => {
  assert.ok(canTurn({ x: CENTRE.x + GRIP_RADIUS, y: CENTRE.y }));
  assert.ok(canTurn({ x: CENTRE.x + 140, y: CENTRE.y + 70 }));
  assert.ok(!canTurn({ x: CENTRE.x + GRIP_RADIUS - 1, y: CENTRE.y }));
  const right = { x: CENTRE.x + 50, y: CENTRE.y };
  const below = { x: CENTRE.x, y: CENTRE.y + 50 };
  assert.ok(Math.abs(turnBetween(right, below) - Math.PI / 2) < 1e-9);
  assert.ok(Math.abs(turnBetween(below, right) + Math.PI / 2) < 1e-9);
});

test("bubbles show only in short bursts and the hole is found close to them", () => {
  assert.ok(bubblesShowing(0.1));
  assert.ok(!bubblesShowing(BURST_EVERY / 2));
  assert.ok(bubblesShowing(BURST_EVERY + 0.1));
  assert.ok(holeAt(() => 0) >= 70 && holeAt(() => 0.999) <= 230);
  assert.ok(foundHole(120, 120 + HOLE_TOLERANCE));
  assert.ok(!foundHole(120, 121 + HOLE_TOLERANCE));
});

test("only rubbing on the hole sands it, up to done", () => {
  assert.ok(sandsHole({ x: CENTRE.x + SAND_RADIUS, y: CENTRE.y }));
  assert.ok(!sandsHole({ x: CENTRE.x + SAND_RADIUS + 1, y: CENTRE.y }));
  assert.equal(sanded(SAND_DISTANCE / 2), 0.5);
  assert.equal(sanded(SAND_DISTANCE * 2), 1);
});

test("glue must be just enough, and the patch must sit on the hole", () => {
  assert.equal(glueResult(GLUE_RANGE[0] - 1), "low");
  assert.equal(glueResult(GLUE_RANGE[0]), "ok");
  assert.equal(glueResult(GLUE_RANGE[1] + 1), "over");
  assert.ok(patchSits({ x: CENTRE.x + 5, y: CENTRE.y + 5 }));
  assert.ok(!patchSits({ x: CENTRE.x + 20, y: CENTRE.y }));
});

test("pumping: strokes add, the leak takes, too much bursts and the green zone must be held", () => {
  const start = { pressure: 0, steady: 0 };
  assert.equal(pumped(start, 0, 2).pressure, 2 * PUMP_STROKE);
  assert.ok(pumped({ pressure: 50, steady: 0 }, 1).pressure < 50);
  assert.deepEqual(pumped({ pressure: PRESSURE_RANGE[1], steady: 1 }, 0, 1), { pressure: 0, steady: 0, burst: true });
  let pump = { pressure: PRESSURE_RANGE[0] + 15, steady: 0 };
  for (let i = 0; i < 6; i += 1) pump = pumped(pump, 0.5, i % 2);
  assert.ok(pump.steady > 0);
  assert.equal(pumpedEnough({ pressure: 70, steady: PUMP_HOLD_SECONDS }), true);
  assert.equal(pumped({ pressure: 70, steady: 2 }, 0.1).steady > 2, true);
  assert.equal(pumped({ pressure: 10, steady: 2 }, 0.1).steady, 0);
});
