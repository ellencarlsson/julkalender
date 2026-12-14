/** Sled game logic in field percentages: x across the width, y down the height (0 = top). */

export const RIDER_Y = 24;
export const RIDER_WIDTH = 22;
// The field is half again as tall as it is wide, so y distances are scaled to keep reach round on screen.
const HEIGHT_PER_WIDTH = 1.5;
const EDGE_MARGIN = 9;
export const OBSTACLE_REACH = 9;
export const CANDY_REACH = 12;

/** speed is percent of the field height per second; spawn is seconds between things on the hill. */
const LEVELS = [
  { speed: 30, spawn: 0.95, obstacleChance: 0.55 },
  { speed: 40, spawn: 0.78, obstacleChance: 0.62 },
  { speed: 50, spawn: 0.64, obstacleChance: 0.68 },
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
