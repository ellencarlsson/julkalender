/** Sled game logic in field percentages: x across the width, y down the height (0 = top). */

// Low on the field, so everything coming down the hill is seen early and not hidden by a thumb.
export const RIDER_Y = 76;
export const RIDER_WIDTH = 26;
// The field is half again as tall as it is wide, so y distances are scaled to keep reach round on screen.
const HEIGHT_PER_WIDTH = 1.5;
const EDGE_MARGIN = 9;
export const OBSTACLE_REACH = 10;
export const CANDY_REACH = 12;

/** speed is percent of the field height per second; spawn is seconds between things on the hill. */
const LEVELS = [
  { speed: 42, spawn: 0.68, obstacleChance: 0.62 },
  { speed: 54, spawn: 0.56, obstacleChance: 0.7 },
  { speed: 66, spawn: 0.46, obstacleChance: 0.77 },
];
export const LEVEL_COUNT = LEVELS.length;

export function levelSettings(level) {
  return LEVELS[Math.min(LEVEL_COUNT, Math.max(1, level)) - 1];
}

export function clampRider(x) {
  return Math.min(100 - RIDER_WIDTH / 2, Math.max(RIDER_WIDTH / 2, x));
}

export function spawnX(random) {
  return EDGE_MARGIN + random() * (100 - 2 * EDGE_MARGIN);
}

export function pickKind(random, obstacleChance) {
  return random() < obstacleChance ? "obstacle" : "candy";
}

/** True when a thing on the hill is within reach of the rider. */
export function touches(riderX, thing, reach) {
  const dx = thing.x - riderX;
  const dy = (thing.y - RIDER_Y) * HEIGHT_PER_WIDTH;
  return dx * dx + dy * dy <= reach * reach;
}
