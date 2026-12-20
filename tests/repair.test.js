import { test } from "node:test";
import assert from "node:assert/strict";
import { HOLE_TOLERANCE, PRESSURE_RANGE, SAND_DISTANCE, STEPS, foundHole, holeAt, nextStep, pressureAfter, pumpResult, sanded } from "../lib/repair.js";

test("the lesson goes through every step in order and then ends", () => {
  assert.equal(nextStep(STEPS[0]), STEPS[1]);
  assert.equal(nextStep("pump"), null);
});

test("the hole lies inside the tub and is found by a tap near the bubbles", () => {
  assert.equal(holeAt(() => 0), 70);
  assert.equal(holeAt(() => 0.999), 230);
  assert.ok(foundHole(120, 120 + HOLE_TOLERANCE));
  assert.ok(!foundHole(120, 121 + HOLE_TOLERANCE));
});

test("sanding fills up with rubbing and stops at done", () => {
  assert.equal(sanded(SAND_DISTANCE / 2), 0.5);
  assert.equal(sanded(SAND_DISTANCE * 3), 1);
});

test("letting go of the pump: too little, just right or burst", () => {
  assert.ok(pressureAfter(0, 1) > 0);
  assert.equal(pumpResult(PRESSURE_RANGE[0] - 1), "low");
  assert.equal(pumpResult(PRESSURE_RANGE[0]), "ok");
  assert.equal(pumpResult(PRESSURE_RANGE[1]), "ok");
  assert.equal(pumpResult(PRESSURE_RANGE[1] + 1), "burst");
});
