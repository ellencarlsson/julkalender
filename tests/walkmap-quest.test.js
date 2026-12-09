/** Tests for the door 17 eating mission: finding a place, the hunger bar and what eating does. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ALREADY_EATEN, NOTHING_HERE, NOT_FULL_YET, eat, fullness, placeAt } from "../lib/walkmap-quest.js";

const places = [
  { id: "pizza", kind: "food", x: 100, y: 100, message: "mmmm vit pizza" },
  { id: "sushi", kind: "food", x: 500, y: 100, message: "mmmm pokebowl" },
  { id: "ica", kind: "dessert", x: 900, y: 100, message: "mmm jordgubbar" },
];

test("a place counts only when standing right outside it", () => {
  assert.equal(placeAt(places, { x: 110, y: 120 })?.id, "pizza");
  assert.equal(placeAt(places, { x: 300, y: 100 }), null);
});

test("the food places together fill the bar to 99%", () => {
  assert.equal(fullness(places, []), 0);
  assert.equal(fullness(places, ["pizza"]), 50);
  assert.equal(fullness(places, ["pizza", "sushi"]), 99);
});

test("dessert fills the bar to the top", () => {
  assert.equal(fullness(places, ["pizza", "sushi", "ica"]), 100);
});

test("eating at a new place saves it and shows its message", () => {
  assert.deepEqual(eat(places, [], { x: 100, y: 100 }), { eaten: ["pizza"], message: "mmmm vit pizza", done: false });
});

test("a place can only be eaten at once", () => {
  assert.deepEqual(eat(places, ["pizza"], { x: 100, y: 100 }), { eaten: ["pizza"], message: ALREADY_EATEN, done: false });
});

test("there is nothing to eat between the places", () => {
  assert.deepEqual(eat(places, [], { x: 300, y: 300 }), { eaten: [], message: NOTHING_HERE, done: false });
});

test("dessert waits until every food place is eaten", () => {
  assert.deepEqual(eat(places, ["pizza"], { x: 900, y: 100 }), { eaten: ["pizza"], message: NOT_FULL_YET, done: false });
});

test("dessert at 99% completes the mission", () => {
  assert.deepEqual(eat(places, ["pizza", "sushi"], { x: 900, y: 100 }), { eaten: ["pizza", "sushi", "ica"], message: "mmm jordgubbar", done: true });
});

test("between two close places the nearest one counts", () => {
  const close = [{ id: "a", kind: "food", x: 100, y: 100, message: "a" }, { id: "b", kind: "food", x: 120, y: 100, message: "b" }];
  assert.equal(placeAt(close, { x: 117, y: 100 })?.id, "b");
});
