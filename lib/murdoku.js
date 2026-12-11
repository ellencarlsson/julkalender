/** Murdoku logic: rooms and furniture on a square board, and checking where the people were placed. */

export const cellKey = ([row, column]) => `${row},${column}`;
const sameCell = (a, b) => a[0] === b[0] && a[1] === b[1];

export const boardSize = (task) => task.rooms.length;
export const roomAt = (task, [row, column]) => task.rooms[row][column];
export const objectAt = (task, cell) => (task.objects ?? []).find((object) => sameCell(object.cell, cell)) ?? null;
export const itemAt = (task, cell) => (task.items ?? []).find((item) => sameCell(item.cell, cell)) ?? null;
/** Nobody can stand on furniture that takes up its square, nor on an item's square. */
export const isBlocked = (task, cell) => Boolean(objectAt(task, cell)?.blocks || itemAt(task, cell));

/** The room borders a square draws: the sides where the neighbour is another room or the edge. */
export function roomEdges(task, [row, column]) {
  const room = roomAt(task, [row, column]);
  const differs = (r, c) => task.rooms[r]?.[c] !== room;
  return { top: differs(row - 1, column), bottom: differs(row + 1, column), left: differs(row, column - 1), right: differs(row, column + 1) };
}

/** Each room's name goes in its first square, reading row by row. */
export function roomLabelCells(task) {
  const seen = new Map();
  task.rooms.forEach((line, row) => [...line].forEach((room, column) => !seen.has(room) && seen.set(room, [row, column])));
  return seen;
}

/** Saved as one "name@row,column" row per placed person, the same way crossword letters are saved. */
export const encodePlacement = (placement) => [...placement].map(([name, cell]) => `${name}@${cellKey(cell)}`);

export function decodePlacement(task, rows) {
  const names = new Set(task.people.map((person) => person.name));
  const placement = new Map();
  for (const row of rows ?? []) {
    const [name, where] = String(row).split("@");
    const cell = (where ?? "").split(",").map(Number);
    if (names.has(name) && cell.length === 2 && cell.every((n) => Number.isInteger(n) && n >= 0 && n < boardSize(task))) placement.set(name, cell);
  }
  return placement;
}

/** The person standing on a square, or null. */
export const personAt = (placement, cell) => [...placement].find(([, at]) => sameCell(at, cell))?.[0] ?? null;

/**
 * What is wrong with a placement, in the order the player should fix it.
 *
 * Returns:
 *   "missing" (not everyone is placed), "clash" (two in one row or column), "wrong" (it breaks a clue
 *   or the rooms) or null when it is the solution.
 */
export function placementProblem(task, placement) {
  if (task.people.some((person) => !placement.has(person.name))) return "missing";
  const cells = [...placement.values()];
  const rows = new Set(cells.map(([row]) => row));
  const columns = new Set(cells.map(([, column]) => column));
  if (rows.size < cells.length || columns.size < cells.length) return "clash";
  const solved = task.people.every((person) => sameCell(placement.get(person.name), task.solution[person.name]));
  return solved ? null : "wrong";
}

/** The people standing in a room. */
export const peopleInRoom = (task, placement, room) => [...placement].filter(([, cell]) => roomAt(task, cell) === room).map(([name]) => name);
