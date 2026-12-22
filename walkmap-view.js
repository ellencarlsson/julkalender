/**
 * Walkable map: the player walks Haris around a pixel-art map of Jönköping with a joystick (phone) or
 * the arrow keys / WASD (computer). A black-and-white mask beside the map says where he can walk.
 */
import { BURGLAR_COLOURS, BURGLAR_FRAMES, ELLEN_COLOURS, ELLEN_FRAMES, HERO_COLOURS, HERO_FRAMES, HERO_HEIGHT, HERO_WIDTH } from "./lib/hero-sprite.js";
import { addLetter } from "./walkmap-letter-view.js";
import { addOutfit } from "./walkmap-outfit-view.js";
import { addQuest } from "./walkmap-quest-view.js";
import { addSneak } from "./walkmap-sneak-view.js";
import { cameraOrigin, extendTrail, facingFor, isSteeringKey, joystickVector, keyVector, maskWalkable, positionKey, readPosition, savedPositionRows, step, trailPoint } from "./lib/walkmap.js";

// Screen pixels per map pixel; phones zoom out a little further so more of the map fits the small screen.
const pixelScale = () => (matchMedia("(pointer: coarse)").matches ? 1.6 : 2);
const SPEED = 90;
const FRAME_SECONDS = 0.18;
// How far behind Haris Ellen walks, in map pixels (metres), and how much trail is kept for her.
const FOLLOW_GAP = 14;
const TRAIL_POINTS = 120;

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

/** Draws a walker with its feet at its position: { frames, colours, facing, frame, position }. */
function drawWalker(context, walker, camera) {
  const rows = walker.frames[walker.facing][walker.frame];
  const left = Math.round(walker.position.x - camera.x - HERO_WIDTH / 2);
  const top = Math.round(walker.position.y - camera.y - HERO_HEIGHT);
  rows.forEach((row, y) => [...row].forEach((letter, x) => {
    if (letter === ".") return;
    context.fillStyle = walker.colours[letter];
    context.fillRect(left + x, top + y, 1, 1);
  }));
}

function walkers(ctx) {
  // On the night mission Haris wears the burglar outfit he gathered in door 22, until he has slept.
  const look = ctx.sneak && !ctx.sneak.isDay() ? { frames: BURGLAR_FRAMES, colours: BURGLAR_COLOURS } : { frames: HERO_FRAMES, colours: HERO_COLOURS };
  const haris = { ...look, facing: ctx.facing, frame: ctx.frame, position: ctx.position };
  if (ctx.sneak) return [...ctx.sneak.people(), haris].sort((a, b) => a.position.y - b.position.y);
  if (ctx.outfit) return [...ctx.outfit.people(), haris].sort((a, b) => a.position.y - b.position.y);
  if (!ctx.quest?.hasEllen() || !ctx.ellen) return [haris];
  const ellen = { frames: ELLEN_FRAMES, colours: ELLEN_COLOURS, ...ctx.ellen, frame: ctx.frame };
  // Whoever stands lower on the map is nearer the viewer, so is drawn last; Haris wins a tie.
  return [ellen, haris].sort((a, b) => a.position.y - b.position.y);
}

function draw(ctx) {
  const context = ctx.canvas.getContext("2d");
  context.imageSmoothingEnabled = false;
  const { width, height } = ctx.view;
  const camera = cameraOrigin(ctx.position, ctx.view, ctx.map);
  context.drawImage(ctx.map, camera.x, camera.y, width, height, 0, 0, width, height);
  ctx.sneak?.drawNight(context, camera, ctx.position);
  ctx.sneak?.drawLit(context, camera);
  ctx.letter?.drawMarks(context, camera);
  ctx.outfit?.drawMarks(context, camera);
  walkers(ctx).forEach((walker) => drawWalker(context, walker, camera));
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
  if (!moving && ctx.walkTime) savePosition(ctx);
  ctx.walkTime = moving ? ctx.walkTime + seconds : 0;
  ctx.frame = Math.floor(ctx.walkTime / FRAME_SECONDS) % 2;
  ctx.trail = extendTrail(ctx.trail, ctx.position, TRAIL_POINTS);
  ctx.quest?.update(ctx.position);
  ctx.sneak?.update(ctx.position, seconds, ctx.isWalkable);
  ctx.letter?.update(ctx.position);
  ctx.outfit?.update(ctx.position, seconds);
  if (ctx.quest?.hasEllen()) followHaris(ctx, seconds);
}

/** Ellen appears at her door and walks after Haris along his trail, catching up a little faster than he walks. */
function followHaris(ctx, seconds) {
  const previous = ctx.ellen?.position ?? ctx.quest.ellenStart();
  // Until Haris has walked her gap away she waits, instead of walking into him.
  const target = trailPoint(ctx.trail, FOLLOW_GAP) ?? previous;
  const [dx, dy] = [target.x - previous.x, target.y - previous.y];
  const share = Math.min(1, (SPEED * 1.5 * seconds) / (Math.hypot(dx, dy) || 1));
  const position = { x: previous.x + dx * share, y: previous.y + dy * share };
  ctx.ellen = { position, facing: facingFor({ x: dx * share, y: dy * share }, ctx.ellen?.facing ?? "down") };
}

/** Saves where Haris stands, unless it is already saved, so opening the map again puts him back there. */
function savePosition(ctx) {
  const rows = savedPositionRows(ctx.position);
  if (!ctx.progress?.saveCrossword || rows[0] === ctx.savedPosition) return;
  ctx.savedPosition = rows[0];
  ctx.progress.saveCrossword(positionKey(ctx.key), rows).catch(() => {});
}

/** A spot just behind Haris for Ellen, so she is not hidden under him. */
function besideHaris(ctx, position) {
  const behind = [{ x: position.x, y: position.y - FOLLOW_GAP }, { x: position.x - FOLLOW_GAP, y: position.y }, { x: position.x + FOLLOW_GAP, y: position.y }];
  return behind.find((spot) => ctx.isWalkable(spot.x, spot.y)) ?? { ...position };
}

/** Puts Haris back where he was last, if that spot is still walkable, with Ellen beside him once picked up. */
function restorePosition(ctx) {
  const saved = readPosition(ctx.progress?.crosswordEntries?.(positionKey(ctx.key)));
  if (!saved || !ctx.isWalkable(saved.x, saved.y)) return;
  ctx.position = saved;
  ctx.savedPosition = savedPositionRows(saved)[0];
  if (ctx.quest?.hasEllen()) ctx.ellen = { position: besideHaris(ctx, saved), facing: "down" };
}

/** Runs until the field leaves the page (the player opened another door). */
function run(ctx) {
  let last = performance.now();
  document.addEventListener("visibilitychange", () => document.hidden && ctx.field.isConnected && savePosition(ctx));
  const tick = (now) => {
    if (!ctx.field.isConnected) return savePosition(ctx);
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
  ctx.field.setAttribute("aria-label", "Karta över Jönköping. Gå med piltangenterna, WASD eller spaken nere till höger. Ät genom att stå still i två sekunder utanför ett ställe.");
  ctx.canvas = element("canvas", "walkmap-canvas");
  ctx.stickBase = element("div", "walkmap-stick");
  ctx.stickKnob = element("div", "walkmap-stick-knob");
  ctx.stickBase.append(ctx.stickKnob);
  const credit = Object.assign(element("p", "walkmap-credit"), { textContent: "Kartdata © OpenStreetMap" });
  ctx.field.append(ctx.canvas, ctx.stickBase, credit);
}

async function start(ctx) {
  try {
    const [map, mask] = await Promise.all([loadImage(ctx.task.map), loadImage(ctx.task.walk)]);
    Object.assign(ctx, { map, isWalkable: maskWalkable(walkableBytes(mask), mask.width, mask.height) });
    restorePosition(ctx);
    fitView(ctx);
    new ResizeObserver(() => fitView(ctx)).observe(ctx.field);
    run(ctx);
  } catch {
    ctx.field.append(Object.assign(element("p", "walkmap-error"), { textContent: "Kartan kunde inte laddas. Ladda om sidan." }));
  }
}

/**
 * options: { task, key, progress, card } where task has map and walk (picture paths), start: [x, y]
 * in map pixels and optionally places for the eating mission, sneak for the bike mission, letter and shop for
 * the letter mission or outfit for the outfit mission.
 */
export function createWalkmap({ task, key, progress, card }) {
  const [x, y] = task.start;
  const ctx = { task, key, progress, position: { x, y }, facing: "down", frame: 0, walkTime: 0, trail: [], view: { width: 0, height: 0 }, keys: new Set(), stick: { x: 0, y: 0 } };
  buildField(ctx);
  addKeys(ctx);
  addJoystick(ctx);
  if (task.places) ctx.quest = addQuest({ field: ctx.field, task, key, progress, card, getPosition: () => ctx.position });
  if (task.letter) ctx.letter = addLetter({ field: ctx.field, task, key, progress, card, getPosition: () => ctx.position });
  if (task.outfit) ctx.outfit = addOutfit({ field: ctx.field, task, key, progress, card, getPosition: () => ctx.position, moveHaris: (position) => (ctx.position = { ...position }), isWalkable: (x, y) => ctx.isWalkable(x, y) });
  if (task.sneak) ctx.sneak = addSneak({ field: ctx.field, task, key, progress, card, moveHaris: (position) => (ctx.position = { ...position }), getPosition: () => ctx.position });
  start(ctx);
  return [ctx.field, ctx.quest?.log, ctx.quest?.hint, ctx.outfit?.hint].filter(Boolean);
}
