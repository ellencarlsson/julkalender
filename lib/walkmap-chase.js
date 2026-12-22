/** Rules of the police chase on the walkable map: officers running after Haris and police cars on the streets. */
import { step } from "./walkmap.js";
import { sees, walkerAt } from "./walkmap-sneak.js";

export const CHASE_DELAY = 5;
// Faster than Haris walks (90), so after the head start only a fairly straight way home gets away.
export const CHASE_SPEED = 140;
export const CATCH_REACH = 10;
const SHORTCUT_CHECKS = 40;
const LINE_STEP = 2;

const distance = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);

function clearLine(from, to, isWalkable) {
  const steps = Math.ceil(distance(from, to) / LINE_STEP);
  for (let i = 1; i < steps; i++) {
    if (!isWalkable(from.x + ((to.x - from.x) * i) / steps, from.y + ((to.y - from.y) * i) / steps)) return false;
  }
  return true;
}

/** The newest trail point after index that the officer can run straight to, or index itself. */
export function shortcut(trail, index, from, isWalkable) {
  const stride = Math.max(1, Math.ceil((trail.length - 1 - index) / SHORTCUT_CHECKS));
  for (let j = trail.length - 1; j > index; j -= stride) if (clearLine(from, trail[j], isWalkable)) return j;
  return index;
}

/** Moves the officer { position, index } this far along the trail and returns where he ends up. */
export function chaseStep(officer, trail, walked, isWalkable) {
  let index = shortcut(trail, officer.index, officer.position, isWalkable);
  let position = officer.position;
  let left = walked;
  while (index < trail.length) {
    const gap = distance(position, trail[index]);
    if (gap > left) return { position: { x: position.x + ((trail[index].x - position.x) * left) / gap, y: position.y + ((trail[index].y - position.y) * left) / gap }, index };
    position = { ...trail[index] };
    left -= gap;
    index += 1;
  }
  return { position, index: trail.length - 1 };
}

export const isCaught = (officer, position) => distance(officer, position) <= CATCH_REACH;

// Running police stand spread out and run straight at Haris once he comes close, a little slower than he walks,
// so they catch him only when they come from in front or he gets stuck.
export const RUNNER_SPEED = 80;
export const RUNNER_SIGHT = 140;
// Police cars drive their streets back and forth and catch Haris in their headlights.
export const POLICE_CAR_SPEED = 90;
export const POLICE_CAR_RANGE = 80;
export const POLICE_CAR_HALF_ANGLE = (30 * Math.PI) / 180;

/** Moves a running officer toward Haris when he is close, sliding along walls; otherwise he stays put. */
export function runnerStep(runner, haris, walked, isWalkable) {
  const gap = distance(runner, haris);
  if (gap > RUNNER_SIGHT || gap < 1) return runner;
  const direction = { x: (haris.x - runner.x) / gap, y: (haris.y - runner.y) / gap };
  return step(runner, direction, Math.min(walked, gap), isWalkable);
}

/** Where a police car { route, speed?, offset? } is after driving this many seconds, and which way it faces. */
export const policeCarAt = (car, seconds) => walkerAt(car.route, (car.offset ?? 0) + seconds * (car.speed ?? POLICE_CAR_SPEED));

export const carSees = (car, haris, isWalkable) => sees(car, haris, isWalkable, POLICE_CAR_RANGE, POLICE_CAR_HALF_ANGLE);
