/** Rules of the outfit mission on the walkable map: get every missing piece at the right places, then walk home. */

// Map pixels are metres; shop doors are only roughly placed.
export const OUTFIT_REACH = 35;
export const HOME_REACH = 25;
// Saved next to the got pieces once he is back home, which ends the mission.
export const HOME_ROW = "home";
// A guide is met by walking up to him; meeting him is saved too, as it reveals where some pieces are.
export const GUIDE_REACH = 18;
export const GUIDE_ROW = "guide";

// A tip is got by standing still at a place after meeting the guide; it reveals where the rest is.
export const TIP_ROW = "tip";

export const metGuide = (rows) => Array.isArray(rows) && rows.includes(GUIDE_ROW);
export const gotTip = (rows) => Array.isArray(rows) && rows.includes(TIP_ROW);

/** Whether the tip place is within reach; it only counts once the guide is met. */
export function atTip(tip, met, position) {
  return !!tip && met && Math.hypot(tip.at[0] - position.x, tip.at[1] - position.y) <= OUTFIT_REACH;
}

const isMissing = (item) => !item.have;

/** The pieces saved earlier, keeping only ids of pieces that are still to get. */
export function readGot(items, rows) {
  if (!Array.isArray(rows)) return [];
  const ids = new Set(items.filter(isMissing).map((item) => item.id));
  return [...new Set(rows.filter((row) => ids.has(row)))];
}

/** Whether a piece is on: owned from the start or got on the way. */
export const isOn = (item, got) => !!item.have || got.includes(item.id);

/** The pieces the list shows: only those on, or every piece when showMissing is set (missing ones drawn greyed). */
export const listedPieces = (items, got, showMissing) => items.filter((item) => showMissing || isOn(item, got));

const isUnlocked = (item, { guide = true, tip = true }) => (guide || !item.afterGuide) && (tip || !item.afterTip);

/** The missing piece Haris is standing at, the nearest within reach, or null; some show only after the guide or tip. */
export function pieceAt(items, got, position, unlocked = {}) {
  const distance = (item) => Math.hypot(item.at[0] - position.x, item.at[1] - position.y);
  const open = items.filter((item) => item.at && !isOn(item, got) && isUnlocked(item, unlocked) && distance(item) <= OUTFIT_REACH);
  return open.sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

/** The wardrobe pieces at home not got yet. */
export const wardrobeLeft = (items, got) => items.filter((item) => item.wardrobe && !isOn(item, got));

/** Whether Haris stands at home with wardrobe pieces still to get. */
export function atWardrobe(outfit, got, position) {
  const [x, y] = outfit.home.at;
  return wardrobeLeft(outfit.items, got).length > 0 && Math.hypot(x - position.x, y - position.y) <= HOME_REACH;
}

export const isDressed = (items, got) => items.every((item) => isOn(item, got));

export const isHome = (rows) => Array.isArray(rows) && rows.includes(HOME_ROW);

/** Fully dressed, not home yet and standing at home. */
export function arrivedHome(outfit, got, home, position) {
  const [x, y] = outfit.home.at;
  return !home && isDressed(outfit.items, got) && Math.hypot(x - position.x, y - position.y) <= HOME_REACH;
}

/** Share of the mission done, for XP: each missing piece and the walk home are equal steps. */
export function outfitShare(items, rows) {
  const steps = items.filter(isMissing).length + 1;
  return (readGot(items, rows).length + (isHome(rows) ? 1 : 0)) / steps;
}

/** The saved hint about where to get one piece. */
export const pieceHintKey = (taskKey, piece) => `${taskKey}|piece|${piece}`;

/**
 * Chokladboll hint steps, one per hint in the given order: bought hints first, then those for pieces not got yet.
 *
 * Args:
 *   hints: [{ piece, text }]; got: ids of got pieces; taskKey: the task key; isBought(key): whether it is paid.
 * Returns:
 *   Steps { keys, reveals: "text", text } for createQuizHint.
 */
export function outfitHintSteps(hints, got, taskKey, isBought) {
  const step = (hint) => ({ keys: [pieceHintKey(taskKey, hint.piece)], reveals: "text", text: hint.text });
  const bought = hints.filter((hint) => isBought(pieceHintKey(taskKey, hint.piece)));
  const open = hints.filter((hint) => !bought.includes(hint) && !got.includes(hint.piece));
  return [...bought, ...open].map(step);
}
