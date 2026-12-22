import { test } from "node:test";
import assert from "node:assert/strict";
import { ENDING_STEPS, canOpenEndLetter, canSleep, isDay, nextEnding, reachedEnding, readEnding } from "../lib/walkmap-sneak-ending.js";

const ending = { home: [100, 100], shop: { at: [500, 500], says: "Tack" }, letter: { at: [100, 110], text: "Brev" } };

test("only the saved steps in order count, beside the bike numbers (#423)", () => {
  assert.deepEqual(readEnding(["0", "3", "home", "shop"]), ["home"]);
  assert.deepEqual(readEnding(["home", "slept", "shop", "letter"]), ENDING_STEPS);
  assert.deepEqual(readEnding(null), []);
  assert.equal(nextEnding(ENDING_STEPS), null);
});

test("home first, then sleep, then day at the shop and the letter at home (#423)", () => {
  assert.equal(reachedEnding(ending, [], { x: 110, y: 100 }, false), "home");
  assert.equal(reachedEnding(ending, [], { x: 200, y: 100 }, true), null);
  assert.ok(canSleep(ending, ["home"], { x: 100, y: 100 }));
  assert.ok(!canSleep(ending, ["home", "slept"], { x: 100, y: 100 }));
  assert.ok(!isDay(["home"]) && isDay(["home", "slept"]));
  assert.equal(reachedEnding(ending, ["home", "slept"], { x: 500, y: 520 }, false), null);
  assert.equal(reachedEnding(ending, ["home", "slept"], { x: 500, y: 520 }, true), "shop");
  assert.ok(!canOpenEndLetter(ending, ["home", "slept"], { x: 100, y: 110 }));
  assert.ok(canOpenEndLetter(ending, ["home", "slept", "shop"], { x: 100, y: 110 }));
});
