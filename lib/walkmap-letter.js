/**
 * Rules of the letter mission on the walkable map: open the letter at home, find the shop it is about, learn to
 * mend a bike there, then walk back home.
 */

// Map pixels are metres. The letter lies at Haris's feet, while the shop's door is only roughly placed.
export const LETTER_REACH = 18;
export const SHOP_REACH = 35;
export const HOME_REACH = 25;
// A tap on the map counts as on the letter this far from it, since the letter is only a few pixels big.
export const TAP_REACH = 12;

export const LETTER_STEP = "letter";
export const SHOP_STEP = "shop";
export const REPAIR_STEP = "repaired";
export const HOME_STEP = "home";

const near = ([x, y], position, reach) => Math.hypot(x - position.x, y - position.y) <= reach;

export const STEP_ORDER = [LETTER_STEP, SHOP_STEP, REPAIR_STEP, HOME_STEP];

/** The steps saved earlier: only known steps, each only after the one before it. */
export function readSteps(rows) {
  if (!Array.isArray(rows)) return [];
  const missing = STEP_ORDER.findIndex((step) => !rows.includes(step));
  return STEP_ORDER.slice(0, missing < 0 ? STEP_ORDER.length : missing);
}

/** Back at the shop with the repair lesson still to do. */
export function repairWaiting(shop, steps, position) {
  return steps.includes(SHOP_STEP) && !steps.includes(REPAIR_STEP) && near(shop.at, position, SHOP_REACH);
}

export const canOpenLetter = (letter, position) => near(letter.at, position, LETTER_REACH);

export const tappedLetter = (letter, spot) => near(letter.at, spot, TAP_REACH);

/** Haris has reached the shop: the letter is read, the shop not yet visited and he stands outside it. */
export function arrivedAtShop(shop, steps, position) {
  return steps.includes(LETTER_STEP) && !steps.includes(SHOP_STEP) && near(shop.at, position, SHOP_REACH);
}

/** Back home after mending the bike, for the last thought of the day. */
export function arrivedHome(home, steps, position) {
  return steps.includes(REPAIR_STEP) && !steps.includes(HOME_STEP) && near(home.at, position, HOME_REACH);
}

// XP comes in three parts: reading the letter, learning to mend the bike, and the thought at home.
const STEP_SHARE = { [LETTER_STEP]: 1 / 3, [SHOP_STEP]: 1 / 3, [REPAIR_STEP]: 2 / 3, [HOME_STEP]: 1 };

/** Share of the letter mission done, for XP. */
export function letterShare(rows) {
  const steps = readSteps(rows);
  return steps.length === 0 ? 0 : STEP_SHARE[steps.at(-1)];
}
