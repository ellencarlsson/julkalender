/**
 * The end of door 24 once every bike is flat: Haris walks home and sleeps, by day he stands still outside the bike
 * shop, and last a letter waits at his door. Each step is saved as a row next to the flat bikes' numbers.
 */

export const HOME_STEP = "home";
export const SLEPT_STEP = "slept";
export const SHOP_STEP = "shop";
export const LETTER_STEP = "letter";
export const ENDING_STEPS = [HOME_STEP, SLEPT_STEP, SHOP_STEP, LETTER_STEP];

export const HOME_REACH = 25;
export const SHOP_REACH = 35;
export const LETTER_REACH = 18;

const near = ([x, y], position, reach) => Math.hypot(position.x - x, position.y - y) <= reach;

/** The steps saved earlier: only known steps, each only after the one before it. */
export function readEnding(rows) {
  if (!Array.isArray(rows)) return [];
  const missing = ENDING_STEPS.findIndex((step) => !rows.includes(step));
  return ENDING_STEPS.slice(0, missing < 0 ? ENDING_STEPS.length : missing);
}

export const nextEnding = (steps) => ENDING_STEPS[steps.length] ?? null;

export const isDay = (steps) => steps.includes(SLEPT_STEP);

export const canSleep = (ending, steps, position) => nextEnding(steps) === SLEPT_STEP && near(ending.home, position, HOME_REACH);

export const canOpenEndLetter = (ending, steps, position) => nextEnding(steps) === LETTER_STEP && near(ending.letter.at, position, LETTER_REACH);

/** The step Haris has just reached, or null: home as soon as he is there, the shop once he has stood still outside it. */
export function reachedEnding(ending, steps, position, stoodStill) {
  const next = nextEnding(steps);
  if (next === HOME_STEP && near(ending.home, position, HOME_REACH)) return HOME_STEP;
  if (next === SHOP_STEP && stoodStill && near(ending.shop.at, position, SHOP_REACH)) return SHOP_STEP;
  return null;
}
