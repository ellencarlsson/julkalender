/** What to delete to replay a door: used by "Starta om luckan" after door 24, so it stays when the test tools go. */
import { taskKey } from "./progress.js";
import { positionKey } from "./walkmap.js";

/**
 * Lists what to delete to replay one door.
 *
 * Args:
 *   number: the door number.
 *   door: the door document with its tasks.
 *   correctWords: iterable of saved correct-word keys ("<taskKey>|<wordId>").
 * Returns:
 *   { tasks, crosswords, words } with task keys, crossword task keys and word keys of this door.
 */
// The walkable map also saves where Haris stood last.
const savedKeys = (key, type) => (type === "walkmap" ? [key, positionKey(key)] : [key]);

export function doorResetPlan(number, door, correctWords) {
  const tasks = (door?.tasks ?? []).map((task) => taskKey(number, task.id));
  // Sudokus, catch, sled and whack game levels, puzzles, found groups, found hotspots, found words, walkable map places and murdoku boards are saved in the same map as crosswords, so they are cleared the same way.
  const saved = (task) => ["crossword", "sudoku", "catch", "sled", "whack", "puzzle", "grouping", "hotspot", "wordsearch", "walkmap", "murdoku"].includes(task.type);
  const crosswords = (door?.tasks ?? []).filter(saved).flatMap((task) => savedKeys(taskKey(number, task.id), task.type));
  const words = [...correctWords].filter((word) => tasks.some((key) => word.startsWith(`${key}|`)));
  return { tasks, crosswords, words };
}

/**
 * TEST_COMPLETE: every task key in the calendar, for the "Klara hela kalendern" tool.
 *
 * Args:
 *   doorResults: list of { door } in door order, as read for doors 1-24.
 */
export function calendarTaskKeys(doorResults) {
  return doorResults.flatMap((result, index) => doorResetPlan(index + 1, result?.door, []).tasks);
}
