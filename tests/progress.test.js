/** Tests for progress keys and parsing the users/{uid} document. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CHALLENGE_DONE_LABEL, QUIZ_DONE_LABEL, QUIZ_WRONG_LABEL, PHOTO_SENT_LABEL, completedTaskSet, correctWordSet, savedCrosswords, taskKey, wordKey, clueHintKey } from "../lib/progress.js";

test("task keys include the door so equal task ids in different doors differ", () => {
  assert.equal(taskKey(3, "baka"), "3-baka");
  assert.notEqual(taskKey(3, "baka"), taskKey(4, "baka"));
});

test("completed tasks are read from completedTasks", () => {
  assert.deepEqual([...completedTaskSet({ completedTasks: ["1-a", "2-b"] })], ["1-a", "2-b"]);
});

test("missing or malformed progress means nothing completed", () => {
  assert.equal(completedTaskSet(null).size, 0);
  assert.equal(completedTaskSet({}).size, 0);
  assert.equal(completedTaskSet({ completedTasks: "1-a" }).size, 0);
  assert.deepEqual([...completedTaskSet({ completedTasks: ["1-a", 7, null] })], ["1-a"]);
});

test("challenge texts match the agreed wording", () => {
  assert.equal(PHOTO_SENT_LABEL, "Markera rutan som klar när du har skickat en bild till spelledaren på att du har slutfört uppdraget");
  assert.equal(CHALLENGE_DONE_LABEL, "Klart!");
  assert.equal(QUIZ_DONE_LABEL, "Rätt svar!");
  assert.equal(QUIZ_WRONG_LABEL, "Inte rätt, försök igen.");
});

test("saved crosswords are read per task key", () => {
  const saved = savedCrosswords({ crosswords: { "5-k": ["JU ", " # ", "   "] } });
  assert.deepEqual(saved.get("5-k"), ["JU ", " # ", "   "]);
});

test("malformed crossword saves are ignored", () => {
  assert.equal(savedCrosswords(null).size, 0);
  assert.equal(savedCrosswords({ crosswords: ["x"] }).size, 0);
  assert.equal(savedCrosswords({ crosswords: { "5-k": "JUL", "6-k": [1, 2] } }).size, 0);
});

test("word keys combine the task key and the word id", () => {
  assert.equal(wordKey("5-kors", "across-0-0"), "5-kors|across-0-0");
});

test("correct words are read from correctWords and malformed entries ignored", () => {
  assert.deepEqual([...correctWordSet({ correctWords: ["5-kors|across-0-0", 3] })], ["5-kors|across-0-0"]);
  assert.equal(correctWordSet(null).size, 0);
  assert.equal(correctWordSet({ correctWords: "x" }).size, 0);
});

test("a crossword clue tip is stored under its word key", () => {
  assert.equal(clueHintKey("2-korsord", "across-1-8"), "2-korsord|across-1-8|hint");
});
