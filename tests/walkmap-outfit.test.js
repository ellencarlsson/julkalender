/** Tests for the outfit mission on the walkable map. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { arrivedHome, isDressed, isOn, outfitShare, pieceAt, readGot } from "../lib/walkmap-outfit.js";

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
