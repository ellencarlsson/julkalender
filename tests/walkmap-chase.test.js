import { test } from "node:test";
import assert from "node:assert/strict";
import { carSees, chaseStep, isCaught, policeCarAt, runnerStep, shortcut } from "../lib/walkmap-chase.js";

const open = () => true;
const wallAtX50 = (x, y) => !(x > 45 && x < 55 && y < 90);

test("the officer runs along the trail at his speed", () => {
  const trail = [{ x: 0, y: 0 }, { x: 100, y: 0 }];
  const next = chaseStep({ position: { x: 0, y: 0 }, index: 0 }, trail, 30, wallAtX50);
  assert.deepEqual(next.position, { x: 30, y: 0 });
});

test("the officer cuts straight to the newest trail point he can see", () => {
  const trail = [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 }, { x: 100, y: 0 }];
  assert.equal(shortcut(trail, 0, { x: 0, y: 0 }, open), 3);
  assert.equal(shortcut(trail, 0, { x: 0, y: 0 }, wallAtX50), 1);
});

test("the officer stops at the end of the trail and catches Haris close by", () => {
  const trail = [{ x: 0, y: 0 }, { x: 20, y: 0 }];
  const next = chaseStep({ position: { x: 0, y: 0 }, index: 0 }, trail, 500, open);
  assert.deepEqual(next, { position: { x: 20, y: 0 }, index: 1 });
  assert.equal(isCaught(next.position, { x: 25, y: 0 }), true);
  assert.equal(isCaught(next.position, { x: 60, y: 0 }), false);
});

test("a running officer runs at Haris only when he is close", () => {
  assert.deepEqual(runnerStep({ x: 0, y: 0 }, { x: 100, y: 0 }, 20, open), { x: 20, y: 0 });
  assert.deepEqual(runnerStep({ x: 0, y: 0 }, { x: 400, y: 0 }, 20, open), { x: 0, y: 0 });
});

test("a police car drives its route and catches Haris in front of it, not behind", () => {
  const car = policeCarAt({ route: [[0, 0], [1000, 0]], speed: 100 }, 2);
  assert.equal(Math.round(car.x), 200);
  assert.equal(carSees(car, { x: 250, y: 0 }, open), true);
  assert.equal(carSees(car, { x: 150, y: 0 }, open), false);
});
