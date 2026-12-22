/**
 * The police chase after the last piece of a mission: a while after Haris takes it an officer appears there and runs
 * after him along his trail, more officers spread out along the way run at him when he comes close, and police cars
 * drive the streets. If any of them catches Haris, he starts over at that spot.
 */
import { createChaseSound } from "./chase-sound.js";
import { HERO_COLOURS, HERO_FRAMES } from "./lib/hero-sprite.js";
import { extendTrail, facingFor } from "./lib/walkmap.js";
import { CHASE_DELAY, CHASE_SPEED, POLICE_CAR_HALF_ANGLE, POLICE_CAR_RANGE, carSees, chaseStep, isCaught, policeCarAt, runnerStep, RUNNER_SPEED } from "./lib/walkmap-chase.js";

const POLICE_COLOURS = { ...HERO_COLOURS, H: "#141c33", h: "#26335a", J: "#1f3a6b", W: "#f2d04a", P: "#141c33" };
const TRAIL_POINTS = 5000;
const FRAME_SECONDS = 0.18;
const SIREN_SECONDS = 0.3;
const HEADLIGHT = "rgba(255, 243, 176, 0.35)";

const SOUND_LABELS = { on: "Ljud: på", off: "Ljud: av" };

const pointOf = ([x, y]) => ({ x, y });

function restart(chase) {
  chase.moveHaris({ ...chase.from });
  const runners = (chase.config.runners ?? []).map((spot) => ({ position: pointOf(spot), facing: "down", moving: false }));
  Object.assign(chase, { time: 0, officer: null, runners, trail: [{ ...chase.from }] });
}

function caught(chase) {
  chase.say(chase.config.caught);
  restart(chase);
}

function runOfficer(chase, position, seconds) {
  const walked = (chase.config.speed ?? CHASE_SPEED) * seconds;
  const next = chaseStep(chase.officer, chase.trail, walked, chase.isWalkable);
  const moved = { x: next.position.x - chase.officer.position.x, y: next.position.y - chase.officer.position.y };
  chase.officer = { ...next, facing: facingFor(moved, chase.officer.facing) };
  return isCaught(next.position, position);
}

function runRunners(chase, position, seconds) {
  chase.runners = chase.runners.map((runner) => {
    const next = runnerStep(runner.position, position, (chase.config.runnerSpeed ?? RUNNER_SPEED) * seconds, chase.isWalkable);
    const moved = { x: next.x - runner.position.x, y: next.y - runner.position.y };
    return { position: next, facing: facingFor(moved, runner.facing), moving: Boolean(moved.x || moved.y) };
  });
  return chase.runners.some((runner) => isCaught(runner.position, position));
}

const driving = (chase) => chase.time - (chase.config.delay ?? CHASE_DELAY);
const cars = (chase) => (chase.officer ? (chase.config.cars ?? []).map((car) => policeCarAt(car, driving(chase))) : []);

function update(chase, position, seconds) {
  if (!chase.started) return (chase.started = true), restart(chase);
  chase.time += seconds;
  chase.trail = extendTrail(chase.trail, position, TRAIL_POINTS);
  if (driving(chase) < 0) return;
  if (!chase.officer) {
    chase.officer = { position: { ...chase.from }, index: 0, facing: "down" };
    chase.say(chase.config.seen);
    startMusic(chase);
  }
  const byOfficer = runOfficer(chase, position, seconds);
  const byRunner = runRunners(chase, position, seconds);
  if (byOfficer || byRunner || cars(chase).some((car) => carSees(car, position, chase.isWalkable))) caught(chase);
}

/** The music starts when the police first show up and plays until the chase ends, with a button to mute it. */
function startMusic(chase) {
  chase.on = true;
  chase.sound.start();
  if (chase.soundButton.isConnected || chase.ended) return;
  chase.field.append(chase.soundButton);
}

function addSound(chase) {
  chase.sound = createChaseSound(() => chase.field.isConnected && chase.on && !chase.ended);
  chase.soundButton = Object.assign(document.createElement("button"), { type: "button", className: "walkmap-sound", textContent: SOUND_LABELS.on });
  chase.soundButton.addEventListener("click", (event) => {
    event.stopPropagation();
    chase.soundButton.textContent = chase.sound.toggleMute() ? SOUND_LABELS.off : SOUND_LABELS.on;
  });
  // Browsers only play sound after a tap or key press, so each one wakes the music up if it should be playing.
  ["pointerdown", "keydown"].forEach((type) => chase.field.addEventListener(type, () => chase.on && !chase.ended && chase.sound.start()));
}

function end(chase) {
  chase.ended = true;
  chase.soundButton.remove();
}

function people(chase) {
  if (!chase.officer) return [];
  const frame = Math.floor(chase.time / FRAME_SECONDS) % 2;
  const officer = (walker, moving = true) => ({ frames: HERO_FRAMES, colours: POLICE_COLOURS, facing: walker.facing, frame: moving ? frame : 0, position: walker.position });
  return [officer(chase.officer), ...chase.runners.map((runner) => officer(runner, runner.moving))];
}

function drawHeadlights(context, car, camera) {
  const angle = Math.atan2(car.direction.y, car.direction.x);
  const [x, y] = [car.x - camera.x, car.y - camera.y];
  context.fillStyle = HEADLIGHT;
  context.beginPath();
  context.moveTo(x, y);
  context.arc(x, y, POLICE_CAR_RANGE, angle - POLICE_CAR_HALF_ANGLE, angle + POLICE_CAR_HALF_ANGLE);
  context.closePath();
  context.fill();
}

/** A white pixel police car with a blue stripe and a siren that blinks blue and red. */
function drawCar(context, car, camera, blink) {
  context.save();
  context.translate(Math.round(car.x - camera.x), Math.round(car.y - camera.y));
  context.rotate(Math.atan2(car.direction.y, car.direction.x));
  context.fillStyle = "#f2f2f2";
  context.fillRect(-8, -4, 16, 8);
  context.fillStyle = "#2453b3";
  context.fillRect(-8, -1, 16, 2);
  context.fillStyle = "#1c2433";
  context.fillRect(-3, -3, 6, 6);
  context.fillStyle = blink ? "#3a7bff" : "#ff3a3a";
  context.fillRect(-1, -3, 2, 2);
  context.fillStyle = blink ? "#ff3a3a" : "#3a7bff";
  context.fillRect(-1, 1, 2, 2);
  context.restore();
}

function draw(chase, context, camera) {
  const blink = Math.floor(chase.time / SIREN_SECONDS) % 2 === 0;
  cars(chase).forEach((car) => drawHeadlights(context, car, camera));
  cars(chase).forEach((car) => drawCar(context, car, camera, blink));
}

/**
 * options: { field, config, from: [x, y], moveHaris(position), isWalkable(x, y), say(text) } where config is
 * { seen, caught, delay?, speed?, runnerSpeed?, runners?: [[x, y], ...], cars?: [{ route: [[x, y], ...], speed?, offset? }] }.
 * Everyone shows up after the delay, and chase music plays from then on. The chase puts Haris at from on its first
 * update.
 * Returns: { update(position, seconds), people(), draw(context, camera), end() } for the map's game loop; end() stops
 * the music once he is home.
 */
export function createChase({ field, config, from, moveHaris, isWalkable, say }) {
  const chase = { field, config, from: { x: from[0], y: from[1] }, moveHaris, isWalkable, say, started: false, on: false, ended: false };
  addSound(chase);
  return {
    update: (position, seconds) => update(chase, position, seconds),
    people: () => people(chase),
    draw: (context, camera) => draw(chase, context, camera),
    end: () => end(chase),
  };
}
