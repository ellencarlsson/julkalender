/** Rules of the outfit mission on the walkable map: walk to the right places and get every missing piece. */

// Map pixels are metres; shop doors are only roughly placed.
export const OUTFIT_REACH = 35;

const isMissing = (item) => !item.have;

/** The pieces saved earlier, keeping only ids of pieces that are still to get. */
export function readGot(items, rows) {
  if (!Array.isArray(rows)) return [];
  const ids = new Set(items.filter(isMissing).map((item) => item.id));
  return [...new Set(rows.filter((row) => ids.has(row)))];
}

/** Whether a piece is on: owned from the start or got on the way. */
export const isOn = (item, got) => !!item.have || got.includes(item.id);

/** The missing piece Haris is standing at, the nearest within reach, or null. */
export function pieceAt(items, got, position) {
  const distance = (item) => Math.hypot(item.at[0] - position.x, item.at[1] - position.y);
  const open = items.filter((item) => !isOn(item, got) && distance(item) <= OUTFIT_REACH);
  return open.sort((a, b) => distance(a) - distance(b))[0] ?? null;
}

export const isDressed = (items, got) => items.every((item) => isOn(item, got));

/** Share of the mission done, for XP: the pieces got out of those that were missing. */
export function outfitShare(items, rows) {
  const missing = items.filter(isMissing).length;
  return missing === 0 ? 0 : readGot(items, rows).length / missing;
}
