/**
 * Walkable map: the player walks Haris around a pixel-art map of Jönköping with a joystick (phone) or
 * the arrow keys / WASD (computer). A black-and-white mask beside the map says where he can walk.
 */
import { HERO_COLOURS, HERO_FRAMES, HERO_HEIGHT, HERO_WIDTH } from "./lib/hero-sprite.js";
import { cameraOrigin, facingFor, isSteeringKey, joystickVector, keyVector, maskWalkable, step } from "./lib/walkmap.js";

// Screen pixels per map pixel: a little bigger on phones so Haris is easy to see.
const pixelScale = () => (matchMedia("(pointer: coarse)").matches ? 2.5 : 2);
const SPEED = 90;
const FRAME_SECONDS = 0.18;

const element = (tag, className) => Object.assign(document.createElement(tag), { className });

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = Object.assign(new Image(), { src });
    image.onload = () => resolve(image);
    image.onerror = reject;
  });
}

/** One byte per mask pixel (1 = walkable), so the big map's mask stays small in a phone's memory. */
function walkableBytes(image) {
  const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context.drawImage(image, 0, 0);
  const rgba = context.getImageData(0, 0, image.width, image.height).data;
  const open = new Uint8Array(image.width * image.height);
  for (let i = 0; i < open.length; i += 1) open[i] = rgba[i * 4] > 127 ? 1 : 0;
  return open;
}

/** The canvas shows as many map pixels as fit the field, so a bigger window shows more of the map. */
function fitView(ctx) {
  const scale = pixelScale();
  const width = Math.min(Math.round(ctx.field.clientWidth / scale), ctx.map.width);
  const height = Math.min(Math.round(ctx.field.clientHeight / scale), ctx.map.height);
  if (!width || !height || (width === ctx.view.width && height === ctx.view.height)) return;
  ctx.view = { width, height };
  Object.assign(ctx.canvas, ctx.view);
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
  const { width, height } = ctx.view;
  const camera = cameraOrigin(ctx.position, ctx.view, ctx.map);
  context.drawImage(ctx.map, camera.x, camera.y, width, height, 0, 0, width, height);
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
    if (!ctx.field.isConnected) {
      document.documentElement.classList.remove("walkmap-open");
      return;
    }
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
  ctx.field.setAttribute("aria-label", "Karta över Jönköping. Gå med piltangenterna, WASD eller spaken nere till höger. Tryck på kartan för helskärm på mobilen.");
  ctx.canvas = element("canvas", "walkmap-canvas");
  ctx.stickBase = element("div", "walkmap-stick");
  ctx.stickKnob = element("div", "walkmap-stick-knob");
  ctx.stickBase.append(ctx.stickKnob);
  const credit = Object.assign(element("p", "walkmap-credit"), { textContent: "Kartdata © OpenStreetMap" });
  ctx.closeButton = Object.assign(element("button", "walkmap-close"), { type: "button", textContent: "✕" });
  ctx.closeButton.setAttribute("aria-label", "Stäng helskärm");
  ctx.field.append(ctx.canvas, ctx.stickBase, credit, ctx.closeButton);
}

const isPhone = () => matchMedia("(pointer: coarse)").matches;

/**
 * The CSS class fills the screen on every phone, since iPhones cannot put a page element in real
 * fullscreen; where the Fullscreen API exists it is used as well, to hide the browser bars.
 */
function setFullscreen(ctx, on) {
  ctx.field.classList.toggle("walkmap-field--full", on);
  document.documentElement.classList.toggle("walkmap-open", on);
  if (on) ctx.field.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

function addFullscreen(ctx) {
  ctx.canvas.addEventListener("click", () => isPhone() && !ctx.field.classList.contains("walkmap-field--full") && setFullscreen(ctx, true));
  ctx.closeButton.addEventListener("click", () => setFullscreen(ctx, false));
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && ctx.field.classList.contains("walkmap-field--full")) setFullscreen(ctx, false);
  });
}

async function start(ctx) {
  try {
    const [map, mask] = await Promise.all([loadImage(ctx.task.map), loadImage(ctx.task.walk)]);
    Object.assign(ctx, { map, isWalkable: maskWalkable(walkableBytes(mask), mask.width, mask.height) });
    fitView(ctx);
    new ResizeObserver(() => fitView(ctx)).observe(ctx.field);
    run(ctx);
  } catch {
    ctx.field.append(Object.assign(element("p", "walkmap-error"), { textContent: "Kartan kunde inte laddas. Ladda om sidan." }));
  }
}

/** options: { task } where task has map and walk (picture paths) and start: [x, y] in map pixels. */
export function createWalkmap({ task }) {
  const [x, y] = task.start;
  const ctx = { task, position: { x, y }, facing: "down", frame: 0, walkTime: 0, view: { width: 0, height: 0 }, keys: new Set(), stick: { x: 0, y: 0 } };
  buildField(ctx);
  addKeys(ctx);
  addJoystick(ctx);
  addFullscreen(ctx);
  start(ctx);
  return [ctx.field];
}
