/** Sled game logic in field percentages: x across the width, y down the height (0 = top). */

// Low on the field, so everything coming down the hill is seen early and not hidden by a thumb.
export const RIDER_Y = 76;
export const RIDER_WIDTH = 26;
// The field is half again as tall as it is wide, so y distances are scaled to keep reach round on screen.
const HEIGHT_PER_WIDTH = 1.5;
const EDGE_MARGIN = 9;
export const OBSTACLE_REACH = 10;
export const CANDY_REACH = 12;

/**
 * speed is percent of the field height per second; spawn is seconds between things on the hill;
 * sideSpeed is how fast a moving obstacle slides across, in percent of the field width per second.
 */
// Level 1 is deliberately easy, so the player expects the rest to be easy too.
const LEVELS = [
  { speed: 32, spawn: 1.0, obstacleChance: 0.4, sideSpeed: 10 },
  { speed: 72, spawn: 0.42, obstacleChance: 0.72, sideSpeed: 24 },
  { speed: 100, spawn: 0.32, obstacleChance: 0.78, sideSpeed: 34 },
  { speed: 128, spawn: 0.25, obstacleChance: 0.83, sideSpeed: 46 },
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

/** Moves a sliding obstacle sideways, turning it back at the edges of the hill. */
export function slide(x, direction, sideSpeed, dt) {
  const next = x + direction * sideSpeed * dt;
  if (next < EDGE_MARGIN) return { x: 2 * EDGE_MARGIN - next, direction: 1 };
  if (next > 100 - EDGE_MARGIN) return { x: 2 * (100 - EDGE_MARGIN) - next, direction: -1 };
  return { x: next, direction };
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

/**
 * Picks which candy falls next, each kind as likely as its count in the level's goal.
 *
 * Args:
 *   random: function returning a number in [0, 1).
 *   goal: candy id to the exact number to pick up on this level.
 */
export function pickCandy(random, goal) {
  const entries = Object.entries(goal);
  let left = random() * entries.reduce((total, [, count]) => total + count, 0);
  return (entries.find(([, count]) => (left -= count) < 0) ?? entries.at(-1))[0];
}

export function isGoalMet(picked, goal) {
  return Object.entries(goal).every(([id, count]) => (picked[id] ?? 0) === count);
}

/** One more of a kind than the goal asks for loses the level. */
export function isOverGoal(picked, goal, id) {
  return (picked[id] ?? 0) > (goal[id] ?? 0);
}

/** "10 polkagrisar och 4 chokladbollar", using each candy's plural name. */
export function goalText(goal, candies) {
  const parts = Object.entries(goal).map(([id, count]) => `${count} ${candies.find((candy) => candy.id === id)?.many ?? id}`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(", ")} och ${parts.at(-1)}` : parts[0];
}
