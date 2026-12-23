/** Tests for the outfit mission on the walkable map. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { arrivedHome, atTip, gotTip, isDressed, atWardrobe, isOn, listedPieces, wardrobeLeft, metGuide, outfitHintSteps, outfitShare, pieceAt, pieceHintKey, readGot } from "../lib/walkmap-outfit.js";

const items = [
  { id: "mossa", have: true },
  { id: "mask", at: [100, 100], place: "Clas Ohlson" },
  { id: "troja", at: [300, 100], place: "H&M" },
  { id: "skor", at: [300, 120], place: "Ellen" },
];

test("saved pieces keep only known pieces that were missing", () => {
  assert.deepEqual(readGot(items, ["mask", "mossa", "okänd", "mask"]), ["mask"]);
  assert.deepEqual(readGot(items, null), []);
});

test("a piece is on when owned from the start or got", () => {
  assert.equal(isOn(items[0], []), true);
  assert.equal(isOn(items[1], []), false);
  assert.equal(isOn(items[1], ["mask"]), true);
});

test("the list shows only pieces on, unless missing ones are shown too", () => {
  assert.deepEqual(listedPieces(items, ["mask"], false).map((item) => item.id), ["mossa", "mask"]);
  assert.deepEqual(listedPieces(items, ["mask"], true).map((item) => item.id), ["mossa", "mask", "troja", "skor"]);
});

test("the wardrobe at home gives its pieces once, and never through standing still", () => {
  const closet = [{ id: "mossa", wardrobe: true }, items[1]];
  const outfit = { home: { at: [10, 10] }, items: closet };
  assert.equal(atWardrobe(outfit, [], { x: 12, y: 10 }), true);
  assert.equal(atWardrobe(outfit, [], { x: 200, y: 10 }), false);
  assert.equal(atWardrobe(outfit, ["mossa"], { x: 12, y: 10 }), false);
  assert.deepEqual(wardrobeLeft(closet, []).map((item) => item.id), ["mossa"]);
  assert.deepEqual(readGot(closet, ["mossa"]), ["mossa"]);
  assert.equal(pieceAt(closet, [], { x: 10, y: 10 }), null);
});

test("standing at a place gives its nearest missing piece, never one already got", () => {
  assert.equal(pieceAt(items, [], { x: 110, y: 100 }).id, "mask");
  assert.equal(pieceAt(items, ["mask"], { x: 110, y: 100 }), null);
  assert.equal(pieceAt(items, [], { x: 300, y: 115 }).id, "skor");
  assert.equal(pieceAt(items, [], { x: 200, y: 100 }), null);
});

test("dressed once every piece is on", () => {
  assert.equal(isDressed(items, ["mask", "troja"]), false);
  assert.equal(isDressed(items, ["mask", "troja", "skor"]), true);
});

test("each got piece and the walk home are equal shares of the mission", () => {
  assert.equal(outfitShare(items, []), 0);
  assert.equal(outfitShare(items, ["mask"]), 1 / 4);
  assert.equal(outfitShare(items, ["mask", "troja", "skor"]), 3 / 4);
  assert.equal(outfitShare(items, ["mask", "troja", "skor", "home"]), 1);
});

test("he arrives home only when fully dressed and not home before", () => {
  const outfit = { items, home: { at: [0, 0] } };
  const all = ["mask", "troja", "skor"];
  assert.equal(arrivedHome(outfit, all, false, { x: 10, y: 0 }), true);
  assert.equal(arrivedHome(outfit, ["mask"], false, { x: 10, y: 0 }), false);
  assert.equal(arrivedHome(outfit, all, true, { x: 10, y: 0 }), false);
  assert.equal(arrivedHome(outfit, all, false, { x: 100, y: 0 }), false);
});

test("outfit hints offer bought ones first, then hints for pieces not got, in the given order", () => {
  const hints = [{ piece: "skor", text: "Små skor" }, { piece: "troja", text: "Stan" }, { piece: "mask", text: "Köpcenter" }];
  const bought = new Set([pieceHintKey("22-bov", "mask")]);
  const steps = outfitHintSteps(hints, ["troja", "mask"], "22-bov", (key) => bought.has(key));
  assert.deepEqual(steps.map((step) => step.text), ["Köpcenter", "Små skor"]);
  assert.deepEqual(steps[1].keys, ["22-bov|piece|skor"]);
});

test("a piece after the guide can only be found once the guide is met, and meeting him is saved", () => {
  const knife = [{ id: "kniv", at: [0, 0], afterGuide: true }];
  assert.equal(pieceAt(knife, [], { x: 0, y: 0 }, { guide: false }), null);
  assert.equal(pieceAt(knife, [], { x: 0, y: 0 }, { guide: true }).id, "kniv");
  assert.equal(metGuide(["guide"]), true);
  assert.equal(metGuide([]), false);
  assert.deepEqual(readGot(knife, ["guide", "kniv"]), ["kniv"]);
});

test("a piece after the tip shows only once the tip is heard, which needs the guide first", () => {
  const knife = [{ id: "kniv", at: [0, 0], afterTip: true }];
  assert.equal(pieceAt(knife, [], { x: 0, y: 0 }, { tip: false }), null);
  assert.equal(pieceAt(knife, [], { x: 0, y: 0 }, { tip: true }).id, "kniv");
  const tip = { at: [50, 50], says: "Där" };
  assert.equal(atTip(tip, false, { x: 50, y: 50 }), false);
  assert.equal(atTip(tip, true, { x: 50, y: 50 }), true);
  assert.equal(atTip(tip, true, { x: 200, y: 50 }), false);
  assert.equal(gotTip(["guide", "tip"]), true);
});
