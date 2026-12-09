/** Tests for the walkable map: sliding along walls, the camera, the joystick and keys. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { cameraOrigin, extendTrail, facingFor, isSteeringKey, joystickVector, keyVector, maskWalkable, positionKey, readPosition, savedPositionRows, step, trailPoint } from "../lib/walkmap.js";

const openField = () => true;
const wallAtX = (wall) => (x) => x < wall;

test("walking moves by the direction times the distance", () => {
  assert.deepEqual(step({ x: 10, y: 10 }, { x: 1, y: 0 }, 5, openField), { x: 15, y: 10 });
});

test("a wall straight ahead stops the walk", () => {
  assert.deepEqual(step({ x: 10, y: 10 }, { x: 1, y: 0 }, 5, wallAtX(12)), { x: 10, y: 10 });
});

test("walking diagonally into a wall slides along it", () => {
  assert.deepEqual(step({ x: 10, y: 10 }, { x: 1, y: 1 }, 4, wallAtX(12)), { x: 10, y: 14 });
});

test("the camera centres on the walker", () => {
  assert.deepEqual(cameraOrigin({ x: 500, y: 400 }, { width: 200, height: 100 }, { width: 1000, height: 800 }), { x: 400, y: 350 });
});

test("the camera never shows past the map's edges", () => {
  const view = { width: 200, height: 100 };
  const map = { width: 1000, height: 800 };
  assert.deepEqual(cameraOrigin({ x: 10, y: 10 }, view, map), { x: 0, y: 0 });
  assert.deepEqual(cameraOrigin({ x: 995, y: 795 }, view, map), { x: 800, y: 700 });
});

test("the joystick gives a direction no longer than one", () => {
  assert.deepEqual(joystickVector(0, -80, 40), { x: 0, y: -1 });
});

test("a short drag, a third of the joystick, already walks at full speed (#354)", () => {
  assert.deepEqual(joystickVector(12, 0, 40), { x: 1, y: 0 });
  assert.deepEqual(joystickVector(6, 0, 40), { x: 0.5, y: 0 });
});

test("a tiny joystick nudge is ignored", () => {
  assert.deepEqual(joystickVector(2, 1, 40), { x: 0, y: 0 });
});

test("arrow keys and WASD both steer, and diagonals are not faster", () => {
  assert.deepEqual(keyVector(new Set(["ArrowUp"])), { x: 0, y: -1 });
  assert.deepEqual(keyVector(new Set(["d"])), { x: 1, y: 0 });
  const diagonal = keyVector(new Set(["ArrowDown", "ArrowLeft"]));
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 1e-9);
});

test("the walker faces the way he mostly moves, and keeps facing it when standing still", () => {
  assert.equal(facingFor({ x: 0.9, y: 0.3 }, "down"), "right");
  assert.equal(facingFor({ x: -0.2, y: -0.8 }, "down"), "up");
  assert.equal(facingFor({ x: 0, y: 0 }, "left"), "left");
});

test("only arrow keys and WASD count as steering keys", () => {
  assert.equal(isSteeringKey("W"), true);
  assert.equal(isSteeringKey("ArrowLeft"), true);
  assert.equal(isSteeringKey("Enter"), false);
});

/** One byte per mask pixel from rows where "#" is blocked and "." is walkable. */
function maskData(rows) {
  return Uint8Array.from(rows.join("").split(""), (cell) => (cell === "#" ? 0 : 1));
}

test("a street one pixel wide between buildings is walkable (regression #335)", () => {
  const rows = ["#.#", "#.#", "#.#"];
  const isWalkable = maskWalkable(maskData(rows), 3, 3);
  assert.equal(isWalkable(1.5, 1.5), true);
  assert.equal(isWalkable(0.5, 1.5), false);
});

test("outside the map is never walkable", () => {
  const isWalkable = maskWalkable(maskData(["..", ".."]), 2, 2);
  assert.equal(isWalkable(-0.5, 1), false);
  assert.equal(isWalkable(1, 2.5), false);
});

test("walking straight into a slanted wall glides along it (#339)", () => {
  const belowDiagonal = (x, y) => y < x;
  const next = step({ x: 5, y: 4 }, { x: 0, y: 1 }, 1, belowDiagonal);
  assert.ok(next.y > 4, "moved down along the wall");
  assert.ok(belowDiagonal(next.x, next.y));
});

test("walking head-on into a flat wall still stops", () => {
  assert.deepEqual(step({ x: 10, y: 10 }, { x: 1, y: 0 }, 5, (x) => x < 12), { x: 10, y: 10 });
});

test("the trail remembers where the walker has been, without standing-still repeats (#344)", () => {
  let trail = [];
  for (const x of [0, 0, 5, 10]) trail = extendTrail(trail, { x, y: 0 }, 10);
  assert.deepEqual(trail, [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 10, y: 0 }]);
});

test("the trail keeps only its newest points", () => {
  let trail = [];
  for (let x = 0; x < 20; x += 2) trail = extendTrail(trail, { x, y: 0 }, 4);
  assert.equal(trail.length, 4);
  assert.deepEqual(trail.at(-1), { x: 18, y: 0 });
});

test("a follower walks the given distance behind along the trail, and waits while it is shorter", () => {
  const trail = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }];
  assert.deepEqual(trailPoint(trail, 5), { x: 10, y: 5 });
  assert.deepEqual(trailPoint(trail, 15), { x: 5, y: 0 });
  assert.equal(trailPoint(trail, 50), null);
});

test("a saved position round-trips through the crossword map's string rows (#350)", () => {
  assert.equal(positionKey("17-karta"), "17-karta|position");
  assert.deepEqual(savedPositionRows({ x: 2654.4, y: 1184.6 }), ["2654,1185"]);
  assert.deepEqual(readPosition(["2654,1185"]), { x: 2654, y: 1185 });
});

test("a missing or broken saved position reads as none", () => {
  assert.equal(readPosition(null), null);
  assert.equal(readPosition([]), null);
  assert.equal(readPosition(["abc"]), null);
  assert.equal(readPosition(["12"]), null);
});
