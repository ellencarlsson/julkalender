/** Tests for the picture puzzle: shuffling, swapping, turning, solving and the saved state. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeState, encodeState, isSolved, minimumMoves, shuffledOrder, shuffledTurns, swapPieces, turnPiece } from "../lib/puzzle.js";

test("a shuffled puzzle holds every piece once and is never already solved", () => {
  for (let run = 0; run < 50; run++) {
    const order = shuffledOrder(6);
    assert.deepEqual([...order].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5]);
    assert.equal(isSolved(order), false);
  }
});

test("swapping two places exchanges their pieces", () => {
  assert.deepEqual(swapPieces([2, 0, 1], 0, 2), [1, 0, 2]);
});

test("the puzzle is solved when every place holds its own piece", () => {
  assert.equal(isSolved([0, 1, 2, 3]), true);
  assert.equal(isSolved([1, 0, 2, 3]), false);
});

test("a turned piece is not solved until it is turned back upright", () => {
  assert.equal(isSolved([0, 1], [0, 1]), false);
  assert.equal(isSolved([0, 1], [0, 0]), true);
});

test("turning goes a quarter clockwise and wraps after four", () => {
  assert.deepEqual(turnPiece([0, 3], 1), [0, 0]);
  assert.deepEqual(turnPiece([0, 3], 0), [1, 3]);
});

test("shuffled turns are quarter turns 0-3", () => {
  const turns = shuffledTurns(100);
  assert.equal(turns.length, 100);
  assert.ok(turns.every((turn) => [0, 1, 2, 3].includes(turn)));
});

test("the fewest moves count swaps per cycle and clockwise turns left", () => {
  assert.equal(minimumMoves([0, 1, 2], [0, 0, 0]), 0);
  assert.equal(minimumMoves([1, 0, 2], [0, 0, 0]), 1);
  assert.equal(minimumMoves([1, 2, 0], [0, 0, 0]), 2);
  assert.equal(minimumMoves([0, 1, 2], [1, 2, 3]), 3 + 2 + 1);
});

test("a saved state comes back only with a full set of pieces and turns", () => {
  const state = { order: [2, 0, 1], turns: [1, 0, 3], movesLeft: 7 };
  assert.deepEqual(decodeState(encodeState(state), 3), state);
  assert.deepEqual(decodeState(encodeState({ ...state, movesLeft: null }), 3), { ...state, movesLeft: null });
  assert.equal(decodeState(null, 3), null);
  assert.equal(decodeState(["2,0,1"], 3), null);
  assert.equal(decodeState(["0,0,1", "0,0,0"], 3), null);
  assert.equal(decodeState(["2,0,1", "0,4,0"], 3), null);
});
