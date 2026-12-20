/** Rules of the letter mission on the walkable map: open the letter at home, then find the place it is about. */

// Map pixels are metres. The letter lies at Haris's feet, while the shop's door is only roughly placed.
export const LETTER_REACH = 18;
export const SHOP_REACH = 35;
// A tap on the map counts as on the letter this far from it, since the letter is only a few pixels big.
export const TAP_REACH = 12;

export const LETTER_STEP = "letter";
export const SHOP_STEP = "shop";

const near = ([x, y], position, reach) => Math.hypot(x - position.x, y - position.y) <= reach;

/** The steps saved earlier: only known steps, the shop only after the letter. */
export function readSteps(rows) {
  if (!Array.isArray(rows) || !rows.includes(LETTER_STEP)) return [];
  return rows.includes(SHOP_STEP) ? [LETTER_STEP, SHOP_STEP] : [LETTER_STEP];
}

export const canOpenLetter = (letter, position) => near(letter.at, position, LETTER_REACH);

export const tappedLetter = (letter, spot) => near(letter.at, spot, TAP_REACH);

/** Haris has reached the shop: the letter is read, the shop not yet visited and he stands outside it. */
export function arrivedAtShop(shop, steps, position) {
  return steps.includes(LETTER_STEP) && !steps.includes(SHOP_STEP) && near(shop.at, position, SHOP_REACH);
}
