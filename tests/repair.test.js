import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BURST_EVERY, CENTRE, GLUE_RANGE, GRIP_RADIUS, HOLE_TOLERANCE, PRESSURE_RANGE, PUMP_HOLD_SECONDS, PUMP_STROKE, SAND_DISTANCE, SAND_MAX_SPEED,
  SAND_RADIUS, STEPS, TURNS_NEEDED, TURN_DIRECTION, bubblesShowing, canTurn, foundHole, gentleRub, glueResult, holeAt, nextStep, patchSits,
  pumped, pumpedEnough, sanded, sandsHole, tubeShift, turnBetween, turnShare,
} from "../lib/repair.js";

test("the lesson goes through every step in order and then ends", () => {
  assert.equal(nextStep(STEPS[0]), STEPS[1]);
  assert.equal(nextStep(STEPS.at(-1)), null);
});

test("the wheel turns from anywhere but the hub, measured the short way round", () => {
  assert.ok(canTurn({ x: CENTRE.x + GRIP_RADIUS, y: CENTRE.y }));
  assert.ok(!canTurn({ x: CENTRE.x + GRIP_RADIUS - 1, y: CENTRE.y }));
  const right = { x: CENTRE.x + 50, y: CENTRE.y };
  const below = { x: CENTRE.x, y: CENTRE.y + 50 };
  assert.ok(Math.abs(turnBetween(right, below) - Math.PI / 2) < 1e-9);
});

test("only turning the way of the arrow moves the tyre, one and a half turns (#414)", () => {
  assert.equal(turnShare(-TURNS_NEEDED / 2, TURN_DIRECTION.tyre), 0.5);
  assert.equal(turnShare(TURNS_NEEDED / 2, TURN_DIRECTION.tyre), 0);
  assert.equal(turnShare(TURNS_NEEDED * 2, TURN_DIRECTION.refit), 1);
});

test("the tube drifts, and the hole is found where it is right now (#414)", () => {
  assert.equal(tubeShift(0), 0);
  assert.notEqual(tubeShift(1), 0);
  assert.ok(holeAt(() => 0) >= 100 && holeAt(() => 0.999) <= 200);
  assert.ok(foundHole(120, 1, 120 + tubeShift(1) + HOLE_TOLERANCE));
  assert.ok(!foundHole(120, 1, 120 + tubeShift(1) + HOLE_TOLERANCE + 1));
  assert.ok(bubblesShowing(0.1));
  assert.ok(!bubblesShowing(BURST_EVERY / 2));
});

test("only gentle rubbing on the hole sands it (#414)", () => {
  assert.ok(sandsHole({ x: CENTRE.x + SAND_RADIUS, y: CENTRE.y }));
  assert.ok(!sandsHole({ x: CENTRE.x + SAND_RADIUS + 1, y: CENTRE.y }));
  assert.ok(gentleRub(SAND_MAX_SPEED / 10, 0.1));
  assert.ok(!gentleRub(SAND_MAX_SPEED, 0.5));
  assert.equal(sanded(SAND_DISTANCE / 2), 0.5);
  assert.equal(sanded(SAND_DISTANCE * 2), 1);
});

test("glue must be just enough, and the patch must sit on the hole", () => {
  assert.equal(glueResult(GLUE_RANGE[0] - 1), "low");
  assert.equal(glueResult(GLUE_RANGE[0]), "ok");
  assert.equal(glueResult(GLUE_RANGE[1] + 1), "over");
  assert.ok(patchSits({ x: CENTRE.x + 4, y: CENTRE.y + 4 }));
  assert.ok(!patchSits({ x: CENTRE.x + 10, y: CENTRE.y }));
});

test("pumping: strokes add, the leak takes, too much bursts and the green zone must be held", () => {
  assert.equal(pumped({ pressure: 0, steady: 0 }, 0, 2).pressure, 2 * PUMP_STROKE);
  assert.ok(pumped({ pressure: 50, steady: 0 }, 1).pressure < 50);
  assert.deepEqual(pumped({ pressure: PRESSURE_RANGE[1], steady: 1 }, 0, 1), { pressure: 0, steady: 0, burst: true });
  assert.ok(pumped({ pressure: 75, steady: 2 }, 0.1).steady > 2);
  assert.equal(pumped({ pressure: 10, steady: 2 }, 0.1).steady, 0);
  assert.ok(pumpedEnough({ pressure: 75, steady: PUMP_HOLD_SECONDS }));
});
