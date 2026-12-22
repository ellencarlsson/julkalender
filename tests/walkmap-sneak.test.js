import { test } from "node:test";
import assert from "node:assert/strict";
import { BIKE_REACH, CAR_SIGHT_HALF_ANGLE, CAR_SIGHT_RANGE, SIGHT_RANGE, bikeInReach, readFlat, reviveKey, routeLength, sees, walkerAt } from "../lib/walkmap-sneak.js";

const route = [[0, 0], [100, 0], [100, 50]];

test("a person walks the route to its end and back again", () => {
  assert.equal(routeLength(route), 150);
  assert.deepEqual(walkerAt(route, 40), { x: 40, y: 0, direction: { x: 1, y: 0 } });
  assert.deepEqual(walkerAt(route, 120), { x: 100, y: 20, direction: { x: 0, y: 1 } });
  assert.deepEqual(walkerAt(route, 190), { x: 100, y: 10, direction: { x: -0, y: -1 } });
  assert.deepEqual(walkerAt(route, 260), { x: 40, y: 0, direction: { x: -1, y: -0 } });
  assert.deepEqual(walkerAt(route, 340), walkerAt(route, 40));
});

test("a person sees what is close and in front, not behind them or behind a house", () => {
  const viewer = { x: 0, y: 0, direction: { x: 1, y: 0 } };
  assert.ok(sees(viewer, { x: SIGHT_RANGE - 1, y: 0 }));
  assert.ok(!sees(viewer, { x: SIGHT_RANGE + 1, y: 0 }));
  assert.ok(!sees(viewer, { x: -10, y: 0 }));
  assert.ok(!sees(viewer, { x: 10, y: 20 }));
  assert.ok(!sees(viewer, { x: 30, y: 0 }, (x) => x < 15 || x > 20));
});

test("a car's headlights reach further but in a narrower cone (#401)", () => {
  const car = { x: 0, y: 0, direction: { x: 1, y: 0 } };
  const headlights = (target) => sees(car, target, undefined, CAR_SIGHT_RANGE, CAR_SIGHT_HALF_ANGLE);
  assert.ok(headlights({ x: CAR_SIGHT_RANGE - 1, y: 0 }));
  assert.ok(!sees(car, { x: CAR_SIGHT_RANGE - 1, y: 0 }));
  assert.ok(!headlights({ x: 20, y: 20 }));
  assert.ok(sees(car, { x: 20, y: 15 }));
});

test("only a bike that is close and still whole can be punctured", () => {
  const bikes = [[0, 0], [5, 0], [100, 100]];
  assert.equal(bikeInReach(bikes, [], { x: 4, y: 0 }), 1);
  assert.equal(bikeInReach(bikes, [1], { x: 4, y: 0 }), 0);
  assert.equal(bikeInReach(bikes, [], { x: 50, y: 50 }), -1);
  assert.equal(bikeInReach(bikes, [], { x: 100 + BIKE_REACH, y: 100 }), 2);
});

test("saved punctured bikes keep only known bike numbers", () => {
  assert.deepEqual(readFlat(["0", "2", "2", "7", "x"], 3), [0, 2]);
  assert.deepEqual(readFlat(null, 3), []);
});

test("each chokladboll eaten to carry on uses a new key (#426)", () => {
  const used = new Set(["24-k|fortsatt-0", "24-k|fortsatt-1"]);
  assert.equal(reviveKey("24-k", (key) => used.has(key)), "24-k|fortsatt-2");
  assert.equal(reviveKey("24-k", () => false), "24-k|fortsatt-0");
});
