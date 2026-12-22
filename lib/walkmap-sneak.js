/** Rules of the sneak mission on the walkable map: where the people walk, what they see and which bike is in reach. */

export const SIGHT_RANGE = 44;
export const SIGHT_HALF_ANGLE = (40 * Math.PI) / 180;
export const CAR_SIGHT_RANGE = 70;
export const CAR_SIGHT_HALF_ANGLE = (22 * Math.PI) / 180;
export const BIKE_REACH = 10;
const SIGHT_STEP = 2;

const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
const toPoint = ([x, y]) => ({ x, y });

function legs(route) {
  const points = route.map(toPoint);
  return points.slice(1).map((end, index) => ({ start: points[index], end, length: distance(points[index], end) }));
}

export function routeLength(route) {
  return legs(route).reduce((sum, leg) => sum + leg.length, 0);
}

/** Where a person is after walking this far along the route, back and forth, and which way they face. */
export function walkerAt(route, walked) {
  const total = routeLength(route);
  const lap = ((walked % (2 * total)) + 2 * total) % (2 * total);
  const returning = lap > total;
  let left = returning ? 2 * total - lap : lap;
  for (const leg of legs(route)) {
    if (left <= leg.length || leg === legs(route).at(-1)) {
      const share = leg.length ? Math.min(left / leg.length, 1) : 0;
      const sign = returning ? -1 : 1;
      const direction = { x: (sign * (leg.end.x - leg.start.x)) / leg.length, y: (sign * (leg.end.y - leg.start.y)) / leg.length };
      return { x: leg.start.x + (leg.end.x - leg.start.x) * share, y: leg.start.y + (leg.end.y - leg.start.y) * share, direction };
    }
    left -= leg.length;
  }
  return null;
}

function clearLine(from, to, isWalkable) {
  const steps = Math.ceil(distance(from, to) / SIGHT_STEP);
  for (let i = 1; i < steps; i++) {
    if (!isWalkable(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)) return false;
  }
  return true;
}

/**
 * A person sees a spot that is close, inside the cone they face and not behind a house. A car's headlights reach
 * further in a narrower cone: pass its range and half angle.
 */
export function sees(viewer, target, isWalkable = () => true, range = SIGHT_RANGE, halfAngle = SIGHT_HALF_ANGLE) {
  const gap = distance(viewer, target);
  if (gap > range) return false;
  if (gap < 1) return true;
  const cos = ((target.x - viewer.x) * viewer.direction.x + (target.y - viewer.y) * viewer.direction.y) / gap;
  return cos >= Math.cos(halfAngle) && clearLine(viewer, target, isWalkable);
}

/** The nearest bike not yet punctured within reach, or -1. */
export function bikeInReach(bikes, flat, position) {
  let best = -1;
  bikes.forEach(([x, y], index) => {
    if (flat.includes(index) || distance({ x, y }, position) > BIKE_REACH) return;
    if (best < 0 || distance({ x, y }, position) < distance(toPoint(bikes[best]), position)) best = index;
  });
  return best;
}

/** The punctured bikes saved earlier: whole, known bike numbers only. */
export function readFlat(rows, bikeCount) {
  if (!Array.isArray(rows)) return [];
  return [...new Set(rows.map(Number))].filter((index) => Number.isInteger(index) && index >= 0 && index < bikeCount);
}

/** The next unused key for eating a chokladboll to carry on, so each time costs one more. */
export function reviveKey(key, isUsed) {
  let count = 0;
  while (isUsed(`${key}|fortsatt-${count}`)) count += 1;
  return `${key}|fortsatt-${count}`;
}
