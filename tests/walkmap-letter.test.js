import { test } from "node:test";
import assert from "node:assert/strict";
import { HOME_REACH, LETTER_REACH, SHOP_REACH, arrivedAtShop, arrivedHome, canOpenLetter, readSteps, repairWaiting, tappedLetter } from "../lib/walkmap-letter.js";

const letter = { at: [100, 100] };
const shop = { at: [500, 500] };

test("the letter opens only when Haris stands next to it or it is tapped", () => {
  assert.ok(canOpenLetter(letter, { x: 100 + LETTER_REACH, y: 100 }));
  assert.ok(!canOpenLetter(letter, { x: 100 + LETTER_REACH + 1, y: 100 }));
  assert.ok(tappedLetter(letter, { x: 104, y: 98 }));
  assert.ok(!tappedLetter(letter, { x: 130, y: 100 }));
});

test("the shop counts only after the letter is read and only once", () => {
  const outside = { x: 500 + SHOP_REACH, y: 500 };
  assert.ok(!arrivedAtShop(shop, [], outside));
  assert.ok(arrivedAtShop(shop, ["letter"], outside));
  assert.ok(!arrivedAtShop(shop, ["letter"], { x: 600, y: 500 }));
  assert.ok(!arrivedAtShop(shop, ["letter", "shop"], outside));
});

test("saved steps keep the order and drop a shop visit without the letter", () => {
  assert.deepEqual(readSteps(["shop", "letter", "x"]), ["letter", "shop"]);
  assert.deepEqual(readSteps(["shop"]), []);
  assert.deepEqual(readSteps(null), []);
  assert.deepEqual(readSteps(["repaired", "shop", "letter"]), ["letter", "shop", "repaired"]);
  assert.deepEqual(readSteps(["letter", "repaired"]), ["letter"]);
});

test("the repair lesson waits at the shop once it has been visited (#407)", () => {
  const outside = { x: 500, y: 500 + SHOP_REACH };
  assert.ok(repairWaiting(shop, ["letter", "shop"], outside));
  assert.ok(!repairWaiting(shop, ["letter"], outside));
  assert.ok(!repairWaiting(shop, ["letter", "shop", "repaired"], outside));
  assert.ok(!repairWaiting(shop, ["letter", "shop"], { x: 0, y: 0 }));
});

test("walking home counts only after the bike is mended (#407)", () => {
  const home = { at: [100, 100] };
  const inside = { x: 100, y: 100 + HOME_REACH };
  assert.ok(!arrivedHome(home, ["letter", "shop"], inside));
  assert.ok(arrivedHome(home, ["letter", "shop", "repaired"], inside));
  assert.ok(!arrivedHome(home, ["letter", "shop", "repaired", "home"], inside));
  assert.ok(!arrivedHome(home, ["letter", "shop", "repaired"], { x: 300, y: 300 }));
  assert.deepEqual(readSteps(["home", "repaired", "shop", "letter"]), ["letter", "shop", "repaired", "home"]);
});
