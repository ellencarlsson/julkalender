/** Rules of the whack game: which snow pile a character pops up from, who it is and how long it stays. */

export const HOLE_COUNT = 9;

// Level 1 is deliberately very easy; each level after it shows characters shorter, more often and with more decoys.
const LEVELS = [
  { goal: 8, showMs: 1500, gapMs: 800, decoyChance: 0.2, maxUp: 1 },
  { goal: 12, showMs: 1050, gapMs: 520, decoyChance: 0.38, maxUp: 2 },
  { goal: 15, showMs: 850, gapMs: 420, decoyChance: 0.46, maxUp: 2 },
  { goal: 18, showMs: 700, gapMs: 340, decoyChance: 0.52, maxUp: 3 },
];
export const LEVEL_COUNT = LEVELS.length;

export function levelSettings(level) {
  return LEVELS[Math.min(Math.max(level, 1), LEVEL_COUNT) - 1];
}

/** A random free pile, or -1 when every pile already has someone in it. */
export function pickHole(random, busy) {
  const free = Array.from({ length: HOLE_COUNT }, (_, index) => index).filter((index) => !busy.has(index));
  return free.length === 0 ? -1 : free[Math.floor(random() * free.length)];
}

export function pickPopper(random, decoyChance) {
  return random() < decoyChance ? "decoy" : "target";
}
