/** Tests for hint point balance. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { hintBalance, sideQuestReward, sideQuestsFromDoor, visibleSideQuests } from "../lib/hints.js";

const QUESTS = [{ id: "lol" }, { id: "pokemon" }, { id: "hjortar", reward: 2 }];

test("no completed side quests means no hint points", () => {
  assert.equal(hintBalance(QUESTS, [], []), 0);
});

test("each completed side quest adds its reward (default 1)", () => {
  assert.equal(hintBalance(QUESTS, ["lol"], []), 1);
  assert.equal(hintBalance(QUESTS, ["lol", "hjortar"], []), 3);
});

test("each revealed word spends one hint point", () => {
  assert.equal(hintBalance(QUESTS, ["lol", "hjortar"], ["5-korsord|across-0-0"]), 2);
});

test("the same word or quest is only counted once", () => {
  assert.equal(hintBalance(QUESTS, ["lol", "lol"], ["5-k|a", "5-k|a"]), 0);
});

test("balance never goes below 0", () => {
  assert.equal(hintBalance(QUESTS, [], ["5-k|a", "5-k|b"]), 0);
});

test("completions of side quests that no longer exist give nothing", () => {
  assert.equal(hintBalance(QUESTS, ["removed-quest"], []), 0);
});

test("invalid rewards fall back to 1", () => {
  assert.equal(sideQuestReward({ reward: 0 }), 1);
  assert.equal(sideQuestReward({ reward: "3" }), 1);
  assert.equal(sideQuestReward({ reward: 3 }), 3);
});

const SNOWMAN = { id: "snogubbe", text: "Bygga en snögubbe", door: 14 };
const DOOR_14 = [14, { tasks: [{ id: "recept" }] }];
const progressWith = (...done) => ({ isCompleted: (key) => done.includes(key) });

test("a side quest from a door stays hidden until that door is completed", () => {
  const quests = [...QUESTS, SNOWMAN];
  assert.deepEqual(visibleSideQuests(quests, [DOOR_14], progressWith()), QUESTS);
  assert.deepEqual(visibleSideQuests(quests, [], progressWith("14-recept")), QUESTS);
  assert.deepEqual(visibleSideQuests(quests, [DOOR_14], null), QUESTS);
  assert.deepEqual(visibleSideQuests(quests, [DOOR_14], progressWith("14-recept")), quests);
});

test("a door lists the side quests it hands out", () => {
  assert.deepEqual(sideQuestsFromDoor([...QUESTS, SNOWMAN], 14), [SNOWMAN]);
  assert.deepEqual(sideQuestsFromDoor([...QUESTS, SNOWMAN], 7), []);
});

test("chokladbollar found in a door add to the balance (#344)", () => {
  assert.equal(hintBalance(QUESTS, ["lol"], [], ["17-karta|sturegatan", "17-karta|annie"]), 3);
  assert.equal(hintBalance(QUESTS, [], ["17-karta|hint-tortellini"], ["17-karta|sturegatan"]), 0);
});
