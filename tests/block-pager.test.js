/** Tests for which doors show their tasks one page at a time. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { blockPager, isPagedDoor } from "../block-pager.js";

const quiz = { type: "quiz" };
const matching = { type: "matching" };

test("a door with several matching tasks is paged", () => {
  assert.equal(isPagedDoor([matching, matching]), true);
  assert.equal(isPagedDoor([matching, quiz]), false);
});

test("any door can ask to be paged, but a single task never is", () => {
  assert.equal(isPagedDoor([quiz, quiz], { paged: true }), true);
  assert.equal(isPagedDoor([quiz, quiz], { paged: false }), false);
  assert.equal(isPagedDoor([quiz], { paged: true }), false);
});

class FakeElement extends EventTarget {
  children = [];
  append(...children) {
    this.children.push(...children);
  }
  setAttribute() {}
}

function pagerWithCards(count) {
  globalThis.document = { createElement: () => new FakeElement() };
  const cards = Array.from({ length: count }, () => new FakeElement());
  const hidden = [];
  cards.forEach((card, index) => card.addEventListener("block-hidden", () => hidden.push(index)));
  const [prev, , next] = blockPager(cards, cards.map(() => "")).children[0].children;
  return { hidden, prev, next };
}

test("moving to another block tells the card it leaves that it is hidden (#438)", () => {
  const { hidden, prev, next } = pagerWithCards(3);
  assert.deepEqual(hidden, []);
  next.dispatchEvent(new Event("click"));
  next.dispatchEvent(new Event("click"));
  prev.dispatchEvent(new Event("click"));
  assert.deepEqual(hidden, [0, 1, 2]);
});
