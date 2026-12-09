/** Tests for the door 10 eating mission: finding a place, the hunger bar and what eating does. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { ALREADY_EATEN, ALREADY_TAKEN, NOTHING_HERE, eat, ellenAlong, fullness, knock, nextHint, placeAt, standStill, storyLog } from "../lib/walkmap-quest.js";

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

test("dessert is locked, and says nothing is there, until every food place is eaten (#347)", () => {
  assert.deepEqual(eat(places, ["pizza"], { x: 900, y: 100 }), { eaten: ["pizza"], message: NOTHING_HERE, done: false });
});

test("dessert at 99% completes the mission", () => {
  assert.deepEqual(eat(places, ["pizza", "sushi"], { x: 900, y: 100 }), { eaten: ["pizza", "sushi", "ica"], message: "mmm jordgubbar", done: true });
});

test("between two close places the nearest one counts", () => {
  const close = [{ id: "a", kind: "food", x: 100, y: 100, message: "a" }, { id: "b", kind: "food", x: 120, y: 100, message: "b" }];
  assert.equal(placeAt(close, { x: 117, y: 100 })?.id, "b");
});

const mission = [
  { id: "sturegatan", kind: "pickup", x: 0, y: 0, message: "Du har hämtat Ellen", returnMessage: "Du har lämnat tillbaka Ellen", hint: "plocka upp någon" },
  { id: "pizza", kind: "food", x: 100, y: 0, message: "mmmm vit pizza", hint: "honung" },
  { id: "sushi", kind: "food", x: 200, y: 0, message: "mmmm pokebowl", hint: "favorit" },
  { id: "ica", kind: "dessert", x: 300, y: 0, message: "mmm jordgubbar", hint: "gotter" },
  { id: "annie", kind: "treat", x: 400, y: 0, message: "Du tog chokladbollen", hint: "skyltfönster" },
];
const fed = ["sturegatan", "pizza", "sushi", "ica"];
const home = [...fed, "sturegatan|back"];

test("before Ellen is picked up every place says nothing is there (#344, #347)", () => {
  assert.deepEqual(eat(mission, [], { x: 100, y: 0 }), { eaten: [], message: NOTHING_HERE, done: false });
  assert.deepEqual(eat(mission, [], { x: 400, y: 0 }), { eaten: [], message: NOTHING_HERE, done: false });
});

test("knocking at the pickup place picks Ellen up and gives a chokladboll (#352)", () => {
  assert.deepEqual(knock(mission, [], { x: 5, y: 5 }), { eaten: ["sturegatan"], message: "Du har hämtat Ellen", chokladboll: "sturegatan" });
  assert.equal(knock(mission, ["sturegatan"], { x: 5, y: 5 }), null);
  assert.equal(knock(mission, [], { x: 100, y: 0 }), null);
});

test("the shop window stays locked until Ellen is back home (#353)", () => {
  assert.equal(eat(mission, ["sturegatan"], { x: 400, y: 0 }).message, NOTHING_HERE);
  assert.equal(eat(mission, fed, { x: 400, y: 0 }).message, NOTHING_HERE);
});

test("the shop-window chokladboll is the last step and completes the level (#353)", () => {
  const taken = eat(mission, home, { x: 400, y: 0 });
  assert.deepEqual(taken, { eaten: [...home, "annie"], message: "Du tog chokladbollen", done: true, chokladboll: "annie" });
  assert.equal(eat(mission, taken.eaten, { x: 400, y: 0 }).message, ALREADY_TAKEN);
});

test("with a shop window left, the dessert no longer completes the level (#353)", () => {
  assert.equal(eat(mission, ["sturegatan", "pizza", "sushi"], { x: 300, y: 0 }).done, false);
});

test("after the dessert Ellen can be walked back home, and then she is no longer along (#353)", () => {
  assert.equal(knock(mission, ["sturegatan", "pizza"], { x: 5, y: 5 }), null);
  assert.deepEqual(knock(mission, fed, { x: 5, y: 5 }), { eaten: home, message: "Du har lämnat tillbaka Ellen", returning: true });
  assert.equal(knock(mission, home, { x: 5, y: 5 }), null);
  assert.equal(ellenAlong(mission, fed), true);
  assert.equal(ellenAlong(mission, home), false);
  assert.equal(ellenAlong(mission, []), false);
});

const story = { pickup: ["HUNGRI HUNGRI", "Stå stilla"], food: ["Gotteri gottera"], dessert: ["Klockan är mycket"], return: ["Sno en"] };

test("the message list tells the story in the order things happened (#355)", () => {
  assert.deepEqual(storyLog(mission, [], story), []);
  assert.deepEqual(storyLog(mission, ["sturegatan", "pizza"], story), ["Du har hämtat Ellen", "HUNGRI HUNGRI", "Stå stilla", "mmmm vit pizza"]);
  assert.deepEqual(storyLog(mission, [...home, "annie"], story), [
    "Du har hämtat Ellen", "HUNGRI HUNGRI", "Stå stilla", "mmmm vit pizza", "mmmm pokebowl", "Gotteri gottera",
    "mmm jordgubbar", "Klockan är mycket", "Du har lämnat tillbaka Ellen", "Sno en", "Du tog chokladbollen",
  ]);
});

test("without story texts the list holds only the places' own messages", () => {
  assert.deepEqual(storyLog(mission, ["sturegatan", "pizza"]), ["Du har hämtat Ellen", "mmmm vit pizza"]);
});

test("standing still on one spot for two seconds eats, once per stop (#355)", () => {
  let state = standStill(null, { x: 5, y: 5 }, 0);
  state = standStill(state, { x: 9, y: 5 }, 100);
  assert.equal(standStill(state, { x: 9, y: 5 }, 1900).fire, false);
  state = standStill(state, { x: 9, y: 5 }, 2100);
  assert.equal(state.fire, true);
  assert.equal(standStill(state, { x: 9, y: 5 }, 5000).fire, false);
});

test("walking on starts the two seconds over", () => {
  let state = standStill(standStill(null, { x: 0, y: 0 }, 0), { x: 1, y: 0 }, 0);
  state = standStill(state, { x: 40, y: 0 }, 1500);
  assert.equal(standStill(state, { x: 40, y: 0 }, 2500).fire, false);
  assert.equal(standStill(state, { x: 40, y: 0 }, 3600).fire, true);
});

test("standing where the map opened never eats until Haris has walked", () => {
  const state = standStill(null, { x: 5, y: 5 }, 0);
  assert.equal(standStill(state, { x: 5, y: 5 }, 9000).fire, false);
});

test("Ellen and the treat do not fill the hunger bar", () => {
  assert.equal(fullness(mission, ["sturegatan", "annie"]), 0);
  assert.equal(fullness(mission, ["sturegatan", "pizza", "sushi"]), 99);
});

test("the first hint is always the pickup until Ellen is picked up", () => {
  assert.equal(nextHint(mission, [], [])?.id, "sturegatan");
  assert.equal(nextHint(mission, ["pizza"], ["pizza"])?.id, "sturegatan");
});

test("later hints follow the mission: restaurants, dessert, then the shop window (#353)", () => {
  assert.equal(nextHint(mission, ["sturegatan"], ["sturegatan"])?.id, "pizza");
  assert.equal(nextHint(mission, ["sturegatan", "pizza"], ["sturegatan"])?.id, "sushi");
  assert.equal(nextHint(mission, ["sturegatan", "pizza", "sushi"], ["sturegatan"])?.id, "ica");
  assert.equal(nextHint(mission, fed, ["sturegatan"])?.id, "annie");
});

test("no hint is sold twice, and none when everything is taken", () => {
  assert.equal(nextHint(mission, ["sturegatan"], ["sturegatan", "pizza"])?.id, "sushi");
  assert.equal(nextHint(mission, ["sturegatan", "pizza", "sushi", "annie", "ica"], ["sturegatan"]), null);
});

const klostergatan = [
  { id: "ellen", kind: "pickup", x: 0, y: 500, message: "Ellen" },
  { id: "sichuan", kind: "food", x: 100, y: 100, message: "mmm risrätt" },
  { id: "pizza", kind: "food", x: 900, y: 900, message: "mmmm vit pizza" },
  { id: "ica", kind: "dessert", x: 120, y: 100, message: "mmm jordgubbar" },
];

test("outside a locked place there is nothing to eat, even with an open one close by (#349)", () => {
  assert.equal(eat(klostergatan, ["ellen"], { x: 118, y: 100 }).message, NOTHING_HERE);
  assert.equal(eat(klostergatan, ["ellen", "sichuan"], { x: 118, y: 100 }).message, NOTHING_HERE);
});

test("outside the open place next door it is the open place that counts", () => {
  assert.equal(eat(klostergatan, ["ellen"], { x: 102, y: 100 }).message, "mmm risrätt");
});
