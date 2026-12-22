/**
 * The police chase after the last piece of a mission: a while after Haris takes it an officer appears there and runs
 * after him along his trail. If he catches Haris, Haris starts over at that spot.
 */
import { HERO_COLOURS, HERO_FRAMES } from "./lib/hero-sprite.js";
import { extendTrail, facingFor } from "./lib/walkmap.js";
import { CHASE_DELAY, CHASE_SPEED, chaseStep, isCaught } from "./lib/walkmap-chase.js";

const POLICE_COLOURS = { ...HERO_COLOURS, H: "#141c33", h: "#26335a", J: "#1f3a6b", W: "#f2d04a", P: "#141c33" };
const TRAIL_POINTS = 5000;
const FRAME_SECONDS = 0.18;

function restart(chase) {
  chase.moveHaris({ ...chase.from });
  Object.assign(chase, { time: 0, officer: null, trail: [{ ...chase.from }] });
}

function runOfficer(chase, position, seconds) {
  const walked = (chase.config.speed ?? CHASE_SPEED) * seconds;
  const next = chaseStep(chase.officer, chase.trail, walked, chase.isWalkable);
  const moved = { x: next.position.x - chase.officer.position.x, y: next.position.y - chase.officer.position.y };
  chase.officer = { ...next, facing: facingFor(moved, chase.officer.facing) };
  if (!isCaught(next.position, position)) return;
  chase.say(chase.config.caught);
  restart(chase);
}

function update(chase, position, seconds) {
  if (!chase.started) return (chase.started = true), restart(chase);
  chase.time += seconds;
  chase.trail = extendTrail(chase.trail, position, TRAIL_POINTS);
  if (chase.time < (chase.config.delay ?? CHASE_DELAY)) return;
  if (!chase.officer) {
    chase.officer = { position: { ...chase.from }, index: 0, facing: "down" };
    chase.say(chase.config.seen);
  }
  runOfficer(chase, position, seconds);
}

function people(chase) {
  if (!chase.officer) return [];
  const frame = Math.floor(chase.time / FRAME_SECONDS) % 2;
  return [{ frames: HERO_FRAMES, colours: POLICE_COLOURS, facing: chase.officer.facing, frame, position: chase.officer.position }];
}

/**
 * options: { config, from: [x, y], moveHaris(position), isWalkable(x, y), say(text) } where config is
 * { seen, caught, delay?, speed? }. The chase puts Haris at from on its first update.
 * Returns: { update(position, seconds), people() } for the map's game loop.
 */
export function createChase({ config, from, moveHaris, isWalkable, say }) {
  const chase = { config, from: { x: from[0], y: from[1] }, moveHaris, isWalkable, say, started: false };
  return { update: (position, seconds) => update(chase, position, seconds), people: () => people(chase) };
}
