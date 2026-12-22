/** Tests for collecting backpack rewards from completed doors. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { CODE_LENGTH, EXTRA_CODE_LENGTH, FIRST_HALF, codeRewardLines, collectRewards, isPrize, rewardDigits, rewardItems } from "../lib/rewards.js";

const POPCORN = { name: "Popcorn", image: "images/items/popcorn.webp" };
const DRICKA = { name: "Dricka", image: "images/items/dricka.webp" };
const door = (reward) => ({ tasks: [{ id: "a", type: "challenge" }], reward });
const progressWith = (...keys) => ({ isCompleted: (key) => keys.includes(key) });

test("only completed doors give their digit and item", () => {
  const doors = [[1, door({ digit: "7", position: 3, item: POPCORN })], [2, door({ digit: "4", position: 1 })]];
  const { code, items } = collectRewards(doors, progressWith("1-a"));
  assert.equal(code.length, CODE_LENGTH);
  assert.deepEqual(code.slice(0, 3), [null, null, "7"]);
  assert.deepEqual(items, [POPCORN]);
});

test("doors without a reward or with a broken one give nothing", () => {
  const doors = [[1, door(undefined)], [2, door({ digit: "12", position: 1 })], [3, door({ digit: "5", position: CODE_LENGTH + 1 })]];
  const { code, items } = collectRewards(doors, progressWith("1-a", "2-a", "3-a"));
  assert.ok(code.every((digit) => digit === null));
  assert.deepEqual(items, []);
});

test("items are listed in door order", () => {
  const doors = [[5, door({ item: DRICKA })], [2, door({ item: POPCORN })]];
  assert.deepEqual(collectRewards(doors, progressWith("5-a", "2-a")).items, [POPCORN, DRICKA]);
});

test("an item without a picture is ignored", () => {
  assert.deepEqual(collectRewards([[1, door({ item: "Popcorn" })]], progressWith("1-a")).items, []);
});

test("an item may use an emoji instead of a picture", () => {
  const popcorn = { name: "Popcorn", emoji: "🍿" };
  assert.deepEqual(collectRewards([[1, door({ item: popcorn })]], progressWith("1-a")).items, [popcorn]);
});

test("clues from completed doors reveal parts of the code", () => {
  const doors = [[1, door({ clue: "code-start" })], [2, door({ clue: "code-title" })], [3, door({ clue: "nope" })]];
  assert.deepEqual([...collectRewards(doors, progressWith("1-a", "3-a")).clues], ["code-start"]);
});

test("the code-all clue reveals both halves of the code", () => {
  const doors = [[7, door({ clue: "code-all" })]];
  assert.deepEqual([...collectRewards(doors, progressWith("7-a")).clues].sort(), ["code-end", "code-start"]);
  assert.deepEqual(codeRewardLines({ clue: "code-all" }), ["Hemlig kod"]);
});

test("an item keeps its note and wide flag, like the cinema ticket", () => {
  const ticket = { name: "Biobiljett", image: "images/door-24/biobiljett.webp", note: "123", wide: true };
  assert.deepEqual(collectRewards([[24, door({ item: ticket })]], progressWith("24-a")).items, [ticket]);
});

test("a completed prize door gives the prize", () => {
  const prize = { image: "images/door-24/cinema-ticket.svg", text: "Grattis!" };
  assert.deepEqual(collectRewards([[24, door({ prize })]], progressWith("24-a")).prize, prize);
  assert.equal(collectRewards([[24, door({ prize })]], progressWith()).prize, null);
});

test("a door's code reward is told as short lines", () => {
  assert.deepEqual(codeRewardLines({ clue: "code-title" }), ["Hemlig kod"]);
  assert.deepEqual(codeRewardLines({ clue: "code-start" }), ["Kodrutor 1-8"]);
  assert.deepEqual(codeRewardLines({ digit: "9", position: 3 }), ["Kodsiffra 9"]);
  assert.deepEqual(codeRewardLines({ item: { name: "Popcorn", emoji: "x" } }), []);
  assert.deepEqual(codeRewardLines(undefined), []);
});

test("the prize carries no code, so the ticket never shows one", () => {
  assert.equal(isPrize({ image: "images/door-24/cinema-ticket.svg", text: "Grattis!" }), true);
  assert.equal(isPrize({ image: "images/door-24/cinema-ticket.svg", code: "123" }), false);
});

test("the code has the 16 digits of the gift card, split 8 and 8", () => {
  assert.equal(CODE_LENGTH, 16);
  assert.equal(FIRST_HALF, 8);
});

test("the code-extra clue reveals a second row of four boxes (#364)", () => {
  const { clues, extraCode } = collectRewards([[15, door({ clue: "code-extra" })]], progressWith("15-a"));
  assert.deepEqual([...clues], ["code-extra"]);
  assert.deepEqual(extraCode, [null, null, null, null]);
  assert.equal(EXTRA_CODE_LENGTH, 4);
  assert.deepEqual(codeRewardLines({ clue: "code-extra" }), ["Ny kodrad"]);
});

test("a digit with row 2 lands on the second code row, not the gift card code", () => {
  const { code, extraCode } = collectRewards([[16, door({ digit: "5", position: 2, row: 2 })]], progressWith("16-a"));
  assert.ok(code.every((digit) => digit === null));
  assert.deepEqual(extraCode, [null, "5", null, null]);
  const broken = collectRewards([[16, door({ digit: "5", position: 5, row: 2 })]], progressWith("16-a"));
  assert.ok(broken.extraCode.every((digit) => digit === null));
});

test("a door can give several items, after its one item", () => {
  const doors = [[1, door({ item: POPCORN, items: [DRICKA, { name: "Bad" }] })]];
  assert.deepEqual(collectRewards(doors, progressWith("1-a")).items, [POPCORN, DRICKA]);
  assert.deepEqual(rewardItems({ items: [DRICKA] }), [DRICKA]);
  assert.deepEqual(rewardItems(undefined), []);
});

test("a door can give several digits, in either code row", () => {
  const reward = { digit: "6", position: 16, digits: [{ digit: "6", position: 4, row: 2 }, { digit: "x", position: 1 }] };
  const { code, extraCode } = collectRewards([[1, door(reward)]], progressWith("1-a"));
  assert.equal(code[15], "6");
  assert.deepEqual(extraCode, [null, null, null, "6"]);
  assert.deepEqual(codeRewardLines(reward), ["Kodsiffra 6", "Kodsiffra 6"]);
  assert.deepEqual(rewardDigits({ digits: [{ digit: "3", position: 2 }] }), [{ digit: "3", position: 2 }]);
});
