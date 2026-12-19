import { test } from "node:test";
import assert from "node:assert/strict";
import { HOLE_COUNT, LEVEL_COUNT, levelSettings, pickHole, pickPopper } from "../lib/whack.js";

test("each whack level needs more hits, shows characters shorter and more often, with more decoys", () => {
  for (let level = 2; level <= LEVEL_COUNT; level++) {
    const [before, now] = [levelSettings(level - 1), levelSettings(level)];
    assert.ok(now.goal > before.goal && now.showMs < before.showMs && now.gapMs < before.gapMs && now.decoyChance > before.decoyChance);
    assert.ok(now.maxUp >= before.maxUp);
  }
  assert.equal(levelSettings(99), levelSettings(LEVEL_COUNT));
  assert.equal(levelSettings(0), levelSettings(1));
});

test("a character only pops up from a free snow pile", () => {
  assert.equal(pickHole(() => 0, new Set([0, 1])), 2);
  assert.equal(pickHole(() => 0.999, new Set()), HOLE_COUNT - 1);
  assert.equal(pickHole(() => 0, new Set(Array.from({ length: HOLE_COUNT }, (_, index) => index))), -1);
});

test("the decoy chance decides who pops up", () => {
  assert.equal(pickPopper(() => 0.1, 0.3), "decoy");
  assert.equal(pickPopper(() => 0.5, 0.3), "target");
});
