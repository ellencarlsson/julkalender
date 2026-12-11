/**
 * Picture puzzle logic: order[place] is the piece shown at that place; piece i belongs at place i.
 * turns[place] is how many quarter turns clockwise the piece at that place is rotated (0-3).
 */

export function isSolved(order, turns = []) {
  return order.every((piece, place) => piece === place) && turns.every((turn) => turn === 0);
}

/**
 * A random order of the pieces that is never the solved one.
 *
 * Args:
 *   count: number of pieces.
 *   random: function returning [0, 1), injectable for tests.
 */
export function shuffledOrder(count, random = Math.random) {
  const order = Array.from({ length: count }, (_, index) => index);
  do {
    for (let i = count - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  } while (count > 1 && isSolved(order));
  return order;
}

export function shuffledTurns(count, random = Math.random) {
  return Array.from({ length: count }, () => Math.floor(random() * 4));
}

/** Swaps any per-place list, so order and turns move together. */
export function swapPieces(list, a, b) {
  const next = [...list];
  [next[a], next[b]] = [next[b], next[a]];
  return next;
}

export function turnPiece(turns, place) {
  return turns.map((turn, index) => (index === place ? (turn + 1) % 4 : turn));
}

/** Fewest moves to solve: one swap per piece outside its cycle, plus the clockwise turns left on every piece. */
export function minimumMoves(order, turns) {
  const seen = new Set();
  let cycles = 0;
  order.forEach((_, start) => {
    if (seen.has(start)) return;
    cycles++;
    for (let place = start; !seen.has(place); place = order[place]) seen.add(place);
  });
  const turnsLeft = turns.reduce((sum, turn) => sum + ((4 - turn) % 4), 0);
  return order.length - cycles + turnsLeft;
}

/** Saved as rows next to the crossword saves: the order, the turns and the moves left, like ["3,0,2,1", "0,3,1,2", "12"]. */
export function encodeState({ order, turns, movesLeft }) {
  return [order.join(","), turns.join(","), String(movesLeft ?? "")];
}

const isWholeIn = (value, max) => Number.isInteger(value) && value >= 0 && value < max;
const splitNumbers = (row) => (typeof row === "string" ? row.split(",").map(Number) : []);

/** Returns null unless the rows hold a full set of pieces and a turn for each; older saves had no turns. */
export function decodeState(rows, count) {
  if (!Array.isArray(rows)) return null;
  const [order, turns] = [splitNumbers(rows[0]), splitNumbers(rows[1])];
  const fullOrder = order.length === count && new Set(order).size === count && order.every((piece) => isWholeIn(piece, count));
  const fullTurns = turns.length === count && turns.every((turn) => isWholeIn(turn, 4));
  if (!fullOrder || !fullTurns) return null;
  const movesLeft = rows[2] === "" || rows[2] === undefined ? null : Number(rows[2]);
  return { order, turns, movesLeft: Number.isInteger(movesLeft) ? movesLeft : null };
}
