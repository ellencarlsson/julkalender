import { test } from "node:test";
import assert from "node:assert/strict";
import { CANDY_REACH, LEVEL_COUNT, OBSTACLE_REACH, RIDER_Y, clampRider, goalText, isGoalMet, isOverGoal, levelSettings, pickCandy, pickKind, slide, spawnX, touches } from "../lib/sled.js";
import { levelsDone } from "../lib/catch.js";

test("each sled level is faster, busier and has more obstacles than the last", () => {
  for (let level = 2; level <= LEVEL_COUNT; level++) {
    const [before, now] = [levelSettings(level - 1), levelSettings(level)];
    assert.ok(now.speed > before.speed && now.spawn < before.spawn && now.obstacleChance > before.obstacleChance && now.sideSpeed > before.sideSpeed);
  }
  assert.equal(levelSettings(99), levelSettings(LEVEL_COUNT));
});

test("the rider stays on the hill and things spawn inside its edges", () => {
  assert.ok(clampRider(-20) > 0 && clampRider(120) < 100);
  assert.equal(clampRider(50), 50);
  assert.ok(spawnX(() => 0) > 0 && spawnX(() => 0.999) < 100);
  assert.equal(pickKind(() => 0.1, 0.5), "obstacle");
  assert.equal(pickKind(() => 0.9, 0.5), "candy");
});

test("a thing touches the rider only when it is close, and candy reaches further than obstacles", () => {
  assert.ok(touches(50, { x: 50, y: RIDER_Y }, OBSTACLE_REACH));
  assert.ok(!touches(50, { x: 50 + OBSTACLE_REACH + 1, y: RIDER_Y }, OBSTACLE_REACH));
  assert.ok(touches(50, { x: 50 + OBSTACLE_REACH + 1, y: RIDER_Y }, CANDY_REACH));
  assert.ok(!touches(50, { x: 50, y: RIDER_Y + 10 }, OBSTACLE_REACH));
});

test("a level game caps its saved levels at its own count", () => {
  assert.equal(levelsDone(["9"], LEVEL_COUNT), LEVEL_COUNT);
  assert.equal(levelsDone(["2"], LEVEL_COUNT), 2);
});

test("a moving obstacle slides sideways and turns back at the edges (#382)", () => {
  assert.deepEqual(slide(50, 1, 20, 0.5), { x: 60, direction: 1 });
  const atRight = slide(90, 1, 20, 0.5);
  assert.equal(atRight.direction, -1);
  assert.ok(atRight.x < 100);
  const atLeft = slide(10, -1, 20, 0.5);
  assert.equal(atLeft.direction, 1);
  assert.ok(atLeft.x > 0);
});

const CANDIES = [{ id: "polkagris", many: "polkagrisar" }, { id: "chokladboll", many: "chokladbollar" }, { id: "kanelbulle", many: "kanelbullar" }];

test("a level's goal names each candy and count (#385)", () => {
  assert.equal(goalText({ polkagris: 15 }, CANDIES), "15 polkagrisar");
  assert.equal(goalText({ polkagris: 10, chokladboll: 4 }, CANDIES), "10 polkagrisar och 4 chokladbollar");
  assert.equal(goalText({ polkagris: 8, kanelbulle: 5, chokladboll: 3 }, CANDIES), "8 polkagrisar, 5 kanelbullar och 3 chokladbollar");
});

test("a level is won with exactly the goal, and one too many of a kind loses it (#385)", () => {
  const goal = { polkagris: 2, chokladboll: 1 };
  assert.ok(!isGoalMet({ polkagris: 2 }, goal));
  assert.ok(isGoalMet({ polkagris: 2, chokladboll: 1 }, goal));
  assert.ok(!isOverGoal({ polkagris: 2 }, goal, "polkagris"));
  assert.ok(isOverGoal({ polkagris: 3 }, goal, "polkagris"));
});

test("only the level's candies fall, as often as their goal counts (#385)", () => {
  const goal = { polkagris: 3, chokladboll: 1 };
  assert.equal(pickCandy(() => 0, goal), "polkagris");
  assert.equal(pickCandy(() => 0.7, goal), "polkagris");
  assert.equal(pickCandy(() => 0.8, goal), "chokladboll");
});
