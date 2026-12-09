/**
 * Walkable map: the player walks Haris around a pixel-art map of Jönköping with a joystick (phone) or
 * the arrow keys / WASD (computer). A black-and-white mask beside the map says where he can walk.
 */
import { HERO_COLOURS, HERO_FRAMES, HERO_HEIGHT, HERO_WIDTH } from "./lib/hero-sprite.js";
import { cameraOrigin, facingFor, isSteeringKey, joystickVector, keyVector, step } from "./lib/walkmap.js";

const VIEW = { width: 128, height: 128 };
const SPEED = 34;
const FRAME_SECONDS = 0.18;
const FEET_HALF_WIDTH = 2;

const element = (tag, className) => Object.assign(document.createElement(tag), { className });

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = Object.assign(new Image(), { src });
    image.onload = () => resolve(image);
    image.onerror = reject;
  });
}

function pixelReader(image) {
  const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  return context.getImageData(0, 0, image.width, image.height).data;
}

/** The walker's position is his feet; they fit only where the mask is white under both edges. */
function walkableCheck(mask) {
  const data = pixelReader(mask);
  const white = (x, y) => x >= 0 && y >= 0 && x < mask.width && y < mask.height && data[(Math.floor(y) * mask.width + Math.floor(x)) * 4] > 127;
  return (x, y) => white(x - FEET_HALF_WIDTH, y) && white(x + FEET_HALF_WIDTH, y) && white(x, y);
}

function drawHero(context, ctx, camera) {
  const rows = HERO_FRAMES[ctx.facing][ctx.frame];
  const left = Math.round(ctx.position.x - camera.x - HERO_WIDTH / 2);
  const top = Math.round(ctx.position.y - camera.y - HERO_HEIGHT);
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    if (letter === ".") return;
    context.fillStyle = HERO_COLOURS[letter];
    context.fillRect(left + x, top + y, 1, 1);
  }));
}

function draw(ctx) {
  const context = ctx.canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  const camera = cameraOrigin(ctx.position, VIEW, ctx.map);
  context.drawImage(ctx.map, camera.x, camera.y, VIEW.width, VIEW.height, 0, 0, VIEW.width, VIEW.height);
  drawHero(context, ctx, camera);
}

function currentDirection(ctx) {
  const stick = ctx.stick;
  return stick.x || stick.y ? stick : keyVector(ctx.keys);
}

function advance(ctx, seconds) {
  const direction = currentDirection(ctx);
  const moving = Boolean(direction.x || direction.y);
  ctx.facing = facingFor(direction, ctx.facing);
  if (moving) ctx.position = step(ctx.position, direction, SPEED * seconds, ctx.isWalkable);
  ctx.walkTime = moving ? ctx.walkTime + seconds : 0;
  ctx.frame = Math.floor(ctx.walkTime / FRAME_SECONDS) % 2;
}

/** Runs until the field leaves the page (the player opened another door). */
function run(ctx) {
  let last = performance.now();
  const tick = (now) => {
    if (!ctx.field.isConnected) return;
    advance(ctx, Math.min((now - last) / 1000, 0.1));
    last = now;
    draw(ctx);
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

function addKeys(ctx) {
  ctx.field.addEventListener("keydown", (event) => {
    if (!isSteeringKey(event.key)) return;
    ctx.keys.add(event.key);
    event.preventDefault();
  });
  ctx.field.addEventListener("keyup", (event) => ctx.keys.delete(event.key));
  ctx.field.addEventListener("blur", () => ctx.keys.clear());
}

function moveKnob(ctx, event) {
  const box = ctx.stickBase.getBoundingClientRect();
  const radius = box.width / 2;
  ctx.stick = joystickVector(event.clientX - box.left - radius, event.clientY - box.top - radius, radius);
  ctx.stickKnob.style.transform = `translate(${ctx.stick.x * radius}px, ${ctx.stick.y * radius}px)`;
}

function addJoystick(ctx) {
  const base = ctx.stickBase;
  base.addEventListener("pointerdown", (event) => {
    base.setPointerCapture(event.pointerId);
    moveKnob(ctx, event);
    event.preventDefault();
  });
  base.addEventListener("pointermove", (event) => base.hasPointerCapture(event.pointerId) && moveKnob(ctx, event));
  const release = () => {
    ctx.stick = { x: 0, y: 0 };
    ctx.stickKnob.style.transform = "";
  };
  base.addEventListener("pointerup", release);
  base.addEventListener("pointercancel", release);
}

function buildField(ctx) {
  ctx.field = element("div", "walkmap-field");
  ctx.field.tabIndex = 0;
  ctx.field.setAttribute("aria-label", "Karta över Jönköping. Gå med piltangenterna, WASD eller spaken i hörnet.");
  ctx.canvas = Object.assign(element("canvas", "walkmap-canvas"), VIEW);
  ctx.stickBase = element("div", "walkmap-stick");
  ctx.stickKnob = element("div", "walkmap-stick-knob");
  ctx.stickBase.append(ctx.stickKnob);
  const credit = Object.assign(element("p", "walkmap-credit"), { textContent: "Kartdata © OpenStreetMap" });
  ctx.field.append(ctx.canvas, ctx.stickBase, credit);
}

async function start(ctx) {
  try {
    const [map, mask] = await Promise.all([loadImage(ctx.task.map), loadImage(ctx.task.walk)]);
    Object.assign(ctx, { map, isWalkable: walkableCheck(mask) });
    run(ctx);
  } catch {
    ctx.field.append(Object.assign(element("p", "walkmap-error"), { textContent: "Kartan kunde inte laddas. Ladda om sidan." }));
  }
}

/** options: { task } where task has map and walk (picture paths) and start: [x, y] in map pixels. */
export function createWalkmap({ task }) {
  const [x, y] = task.start;
  const ctx = { task, position: { x, y }, facing: "down", frame: 0, walkTime: 0, keys: new Set(), stick: { x: 0, y: 0 } };
  buildField(ctx);
  addKeys(ctx);
  addJoystick(ctx);
  start(ctx);
  return [ctx.field];
}
